import { type Doing, ahead } from '../../rules/parts/charges.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rough: the way it's going to go, on the ground, and a box for it.

export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	floor(s, { part, now: { all } }) {
		for (const o of all) {
			if (o.is === 'warns') {
				const { far } = ahead(s, part, all, o);
				for (let d = 14; d < far; d += 8) for (const side of [-1, 1]) block(g, palette[o.left < part.sets ? 'w' : 'P']!, Math.round(o.x + o.way.x * d - o.way.y * side * part.wide / 2), Math.round(o.y + o.way.y * d + o.way.x * side * part.wide / 2), 4, 2);
			}
			block(g, palette[o.is === 'out' ? 'S' : 'O']!, Math.round(o.x - 20), Math.round(o.y - 30), 40, 32);
			block(g, palette.s!, Math.round(o.x + Math.sign(o.way.x || 1) * 14 - 9), Math.round(o.y - 16), 18, 18);
		}
	}
});
