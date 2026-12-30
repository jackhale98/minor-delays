import { fields, list, more, number, share, sounds, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { aloft } from '../habits.ts';
import { noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A stretch of floor that was never wired. Growth has nothing to feed on in there, so whatever hits it hurts it `times` over, and it only has
 * this much of its `pace`. It's too dark to see more than its eyes until it's within `sees` of her.
 * The lights in the rest of the room are on one plug. With that out it's all like that, until something's come and plugged it back in. The
 * nearest that can walk goes, and if she sees to that one the next does. It's out for `least` seconds whatever happens, and `most` at the
 * longest, and it's `cools` seconds more before she can pull it again.
 */
export interface Starves { do: 'starves'; where: Box; times: number; pace: number; sees: number; plug: At; /** What's on the button that pulls it. */ button: string; least: number; most: number; cools: number; sounds?: Noises }
/** Who's gone weak, by their ids. How long the plug's been out, if it is, who's on the way to it, and how long until she can pull it again. */
export interface Starved { ids: number[]; out: number | null; goes: number | null; cools: number }
export type Doing = Always<Starves, Starved>;

export const shape = { where: list(number, 4), times: more, pace: share, sees: more, plug: fields<At>({ x: number, y: number }), button: word, least: more, most: more, cools: more, sounds };
/** It never does anything to her. */
export const spares = true;
export const soon = (): number => Infinity;

/** The least floor there has to be on the other side of it, or there'd be nowhere that isn't. */
const REST = 120;
/** How near the plug she has to be to pull it, and how near anything else has to be to put it back. */
export const NEAR = 34, PUTS = 12;
/** The bots go over to it from this far. */
const WALKS = 230;

export function wrong(_: FightContent, { where: [left, top, right, bottom], times, plug, least, most }: Starves, r: Room | null): string[] {
	if (!r) return ['it\'s part of a room that was never wired, and not of a stretch of line.'];
	return [
		...(left >= right || top >= bottom || left < 0 || right > r.width || top < r.top || bottom > r.bottom ? ['the part with no wires is left, top, right and bottom, in that order, and all of it\'s floor.'] : []),
		...(Math.max(left, r.width - right) < REST ? ['the rest of the room has to have some wires in it.'] : []),
		...(times < 1 ? ['growth is weaker in there, so a hit counts for more than once.'] : []),
		...(plug.x < 14 || plug.x > r.width - 14 || plug.y < r.top || plug.y > r.bottom ? ['its plug has to be somewhere she can get to.'] : []),
		...(least > most ? ['its plug is out for longer at the least than at the most.'] : []),
		...taken(r).filter((o) => o.what !== 'where she starts' && Math.hypot(o.x - plug.x, o.y - plug.y) < 20).map(({ what }) => `${what} is in the way of its plug.`)
	];
}

export const within = ([left, top, right, bottom]: Box, { x, y }: At): boolean => x > left && x < right && y > top - 1 && y < bottom + 1;
/** Whether it's gone weak. What's overhead has the ceiling to feed on. */
export const starved = (s: Pick<Sim, 'content' | 'fight'>, { part, now }: Doing, e: Growth): boolean => !rests(s.fight) && (now.out !== null || within(part.where, e)) && !aloft(s, e);

export const begins = (): Starved => ({ ids: [], out: null, goes: null, cools: 0 });
const far = (at: At, { x, y }: At) => Math.hypot(at.x - x, at.y - y);
/** Whether it could go and plug it in. */
const could = (s: Pick<Sim, 'content'>, e: Growth): boolean => { const { rooted, behavior } = s.content.enemies[e.kind]!; return e.health > 0 && !e.asleep && !rooted && !aloft(s, e) && e.rides === undefined && 'speed' in behavior; };
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, was = now.ids, { growth } = s.fight;
	if (now.out === null) now.cools = Math.max(0, now.cools - dt);
	else {
		now.out += dt;
		const able = growth.filter((e) => could(s, e)), one = able.find((e) => e.id === now.goes) ?? able.sort((a, b) => far(a, part.plug) - far(b, part.plug))[0];
		now.goes = one?.id ?? null;
		if (rests(s.fight) || now.out >= part.most || (now.out >= part.least && one && one.stun <= 0 && far(one, part.plug) < PUTS)) { Object.assign(now, { out: null, goes: null, cools: part.cools }); noise(s, part.sounds?.over, part.plug); }
	}
	now.ids = growth.filter((e) => e.health > 0 && !e.asleep && starved(s, here, e)).map(({ id }) => id);
	// With the plug out they've all gone weak at once, and that's been heard already.
	const one = now.out === null && growth.find((e) => now.ids.includes(e.id) && !was.includes(e.id) && !s.content.enemies[e.kind]!.rooted);
	if (one) noise(s, part.sounds?.comes, one);
}
export const slows = (s: Sim, here: Doing, e: Growth): number => (starved(s, here, e) ? here.part.pace : 1);
export const softens = (s: Sim, here: Doing, e: Growth): number => (starved(s, here, e) ? here.part.times : 1);
/** Whoever's on the way to the plug has nothing else on its mind. */
export const wants = (_: Sim, { part, now }: Doing, e: Growth): At | null => (e.id === now.goes ? part.plug : null);
export const leads = (e: Growth, { now }: Doing): boolean => e.id === now.goes;

/** She can pull it from beside it, if it's in. */
export const offers = ({ fight }: Sim, { part, now }: Doing): At | null => (now.out !== null || now.cools > 0 || rests(fight) || fight.over || far(fight.player, part.plug) > NEAR ? null : part.plug);
export function pressed(s: Sim, { part, now }: Doing): void { Object.assign(now, { out: 0, goes: null }); noise(s, part.sounds?.warns, part.plug); }
/** With a nest still going, or a few of them about. */
export const worth = ({ fight, content }: Sim): boolean => fight.growth.some((e) => content.enemies[e.kind]!.rooted) || fight.growth.length > 2;
export function helps(s: Sim, { part, now }: Doing): Help[] {
	return now.out !== null || now.cools > 0 || rests(s.fight) || !worth(s) || far(s.fight.player, part.plug) > WALKS ? [] : [{ ...part.plug, left: Infinity }];
}
