import type { WeaponPart } from './content.ts';
import { aloft } from './habits.ts';
import { apart, clamp, gift, hit, nearest, push, say, wake } from './hits.ts';
import { DASH, SPEED, STEP } from './fight.ts';
import { ducked, stopped } from './parts.ts';
import type { Sim } from './state.ts';
import { flash, keepOut, parted, strikeThing, WALL } from './surroundings.ts';

// Something too heavy to use on the move. It goes up as a dash starts and comes down where that ends, so where she's going to stop is
// settled before she sets off. How she's charged goes into it, and nothing else lets go of that: standing still, she only holds it.

export type Slam = Extract<WeaponPart, { do: 'slam' }>;
type At = { x: number; y: number };

/** Seconds from the end of a dash until it hits the floor, and how long she's held there after if it hit anything. Another dash gets her out of either. */
export const HEFT = { falls: 0.05, stays: 0.2 };
/** How long everything stops for when it lands on something, and when that's right under it. */
const FELT = { some: 0.04, square: 0.08 };
/** How far past what it hits the floor shakes. */
const SHAKES = 45;
/** How long before her next short swing, once it's come down. */
const AFTER = 0.35;

/** How much of the way up or down it goes, for how far it is to the side. */
const LEANS = 0.3;

/** A moment of it coming down, or of her getting it up off the floor again. Returns whether this is when it hits. */
export function drop(s: Sim, dt: number): boolean {
	const p = s.fight.player, h = p.heft;
	if (!h) return false;
	if (h.falls > 0) { h.falls = h.falls - dt > 1e-6 ? h.falls - dt : 0; return !h.falls; }
	if ((h.stays -= dt) > 1e-6) return false;
	const { again } = h, part = heavy(s);
	if (!again || !part || s.fight.over) { delete p.heft; return false; }
	p.heft = { falls: 0, stays: HEFT.stays };
	comesDown(s, part, again.charge, again.much, true);
	return false;
}

/** Which way she faces once she's gone that way. Straight up or down, she keeps the side she was on. */
const side = (p: { face: number }, dx: number): number => (Math.abs(dx) > 0.2 ? Math.sign(dx) : p.face);
/** Where it lands for somebody standing there who was going that way: beside her, on the side she faces, and never through a wall or off the floor. */
export function under(s: Sim, from: At, way: { dx: number; dy: number }, ahead: number): At {
	const { fight } = s, at = { x: clamp(from.x + side(fight.player, way.dx) * ahead, WALL / 2, fight.width - WALL / 2), y: clamp(from.y + way.dy * ahead * LEANS, fight.top, fight.bottom) };
	return parted(s, from, at) ? { x: from.x, y: from.y } : at;
}
/** What she has that lands like that, if she has. */
export const heavy = ({ content, run }: Pick<Sim, 'content' | 'run'>): Slam | undefined => content.weapons[run.weapon]!.lands?.find((part) => part.do === 'slam');
/** How far from her it lands. Her own button brings it down where she is. */
export const ahead = (s: Sim, part: Slam): number => (part.ahead ? part.ahead + gift(s, 'handle') : 0);
/** How wide what it lands square on is. */
export const head = (s: Sim, part: Slam): number => part.head + (part.ahead ? gift(s, 'handle') / 2 : 0);
/** Where it'd land if she dashed now, and where she'd be. Drawn on the floor, and what the bots go by. */
export function lands(s: Sim, part: Slam, way: { dx: number; dy: number } = s.fight.player): At & { from: At } {
	const { fight, fight: { player: p } } = s, long = SPEED.dash * (DASH.lasts + STEP), far = { x: long, y: long * DASH.deep }, to = { x: clamp(p.x + way.dx * far.x, WALL, fight.width - WALL), y: clamp(p.y + way.dy * far.y, fight.top + 4, fight.bottom - 1) };
	keepOut(s, to, 4, false, true);
	return { ...under(s, to, way, ahead(s, part)), from: to };
}

/** It hits the floor. Returns whether there was anything there. With `twice`, this is the second time for the same dash. */
export function comesDown(s: Sim, part: Slam, charge: number, much: number, twice = false): boolean {
	const { fight } = s, p = fight.player, at = under(s, p, p, ahead(s, part)), wide = head(s, part), size = (e: { kind: string }) => s.content.enemies[e.kind]!.size;
	const near = fight.growth.filter((e) => e.health > 0 && !aloft(s, e) && !ducked(s, e) && apart(e, at) < part.reach + size(e) && !parted(s, at, e) && !stopped(s, e)), things = fight.things.filter((t) => t.health !== null && t.health > 0 && apart(t, at) < wide + t.size);
	// The one on her own button isn't wasted on nothing.
	if (!part.ahead && !near.length && !things.length) return false;
	const square = near.filter((e) => apart(e, at) < wide + size(e)), full = (part.damage + part.charged * charge) * much;
	say(s, { type: 'pound', x: at.x, y: at.y, reach: part.reach, much: part.ahead ? charge : 1, on: square.length });
	for (const e of near) {
		wake(s, e);
		const all = square.includes(e);
		// Something that hides behind what it carries is only safe from the front.
		if (!hit(s, e, full * (all ? 1 : part.rest), { touch: 'strike', from: at }) || e.health <= 0) continue;
		push(s, e, all ? p : at, part.force);
		if (!s.content.enemies[e.kind]!.rooted) { e.stun = Math.max(e.stun, part.stun); e.shoved = gift(s, 'wall') || undefined; }
	}
	// Right on top of something, it bounces, and she can be off again sooner.
	if (square.length && part.quick && !twice) p.dashWait *= 1 - part.quick;
	// The floor carries it to whatever's standing further off.
	const quake = gift(s, 'quake');
	if (quake) for (const e of fight.growth) if (e.health > 0 && !e.asleep && !aloft(s, e) && !s.content.enemies[e.kind]!.rooted && apart(e, at) < part.reach + SHAKES) e.stun = Math.max(e.stun, quake);
	for (const t of things) strikeThing(s, t, 'strike', full);
	flash(s, at);
	for (const o of fight.spits) if (apart(o, at) < part.reach) o.left = 0;
	// With nothing under it there's nothing to get it up off, so she can walk straight on.
	if (part.ahead && !near.length && !things.length) delete p.heft;
	if (near.length) fight.pause = Math.max(fight.pause, square.length ? FELT.square : FELT.some);
	p.fire = AFTER;
	const second = twice || !part.ahead || !near.length ? 0 : gift(s, 'second');
	if (second && p.heft) p.heft.again = { charge, much: much * second };
	// Her own button brings it down where she is, so she has that to get up off the floor as well.
	if (!part.ahead) p.heft ??= { falls: 0, stays: HEFT.stays };
	return true;
}

/** Not much of a swing, for whatever gets close while she waits to go again. Each one that lands winds her up for the next big one. */
export function swings(s: Sim, { damage, range, every, winds }: Extract<WeaponPart, { do: 'swing' }>): void {
	const p = s.fight.player, e = p.heft ? null : nearest(s, p, range + gift(s, 'handle'));
	if (p.fire > 0 || !e) return;
	p.fire = every;
	p.face = e.x > p.x ? 1 : -1;
	say(s, { type: 'swing', x: p.x, y: p.y, toX: e.x, toY: e.y });
	if (!hit(s, e, damage, { touch: 'strike', pushX: Math.sign(e.x - p.x) * 70, from: { x: p.x, y: p.y } }) || p.charge >= 1) return;
	p.charge = Math.min(1, p.charge + winds);
	if (p.charge >= 1) say(s, { type: 'full', x: p.x, y: p.y });
}
