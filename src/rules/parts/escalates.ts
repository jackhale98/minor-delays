import { more, sounds, way, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { bring, mix, roomy } from '../growth.ts';
import { clamp, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick } from '../random.ts';
import type { Fight, Growth, Sim, ThingHere } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * A moving staircase that only ever comes down. It's one of the room's own things, with a box, and its foot is at the right end of that when
 * `way` is 1. Growth stands on it in lots of `many`, `every` so many seconds, and walks off at the bottom. She can
 * jam it from beside its foot. Then it stops for `stays` seconds with everybody still on it, because it hasn't crossed their minds to walk.
 * It never hurts anybody, and once it's going again it takes `cools` seconds before she can do that again.
 */
export interface Escalates { do: 'escalates'; thing: string; way: 1 | -1; speed: number; first: number; every: number; many: number; stays: number; cools: number; /** What's on the button that jams it. */ button: string; sounds?: Noises }
/** How far it's gone. How many of this lot are still to get on and how far until there's a step for the next, or the seconds until the next lot. How long it's jammed for, and until it can be. What's left of a line of small ones, and which of them went last. */
export interface Stairs { gone: number; more: number; free: number; next: number; jammed: number; cools: number; line: { kind: string; left: number; after: number } | null }
export type Doing = Always<Escalates, Stairs>;

export const shape = { thing: word, way, speed: more, first: more, every: more, many: whole, stays: more, cools: more, button: word, sounds };

/** How much of it's level at the bottom, how steep the rest is, and how far up its box from the front the middle of the steps is. */
export const FLAT = 16, STEEP = 0.72, IN = 8;
/** How far one stands behind another, and small ones behind each other. */
const APART = { most: 25, small: 9 };
/** How far past the end of it they're off it, and how fast something dropped on it comes down. */
const OFF = 9, DROPS = 90;
/** How long everybody on it rocks when it stops dead, how fast, and how far, and how often they look round after that. */
const LURCH = { takes: 0.5, fast: 22, far: 3 }, LOOKS = 3.1;
/** How near its foot she has to be to jam it, along and down, and how far in front of it she stands to. */
export const NEAR = { wide: 34, deep: 34 }, STANDS = { x: 15, y: 13 };
/** It's worth jamming with this many on it. How long before the first is off it the bots leave it at the latest. */
const WORTH = 2, LATE = 0.7;
/** How much floor it needs past its foot and in front of it, how long it has to be, and how much it leaves at each end of a room she can walk into there, and beside a doorway in the back wall. */
const ROOM = { foot: 34, front: 30, long: 90, ends: 40, door: 24 };

const thingOf = ({ things }: Pick<Fight, 'things'>, { thing }: Escalates): ThingHere | undefined => things.find((t) => t.kind === thing && t.box);
export const wrong = (c: FightContent, part: Escalates, r: Room | null): string[] => {
	if (!r) return [`its ${part.thing} goes in a room, and not along a stretch of line.`];
	const it = r.things.find((t) => t.thing === part.thing);
	if (!it?.box) return [`growth comes down its ${part.thing}, so that has to be one of the room's things, with a box.`];
	const [left, top, right, bottom] = it.box, foot = part.way > 0 ? right : left, past = foot + part.way * ROOM.foot, [from, to] = [Math.min(left, past), Math.max(right, past)], inWay = ({ x, y }: At, by: number) => x > from - by && x < to + by && y > top - by && y < bottom + by;
	return [
		...(right - left < ROOM.long ? [`its ${part.thing} has to be at least ${ROOM.long} pixels long.`] : []),
		...(from < WALL || to > r.width - WALL ? [`its ${part.thing} has no floor to get off onto.`] : []),
		...(bottom > r.bottom - ROOM.front ? [`its ${part.thing} needs ${ROOM.front} pixels of floor in front of it.`] : []),
		...(r.kind === 'beyond' && (left < ROOM.ends || right > r.width - ROOM.ends || (r.back !== undefined && r.back > left - ROOM.door && r.back < right + ROOM.door)) ? [`its ${part.thing} is across a way into the room.`] : []),
		...(r.kind === 'beyond' && top > r.top ? [`its ${part.thing} has to be up against the back wall, or somebody could get shut in behind it.`] : []),
		...taken(r).filter((o) => inWay(o, 12)).map((o) => `${o.what} is in the way of its ${part.thing}.`),
		...r.things.filter((t) => t !== it && t.thing && c.things[t.thing]?.solid && !t.box && inWay(t, (t.size ?? c.things[t.thing]!.size) + 6)).map((t) => `its ${t.thing} is in the way of its ${part.thing}.`)
	];
};

/** How long it is, along the floor. */
export const long = (box: ThingHere['box']): number => box![2] - box![0];
/** Where somebody stands who's come this far down it. */
export function on(box: ThingHere['box'], way: 1 | -1, far: number): At {
	const [left, , right, bottom] = box!;
	return { x: way > 0 ? left + far : right - far, y: bottom - IN - Math.max(0, right - left - FLAT - far) * STEEP };
}
/** Whoever's on it, whoever's lowest first. */
export const riding = ({ growth }: Pick<Fight, 'growth'>): Growth[] => growth.filter((e) => e.rides !== undefined && e.health > 0).sort((a, b) => b.rides! - a.rides!);
/** In front of its foot. */
const foot = ([left, , right, bottom]: NonNullable<ThingHere['box']>, way: 1 | -1): At => ({ x: way > 0 ? right : left, y: bottom });

export const begins = ({ first }: Escalates): Stairs => ({ gone: 0, more: 0, free: 0, next: first, jammed: 0, cools: 0, line: null });
/** It never hurts anybody. */
export const soon = (): number => Infinity;
/** It lets growth in, so it waits when everything's stopped. */
export const waits = true;

/** The next one gets on at the top. */
function board(s: Sim, { part, now }: Doing, box: ThingHere['box']): void {
	const { enemies } = s.content, up = (kind: string, more: Partial<Growth> = {}) => { const { x, y } = on(box, part.way, 0); return bring(s, kind, x, y, { rides: 0, face: part.way, ...more }, 0); };
	if (now.line) {
		now.line.after = up(now.line.kind, { after: now.line.after }).id;
		if (--now.line.left <= 0) now.line = null;
	} else {
		now.more--;
		const kind = roomy(s) ? pick(s.run, mix(s).filter(([id]) => !enemies[id]!.rooted && enemies[id]!.behavior.do !== 'hang')) : undefined, { comes = 1 } = kind ? enemies[kind]! : {};
		if (kind) { const { id } = up(kind); if (comes > 1) now.line = { kind, left: comes - 1, after: id }; }
	}
	now.free += now.line ? APART.small : APART.most;
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, t = thingOf(fight, part), done = rests(fight);
	if (!t || !dt) return;
	const all = long(t.box), go = part.speed * dt;
	// Whatever's dropped on it comes down the steps to where she can get it, whether they're going or not.
	for (const h of fight.hearts) if (h.x > t.box![0] && h.x < t.box![2] && h.y < t.box![3]) {
		const far = (part.way > 0 ? h.x - t.box![0] : t.box![2] - h.x) + DROPS * dt, end = foot(t.box!, part.way);
		Object.assign(h, far >= all ? { x: end.x + part.way * OFF, y: end.y + 4 } : on(t.box, part.way, far));
	}
	const rides = riding(fight);
	for (const e of rides) { Object.assign(e, { vx: 0, vy: 0 }); e.stun = Math.max(0, e.stun - dt); }
	now.cools = Math.max(0, now.cools - dt);
	if (now.jammed > 0) {
		if ((now.jammed -= dt) > 0 && !done) {
			// They're thrown about by it stopping, and then they stand there and look around for somebody to do something about it.
			const ago = part.stays - now.jammed, rocks = ago < LURCH.takes ? Math.sin(ago * LURCH.fast) * LURCH.far * (1 - ago / LURCH.takes) : 0;
			for (const e of rides) { Object.assign(e, on(t.box, part.way, e.rides! + rocks)); if (ago > LURCH.takes) e.face = Math.sin(now.jammed * LOOKS + e.id * 2.4) > 0 ? 1 : -1; }
			return;
		}
		for (const e of rides) e.face = part.way;
		Object.assign(now, { jammed: 0, cools: part.cools });
		noise(s, part.sounds?.over, foot(t.box!, part.way));
	}
	now.gone += go;
	for (const e of rides) {
		e.rides! += go;
		if (e.rides! < all) { Object.assign(e, on(t.box, part.way, e.rides!)); continue; }
		// Off it, and on their way like anybody else.
		delete e.rides;
		Object.assign(e, { x: foot(t.box!, part.way).x + part.way * OFF });
	}
	if (done) { now.more = 0; now.line = null; return; }
	if (now.more > 0 || now.line) { for (now.free -= go; now.free <= 0 && (now.more > 0 || now.line);) board(s, here, t.box); }
	else if ((now.next -= dt) <= 0) Object.assign(now, { more: part.many, free: 0, next: part.every });
}

/** She can jam it from beside its foot, if it's going. */
export function offers({ fight }: Sim, { part, now }: Doing): At | null {
	const t = thingOf(fight, part), p = fight.player;
	if (!t || now.jammed > 0 || now.cools > 0 || rests(fight) || fight.over) return null;
	const at = foot(t.box!, part.way);
	return Math.abs(p.x - at.x) < NEAR.wide && p.y < at.y + NEAR.deep ? at : null;
}
export function pressed(s: Sim, { part, now }: Doing): void {
	now.jammed = part.stays;
	noise(s, part.sounds?.comes, foot(thingOf(s.fight, part)!.box!, part.way));
}
/** Seconds until the first one's off it, and whether enough of them are on it to make stopping it worth the walk. */
const first = (s: Pick<Sim, 'fight'>, { part }: Doing): number => { const t = thingOf(s.fight, part), [e] = riding(s.fight); return t && e ? (long(t.box) - e.rides!) / part.speed : Infinity; };
const full = ({ fight }: Pick<Sim, 'fight'>): boolean => riding(fight).length >= WORTH;
/** Once they're all on it, or the first of them's about to get off. */
export const worth = (s: Sim, here: Doing): boolean => full(s) && ((here.now.more <= 0 && !here.now.line) || first(s, here) < LATE);
/** By its foot, before the first of them gets there. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, t = thingOf(s.fight, part);
	if (!t || now.jammed > 0 || now.cools > 0 || rests(s.fight) || !full(s)) return [];
	const at = foot(t.box!, part.way);
	return [{ x: at.x + part.way * STANDS.x, y: at.y + STANDS.y, left: first(s, here) }];
}
/** How near it is to going again: 0 while it's well and truly stuck, and up to 1 as it works loose. */
export const loose = ({ now }: Doing): number => (now.jammed > 0 ? clamp(1 - now.jammed / LOOSENS, 0, 1) : 0);
const LOOSENS = 1.6;
