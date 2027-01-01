import type { WeaponPart } from './content.ts';
import { aloft } from './habits.ts';
import { apart, clamp, gift, hit, nearest, offFrom, push, say, wake } from './hits.ts';
import { DASH, SPEED, STEP } from './fight.ts';
import { aimed, ducked, lies, stopped } from './parts.ts';
import { ON, targets } from './parts/rattles.ts';
import type { Growth, Player, Sim } from './state.ts';
import { ends, flash, keepOut, parted, strikeThing, WALL } from './surroundings.ts';

// Something too heavy to use on the move. It comes down when she stops, on whatever's nearest or just ahead of her, as big as she's wound it up. A dash is the way to land it farther off, harder and straight
// away: it goes up as she sets off and comes down where that ends, so where she's going to stop is settled before she goes.

export type Slam = Extract<WeaponPart, { do: 'slam' }>;
type At = { x: number; y: number };

/** Seconds from the end of a dash until it hits the floor, and how long she's held there after if it hit anything. Another dash gets her out of either. */
export const HEFT = { falls: 0.05, stays: 0.2 };
/**
 * When she only stops. She stands for `waits`, then it goes up for `raises`, and walking on before it lands calls it off with nothing lost, so a thumb that's lifted to turn doesn't waste it. With less than `least`
 * wound up it stays where it is. She leans `leans` farther for something she was walking toward. `much` is how hard it lands next to a dash and `reach` how far, each from hardly wound to all the way.
 */
export const STOP = { waits: 0.08, raises: 0.1, least: 0.12, leans: 14, much: [0.25, 0.75], reach: [0.5, 1] } as const;
const grown = ([from, to]: readonly [number, number], charge: number): number => from + (to - from) * charge;
/** How long everything stops for when it lands on something, and when that's right under it. */
const FELT = { some: 0.04, square: 0.08 };
/** How much of it gets up through the floor to what's overhead. */
const UP = 0.3;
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
	p.heft = { falls: 0, stays: HEFT.stays, ...(again.stop && { stop: true }) };
	comesDown(s, part, again.charge, again.much, true);
	return false;
}

/** She's standing still. Once that's not just a turn, up it goes, unless `rests` says there's nothing to use it on yet. */
export function stops(s: Sim, rests: boolean): void {
	const p = s.fight.player;
	if (!p.wound || p.heft || p.thrown > 0 || p.still < STOP.waits || rests) return;
	delete p.wound;
	if (heavy(s) && p.charge >= STOP.least) p.heft = { falls: STOP.raises, stays: HEFT.stays * grown(STOP.reach, p.charge), stop: true };
}
/** She's off again, or something's thrown her, before it came down for a stop. She still has all of it. */
export function callsOff(p: Player): void { if (p.heft?.stop && p.heft.falls > 0) { delete p.heft; p.wound = true; } }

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
	const { fight, fight: { player: p } } = s, long = SPEED.dash * (DASH.lasts + STEP), far = { x: long, y: long * DASH.deep }, to = { x: clamp(p.x + way.dx * far.x, ends(fight), fight.width - ends(fight)), y: clamp(p.y + way.dy * far.y, fight.top + 4, fight.bottom - 1) };
	keepOut(s, to, 4, false, true);
	return { ...under(s, to, way, ahead(s, part)), from: to };
}

/** Where on the floor to bring it down for something. What's overhead feels it from right underneath, as far up the floor as she is. */
const foot = (s: Sim, e: Growth, from: At): At => lies(s, from, e) ?? { x: e.x, y: s.content.enemies[e.kind]!.overhead ? from.y : e.y };
/** How far it is from there to the nearest of it. */
const gapTo = (s: Sim, from: At, e: Growth): number => { const on = lies(s, from, e), off = offFrom(s, from, e) - s.content.enemies[e.kind]!.size; return on ? Math.min(off, apart(on, from)) : off; };
/** Where it'd land that many seconds from now if she only stopped, how far that reaches, and what it'd be for: the nearest thing it can get to, growth or a cover that's on its way up. With nothing there it's just ahead of her. Drawn on the floor too. */
export function stopsAt(s: Sim, part: Slam, charge: number, then = 0): At & { reach: number; to: At | null } {
	const p = s.fight.player, reach = part.reach * grown(STOP.reach, charge), off = (o: At) => apart(o, p);
	const far = (o: At) => ahead(s, part) + ((o.x - p.x) * p.dx + (o.y - p.y) * p.dy > off(o) / 2 ? STOP.leans : 0), gap = (e: Growth) => gapTo(s, p, e);
	// The nearest might be behind her, and only what she's going toward is worth leaning for.
	const e = [ahead(s, part), ahead(s, part) + STOP.leans].map((n) => nearest(s, p, n + reach) ?? s.fight.growth.find((o) => o.health > 0 && lies(s, p, o))).find((o) => o && gap(o) < far(o) + reach);
	const [to = null] = [...(e ? [{ ...foot(s, e, p), off: gap(e) }] : []), ...targets(s, then).filter((t) => off(t) < far(t) + ON).map(({ x, y }) => ({ x, y, off: off({ x, y }) }))].sort((a, b) => a.off - b.off);
	if (!to) return { ...under(s, p, p, ahead(s, part)), reach, to };
	const along = Math.min(1, far(to) / (off(to) || 1)), at = { x: p.x + (to.x - p.x) * along, y: p.y + (to.y - p.y) * along };
	return { ...(parted(s, p, at) ? { x: p.x, y: p.y } : at), reach, to };
}
/** The growth that'd feel it, if it landed there. What she'd never aim at from here doesn't. */
const about = (s: Sim, at: At, reach: number): Growth[] => s.fight.growth.filter((e) => e.health > 0 && !aloft(s, e) && !ducked(s, e) && aimed(s, e) >= 0 && gapTo(s, at, e) < reach && !parted(s, at, e) && !stopped(s, e));
/** Whether there'd be anything under it if she dashed now. */
export function worthIt(s: Sim, part: Slam): boolean { const at = lands(s, part); return about(s, at, part.reach).length > 0 || targets(s, DASH.lasts + HEFT.falls).some((t) => apart(t, at) < ON); }

/** It hits the floor. Returns whether there was anything there. With `twice`, this is the second time for the same dash. */
export function comesDown(s: Sim, part: Slam, charge: number, much: number, twice = false): boolean {
	const { fight } = s, p = fight.player, stop = !!part.ahead && !!p.heft?.stop, { reach, to, ...at } = stop ? stopsAt(s, part, charge) : { ...under(s, p, p, ahead(s, part)), reach: part.reach, to: null }, wide = head(s, part), size = (e: { kind: string }) => s.content.enemies[e.kind]!.size;
	const near = about(s, at, reach), things = fight.things.filter((t) => t.health !== null && t.health > 0 && apart(t, at) < wide + t.size);
	// The one on her own button isn't wasted on nothing.
	if (!part.ahead && !near.length && !things.length) return false;
	const square = near.filter((e) => apart(e, at) < wide + size(e) || apart(lies(s, at, e) ?? e, at) < wide), full = (part.damage + part.charged * charge) * much * (stop ? grown(STOP.much, charge) : 1);
	// She turns to it.
	if (to && Math.abs(to.x - p.x) > 1) p.face = to.x > p.x ? 1 : -1;
	say(s, { type: 'pound', x: at.x, y: at.y, reach, much: part.ahead ? charge : 1, on: square.length });
	for (const e of near) {
		wake(s, e);
		const all = square.includes(e);
		// Something that hides behind what it carries is only safe from the front.
		if (!hit(s, e, full * (s.content.enemies[e.kind]!.overhead ? UP : all ? 1 : part.rest), { touch: 'strike', from: at }) || e.health <= 0) continue;
		push(s, e, all ? p : at, part.force);
		if (!s.content.enemies[e.kind]!.rooted) { e.stun = Math.max(e.stun, part.stun); e.shoved = gift(s, 'wall') || undefined; }
	}
	// Right on top of something at the end of a dash, it bounces, and she can be off again sooner.
	if (square.length && part.quick && !twice && !stop) p.dashWait *= 1 - part.quick;
	// The floor carries it to whatever's standing further off.
	const quake = gift(s, 'quake');
	if (quake) for (const e of fight.growth) if (e.health > 0 && !e.asleep && !aloft(s, e) && !s.content.enemies[e.kind]!.rooted && apart(e, at) < reach + SHAKES) e.stun = Math.max(e.stun, quake);
	for (const t of things) strikeThing(s, t, 'strike', full);
	flash(s, at);
	for (const o of fight.spits) if (apart(o, at) < reach) o.left = 0;
	// With nothing under it there's nothing to get it up off, so she can walk straight on.
	if (part.ahead && !near.length && !things.length) delete p.heft;
	if (near.length) fight.pause = Math.max(fight.pause, square.length ? FELT.square : FELT.some);
	p.fire = AFTER;
	const second = twice || !part.ahead || !near.length ? 0 : gift(s, 'second');
	if (second && p.heft) p.heft.again = { charge, much: much * second, ...(stop && { stop: true }) };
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
