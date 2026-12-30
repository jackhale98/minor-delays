import { list, more, oneOf, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { aloft } from '../habits.ts';
import { gift, hit, hurt, noise, say } from '../hits.ts';
import { type Always, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { shockAt, WALL } from '../surroundings.ts';

/**
 * A switch that sends the power to one half of the room or the other. The half that has it shocks whatever's on its floor, over and over, and
 * the nests there live off it and get better. The other half is safe, and its nests get nothing. She can throw the switch, and then the half
 * she's been standing on is the one that's live. It also swings over by itself every so often, and rings first.
 */
export interface Switches {
	do: 'switches';
	/** How far along the switch is, which is where one half stops and the other starts. */
	at: number;
	/** Where the power comes from on the left and on the right. Boots are good against what comes up out of the floor. */
	halves: [Source, Source];
	/** Seconds from one shock to the next, how long each takes to build up, and how long the first takes after the switch goes over. */
	every: number; builds: number; first: number;
	/** What a shock does to growth. */
	damage: number; stuns: number;
	/** How much of its health a nest gets back in a second. */
	heals: number;
	/** Seconds until it swings over by itself, and how many before that it rings and the shocks stop. How long it takes to cool down after she throws it. */
	swings: number; rings: number; cools: number;
	/** What's on the button by it. */
	button: string;
	/** `warns` is the ringing, `comes` a shock and `over` the switch going over. */
	sounds?: Noises;
}
export type Source = 'floor' | 'above';
/** Which half has the power, 0 for the left. The seconds until it swings over by itself, until the next shock, and until she can throw it again. `since` is how long ago the last shock was. */
export interface Power { on: 0 | 1; left: number; next: number; cools: number; since: number }
export type Doing = Always<Switches, Power>;

type At = { x: number; y: number };

const source = oneOf('floor', 'above');
export const shape = { at: more, halves: list(source, 2), every: more, builds: more, first: more, damage: more, stuns: more, heals: more, swings: more, rings: more, cools: more, button: word, sounds };

/** How near it she has to be to throw it, along and down. */
export const NEAR = { wide: 24, deep: 40 };
/** How many of them make it worth throwing, and how near. */
const CROWD = { many: 3, near: 120 };
/** She needs this many seconds more than the walk takes. */
const SPARE = 1;

export function wrong(_: FightContent, part: Switches, r: Room | null): string[] {
	if (!r) return ['a switch goes in a room, and not along a stretch of line.'];
	const { at, halves, builds, first, every, rings, swings } = part, far = Math.max(at, r.width - at) - WALL;
	return [
		...(halves.length === 2 ? [] : ['its power goes to two halves, the left and the right.']),
		...(at < WALL * 4 || at > r.width - WALL * 4 ? ['its switch is too close to the end of the room.'] : []),
		...(builds > every || builds > first ? ['its shocks take longer to build up than there is between them.'] : []),
		...(rings + first < far / SPEED.walk + SPARE ? ['it swings over before she could walk out of the way from the far end.'] : []),
		...(rings >= swings ? ['it never stops ringing.'] : [])
	];
}

/** The switch in a room, if it has one. */
export const power = ({ does }: Pick<Sim['fight'], 'does'>): Doing | undefined => does.find((h): h is Doing => h.part.do === 'switches');
/** Which half somewhere is in. */
export const half = ({ at }: Switches, { x }: Pick<At, 'x'>): 0 | 1 => (x < at ? 0 : 1);
/** It's about to swing over by itself. */
export const ringing = ({ part, now }: Doing): boolean => now.left <= part.rings;
/** Seconds until the next shock, or Infinity if the switch goes over first. */
export const due = ({ part, now }: Doing): number => (now.left - now.next > part.rings ? now.next : Infinity);
/** Whether the power's on where a growth is. */
export const fed = (s: Pick<Sim, 'fight'>, e: Growth): boolean => { const here = power(s.fight); return !!here && !rests(s.fight) && half(here.part, e) === here.now.on; };

export const begins = ({ swings, first }: Switches): Power => ({ on: 1, left: swings, next: first, cools: 0, since: 99 });
export const soon = ({ fight }: Sim, here: Doing, at: At): number => (rests(fight) ? Infinity : half(here.part, at) === here.now.on ? due(here) : here.now.left + here.part.first);
/** At the switch, once there's nothing left to burn on this half. */
export function helps({ fight, content }: Sim, { part, now }: Doing): (At & { left: number })[] {
	const nests = fight.growth.filter((e) => e.nest && !content.enemies[e.kind]!.hidden), here = nests.some((e) => half(part, e) !== now.on);
	return rests(fight) || here || !nests.length ? [] : [{ x: part.at + (now.on ? -1 : 1) * 10, y: fight.top + 22, left: now.left }];
}

/** The power goes to the other half. */
function over(s: Sim, { part, now }: Doing): void {
	Object.assign(now, { on: now.on ? 0 : 1, left: part.swings, next: part.first });
	const at = { x: part.at, y: s.fight.top };
	noise(s, part.sounds?.over, at);
	say(s, { type: 'switch', ...at, size: 14 });
}
/** She can throw it from beside it. */
export function offers({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): At | null {
	const { x, y } = fight.player;
	return now.cools <= 0 && !rests(fight) && !fight.over && Math.abs(x - part.at) < NEAR.wide && y < fight.top + NEAR.deep ? { x: part.at, y: fight.top } : null;
}
export function pressed(s: Sim, here: Doing): void { over(s, here); here.now.cools = here.part.cools; }

/** Whether it would do her any good: there's nothing left to burn on this side, or a few of them are right on top of her and would be left behind. */
export function worth({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): boolean {
	const { growth, player: p } = fight, nests = growth.filter((e) => e.nest);
	return (nests.length > 0 && nests.every((e) => half(part, e) === now.on)) || (half(part, p) !== now.on && growth.filter((e) => !e.nest && !e.asleep && half(part, e) !== now.on && Math.hypot(e.x - p.x, e.y - p.y) < CROWD.near).length >= CROWD.many);
}

/** Everything on the floor of the half that has it. */
function shock(s: Sim, { part, now }: Doing): void {
	const { fight } = s, { player } = fight, on = (at: At) => half(part, at) === now.on, floor = part.halves[now.on] === 'floor';
	now.since = 0;
	noise(s, part.sounds?.comes, { x: part.at + (now.on ? 1 : -1) * 90, y: fight.top + 30 });
	if (floor) for (const t of fight.things) if (s.content.things[t.kind]!.wet && on(t)) shockAt(s, t.x, t.y);
	for (const e of [...fight.growth]) {
		if (e.nest || !on(e) || aloft(s, e)) continue;
		e.stun = Math.max(e.stun, part.stuns);
		hit(s, e, part.damage, { touch: 'shock', place: true });
	}
	if (!on(player)) return;
	if (floor && gift(s, 'boots')) player.charge = 1;
	else hurt(s, { x: part.at + (now.on ? 1 : -1) * 400, y: player.y }, 'power');
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { fight } = s, { part, now } = here;
	now.since += dt;
	if (rests(fight) || fight.over) return;
	const rang = ringing(here);
	now.cools -= dt;
	if ((now.left -= dt) <= 0) return over(s, here);
	if (!rang && ringing(here)) noise(s, part.sounds?.warns, { x: part.at, y: fight.top });
	for (const e of fight.growth) if (e.nest && fed(s, e)) e.health = Math.min(e.full, e.health + e.full * part.heals * dt);
	if (due(here) === Infinity) return;
	if ((now.next -= dt) > 0) return;
	shock(s, here);
	now.next = part.every;
}
