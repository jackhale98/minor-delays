import { screens, type Doing, wets } from '../../rules/parts/sprays.ts';
import { crosses } from '../../rules/surroundings.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

export const draw: Draw<Doing> = ({ g }) => ({
	shakes({ fight }, { now, left }, e) { return now && e.id === now.id && left > 0 ? Math.round(Math.sin(fight.time * 50)) : 0; },
	floor(s, { part, now, left }) {
		const e = now && s.fight.growth.find((o) => o.id === now.id);
		if (!e) return;
		const all = screens(s), on = left <= 0, t = s.fight.time;
		for (let y = e.y + 2; y < Math.min(s.fight.bottom + 2, e.y + part.reach); y += 2) for (let x = Math.round(e.x - part.reach); x < e.x + part.reach; x += 2) {
			if (!wets(part, e, { x, y }) || all.some((box) => crosses(box, { x: e.x, y: e.y - 2 }, x - e.x, y - e.y + 2))) continue;
			const n = (Math.imul(x * 73 ^ Math.round(y) * 151, 2654435761) >>> 0) % 100;
			if (on ? (n + t * 200) % 100 < 62 : n < 12 + 24 * (1 - left / part.warns)) { g.globalAlpha = on ? 0.8 : 0.6; block(g, on ? '#bfe6f2' : '#6fa9c0', x, y, 2, on ? 2 : 1); }
		}
		g.globalAlpha = 1;
	}
});
