import { note, type Palette, type Sheet } from '../art/grids.ts';
import { keepOut } from '../rules/surroundings.ts';
import type { Sim } from '../rules/state.ts';
import { block, type Canvas } from './paint.ts';

// The pressure washer that rolls along behind her: where the water comes from. It's only a drawing. The rules don't know it's there, so
// nothing can bump into it or hurt it, and it gets out of her way.

type At = { x: number; y: number };

/** Water getting out of it when there's as much as it'll hold. */
export function spurts(g: Canvas, palette: Palette, x: number, y: number, time: number, calm: boolean): void {
	for (let k = 0; k < 5; k++) { const t = calm ? k / 5 : (time * 2.9 + k / 5 + ((x * 0.37) % 1)) % 1; block(g, palette[k % 3 ? 'T' : 'w']!, x + (k % 2 ? 1 : -1) * t * 6, y - Math.sin(t * Math.PI) * 7 + t * 5, 1, 1); }
}
/** The inside of its tank, which is all the Ks in its drawing, with water up to `level` rows from the bottom. */
function fill(rows: readonly string[], level: number): string[] {
	const deep = rows.flatMap((row, j) => (row.includes('KKK') ? [j] : [])), top = deep[0]!, bottom = deep.at(-1)!;
	return rows.map((row, j) => {
		if (!deep.includes(j)) return row;
		const left = row.indexOf('K'), on = j > bottom - level, line = j === bottom - level + 1;
		return [...row].map((c, i) => (c !== 'K' ? c : i === left + 1 && j > top && j < bottom ? (on ? 'T' : 'G') : on ? (line ? 'T' : 't') : 'q')).join('');
	});
}
/** How many rows there are to fill. */
const deep = (rows: readonly string[]): number => rows.filter((row) => row.includes('KKK')).length;
/** Puts one drawing on another. */
function lay(under: string[][], rows: readonly string[], x: number, y: number): void { rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.' && under[y + j]?.[x + i] !== undefined) under[y + j]![x + i] = c; })); }

/** How far its front is from its middle, by which way it's going, and how long the hose to it is. */
export const NOSE = { side: 10, back: 4 };
/** How soon it stops rolling by itself, and sooner once she's stopped. How fast it can go, and how sharp a pull takes its wheels off the floor. How fast it steps aside, how fast it backs off, and how fast it swings round. */
const ROLLS = { slows: 4.5, stops: 14, most: 330, hops: 90, steps: 190, backs: 70, swings: 60 };
/** How near her it can be: across, and farther up the floor or down it. It's farther down, or it'd cover her legs. */
const APART = { x: 25, up: 10, down: 18 };
/** How near growth can come before it makes room for it, how fast it does, and how soon it's up to that. */
const CLEAR = { x: 24, y: 18, fast: 170, eases: 12 };
/** How big it is on the floor, for keeping it out of posts and walls. */
const SIZE = 8;
/** How far it rolls for each quarter turn of its wheels. */
const TURNS = 4;
/** How far up or down from it she has to be before it's seen from the front or the back, and how far before it's seen from the side again. */
const STEEP = { on: 1.7, off: 1.1 };
/** How long it's end-on while it turns round, in seconds. */
const ROUND = 0.07;

export class Washer {
	at: At | null = null;
	#v = { x: 0, y: 0 };
	#way: 'side' | 'front' | 'back' = 'side';
	left = false;
	#rolled = 0; #turning = 0;
	/** How far its middle is from its front, on the way from one side of it to another, and how fast it's making room for growth. */
	#nose = NOSE.side; #room = 0;
	/** How far off the floor it is, and how fast it's going up. */
	#up = 0; #rises = 0;
	landed = false;

	get way(): 'side' | 'front' | 'back' { return this.#turning > 0 ? 'front' : this.#way; }
	get turn(): 1 | 2 { return (1 + Math.abs(Math.floor(this.#rolled / TURNS)) % 2) as 1 | 2; }
	get up(): number { return Math.round(this.#up); }
	/** Where the hose goes on: the spot on the floor under it, and how high up it is. */
	get nose(): At & { up: number } { const { x, y } = this.at!, way = this.way; return { x: way !== 'side' ? x : x + (this.left ? -NOSE.side : NOSE.side), y: way === 'side' ? y : way === 'front' ? y + 1 : y - NOSE.back, up: 4 + this.up }; }

	/** `long` is how much hose there is. It's her it follows and not her hand, which moves about. */
	step(s: Sim, long: number, dt: number): void {
		const { fight } = s, p = fight.player;
		this.at ??= { x: p.x - p.face * (long * 0.6 + NOSE.side), y: p.y - 2 };
		const { at } = this, was = { ...at }, v = this.#v, to = (now: number, goal: number, fast: number) => now + Math.max(-fast * dt, Math.min(fast * dt, goal - now)), slows = Math.exp(-(p.still > 0 ? ROLLS.stops : ROLLS.slows) * dt);
		at.x += v.x * slows * dt; at.y += v.y * slows * dt;
		const dx = p.x - at.x, dy = p.y - at.y, d = Math.hypot(dx, dy) || 1, reach = long + (this.#nose = to(this.#nose, this.#way === 'side' ? NOSE.side : NOSE.back, ROLLS.swings));
		if (d > reach) { at.x += dx / d * (d - reach); at.y += dy / d * (d - reach); }
		const pulled = { x: at.x - was.x, y: at.y - was.y };
		// It gets out of her way: to one side when she's coming at it, and back from her when she's stopped.
		const ax = at.x - p.x, ay = at.y - p.y, near = Math.abs(ax) < APART.x && ay > -APART.up && ay < APART.down;
		if (near && p.still > 0) at.x = to(at.x, p.x + (ax * p.face > 4 ? p.face : -p.face) * APART.x, ROLLS.backs);
		else if (near && Math.abs(p.dy) > Math.abs(p.dx)) at.x = to(at.x, p.x + (Math.abs(ax) < 4 ? -p.face : Math.sign(ax)) * APART.x, ROLLS.steps);
		else if (near) at.y = to(at.y, p.y + (ay < 6 ? -APART.up : APART.down), ROLLS.steps);
		// Growth that's after her goes by it, and not over it.
		let room = 0;
		for (const e of fight.growth) if (!e.nest && !e.asleep && !e.dead && Math.abs(e.x - at.x) < CLEAR.x && Math.abs(e.y - at.y) < CLEAR.y) room += (Math.sign(at.y - e.y) || 1) * CLEAR.fast * (1 - Math.abs(e.y - at.y) / CLEAR.y);
		this.#room += (Math.max(-CLEAR.fast, Math.min(CLEAR.fast, room)) - this.#room) * Math.min(1, dt * CLEAR.eases);
		at.y += this.#room * dt;
		// Stuck behind something with her a long way off, it comes over the top of it.
		if (d < reach + 16) keepOut(s, at, SIZE);
		at.x = Math.max(12, Math.min(fight.width - 12, at.x));
		at.y = Math.max(fight.top + 5, Math.min(fight.bottom, at.y));
		const mx = at.x - was.x, my = at.y - was.y, far = Math.hypot(mx, my), fast = Math.min(ROLLS.most, far / dt), pull = Math.hypot(pulled.x / dt - v.x, pulled.y / dt - v.y), goes = Math.hypot(pulled.x, pulled.y) || 1, keeps = Math.min(ROLLS.most, goes / dt, fast);
		// Being pushed aside doesn't send it rolling.
		v.x = pulled.x / goes * keeps; v.y = pulled.y / goes * keeps;
		this.#rolled += far;
		this.landed = false;
		if (pull > ROLLS.hops && fast > 140 && this.#up === 0) this.#rises = 62;
		if (this.#up > 0 || this.#rises > 0) { this.#up += this.#rises * dt; this.#rises -= 420 * dt; if (this.#up <= 0) { this.#up = this.#rises = 0; this.landed = true; } }
		this.#turning = Math.max(0, this.#turning - dt);
		// The hose comes out of its front, so its front's toward her.
		const tx = p.x - at.x, ty = p.y - at.y, off = Math.hypot(tx, ty * 2);
		if (off < 22) return;
		const end = Math.abs(ty) > Math.abs(tx) * (this.#way === 'side' ? STEEP.on : STEEP.off);
		this.#way = end ? (ty > 0 ? 'front' : 'back') : 'side';
		if (!end && (tx < 0) !== this.left) { this.left = tx < 0; this.#turning = ROUND; }
	}
	/** How far down the room it counts as being, so that it's behind any of these it's in the way of and never covers up something she has to see. */
	depth(others: readonly { x: number; y: number; depth: number }[]): number { const { x, y } = this.at!; return others.reduce((least, o) => (Math.abs(o.x - x) < 26 && Math.abs(o.y - y) < 26 ? Math.min(least, o.depth - 0.5) : least), y); }
}
/** Its drawing: which way it's going, how full it is from 0 to 1, how far round its wheels are, and whether it's jumped up on them. */
export function washer({ frames }: Sheet, way: 'side' | 'front' | 'back', has: number, turn: 1 | 2, shudders: boolean): string[] {
	const { rows, notes } = frames[way]!, wide = rows[0]!.length, all = Array.from({ length: rows.length + 1 }, () => [...'.'.repeat(wide)]), down = shudders ? 0 : 1;
	lay(all, fill(rows, Math.round(has * deep(rows))), 0, down);
	const [ax, ay, bx, by] = notes.tread as number[] ?? [];
	if (way === 'side') for (const k of ['big', 'small']) lay(all, frames[k + turn]!.rows, note(notes, k, 0), note(notes, k, 0, 1) + 1);
	else for (const [x, y] of [[ax!, ay!], [bx!, by!]] as const) lay(all, frames[`tread${turn}`]!.rows, x, y + 1);
	return all.map((row) => row.join(''));
}
