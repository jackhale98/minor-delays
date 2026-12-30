import type { Box, Room } from './content.ts';
import { TILT } from './surroundings.ts';

// A closed way round, for whatever goes along one.

type At = { x: number; y: number };
/** Somewhere along a closed way round, and which way it's heading there. */
export interface Bend extends At { dx: number; dy: number }

const ROUND = 24, courses = [new WeakMap<Box, Course>(), new WeakMap<Box, Course>()] as const;
/** A closed way round: along the top to the right, round half an oval, back along the bottom, and round the other. It's measured in pixels on the screen, or on the floor if it's `flat`, where a bend is longer than it looks. */
export class Course {
	readonly length: number;
	/** How long it goes straight, along the top and along the bottom. */
	readonly straight: number;
	#at: number[] = [0];
	#spots: At[];
	private constructor([left, top, right, bottom]: Box, flat: boolean) {
		const deep = (bottom - top) / 2, wide = Math.min((right - left) / 2, deep * TILT), end = (x: number, from: number) => Array.from({ length: ROUND + 1 }, (_, i) => from + i / ROUND * Math.PI).map((a) => ({ x: x + Math.cos(a) * wide, y: top + deep + Math.sin(a) * deep }));
		this.#spots = [...end(right - wide, -Math.PI / 2), ...end(left + wide, Math.PI / 2)];
		// It starts where the top straight does.
		this.#spots = [this.#spots.at(-1)!, ...this.#spots];
		for (let i = 1; i < this.#spots.length; i++) this.#at.push(this.#at[i - 1]! + Math.hypot(this.#spots[i]!.x - this.#spots[i - 1]!.x, (this.#spots[i]!.y - this.#spots[i - 1]!.y) * (flat ? TILT : 1)));
		this.length = this.#at.at(-1)!;
		this.straight = right - left - wide * 2;
	}
	static of(box: Box, flat = false): Course { const kept = courses[flat ? 1 : 0]; let c = kept.get(box); if (!c) kept.set(box, (c = new Course(box, flat))); return c; }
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
/** Which side of the middle of a way round somewhere is, and how far, the way `beside` has it. */
export function sideOf(c: Course, far: number, at: At): number { const on = c.at(far), d = Math.hypot(on.dx, on.dy * TILT) || 1; return (-(at.x - on.x) * on.dy * TILT + (at.y - on.y) * TILT * on.dx) / d; }

/** Where she starts and its nests are, which nothing in the floor may go across. */
export const taken = ({ start, uses, nests }: Room): (At & { what: string })[] => { const from = start ?? uses?.find((u) => u.does === 'up'); return [...(from ? [{ ...from, what: 'where she starts' }] : []), ...(nests?.at ?? []).map((n) => ({ ...n, what: 'a nest' }))]; };
/** How far a nest has to be from anything that goes by it. */
export const CLEAR = 8;
/** What's wrong with where something `wide` goes round a room, in words. It can go out one end of the room, `round` behind the back wall and in at the other, and then it has to be going straight for as long as any of it's in here. That's how long it is. */
export function misplaced(r: Room, what: string, around: Box, wide: number, round = 0): string[] {
	const [left, top, right, bottom] = around;
	if (left >= right || top >= bottom) return [`the way round its ${what} takes is left, top, right and bottom, in that order.`];
	const deep = wide / 2 / TILT, turns = (bottom - top) / 2 * TILT, out = round && r.kind === 'beyond' && top + deep < r.top ? round / 2 : 0;
	return [
		...((out ? left + turns > -out || right - turns < r.width + out : left < wide / 2 || right > r.width - wide / 2 || top - deep < r.top) || bottom + deep > r.bottom ? [`its ${what} runs off the floor.`] : []),
		...taken(r).filter((at) => Course.of(around).near(at).off < wide / 2 + CLEAR).map((at) => `${at.what} is in the way of its ${what}.`)
	];
}
/** Something `long` and `wide` going along one: its middle, and which way it points on a floor seen from right above. Its wheels are on the way round, so its middle cuts the corner. */
export function rides(c: Course, long: number, far: number, way: number): Bend {
	const a = c.at(far + long * 0.3 * way), b = c.at(far - long * 0.3 * way), dx = a.x - b.x, dy = (a.y - b.y) * TILT, d = Math.hypot(dx, dy) || 1;
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dx: dx / d, dy: dy / d };
}
/** How far to one side of it somebody is, if they're touching it, or null. */
export function struck({ long, wide }: { long: number; wide: number }, on: Bend, who: At, size: number): number | null {
	const x = who.x - on.x, y = (who.y - on.y) * TILT, side = -x * on.dy + y * on.dx;
	return Math.abs(x * on.dx + y * on.dy) < long / 2 + size && Math.abs(side) < wide / 2 + size ? side : null;
}
