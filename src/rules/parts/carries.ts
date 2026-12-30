import { amount, list, more, way } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { CLEAR, taken } from '../course.ts';
import { aloft } from '../habits.ts';
import type { Always } from '../parts.ts';
import type { Sim } from '../state.ts';

/** A belt in the floor carries whatever's on it to one end, right when `way` is 1. She can stand still on it, so she can fire. Growth that comes off the end needs `trips` seconds to find its feet. */
export interface Carries { do: 'carries'; box: Box; way: 1 | -1; speed: number; trips: number }
/** How far it's moved. */
export interface Moved { far: number }
export type Doing = Always<Carries, Moved>;

/** How much floor there has to be past each end of it. Growth and she both need somewhere to get off. */
const BESIDE = 40;

export const shape = { box: list(amount, 4), way, speed: more, trips: more };
export function wrong(c: FightContent, { box: [left, top, right, bottom] }: Carries, r: Room | null): string[] {
	if (!r) return ['a belt goes in a room, and not along a stretch of line.'];
	if (left >= right || top >= bottom) return ['its belt is left, top, right and bottom, in that order.'];
	const on = (at: { x: number; y: number }, size = 0) => at.x > left - size && at.x < right + size && at.y > top - size && at.y < bottom + size;
	return [
		...(left < BESIDE || right > r.width - BESIDE || top < r.top || bottom > r.bottom ? [`its belt needs ${BESIDE} pixels of floor past each end.`] : []),
		...taken(r).filter((at) => on(at, at.what === 'a nest' ? CLEAR : 0)).map(({ what }) => `${what} is on its belt.`),
		// Nor may it carry her up against anything, and hold her there.
		...r.things.filter((t) => !t.box && t.thing && c.things[t.thing]?.solid && on(t, (t.size ?? c.things[t.thing]!.size) + CLEAR)).map((t) => `its ${t.thing} is in the way of its belt.`)
	];
}
/** It never hurts anybody. */
export const soon = (): number => Infinity;

export const begins = (): Moved => ({ far: 0 });

const inBox = ([l, t, r, b]: Box, { x, y }: { x: number; y: number }): boolean => x >= l && x <= r && y >= t && y <= b;
/** It moves what's on it and never touches how long she's stood still, so she can fire all the way along. */
export function step(s: Sim, { part: { box, way, speed, trips }, now }: Doing, dt: number): void {
	const { fight } = s, p = fight.player, along = way * speed * dt, lying = fight.things.filter((t) => t.left !== null && !t.box && !s.content.things[t.kind]!.solid);
	now.far += speed * dt;
	for (const o of [p, ...p.trail, ...p.again.flatMap((a) => a.trail), ...fight.hearts, ...fight.bait && fight.bait.by === undefined ? [fight.bait] : [], ...fight.coming, ...lying]) if (inBox(box, o)) o.x += along;
	for (const e of fight.growth) {
		if (e.asleep || e.flung || s.content.enemies[e.kind]!.rooted || aloft(s, e) || !inBox(box, e)) continue;
		e.x += along;
		// Off the end of it, onto a floor that isn't moving.
		if (way > 0 ? e.x > box[2] : e.x < box[0]) e.stun = Math.max(e.stun, trips);
	}
}
