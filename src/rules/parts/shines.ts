import { list, more, number, sounds, whole } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { comeAt } from '../growth.ts';
import { aloft } from '../habits.ts';
import { frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

/**
 * Light comes in through one window and makes a patch on the floor. Growth won't step in it. Whatever it comes to gets out of the way, and a
 * nest that it's on goes quiet. `at` is the middle of each place it stops, in order and then round again. It's `long` and `deep`, and its
 * sides go `slant` pixels right for each one down. It stops for `stays` seconds, and says it's going `warns` seconds before. It slides off at
 * `slides`, slowly enough to walk along with, and then runs on at `speed`, which isn't.
 * `meets` of the usual come up in the dark between there and the next stop once it's said so, and `fills` where it was once it's gone, or fewer
 * if there are plenty about.
 * `from` is the window on the wall, and `panes` is how many it has, so there's a bar across the light between each.
 */
export interface Shines { do: 'shines'; at: [number, number][]; long: number; deep: number; slant: number; stays: number; slides: number; speed: number; warns: number; fills: number; meets: number; from: Box; panes: number; sounds?: Noises }
/** Where its middle is, which of its stops it's at or on its way to, and the seconds until it leaves there. It has none while it's on its way, and then `gone` is how long that's been. `dark` is where something's still to come up behind it. */
export interface Patch { x: number; y: number; to: number; left: number; gone: number; dark: [number, number][] }
export type Doing = Always<Shines, Patch>;

type At = { x: number; y: number };
type Shape = Pick<Shines, 'long' | 'deep' | 'slant'>;

export const shape = { at: list(list(number, 2), 2), long: more, deep: more, slant: number, stays: more, slides: more, speed: more, warns: more, fills: whole, meets: whole, from: list(number, 4), panes: more, sounds };

/** How much floor there has to be past each end of it, wherever it stops, so nothing's shut in behind it. */
const BESIDE = 24;
/** How quickly growth gets out of it, and how far in something has to be to need to. Any nearer the edge and it only stops there. */
const FLEES = 130, EDGE = 8;
/** The least its sides can lean, or growth would push at one for good. */
const LEANS = 0.4;
/** How long it slides for before it runs. */
const SLIDES = 1;
/** Whether it's going too quickly to push anything along. It goes over it instead. */
export const runs = ({ left, gone }: Patch): boolean => left <= 0 && gone >= SLIDES;
/** Growth that it's going over or pushing along can't do anything, and not for this long after. */
const DAZZLED = 0.05;
/** How long a nest takes to get going again. */
const QUIET = 0.5;
/** How near growth has to be to touch her, over its own size, and the farthest it walks in one step. */
const TOUCH = 4, WALKS = 2;
/** How far inside the edge is well inside, for her. */
const INSIDE = 12;

export function wrong(_: FightContent, { at, long, deep, slant, warns, stays, from: [left, top, right, bottom] }: Shines, r: Room | null): string[] {
	if (!r) return ['light goes in a room, and not along a stretch of line.'];
	const wide = long / 2 + Math.abs(slant) * deep / 2;
	return [
		...at.filter(([x, y]) => x - wide < BESIDE || x + wide > r.width - BESIDE || y - deep / 2 < r.top || y + deep / 2 > r.bottom).map(([x, y]) => `the light doesn't all fit on the floor when it's at ${x}, ${y}, or there's no way round it.`),
		...(left >= right || top >= bottom ? ['its "from" is left, top, right and bottom, in that order.'] : []),
		...(Math.abs(slant) < LEANS ? [`its sides have to lean by ${LEANS} at least, so growth can get round it.`] : []),
		...(warns > stays ? ['it can\'t say it\'s leaving before it gets there.'] : [])
	];
}

/** How far to each side of its middle somebody is, once it's been stood up straight. */
const across = ({ slant }: Shape, on: At, { x, y }: At): [number, number] => [x - on.x - (y - on.y) * slant, y - on.y];
/** How much farther along the floor it is to get clear of a side that leans. */
const leaning = ({ slant }: Shape): number => Math.hypot(1, slant);
/** Whether somebody's in it, or this near it. */
export const inside = (part: Shape, on: At, who: At, size = 0): boolean => { const [x, y] = across(part, on, who); return Math.abs(x) < part.long / 2 + size * leaning(part) && Math.abs(y) < part.deep / 2 + size; };
/** The nearest spot to somebody that's well inside it. */
export function near(part: Shape, on: At, who: At): At {
	const [x, y] = across(part, on, who), wide = part.long / 2 - INSIDE * leaning(part), high = part.deep / 2 - INSIDE, to = Math.max(-high, Math.min(high, y));
	return { x: on.x + to * part.slant + Math.max(-wide, Math.min(wide, x)), y: on.y + to };
}
/** The shortest way out of it for something this big, that's still on the floor. Its sides lean, so growth that's after her slides along one and gets round. */
function out(s: Sim, part: Shape, on: At, e: Growth, size: number): At {
	const { fight } = s, { slant } = part, [x] = across(part, on, e), wide = part.long / 2 + size * leaning(part), high = part.deep / 2 + size;
	const aside = [wide - x, -wide - x].map((far) => ({ x: e.x + far / (1 + slant ** 2), y: e.y - slant * far / (1 + slant ** 2) })), level = [wide - x, -wide - x].map((far) => ({ x: e.x + far, y: e.y }));
	const all = [...aside, ...level, { x: e.x, y: on.y - high }, { x: e.x, y: on.y + high }].filter((to) => to.y >= fight.top + 3 && to.y <= fight.bottom);
	return all.sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0]!;
}

/** Where they'll come up once it's gone from here: spread along it, some nearer the back and some nearer the front. */
const behind = (s: Sim, { fills, long, deep, slant }: Shines, { x, y }: At): [number, number][] => Array.from({ length: fills }, (_, i) => { const down = (random(s.run) - 0.5) * deep * 0.7; return [x + ((i + 0.5) / fills - 0.5) * long + down * slant, y + down]; });

/** Where they'll come up on the way to where it's going, spread over what's dark between the two. */
function between(s: Sim, { at, meets, long, deep, slant }: Shines, { to }: Patch): [number, number][] {
	const [[x, y], [tx, ty]] = [at[to]!, at[(to + 1) % at.length]!], way = Math.sign(tx - x), from = x + way * long / 2, reach = Math.max(0, Math.abs(tx - x) - long);
	return Array.from({ length: meets }, (_, i) => { const on = (i + 0.5) / meets, down = (random(s.run) - 0.5) * deep * 0.9; return [from + way * reach * on + down * slant, y + (ty - y) * on + down]; });
}

/** It never hurts anybody. */
export const soon = (): number => Infinity;
/** In it, and never too late to be. Once it's said it's going, that's by the edge it's going to, and then it's wherever that is. */
export function helps({ fight }: Sim, { part, now }: Doing): Help[] {
	const [x, y] = part.at[now.left > 0 ? (now.to + 1) % part.at.length : now.to]!, spot = now.left <= 0 ? near(part, { x, y }, fight.player) : near(part, now, now.left <= part.warns ? { x, y } : fight.player);
	return rests(fight) ? [] : [{ ...spot, left: Infinity, about: true }];
}

export const begins = ({ at, stays }: Shines): Patch => { const [x, y] = at[0]!; return { x, y, to: 0, left: stays, gone: 0, dark: [] }; };
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, { enemies } = s.content;
	// It waits with everything else.
	if (frozen(fight)) return;
	if (now.left > 0) {
		// With nothing left to keep away it stays where it's got to.
		if (rests(fight)) return;
		const was = now.left;
		now.left -= dt;
		if (was > part.warns && now.left <= part.warns) { noise(s, part.sounds?.warns, now); for (const [x, y] of between(s, part, now)) comeAt(s, x, y); }
		if (now.left <= 0) Object.assign(now, { left: 0, gone: 0, to: (now.to + 1) % part.at.length, dark: behind(s, part, now) });
	} else {
		const [x, y] = part.at[now.to]!, d = Math.hypot(x - now.x, y - now.y), go = (now.gone < SLIDES ? part.slides : part.speed) * dt;
		now.gone += dt;
		if (d <= go) { Object.assign(now, { x, y, left: part.stays }); noise(s, part.sounds?.over, now); } else { now.x += (x - now.x) / d * go; now.y += (y - now.y) / d * go; }
	}
	// The dark fills up as soon as the light's off it.
	const off = now.dark.filter(([x, y]) => !inside(part, now, { x, y }));
	if (off.length) { now.dark = now.dark.filter((at) => !off.includes(at)); if (!rests(fight)) for (const [x, y] of off) comeAt(s, x, y); }
	for (const e of fight.growth) {
		// However fast it's going, it's kept far enough off that it can't touch her in here by the next time this looks.
		const { size, rooted, behavior } = enemies[e.kind]!, room = size + TOUCH + WALKS + Math.hypot(e.vx, e.vy) * dt;
		// A nest it's on is quiet until it's gone by, and she can stand right up against it.
		if (behavior.do === 'breed' && inside(part, now, e)) e.stun = Math.max(e.stun, QUIET);
		if (rooted || e.asleep || e.under || e.flung || aloft(s, e) || !inside(part, now, e, room)) continue;
		if (runs(now)) { e.stun = Math.max(e.stun, DAZZLED); continue; }
		const to = out(s, part, now, e, room), d = Math.hypot(to.x - e.x, to.y - e.y) || 1, go = d <= EDGE ? 1 : FLEES * dt / d;
		// A rush stops at the edge.
		const into = (e.vx * (to.x - e.x) + e.vy * (to.y - e.y)) / d;
		if (into < 0) { e.vx -= into * (to.x - e.x) / d; e.vy -= into * (to.y - e.y) / d; }
		if (d > EDGE || now.left <= 0) e.stun = Math.max(e.stun, DAZZLED);
		e.x += (to.x - e.x) * go;
		e.y += (to.y - e.y) * go;
	}
}
