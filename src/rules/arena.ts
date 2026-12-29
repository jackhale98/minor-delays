import type { ArenaPart, Box } from './content.ts';
import { aloft } from './habits.ts';
import { apart, hit, hurt, say } from './hits.ts';
import type { ArenaHere, Growth, Sim } from './state.ts';
import { TILT } from './surroundings.ts';

// What makes one station's fight different from another's. A room's file lists the parts, and whatever a part does to her it does to the
// growth. A part that comes and goes says how long it `warns`. A new one goes in the table at the end, in ArenaPart, and in what draws them.

type At = { x: number; y: number };
/** Somewhere along a closed way round, and which way it's heading there. */
export interface Bend extends At { dx: number; dy: number }

const ROUND = 24, courses = new WeakMap<Box, Course>();
/** A closed way round: along the top to the right, round half an oval, back along the bottom, and round the other. It's measured in pixels on the screen. */
export class Course {
	readonly length: number;
	#at: number[] = [0];
	#spots: At[];
	private constructor([left, top, right, bottom]: Box) {
		const deep = (bottom - top) / 2, wide = Math.min((right - left) / 2, deep * TILT), end = (x: number, from: number) => Array.from({ length: ROUND + 1 }, (_, i) => from + i / ROUND * Math.PI).map((a) => ({ x: x + Math.cos(a) * wide, y: top + deep + Math.sin(a) * deep }));
		this.#spots = [...end(right - wide, -Math.PI / 2), ...end(left + wide, Math.PI / 2)];
		// It starts where the top straight does.
		this.#spots = [this.#spots.at(-1)!, ...this.#spots];
		for (let i = 1; i < this.#spots.length; i++) this.#at.push(this.#at[i - 1]! + Math.hypot(this.#spots[i]!.x - this.#spots[i - 1]!.x, this.#spots[i]!.y - this.#spots[i - 1]!.y));
		this.length = this.#at.at(-1)!;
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
/** Sends growth flying outward, as it's always going round a bend or about to, or into something rooted that's near enough that way. */
function fling(s: Sim, e: Growth, part: Part<'circles'>, on: Bend): void {
	const { fight, content } = s, side = -part.way, to = { x: -on.dy * side + on.dx * 0.6, y: (on.dx * side + on.dy * 0.6) / TILT };
	const into = fight.growth.filter((o) => o !== e && content.enemies[o.kind]!.rooted && apart(o, e) < part.flings && (o.x - e.x) * to.x + (o.y - e.y) * to.y > 0).sort((a, b) => apart(a, e) - apart(b, e))[0];
	const x = into ? into.x - e.x : to.x, y = into ? into.y - e.y : to.y, d = Math.hypot(x, y) || 1;
	Object.assign(e, { vx: x / d * FLUNG.speed, vy: y / d * FLUNG.speed, stun: Math.max(e.stun, 0.9), flung: { damage: part.damage, harm: part.harm * (content.enemies[e.kind]!.counts ?? 1) } });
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

/** What each part does in a moment. */
const PARTS: { [K in ArenaPart['do']]: (s: Sim, here: Here<K>, dt: number) => void } = {
	circles(s, here, dt) {
		const { part } = here, { fight } = s, p = fight.player, c = Course.of(part.around), was = here.at;
		here.at = c.wrap(was + part.speed * part.way * dt);
		for (const t of here.hit) t.wait -= dt;
		here.hit = here.hit.filter((t) => t.wait > 0);
		const on = rider(here), aside = (side: number) => ({ x: -on.dy * Math.sign(side || 1), y: on.dx * Math.sign(side || 1) / TILT });
		for (const e of [...fight.growth]) {
			if (e.asleep || e.flung || aloft(s, e) || here.hit.some((t) => t.id === e.id)) continue;
			if (struck(part, on, e, s.content.enemies[e.kind]!.size) === null) continue;
			here.hit.push({ id: e.id, wait: AGAIN });
			if (s.content.enemies[e.kind]!.rooted) hit(s, e, part.damage, { place: true }); else fling(s, e, part, on);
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
	}
};

/** One moment of whatever this place does. */
export function arena(s: Sim, dt: number): void {
	land(s);
	for (const here of s.fight.arena) (PARTS[here.part.do] as (s: Sim, here: ArenaHere, dt: number) => void)(s, here, dt);
}
/** The parts of a room, as it's when she comes in. */
export const begin = (parts: readonly ArenaPart[] = []): ArenaHere[] => parts.map((part) => ({ part, at: part.do === 'circles' ? Course.of(part.around).length / 2 : 0, hit: [], told: false }));
/** How much of its pace growth has where it is. */
export function pace({ fight }: Pick<Sim, 'fight'>, e: At): number {
	let share = 1;
	for (const { part } of fight.arena) if (part.do === 'circles' && Course.of(part.around).near(e).off < part.wide / 2) share *= part.slows;
	return share;
}
