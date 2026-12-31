import { type Doing, type Flat, near, spot, track } from '../../rules/parts/rolls.ts';
import { rests } from '../../rules/parts.ts';
import { TILT } from '../../rules/surroundings.ts';
import type { Growth } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// ROUGH. Rails, flat cars, and the holes in the wall they go through, all in plain shapes.

const ARCH = { half: 36, tall: 62 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	const cart = (x: number, y: number, long: number, dim: boolean) => {
		const left = x - long / 2;
		block(g, palette.k!, left - 1, y - 5, long + 2, 13);
		block(g, palette[dim ? 'b' : 'C']!, left, y - 4, long, 8);
		block(g, palette[dim ? 'b' : 'c']!, left, y - 4, long, 2);
		for (const at of [8, long - 14]) block(g, palette.k!, left + at, y + 5, 6, 5);
	};
	const nestOf = (growth: readonly Growth[], f: Flat) => growth.find((e) => e.id === f.nest && e.health > 0);
	return {
		/** Three holes in the wall, and in the dark behind them whichever's gone. */
		wall({ fight }, { part, now }) {
			const { around: [l, , r] } = part, { top, growth } = fight, { all, floor } = track(part, top), holes = [l, (l + r) / 2, r];
			g.save();
			g.beginPath();
			for (const x of holes) g.rect(x - ARCH.half, top - ARCH.tall, ARCH.half * 2, ARCH.tall);
			g.clip();
			block(g, '#04161b', l - 60, top - ARCH.tall, r - l + 120, ARCH.tall);
			block(g, palette.b!, l - 60, top - 12, r - l + 120, 2);
			for (const f of now.flats) if (f.gone) {
				const far = (f.at - floor) / (all - floor), x = l - 30 + (r - l + 60) * far, y = top - 12, e = nestOf(growth, f);
				cart(x, y, part.long, true);
				if (e) { block(g, palette.k!, x - 14, y - 40, 28, 36); block(g, palette.b!, x - 13, y - 39, 26, 34); for (const o of [-6, 4]) block(g, palette.w!, x + o, y - 28, 2, 2); }
			}
			g.restore();
			for (const x of holes) for (const side of [-1, 1]) block(g, palette.G!, x + side * ARCH.half - 2, top - ARCH.tall, 4, ARCH.tall);
		},
		floor(s, here) {
			const { part, now } = here, { top } = s.fight, { floor } = track(part, top);
			for (let at = 0; at <= floor; at += 7) { const c = spot(part, top, at); block(g, palette.b!, c.x - 9, c.y - 1, 18, 2); }
			for (let at = 0; at <= floor; at += 1.5) { const a = spot(part, top, at), b = spot(part, top, at + 2), d = Math.hypot(b.x - a.x, (b.y - a.y) * TILT) || 1; for (const o of [-8, 8]) block(g, palette.G!, a.x - (b.y - a.y) * TILT / d * o, a.y + (b.x - a.x) / d * o / TILT, 1, 1); }
			// Which way it'd go from here.
			const at = rests(s.fight) || s.fight.over ? null : near(s, here);
			if (at) for (let i = 0; i < 3; i++) { const c = spot(part, top, at.f.at + at.way * (part.long * 0.8 + i * 14 + (calm ? 0 : (s.fight.time * 24) % 14))); if (c.y > top) block(g, palette.Y!, c.x - 3, c.y - 2, 6, 4); }
			for (const f of now.flats) if (!f.gone) { const c = spot(part, top, f.at); g.globalAlpha = 0.4; oval(g, '#04161b', c.x, c.y + 9, part.long / 2 + 4, 4); g.globalAlpha = 1; }
		},
		stands({ fight }, { part, now }) {
			return now.flats.filter((f) => !f.gone).flatMap((f): [number, () => void][] => {
				const c = spot(part, fight.top, f.at), open = f.open > 0 && !!nestOf(fight.growth, f), on = calm || Math.floor(fight.time * 8) % 2 === 0;
				return [[c.y - 3, () => cart(c.x, c.y, part.long, false)], ...(open ? [[c.y + 1, () => {
					// Its guard's down, and how much longer for.
					const wide = Math.round(44 * Math.min(1, f.open / part.opens)), top = c.y - 54;
					block(g, palette.k!, c.x - 23, top - 1, 46, 5); block(g, palette.Y!, c.x - 22, top, wide, 3);
					for (const side of [-1, 1]) block(g, palette[on ? 'Y' : 'w']!, c.x + side * 21 - 2, c.y - 44, 4, 40);
				}] as [number, () => void]] : [])];
			});
		},
		away: (_, { now }, e) => !!now.flats.find((f) => f.nest === e.id)?.gone
	};
};
