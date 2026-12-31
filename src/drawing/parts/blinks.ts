import { type Doing, hung, sees, spotOf } from '../../rules/parts/blinks.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rough: the paintings, the light over each one she's facing, and how long there is before what's in it climbs out.

const WIDE = 34, HIGH = 36;
export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	wall(s, here) {
		const { fight } = s, { part, now } = here;
		part.at.forEach((_, i) => {
			const { x, y } = spotOf(fight, part, i), left = x - WIDE / 2, top = y - HIGH + 10, on = !rests(fight) && sees(s, part, x), o = now.in.find(({ frame }) => frame === i);
			if (on) { g.globalAlpha = 0.5; block(g, palette.a!, left - 4, top - 4, WIDE + 8, HIGH + 8); g.globalAlpha = 1; }
			block(g, palette.k!, left - 1, top - 1, WIDE + 2, HIGH + 2);
			block(g, palette[on ? 'y' : 'Y']!, left, top, WIDE, HIGH);
			block(g, palette.k!, left + 3, top + 3, WIDE - 6, HIGH - 6);
			block(g, palette[o ? 'D' : 'N']!, left + 4, top + 4, WIDE - 8, HIGH - 8);
			if (!o) block(g, palette.E!, left + 4, top + 22, WIDE - 8, HIGH - 26);
			else if (!on) block(g, palette.w!, left, top + HIGH + 2, WIDE * o.left / part.waits, 2);
		});
	},
	lights(s, { part }) { return part.at.map((x): [number, number, number] => [x, s.fight.top - part.up - 8, sees(s, part, x) ? 40 : 22]); },
	looks(_, here, e) { return hung(here, e) ? { look: 'usual', as: 'move1' } as never : null; }
});
