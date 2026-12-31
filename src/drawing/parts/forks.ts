import { along, closes, type Doing, type Forks, full, inWater, long, on, ready } from '../../rules/parts/forks.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// A brook with two beds: the mud in both, the water in one and the front of it on its way down, which way it'd go next, and the board that turns it.

type At = { x: number; y: number };
/** How far back into the wall it's drawn from, and how far on past the end of a bed. */
const PAST = { from: 12, to: 24 };
/** The water goes by in this many pictures, each this many pixels further on, so many a second. */
const FLOW = { many: 8, each: 5, fps: 13 };
/** How far apart the marks are that say which way it'd go, how far each reaches and how fast they go down it. */
const MARKS = { apart: 40, half: 6, fast: 34 };
/** The board: how far down the bed it shuts off it stands, how far to each side of the middle it reaches, how tall it is when the water's behind it and before, and how much of its face shows at the least. */
const BOARD = { off: 15, half: 21, tall: 16, low: 10, face: 15 };
/** How high the water comes on her, on growth and on a nest, and how far it's pushed aside behind them. */
const UP = { her: 4, growth: 5, nest: 11 };

/** The same numbers for the same spot, from 0 to 1. */
const speck = (x: number, y: number): number => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm, once }) => {
	/** The way it runs in one bed, from inside the wall to past where she can see. How far that is before it gets to the board. */
	const ways = new Map<string, { path: At[]; before: number }>();
	const way = (part: Forks, bed: number) => {
		const key = `${bed}`, had = ways.get(key);
		if (had) return had;
		const { from, board, beds } = part, is = beds[bed]!, a = is.at(-2)!, b = is.at(-1)!, d = long([a, b]) || 1, d0 = long([from, board]) || 1;
		const path = [{ x: from.x + (from.x - board.x) / d0 * PAST.from, y: from.y - PAST.from }, from, ...is, { x: b.x + (b.x - a.x) / d * PAST.to, y: b.y + (b.y - a.y) / d * PAST.to }], made = { path, before: long(path.slice(0, 3)) };
		ways.set(key, made);
		return made;
	};
	/** One bed painted a pixel at a time, by how far along it each is, and how far off the middle, less than nothing on its upper side. */
	const bed = (part: Forks, which: number, what: string, paint: (far: number, off: number, x: number, y: number, bank: number) => string | null) => {
		const { path } = way(part, which), half = part.wide / 2 + 5, xs = path.map((p) => p.x), ys = path.map((p) => p.y), left = Math.floor(Math.min(...xs) - half), top = Math.floor(Math.min(...ys) - half);
		return { left, top, image: once(part, `${what}-${which}`, () => {
			const [image, g] = blank(Math.ceil(Math.max(...xs) + half) - left, Math.ceil(Math.max(...ys) + half) - top);
			for (let j = 0; j < image.height; j++) for (let i = 0; i < image.width; i++) {
				const x = i + left, y = j + top, { far, off } = on(path, { x, y });
				if (off > half) continue;
				const at = along(path, far), upper = at.y > y || (at.y === y && at.x < x), bank = part.wide / 2 + Math.sin(far / 11) * 1.1 + Math.sin(far / 4.3 + (upper ? 2 : 0)) * 0.9, letter = paint(far, upper ? -off : off, x, y, bank);
				if (letter) block(g, palette[letter]!, i, j, 1, 1);
			}
			return image;
		}) };
	};
	/** Mud, sunk between the stones, with ripples left in it and pebbles washed down it. */
	const mud = (part: Forks, which: number) => bed(part, which, 'mud', (far, off, x, y, bank) => {
		const deep = bank - Math.abs(off);
		if (deep < -1.5) return null;
		if (deep < 0) return off < 0 ? 'k' : 's';
		if (deep < 3 && off < 0) return deep < 1 ? 'k' : 'b';
		if (deep < 1) return 'k';
		const stone = speck(Math.floor(x / 5), Math.floor(y / 4)), i = ((x % 5) + 5) % 5, j = ((y % 4) + 4) % 4;
		if (stone > 0.93 && i > 0 && i < 4 && j < 3) return j === 0 ? 's' : j === 2 ? 'k' : 'S';
		const ripple = Math.sin(far / 5 + Math.sin(off / 4) * 1.6 + Math.sin(far / 23) * 3);
		return ripple > 0.86 ? 'B' : speck(x, y) > 0.985 ? 'C' : 'b';
	});
	/** Water, going by. It's lit where it runs fast and dark under the upper bank. */
	const water = (part: Forks, which: number, frame: number) => bed(part, which, `water${frame}`, (far, off, x, y, bank) => {
		const deep = bank - Math.abs(off), P = FLOW.many * FLOW.each;
		if (deep < 0) return deep > -1.5 && off > 0 ? 's' : null;
		if (deep < 1) return 'D';
		if (deep < 2.2) return speck(Math.floor((far - frame * FLOW.each) / 4 + 400), off < 0 ? 1 : 2) > 0.45 ? 'w' : 'T';
		if (deep < 5 && off < 0) return 'D';
		const lane = Math.round(off), start = speck(lane, 3) * P, at = (((far - frame * FLOW.each + start) % P) + P) % P, reach = 5 + speck(lane, 7) * 13, kind = speck(lane, 11);
		if (at < reach && lane % 2 === 0) return kind > 0.8 ? (at < reach * 0.6 ? 'w' : 'T') : kind > 0.3 ? 'T' : 'D';
		return (x + y) % 2 && deep > part.wide / 2 - 5 ? 'D' : 't';
	});
	/** The edge of it in yellow, for the bed it'd go down. */
	const edges = (part: Forks, which: number) => bed(part, which, 'edges', (far, off, _x, _y, bank) => { const deep = bank - Math.abs(off); return far > way(part, which).before + 10 && deep > -2 && deep < 0.6 ? 'y' : null; });
	/** Only some of the way along a bed. */
	const between = (part: Forks, which: number, from: number, to: number, paint: () => void) => {
		const { path } = way(part, which), half = part.wide / 2 + 6;
		if (to <= from) return;
		g.save();
		g.beginPath();
		for (let i = 1, been = 0; i < path.length; i++) {
			const a = path[i - 1]!, b = path[i]!, d = long([a, b]) || 1, s = Math.max(0, from - been), e = Math.min(d, to - been), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
			if (e > s) {
				const [x0, y0, x1, y1] = [a.x + ux * s, a.y + uy * s, a.x + ux * e, a.y + uy * e];
				g.moveTo(x0 - uy * half, y0 + ux * half); g.lineTo(x1 - uy * half, y1 + ux * half); g.lineTo(x1 + uy * half, y1 - ux * half); g.lineTo(x0 + uy * half, y0 - ux * half); g.closePath();
				// Round the outside of a bend.
				if (e === d && i < path.length - 1) { g.moveTo(b.x + half, b.y); g.arc(b.x, b.y, half, 0, Math.PI * 2, true); }
			}
			been += d;
		}
		g.clip();
		paint();
		g.restore();
	};
	const put = ({ image, left, top }: { image: HTMLCanvasElement; left: number; top: number }) => g.drawImage(image, left, top);
	/** The front of it coming down, white and tumbling, or the last of it going. */
	const front = (part: Forks, which: number, far: number, time: number) => {
		const { path } = way(part, which), a = along(path, far), b = along(path, far + 2), d = long([a, b]) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, half = part.wide / 2 - 1, t = Math.floor(time * 20);
		for (let o = -half; o <= half; o++) for (let k = 0; k < 14; k++) {
			const n = speck(o + t * 3, k + t), out = Math.sqrt(Math.max(0, 1 - (o / half) ** 2)) * 9 - k + 3;
			if (n > 0.25 + k * 0.045) block(g, palette[k < 2 ? 'w' : n > 0.72 ? 'w' : n > 0.45 ? 'T' : 't']!, a.x + ux * out - uy * o, a.y + uy * out + ux * o, 1, 1);
		}
		// Thrown up ahead of it.
		for (let i = 0; i < 9; i++) { const n = speck(i, t), o = (speck(i, t + 5) * 2 - 1) * half, out = 10 + n * 9; block(g, palette[i % 3 ? 'w' : 'T']!, a.x + ux * out - uy * o, a.y + uy * out + ux * o - 2 - n * 6, 1, 1); }
	};
	/** The board across the bed that's shut off. It stands low and dull until the water's backed up behind it, a stripe at a time. */
	const board = ({ part, now }: Doing, time: number, over: boolean) => {
		const which = 1 - now.bed, is = part.beds[which]!, at = along(is, BOARD.off), next = along(is, BOARD.off + 2), d = long([at, next]) || 1, ux = (next.x - at.x) / d, uy = (next.y - at.y) / d, done = over || !ready({ part, now } as Doing) ? 0 : 1, share = over ? 0 : done ? 1 : 1 - now.fills / part.fills;
		// Across the bed, and swung round enough that its face shows.
		const wide = BOARD.half, lean = Math.max(Math.abs(uy) * wide, BOARD.face) * (ux * uy > 0 || ux > 0 ? -1 : 1), a = { x: at.x + lean, y: at.y + ux * wide }, b = { x: at.x - lean, y: at.y - ux * wide }, [l, r] = a.x < b.x ? [a, b] : [b, a], tall = Math.round(BOARD.low + (BOARD.tall - BOARD.low) * share), shakes = done && !calm ? Math.floor(time * 18) % 2 : 0;
		// One spot for each column of it, from left to right.
		const face = Array.from({ length: Math.round(r.x - l.x) + 1 }, (_, i) => ({ x: Math.round(l.x) + i, y: Math.round(l.y + (r.y - l.y) * i / (r.x - l.x)) })), n = face.length;
		const column = (i: number) => { const post = i < 4 || i > n - 5; return { post, high: tall + (post ? 4 : 0), strap: !post && (Math.abs(i - n * 0.3) < 1.5 || Math.abs(i - n * 0.7) < 1.5) }; };
		for (const [i, { x, y }] of face.entries()) { const { high } = column(i); block(g, palette.k!, x - 1, y - high - shakes - 1, 3, high + 3); }
		for (const [i, { x, y }] of face.entries()) {
			const { post, high, strap } = column(i), top = y - high - shakes;
			block(g, palette[post ? 'S' : strap ? 'G' : 'C']!, x, top, 1, high + 1);
			if (post) { block(g, palette[done ? 'w' : 's']!, x, top, 1, 1); if (i === 0 || i === n - 4) block(g, palette.s!, x, top, 1, high); continue; }
			if (!strap) { block(g, palette.c!, x, top + 6, 1, 1); block(g, palette.b!, x, top + 6 + Math.floor((high - 6) / 2), 1, 1); if (speck(i, 4) > 0.75) block(g, palette.B!, x, top + 8, 1, 2); }
			block(g, palette.B!, x, y, 1, 1);
			// Painted along the top, so it can be seen from the other end of the room.
			block(g, palette[Math.floor(i / 5) % 2 ? 'k' : i / n < share ? (done ? 'y' : 'Y') : 'B']!, x, top, 1, 5);
		}
		// It comes over the top once it's as full as it gets.
		if (done) for (const [i, { x, y }] of face.entries()) if (i > 3 && i < n - 4) { const k = calm ? 0 : Math.floor(time * 14), s = speck(Math.floor(i / 2), k % 7); if (s > 0.35) block(g, palette[s > 0.75 ? 'w' : 'T']!, x, y - tall - 1 - shakes - (s > 0.8 ? 1 : 0), 1, 2); }
	};
	return {
		laid({ fight }, here) {
			const { part, now } = here, { time, top, bottom } = fight, dry = 1 - now.bed, wet = way(part, now.bed), other = way(part, dry), frame = calm ? 0 : Math.floor(time * FLOW.fps) % FLOW.many, can = ready(here) && !rests(fight) && !fight.over;
			g.save();
			g.beginPath();
			g.rect(0, top - 4, fight.width, bottom - top + 60);
			g.clip();
			put(mud(part, dry));
			put(mud(part, now.bed));
			if (now.tail < long(part.beds[dry]!)) between(part, dry, other.before + now.tail, 1e4, () => put(water(part, dry, frame)));
			if (can) {
				put(edges(part, dry));
				for (let far = other.before + 34 + (calm ? 0 : (time * MARKS.fast) % MARKS.apart); far < other.before + long(part.beds[dry]!); far += MARKS.apart) {
					const a = along(other.path, far), b = along(other.path, far + 3), d = long([a, b]) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
					for (let o = -MARKS.half; o <= MARKS.half; o++) for (const k of [0, 1, 2]) block(g, palette.y!, a.x - ux * (Math.abs(o) + k) - uy * o, a.y - uy * (Math.abs(o) + k) + ux * o, 1, 1);
				}
			}
			between(part, now.bed, 0, wet.before + now.head, () => put(water(part, now.bed, frame)));
			if (now.head < long(part.beds[now.bed]!)) front(part, now.bed, wet.before + now.head, calm ? 0 : time);
			// It parts round whoever's in it, and closes again further down.
			for (const who of [fight.player, ...fight.growth.filter((e) => e.health > 0)]) {
				const at = inWater(here, who);
				if (!at) continue;
				const nest = 'nest' in who && who.nest, half = nest ? 16 : 7, { x: ux, y: uy } = at.way, reach = nest ? 18 : 12;
				for (let k = 0; k < reach; k++) for (const side of [-1, 1]) if (calm || speck(k + side, Math.floor(time * 10)) > 0.25) { const o = side * (half + 1 - k * half / reach * 0.7); block(g, palette[k < 4 ? 'w' : 'T']!, who.x + ux * k - uy * o, who.y + uy * k * 0.8 + ux * o * 0.5, 1, 1); }
			}
			g.restore();
		},
		wades: (_, here, who) => (inWater(here, who) ? { up: 'nest' in who ? (who.nest ? UP.nest : UP.growth) : UP.her, letters: ['t', 'T', 'D'] } : null),
		shut: (_, here, e) => closes(here, e),
		shakes({ fight }, here, e) { const has = full(here, e); return calm || has <= 0.25 || rests(fight) ? 0 : (Math.floor(fight.time * (12 + has * 14)) % 2 ? 1 : -1) * (has > 0.7 ? 1.5 : 1); },
		stands({ fight }, here) {
			const t = calm ? 0 : fight.time, swelling = fight.growth.flatMap((e): [number, () => void][] => {
				const has = e.nest && e.health > 0 ? full(here, e) : 0, under = closes(here, e);
				if (has <= 0) return [];
				return [[e.y + 0.4, () => {
					// Its door's giving: there's more and more showing round the edge of it.
					const out = Math.round(has * 3), shake = Math.floor(t * 20) % 2;
					for (let i = 0; i < 18; i++) { const s = speck(i, Math.floor(t * 5) % 3); if (s < has) { block(g, palette[s > has * 0.6 ? 'P' : 'p']!, e.x - 12 + (i % 2 ? 23 : 0) + (i % 2 ? out : -out) * (s > 0.3 ? 1 : 0), e.y - 25 + i, 1 + Math.round(has), 1); block(g, palette[s > has * 0.5 ? 'P' : 'p']!, e.x - 10 + i * 1.2, e.y - 27 - (s > 0.4 ? shake : 0), 1, 1 + Math.round(has)); } }
					if (!under) return;
					// And it boils round its foot, more the fuller it is.
					for (let i = 0; i < 4 + has * 20; i++) { const s = speck(i, 21), up = (t * (0.9 + s) + s * 5) % 1, x = e.x + (speck(i, 5) * 2 - 1) * 17; block(g, palette[i % 3 ? 'w' : has > 0.6 ? 'h' : 'T']!, x, e.y - 8 - up * (5 + has * 16), up > 0.6 ? 2 : 1, up > 0.6 ? 2 : 1); }
				}]];
			});
			return [...swelling, [along(here.part.beds[1 - here.now.bed]!, BOARD.off).y + 6, () => board(here, t, rests(fight) || !!fight.over)]];
		},
		lights({ fight }, here) {
			const { part, now } = here, bed = part.beds[now.bed]!, dry = part.beds[1 - now.bed]!, can = ready(here) && !rests(fight) && !fight.over, all: [number, number, number][] = [[part.board.x, part.board.y - 6, can ? 74 : 34], [part.from.x, part.from.y + 4, 30]];
			for (let d = 20; d < now.head; d += 40) { const at = along(bed, d); all.push([at.x, at.y, 34]); }
			if (can) for (let d = 30; d < long(dry); d += 44) { const at = along(dry, d); all.push([at.x, at.y, 32]); }
			return all;
		}
	};
};
