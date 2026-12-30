import { beam, type Doing, inLight, rowsOf, sitting } from '../../rules/parts/sits.ts';
import { block, mark } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The light off a picture, over whoever's come to watch it, and the backs of their heads.

/** How bright the light is where it starts and by the last row, and how much of it she keeps off whoever's behind her. */
const LIGHT = { most: 0.34, least: 0.1, shade: 0.5 };

export const draw: Draw<Doing> = ({ g, art, calm }) => {
	const { palette } = art;
	return {
		looks(_, here, e) { return sitting(here, e) === 'back' ? 'back' : null; },
		floor(s, { part }) {
			const { fight } = s, rows = rowsOf(s, part), p = fight.player;
			for (const row of rows) {
				// One light for the lot of them, as far as the last row.
				if ((row.lit && row.lit.spent > 0) || rows.some((o) => o.x === row.x && o.box[1] > row.box[1])) continue;
				const flick = calm ? 0 : (Math.floor(fight.time * 11 + row.x) * 7919 % 5) * 0.012;
				for (let y = fight.top; y < row.box[1]; y++) {
					const wide = Math.floor(beam(row, fight.top, y)), far = (y - fight.top) / (row.box[1] - fight.top);
					g.globalAlpha = LIGHT.most + (LIGHT.least - LIGHT.most) * far - flick;
					block(g, palette.g!, row.x - wide, y, wide * 2, 1);
				}
				// Her shadow goes over whoever's behind her.
				if (inLight(s, row, p)) for (let y = Math.floor(p.y); y < row.box[1]; y++) {
					const far = y - p.y, wide = 4 + far * 0.35, x = p.x + (p.x - row.x) * far / (p.y - fight.top + 30);
					g.globalAlpha = LIGHT.shade;
					block(g, palette.k!, x - wide, y, wide * 2, 1);
				}
			}
			g.globalAlpha = 1;
		},
		/** It's all the light there is in here. */
		lights(s, { part }) { return rowsOf(s, part).flatMap((row): [number, number, number][] => (row.lit && row.lit.spent > 0 ? [] : [[row.x, row.box[1] - 14, 46]])); },
		stands(s, here) {
			const all: [number, () => void][] = [];
			for (const e of s.fight.growth) if (sitting(here, e) === 'round') all.push([e.y + 0.2, () => mark(g, palette, e)]);
			return all;
		}
	};
};
