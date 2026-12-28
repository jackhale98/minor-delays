import type { Palette } from '../art/grids.ts';
import { block } from '../drawing/paint.ts';
import { blank } from '../drawing/sprites.ts';

// What's over the windows when nobody's bought the space. It's an ordinary old train, so there's nothing to read here.

export interface Rail { image: HTMLCanvasElement; /** Where the first station is on each map. */ maps: number[]; /** How far apart its stations are. */ pitch: number; /** The middle of every frame with something in it. */ eyes: number[] }
type Kind = 'map' | 'bare' | 'faded' | 'torn' | 'eyes' | 'blank';
const TURN: [Kind, number][] = [['map', 128], ['torn', 78], ['faded', 92], ['eyes', 58], ['blank', 104], ['bare', 64], ['faded', 118], ['torn', 88], ['blank', 70], ['eyes', 58], ['faded', 84], ['bare', 96]];
/** The corners of whatever hung there last, by row, from the edge in. */
const SCRAPS = [[17, 14, 13, 8, 7, 7, 3, 2], [9, 8, 4, 4, 2], [6, 5, 5, 2], [24, 21, 12, 11, 10, 5, 4]];

export function rail(palette: Palette, of: { cars: number; car: number; post: number; lip: number; high: number; lit: boolean; taken: [number, number][] }): Rail {
	const { car, post, lip, high, lit } = of, wide = of.cars * car, tall = high + lip * 2, [image, g] = blank(wide, tall), maps: number[] = [], eyes: number[] = [], pitch = 10;
	/** Each color as it is with the lights out, and with them on. */
	const at = (dark: string, bright: string, x: number, y: number, w: number, h: number) => block(g, palette[lit ? bright : dark]!, x, y, w, h);
	let turn = 0;
	function frame(x: number, w: number) {
		let [kind] = TURN[turn % TURN.length]!;
		if (kind === 'map' && w < 126) kind = 'bare';
		if (kind === 'eyes' && w < 40) kind = 'bare';
		turn++;
		at('k', 'G', x - 1, lip, w + 2, high);
		at('K', 'j', x, lip, w, high);
		if (kind !== 'faded' && kind !== 'blank' && kind !== 'map') for (const y of [15, 34]) at('k', 'K', x + 2, lip + y, w - 4, 1);
		if (kind === 'eyes') eyes.push(x + Math.round(w / 2));
		if (kind === 'map') {
			const first = x + Math.round((w - pitch * 11) / 2);
			at('j', 'w', x, lip, w, high);
			at('i', 'U', first, lip + 26, pitch * 11 + 2, 2);
			for (let i = 0; i < 12; i++) { at('G', 'k', first + i * pitch - 1, lip + 25, 4, 4); at('K', 'w', first + i * pitch, lip + 26, 2, 2); for (let k = 0; k < 6 + (i * 5) % 7; k++) at('q', 'G', first + i * pitch + 1 + k, lip + 21 - k, 1, 1); }
			maps.push(first);
		}
		if (kind === 'faded') {
			// The sun's had everything but the shapes.
			at('q', 'g', x, lip, w, high);
			at('j', 'G', x + 6, lip + 8, Math.round(w * 0.4), 6); at('j', 'M', x + 6, lip + 18, Math.round(w * 0.28), 3);
			at('Q', 'm', x + w - Math.round(w * 0.36), lip + 9, Math.round(w * 0.28), 33); at('q', 'M', x + w - Math.round(w * 0.3), lip + 17, Math.round(w * 0.16), 25);
			at('j', 'M', x, lip + high - 5, w, 5);
		}
		if (kind === 'blank') { at('q', 'g', x, lip, w, high); at('Q', 'm', x, lip, w, 1); at('j', 'M', x + Math.round(w * 0.5), lip, 1, high); }
		if (kind === 'torn') SCRAPS.forEach((rows, k) => rows.forEach((n, i) => { const y = k < 2 ? lip + i : lip + high - 1 - i, right = k % 2; at('G', 'm', right ? x + w - n : x, y, n, 1); at('q', 'M', right ? x + w - n : x + n - 1, y, 1, 1); }));
	}
	block(g, palette[lit ? 'Q' : 'j']!, 0, 0, wide, tall);
	for (const [x, w] of of.taken) if (x) at('k', 'G', x - 2, lip, w + 4, high);
	for (let k = 0; k < of.cars; k++) {
		let x = k * car + post + 3;
		const end = (k + 1) * car - post - 3;
		while (x < end) {
			const inside = of.taken.find(([a, w]) => x >= a - 6 && x < a + w);
			if (inside) { x = inside[0] + inside[1] + 6; continue; }
			const stop = Math.min(end, ...of.taken.filter(([a]) => a > x).map(([a]) => a - 6)), w = Math.min(TURN[turn % TURN.length]![1], stop - x);
			// A sliver isn't worth a frame of its own, so the last one takes it.
			const all = stop - x - w < 34 ? stop - x : w;
			if (all > 6) frame(x, all);
			x += all + 5;
		}
	}
	for (const y of [0, tall - lip]) { at('k', 'k', 0, y, wide, lip); at('Q', 'g', 0, y + 1, wide, 1); at('q', 'G', 0, y + 2, wide, lip - 3); }
	for (let k = 0; k <= of.cars; k++) { const x = k * car - post; at('k', 'k', x, 0, post * 2, tall); at('j', 'q', x + 2, 0, post * 2 - 4, tall); at('q', 'Q', x + 2, 0, 1, tall); }
	// The ads are behind this, so it's open where they hang.
	for (const [x, w] of of.taken) if (x) g.clearRect(x, lip, w, high);
	return { image, maps, pitch, eyes };
}
