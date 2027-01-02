import { along, type Doing, spot, type Way, wayAt } from '../../rules/parts/rounds.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The carts with nests on them, from whichever side shows, and the papers that blow about after them. The passages are drawn with the room.

/** What goes in front of a frame's name for a cart going each way. Coming toward you, it's the front, and that's the ones without anything. */
const SIDES: Record<Way, string> = { right: 'side-', down: '', left: 'side-', up: 'back-' };
/** A sheet of paper: how many go round on the draft and how fast, how long each is in the air, and how far up. */
const SHEETS = { many: 4, pace: 42, lasts: 5.5, up: 15 };
/** Those that come off the back of a cart: how long one is in the air, and how far back it goes. */
const LOOSE = { lasts: 1.7, back: 44 };

export const draw: Draw<Doing> = ({ g, art, calm }) => {
	const { palette } = art;
	/** One sheet, turning over as it goes. */
	const sheet = (x: number, y: number, up: number, turn: number) => {
		const wide = Math.max(1, Math.round(Math.abs(Math.cos(turn)) * 6)), tilt = Math.sin(turn * 0.7) > 0 ? 1 : -1;
		g.globalAlpha = 0.35;
		block(g, palette.k!, x - 2, y, 5, 1);
		g.globalAlpha = 1;
		for (let i = 0; i < 5; i++) block(g, palette[i === 2 && wide > 3 ? 'M' : wide < 3 ? 'm' : 'w']!, x - wide / 2 + (i > 2 ? tilt : 0), y - up - 4 + i, wide, 1);
	};
	return {
		stance(_, { part }, at) { const way = wayAt(part, along(part, at)); return { thing: part.draws, side: SIDES[way], left: way === 'left', away: way === 'up' }; },
		stands({ fight }, { part, now }) {
			const all: [number, () => void][] = [], put = (at: { x: number; y: number }, up: number, turn: number) => all.push([at.y, () => sheet(at.x, at.y, up, turn)]), { draft } = part;
			if (calm) return all;
			// Out between the bars, and off down the passages until they come to rest.
			if (draft) for (let i = 0; i < SHEETS.many; i++) {
				const on = (fight.time / SHEETS.lasts + i / SHEETS.many) % 1, off = Math.min(1, on * 6), to = spot(part, along(part, draft) + on * SHEETS.lasts * SHEETS.pace * (0.8 + i * 0.13));
				put({ x: draft.x + (to.x - draft.x) * off, y: draft.y + (to.y + (i % 2 ? 8 : -7) - draft.y) * off }, (Math.sin(on * Math.PI) * 0.7 + Math.abs(Math.sin(on * 11 + i)) * 0.3) * SHEETS.up, on * 24 + i);
			}
			if (!rests(fight)) for (const e of fight.growth) {
				const far = now.at[e.id];
				if (!e.nest || far === undefined) continue;
				const on = (fight.time / LOOSE.lasts + e.id * 0.37) % 1;
				put(spot(part, far - 22 - on * LOOSE.back), (1 - on) * 18 + Math.abs(Math.sin(on * 7)) * 5, on * 13 + e.id);
			}
			return all;
		}
	};
};
