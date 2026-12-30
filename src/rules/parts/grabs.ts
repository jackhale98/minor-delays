import { amount, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { SPEED } from '../fight.ts';
import { throwAt } from '../fling.ts';
import { comeAt } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, frozen, hurt, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { TILT } from '../surroundings.ts';

/**
 * Something in the middle of the floor that goes round and round, and takes whatever's nearest. It winds itself up for `winds` seconds first,
 * and shows who that is, out to `reach` from its middle at `at`. If it's her, it throws her straight off again, and that hurts. If it's growth,
 * the nearest `takes` of them go. They get a ride for `rides` seconds, and then it slings them off one at a time, into the nearest nest within
 * `flings` if there is one, for `harm`. Coming down does `damage` to them. `size` is how far round it is from the middle to the edge, and
 * `turns` is how many times it goes round in a minute. The first time, some growth comes up at each of `shows`, so she sees what it does.
 */
export interface Grabs { do: 'grabs'; thing: string; at: [number, number]; size: number; turns: number; reach: number; first: number; every: number; winds: number; takes: number; rides: number; damage: number; flings: number; harm: number; shows?: [number, number][]; sounds?: Noises }
/** One that's aboard: how far round from the front of it its place is, where it was taken from, how long it's been on, and how long it stays. */
export interface Rider { id: number; seat: number; x: number; y: number; on: number; stays: number }
/** The seconds until it takes somebody, how far round it's gone, who it's settled on, who's aboard, and whether it's still to show her. */
export interface Ride { left: number; round: number; picked: number[] | 'her' | null; aboard: Rider[]; fresh: boolean }
export type Doing = Always<Grabs, Ride>;

type At = { x: number; y: number };

export const shape = { thing: word, at: list(number, 2), size: more, turns: more, reach: more, first: more, every: more, winds: more, takes: whole, rides: more, damage: amount, flings: more, harm: amount, shows: maybe(list(list(number, 2))), sounds };

/** How long before it goes that it's settled on somebody, and stops looking. */
export const SETTLES = 0.45;
/** How long it takes to reel one in, and how long there is between slinging one off and the next. */
export const REELS = 0.3;
const APART = 0.22;
/** How far out from its middle they ride, next to how big it is. */
export const SEAT = 0.72;
/** How many times faster than usual it goes with somebody aboard, or once it's wound up. */
const WOUND = 3;
/** How long they're no use for once they're aboard. It's more than one step, so they never get a bite in. */
const DIZZY = 0.1;
/** How much farther off than the nearest growth she should be, to be sure. */
const SPARE = 22;

export function wrong(_: FightContent, { at: [x, y], size, reach, winds, first, every, rides, takes, shows = [] }: Grabs, r: Room | null): string[] {
	if (!r) return ['something growth rides on goes in a room, and not along a stretch of line.'];
	const deep = size / TILT, far = ({ x: a, y: b }: At) => Math.hypot(a - x, (b - y) * TILT);
	return [
		...(x - size < 0 || x + size > r.width || y - deep < r.top || y + deep > r.bottom ? ['it doesn\'t all fit on the floor.'] : []),
		...taken(r).filter((t) => far(t) < size + 12).map((t) => `${t.what} is on it, or right up against it.`),
		...(x - reach < 24 && x + reach > r.width - 24 ? ['there\'s nowhere in the room it can\'t reach.'] : []),
		...(reach / SPEED.walk > winds ? ['she can\'t walk out of its reach in the time it takes to wind up.'] : []),
		...(winds > first || rides + takes * APART + winds > every ? ['it winds up again before it\'s finished.'] : []),
		...shows.filter(([a, b]) => far({ x: a, y: b }) < size || far({ x: a, y: b }) > reach).map(([a, b]) => `it can't take what comes up at ${a}, ${b}.`)
	];
}

/** How far somebody is from its middle, on a floor seen from right above. */
export const off = ({ at: [x, y] }: Grabs, to: At): number => Math.hypot(to.x - x, (to.y - y) * TILT);
/** Growth it could take, with the nearest first. Whatever's already aboard has had its turn. */
export const near = ({ content, fight }: Pick<Sim, 'content' | 'fight'>, { part, now }: Doing): Growth[] => fight.growth.filter((e) => e.health > 0 && !e.asleep && !e.flung && !content.enemies[e.kind]!.rooted && !aloft({ content }, e) && !now.aboard.some((o) => o.id === e.id) && off(part, e) < part.reach).sort((a, b) => off(part, a) - off(part, b));
/** Who it would take if it went now. */
export function whose(s: Pick<Sim, 'content' | 'fight'>, here: Doing, her: At = s.fight.player): number[] | 'her' {
	const all = near(s, here), far = off(here.part, her);
	return far < here.part.reach && (!all.length || far < off(here.part, all[0]!)) ? 'her' : all.slice(0, here.part.takes).map((e) => e.id);
}
/** Whether it's winding up. */
export const winding = ({ part, now }: Doing): boolean => now.left <= part.winds;

/** It takes her from anywhere it can reach, unless something else is nearer. */
export function soon(s: Sim, here: Doing, at: At): number {
	const { part, now } = here;
	return rests(s.fight) || off(part, at) >= part.reach || (now.picked ? now.picked !== 'her' : whose(s, here, at) !== 'her') ? Infinity : now.left;
}
/** A bit farther off than the nearest growth, on the side she's on. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, p = fight.player, [first] = near(s, here), [x, y] = part.at, far = off(part, p) || 1;
	if (rests(fight) || !winding(here) || now.picked || !first || far > off(part, first) + SPARE) return [];
	const out = (off(part, first) + SPARE + 6) / far, to = { x: x + (p.x - x) * out, y: y + (p.y - y) * out };
	return to.x < 12 || to.x > fight.width - 12 || to.y < fight.top + 2 || to.y > fight.bottom - 2 ? [] : [{ ...to, left: now.left - SETTLES }];
}
export const leads = (e: Growth, { now }: Doing): boolean => now.aboard.some((o) => o.id === e.id);

export const begins = ({ first, shows }: Grabs, lit: boolean): Ride => ({ left: first, round: 0, picked: null, aboard: [], fresh: !lit && !!shows });

/** Where somebody aboard is by now. */
export function place({ at: [x, y], size }: Grabs, round: number, { seat, ...from }: Rider): At {
	const a = (round + seat) * Math.PI * 2, to = { x: x + Math.sin(a) * size * SEAT, y: y + Math.cos(a) * size * SEAT / TILT }, far = Math.min(1, from.on / REELS);
	return { x: from.x + (to.x - from.x) * far, y: from.y + (to.y - from.y) * far };
}
/** It's had its ride. */
function sling(s: Sim, { flings, damage, harm, at: [x, y], sounds }: Grabs, e: Growth): void {
	const { content, fight } = s, nest = fight.growth.filter((o) => o.health > 0 && content.enemies[o.kind]!.rooted && !aloft(s, o) && apart(o, e) < flings).sort((a, b) => apart(a, e) - apart(b, e))[0];
	throwAt(s, e, nest ?? { x: e.x * 2 - x, y: e.y * 2 - y }, { damage, harm });
	noise(s, sounds?.over, e);
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, [x, y] = part.at;
	if (frozen(fight)) return;
	const over = rests(fight), wound = over ? 0 : now.aboard.length ? 1 : Math.max(0, 1 - now.left / part.winds);
	now.round = (now.round + part.turns / 60 * (1 + (WOUND - 1) * wound) * dt) % 1;
	if (over) { Object.assign(now, { left: part.every, picked: null, aboard: [] }); return; }
	if (now.fresh) { now.fresh = false; for (const [a, b] of part.shows ?? []) comeAt(s, a, b); }
	now.aboard = now.aboard.filter((o) => {
		const e = fight.growth.find((g) => g.id === o.id);
		if (!e || e.health <= 0) return false;
		o.on += dt;
		Object.assign(e, place(part, now.round, o), { vx: 0, vy: 0, stun: Math.max(e.stun, DIZZY) });
		if (o.on < o.stays) return true;
		sling(s, part, e);
		return false;
	});
	const was = now.left;
	now.left -= dt;
	if (was > part.winds && now.left <= part.winds) noise(s, part.sounds?.warns, { x, y });
	if (was > SETTLES && now.left <= SETTLES) now.picked = whose(s, here);
	if (now.left > 0) return;
	const { picked } = now;
	Object.assign(now, { left: now.left + part.every, picked: null });
	if (picked === 'her') {
		if (off(part, fight.player) >= part.reach) return;
		noise(s, part.sounds?.comes, { x, y });
		hurt(s, { x, y }, part.thing);
		return;
	}
	const got = fight.growth.filter((e) => picked?.includes(e.id) && e.health > 0 && !e.flung);
	if (!got.length) return;
	noise(s, part.sounds?.comes, { x, y });
	// Each goes round from where it was, or as near to that as leaves room for the rest.
	for (const [i, e] of got.entries()) now.aboard.push({ id: e.id, seat: ((Math.atan2(e.x - x, (e.y - y) * TILT) / Math.PI / 2 - now.round + i / part.takes * 0.34) % 1 + 1) % 1, x: e.x, y: e.y, on: 0, stays: part.rides + i * APART });
}
