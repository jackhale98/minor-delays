import { list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { clamp, frozen, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests, soon as dangers } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

/**
 * Fans along the back wall, in the middle of the room at these `fans`. They're off for `every` seconds, take `warns` seconds more to get up to
 * speed, and then there's wind from there to the front edge for as long as it `lasts`. Whatever hits growth with the wind behind it counts
 * `times` over. It takes growth along at about `pushes` pixels a second, the small ones faster than the big ones, and bait and cells with it,
 * and all of it stops at the edge. She has her boots on, so it only makes her faster or slower by `leans` while she's walking, and never takes
 * her up against anything that'd hurt her. Rivets and spit bend that way, until they're going at `drifts`. A rivet that's going that way
 * already only goes faster.
 */
export interface Blows { do: 'blows'; fans: number[]; every: number; warns: number; lasts: number; times: number; pushes: number; leans: number; drifts: number; /** What she's told the first time they start. */ hint?: string; sounds?: Noises }
/** The seconds until there's wind, less than nothing while there is. How much of it there is, from none to all of it, and how far it's blown altogether. */
export interface Wind { left: number; much: number; gone: number }
export type Doing = Always<Blows, Wind>;

export const shape = { fans: list(number), every: more, warns: more, lasts: more, times: more, pushes: more, leans: more, drifts: more, hint: maybe(word), sounds };
/** How fast it bends a rivet and spit, in pixels a second each second. How much of a rivet's way has to be down the wind for it to go straight, and how fast it's going in the end. */
const BENDS = { shot: 400, spit: 300 }, WITH = { from: 0.45, fast: 440, gains: 700 };
/** The size of growth that goes at just the speed it says. */
const USUAL = 6;
/** How long it takes to build up once it starts, and to die down. */
export const BUILDS = 0.8;
/** How long after one gust's heard the next one is, and how long before the end the last of them is, in seconds. */
const GUST = 1.4, SETTLES = 0.6;
/** How much of her walk she has at the most to spare for it, and how near it never takes her to what'd hurt her. */
const SPARE = 40, CLEAR = 16;
/** How near the edge bait and cells come to it. */
const SHORT = { bait: 6, cells: 12 };
/** How far down from her counts as downwind. */
const BELOW = 14;
/** How far from the wall the bots stand, and how near a nest has to be for one to make do with where it is. */
const BACK = 14, REACH = 110;

export function wrong(_: FightContent, { fans, leans, pushes, times }: Blows, r: Room | null): string[] {
	if (!r) return ['wind goes across a room, and not along a stretch of line.'];
	return [
		...(fans.length && fans.every((x) => x > 0 && x < r.width) ? [] : ['it has to have some fans, and they have to be on the wall.']),
		...(leans > SPARE ? [`its wind slows her by ${leans}, and she can spare ${SPARE}.`] : []),
		...(pushes <= leans ? ['its wind has to take growth along faster than it does her.'] : []),
		...(times < 1 ? ['a hit with the wind behind it has to count for once at the least.'] : [])
	];
}

/** It never hurts anybody. */
export const soon = (): number => Infinity;
export const begins = ({ every, warns }: Blows): Wind => ({ left: every + warns, much: 0, gone: 0 });

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content } = s, p = fight.player, { bottom, width, top } = fight, wall = { x: width / 2, y: top };
	if (frozen(fight)) return;
	if (rests(fight)) { now.left = part.every + part.warns; now.much = Math.max(0, now.much - dt / BUILDS); return; }
	const was = now.left;
	now.left -= dt;
	if (was > part.warns && now.left <= part.warns) noise(s, part.sounds?.warns, wall);
	if (was > 0 && now.left <= 0 && part.hint) say(s, { type: 'hint', of: part.do, says: part.hint, once: false, x: p.x, y: p.y });
	// One gust after another, so it's over when the fight is.
	if (now.left <= 0 && Math.ceil(-was / GUST) !== Math.ceil(-now.left / GUST) && now.left > SETTLES - part.lasts) noise(s, part.sounds?.comes, wall);
	if (now.left <= -part.lasts) { Object.assign(now, { left: part.every + part.warns, much: 0 }); noise(s, part.sounds?.over, wall); return; }
	const much = (now.much = clamp(Math.min(-now.left, part.lasts + now.left) / BUILDS, 0, 1)), goes = part.pushes * much * dt;
	if (!much) return;
	now.gone += goes;
	const hurts = fight.growth.some((e) => !e.asleep && e.y > p.y && Math.hypot(e.x - p.x, e.y - p.y) < content.enemies[e.kind]!.size + CLEAR) || dangers(s, { x: p.x, y: p.y + CLEAR }).some(({ left, still }) => !still && left < 1);
	if (p.still <= 0 && p.dashing <= 0 && !hurts) p.y = clamp(p.y + part.leans * much * dt, top, bottom);
	for (const o of fight.spits) if (o.vy < part.drifts) o.vy += BENDS.spit * much * dt;
	for (const o of fight.shots) {
		const fast = Math.hypot(o.vx, o.vy);
		if (o.vy > fast * WITH.from) { const more = Math.min(WITH.fast, fast + WITH.gains * much * dt) / fast; if (more > 1) { o.vx *= more; o.vy *= more; } } else if (o.vy < part.drifts) o.vy += BENDS.shot * much * dt;
	}
	if (fight.bait && fight.bait.by === undefined) fight.bait.y = Math.max(fight.bait.y, Math.min(bottom - SHORT.bait, fight.bait.y + goes));
	for (const h of fight.hearts) h.y = Math.max(h.y, Math.min(bottom - SHORT.cells, h.y + goes));
	for (const e of fight.growth) {
		if (e.asleep || e.flung || e.under || e.rides !== undefined || content.enemies[e.kind]!.rooted || aloft(s, e)) continue;
		e.y = clamp(e.y + goes * USUAL / content.enemies[e.kind]!.size, top + 3, bottom);
	}
}
/** It isn't stuck when it's only being blown about. */
export const leads = (_: Growth, { now }: Doing): boolean => now.much > 0;
/** Whether something there has the wind between it and somewhere. */
export const downwind = (from: { y: number }, to: { y: number }): boolean => to.y - from.y > BELOW;
/** Whatever hits it with the wind behind it hits it harder. */
export const softens = ({ fight }: Sim, { part, now }: Doing, e: Growth): number => (now.much > 0.5 && downwind(fight.player, e) ? part.times : 1);

/** Between the fans and the nearest nest, from when they start. */
export function helps({ fight, content }: Sim, { part, now }: Doing): Help[] {
	if (now.left > part.warns || rests(fight)) return [];
	const { player: p, top } = fight, far = (e: { x: number; y: number }) => Math.hypot(e.x - p.x, e.y - p.y), nests = fight.growth.filter((e) => e.nest && !e.asleep && content.enemies[e.kind]!.rooted);
	if (p.y < top + BACK * 2 && nests.some((e) => downwind(p, e) && far(e) < REACH)) return [];
	return nests.map((e) => ({ x: clamp(p.x, e.x - 50, e.x + 50), y: Math.max(top + BACK, e.y - 70), left: now.left + part.lasts, wide: 40 })).sort((a, b) => far(a) - far(b)).slice(0, 1);
}
