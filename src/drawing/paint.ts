import type { Frame, Palette } from '../art/grids.ts';
import { hash } from '../rules/random.ts';

export type Canvas = CanvasRenderingContext2D;
/** A filled block, always on whole pixels. */
export const block = (g: Canvas, color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h)); };

/** A row of numbers from 0 to 1 that's always the same for the same name, so a place looks the same every time you visit. */
export function dice(name: string): () => number {
	let seed = hash(name);
	return () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296; };
}

/** A line drawn in whole pixels, so it matches everything else. `each` is given every pixel once. */
export function line(x0: number, y0: number, x1: number, y1: number, each: (x: number, y: number) => void): void {
	let x = Math.round(x0), y = Math.round(y0);
	const toX = Math.round(x1), toY = Math.round(y1), dx = Math.abs(toX - x), dy = -Math.abs(toY - y), sx = x < toX ? 1 : -1, sy = y < toY ? 1 : -1;
	for (let off = dx + dy, i = 0; i < 2000; i++) {
		each(x, y);
		if (x === toX && y === toY) return;
		const twice = off * 2;
		if (twice >= dy) { off += dy; x += sx; }
		if (twice <= dx) { off += dx; y += sy; }
	}
}
/** An oval on the floor: its rows, from the top. Floors are seen at an angle, so it's flatter than it's wide. */
export function oval(g: Canvas, color: string, x: number, y: number, across: number, down: number): void {
	for (let k = -Math.floor(down); k <= down; k++) { const w = Math.round(across * Math.sqrt(Math.max(0, 1 - (k / (down + 0.5)) ** 2))); block(g, color, Math.round(x) - w, Math.round(y) + k, w * 2, 1); }
}
/** The edge of an oval, in dots. */
export function ring(g: Canvas, color: string, x: number, y: number, across: number, down: number): void {
	const n = Math.max(12, Math.round(across * 4));
	g.fillStyle = color;
	for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(a) * across), Math.round(y + Math.sin(a) * down), 1, 1); }
}

/** A drawing in its own colors, with its middle at `x` and its bottom row at `y`. */
export function stamp(g: Canvas, palette: Palette, { rows }: Frame, x: number, y: number): void {
	rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') block(g, palette[c] ?? '#f0f', Math.round(x) - Math.floor(row.length / 2) + i, Math.round(y) - rows.length + j, 1, 1); }));
}

/** A sign-writer's alphabet, five rows high, and figures. Each letter is its width, then its pixels. */
const ALPHABET: Record<string, string> = {
	A: '3.#.#.#####.##.#', B: '3##.#.###.#.###.', C: '3.###..#..#...##', D: '3##.#.##.##.###.', E: '3####..##.#..###', F: '3####..##.#..#..', G: '3.###..#.##.#.##', H: '3#.##.#####.##.#', I: '3###.#..#..#.###',
	J: '3..#..#..##.#.#.', K: '3#.##.###.#.##.#', L: '3#..#..#..#..###', M: '5#...###.###.#.##...##...#', N: '4#..###.##.###..##..#', O: '3.#.#.##.##.#.#.', P: '3##.#.###.#..#..', Q: '3.#.#.##.##.#.##', R: '3##.#.###.#.##.#', S: '3.###...#...###.',
	T: '3###.#..#..#..#.', U: '3#.##.##.##.####', V: '3#.##.##.##.#.#.', W: '5#...##...##.#.###.###...#', X: '3#.##.#.#.#.##.#', Y: '3#.##.#.#..#..#.', Z: '3###..#.#.#..###', '/': '3..#..#.#.#..#..', '-': '2....##....', "'": '1##...', '.': '1....#', ' ': '2..........',
	0: '3####.##.##.####', 1: '3.#.##..#..#.###', 2: '3###..#####..###', 3: '3###..#.##..####', 4: '3#.##.####..#..#', 5: '3####..###..####', 6: '3####..####.####', 7: '3###..#..#.#..#.', 8: '3####.#####.####', 9: '3####.####..####', '!': '1###.#'
};
/** Writes a name the way a station does: capitals, centered. Returns how wide it is. */
export function letter(g: Canvas | null, text: string, x: number, y: number, color: string): number {
	const shapes = [...text.toUpperCase()].map((c) => ALPHABET[c] ?? ALPHABET[' ']!), width = shapes.reduce((sum, s) => sum + Number(s[0]) + 1, -1);
	if (!g) return width;
	let left = Math.round(x - width / 2);
	for (const s of shapes) { const w = Number(s[0]); for (let i = 1; i < s.length; i++) if (s[i] === '#') block(g, color, left + (i - 1) % w, y + Math.floor((i - 1) / w), 1, 1); left += w + 1; }
	return width;
}
/** Over somebody who's about to come for her: this is how high up it goes. */
export function mark(g: Canvas, palette: Record<string, string>, { x, y }: { x: number; y: number }, up = 28): void {
	const left = Math.round(x) - 1, top = Math.round(y) - up;
	block(g, palette.k!, left - 1, top - 1, 4, 9);
	block(g, palette.y!, left, top, 2, 4);
	block(g, palette.y!, left, top + 5, 2, 2);
}
