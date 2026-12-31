import { fields, list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { aloft } from '../habits.ts';
import { frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * An asphalt floor, and at `heater` what road crews soften it with. She turns that on and the floor's soft for `heats` seconds, everywhere but
 * on what's `firm`. Growth goes in after `sinks` seconds on it. Then it does nothing and nothing hits it, and it's stuck there until the floor's
 * been hard again for `keeps` seconds. A nest only goes in as far as its door, so nothing comes out of it, and she can still get at the rest of
 * it. Whatever has no more health than `bears` runs over the top. It gets her by the boots too if she stands
 * on it for `holds` seconds. Walking for a moment gets her out, or a dash. The heater has to cool for `cools` seconds before it'll go again.
 * So she waits for a crowd, turns it on, and has the nests to herself.
 */
export interface Sinks { do: 'sinks'; firm: Box[]; heater: At; /** What's on the button that turns it on. */ button: string; /** What she's told the first time she does. */ hint?: string; heats: number; sinks: number; bears: number; keeps: number; holds: number; cools: number; sounds?: Noises }
/** How long the floor's soft for, and until the heater's cool. How long each growth has been on it, and how much longer whoever's in it is once it's hard. How far in her boots are, as a share, and where they're held. */
export interface Sunk { soft: number; cools: number; on: { id: number; for: number }[]; in: { id: number; left: number }[]; boots: number; held: { x: number; y: number; pulls: number } | null }
export type Doing = Always<Sinks, Sunk>;

export const shape = { firm: list(list(number, 4)), heater: fields<At>({ x: number, y: number }), button: word, hint: maybe(word), heats: more, sinks: more, bears: more, keeps: more, holds: more, cools: more, sounds };
/** It never does her any harm. */
export const spares = true;
export const soon = (): number => Infinity;

/** How long she has to walk before her boots come out. It's less than anything takes to wind up. */
export const PULLS = 0.35;
/** The least she can have to stand on it. A volley takes less. */
const STAND = 1;
/** How near the heater she has to be. */
export const NEAR = { wide: 26, deep: 34 };
/** How long the last of it takes to come out, one after another, so they don't all come at once. */
const APART = 0.5;
/** How many have to be about before a bot turns it on, and before it goes over there. */
const WORTH = 3, WALKS = 3;

export function wrong(_: FightContent, { firm, heater, holds }: Sinks, r: Room | null): string[] {
	if (!r) return ['a floor that goes soft is in a room, and not along a stretch of line.'];
	return [
		...(firm.every(([left, top, right, bottom]) => left < right && top < bottom && left >= 0 && right <= r.width && top >= r.top && bottom <= r.bottom) ? [] : ['what stays firm is left, top, right and bottom, in that order, and all of it\'s floor.']),
		...(holds < STAND ? [`she can't stand on it for as long as ${STAND} second.`] : []),
		...(heater.x < 14 || heater.x > r.width - 14 || heater.y < r.top || heater.y > r.bottom ? ['its heater has to be somewhere she can get to.'] : []),
		...taken(r).filter((o) => o.what !== 'where she starts' && Math.hypot(o.x - heater.x, o.y - heater.y) < 20).map(({ what }) => `${what} is in the way of its heater.`)
	];
}

const within = ([left, top, right, bottom]: Box, { x, y }: At): boolean => x > left && x < right && y > top - 1 && y < bottom + 1;
/** Whether it's soft there now. */
export const soft = ({ part, now }: Doing, at: At): boolean => now.soft > 0 && !part.firm.some((b) => within(b, at));
/** Whether it'd go in, wherever it is. */
const heavy = (s: Pick<Sim, 'content' | 'fight'>, { bears }: Sinks, e: Growth): boolean => e.health > 0 && !e.asleep && !e.flung && e.rides === undefined && e.full > bears && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);

/** Whether it's a nest that's in up to its door. */
export const stuck = ({ content, fight }: Pick<Sim, 'content' | 'fight'>, here: Doing, e: Growth): boolean => !rests(fight) && e.health > 0 && !e.asleep && !e.under && !!content.enemies[e.kind]!.rooted && soft(here, e);

export const begins = (): Sunk => ({ soft: 0, cools: 0, on: [], in: [], boots: 0, held: null });
/** It sets and cools while she's out of the room, and whoever's in it climbs out. */
export const back = ({ part, now: { soft, cools, in: stuck } }: Doing, away: number, now: ReadonlyMap<number, number>): Sunk => {
	const since = away - soft;
	return { ...begins(), soft: Math.max(0, -since), cools: Math.max(0, soft > 0 ? (since > 0 ? part.cools - since : 0) : cools - away), in: stuck.flatMap((o) => { const id = now.get(o.id), left = o.left - Math.max(0, since); return id === undefined || left <= 0 ? [] : [{ id, left }]; }) };
};
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player, over = rests(fight), stopped = frozen(fight);
	if (over) Object.assign(now, { soft: 0, cools: 0, in: now.in.map((o) => ({ ...o, left: 0 })) });
	else if (now.soft > 0) { if ((now.soft -= dt) <= 0) { now.cools = part.cools; noise(s, part.sounds?.over, part.heater); } }
	else if (now.cools > 0) now.cools -= dt;
	for (const o of now.in) {
		const e = fight.growth.find((g) => g.id === o.id);
		if (!e || e.health <= 0) { o.left = 0; continue; }
		if (now.soft <= 0 && !stopped) o.left -= dt;
		if (o.left <= 0) { delete e.under; e.stun = Math.max(e.stun, 0.4); } else e.under = true;
	}
	now.in = now.in.filter((o) => o.left > 0);
	for (const e of fight.growth) if (stuck(s, here, e)) e.stun = Math.max(e.stun, 0.1);
	now.on = stopped ? now.on : fight.growth.filter((e) => heavy(s, part, e) && soft(here, e)).map((e) => ({ id: e.id, for: (now.on.find((o) => o.id === e.id)?.for ?? 0) + dt }));
	for (const o of now.on) if (o.for >= part.sinks) {
		const e = fight.growth.find((g) => g.id === o.id)!;
		Object.assign(e, { under: true, vx: 0, vy: 0, thrown: false, stage: 0 });
		now.in.push({ id: e.id, left: part.keeps + (now.in.length % 4) * APART });
	}
	now.on = now.on.filter((o) => o.for < part.sinks);
	// Her boots go in while she stands, and come out quicker than that.
	const on = !over && soft(here, p), walks = p.still <= 0;
	if (!on || p.dashing > 0) return void Object.assign(now, { held: null, boots: 0 });
	if (now.held) {
		if (walks && (now.held.pulls += dt) >= PULLS) Object.assign(now, { held: null, boots: 0 });
		else Object.assign(p, { x: now.held.x, y: now.held.y });
		return;
	}
	now.boots = walks ? Math.max(0, now.boots - dt * 2) : Math.min(1, now.boots + dt / part.holds);
	if (now.boots >= 1) { now.held = { x: p.x, y: p.y, pulls: 0 }; noise(s, part.sounds?.comes, p); }
}
/** What's in it isn't stuck, as far as anything that sees to that knows. */
export const leads = (e: Growth, { now }: Doing): boolean => now.in.some((o) => o.id === e.id);

/** She can turn it on from beside it or in front of it, once it's cool. */
export const offers = ({ fight }: Sim, { part: { heater }, now }: Doing): At | null => (now.soft > 0 || now.cools > 0 || rests(fight) || fight.over || Math.abs(fight.player.x - heater.x) > NEAR.wide || fight.player.y > heater.y + NEAR.deep ? null : heater);
export function pressed(s: Sim, { part, now }: Doing): void { now.soft = part.heats; noise(s, part.sounds?.warns, part.heater); }
const crowd = (s: Sim, part: Sinks) => s.fight.growth.filter((e) => heavy(s, part, e)).length;
export const worth = (s: Sim, { part }: Doing): boolean => crowd(s, part) >= WORTH;
/** By the heater, once there's a crowd. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	return now.soft > 0 || now.cools > 0 || rests(s.fight) || crowd(s, part) < WALKS ? [] : [{ x: part.heater.x, y: part.heater.y + 14, left: Infinity }];
}
