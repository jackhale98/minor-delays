import { type Doing, shakes } from '../../rules/parts/pipes.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Water in the pipes on the back wall: drips once the pumps are on, a joint that shakes and squirts, and then growth out of it with a lot of water.

/** How far above the floor the joint is, and how long the water that comes with one of them lasts. */
const JOINT = 28, GUSH = 0.5;
/** How far down the floor it reaches. */
const REACHES = 26;

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	let left: number | null = null, gush: { x: number; at: number } | null = null;
	return {
		wall({ fight: { top, time } }, here) {
			const { now, part } = here, soon = shakes(here), y = top - JOINT;
			if (left !== null && now.left < left) gush = { x: part.at[(now.from + part.at.length - 1) % part.at.length]!, at: time };
			left = now.left;
			if (!now.on) return;
			for (const [n, x] of part.at.entries()) for (let k = 0; k < 2; k++) { const t = calm ? 0.5 : (time * 0.9 + n * 0.37 + k * 0.5) % 1; block(g, palette.T!, x - 8 + k * 15, y + 10 + t * t * (JOINT - 10), 1, 2); }
			if (soon) {
				const { x, far } = soon, by = calm ? 0 : Math.floor(time * 26) % 2 ? 1 : -1;
				// The joint jumps about, and the water finds its way out round it, more and more of it.
				oval(g, palette.k!, x + by, y, 9, 8);
				oval(g, palette.o!, x + by, y, 7, 6);
				oval(g, palette.k!, x + by, y, 3, 3);
				for (let k = 0; k < 4 + far * 10; k++) { const a = k * 2.4 + (calm ? 0 : Math.floor(time * 18)), r = 9 + ((k * 5) % 7) * (0.6 + far); block(g, k % 3 ? palette.T! : '#ffffff', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 2, 2); }
			}
		},
		// Where it's going to land.
		floor({ fight: { top, time } }, here) {
			const soon = shakes(here);
			if (soon && (calm || Math.floor(time * 8) % 2)) for (const [i, w] of [10, 6, 2].entries()) block(g, palette.a!, soon.x - w / 2, top + 14 + i * 2, w, 2);
		},
		glow({ fight: { top, time } }) {
			if (!gush || time - gush.at > GUSH || time < gush.at) return;
			const age = (time - gush.at) / GUSH, { x } = gush, y = top - JOINT, down = JOINT + REACHES;
			g.globalAlpha = 1 - age * age;
			for (let k = 0; k < down; k++) { const far = k / down, half = 4 + far * 9 + (calm ? 0 : Math.sin(k * 0.6 - time * 40) * 1.5); if (far < age * 1.2 - 0.9) continue; block(g, palette.t!, x - half, y + k, half * 2, 1); block(g, palette.T!, x - half + 2, y + k, half * 2 - 4, 1); if (k % 3) block(g, '#ffffff', x - half * 0.4, y + k, half * 0.8, 1); }
			oval(g, palette.T!, x, top + REACHES, 16 + age * 14, 5 + age * 3);
			oval(g, '#ffffff', x, top + REACHES - 1, 9 + age * 8, 3);
			for (let k = 0; k < 12; k++) { const a = Math.PI + (k + 0.5) / 12 * Math.PI, r = 8 + age * 30; block(g, k % 2 ? '#ffffff' : palette.T!, x + Math.cos(a) * r, top + REACHES + Math.sin(a) * r * 0.7, 2, 2); }
			g.globalAlpha = 1;
		},
		lights({ fight: { top } }, here) { const soon = shakes(here); return here.now.on ? here.part.at.map((x): [number, number, number] => [x, top - JOINT + 6, soon?.x === x ? 38 : 22]) : []; }
	};
};
