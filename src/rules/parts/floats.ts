import { amount, list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { clamp, noise } from '../hits.ts';
import { type Always, type Noises, rests } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { place, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Water that runs along the room between two `rows` of the floor, and what floats in it: a `thing` at each of `at`, `long` by `deep` on the floor. It all goes along at `speed`, and every `turns` seconds the water slows down and runs the other way.
 * Nothing that floats stops anybody. Whoever walks into one pushes it out of the way, and it finds its own way back to its row.
 * `water` is something wet from things/, so it does whatever that does.
 */
export interface Floats { do: 'floats'; water: string; rows: [number, number]; from: number; thing: string; at: [number, number][]; long: number; deep: number; speed: number; turns: number; way: number; /** Where the rain comes in at the left end and the right, for the picture: how far along, and how far down the wall. It's heavier at the end the water's running from. */ pours?: [[number, number], [number, number]]; sounds?: Noises }
/** One of them: its thing in the room, its own row, and where it's got to, for when she comes back in. */
export interface Boat { id: number; home: number; x: number; y: number }
/** How long until the water turns, which way it's going, and everything in it. */
export interface Floating { left: number; way: number; water: number | null; boats: Boat[] }
export type Doing = Always<Floats, Floating>;

export const shape = { water: word, rows: list(amount, 2), from: amount, thing: word, at: list(list(number, 2), 1), long: more, deep: more, speed: more, turns: more, way: number, pours: maybe(list(list(number, 2), 2)), sounds };

/** How big she is, and how much of its size growth takes up. */
const HER = 4, GIRTH = 0.6;
/** How fast one finds its row again, how fast it slips round somebody who's in its way, and how fast it goes along when she's pushed it up against the side. */
const BACK = 0.5, SLIPS = 26, SHOVED = 90;
/** How much of the way growth that walks into one moves it, and is moved. */
const GIVES = 0.7;

export function wrong(c: FightContent, { water, rows: [top, bottom], thing, at, deep, from, turns }: Floats, r: Room | null): string[] {
	if (!r) return ['things float in a room, and not along a stretch of line.'];
	return [
		...(c.things[water]?.wet ? [] : [`its water is "${water}", and there's nothing wet called that in content/things/.`]),
		...(c.things[thing] && !c.things[thing]!.solid ? [] : [`what floats is "${thing}", which has to be in content/things/, and nobody can be stopped by it.`]),
		...(top >= bottom || top < r.top || bottom > r.bottom || from > r.width ? ['its water isn\'t all on the floor.'] : []),
		...(turns < SLOWS * 2 ? [`its water turns every ${turns} seconds, and it takes ${SLOWS * 2} to slow down and get going again.`] : []),
		...at.filter(([, y]) => y - deep / 2 < top || y + deep / 2 > bottom).map(([x, y]) => `its ${thing} at ${x}, ${y} isn't in the water.`)
	];
}

export const begins = ({ at, turns, way }: Floats): Floating => ({ left: turns, way, water: null, boats: at.map(([x, y]) => ({ id: -1, home: y, x, y })) });
/** It's all been going on without her. */
export function back({ part: { turns, speed }, now }: Doing, away: number): Floating {
	let { left, way } = now, off = 0;
	for (let t = away; t > 0;) { const on = Math.min(t, left); off += drifts({ speed: way * speed, left, turns }, on); t -= on; if ((left -= on) <= 0) { left = turns; way = -way; } }
	return { left, way, water: null, boats: now.boats.map((b) => ({ ...b, id: -1, x: b.x + off, y: b.home })) };
}
export const soon = (): number => Infinity;

/** How long it takes to slow right down before it turns, and to get going again the other way. */
export const SLOWS = 2;
/** How much of its pace the water has, with so long until it turns. */
export const pace = (left: number, turns: number): number => clamp(Math.min(left, turns - left) / SLOWS, 0, 1);
/** How far it goes in the first so many seconds after it's turned, for each pixel a second. */
function gone(t: number, turns: number): number { const all = turns - SLOWS; return t < SLOWS ? t * t / 2 / SLOWS : t < all ? t - SLOWS / 2 : all - Math.max(0, turns - t) ** 2 / 2 / SLOWS; }
/** How far along something that floats is going to be in so many seconds, if nobody gets in its way. */
export function drifts({ speed, left, turns }: NonNullable<ThingHere['floats']>, later: number): number { const was = gone(turns - left, turns); return speed * (later < left ? gone(turns - left + later, turns) - was : gone(turns, turns) - was - gone(later - left, turns)); }

/** How far along the water itself is from where it turns, for each pixel a second it goes at. */
export const along = ({ part: { turns, way }, now }: Doing): number => { const was = gone(turns - now.left, turns); return way * (now.way === Math.sign(way) ? was : gone(turns, turns) - was); };

/** Puts one somewhere. */
function puts(t: ThingHere, { long, deep }: Floats, x: number, y: number): void { Object.assign(t, { x, y, box: [x - long / 2, y - deep / 2, x + long / 2, y + deep / 2] }); }
/** Gets somebody and one of them out of each other, the shorter way. `gives` is how much of that it's the boat that moves. */
function parts(t: ThingHere, part: Floats, who: At, size: number, gives: number, dt: number): boolean {
	const dx = who.x - t.x, dy = who.y - t.y, inX = part.long / 2 + size - Math.abs(dx), inY = part.deep / 2 + size - Math.abs(dy);
	if (inX <= 0 || inY <= 0) return false;
	const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
	let { x, y } = t;
	if (inX < inY) { x -= sx * inX * gives; who.x += sx * inX * (1 - gives); y -= sy * SLIPS * dt; } else { y -= sy * inY * gives; who.y += sy * inY * (1 - gives); }
	puts(t, part, x, y);
	return true;
}
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content } = s, { rows: [top, bottom], deep, long, from, speed } = part;
	if (!fight.things.some((t) => t.id === now.water)) {
		place(s, part.water, fight.width / 2, (top + bottom) / 2, undefined, null, undefined, [from, fight.width]);
		const water = fight.things.at(-1)!;
		Object.assign(water, { lean: 0, rows: [top, bottom] });
		now.water = water.id;
		for (const b of now.boats) { place(s, part.thing, b.x, b.y); const t = fight.things.at(-1)!; puts(t, part, b.x, b.y); b.id = t.id; }
	}
	if (rests(fight)) fight.things.find((t) => t.id === now.water)!.still = true;
	if ((now.left -= dt) <= 0) { now.left = part.turns; now.way = -now.way; noise(s, part.sounds?.comes, fight.player); }
	const all = now.boats.flatMap((b) => { const t = fight.things.find((o) => o.id === b.id); return t ? [{ b, t }] : []; });
	const inside = (t: ThingHere) => puts(t, part, clamp(t.x, from + long / 2, fight.width - WALL / 2 - long / 2), clamp(t.y, top + deep / 2, bottom - deep / 2));
	const goes = now.way * speed * pace(now.left, part.turns) * dt;
	for (const { b, t } of all) {
		t.floats = { speed: now.way * speed, left: now.left, turns: part.turns };
		puts(t, part, t.x + goes, t.y + (b.home - t.y) * BACK * dt);
		const p = fight.player;
		for (const e of fight.growth as Growth[]) if (e.health > 0 && !content.enemies[e.kind]!.rooted && !aloft(s, e)) parts(t, part, e, content.enemies[e.kind]!.size * GIRTH, GIVES, dt);
		parts(t, part, p, HER, 1, dt);
		inside(t);
		// Up against the side with nowhere left to go, it's off along the water, and she's past it.
		if (Math.abs(p.x - t.x) < long / 2 + HER && Math.abs(p.y - t.y) < deep / 2 + HER) { puts(t, part, t.x + (p.x < t.x ? 1 : -1) * SHOVED * dt, t.y); inside(t); }
	}
	for (const [i, { t }] of all.entries()) for (const { t: o } of all.slice(i + 1)) {
		const inX = long - Math.abs(o.x - t.x), inY = deep - Math.abs(o.y - t.y);
		if (inX > 0 && inY > 0) { const way = o.x < t.x ? -1 : 1; puts(t, part, t.x - way * inX / 2, t.y); puts(o, part, o.x + way * inX / 2, o.y); inside(t); inside(o); }
	}
	for (const { b, t } of all) Object.assign(b, { x: t.x, y: t.y });
}
