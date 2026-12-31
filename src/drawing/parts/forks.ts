import { along, type Doing, long, on, ready, wet } from '../../rules/parts/forks.ts';
import { rests } from '../../rules/parts.ts';
import type { Fight } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A brook with two beds: the dry one, the one it's in, the front of it on its way down, and the board that turns it. Rough, till the fight's right.

type At = { x: number; y: number };
export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	/** Every bit of one bed between two places along it, row by row. */
	const strip = ({ top, bottom }: Fight, bed: At[], wide: number, from: number, to: number, paint: (x: number, y: number, far: number, off: number) => void) => {
		const xs = bed.map((p) => p.x), left = Math.floor(Math.min(...xs) - wide), right = Math.ceil(Math.max(...xs) + wide);
		for (let y = top; y < bottom + 3; y += 2) for (let x = left; x < right; x += 2) { const o = on(bed, { x, y }), bank = wide / 2 + Math.sin(x / 7 + y / 5) * 1.6; if (o.off < bank && o.far >= from && o.far <= to) paint(x, y, o.far, o.off / bank); }
	};
	return {
		laid({ fight }, here) {
			const { part, now } = here, { time } = fight, wide = part.wide, [bed, dry] = [part.beds[now.bed]!, part.beds[1 - now.bed]!], t = calm ? 0 : time;
			strip(fight, dry, wide, 0, 1e4, (x, y, _, off) => block(g, palette[off > 0.86 ? 'k' : (x * 7 + y * 13) % 41 < 3 ? 'C' : 'b']!, x, y, 2, 2));
			const water = (x: number, y: number, far: number, off: number) => { const f = Math.floor((far - t * 60) / 9 + Math.sin(y) * 2); block(g, palette[off > 0.84 ? 'T' : (f * 5 + Math.floor(off * 6)) % 11 === 0 ? 'w' : (f + Math.floor(off * 4)) % 4 === 0 ? 'T' : 't']!, x, y, 2, 2); };
			strip(fight, bed, wide, 0, 1e4, (x, y, far, off) => { if (far > now.head) block(g, palette[off > 0.86 ? 'k' : 'b']!, x, y, 2, 2); else water(x, y, far, off); });
			strip(fight, dry, wide, now.tail, 1e4, water);
			strip(fight, [part.from, part.board], wide, 0, 1e4, water);
			if (now.head < long(bed)) { const at = along(bed, now.head); for (let i = -9; i < 9; i++) block(g, '#ffffff', at.x + (i * 5) % 11 - 3, at.y + i * 2, 4, 3); }
			// Which way it'll go, once it can.
			if (ready(here) && !rests(fight) && (calm || Math.floor(time * 2) % 2)) strip(fight, dry, wide, 0, 1e4, (x, y, _, off) => { if (off > 0.86) block(g, palette.y!, x, y, 2, 2); });
		},
		stands({ fight }, here) {
			const wades = fight.growth.filter((e) => wet(here, e)).map((e): [number, () => void] => [e.y + 0.5, () => {
				const half = e.nest ? 17 : 8, deep = e.nest ? 9 : 4, t = calm ? 0 : Math.floor(fight.time * 6);
				for (let i = -half; i <= half; i++) { const high = deep + ((i * 7 + t) % 5 < 2 ? 1 : 0); block(g, palette.t!, e.x + i, e.y - high + 2, 1, high); block(g, palette[(i + t) % 4 ? 'T' : 'w']!, e.x + i, e.y - high + 1, 1, 1); }
				// What it's holding back, in the slits.
				for (let i = 0; i < Math.floor(here.now.held[e.id] ?? 0); i++) block(g, palette[Math.floor(t / 2 + i) % 3 ? 'w' : 'T']!, e.x - 14 + i * 4, e.y - 34 - (t + i * 3) % 6, 2, 2);
			}]);
			const { board } = here.part, up = here.now.bed ? -1 : 1;
			return [...wades, [board.y, () => { for (let i = -12; i <= 12; i += 2) for (let j = 0; j < 16; j += 2) block(g, palette[j < 2 ? (ready(here) && !rests(fight) ? 'y' : 'c') : i % 8 ? 'q' : 'k']!, board.x + i, board.y - j + Math.round(i * up * 0.4), 2, 2); }]];
		},
		lights({ fight }, here) {
			const { part, now } = here, bed = part.beds[now.bed]!, all: [number, number, number][] = [[part.board.x, part.board.y - 6, ready(here) && !rests(fight) ? 60 : 30]];
			for (let d = 20; d < now.head; d += 40) { const at = along(bed, d); all.push([at.x, at.y, 34]); }
			return all;
		}
	};
};
