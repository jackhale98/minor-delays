import type { Doing } from '../../rules/parts/recites.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The lamp on the box a recording plays from, for as long as it does.

/** How far over the foot of the wall it is, and how far to the side. */
const LAMP = { up: 46, side: 0 };
export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => ({
	wall({ fight }, { part, now }) {
		if (now.left <= 0) return;
		const x = part.at[0]! + LAMP.side, y = fight.top - LAMP.up;
		block(g, palette.k!, x - 2, y - 2, 4, 4);
		block(g, palette[calm || Math.floor(now.left * 5) % 3 ? 'y' : 'Y']!, x - 1, y - 1, 2, 2);
	},
	lights: ({ fight }, { part, now }) => (now.left > 0 ? [[part.at[0]! + LAMP.side, fight.top - LAMP.up, 16]] : [])
});
