import { type Doing, long, spot } from '../../rules/parts/rounds.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

export const draw: Draw<Doing> = ({ g, art }) => {
	const { palette } = art;
	return {
		floor(s, { part, now }) {
			g.globalAlpha = 0.5;
			for (let u = 20; u < long(part); u += 60) { const a = spot(part, u), b = spot(part, u + 4), dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) block(g, palette.w!, a.x - dx * i + dy * i * k, a.y - dy * i + dx * i * k, 2, 2); }
			g.globalAlpha = 1;
			for (const e of s.fight.growth) if (e.nest && now.at[e.id] !== undefined) { block(g, palette.k!, e.x - 22, e.y - 6, 44, 12); block(g, palette.B!, e.x - 21, e.y - 5, 42, 8); }
		}
	};
};
