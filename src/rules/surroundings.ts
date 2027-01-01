import type { Box, Breaking, Touch } from './content.ts';
import { aloft } from './habits.ts';
import { letOut } from './growth.ts';
import { apart, arc, clamp, gift, hit, hurt, noise, say, wake } from './hits.ts';
import { led, warned } from './parts.ts';
import type { Fight, Growth, Sim, ThingHere } from './state.ts';

// What happens when a hit meets the place it lands in:
//
//             something wet                    something breakable                     something lit
//   shock     current spreads through it all   damages it, if it lists "shock"         it goes off, and stuns the growth near it
//   strike    nothing                          damages it, if it lists "strike"        the same
//   growth    nothing                          goes through it, if it's thrown hard    feeds from it, and it's dark after
//   a jolt    nothing                          damages it, if it `loosens`             nothing
//
// A jolt also sends off whatever `rolls`. An open doorway isn't a thing but a hole in the wall: growth that's lost its footing beside one
// is gone, however it came to lose it. That's in parts/doors.ts.
//
// Weapons, growth, brakes, bait and falling wires all go through here, so each of them works with every kind of thing. New kinds of
// surroundings start as a property on a thing and a cell in this table.

/** Current takes a moment to build, so anyone standing in the water has time to get out. */
const CURRENT = { builds: 0.35, damage: 4, stun: 0.4, rests: 1.2 };
/** Floors are seen at an angle, so puddles are wider than they're tall. */
export const TILT = 1.7;
/** How long water takes to come in from the end of a room, in seconds. */
export const RISES = 0.9;
const WIRE = { falls: 0.5, length: 58, reach: 6, again: 0.6 };

export const thing = (s: Sim, t: ThingHere) => s.content.things[t.kind]!;
/** The side of it that's at the end of the room is always straight. */
const leaning = ([left, right]: [number, number], by: number, x: number) => Math.max(left ? left + by - x : -x, x - right - (left ? 0 : by));
/** How far outside one of them somewhere is. It's less than nothing inside. */
export const past = (t: Pick<ThingHere, 'x' | 'y' | 'size' | 'fills' | 'rows' | 'lean'>, at: { x: number; y: number }) => (t.fills ? Math.max(leaning(t.fills, (t.y - at.y) * (t.lean ?? 0), at.x), ...(t.rows ? [t.rows[0] - at.y, at.y - t.rows[1]] : [])) : Math.hypot(at.x - t.x, (at.y - t.y) * TILT) - t.size);
export const inside = (t: ThingHere, at: { x: number; y: number }) => past(t, at) < 0;
/** Whether two lots of water run together. */
const meet = (a: ThingHere, b: ThingHere): boolean => (a.fills ? past(a, b) < b.size : b.fills ? meet(b, a) : Math.hypot(b.x - a.x, (b.y - a.y) * TILT) < b.size + a.size);
/** Whether it's asleep in something high enough to hide it. */
export const unseen = ({ content, fight }: Pick<Sim, 'content' | 'fight'>, e: Pick<Growth, 'x' | 'y' | 'asleep'>): boolean => e.asleep && fight.things.some((t) => content.things[t.kind]!.hides && apart(t, e) < t.size);
export const inWater = (s: Sim, at: { x: number; y: number }) => s.fight.things.some((t) => thing(s, t).wet && inside(t, at));

/** Spots all round the edge of a puddle. */
export const rim = (t: Pick<ThingHere, 'x' | 'y' | 'size'>): { x: number; y: number }[] => Array.from({ length: 48 }, (_, i) => i / 24 * Math.PI).map((a) => ({ x: t.x + Math.cos(a) * t.size, y: t.y + Math.sin(a) * t.size / TILT }));
/** Its banks are wet too, so fire stops this far short of the water. */
const BANK = 3;
/** How far somewhere is from the nearest spot that fire can't get to. In one, it's nothing or less. The fire's drawn from this as well, so it's never anywhere it doesn't burn. */
export const fromWater = ({ content, fight }: Pick<Sim, 'content' | 'fight'>, at: { x: number; y: number }): number => Math.min(Infinity, ...fight.things.filter((t) => content.things[t.kind]!.wet).map((t) => past(t, at))) - BANK;

export function place(s: Sim, kind: string, x: number, y: number, size?: number, left: number | null = null, box?: Box, fills?: [number, number]): void {
	const { size: usual, health } = s.content.things[kind]!;
	s.fight.things.push({ id: s.run.ids++, kind, x, y, size: size ?? usual, health: health ?? null, left, live: null, spent: 0, ...(box && { box: [...box] }), ...(fills && { fills: [...fills] }) });
}

/** Something lands here. Any lit thing on that spot goes off, and then it's dark for a while. `reach` is how big it was, if it was more than a spot. */
export function flash(s: Sim, at: { x: number; y: number }, reach = 0): void {
	for (const t of s.fight.things) {
		const { flashes } = thing(s, t);
		if (!flashes || t.spent > 0 || apart(t, at) >= flashes.near + reach) continue;
		Object.assign(t, { spent: flashes.rests, by: undefined, fed: undefined });
		say(s, { type: 'flash', x: t.x, y: t.y, size: flashes.reach });
		for (const e of s.fight.growth) if (e.health > 0 && !aloft(s, e) && apart(e, t) < flashes.reach + s.content.enemies[e.kind]!.size) { wake(s, e); e.stun = Math.max(e.stun, flashes.stun); }
	}
}
/** How far off growth can be and still go for something lit, and how close it has to get. */
const FEED = { sees: 120, at: 7, below: 6 };
/** Whether it would go for something lit: it's big enough to reach, it isn't in the middle of anything or being taken anywhere, and it hasn't had any. */
function hungry(s: Sim, e: Growth, t: ThingHere): boolean {
	const { counts = 1, harmless, rooted } = s.content.enemies[e.kind]!, { player: p, bait: b } = s.fight, far = apart(e, t);
	return e.health > 0 && !e.asleep && e.stun <= 0 && !e.fed && !harmless && !rooted && counts > 0.5 && e.stage === 0 && far < FEED.sees && !led(s, e) && far < apart(e, p) && !(b && apart(e, b) < 170);
}
/** Where growth has to stand to feed from it. */
export const under = (t: ThingHere) => ({ x: t.x, y: t.y + FEED.below });
/** The nearest hungry one goes for it, and once it's had enough it comes away stronger. */
function feedOn(s: Sim, t: ThingHere, dt: number): void {
	const { feeds, flashes } = thing(s, t), { growth, things } = s.fight;
	if (!feeds || t.spent > 0) return;
	const taken = (e: Growth) => things.some((o) => o !== t && o.by === e.id), at = growth.find((e) => e.id === t.by);
	if (!at || !hungry(s, at, t)) {
		Object.assign(t, { by: growth.filter((e) => hungry(s, e, t) && !taken(e)).sort((a, b) => apart(a, t) - apart(b, t))[0]?.id, fed: undefined });
		return;
	}
	if (apart(at, under(t)) >= FEED.at) { t.fed = undefined; return; }
	if (!things.some((o) => o.asked) && !warned(s.fight)) { t.asked = true; say(s, { type: 'voice', says: feeds.says, x: t.x, y: t.y }); }
	if ((t.fed = (t.fed ?? 0) + dt) < feeds.takes) return;
	const more = at.full * feeds.health;
	Object.assign(at, { fed: feeds.speed, full: at.full + more, health: at.health + more });
	Object.assign(t, { spent: flashes?.rests ?? 10, by: undefined, fed: undefined });
	say(s, { type: 'fed', id: at.id, kind: at.kind, x: at.x, y: at.y });
}

/** Current reaches the floor here. If it's wet, all the water touching this water goes live. */
export function shockAt(s: Sim, x: number, y: number): void {
	flash(s, { x, y });
	const water = s.fight.things.filter((t) => thing(s, t).wet), reached = water.filter((t) => inside(t, { x, y }));
	for (const t of reached) {
		if (t.live !== null || t.spent > 0) continue;
		t.live = CURRENT.builds;
		say(s, { type: 'splash', x: t.x, y: t.y, size: t.size });
		for (const next of water) if (!reached.includes(next) && meet(t, next)) reached.push(next);
	}
}

/** How far in from the end of a room its floor starts. */
const EDGE = 12;
/** How far out from something in the wall what was in it ends up. */
const BY = 16;
/** How far apart what something was made of rolls off. */
const SCATTERS = 4;
/** Hitting glass this hard goes right through it. */
const THROUGH = 9;
/** How she knows something's been broken for good. */
const broke = (room: string, { kind }: { kind: string }): string => `broke ${room} ${kind}`;
type Pours = Extract<Breaking, { do: 'spill' | 'gushes' }>;
/** Where water that size can lie here, all of it on the floor. It runs away from a wall it's too close to. */
export function onFloor({ fight }: Pick<Sim, 'fight'>, { x, y }: At, size: number): At {
	const held = (at: number, from: number, to: number) => (from > to ? (from + to) / 2 : clamp(at, from, to));
	return { x: held(x, EDGE + size, fight.width - EDGE - size), y: held(y, fight.top + size / TILT, fight.bottom - size / TILT) };
}
/** Where the water that was in something ends up. Side by side, they overlap enough to be one. */
const lands = ({ fight }: Sim, b: Pours, t: At): At[] => (b.do === 'spill' ? [onFloor({ fight }, t, b.size)] : Array.from({ length: b.many }, (_, i) => onFloor({ fight }, { x: t.x + (i - (b.many - 1) / 2) * b.size * 1.2, y: (fight.top + fight.bottom) / 2 }, b.size)));
/** The fish go in the middle one, and so does whatever's still plugged in. */
function pour(s: Sim, b: Pours, t: At, plugged = true): void {
	const all = lands(s, b, t), { shorts, fish } = b;
	for (const [i, { x, y }] of all.entries()) {
		place(s, b.leaves, x, y, b.size);
		if (i !== all.length >> 1) continue;
		Object.assign(s.fight.things.at(-1)!, { ...(shorts && plugged && { shorts }), ...(fish && { fish }) });
		if (shorts && plugged) say(s, { type: 'shorts', x, y, size: b.size });
	}
}
/** Glass she's broken is still broken, and there's only an ordinary puddle where the water went. That's what stays that way in a room she's come back to, or whatever wasn't in one piece on the platform before the lights came on. */
export function stillBroken(s: Sim, before?: readonly ThingHere[]): void {
	const { fight, run } = s, gone = fight.things.filter((t) => before ? thing(s, t).glass && !before.some((o) => o.kind === t.kind && o.x === t.x && o.y === t.y) : thing(s, t).stays && run.beyond?.taken.includes(broke(fight.room, t)));
	fight.things = fight.things.filter((t) => !gone.includes(t));
	for (const t of gone) for (const b of thing(s, t).breaks ?? []) if (b.do === 'spill' || b.do === 'gushes') pour(s, b, t, false);
}
function gushes(s: Sim, b: Extract<Breaking, { do: 'gushes' }>, t: ThingHere): void {
	const { fight } = s;
	say(s, { type: 'gushes', x: t.x, y: t.y, toY: (fight.top + fight.bottom) / 2, size: b.reach });
	for (const e of [...fight.growth]) {
		const off = e.x - t.x;
		if (e.health <= 0 || aloft(s, e) || Math.abs(off) > b.reach) continue;
		wake(s, e);
		e.stun = Math.max(e.stun, b.stun);
		hit(s, e, b.damage, { place: true, pushX: Math.sign(off) * 60, pushY: 170 });
	}
	pour(s, b, t);
}
/** Something hits a thing. Returns whether that broke it. */
export function strikeThing(s: Sim, t: ThingHere, touch: Touch | 'both', damage: number): boolean {
	const { hurtBy, glass, sounds, stays } = thing(s, t);
	if (t.health === null || t.health <= 0 || !hurtBy?.length || (touch !== 'both' && !hurtBy.includes(touch))) return false;
	t.health -= glass && damage < THROUGH ? 1 : damage;
	if (t.health > 0) { noise(s, sounds?.cracks, t); return false; }
	say(s, { type: 'break', x: t.x, y: t.y, size: t.size });
	noise(s, sounds?.breaks, t);
	if (stays) s.run.beyond?.taken.push(broke(s.fight.room, t));
	for (const b of thing(s, t).breaks ?? []) {
		if (b.do === 'splinter') { for (const e of [...s.fight.growth]) if (apart(e, t) < b.reach + s.content.enemies[e.kind]!.size) hit(s, e, b.damage, { place: true }); }
		else if (b.do === 'spill') pour(s, b, t);
		else if (b.do === 'gushes') gushes(s, b, t);
		else if (b.do === 'draws') s.fight.lure = { x: t.x, y: t.y + BY, left: b.lasts, reach: b.reach, health: b.health, speed: b.speed };
		else if (b.do === 'lets-out') letOut(s, t, b.enemy);
		else if (b.do === 'heals') s.fight.hearts.push({ x: t.x, y: t.y + BY, left: 9 });
		else if (b.do === 'scatter') {
			if (b.says && !warned(s.fight)) say(s, { type: 'voice', says: b.says, x: t.x, y: t.y });
			for (let i = 0; i < b.many; i++) {
				const way = i % 2 ? 1 : -1;
				place(s, b.leaves, clamp(t.x + way * t.size, WALL, s.fight.width - WALL), clamp(t.y + (i - (b.many - 1) / 2) * SCATTERS, s.fight.top + 6, s.fight.bottom - 2));
				const one = s.fight.things.at(-1)!;
				one.rolling = { speed: thing(s, one).rolls!.speed * way * (1 - i / b.many / 2), hit: [] };
			}
		}
		else {
			s.fight.wires.push({ x: t.x, y: t.y, tipX: t.x, tipY: t.y, swing: b.swing, damage: b.damage, age: 0, left: b.lasts, touched: [] });
			say(s, { type: 'wire', x: t.x, y: t.y, size: b.swing });
		}
	}
	return true;
}

/** Something in the wall that opens rattles when she's near, every so many seconds. How near, along the wall and out from it, and how long it goes on for. */
export const RATTLE = { every: 2.4, wide: 20, deep: 40, lasts: 0.4 };
function rattle(s: Sim, dt: number): void {
	const { things, player: p } = s.fight, far = (t: ThingHere) => Math.abs(t.x - p.x), [t] = things.filter((o) => thing(s, o).opens && far(o) < RATTLE.wide && p.y - o.y < RATTLE.deep).sort((a, b) => far(a) - far(b));
	if (!t || (t.rattles = (t.rattles ?? 0) - dt) > 0) return;
	t.rattles = RATTLE.every;
	say(s, { type: 'rattles', x: t.x, y: t.y });
}
/** Dashing into something in the wall that opens. */
export function opening(s: Sim, at: At): void { for (const t of [...s.fight.things]) if (thing(s, t).opens && Math.abs(t.x - at.x) < t.size && at.y - t.y < t.size + 8) strikeThing(s, t, 'strike', t.health!); }

/** A blast is a shock and a strike at once. */
export function blastThings(s: Sim, x: number, y: number, reach: number, damage: number): void {
	for (const t of [...s.fight.things]) if (apart(t, { x, y }) < reach + t.size) strikeThing(s, t, 'both', damage);
	flash(s, { x, y }, reach);
	shockAt(s, x, y);
}

/** Someone thrown hard into something breakable goes through it. */
export function crash(s: Sim, e: Growth): boolean {
	const size = s.content.enemies[e.kind]!.size;
	return s.fight.things.some((t) => t.health !== null && thing(s, t).solid && beside(t, e, size + 2) && strikeThing(s, t, 'strike', THROUGH));
}

/** How close anyone gets to either end of a room. */
export const WALL = 14;
/** How near the end of the room anyone can stand. A car's end is a wall seen edge on, so they stop a body's width short of it. */
export const ends = ({ kind }: Pick<Fight, 'kind'>): number => (kind === 'car' ? 22 : WALL);
type At = { x: number; y: number };
/** The part of a thing that something beside it is up against: its middle, or for a wall the nearest spot on it. */
export const edge = (t: ThingHere, at: At): At => (t.box ? { x: clamp(at.x, t.box[0], t.box[2]), y: clamp(at.y, t.box[1], t.box[3]) } : t);
/** Whether somewhere is within this much of a thing's edge, or inside it. */
export const beside = (t: ThingHere, at: At, by: number): boolean => { if (!t.box) return apart(at, t) < t.size + by; const d = apart(at, edge(t, at)); return d < by || d === 0; };
/** How much of the way from one spot to another is through a wall, or within this much of it: where it goes in and where it comes out, from 0 to 1. */
function through([left, top, right, bottom]: Box, from: At, dx: number, dy: number, by: number): [number, number] | null {
	let first = 0, last = 1;
	for (const [at, way, low, high] of [[from.x, dx, left - by, right + by], [from.y, dy, top - by, bottom + by]] as const) {
		if (!way) { if (at <= low || at >= high) return null; continue; }
		const [a, b] = [(low - at) / way, (high - at) / way];
		first = Math.max(first, Math.min(a, b));
		last = Math.min(last, Math.max(a, b));
	}
	return last - first > 1e-9 ? [first, last] : null;
}
/** Whether the way from one spot to another goes through a wall, or within this much of it. Going along its edge isn't going through it. */
export const crosses = (box: Box, from: At, dx: number, dy: number, by = 0): boolean => !!through(box, from, dx, dy, by);
/** The first wall on the way from one spot to another, and how far along that it is, from 0 to 1. */
export function between(s: Sim, from: At, to: At): { t: ThingHere; at: number } | null {
	let first: { t: ThingHere; at: number } | null = null;
	for (const t of s.fight.things) { const at = t.box && thing(s, t).stops?.includes('shots') ? through(t.box, from, to.x - from.x, to.y - from.y, 0)?.[0] : undefined; if (at !== undefined && at < (first?.at ?? Infinity)) first = { t, at }; }
	return first;
}
/** Whether there's a wall between two spots, so nothing in the air gets from one to the other. */
export const parted = (s: Sim, from: At, to: At): boolean => s.fight.things.some((t) => t.box && thing(s, t).stops?.includes('shots') && crosses(t.box, from, to.x - from.x, to.y - from.y));
/** Puts someone back beside a wall they're in or too close to: straight out, or by the nearest side with floor beside it. */
function outOf({ fight }: Sim, t: ThingHere, who: At, size: number): boolean {
	const at = edge(t, who), d = apart(who, at), [left, top, right, bottom] = t.box!;
	if (d >= size) return false;
	const { x, y } = who, sides: At[] = d > 0 ? [{ x: at.x + (x - at.x) / d * size, y: at.y + (y - at.y) / d * size }]
		: [{ x: left - size, y }, { x: right + size, y }, { x, y: top - size }, { x, y: bottom + size }].filter((o) => o.x >= ends(fight) && o.x <= fight.width - ends(fight) && o.y >= Math.min(y, fight.top + 3) && o.y <= fight.bottom);
	Object.assign(who, sides.sort((a, b) => apart(a, who) - apart(b, who))[0]);
	return true;
}
/** Moves a spot out of any wall it's in, for something about to turn up there. */
export function clearOf<T extends At>(s: Sim, at: T, size: number): T { for (const t of s.fight.things) if (t.box && thing(s, t).solid) outOf(s, t, at, size); return at; }
/** Keeps someone out of whatever is solid. Where there's no room between it and the end wall, they slide past instead of getting stuck behind it. Returns the last thing it kept them out of. With `climbing` they're only kept out of walls, and with `flying` they go over whatever a dash can. */
export function keepOut(s: Sim, who: At, size: number, climbing = false, flying = false): ThingHere | null {
	let at: ThingHere | null = null;
	for (const t of s.fight.things) {
		if (!thing(s, t).solid || t.box || climbing) continue;
		const d = apart(who, t), room = t.size + size;
		if (d < room && d > 0) {
			const x = t.x + (who.x - t.x) / d * room, held = clamp(x, ends(s.fight), s.fight.width - ends(s.fight)), across = Math.abs(held - t.x);
			who.y = held === x || across >= room ? t.y + (who.y - t.y) / d * room : t.y + (who.y < t.y ? -1 : 1) * Math.sqrt(room * room - across * across);
			who.x = held;
			at = t;
		}
	}
	// Walls last, so nothing else pushes anyone into one. In the corner between the two it's the other thing that's in the way.
	for (const t of s.fight.things) if (t.box && thing(s, t).solid && !(flying && thing(s, t).over) && outOf(s, t, who, size)) at ??= t;
	return at;
}

export function loosen(s: Sim): void {
	for (const t of [...s.fight.things]) { const by = thing(s, t).loosens; if (by) strikeThing(s, t, 'strike', by); }
}

/** The train brakes, and anything round goes on without it. */
export function roll(s: Sim, way: number): void {
	for (const t of s.fight.things) { const { rolls } = thing(s, t); if (rolls) t.rolling = { speed: rolls.speed * way, hit: [] }; }
}
/** It slows as it goes, knocks growth down on the way, and stops at whatever it can't break. */
function rollOn(s: Sim, t: ThingHere, dt: number): void {
	const { fight } = s, r = t.rolling!, { damage } = thing(s, t).rolls!, way = Math.sign(r.speed), x = clamp(t.x + r.speed * dt, WALL, fight.width - WALL);
	for (const e of [...fight.growth]) if (!r.hit.includes(e.id) && !aloft(s, e) && Math.abs(e.x - x) < t.size + s.content.enemies[e.kind]!.size && Math.abs(e.y - t.y) < t.size + s.content.enemies[e.kind]!.size) {
		r.hit.push(e.id);
		hit(s, e, damage, { place: true, pushX: way * 180 });
	}
	const stopped = [...fight.things].some((o) => o !== t && thing(s, o).solid && !thing(s, o).rolls && (o.x - t.x) * way > 0 && beside(o, { x, y: t.y }, t.size) && !strikeThing(s, o, 'strike', damage));
	if (stopped || x !== t.x + r.speed * dt || Math.abs(r.speed) < 12) t.rolling = undefined;
	if (!stopped) t.x = x;
	r.speed *= Math.exp(-0.7 * dt);
}

/** How far something is from a wire, or anything else that's stretched between two places. */
export function nearLine(p: { x: number; y: number }, w: { x: number; y: number; tipX: number; tipY: number }): number {
	const dx = w.tipX - w.x, dy = w.tipY - w.y, along = clamp(((p.x - w.x) * dx + (p.y - w.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
	return Math.hypot(p.x - w.x - dx * along, p.y - w.y - dy * along);
}

/** A nest lives off water like that, so it does nothing to one. */
const drinks = (s: Sim, e: Growth, t: ThingHere): boolean => e.nest && !!thing(s, t).live;
/** Current that never stops: the moment somebody's in the water, and every so often when nobody is. */
function humming(s: Sim, t: ThingHere, every: number, dt: number): void {
	const { fight } = s, on = Math.floor(fight.time / every) > Math.floor((fight.time - dt) / every);
	if (on || inside(t, fight.player) || fight.growth.some((e) => !e.asleep && !e.nest && !aloft(s, e) && inside(t, e))) shockAt(s, t.fills ? (t.fills[0] + t.fills[1]) / 2 : t.x, t.y);
}

export function surroundings(s: Sim, dt: number): void {
	const { fight } = s, { player } = fight, off: ThingHere[] = [];
	rattle(s, dt);
	for (const t of fight.things) {
		if (t.rises) { const { to } = t.rises, left = t.rises.left - dt, far = to * (1 - Math.max(0, left) / RISES), at = t.fills![0] > 0; t.fills = at ? [fight.width - far, fight.width] : [0, far]; if (left > 0) t.rises.left = left; else delete t.rises; }
		const { live } = thing(s, t);
		if (live && !t.still && t.live === null && t.spent <= 0) humming(s, t, live, dt);
	}
	for (const t of [...fight.things]) {
		if (t.rolling) rollOn(s, t, dt);
		if (t.left !== null) t.left -= dt;
		if (t.spent > 0) t.spent -= dt;
		if (t.shorts !== undefined && (t.shorts -= dt) <= 0) { delete t.shorts; shockAt(s, t.x, t.y); }
		feedOn(s, t, dt);
		if (t.live !== null && (t.live -= dt) <= 0) { t.live = null; t.spent = CURRENT.rests; off.push(t); say(s, { type: 'current', x: t.fills ? (t.fills[0] + t.fills[1]) / 2 : t.x, y: t.y, size: t.fills ? (t.fills[1] - t.fills[0]) / 2 : t.size }); }
	}
	if (off.length) {
		for (const e of [...fight.growth]) {
			if (s.content.enemies[e.kind]!.swims || aloft(s, e) || !off.some((t) => inside(t, e) && !drinks(s, e, t))) continue;
			e.stun = Math.max(e.stun, CURRENT.stun);
			hit(s, e, CURRENT.damage, { place: true, current: true });
		}
		const under = off.find((t) => inside(t, player));
		if (under && gift(s, 'boots')) player.charge = 1;
		else if (under) hurt(s, under, under.kind);
	}
	for (const w of fight.wires) {
		w.age += dt;
		w.left -= dt;
		const fallen = Math.min(1, w.age / WIRE.falls), swing = Math.sin((w.age - WIRE.falls) * 1.7) * fallen;
		w.tipX = clamp(w.x + swing * w.swing, 10, fight.width - 10);
		w.tipY = Math.min(fight.bottom - 4, w.y + fallen * (WIRE.length - 12 * Math.abs(swing)));
		if (fallen < 1) continue;
		for (const t of w.touched) t.wait -= dt;
		w.touched = w.touched.filter((t) => t.wait > 0);
		shockAt(s, w.tipX, w.tipY);
		for (const e of [...fight.growth]) if (!aloft(s, e) && nearLine(e, w) < WIRE.reach + s.content.enemies[e.kind]!.size && !w.touched.some((t) => t.id === e.id)) {
			w.touched.push({ id: e.id, wait: WIRE.again });
			arc(s, { x: w.x, y: w.y }, e);
			hit(s, e, w.damage, { touch: 'shock', place: true });
		}
		if (nearLine(player, w) < WIRE.reach) hurt(s, { x: w.tipX, y: player.y }, 'wire');
	}
	fight.wires = fight.wires.filter((w) => w.left > 0);
	wornOut(fight);
}
/** Whatever's broken, or had its time, isn't there any more. */
export function wornOut(fight: Fight): void { fight.things = fight.things.filter((t) => (t.left === null || t.left > 0) && (t.health === null || t.health > 0)); }
