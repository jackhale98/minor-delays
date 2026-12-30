import { CLEAR, type Doing, DOORWAY, soon, stopOf, stuck } from '../../rules/parts/doors.ts';
import type { Sim } from '../../rules/state.ts';
import { block, letter } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { SILL } from '../rooms.ts';

// The lamps over a pair of doors that's about to open, and the air going out of it. The doors themselves slide in monsters.ts, since
// growth can open them too.

/** The lamps over each half: the rows they're on in a car, and how far from the middle they start and stop. Then the row of the ones on the sill. */
const OVER = { top: 19, high: 3, from: 4, to: 20, sill: 68 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	const left = (s: Sim, here: Doing) => soon(s, here, { x: here.now!.x, y: s.fight.top });
	return {
		// What they've opened for, if it's put up on the screens.
		shows(_, here) {
			const text = stopOf(here)?.shows;
			return text ? { paint: (at, top) => {
				const on = calm || here.left <= 0 || Math.floor(here.left * 5) % 2 === 0;
				block(g, palette.K!, at + 1, top + 1, 17, 11);
				if (on) letter(g, text, at + 9.5, top + 4, palette.a!);
			} } : null;
		},
		// Blinking until it opens, and then on for as long as it is, unless something's in the way. There's a pair on the sill too, since the sign can be over the ones above.
		wall(s, here) {
			const { x: mid } = here.now!, down = s.fight.top - SILL, warns = left(s, here), on = calm || Math.floor((warns > 0 ? warns : stuck(s.fight) ? s.fight.time : 0) * 7) % 2 === 0;
			for (const [top, high] of [[OVER.top, OVER.high], [OVER.sill, 2]] as const) for (const x of [mid - OVER.to, mid + OVER.from]) { block(g, palette.k!, x - 1, top + down - 1, OVER.to - OVER.from + 2, high + 2); block(g, palette[on ? 'a' : 'A']!, x, top + down, OVER.to - OVER.from, high); }
		},
		// The air going out of it, from as far off as it takes hold of anything.
		floor(s, here) {
			if (left(s, here) > 0) return;
			// It all goes at once when whatever held them does.
			const { fight } = s, d = here.now!, many = d.clears ? 30 : 12, wide = d.clears ? CLEAR.beside : DOORWAY.half + DOORWAY.beside, deep = d.clears ? CLEAR.deep : DOORWAY.deep;
			for (let i = 0; i < many; i++) {
				const part = calm ? (i % 3 + 0.5) / 3 : (fight.time * (d.clears ? 3.4 : 1.7) + i * 0.37) % 1, side = (i / (many - 1) * 2 - 1) * wide, x = d.x + side * (1 - part * (d.clears ? 0.8 : 0.55)), y = fight.top + deep * (1 - part), long = (d.clears ? 5 : 2) + part * 4;
				g.globalAlpha = 0.25 + part * 0.45;
				block(g, palette.g!, x, y - long, 1, long);
			}
			g.globalAlpha = 1;
		},
		lights: (s, here) => { const warns = left(s, here); return [[here.now!.x, s.fight.top + 6, warns > 0 && !calm && Math.floor(warns * 7) % 2 ? 22 : 44]]; }
	};
};
