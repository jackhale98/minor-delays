import { amount, fields, list, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { CLEAR } from '../course.ts';
import { SPEED } from '../fight.ts';
import { comeUp } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, hit, noise, push, say, wake } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import { pick } from '../random.ts';
import type { Fight, Sim } from '../state.ts';

/**
 * Plates in the floor that growth comes up through, one after another. Something on the wall shows which are next: each plate has a bulb
 * straight up from it, and the brightest is the next to go. If she's on a plate as it lifts, she stamps it shut. Nothing gets through it again,
 * and whatever's near is thrown back. `at` is where they are, `first` and `every` are when, and `shows` is how many the wall gives away. A
 * plate lifts for `lifts` seconds and then lets out what it `brings`, which is `many` until `after` of them have gone, and `then` from there on. The next is never more than `near` pixels from the last if there's
 * one closer. `throws` is how far off a slam is felt, how long it stuns for, and how much it hurts. `plate` and `bulb` are what they're drawn
 * as, and `wall` is what the bulbs are on: its middle, its top, and a row of bulbs for the plates nearer the back and another for the rest. The first time one gets away from her, its bulb pops, so she looks up.
 */
export interface Opens { do: 'opens'; at: [number, number][]; first: number; every: number; shows: number; lifts: number; brings: { enemy: string; many: number; then: number; after: number }; near: number; plate: string; bulb: string; throws: { reach: number; stuns: number; damage: number }; wall: { thing: string; x: number; y: number; rows: [number, number]; sounds?: Noises }; sounds?: Noises }
/** The ones that are next, in order, the seconds until the first of them goes, those she's shut for good, how many have gone and how many of those got away from her, and the one that's open: how long until the next one's out of it, and how many are still down there. */
export interface Order { next: number[]; left: number; shut: number[]; gone: number; missed: number; out: { at: number; left: number; more: number } | null }
export type Doing = Always<Opens, Order>;

type At = { x: number; y: number };

export const shape = { at: list(list(number, 2), 2), first: more, every: more, shows: whole, lifts: more, brings: fields<Opens['brings']>({ enemy: word, many: whole, then: whole, after: whole }), near: more, throws: fields<Opens['throws']>({ reach: more, stuns: more, damage: amount }), plate: word, bulb: word, wall: fields<Opens['wall']>({ thing: word, x: number, y: number, rows: list(number, 2), sounds }), sounds };
/** How near the middle of a plate she has to be to be standing on it, and how near a spot is to be where it opens. */
const ON = 13, BY = 18;
/** Seconds between one coming up and the next, and from the last of them until it falls shut. */
const GAP = 0.3, FALLS = 0.7;
/** How many times likelier the next is to be on her side of the last. It comes up after her, and that keeps the bulbs that matter on the screen. */
const HERS = 3;
/** How long she stops the clock for, when one slams under her. */
const THUD = 0.06;
/** How hard one slamming knocks things back. */
const FORCE = 170;

/** How long it takes her to walk from one spot to another, as far as it goes on a floor she walks up slower than along. */
const walk = (a: At, b: At): number => Math.hypot(a.x - b.x, (a.y - b.y) / SPEED.deep) / SPEED.walk;
const spot = ({ at }: Opens, i: number): At => ({ x: at[i]![0], y: at[i]![1] });

export function wrong(c: FightContent, part: Opens, r: Room | null): string[] {
	if (!r) return ['plates go in a room, and not along a stretch of line.'];
	const all = part.at.map((_, i) => spot(part, i));
	return [
		...(c.enemies[part.brings.enemy] ? [] : [`there's no growth called "${part.brings.enemy}" to come up through it.`]),
		...all.filter(({ x, y }) => x < CLEAR || x > r.width - CLEAR || y < r.top + 6 || y > r.bottom - 4).map(({ x, y }) => `the plate at ${x}, ${y} isn't on the floor.`),
		...all.filter((a, i) => all.some((b, k) => k < i && Math.abs(a.x - b.x) < ON * 2)).map(({ x, y }) => `the plate at ${x}, ${y} is over or under another, so one bulb would do for both.`),
		...all.flatMap((a) => (r.nests?.at ?? []).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < ON * 2).map(() => `a nest is on the plate at ${a.x}, ${a.y}.`)),
		...(part.near / SPEED.walk > part.every ? ['the next plate can be too far away to walk to in time.'] : [])
	];
}

/** Whether they're all shut because there's nothing left to come up, or not yet. Below a station that's once there's nothing left to burn in the room, so she's never kept from going on. */
export const rests = (fight: Fight): boolean => (fight.kind === 'beyond' && !fight.nests) || fight.over === 'lit' || fight.over === 'steady' || fight.lights === 'on' || fight.kind === 'home' || fight.kind === 'stop' || fight.kind === 'passage' || fight.calm || !!fight.back;
/** Seconds until one of them opens, for as long as the wall shows it. */
export const due = ({ part, now }: Doing, i: number): number => { const n = now.next.indexOf(i); return n < 0 ? Infinity : now.left + n * part.every; };
/** She's in no danger from one, only from what comes out of it. */
export const spares = true;
export const soon = (_: Sim, here: Doing, at: At): number => Math.min(Infinity, ...here.part.at.map((_, i) => { const { x, y } = spot(here.part, i); return Math.hypot(x - at.x, y - at.y) > BY ? Infinity : here.now.out?.at === i ? -1 : due(here, i); }));
/** On top of the ones that are next. */
export const helps = (_: Sim, here: Doing): (At & { left: number })[] => here.now.next.map((i) => ({ ...spot(here.part, i), left: due(here, i) }));
/** Whether she's standing on it. */
export const on = (part: Opens, i: number, { x, y }: At): boolean => { const at = spot(part, i); return Math.hypot(x - at.x, (y - at.y) * 1.4) < ON; };

export const begins = ({ first }: Opens): Order => ({ next: [], left: first, shut: [], gone: 0, missed: 0, out: null });

/** Adds to the ones that are next, so the wall always shows as many as it can. The very first is the nearest to her. */
function line(s: Sim, { part, now }: Doing): void {
	while (now.next.length < part.shows) {
		const last = now.next.at(-1) ?? now.out?.at, from = last === undefined ? s.fight.player : spot(part, last), can = part.at.map((_, i) => i).filter((i) => !now.shut.includes(i) && !now.next.includes(i) && now.out?.at !== i).sort((a, b) => walk(from, spot(part, a)) - walk(from, spot(part, b)));
		if (!can.length) return;
		const reach = can.filter((i) => walk(from, spot(part, i)) * SPEED.walk <= part.near), off = (i: number) => walk(s.fight.player, spot(part, i));
		now.next.push(last === undefined || !reach.length ? can[0]! : pick(s.run, reach.map((i): [number, number] => [i, off(i) < off(last) ? HERS : 1]))!);
	}
}
/** It shuts with a slam, which knocks back whatever's near. */
function slam(s: Sim, { throws: { reach, stuns, damage }, sounds }: Opens, at: At): void {
	const { fight } = s;
	fight.pause = Math.max(fight.pause, THUD);
	noise(s, sounds?.over, at);
	say(s, { type: 'ring', ...at, reach });
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || aloft(s, e) || apart(e, at) > reach + s.content.enemies[e.kind]!.size) continue;
		wake(s, e);
		if (!s.content.enemies[e.kind]!.rooted) e.stun = Math.max(e.stun, stuns);
		push(s, e, at, FORCE);
		if (damage) hit(s, e, damage, { place: true });
	}
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, { out } = now;
	if (rests(fight)) { Object.assign(now, { next: [], out: null }); return; }
	if (out && (out.left -= dt) <= 0) {
		if (out.more <= 0) now.out = null;
		else { const { x, y } = spot(part, out.at); comeUp(s, part.brings.enemy, x, y + 4); out.more--; out.left = out.more ? GAP : FALLS; }
	}
	line(s, here);
	const [first] = now.next;
	if (first === undefined) { now.left = part.every; return; }
	const was = now.left, at = spot(part, first);
	now.left -= dt;
	if (now.left > part.lifts) return;
	const held = on(part, first, fight.player);
	if (was > part.lifts && !held) noise(s, part.sounds?.warns, at);
	if (!held && now.left > 0) return;
	now.next.shift();
	now.left += part.every;
	const { many, then, after } = part.brings, more = now.gone >= after ? then : many;
	now.gone++;
	if (held) { now.shut.push(first); slam(s, part, at); return; }
	now.out = { at: first, left: 0, more };
	noise(s, part.sounds?.comes, at);
	if (now.missed++ === 0) noise(s, part.wall.sounds?.comes, at);
}
