import { ahead, BODY, type Doing, FRONT, set } from '../../rules/parts/charges.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rough: the way it's going to go, on the ground, and a box for it.

export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	floor(s, { part, now: o }) {
		if (o.is === 'rests') return;
		const { far } = ahead(s, part, o);
		for (let d = -BODY.long; d < far + FRONT; d += 8) for (const side of [-1, 1]) block(g, palette[set(part, o) ? 'w' : 'P']!, Math.round(o.x + o.way.x * d - o.way.y * side * part.wide / 2), Math.round(o.y + o.way.y * d + o.way.x * side * part.wide / 2), 4, 2);
	},
	stands: (_, { now: o }) => [[o.y + 6, () => {
		block(g, palette.O!, Math.round(o.x - 20), Math.round(o.y - 26), 40, 34);
		block(g, palette.s!, Math.round(o.x + Math.sign(o.way.x || 1) * 14 - 9), Math.round(o.y - 10), 18, 18);
	}]]
});
