import type { Palette } from '../art/grids.ts';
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

/** The growth where it has spread over a wall, a seat or a floor. */
export function spread(g: Canvas, palette: Palette, roll: () => number, x: number, y: number, n: number, up: boolean): void {
	const tips = [[x, y, roll() * 6.3]] as [number, number, number][];
	for (let k = 0; k < n; k++) {
		const [px, py, was] = tips[Math.floor(roll() * tips.length)]!, a = was + (roll() - 0.5) * 1.6, tip: [number, number, number] = [px + Math.cos(a) * 3, py + Math.sin(a) * (up ? 2 : 1.4), a];
		block(g, palette[roll() < 0.6 ? 'd' : 'p']!, tip[0], tip[1], 3, 2);
		if (roll() < 0.18) block(g, palette.P!, tip[0], tip[1] - 1, 2, 1);
		tips.push(tip);
	}
}

/** A sign-writer's alphabet, five rows high. Each letter is its width, then its pixels. */
const ALPHABET: Record<string, string> = {
	A: '3.#.#.#####.##.#', B: '3##.#.###.#.###.', C: '3.###..#..#...##', D: '3##.#.##.##.###.', E: '3####..##.#..###', F: '3####..##.#..#..', G: '3.###..#.##.#.##', H: '3#.##.#####.##.#', I: '3###.#..#..#.###',
	J: '3..#..#..##.#.#.', K: '3#.##.###.#.##.#', L: '3#..#..#..#..###', M: '5#...###.###.#.##...##...#', N: '4#..###.##.###..##..#', O: '3.#.#.##.##.#.#.', P: '3##.#.###.#..#..', Q: '3.#.#.##.##.#.##', R: '3##.#.###.#.##.#', S: '3.###...#...###.',
	T: '3###.#..#..#..#.', U: '3#.##.##.##.####', V: '3#.##.##.##.#.#.', W: '5#...##...##.#.###.###...#', X: '3#.##.#.#.#.##.#', Y: '3#.##.#.#..#..#.', Z: '3###..#.#.#..###', '/': '3..#..#.#.#..#..', '-': '2....##....', "'": '1##...', '.': '1....#', ' ': '2..........'
};
/** Writes a name the way a station does: capitals, centered. Returns how wide it is. */
export function letter(g: Canvas | null, text: string, x: number, y: number, color: string): number {
	const shapes = [...text.toUpperCase()].map((c) => ALPHABET[c] ?? ALPHABET[' ']!), width = shapes.reduce((sum, s) => sum + Number(s[0]) + 1, -1);
	if (!g) return width;
	let left = Math.round(x - width / 2);
	for (const s of shapes) { const w = Number(s[0]); for (let i = 1; i < s.length; i++) if (s[i] === '#') block(g, color, left + (i - 1) % w, y + Math.floor((i - 1) / w), 1, 1); left += w + 1; }
	return width;
}
