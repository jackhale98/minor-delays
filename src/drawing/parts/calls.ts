import { beside } from '../../rules/course.ts';
import { type Calls, carsOf, type Doing, round, stopsAt, wayOf } from '../../rules/parts/calls.ts';
import type { Fight, Sim } from '../../rules/state.ts';
import { TILT } from '../../rules/surroundings.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { tallest } from '../rooms.ts';
import { blank } from '../sprites.ts';

// A toy train and its track. Its cars are drawn from every side, because all of it can be seen going round the bends.

/** How far each rail is from the middle of the track, how long its ties are and how far apart. */
const GAUGE = 4, TIE = { long: 6, every: 6 };
/** How many degrees there are between one drawing of a car and the next. */
const TURN = 15;
/** The one on the other line crosses in this long, and is gone this long before the real one's beside her. */
const CROSSES = { takes: 1.5, before: 0.15 };

export const draw: Draw<Doing> = ({ g, art, sprites, behind, once }) => {
	const { palette } = art;
	/** A bed of gravel with the snow brushed off it, ties, and two rails. */
	const track = (fight: Fight, part: Calls) => once(part, 'track', () => {
		const [image, g] = blank(fight.width, tallest(fight.bottom)), c = round(part), ways: [number, (far: number, off: number) => { x: number; y: number }][] = [[c.length, (far, off) => beside(c, far, off)]];
		if (part.other !== undefined) ways.push([fight.width, (far, off) => ({ x: far, y: part.other! + off / TILT })]);
		const dot = (color: string, { x, y }: { x: number; y: number }, down = 0) => block(g, palette[color]!, x, y + down, 1, 1);
		for (const [long, at] of ways) {
			for (let far = 0; far < long; far += 0.4) for (let off = -TIE.long - 1.6; off <= TIE.long + 1.6; off += 0.8) dot(Math.abs(off) > TIE.long + 0.4 ? 'M' : 'G', at(far, off));
			for (let far = 1; far < long - 1; far += TIE.every) for (const more of [0, 0.7, 1.4]) for (let off = -TIE.long; off <= TIE.long; off += 0.5) dot('b', at(far + more, off));
			for (const side of [-GAUGE, GAUGE]) { for (let far = 0; far < long; far += 0.4) dot('k', at(far, side), 1); for (let far = 0; far < long; far += 0.4) dot('m', at(far, side)); }
		}
		return image;
	});
	/** Which drawing of a car it is for the way it points, and whether that's mirrored. */
	const facing = (dx: number, dy: number, end: 'front' | 'back' | null): [string, boolean] => {
		const left = dx < -1e-6, n = Math.round(Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI / TURN);
		// One in the middle is the same from either end.
		return end ? [`${end}-${n + 6}`, left] : [`mid-${Math.abs(n)}`, n < 0 ? !left : left];
	};
	const car = (part: Calls, x: number, y: number, frame: string, left: boolean) => { const s = sprites.still('things', part.thing, frame, left); g.globalAlpha = 0.3; block(g, palette.k!, x - s.image.width / 2 + 3, y + part.wide / 2 / TILT, s.image.width - 6, 2); g.globalAlpha = 1; g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); return s.image; };
	const end = (i: number, { cars }: Calls) => (i === 0 ? 'front' : i === cars - 1 ? 'back' : null);
	/** The one on the other line, for as long as something's on its way outside: how far along its front is, and which way it's going. */
	const other = ({ fight }: Sim, part: Calls): { x: number; way: number } | null => {
		if (part.other === undefined) return null;
		for (const { part: { do: kind }, left = 0, now } of fight.does as { part: { do: string }; left?: number; now: { way?: number } | null }[]) if (kind === 'passes' && now?.way && left > 0 && left < CROSSES.takes + CROSSES.before) {
			const all = fight.width + part.cars * (part.long + part.gap), gone = (1 - (left - CROSSES.before) / CROSSES.takes) * all;
			return { x: now.way > 0 ? gone : fight.width - gone, way: now.way };
		}
		return null;
	};
	return {
		/** Where it is on its line, with a stop for each of the doors. */
		shows(s, { part, now }) {
			if (now.at === null) return null;
			return { paint: (left, top) => {
				const c = round(part), [l, t, r, b] = part.around, on = c.at(now.at!), to = ({ x, y }: { x: number; y: number }): [number, number] => [left + 3 + Math.round((x - l) / (r - l) * 12), top + 3 + Math.round((y - t) / (b - t) * 6)];
				block(g, palette.K!, left + 1, top + 1, 17, 11);
				for (let far = 0; far < c.length; far += 6) { const [x, y] = to(c.at(far)); block(g, palette.L!, x, y, 1, 1); }
				for (const x of s.fight.exits) { const [at, y] = to({ x, y: t }); block(g, palette.w!, at, y, 1, 1); }
				const [x, y] = to(on);
				block(g, palette.a!, x - 1, y - 1, 3, 3);
				block(g, palette.l!, x, y, 1, 1);
			} };
		},
		laid({ fight }, { part }) { g.drawImage(track(fight, part), 0, 0); },
		stands(s, here) {
			const { part, now } = here, { fight } = s, foot = part.wide / 2 / TILT, by = other(s, part), each = part.long + part.gap, stops = stopsAt(part);
			const all = carsOf(s, here).map((on, i): [number, () => void] => {
				const [frame, left] = facing(on.dx, on.dy, end(i, part));
				return [on.y + foot, () => behind(s, { x: on.x, y: on.y + foot }, car(part, on.x, on.y, now.open && i === stops ? `open${s.fight.time % 2 < 1 ? 1 : 2}` : frame, left))];
			});
			if (by) for (let i = 0; i < part.cars; i++) { const x = by.x - by.way * (part.long / 2 + i * each); if (x > -each && x < fight.width + each) { const [frame, left] = facing(by.way, 0, end(i, part)); all.push([part.other! + foot, () => { car(part, x, part.other!, frame, left); }]); } }
			return all;
		},
		/** The lamp on the front of each, on the track ahead. */
		floor(s, here) {
			const { part, now } = here, c = round(part), by = other(s, part), way = wayOf(s), stops = stopsAt(part);
			const beam = (at: (off: number, side: number) => { x: number; y: number }) => { for (let off = 0; off < 26; off++) { g.globalAlpha = 0.5 * (1 - off / 26); const half = 2 + off * 0.16; for (let side = -half; side <= half; side++) { const { x, y } = at(off, side); block(g, palette.w!, x, y, 1, 1); } } g.globalAlpha = 1; };
			if (now.speed > 0) beam((off, side) => beside(c, now.at! + (stops * (part.long + part.gap) + part.long / 2 + off) * way, side));
			if (by) beam((off, side) => ({ x: by.x + by.way * off, y: part.other! + side / TILT }));
		},
		lights(s, here) { return carsOf(s, here).map((on): [number, number, number] => [on.x, on.y - 8, 26]); }
	};
};
