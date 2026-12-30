import type { Doing } from '../../rules/parts/carries.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A walkway, as a stand-in: clear before finished.

/** How far apart the ribs of a belt are, and its arrows. */
const RIB = 6, ARROW = 54;

export const draw: Draw<Doing> = ({ g, art: { palette } }) => {
	/** The end of its handrail, turning under. The glass that held up the rest of it is long gone. `into` is which way the belt is from there. */
	const handrail = (x: number, y: number, into: number) => {
		const at = (from: number, up: number, wide: number, tall: number, color: string) => block(g, palette[color]!, into > 0 ? x + from : x - from - wide, y - up, wide, tall);
		// What you can see through, and what holds it up.
		for (const [from, up] of [[6, 11], [5, 9], [14, 8], [13, 6], [21, 10]] as const) at(from, up, 2, 1, 'N');
		for (const from of [2, 17, 32]) { at(from, 12, 2, 10, 'k'); at(from, 12, 1, 10, 'g'); }
		at(0, 14, 41, 3, 'k'); at(-2, 13, 3, 2, 'k'); at(-3, 11, 2, 7, 'k'); at(-2, 5, 3, 2, 'k'); at(1, 14, 38, 1, 'Q');
		// Where it's come off.
		at(41, 12, 2, 4, 'k'); at(43, 9, 2, 5, 'k'); at(44, 5, 2, 4, 'k');
		at(-1, 2, 42, 2, 'G'); at(-1, 2, 42, 1, 'g');
	};
	return {
		// Ribs and arrows that move the way it does, as fast as it does, a rail along each side, and a comb where it goes under the floor.
		laid(_, { part: { box: [l, t, r, b], way }, now: { far } }) {
			const from = (every: number) => l + (((far * way) % every) + every) % every, mid = (t + b) / 2, tall = (b - t) / 2 - 7;
			block(g, palette.k!, l, t, r - l, b - t);
			for (let x = from(RIB); x < r; x += RIB) block(g, palette.K!, x, t + 2, 2, b - t - 4);
			for (let x = from(ARROW) - ARROW; x < r + ARROW; x += ARROW) for (let y = -tall; y <= tall; y++) {
				const tip = x - way * Math.abs(y) * 0.8, left = Math.max(l, tip - 2), right = Math.min(r, tip + 3);
				if (right > left) block(g, palette[Math.abs(y) > tall - 1 ? 'A' : 'Y']!, left, mid + y, right - left, 1);
			}
			for (const y of [t - 1, b - 1]) { block(g, palette.G!, l - 3, y, r - l + 6, 1); block(g, palette.q!, l - 3, y + 1, r - l + 6, 1); }
			for (const x of [l - 3, r - 1]) { block(g, palette.a!, x, t + 1, 4, b - t - 2); for (let y = t + 2; y < b - 2; y += 3) block(g, palette.k!, x === l - 3 ? x + 2 : x, y, 2, 1); }
		},
		stands: (_, { part: { box: [l, t, r, b] } }) => [t, b].flatMap((y) => ([[l, 1], [r, -1]] as const).map(([x, into]): [number, () => void] => [y + 1, () => handrail(x, y + 1, into)])),
		lights: (_, { part: { box: [l, t, r, b] } }) => { const n = Math.ceil((r - l) / 34); return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [l + (r - l) * i / n, (t + b) / 2, i % n ? 27 : 34]); }
	};
};
