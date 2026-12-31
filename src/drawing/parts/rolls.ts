import { type Doing, type Flat, near, type Rolls, spot, stand, track } from '../../rules/parts/rolls.ts';
import { clamp } from '../../rules/hits.ts';
import { rests } from '../../rules/parts.ts';
import { TILT } from '../../rules/surroundings.ts';
import type { Fight, Growth } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// ROUGH. Rails, flat cars, and the holes in the wall they go through, all in plain shapes.

const ARCH = { half: 34, tall: 52 };
/** How far up the room a nest's drawn from the middle of what it's on. */
const UP = 0;

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	const cart = (x: number, y: number, long: number, dim: boolean) => {
		const left = x - long / 2;
		block(g, palette.k!, left - 1, y - 5, long + 2, 13);
		block(g, palette[dim ? 'b' : 'C']!, left, y - 4, long, 8);
		block(g, palette[dim ? 'b' : 'c']!, left, y - 4, long, 2);
		for (const at of [8, long - 14]) block(g, palette.k!, left + at, y + 5, 6, 5);
	};
	/** How far to one side one that's swelling has rocked, more and faster until they're out. */
	const strain = ({ time }: Fight, part: Rolls, f: Flat): number => { const fat = 1 - f.swell / part.swells.for; return calm ? 0 : Math.sin(time * (14 + fat * 18)) * (0.8 + fat * 2.2); };
	const nestOf = (growth: readonly Growth[], f: Flat) => growth.find((e) => e.id === f.nest && e.health > 0);
	return {
		/** Three holes in the wall, and in the dark behind them whichever's gone. */
		wall({ fight }, { part, now }) {
			const { around: [l, , r] } = part, { top, growth } = fight, { all, floor } = track(part, top), holes = [l, (l + r) / 2, r], back = now.flats.find((f) => f.ready);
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
			// The way it'll come in: its posts fill up as it gets nearer, and are full when it's there.
			if (back) {
				const far = back.gone ? clamp((back.way > 0 ? back.at - floor : all - back.at) / (all - floor), 0, 1) : 0, x = back.way > 0 ? r : l, tall = Math.round(ARCH.tall * far);
				for (const side of [-1, 1]) { block(g, palette.k!, x + side * ARCH.half - 4, top - ARCH.tall - 2, 8, ARCH.tall + 2); block(g, palette.Y!, x + side * ARCH.half - 3, top - tall, 6, tall); }
				block(g, palette.Y!, x - ARCH.half, top - ARCH.tall - 5, ARCH.half * 2, 3);
			}
		},
		floor(s, here) {
			const { part, now } = here, { top } = s.fight, { floor } = track(part, top);
			for (let at = 0; at <= floor; at += 7) { const c = spot(part, top, at); block(g, palette.b!, c.x - 9, c.y - 1, 18, 2); }
			for (let at = 0; at <= floor; at += 1.5) { const a = spot(part, top, at), b = spot(part, top, at + 2), d = Math.hypot(b.x - a.x, (b.y - a.y) * TILT) || 1; for (const o of [-8, 8]) block(g, palette.G!, a.x - (b.y - a.y) * TILT / d * o, a.y + (b.x - a.x) / d * o / TILT, 1, 1); }
			// Where it'll stop, for her to be beside.
			const back = now.flats.find((f) => f.ready);
			if (back) { const c = spot(part, top, stand(part, top, back.way > 0 ? 0 : part.many - 1)); for (const x of [-1, 1]) for (const y of [-1, 1]) { block(g, palette.Y!, c.x + x * 34 - (x > 0 ? 10 : 0), c.y + y * 13, 10, 2); block(g, palette.Y!, c.x + x * 34 - (x > 0 ? 2 : 0), c.y + y * 13 - (y > 0 ? 5 : 0), 2, 6); } }
			// Which way it'd go from here.
			const at = rests(s.fight) || s.fight.over ? null : near(s, here);
			if (at) for (let i = 0; i < 3; i++) { const c = spot(part, top, at.f.at + at.way * (part.long * 0.8 + i * 14 + (calm ? 0 : (s.fight.time * 24) % 14))); if (c.y > top) block(g, palette[at.f.swell > 0 ? 'Y' : 'G']!, c.x - 3, c.y - 2, 6, 4); }
			for (const f of now.flats) if (!f.gone) { const c = spot(part, top, f.at); g.globalAlpha = 0.4; oval(g, '#04161b', c.x, c.y + 9, part.long / 2 + 4, 4); g.globalAlpha = 1; }
		},
		stands({ fight }, { part, now }) {
			return now.flats.filter((f) => !f.gone).flatMap((f): [number, () => void][] => {
				const c = spot(part, fight.top, f.at), open = f.open > 0 && !!nestOf(fight.growth, f), fat = f.swell > 0 ? 1 - f.swell / part.swells.for : 0, on = calm || Math.floor(fight.time * 8) % 2 === 0;
				const rock = f.swell > 0 ? strain(fight, part, f) : 0;
				return [[c.y - 3, () => {
					g.save();
					g.translate(Math.round(c.x), Math.round(c.y) + 8);
					g.transform(1, rock * 0.03, 0, 1, 0, 0);
					g.translate(-Math.round(c.x), -Math.round(c.y) - 8);
					cart(c.x + rock * 0.5, c.y, part.long, false);
					g.restore();
				}], ...(f.swell > 0 ? [[c.y + 1, () => {
					// It's straining at its door, and the light in there gets out round it, further and further.
					const x = Math.round(c.x + rock) - 11, y = Math.round(c.y) - UP - 24, out = 2 + Math.round(fat * 12), wide = 1 + Math.round(fat * 2);
					for (const [l, t, w, h] of [[x - wide, y, wide, 17], [x + 21, y, wide, 17], [x, y - wide, 21, wide], [x, y + 17, 21, wide]] as const) block(g, palette[fat > 0.5 && on ? 'w' : 'Y']!, l, t, w, h);
					g.globalAlpha = 0.5 + fat * 0.4;
					for (const side of [-1, 1]) for (const [k, up] of [[0, -4], [8, 0], [16, 4]] as const) for (let n = 1; n <= out; n += 2) block(g, palette.Y!, (side < 0 ? x - wide : x + 21 + wide) + side * n, y + k + up * n / 10, 2, 1);
					g.globalAlpha = 1;
					if (!calm && Math.abs(rock) > 1) block(g, palette.w!, c.x + Math.sign(rock) * (part.long / 2 - 8), c.y + 9, 3, 1);
				}] as [number, () => void]] : []), ...(open ? [[c.y + 1, () => {
					// Its door's open, and how much longer for.
					const wide = Math.round(44 * Math.min(1, f.open / part.opens)), top = c.y - 54;
					block(g, palette.k!, c.x - 23, top - 1, 46, 5); block(g, palette.Y!, c.x - 22, top, wide, 3);
					for (const side of [-1, 1]) block(g, palette[on ? 'Y' : 'w']!, c.x + side * 21 - 2, c.y - 44, 4, 40);
				}] as [number, () => void]] : [])];
			});
		},
		/** The one to shove, and the way it'll come back, show up across a dark room. */
		lights({ fight }, { part, now }) {
			const fat = now.flats.find((f) => f.swell > 0), back = now.flats.find((f) => f.ready), { around: [l, , r] } = part, all: [number, number, number][] = [];
			if (fat) { const c = spot(part, fight.top, fat.at); all.push([c.x, c.y - 20, 44]); }
			if (back) all.push([back.way > 0 ? r : l, fight.top - 20, 50]);
			return all;
		},
		shut: (_, { now }, e) => { const f = now.flats.find((o) => o.nest === e.id); return !!f && f.open <= 0; },
		shakes: ({ fight }, { part, now }, e) => { const f = now.flats.find((o) => o.nest === e.id); return f && f.swell > 0 ? strain(fight, part, f) : 0; },
		away: (_, { now }, e) => !!now.flats.find((f) => f.nest === e.id)?.gone
	};
};
