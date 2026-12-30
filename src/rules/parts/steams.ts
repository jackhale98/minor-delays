import { amount, fields, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { SPEED } from '../fight.ts';
import { aloft } from '../habits.ts';
import { clamp, frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Something with steam up. It builds while she's standing over any of these boxes of floor, and leaks away while she isn't. After `takes` seconds
 * of that it whistles, and `warns` seconds later steam blows over all of them for as long as it `lasts`. Whoever's in there gets scalded, once
 * each time, and growth takes `damage`. Growth can't leave a whistle alone: any within `calls` of the steam hurries over to look up at it.
 * `from` is one of the room's own things, which is what hurt her if it does, and where on that the whistle is, along and up from its spot.
 */
export interface Steams { do: 'steams'; blows: Box[]; takes: number; warns: number; calls: number; lasts: number; damage: number; from?: { thing: string; x: number; y: number }; sounds?: Noises }
/** How many seconds' worth of steam it's got, and once it's whistled, how long until it blows. Less than nothing is how long it's been blowing. `done` is who's had it this time: growth by its id, and her as 0. */
export interface Steam { has: number; left: number | null; done: number[] }
export type Doing = Always<Steams, Steam>;

export const shape = {
	blows: list(list(amount, 4), 1), takes: more, warns: more, calls: more, lasts: more, damage: whole,
	from: maybe(fields<NonNullable<Steams['from']>>({ thing: word, x: number, y: number })), sounds
};

/** How far out of it she has to be, and how long somebody takes to hear it if they're a bit slow. */
const HER = 5, SEES = 0.75;
/** How much of it leaks away in a second while she's somewhere else. */
const LEAKS = 0.5;
/** How far into the steam growth goes to look, and how many times its usual pace. */
const INTO = 14, HURRIES = 2.2;
/** How long growth that lives through it is down for. */
const STUN = 0.9;
/** How many have to be after them for the bots to go in there, how near those are, and how far in from the end they stand. */
const LURES = { many: 4, near: 150, end: 24 };

export const over = (blows: readonly Box[], { x, y }: At, by = 0): boolean => blows.some(([l, t, r, b]) => x > l - by && x < r + by && y > t - by && y < b + by);
/** How long it takes to walk out of one of them from here, going round whatever's in the way at the sides. */
function out(r: Room, [left, top, right, bottom]: Box, { x, y }: At): number {
	const shut = (at: At) => at.x < WALL || at.x > r.width - WALL || at.y < r.top || at.y > r.bottom || r.things.some(({ box }) => box && at.x > box[0] - HER && at.x < box[2] + HER && at.y > box[1] - HER && at.y < box[3] + HER);
	return Math.min(...[[left - HER, y], [right + HER, y], [x, top - HER], [x, bottom + HER]].map(([toX, toY]) => (shut({ x: toX!, y: toY! }) ? Infinity : Math.hypot(toX! - x, (toY! - y) / SPEED.deep) / SPEED.walk)));
}

export function wrong(_: FightContent, { blows, warns, from }: Steams, r: Room | null): string[] {
	if (!r) return ['steam blows in a room, and not along a stretch of line.'];
	return [
		...(from && !r.things.some((t) => t.thing === from.thing) ? [`its steam comes from its ${from.thing}, and it hasn't got one.`] : []),
		...blows.flatMap((box) => {
			const [left, top, right, bottom] = box;
			if (left >= right || top >= bottom || left < 0 || right > r.width || top < r.top || bottom > r.bottom) return ['its steam is left, top, right and bottom, in that order, and all of it\'s over the floor.'];
			const spots = [0, 0.25, 0.5, 0.75, 1].flatMap((i) => [0, 0.5, 1].map((j) => ({ x: left + (right - left) * i, y: top + (bottom - top) * j }))), far = Math.max(...spots.map((at) => out(r, box, at)));
			return [
				...(far === Infinity ? ['there\'s no way out of its steam.'] : far + SEES > warns ? [`its steam gives her ${warns} seconds, and she can need ${(far + SEES).toFixed(1)}.`] : []),
				...taken(r).filter((at) => at.what !== 'a nest' && over([box], at)).map(({ what }) => `${what} is in its steam.`)
			];
		})
	];
}

export const begins = (): Steam => ({ has: 0, left: null, done: [] });

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content } = s, p = fight.player;
	if (rests(fight)) { Object.assign(now, { has: 0, left: null }); return; }
	if (frozen(fight)) return;
	if (now.left === null) {
		now.has = Math.max(0, now.has + (over(part.blows, p) ? dt : -LEAKS * dt));
		if (now.has < part.takes) return;
		Object.assign(now, { has: 0, left: part.warns, done: [] });
		noise(s, part.sounds?.warns, p);
		return;
	}
	const was = now.left;
	now.left -= dt;
	if (now.left > 0) { for (const e of fight.growth) if (over(part.blows, e) && !content.enemies[e.kind]!.rooted && !aloft(s, e)) { e.stun = Math.max(e.stun, now.left + dt); e.vx = e.vy = 0; } return; }
	if (was > 0) noise(s, part.sounds?.comes, p);
	if (now.left <= -part.lasts) { now.left = null; noise(s, part.sounds?.over, p); return; }
	if (!now.done.includes(0) && over(part.blows, p)) { now.done.push(0); hurt(s, { x: p.x, y: p.y }, part.from?.thing ?? 'steam'); }
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || now.done.includes(e.id) || aloft(s, e) || !over(part.blows, e)) continue;
		now.done.push(e.id);
		if (!content.enemies[e.kind]!.rooted) e.stun = Math.max(e.stun, STUN);
		hit(s, e, part.damage, { place: true });
	}
}

/** Whether it's whistling. */
export const called = ({ now }: Doing): boolean => now.left !== null && now.left > 0;
/** Where one goes to see what's whistling: the nearest spot a little way into the steam. */
function sees(here: Doing, e: At): At | null {
	const { blows, calls } = here.part;
	if (!called(here)) return null;
	const [best] = blows.map(([l, t, r, b]) => ({ x: clamp(e.x, l + INTO, r - INTO), y: clamp(e.y, t + INTO, b - INTO) })).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y));
	return Math.hypot(best!.x - e.x, best!.y - e.y) < calls ? best! : null;
}
export const wants = (_: Sim, here: Doing, e: Growth): At | null => sees(here, e);
/** It isn't stuck when it's looking up at a whistle. */
export const leads = (e: Growth, here: Doing): boolean => !!sees(here, e);
export const slows = (_: Sim, here: Doing, e: Growth): number => (sees(here, e) ? HURRIES : 1);

/** Once it's whistled, wherever the steam goes. */
export const soon = ({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing, at: At): number => (now.left !== null && !rests(fight) && over(part.blows, at, HER) ? now.left : Infinity);

/** In there with whatever's after her until it whistles, and near enough to an end to walk out. */
export function helps({ fight, content }: Sim, { part, now }: Doing): Help[] {
	const p = fight.player, far = (at: At) => Math.hypot(at.x - p.x, at.y - p.y);
	if (now.left !== null || rests(fight) || fight.growth.reduce((n, e) => n + (e.asleep ? 0 : content.enemies[e.kind]!.rooted ? (over(part.blows, e) ? LURES.many : 0) : far(e) < LURES.near ? 1 : 0), 0) < LURES.many) return [];
	return part.blows.flatMap(([l, t, r, b]) => [Math.min(l + LURES.end, (l + r) / 2), Math.max(r - LURES.end, (l + r) / 2)].map((x) => ({ x, y: (t + b) / 2, left: Infinity, wide: 24 }))).sort((a, b) => far(a) - far(b));
}
