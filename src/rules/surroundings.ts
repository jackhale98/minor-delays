import type { Touch } from './content.ts';
import { aloft } from './habits.ts';
import { apart, arc, clamp, gift, hit, hurt, say } from './hits.ts';
import type { Growth, Sim, ThingHere } from './state.ts';

// What happens when a hit meets the place it lands in:
//
//             something wet                    something breakable
//   shock     current spreads through it all   damages it, if it lists "shock"
//   strike    nothing                          damages it, if it lists "strike"
//
// Weapons, growth, brakes, bait and falling wires all go through here, so each of them works with every kind of thing. New kinds of
// surroundings start as a property on a thing and a cell in this table.

/** Current takes a moment to build, so anyone standing in the water has time to get out. */
const CURRENT = { builds: 0.35, damage: 4, stun: 0.4, rests: 1.2 };
/** Floors are seen at an angle, so puddles are wider than they're tall. */
const TILT = 1.7;
const WIRE = { falls: 0.5, length: 58, reach: 6, again: 0.6 };

export const thing = (s: Sim, t: ThingHere) => s.content.things[t.kind]!;
export const inside = (t: ThingHere, at: { x: number; y: number }) => (t.fills ? at.x > t.fills[0] && at.x < t.fills[1] : Math.hypot(at.x - t.x, (at.y - t.y) * TILT) < t.size);
/** Whether two lots of water run together. */
const meet = (a: ThingHere, b: ThingHere): boolean => (a.fills ? b.x + b.size > a.fills[0] && b.x - b.size < a.fills[1] : b.fills ? meet(b, a) : Math.hypot(b.x - a.x, (b.y - a.y) * TILT) < b.size + a.size);
export const inWater = (s: Sim, at: { x: number; y: number }) => s.fight.things.some((t) => thing(s, t).wet && inside(t, at));

export function place(s: Sim, kind: string, x: number, y: number, size?: number, left: number | null = null): void {
	const { size: usual, health } = s.content.things[kind]!;
	s.fight.things.push({ id: s.run.ids++, kind, x, y, size: size ?? usual, health: health ?? null, left, live: null, spent: 0 });
}

/** Current reaches the floor here. If it's wet, all the water touching this water goes live. */
export function shockAt(s: Sim, x: number, y: number): void {
	const water = s.fight.things.filter((t) => thing(s, t).wet), reached = water.filter((t) => inside(t, { x, y }));
	for (const t of reached) {
		if (t.live !== null || t.spent > 0) continue;
		t.live = CURRENT.builds;
		say(s, { type: 'splash', x: t.x, y: t.y, size: t.size });
		for (const next of water) if (!reached.includes(next) && meet(t, next)) reached.push(next);
	}
}

/** Something hits a thing. Returns whether that broke it. */
export function strikeThing(s: Sim, t: ThingHere, touch: Touch | 'both', damage: number): boolean {
	const { hurtBy } = thing(s, t);
	if (t.health === null || t.health <= 0 || !hurtBy?.length || (touch !== 'both' && !hurtBy.includes(touch))) return false;
	t.health -= damage;
	if (t.health > 0) return false;
	say(s, { type: 'break', x: t.x, y: t.y, size: t.size });
	for (const b of thing(s, t).breaks ?? []) {
		if (b.do === 'splinter') { for (const e of [...s.fight.growth]) if (apart(e, t) < b.reach + s.content.enemies[e.kind]!.size) hit(s, e, b.damage, { place: true }); }
		else if (b.do === 'spill') place(s, b.leaves, t.x, t.y, b.size);
		else {
			s.fight.wires.push({ x: t.x, y: t.y, tipX: t.x, tipY: t.y, swing: b.swing, damage: b.damage, age: 0, left: b.lasts, touched: [] });
			say(s, { type: 'wire', x: t.x, y: t.y, size: b.swing });
		}
	}
	return true;
}

/** A blast is a shock and a strike at once. */
export function blastThings(s: Sim, x: number, y: number, reach: number, damage: number): void {
	for (const t of [...s.fight.things]) if (apart(t, { x, y }) < reach + t.size) strikeThing(s, t, 'both', damage);
	shockAt(s, x, y);
}

/** Someone thrown hard into something breakable goes through it. */
export function crash(s: Sim, e: Growth): boolean {
	const size = s.content.enemies[e.kind]!.size;
	return s.fight.things.some((t) => t.health !== null && thing(s, t).solid && apart(t, e) < t.size + size + 2 && strikeThing(s, t, 'strike', 9));
}

/** How close anyone gets to either end of a room. */
export const WALL = 14;
/** Keeps someone out of whatever is solid. Where there's no room between it and the end wall, they slide past instead of getting stuck behind it. Returns the last thing it kept them out of. */
export function keepOut(s: Sim, who: { x: number; y: number }, size: number): ThingHere | null {
	let at: ThingHere | null = null;
	for (const t of s.fight.things) {
		if (!thing(s, t).solid) continue;
		const d = apart(who, t), room = t.size + size;
		if (d < room && d > 0) {
			const x = t.x + (who.x - t.x) / d * room, held = clamp(x, WALL, s.fight.width - WALL), across = Math.abs(held - t.x);
			who.y = held === x || across >= room ? t.y + (who.y - t.y) / d * room : t.y + (who.y < t.y ? -1 : 1) * Math.sqrt(room * room - across * across);
			who.x = held;
			at = t;
		}
	}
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
	const stopped = [...fight.things].some((o) => o !== t && thing(s, o).solid && !thing(s, o).rolls && (o.x - t.x) * way > 0 && apart(o, { x, y: t.y }) < o.size + t.size && !strikeThing(s, o, 'strike', damage));
	if (stopped || x !== t.x + r.speed * dt || Math.abs(r.speed) < 12) t.rolling = undefined;
	if (!stopped) t.x = x;
	r.speed *= Math.exp(-0.7 * dt);
}

/** How far something is from a wire, or anything else that's stretched between two places. */
export function nearLine(p: { x: number; y: number }, w: { x: number; y: number; tipX: number; tipY: number }): number {
	const dx = w.tipX - w.x, dy = w.tipY - w.y, along = clamp(((p.x - w.x) * dx + (p.y - w.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
	return Math.hypot(p.x - w.x - dx * along, p.y - w.y - dy * along);
}

export function surroundings(s: Sim, dt: number): void {
	const { fight } = s, { player } = fight, off: ThingHere[] = [];
	for (const t of [...fight.things]) {
		if (t.rolling) rollOn(s, t, dt);
		if (t.left !== null) t.left -= dt;
		if (t.spent > 0) t.spent -= dt;
		if (t.live !== null && (t.live -= dt) <= 0) { t.live = null; t.spent = CURRENT.rests; off.push(t); say(s, { type: 'current', x: t.fills ? (t.fills[0] + t.fills[1]) / 2 : t.x, y: t.y, size: t.fills ? (t.fills[1] - t.fills[0]) / 2 : t.size }); }
	}
	if (off.length) {
		for (const e of [...fight.growth]) {
			if (s.content.enemies[e.kind]!.swims || aloft(s, e) || !off.some((t) => inside(t, e))) continue;
			e.stun = Math.max(e.stun, CURRENT.stun);
			hit(s, e, CURRENT.damage, { place: true });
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
	fight.things = fight.things.filter((t) => (t.left === null || t.left > 0) && (t.health === null || t.health > 0));
}
