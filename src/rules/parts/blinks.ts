import { amount, fields, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { bring, mix, roomy, spawn } from '../growth.ts';
import { frozen, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick, random } from '../random.ts';
import type { Fight, Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A row of portraits, `at` these places along the back wall and this far `up` it. The room's nests are behind some, and there's a `plain` one in each of the others. They look alike, but the real ones blink.
 * Every `hangs` seconds the lights dip for `dips`, and then a real one and a plain one swap frames, which takes `slides` seconds. From the turn numbered `twice` it's two at once. One goes no more than `far` frames.
 * She only aims at the one she's standing under, and its lamp is on. Under an empty frame, that's whichever's next to it on her side.
 * All of them take a hit the same way. It's only once she's been at one for `tells` seconds that a plain one drops crooked, or a real one shows it's hurt, and that's until the next swap.
 * Growth climbs down out of each real one every `every` seconds. It lands `aside` of the frame, on the side she isn't, and stays put for `stays` seconds.
 */
export interface Blinks { do: 'blinks'; at: number[]; up: number; plain: string; every: number; first: number; hangs: number; dips: number; slides: number; twice: number; far: number; tells: number; aside: number; stays: number; /** What she's told the first time she's in there. */ hint?: string; sounds?: Noises & { /** A plain one's been found out. */ drops?: string } }
/** One of them: its frame, how long since it was last hit, and how long she's been at it. */
export interface Hung { id: number; frame: number; since: number; worn: number }
/** Who's in which frame, what they're all doing and for how much longer, which of them are going where, and how long until the next climbs down. */
export interface Gallery { in: Hung[]; is: 'hang' | 'dip' | 'slide'; left: number; turn: number; swaps: [number, number][]; next: number; /** The frame she's under, or -1. */ lit: number }
export type Doing = Always<Blinks, Gallery>;

export const shape = { at: list(number, 2), up: more, plain: word, every: more, first: more, hangs: more, dips: more, slides: more, twice: whole, far: whole, tells: more, aside: amount, stays: amount, hint: maybe(word), sounds: maybe(fields<NonNullable<Blinks['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), drops: maybe(word) })) };
export const wrong = (c: FightContent, { at, plain }: Blinks, r: Room | null): string[] => [
	...(r && at.some((x) => x < 20 || x > r.width - 20) ? ['one of its paintings is off the wall.'] : []),
	...(c.enemies[plain]?.rooted && c.enemies[plain]?.harmless ? [] : [`its plain paintings are "${plain}", and that has to be rooted and harmless.`])
];
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

export const spotOf = ({ top }: Pick<Fight, 'top'>, { at, up }: Blinks, frame: number): At => ({ x: at[frame]!, y: top - up });
export const begins = ({ first, every }: Blinks): Gallery => ({ in: [], is: 'hang', left: first, turn: 0, swaps: [], next: every, lit: -1 });

const hung = (id: number, frame: number): Hung => ({ id, frame, since: 9, worn: 0 });
/** Finds everybody a frame. The first time that's anywhere, with a plain one in each that's left. When she comes back it's the one they were in. */
function hang(s: Sim, { part, now }: Doing): void {
	const { fight } = s, real = fight.growth.filter((e) => e.nest), plain = fight.growth.filter((e) => e.kind === part.plain), free = part.at.map((_, i) => i);
	const take = (i: number) => free.splice(i, 1)[0]!;
	// With no nests there's nothing to tell apart.
	if (!real.length) return;
	if (plain.length) for (const e of [...real, ...plain]) { const x = (frame: number) => Math.abs(part.at[frame]! - e.x); if (free.length) now.in.push(hung(e.id, take(free.indexOf(free.reduce((a, b) => (x(b) < x(a) ? b : a)))))); }
	else {
		for (const e of real) now.in.push(hung(e.id, take(Math.floor(random(s.run) * free.length))));
		for (const frame of free) now.in.push(hung(spawn(s, part.plain, part.at[frame]!, fight.top + 3).id, frame));
	}
}
/** Which of them swap this time. Two pairs each keep to their own stretch of wall, so they never cross. */
function pairs(s: Sim, { part, now }: Doing): [number, number][] {
	const nest = ({ id }: Hung) => s.fight.growth.some((e) => e.id === id && e.nest), any = <T>(of: T[]): T | undefined => of[Math.floor(random(s.run) * of.length)];
	const ways = now.in.filter(nest).flatMap((a) => now.in.filter((b) => !nest(b) && Math.abs(a.frame - b.frame) <= part.far).map((b): [Hung, Hung] => [a, b]));
	const clear = (one: [Hung, Hung]) => ways.filter((o) => Math.max(...one.map((h) => h.frame)) < Math.min(...o.map((h) => h.frame)) || Math.max(...o.map((h) => h.frame)) < Math.min(...one.map((h) => h.frame)));
	const both = now.turn >= part.twice ? ways.filter((o) => clear(o).length) : [], first = any(both.length ? both : ways), second = first && both.length ? any(clear(first)) : undefined;
	return [first, second].flatMap((o) => (o ? [[o[0].id, o[1].id] as [number, number]] : []));
}
/** How far to either side of one she's still under it, and how much nearer the next has to be before that's the one. */
const UNDER = { reach: 20, keeps: 5 };
/** The frame she's under. One that's hanging crooked doesn't count. Neither does an empty one, and there she'd have nothing to do, so it's the one beside it. */
function under({ growth }: Fight, here: Doing, x: number): number {
	const { part, now } = here, hangs = now.in.filter((o) => !told(here, o) || growth.some((e) => e.id === o.id && e.nest)).map((o) => o.frame), gone = part.at.findIndex((at, i) => Math.abs(at - x) < UNDER.reach && !now.in.some((o) => o.frame === i));
	const off = (frame: number) => Math.abs(part.at[frame]! - x) - (frame === now.lit ? UNDER.keeps : 0);
	const best = (of: number[]) => of.sort((a, b) => off(a) - off(b))[0];
	return best(hangs.filter((frame) => off(frame) < UNDER.reach)) ?? (gone < 0 ? undefined : best(hangs.filter((frame) => Math.abs(frame - gone) === 1))) ?? -1;
}
/** How long she's been in there when she's told. */
const SAYS = 1;
/** How long after a hit it still counts as being shot at. */
const AT_IT = 0.5;
/** It all waits for her: who's in which frame, what she's found out, and any swap that was under way. */
export function back({ now }: Doing, _: number, ids: ReadonlyMap<number, number>): Gallery {
	return { ...now, in: now.in.flatMap((o) => (ids.has(o.id) ? [{ ...o, id: ids.get(o.id)! }] : [])), swaps: now.swaps.flatMap(([a, b]) => (ids.has(a) && ids.has(b) ? [[ids.get(a)!, ids.get(b)!] as [number, number]] : [])) };
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s;
	// What one of them leaves falls to the floor.
	for (const h of fight.hearts) h.y = Math.max(h.y, fight.top + 10);
	if (rests(fight)) { Object.assign(now, { in: [], swaps: [], is: 'hang', lit: -1 }); return; }
	if (!now.in.length) hang(s, here);
	now.in = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.health > 0));
	const hits = new Set(fight.happened.flatMap((h) => (h.type === 'hit' ? [h.id] : [])));
	for (const one of now.in) {
		const e = fight.growth.find((o) => o.id === one.id)!;
		one.since = hits.has(one.id) ? 0 : one.since + dt;
		const knew = told(here, one);
		if (one.since < AT_IT) one.worn += dt;
		if (!knew && !e.nest && told(here, one)) noise(s, part.sounds?.drops, e);
		Object.assign(e, { ...spotOf(fight, part, one.frame), vx: 0, vy: 0, stun: Math.max(e.stun, 0.1), ...(!e.nest && { health: e.full }) });
	}
	now.lit = under(fight, here, fight.player.x);
	if (frozen(fight)) return;
	const real = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.nest));
	if (now.is !== 'slide' && real.length && (now.next -= dt) <= 0) {
		now.next += part.every / real.length;
		const { x } = spotOf(fight, part, real[Math.floor(random(s.run) * real.length)]!.frame), kind = roomy(s) ? pick(s.run, mix(s)) : undefined;
		if (kind) bring(s, kind, x + part.aside * (x < fight.player.x ? -1 : 1), fight.top + 6, { stun: part.stays });
	}
	if (part.hint && !now.turn && now.is === 'hang' && now.left > part.first - SAYS && now.left - dt <= part.first - SAYS) say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: fight.player.x, y: fight.player.y });
	if ((now.left -= dt) > 0) return;
	if (now.is === 'hang') { Object.assign(now, { is: 'dip', left: part.dips }); noise(s, part.sounds?.warns, fight.player); }
	else if (now.is === 'dip') { now.swaps = pairs(s, here); for (const one of now.in) one.worn = 0; Object.assign(now, { is: 'slide', left: part.slides, turn: now.turn + 1 }); noise(s, part.sounds?.comes, fight.player); }
	else {
		for (const [a, b] of now.swaps) { const one = now.in.find((o) => o.id === a), other = now.in.find((o) => o.id === b); if (one && other) [one.frame, other.frame] = [other.frame, one.frame]; }
		Object.assign(now, { is: 'hang', left: part.hangs, swaps: [] });
		noise(s, part.sounds?.over, fight.player);
	}
}
/** Whether it's between frames. */
export const sliding = ({ now }: Doing, e: Pick<Growth, 'id'>): boolean => now.is === 'slide' && now.swaps.some((two) => two.includes(e.id));
export const ducks = (_: Sim, here: Doing, e: Growth): boolean => sliding(here, e);
export const leads = (e: Growth, { now }: Doing): boolean => now.in.some(({ id }) => id === e.id);
/** How near growth on the floor has to be before she sees to that first. */
const CLOSE = 32;
/** The one she's under goes before anything that isn't about to hit her, unless it's hanging crooked. She leaves the rest alone. */
export function aims({ fight }: Sim, here: Doing, e: Growth): number {
	const { now } = here, one = now.in.find(({ id }) => id === e.id), p = fight.player;
	if (!one) return 0;
	if (one.frame !== now.lit) return -1;
	return fight.growth.some((o) => o.health > 0 && !leads(o, here) && Math.hypot(o.x - p.x, o.y - p.y) < CLOSE) ? 0 : 1;
}
/** Whatever jumps from one to another would try two of them at once. */
export const lone = leads;
/** Whether it's been shot at for long enough to tell. */
export const told = ({ part, now }: Doing, e: Pick<Growth, 'id'>): boolean => now.in.some(({ id, worn }) => id === e.id && worn >= part.tells);

/** Under the nearest real one, or where that's going. She can't hit it from anywhere else. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, p = fight.player;
	if (rests(fight)) return [];
	const to = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.nest)).map(({ id, frame }) => { const two = now.swaps.find((o) => o.includes(id)), other = two?.find((o) => o !== id); return part.at[now.in.find((o) => o.id === other)?.frame ?? frame]!; }).sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
	return to === undefined ? [] : [{ x: to, y: fight.top + 46, left: 9, wide: 20, must: true }];
}
