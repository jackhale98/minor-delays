import { type Arm, armsOf, skin } from '../art/arms.ts';
import type { Frame } from '../art/grids.ts';
import { clamp } from '../rules/hits.ts';
import type { Canvas } from './paint.ts';
import { blank } from './sprites.ts';

// A boss's arms. They're too long for the room, so each leaves its body and goes off an edge of the screen, and it's the same arm that
// comes back in to hit. Everything here is a curve with a thickness, drawn in the same three colors wherever it is.

type Spot = { x: number; y: number };
/** Four points of a curve, as they're usually given: its two ends, and what each end heads for. */
export type Curve = [Spot, Spot, Spot, Spot];
/** What's on screen, in the room. */
export interface Window { x: number; y: number; width: number; height: number }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const between = (a: Curve, b: Curve, t: number): Curve => a.map((p, i) => ({ x: mix(p.x, b[i]!.x, t), y: mix(p.y, b[i]!.y, t) })) as Curve;
const along = ([a, b, c, d]: Curve, t: number): Spot => { const u = 1 - t, [i, j, k, l] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return { x: a.x * i + b.x * j + c.x * k + d.x * l, y: a.y * i + b.y * j + c.y * k + d.y * l }; };
/** Spots along some curves that follow on from each other, about two pixels apart, for the first `far` of the way. */
export function walk(curves: Curve[], far = 1): Spot[] {
	const all: Spot[] = [], rough = curves.map((c) => { let long = 0, last = c[0]; for (let i = 1; i <= 8; i++) { const at = along(c, i / 8); long += Math.hypot(at.x - last.x, at.y - last.y); last = at; } return long; });
	let left = rough.reduce((a, b) => a + b, 0) * clamp(far, 0, 1);
	curves.forEach((c, i) => { const part = Math.min(1, left / (rough[i] || 1)), n = Math.max(1, Math.ceil(rough[i]! * part / 2)); if (left > 0) for (let k = 0; k <= n; k++) all.push(along(c, k / n * part)); left -= rough[i]!; });
	return all;
}

/** Whole pixels to draw arms in: 0 is nothing, then their outline, their color and the shine on them. */
export class Ink {
	readonly cells: Uint8Array;
	/** What's been drawn in so far, so the rest needn't be looked at. */
	#box = [Infinity, Infinity, -1, -1];
	#canvas: [HTMLCanvasElement, Canvas] | null = null; #image: ImageData | null = null;
	constructor(readonly width: number, readonly height: number) { this.cells = new Uint8Array(width * height); }

	#dot(x: number, y: number, r: number, ink: number): void {
		const cx = Math.round(x), cy = Math.round(y), { width, height, cells } = this, box = this.#box;
		for (let dy = -Math.floor(r); dy <= r; dy++) {
			const row = cy + dy, w = Math.round(Math.sqrt(r * r - dy * dy)), from = Math.max(0, cx - w), to = Math.min(width, cx + w + 1);
			if (row < 0 || row >= height || from >= to) continue;
			cells.fill(ink, row * width + from, row * width + to);
			box[0] = Math.min(box[0]!, from); box[1] = Math.min(box[1]!, row); box[2] = Math.max(box[2]!, to); box[3] = Math.max(box[3]!, row + 1);
		}
	}
	/** An arm, over whatever's there. It's `thick` where it starts and thinner by the end, and `tip` is how far from the end it starts to narrow. */
	arm(spots: Spot[], thick: number, thin = thick, tip = 0): void {
		const n = spots.length, r = (i: number) => mix(thick, thin, i / n) / 2 * (tip ? Math.min(1, 0.45 + 0.55 * (n - 1 - i) * 2 / tip) : 1);
		spots.forEach(({ x, y }, i) => this.#dot(x, y, r(i), 1));
		spots.forEach(({ x, y }, i) => this.#dot(x, y, Math.max(0.5, r(i) - 1.7), 2));
		// The light's above it and to the left, and catches it in places.
		for (let i = 2; i < n - 2; i++) {
			const step = i % 34, wide = step > 21 || r(i) < 3 ? 0 : step < 3 || step > 18 ? 1 : 2;
			if (!wide) continue;
			const dx = spots[i + 1]!.x - spots[i - 1]!.x, dy = spots[i + 1]!.y - spots[i - 1]!.y, long = Math.hypot(dx, dy) || 1, off = r(i) * 0.4 * (dy - dx < 0 ? -1 : 1), x = Math.round(spots[i]!.x - dy / long * off), y = Math.round(spots[i]!.y + dx / long * off);
			// It runs along the arm, so it's thick across it and not along it.
			const flat = Math.abs(dx) > Math.abs(dy);
			for (let k = 0; k < 2; k++) for (let j = 0; j < wide; j++) this.#mark(x + (flat ? k : j), y + (flat ? j : k));
		}
	}
	#mark(x: number, y: number): void { if (x >= 0 && x < this.width && y >= 0 && y < this.height && this.cells[y * this.width + x] === 2) this.cells[y * this.width + x] = 3; }
	/** Takes away what's in front of the wall and shouldn't be. */
	cut(x: number, y: number, width: number, height: number): void {
		for (let row = Math.max(0, y); row < Math.min(this.height, y + height); row++) this.cells.fill(0, row * this.width + clamp(x, 0, this.width), row * this.width + clamp(x + width, 0, this.width));
	}
	/** Puts it on a canvas in these colors, and leaves it empty for the next. */
	onto(g: Canvas, x: number, y: number, colors: string[]): void {
		const [left, top, right, bottom] = this.#box as [number, number, number, number];
		if (right < 0) return;
		const [canvas, own] = this.#canvas ??= blank(this.width, this.height), image = this.#image ??= own.createImageData(this.width, this.height), all = new Uint32Array(image.data.buffer);
		const inks = [0, ...colors.map((c) => { const n = parseInt(c.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; })];
		for (let row = top; row < bottom; row++) for (let at = row * this.width + left, end = at + right - left; at < end; at++) { all[at] = inks[this.cells[at]!]!; this.cells[at] = 0; }
		own.putImageData(image, 0, 0, left, top, right - left, bottom - top);
		g.drawImage(canvas, left, top, right - left, bottom - top, x + left, y + top, right - left, bottom - top);
		this.#box = [Infinity, Infinity, -1, -1];
	}
}

/** What an arm's up to, each from 0 to 1. `aim` is where on the floor, or for a sweep the row. */
export interface Pose { /** Drawn back, to hit. */ back: number; /** Thrown over. */ flung: number; /** Too tired to hold itself up. */ hang: number; aim: Spot }
export const STILL: Pose = { back: 0, flung: 0, hang: 0, aim: { x: 0, y: 0 } };

/** Where on the back of the floor a limp one comes to lie. */
const FLOOR = 90;
/** How far past the edge of the screen an arm goes, so there's never an end to be seen. */
const PAST = 26;
/** Where an arm runs, for a body with its corner at `at` in a room this wide. `sway` is a pixel or two either way, and `rank` how many others go off between it and the middle. */
export function reach(arm: Arm, at: Spot, room: number, screen: Window, { back, flung, hang, aim }: Pose = STILL, sway = 0, rank = 0): Curve {
	const from = { x: at.x + arm.x, y: at.y + arm.y }, up = arm.off === 'top', top = Math.min(0, screen.y) - PAST;
	if (up) {
		const x = at.x + arm.at, way = Math.sign(x - from.x) || 1, toward = Math.sign(aim.x - from.x) || way;
		const rest: Curve = [from, { x: mix(from.x, x, 0.6), y: mix(from.y, 0, 0.18) }, { x: x - way * 3 + sway, y: mix(from.y, 0, 0.62) }, { x: x + way * 5 + sway * 2, y: top }];
		const bent: Curve = [from, { x: from.x - toward * 16, y: from.y - 12 }, { x: mix(from.x, x, 0.4) - toward * 62, y: mix(from.y, 0, 0.5) }, { x: x + toward * 6, y: top }];
		const thrown: Curve = [from, { x: from.x, y: mix(from.y, 0, 0.5) }, { x: mix(x, aim.x, 0.12), y: mix(from.y, 0, 0.9) }, { x: mix(x, aim.x, 0.4), y: top }];
		const limp: Curve = [from, { x: from.x + way * (16 + rank * 10), y: from.y - 26 }, { x: from.x + way * (30 + rank * 16), y: from.y - 8 }, { x: from.x + way * (26 + rank * 18), y: FLOOR + rank * 7 }];
		return between(between(between(rest, bent, back), thrown, flung), limp, hang);
	}
	const way = arm.off === 'left' ? -1 : 1, edge = way < 0 ? Math.min(0, screen.x) - PAST : Math.max(room, screen.x + screen.width) + PAST, long = Math.abs((way < 0 ? 0 : room) - from.x), row = at.y + arm.at;
	const curve = (a: number, b: number, c: number): Curve => [from, { x: from.x + way * long * 0.3, y: from.y + a }, { x: from.x + way * long * 0.65, y: b }, { x: edge, y: c }];
	const rest = curve(12, row + 14 + sway, row + sway), bent = curve(-6, row - 16, row - 26), thrown = curve(16, mix(row, aim.y, 0.35), mix(row, aim.y, 0.6)), limp = curve(34, row + 44, row + 34);
	return between(between(between(rest, bent, back), thrown, flung), limp, hang);
}

/** A boss that's only on the wall: its body with its arms at rest, as one drawing as wide as the room. */
export function whole(body: Frame, at: Spot, room: number, height: number): Frame {
	const ink = new Ink(room, height), screen = { x: 0, y: 0, width: room, height }, letters = ['.', ...skin(body.notes)];
	for (const arm of armsOf(body.notes)) ink.arm(walk([reach(arm, at, room, screen)]), arm.thick, arm.thick * THIN);
	const rows = Array.from({ length: height }, (_, y) => Array.from(ink.cells.subarray(y * room, (y + 1) * room), (c) => letters[c]!));
	body.rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.' && rows[at.y + j]?.[at.x + i]) rows[at.y + j]![at.x + i] = c; }));
	return { rows: rows.map((r) => r.join('')), notes: body.notes };
}
/** How much thinner an arm is by the time it's off the screen. */
export const THIN = 0.82;
