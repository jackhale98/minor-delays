import { type Doing, posing } from '../../rules/parts/poses.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Whatever's standing still turns into something on display: it's stopped with its arms up, in the same cloth as the dummies, with a light on
// it, a stand under it and what it costs.

/** How wide the stand is, for something this `big` and for anything smaller. The small ones have no ticket. How far from its middle and up from the floor that hangs. */
const STAND = { big: 5, wide: 20, small: 11, high: 3 }, TICKET = { x: 7, up: 9, wide: 7, high: 5 };
/** The moment it stops: how long it's white for, how long the glints last, and how many there are. */
const SNAP = { white: 0.07, glints: 0.3, many: 6 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	/** When each of them stopped. */
	const since = new Map<number, number>();
	return {
		looks({ fight }, here, e) {
			if (!posing(here, e)) return null;
			return { look: !calm && fight.time - (since.get(e.id) ?? fight.time) < SNAP.white ? 'white' : 'cloth', as: 'poised' };
		},
		floor({ fight, content }, here) {
			for (const id of since.keys()) if (!here.now.still.some((o) => o.id === id)) since.delete(id);
			for (const e of fight.growth) if (posing(here, e)) {
				if (!since.has(e.id)) since.set(e.id, fight.time);
				const wide = content.enemies[e.kind]!.size < STAND.big ? STAND.small : STAND.wide, left = Math.round(e.x - wide / 2), top = Math.round(e.y - 1);
				g.globalAlpha = 0.45;
				oval(g, palette.w!, e.x, e.y + 1, wide * 0.9, wide * 0.4);
				g.globalAlpha = 1;
				block(g, palette.k!, left + 1, top - 1, wide - 2, STAND.high + 2);
				block(g, palette.k!, left, top, wide, STAND.high);
				block(g, palette.y!, left + 2, top, wide - 4, 1);
				block(g, palette.Y!, left + 1, top + 1, wide - 2, 1);
			}
		},
		stands({ fight, content }, here) {
			return fight.growth.filter((e) => posing(here, e)).flatMap((e): [number, () => void][] => {
				const big = content.enemies[e.kind]!.size >= STAND.big, age = (fight.time - (since.get(e.id) ?? fight.time)) / SNAP.glints;
				return [
					...(big ? [[e.y + 0.3, () => {
						const left = Math.round(e.x) + TICKET.x, top = Math.round(e.y) - TICKET.up;
						block(g, palette.k!, left - 3, top - 2, 4, 1);
						block(g, palette.k!, left - 1, top - 1, TICKET.wide + 2, TICKET.high + 2);
						block(g, palette.w!, left, top, TICKET.wide, TICKET.high);
						block(g, palette.O!, left + 2, top + 1, TICKET.wide - 3, 1);
						block(g, palette.O!, left + 2, top + 3, TICKET.wide - 4, 1);
					}] as [number, () => void]] : []),
					// Glints all round it, on their way out.
					...(age < 1 && !calm ? [[e.y + 0.4, () => {
						for (let i = 0; i < SNAP.many; i++) {
							const a = (i / SNAP.many + 0.08) * Math.PI * 2, far = (big ? 12 : 8) + age * 7, x = e.x + Math.cos(a) * far, y = e.y - (big ? 8 : 4) + Math.sin(a) * far * 0.8;
							block(g, palette.w!, x - 1, y, 3, 1);
							block(g, palette.w!, x, y - 1, 1, 3);
						}
					}] as [number, () => void]] : [])
				];
			});
		},
		lights({ fight }, here) { return fight.growth.filter((e) => posing(here, e)).map((e) => [e.x, e.y - 5, 22]); }
	};
};
