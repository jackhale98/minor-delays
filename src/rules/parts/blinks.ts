import { list, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { bring, mix, roomy, spawn } from '../growth.ts';
import { frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick, random } from '../random.ts';
import type { Fight, Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A row of portraits, `at` these places along the back wall and this far `up` it. The room's nests are behind some, and there's a `plain` one in each of the others. They look alike, but the real ones blink.
 * Every `hangs` seconds the lights dip for `dips`, and then a real one and a plain one swap frames, which takes `slides` seconds. From the turn numbered `twice` it's two at once. One goes no more than `far` frames.
 * Growth climbs down out of each real one every `every` seconds.
 */
export interface Blinks { do: 'blinks'; at: number[]; up: number; plain: string; every: number; first: number; hangs: number; dips: number; slides: number; twice: number; far: number; sounds?: Noises }
/** Who's in which frame, what they're all doing and for how much longer, which of them are going where, and how long until the next climbs down. */
export interface Gallery { in: { id: number; frame: number }[]; is: 'hang' | 'dip' | 'slide'; left: number; turn: number; swaps: [number, number][]; next: number }
export type Doing = Always<Blinks, Gallery>;

export const shape = { at: list(number, 2), up: more, plain: word, every: more, first: more, hangs: more, dips: more, slides: more, twice: whole, far: whole, sounds };
export const wrong = (c: FightContent, { at, plain }: Blinks, r: Room | null): string[] => [
	...(r && at.some((x) => x < 20 || x > r.width - 20) ? ['one of its paintings is off the wall.'] : []),
	...(c.enemies[plain]?.rooted && c.enemies[plain]?.harmless ? [] : [`its plain paintings are "${plain}", and that has to be rooted and harmless.`])
];
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

export const spotOf = ({ top }: Pick<Fight, 'top'>, { at, up }: Blinks, frame: number): At => ({ x: at[frame]!, y: top - up });
export const begins = ({ first, every }: Blinks): Gallery => ({ in: [], is: 'hang', left: first, turn: 0, swaps: [], next: every });

/** Finds everybody a frame. The first time that's anywhere, with a plain one in each that's left. When she comes back it's the one they were in. */
function hang(s: Sim, { part, now }: Doing): void {
	const { fight } = s, real = fight.growth.filter((e) => e.nest), plain = fight.growth.filter((e) => e.kind === part.plain), free = part.at.map((_, i) => i);
	const take = (i: number) => free.splice(i, 1)[0]!;
	if (plain.length) for (const e of [...real, ...plain]) { const x = (frame: number) => Math.abs(part.at[frame]! - e.x); if (free.length) now.in.push({ id: e.id, frame: take(free.indexOf(free.reduce((a, b) => (x(b) < x(a) ? b : a)))) }); }
	else {
		for (const e of real) now.in.push({ id: e.id, frame: take(Math.floor(random(s.run) * free.length)) });
		for (const frame of free) now.in.push({ id: spawn(s, part.plain, part.at[frame]!, fight.top + 3).id, frame });
	}
}
/** Which of them swap this time. */
function pairs(s: Sim, { part, now }: Doing): [number, number][] {
	const real = now.in.filter(({ id }) => s.fight.growth.some((e) => e.id === id && e.nest)), plain = now.in.filter((o) => !real.includes(o)), out: [number, number][] = [];
	for (let n = now.turn >= part.twice ? 2 : 1; n > 0 && real.length; n--) {
		const [a] = real.splice(Math.floor(random(s.run) * real.length), 1), near = plain.filter((o) => Math.abs(o.frame - a!.frame) <= part.far), b = near[Math.floor(random(s.run) * near.length)];
		if (!b) continue;
		plain.splice(plain.indexOf(b), 1);
		out.push([a!.id, b.id]);
	}
	return out;
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s;
	if (rests(fight)) { Object.assign(now, { in: [], swaps: [], is: 'hang' }); return; }
	if (!now.in.length) hang(s, here);
	now.in = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.health > 0));
	for (const { id, frame } of now.in) {
		const e = fight.growth.find((o) => o.id === id)!;
		Object.assign(e, { ...spotOf(fight, part, frame), vx: 0, vy: 0, stun: Math.max(e.stun, 0.1), ...(!e.nest && { health: e.full, rusting: 0 }) });
	}
	if (frozen(fight)) return;
	const real = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.nest));
	if (now.is !== 'slide' && real.length && (now.next -= dt) <= 0) {
		now.next += part.every / real.length;
		const at = spotOf(fight, part, real[Math.floor(random(s.run) * real.length)]!.frame), kind = roomy(s) ? pick(s.run, mix(s)) : undefined;
		if (kind) bring(s, kind, at.x, fight.top + 6, { stun: 0.5 });
	}
	if ((now.left -= dt) > 0) return;
	if (now.is === 'hang') { Object.assign(now, { is: 'dip', left: part.dips }); noise(s, part.sounds?.warns, fight.player); }
	else if (now.is === 'dip') { now.swaps = pairs(s, here); Object.assign(now, { is: 'slide', left: part.slides, turn: now.turn + 1 }); noise(s, part.sounds?.comes, fight.player); }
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
/** All a hit does to a plain one is swing it. */
export const softens = (_: Sim, { part }: Doing, e: Growth): number => (e.kind === part.plain ? 0 : 1);

/** Under the nearest real one, or where that's going. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, p = fight.player;
	if (rests(fight)) return [];
	const to = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.nest)).map(({ id, frame }) => { const two = now.swaps.find((o) => o.includes(id)), other = two?.find((o) => o !== id); return part.at[now.in.find((o) => o.id === other)?.frame ?? frame]!; }).sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
	return to === undefined ? [] : [{ x: to, y: fight.top + 46, left: 9, wide: 20 }];
}
