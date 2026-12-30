import { type Doing, posing } from '../../rules/parts/poses.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A stand under whatever's standing still, and what it costs.

/** How wide the stand is, for something this `big` and for anything smaller. The small ones have no ticket. How far from its middle and up from the floor that hangs. */
const STAND = { big: 5, wide: 20, small: 11, high: 3 }, TICKET = { x: 7, up: 9, wide: 7, high: 5 };

export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	floor({ fight, content }, here) {
		for (const e of fight.growth) if (posing(here, e)) {
			const wide = content.enemies[e.kind]!.size < STAND.big ? STAND.small : STAND.wide, left = Math.round(e.x - wide / 2), top = Math.round(e.y - 1);
			block(g, palette.k!, left + 1, top - 1, wide - 2, STAND.high + 2);
			block(g, palette.k!, left, top, wide, STAND.high);
			block(g, palette.y!, left + 2, top, wide - 4, 1);
			block(g, palette.Y!, left + 1, top + 1, wide - 2, 1);
		}
	},
	stands({ fight, content }, here) {
		return fight.growth.filter((e) => posing(here, e) && content.enemies[e.kind]!.size >= STAND.big).map((e): [number, () => void] => [e.y + 0.3, () => {
			const left = Math.round(e.x) + TICKET.x, top = Math.round(e.y) - TICKET.up;
			block(g, palette.k!, left - 3, top - 2, 4, 1);
			block(g, palette.k!, left - 1, top - 1, TICKET.wide + 2, TICKET.high + 2);
			block(g, palette.w!, left, top, TICKET.wide, TICKET.high);
			block(g, palette.O!, left + 2, top + 1, TICKET.wide - 3, 1);
			block(g, palette.O!, left + 2, top + 3, TICKET.wide - 4, 1);
		}]);
	}
});
