import { type Doing, front, machine } from '../../rules/parts/copies.ts';
import { block, mark } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The light under a copier's lid, going across whoever's at it, and a mark over the one who's next. What comes out of it is on paper.

/** The glass, from the middle of the bottom of the machine, how wide it is, and how wide the light on it is. */
const GLASS = { left: -21, up: 32, wide: 38, high: 3, light: 7 };
/** How long before the end it starts to go over. */
const FALLS = 0.7;

export const draw: Draw<Doing> = ({ g, art, sprites }) => {
	const { palette } = art;
	return {
		looks: (_, { now }, e) => (now.made.includes(e.id) ? 'paper' : null),
		stands(s, { part, now }) {
			const t = machine(s, part), all: [number, () => void][] = [];
			if (!t) return all;
			const bottom = t.box ? t.box[3] : t.y;
			if (now.rests > 0) all.push([bottom + 0.1, () => block(g, palette.D!, t.x + GLASS.left, bottom - GLASS.up, GLASS.wide, GLASS.high - 1)]);
			else if (now.by !== null) all.push([bottom + 0.1, () => {
				const x = Math.floor((1 - now.left / part.takes) * (GLASS.wide - GLASS.light));
				block(g, palette.w!, t.x + GLASS.left + x, bottom - GLASS.up, GLASS.light, GLASS.high);
				block(g, palette.l!, t.x + GLASS.left + x + 2, bottom - GLASS.up - 1, GLASS.light - 4, GLASS.high + 1);
			}]);
			for (const e of s.fight.growth) if (e.id === (now.by ?? now.next)) all.push([e.y + 0.2, () => mark(g, palette, e)]);
			// What it made of her stands there until it falls over.
			const { bait } = s.fight;
			if (bait?.copy === part.prints) all.push([bait.y, () => {
				const { image, x, y } = sprites.still('things', part.prints, bait.left < FALLS ? 'bent' : 'whole');
				block(g, palette.k!, bait.x - 7, bait.y - 1, 14, 2);
				g.drawImage(image, Math.round(bait.x) + x, Math.round(bait.y) + y - (bait.by === undefined ? 0 : 15));
			}]);
			return all;
		},
		lights(s, { part, now }) { const t = now.by !== null && now.rests <= 0 && machine(s, part); return t ? [[t.x, front(t).y - 12, 40]] : []; }
	};
};
