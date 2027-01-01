import type { Doing } from '../../rules/parts/floats.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	floor({ fight }, { part: { rows: [top, bottom], from }, now }) {
		const water = fight.things.find((t) => t.id === now.water);
		if (!water) return;
		g.globalAlpha = 0.75;
		block(g, water.live !== null ? '#d8f6ff' : '#2c5870', from, top, fight.width - from, bottom - top);
		g.globalAlpha = 0.5;
		for (let i = 0; i < 40; i++) block(g, '#8fc4d8', from + ((i * 67 + now.way * fight.time * 26) % (fight.width - from) + fight.width - from) % (fight.width - from), top + 3 + (i * 13) % (bottom - top - 5), 12, 1);
		g.globalAlpha = 1;
	},
	stands({ fight }, { now }) {
		return now.boats.flatMap(({ id }) => { const t = fight.things.find((o) => o.id === id); if (!t?.box) return []; const [l, top, r, b] = t.box, up = 9 - Math.round(Math.sin(fight.time * 2 + id)); return [[b, () => { block(g, palette.k!, l, top - up, r - l, b - top + up); block(g, '#a8733c', l + 1, top - up + 1, r - l - 2, b - top - 1); block(g, '#6e4722', l + 1, b - up, r - l - 2, up - 1); }] as [number, () => void]]; });
	}
});
