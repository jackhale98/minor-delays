import type { ArenaPart, Box } from './content.ts';
import { aloft } from './habits.ts';
import { apart, clamp, hit, hurt, say } from './hits.ts';
import type { ArenaHere, Growth, Sim } from './state.ts';
import { inside, TILT } from './surroundings.ts';

// What makes one station's fight different from another's. A room's file lists the parts, and whatever a part does to her it does to the
// growth. A part that comes and goes says how long it `warns`. A new one goes in the table at the end, in ArenaPart, and in what draws them.

type At = { x: number; y: number };
/** Somewhere along a closed way round, and which way it's heading there. */
export interface Bend extends At { dx: number; dy: number }

const ROUND = 24, courses = new WeakMap<Box, Course>();
/** A closed way round: along the top to the right, round half an oval, back along the bottom, and round the other. It's measured in pixels on the screen. */
export class Course {
	readonly length: number;
	/** How long it goes straight, along the top and along the bottom. */
	readonly straight: number;
	#at: number[] = [0];
	#spots: At[];
	private constructor([left, top, right, bottom]: Box) {
		const deep = (bottom - top) / 2, wide = Math.min((right - left) / 2, deep * TILT), end = (x: number, from: number) => Array.from({ length: ROUND + 1 }, (_, i) => from + i / ROUND * Math.PI).map((a) => ({ x: x + Math.cos(a) * wide, y: top + deep + Math.sin(a) * deep }));
		this.#spots = [...end(right - wide, -Math.PI / 2), ...end(left + wide, Math.PI / 2)];
		// It starts where the top straight does.
		this.#spots = [this.#spots.at(-1)!, ...this.#spots];
		for (let i = 1; i < this.#spots.length; i++) this.#at.push(this.#at[i - 1]! + Math.hypot(this.#spots[i]!.x - this.#spots[i - 1]!.x, this.#spots[i]!.y - this.#spots[i - 1]!.y));
		this.length = this.#at.at(-1)!;
		this.straight = right - left - wide * 2;
	}
	static of(box: Box): Course { let c = courses.get(box); if (!c) courses.set(box, (c = new Course(box))); return c; }
	/** Any distance will do. It goes round as often as it takes. */
	wrap(far: number): number { return ((far % this.length) + this.length) % this.length; }
	at(far: number): Bend {
		const d = this.wrap(far);
		let i = 1;
		while (i < this.#at.length - 1 && this.#at[i]! <= d) i++;
		const a = this.#spots[i - 1]!, b = this.#spots[i]!, long = this.#at[i]! - this.#at[i - 1]! || 1, part = (d - this.#at[i - 1]!) / long;
		return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, dx: (b.x - a.x) / long, dy: (b.y - a.y) / long };
	}
	/** How far round the nearest spot on it is, and how far off that is on the floor. */
	near({ x, y }: At): { far: number; off: number } {
		let best = { far: 0, off: Infinity };
		for (let i = 1; i < this.#spots.length; i++) {
			const a = this.#spots[i - 1]!, b = this.#spots[i]!, dx = b.x - a.x, dy = (b.y - a.y) * TILT, along = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * TILT * dy) / (dx * dx + dy * dy || 1))), off = Math.hypot(x - a.x - dx * along, (y - a.y) * TILT - dy * along);
			if (off < best.off) best = { far: this.#at[i - 1]! + (this.#at[i]! - this.#at[i - 1]!) * along, off };
		}
		return best;
	}
}

/** Somewhere to one side of a way round: the right-hand side of it going along the top, so inside it, when `off` is above 0. */
export function beside(c: Course, far: number, off: number): At {
	const { x, y, dx, dy } = c.at(far), d = Math.hypot(dx, dy * TILT) || 1;
	return { x: x - dy * TILT / d * off, y: y + dx / d * off / TILT };
}

type Part<K extends ArenaPart['do']> = Extract<ArenaPart, { do: K }>;
type Here<K extends ArenaPart['do']> = ArenaHere & { part: Part<K> };

/** Where something that goes round on rails is: its middle, and which way it points on a floor seen from right above. Its wheels are on the rails, so its middle cuts the corner. */
export function rider({ part, at }: Here<'circles'>): Bend {
	const c = Course.of(part.around), a = c.at(at + part.long * 0.3 * part.way), b = c.at(at - part.long * 0.3 * part.way), dx = a.x - b.x, dy = (a.y - b.y) * TILT, d = Math.hypot(dx, dy) || 1;
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dx: dx / d, dy: dy / d };
}
/** How far to one side of it somebody is, if they're touching it, or null. */
function struck({ long, wide }: Part<'circles'>, on: Bend, who: At, size: number): number | null {
	const x = who.x - on.x, y = (who.y - on.y) * TILT, side = -x * on.dy + y * on.dx;
	return Math.abs(x * on.dx + y * on.dy) < long / 2 + size && Math.abs(side) < wide / 2 + size ? side : null;
}
const inBox = ([l, t, r, b]: Box, { x, y }: At): boolean => x >= l && x <= r && y >= t && y <= b;
/** Seconds after it hits something before it can again. By then it's gone by. */
const AGAIN = 1.2;
/** How fast growth that's been hit flies, and how slow it is by the time it's landed. */
const FLUNG = { speed: 620, lands: 95 };
/** Sends growth flying toward something. */
function throwAt(s: Sim, e: Growth, to: At, { damage, harm }: { damage: number; harm: number }): void {
	const x = to.x - e.x, y = to.y - e.y, d = Math.hypot(x, y) || 1;
	Object.assign(e, { vx: x / d * FLUNG.speed, vy: y / d * FLUNG.speed, stun: Math.max(e.stun, 0.9), flung: { damage, harm: harm * (s.content.enemies[e.kind]!.counts ?? 1) } });
}
/** Sends growth flying on ahead and off to the side it was on, or into something rooted that's near enough and not behind it. */
function fling(s: Sim, e: Growth, part: Part<'circles'>, on: Bend, aside: number): void {
	const { fight, content } = s, side = Math.sign(aside || 1), to = { x: -on.dy * side + on.dx, y: (on.dx * side + on.dy) / TILT };
	const into = fight.growth.filter((o) => o !== e && content.enemies[o.kind]!.rooted && apart(o, e) < part.flings && (o.x - e.x) * on.dx + (o.y - e.y) * TILT * on.dy > -part.wide).sort((a, b) => apart(a, e) - apart(b, e))[0];
	throwAt(s, e, into ?? { x: e.x + to.x, y: e.y + to.y }, part);
}
/** Growth in the air comes down, on whatever's there. */
function land(s: Sim): void {
	for (const e of [...s.fight.growth]) {
		if (!e.flung) continue;
		const { size } = s.content.enemies[e.kind]!, { damage, harm } = e.flung, on = s.fight.growth.find((o) => o !== e && s.content.enemies[o.kind]!.rooted && apart(o, e) < size + s.content.enemies[o.kind]!.size);
		if (!on && Math.hypot(e.vx, e.vy) > FLUNG.lands) continue;
		Object.assign(e, { flung: undefined, vx: 0, vy: 0 });
		say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
		if (on) hit(s, on, harm, { place: true });
		hit(s, e, damage, { place: true });
	}
}

/** How growth keeps together on a track: how far apart they like to be, how much quicker one runs that's been left behind, and how much slower the one in front does. */
const PACK = { apart: 13, near: 34, behind: 1.4, front: 0.8 };
/** How far ahead of it growth on a track looks, how far off it cuts across to her, how quickly it gets to a track, and how long it has to have been running before anything trips it. Without that, a heap of it would never get up. */
const RUN = { looks: 20, cuts: 130, joins: 0.8, steady: 0.6 };
const track = (fight: Sim['fight']) => fight.arena.find((h): h is Here<'laps'> => h.part.do === 'laps');
/** Which side of the middle of a way round somewhere is, and how far, the way `beside` has it. */
function sideOf(c: Course, far: number, at: At): number { const on = c.at(far), d = Math.hypot(on.dx, on.dy * TILT) || 1; return (-(at.x - on.x) * on.dy * TILT + (at.y - on.y) * TILT * on.dx) / d; }
/** Seconds a gate stays open, how far off it growth stands, how far back a line for it goes, and how far apart they stand in one. */
const GATE = { opens: 1.4, stands: 9, line: 90, apart: 11 };
/** How far growth on the track is from a gate that's shut, or null if there's nothing in its way. */
function toGate({ part, gate, going }: Here<'laps'>, far: number): number | null { return part.gate && going && gate < part.gate.holds ? Course.of(part.around).wrap((Course.of(part.around).near(part.gate).far - far) * part.way) : null; }
/** Whether growth's waiting at the gate. */
const held = (here: Here<'laps'>, e: Growth): boolean => { const left = e.lap ? toGate(here, e.lap.far) : null; return left !== null && left < GATE.line && !!e.lap!.held; };
/** Where growth steps if it's running laps, or on its way to. Null if it's doing whatever it usually does. */
export function stride(s: Sim, e: Growth, dt: number): [number, number] | null {
	const here = track(s.fight), { rooted, size } = s.content.enemies[e.kind]!, p = s.fight.player;
	if (!here || rooted || e.stage > 0) return null;
	e.down = false;
	if (e.loose && (e.loose -= dt) > 0) return null;
	const { part } = here, c = Course.of(part.around), { far, off } = c.near(e), room = part.wide / 2 - size / 2;
	let pace = part.speed * RUN.joins, side = ((e.id * 7) % 5 - 2) / 2 * room;
	if (off < part.wide / 2 + 3) {
		const left = toGate(here, far), line = s.fight.growth.filter((o) => o !== e && o.lap?.held && Math.abs(((o.id * 7) % 5) - ((e.id * 7) % 5)) < 2).map((o) => c.wrap((o.lap!.far - far) * part.way)).filter((n) => n < c.length / 2), stands = left === null || left > GATE.line ? Infinity : Math.min(left - GATE.stands, ...line.map((n) => n - GATE.apart));
		e.lap = { far, health: e.lap?.health ?? e.health, ran: (e.lap?.ran ?? 0) + dt, held: stands < 3 };
		if (e.lap.held) return [0, 0];
		const ahead = Math.min(...s.fight.growth.map((o) => (o !== e && o.lap && o.stun <= 0 ? c.wrap((o.lap.far - far) * part.way) : Infinity)));
		pace = part.speed * (ahead === Infinity ? 1 : ahead > c.length / 2 ? PACK.front : ahead > PACK.near ? PACK.behind : ahead < PACK.apart ? 0.95 : 1);
		// She's on the track, and there's time to get to her side of it.
		const her = c.near(p);
		if (her.off < part.wide / 2 + 5 && c.wrap((her.far - far) * part.way) < RUN.cuts) side = clamp(sideOf(c, her.far, p), -room, room);
	} else e.lap = undefined;
	const to = beside(c, far + RUN.looks * part.way, side), x = to.x - e.x, y = to.y - e.y, d = Math.hypot(x, y * TILT) || 1;
	return [x / d * pace, y / d * pace];
}
/** How straight ahead of it a nest has to be for growth that's gone over to end up in it. */
const AHEAD = 0.85;
/** Over it goes, and slides. It's in the way until it's up, unless there's a nest ahead of it to go into. */
function fall(s: Sim, e: Growth, part: Part<'laps'>): void {
	const on = Course.of(part.around).at(e.lap!.far), dx = on.dx * part.way, dy = on.dy * TILT * part.way, d = Math.hypot(dx, dy) || 1;
	const into = s.fight.growth.filter((o) => { const x = o.x - e.x, y = (o.y - e.y) * TILT, off = Math.hypot(x, y) || 1; return s.content.enemies[o.kind]!.rooted && off < part.flings && (x * dx + y * dy) / d / off > AHEAD; }).sort((a, b) => apart(a, e) - apart(b, e))[0];
	Object.assign(e, { lap: undefined, loose: 0, down: true, stun: Math.max(e.stun, part.down), vx: on.dx * part.way * part.speed, vy: on.dy * part.way * part.speed });
	say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
	if (into) throwAt(s, e, into, part); else hit(s, e, part.damage, { place: true });
}

/** How long it takes something on rails to roll to a stop, once there's nothing keeping it going. It does that a quarter of the way along the back, out of her way. */
const ROLLS = 2.4, parks = (c: Course) => c.straight / 4;
/** How long before it's due growth stops for something on rails, and how far from the edge of them. */
const WAITS = { soon: 1.7, near: 13 };
/** What each part does in a moment. */
const PARTS: { [K in ArenaPart['do']]: (s: Sim, here: Here<K>, dt: number) => void } = {
	circles(s, here, dt) {
		const { part } = here, { fight } = s, p = fight.player, c = Course.of(part.around), was = here.at;
		if (fight.over === 'lit' || fight.lights === 'on') {
			const left = c.wrap((parks(c) - was) * part.way), side = struck(part, rider(here), p, 4);
			here.going = !here.going || left < 1 ? 0 : clamp(Math.sqrt(left * 2 / (part.speed * ROLLS)), 0.05, 0.9);
			here.at = c.wrap(was + part.speed * here.going * part.way * dt);
			here.told = false;
			// It can't hurt her any more, and she can't walk through it.
			if (side !== null) p.y += (Math.sign(side || 1) * (part.wide / 2 + 5) - side) * rider(here).dx / TILT;
			return;
		}
		here.at = c.wrap(was + part.speed * part.way * dt);
		for (const t of here.hit) t.wait -= dt;
		here.hit = here.hit.filter((t) => t.wait > 0);
		const on = rider(here), aside = (side: number) => ({ x: -on.dy * Math.sign(side || 1), y: on.dx * Math.sign(side || 1) / TILT });
		for (const e of [...fight.growth]) {
			if (e.asleep || e.flung || aloft(s, e) || here.hit.some((t) => t.id === e.id)) continue;
			const aside = struck(part, on, e, s.content.enemies[e.kind]!.size);
			if (aside === null) continue;
			here.hit.push({ id: e.id, wait: AGAIN });
			if (s.content.enemies[e.kind]!.rooted) hit(s, e, part.damage, { place: true }); else fling(s, e, part, on, aside);
		}
		const side = struck(part, on, p, 4), to = aside(side ?? 0);
		// Off to whichever side she's on, and never along in front of it.
		if (side !== null) hurt(s, { x: p.x - to.x, y: p.y - to.y }, part.thing);
		const { far, off } = c.near(p), left = c.wrap((far - here.at) * part.way) / part.speed, inWay = off < part.wide / 2 + 6 && left < part.warns;
		// It rings for her, and coming out of each end, so its time round can be learned by ear.
		if ((inWay && !here.told) || Math.floor(was / (c.length / 2)) !== Math.floor(here.at / (c.length / 2))) say(s, { type: 'gong', x: on.x, y: on.y });
		here.told = inWay;
	},
	// It moves what's on it and never touches how long she's stood still, so she can fire all the way along.
	carries(s, here, dt) {
		const { part: { box, way, speed, trips } } = here, { fight } = s, p = fight.player, along = way * speed * dt, lying = fight.things.filter((t) => t.left !== null && !t.box && !s.content.things[t.kind]!.solid);
		here.at += speed * dt;
		for (const o of [p, ...p.trail, ...p.again.flatMap((a) => a.trail), ...fight.hearts, ...fight.bait && fight.bait.by === undefined ? [fight.bait] : [], ...fight.coming, ...lying]) if (inBox(box, o)) o.x += along;
		for (const e of fight.growth) {
			if (e.asleep || e.flung || s.content.enemies[e.kind]!.rooted || aloft(s, e) || !inBox(box, e)) continue;
			e.x += along;
			// Off the end of it, onto a floor that isn't moving.
			if (way > 0 ? e.x > box[2] : e.x < box[0]) e.stun = Math.max(e.stun, trips);
		}
	},
	laps(s, here, dt) {
		const { part } = here, { fight, content } = s, p = fight.player, c = Course.of(part.around), size = (e: Growth) => content.enemies[e.kind]!.size, { gate } = part;
		if (gate && Math.abs(p.x - gate.x) < part.wide / 2 + 6 && Math.abs(p.y - gate.y) < 7) p.y = gate.y + (p.y < gate.y ? -7 : 7);
		if (fight.over === 'lit' || fight.lights === 'on') { here.going = 0; return; }
		if (gate && (here.gate > 0 || fight.growth.some((e) => held(here, e)))) {
			const was = here.gate, at = here.gate + dt, by = (n: number) => was < n && at >= n;
			here.gate = at > gate.holds + GATE.opens ? 0 : at;
			if (by(gate.holds - part.warns)) say(s, { type: 'gong', x: gate.x, y: gate.y });
			if (by(gate.holds)) say(s, { type: 'latch', x: gate.x, y: gate.y });
		}
		for (const e of [...fight.growth]) {
			if (!e.lap || e.health <= 0) continue;
			if (held(here, e)) { e.lap.health = e.health; e.lap.ran = 0; continue; }
			const { far, health, ran } = e.lap, ahead = (o: At) => { const n = c.wrap((c.near(o).far - far) * part.way); return n < c.length / 2; };
			const over = e.stun > 0 || ran > RUN.steady && (e.health < health
				|| fight.growth.some((o) => o !== e && o.stun > 0 && !o.lap && !aloft(s, o) && apart(o, e) < (size(o) + size(e)) * 0.9 && ahead(o))
				|| (fight.bait && apart(fight.bait, e) < size(e) + 4)
				|| fight.things.some((t) => { const { solid, wet } = content.things[t.kind]!; return (solid ? apart(t, e) < t.size + size(e) + 2 : wet && !content.enemies[e.kind]!.swims && inside(t, e)); }));
			if (over) fall(s, e, part); else e.lap.health = e.health;
		}
		const running = fight.growth.filter((e) => e.lap && e.stun <= 0 && !held(here, e)), her = c.near(p), soon = (e: Growth) => { const left = c.wrap((her.far - e.lap!.far) * part.way), stops = toGate(here, e.lap!.far); return stops !== null && stops < left ? Infinity : left / part.speed; };
		// They'll be off as soon as it opens.
		const next = gate && here.gate > gate.holds - part.warns && here.gate < gate.holds ? gate.holds - here.gate + c.wrap((her.far - c.near(gate).far) * part.way) / part.speed : Infinity;
		if ((here.at -= dt) <= 0) {
			const e = running.filter((e) => apart(e, p) < 100).sort((a, b) => apart(a, p) - apart(b, p))[0];
			if (e) { Object.assign(e, { lap: undefined, loose: part.loose }); here.at = part.peels; }
		}
		const coming = her.off < part.wide / 2 + 6 && (next < part.warns || running.some((e) => e.lap && soon(e) < part.warns));
		if (coming && !here.told) say(s, { type: 'drum', x: p.x, y: p.y });
		here.told = coming;
	}
};

/** One moment of whatever this place does. */
export function arena(s: Sim, dt: number): void {
	land(s);
	for (const here of s.fight.arena) (PARTS[here.part.do] as (s: Sim, here: ArenaHere, dt: number) => void)(s, here, dt);
}
/** The parts of a room, as it's when she comes in. With the lights on, whatever goes round on rails has stopped. */
export const begin = (parts: readonly ArenaPart[] = [], lit = false): ArenaHere[] => parts.map((part) => ({ part, at: part.do === 'circles' ? (lit ? parks(Course.of(part.around)) : 0) : part.do === 'laps' ? part.peels : 0, hit: [], told: false, going: lit ? 0 : 1, gate: 0 }));
/** How much of its pace growth has where it is: less on the rails, and none by the side of them with something coming, unless it's after her or some bait and too close to look. */
export function pace({ fight }: Pick<Sim, 'fight'>, e: At): number {
	let share = 1;
	for (const { part, at, going } of fight.arena) if (part.do === 'circles') {
		const c = Course.of(part.around), { far, off } = c.near(e), to = fight.bait ?? fight.player;
		if (off < part.wide / 2) share *= part.slows;
		else if (off < part.wide / 2 + WAITS.near * TILT && going && apart(e, to) > part.heels && sideOf(c, far, to) * sideOf(c, far, e) < 0) { const left = c.wrap((far - at) * part.way); if (left < part.speed * WAITS.soon + part.long / 2 || left > c.length - part.long) return 0; }
	}
	return share;
}
