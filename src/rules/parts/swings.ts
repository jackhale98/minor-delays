import { amount, list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { clamp, noise } from '../hits.ts';
import { type Always, type Noises } from '../parts.ts';
import type { Fight, Sim } from '../state.ts';

/**
 * Nothing to stand on but what's `at`, which is each a box of floor, like the cars of a big wheel that's stopped. Nobody can walk off one. With `by`,
 * a tool, a dash toward another that's within `reach` swings her across to it, and that takes `takes` seconds. Growth stays on whichever it's on.
 * Each is drawn as a `thing`, but for the ones in `drawn`, counted from 0, which the room's own drawing has already.
 */
export interface Swings { do: 'swings'; at: Box[]; thing: string; drawn?: number[]; by: string; reach: number; takes: number; sounds?: Noises }
/** The one she's on, or -1 until she's come in, the one she's on her way to, or -1, where from, the seconds until she's there, and whether she was dashing. */
export interface Line { on: number; to: number; x: number; y: number; left: number; dashed: boolean }
export type Doing = Always<Swings, Line>;

type At = { x: number; y: number };

export const shape = { at: list(list(number, 4)), thing: word, drawn: maybe(list(amount)), by: word, reach: more, takes: more, sounds };

/** How far in from its edge she stops, and how far off the way she's heading one can be. It's the cosine of it. */
const EDGE = 5, AIM = 0.5;
/** How far in from the edge she comes down. */
const IN = 16;
/** How far down she goes on the way over. */
const SAGS = 9;

/** One that ends where the room does goes on through the way out there. */
const box = ({ width, top, bottom }: Pick<Fight, 'width' | 'top' | 'bottom'>, [l, t, r, b]: Box): Box => [l <= 0 ? -Infinity : l + EDGE, t <= top ? -Infinity : t, r >= width ? Infinity : r - EDGE, b >= bottom ? Infinity : b];
const within = (of: Pick<Fight, 'width' | 'top' | 'bottom'>, on: Box, { x, y }: At): At => { const [l, t, r, b] = box(of, on); return { x: clamp(x, l, r), y: clamp(y, t, b) }; };
/** Where she comes down on one: straight over, or on the near side of it, and a little way in from the edge. */
export const lands = ([l, t, r, b]: Box, from: At): At => { const x = (l + r) / 2, half = Math.max(0, (r - l) / 2 - IN); return { x: clamp(from.x, x - half, x + half), y: (t + b) / 2 + 2 }; };
const apart = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
/** Which one's nearest to somewhere. */
export const nearest = (of: Pick<Fight, 'width' | 'top' | 'bottom'>, { at }: Swings, to: At): number => { const far = at.map((b) => apart(within(of, b, to), to)); return far.indexOf(Math.min(...far)); };
/** The one she'd get to from here, going that way, or -1. */
export function across({ at, reach }: Swings, on: number, from: At, way: At): number {
	let best = -1, least = Infinity;
	at.forEach((b, i) => {
		const to = lands(b, from), d = apart(to, from), aim = ((to.x - from.x) * way.x + (to.y - from.y) * way.y) / (d || 1);
		if (i !== on && d <= reach && aim > AIM && d / aim < least) { best = i; least = d / aim; }
	});
	return best;
}
/** The way to dash from where she is to get to somewhere else in the room, or null if she can walk there, or hasn't the tool. */
export function heads(s: Sim, to: At): At | null {
	const it = s.fight.does.find((h): h is Doing => h.part.do === 'swings');
	if (!it || !s.run.tools.includes(it.part.by)) return null;
	const { part, now } = it, goal = nearest(s.fight, part, to), before = new Map<number, number>([[goal, goal]]), p = s.fight.player;
	if (now.on < 0 || now.to >= 0 || goal === now.on) return null;
	for (const [i] of before) part.at.forEach((b, k) => { const from = lands(part.at[i]!, lands(b, p)); if (!before.has(k) && apart(from, lands(b, from)) <= part.reach) before.set(k, i); });
	const next = before.get(now.on);
	if (next === undefined) return null;
	const at = lands(part.at[next]!, p), d = apart(at, p) || 1;
	return { x: (at.x - p.x) / d, y: (at.y - p.y) / d };
}

export function wrong(c: FightContent, { at, by, reach }: Swings, r: Room | null): string[] {
	if (!r) return ['what there is to stand on is in a room, and not along a stretch of line.'];
	const bad = at.find(([l, t, right, b]) => l >= right || t >= b || l < 0 || right > r.width || t < r.top - 4 || b > r.bottom), met = new Set([0]);
	if (at.length < 2 || bad) return ['it needs two places to stand or more, each left, top, right and bottom, in that order, and in the room.'];
	for (const i of met) at.forEach((b, k) => { const from = lands(at[i]!, lands(b, { x: r.width / 2, y: r.top })); if (apart(from, lands(b, from)) <= reach) met.add(k); });
	const on = ({ x, y }: At) => at.some(([l, t, right, b]) => x >= l && x <= right && y >= t - 4 && y <= b + 4);
	return [
		...(Object.hasOwn(c.tools, by) ? [] : [`there's no tool called "${by}" to swing across with.`]),
		...(met.size < at.length ? [`she can't swing to all of them. The farthest she can go at once is ${reach}.`] : []),
		...[...taken(r), ...(r.uses ?? []).map((u) => ({ ...u, what: `where she'd stand to use "${u.does}"` }))].filter((o) => !on(o)).map(({ what }) => `there's nothing to stand on at ${what}.`)
	];
}

/** Nothing about it hurts. */
export const soon = (): number => Infinity;

export const begins = (): Line => ({ on: -1, to: -1, x: 0, y: 0, left: 0, dashed: false });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, run } = s, p = fight.player, dashing = p.dashing > 0, starts = dashing && !now.dashed;
	if (now.on < 0) now.on = nearest(fight, part, p);
	now.dashed = dashing;
	if (now.to < 0 && starts && run.tools.includes(part.by)) {
		now.to = across(part, now.on, p, { x: p.dx, y: p.dy });
		if (now.to >= 0) { Object.assign(now, { x: p.x, y: p.y, left: part.takes }); noise(s, part.sounds?.comes, p); }
	}
	if (now.to >= 0) {
		const from = { x: now.x, y: now.y }, at = lands(part.at[now.to]!, from), share = clamp(1 - (now.left -= dt) / part.takes, 0, 1);
		// It's a swing, so it's quickest in the middle.
		const gone = (1 - Math.cos(share * Math.PI)) / 2;
		Object.assign(p, { x: from.x + (at.x - from.x) * gone, y: from.y + (at.y - from.y) * gone + Math.sin(share * Math.PI) * SAGS, vx: 0, vy: 0, dashing: 0 });
		if (now.left <= 0) { Object.assign(now, { on: now.to, to: -1 }); noise(s, part.sounds?.over, p); }
	} else Object.assign(p, within(fight, part.at[now.on]!, p));
	for (const e of fight.growth) if (!e.nest) Object.assign(e, within(fight, part.at[nearest(fight, part, e)]!, e));
	for (const h of fight.hearts) Object.assign(h, within(fight, part.at[nearest(fight, part, h)]!, h));
}
