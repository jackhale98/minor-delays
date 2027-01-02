import type { Box } from '../../rules/content.ts';
import { type Doing, MOUTH, screens } from '../../rules/parts/sprays.ts';
import type { Growth } from '../../rules/state.ts';
import { block, dice } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A nest that's sitting over a pipe, and the water that's behind it. First it shakes, and what gets round it runs out over the floor, so she can
// see what's going to get wet and what isn't. Then its doors are forced wide and it all comes out past her, and she's hanging on.

/** How many streams there are in it, how many run over the floor first, and how fast each goes. */
const STREAMS = 54, TRICKLES = 22, FAST = 3.4, SLOW = 0.5;
/** The share of the warning it takes for the floor to get wet all the way. */
const SPREADS = 0.55;
/** How long a hit that counts for more shows, and how far its rays go. */
const SHOWS = 0.16, RAY = 13;
/** How far up the wall the joint is that leaks. */
const JOINT = 44;
type Span = [number, number];

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	let struck = -9, at = { x: 0, y: 0 }, last = 0, who = -1;
	const its = (all: Growth[], { now }: Doing) => all.find((e) => e.id === now!.id);
	/** What's in the way on this row of the floor, as far as the water's concerned. */
	const dry = (all: Box[], o: { x: number; y: number }, y: number): Span[] => all.flatMap(([l, t, r, b]): Span[] => {
		if (y <= t || b <= o.y) return [];
		const near = Math.max(1, t - o.y), far = Math.max(1, Math.min(b, y) - o.y), down = y - o.y, xs = [l, r].flatMap((x) => [near, far].map((d) => o.x + (x - o.x) * down / d));
		return [[Math.min(...xs), Math.max(...xs)]];
	});
	/** The fan on one row, in as many pieces as it's in. */
	const rows = (e: Growth, { part: { reach, wide } }: Doing, y: number, all: Box[], far = reach): { spans: Span[]; gaps: Span[]; full: number; half: number } => {
		const o = { x: e.x, y: e.y - 2 }, down = y - o.y, full = MOUTH + down * wide, half = Math.min(full, Math.sqrt(Math.max(0, far * far - down * down)));
		if (half <= 0) return { spans: [], gaps: [], full, half: 0 };
		let spans: Span[] = [[o.x - half, o.x + half]];
		const gaps: Span[] = [];
		for (const [l, r] of dry(all, o, y)) { if (r > o.x - half && l < o.x + half) gaps.push([Math.max(l, o.x - half), Math.min(r, o.x + half)]); spans = spans.flatMap(([a, b]): Span[] => [[a, Math.min(b, l)], [Math.max(a, r), b]].filter(([p, q]) => q! > p!) as Span[]); }
		return { spans, gaps, full, half };
	};
	return {
		happen(h) { if (h.type === 'hit' && h.weak && h.id === who) { struck = last; at = { x: h.x, y: h.y }; } },
		shakes: ({ fight }, here, e) => (e.id === here.now!.id && here.left > 0 && !calm ? Math.round(Math.sin(fight.time * (34 + 26 * (1 - here.left / here.part.warns)))) : 0),
		keeps: (_, here, e) => e.id === here.now!.id && here.left <= 0,
		looks: ({ fight }, here, e) => (e.id === here.now!.id && here.left <= 0 && e.health > 0 ? { look: 'plain', as: `${e.health < e.full / 2 ? 'worn-' : ''}burst${calm || Math.floor(fight.time * 9) % 2 ? 1 : 2}` } : null),
		wall({ fight }, here) {
			const e = its(fight.growth, here);
			if (!e) return;
			// The joint in the pipe over it goes first.
			const on = here.left > 0 ? 1 - here.left / here.part.warns : 1, y = fight.top - JOINT, roll = dice('leak');
			for (let i = 0; i < 6 + on * 12; i++) { const way = i % 2 ? 1 : -1, t = ((calm ? 0 : fight.time) * 1.9 + roll()) % 1, out = (4 + roll() * 11) * (0.5 + on * 0.7); g.globalAlpha = 0.9 * (1 - t * 0.6); block(g, palette[i % 3 ? 'T' : 'l']!, e.x + way * (8 + out * t), y - 5 * on * Math.sin(t * Math.PI) + t * t * 30, 1, 2); }
			g.globalAlpha = 1;
		},
		floor(s, here) {
			const { fight } = s, { part, now, left } = here, e = its(fight.growth, here);
			last = fight.time;
			who = now!.id;
			if (!e) return;
			const all = screens(s), on = left <= 0, time = calm ? 0 : fight.time, o = { x: e.x, y: e.y - 2 }, far = on ? part.reach : part.reach * Math.min(1, (1 - left / part.warns) / SPREADS), end = Math.min(fight.bottom + 46, Math.ceil(o.y + far));
			const marked: [number, Span[]][] = [], wet: [number, Span[], number, number][] = [];
			for (let y = e.y + 2; y < end; y++) { const { spans, gaps, full, half } = rows(e, here, y, all, far); wet.push([y, spans, half, full]); marked.push([y, gaps]); }
			// The floor's dark where it's wet, and it shows through all of it.
			for (const [y, spans] of wet) for (const [a, b] of spans) {
				g.globalAlpha = on ? 0.34 : 0.42;
				block(g, palette[on ? 't' : 'K']!, Math.round(a), y, Math.round(b) - Math.round(a), 1);
			}
			const roll = dice('streams'), many = on ? STREAMS : TRICKLES;
			for (let i = 0; i < many; i++) {
				const side = ((i + roll()) / many) * 2 - 1, fast = (on ? FAST : SLOW) * (0.8 + roll() * 0.4), off = roll(), gap = on ? 0.42 : 0.62, each = on ? 34 : 26, thick = roll();
				for (const [y, spans, , full] of wet) {
					const down = y - o.y, x = o.x + side * (on ? full : full * (0.96 + 0.04 * Math.sin(down / 6 + i)));
					if ((((down / each - time * fast + off) % 1) + 1) % 1 > gap || !spans.some(([a, b]) => x > a && x < b)) continue;
					g.globalAlpha = on ? 0.72 : 0.6;
					block(g, palette[on ? (i % 4 === 0 ? 'l' : i % 3 ? 'g' : 'T') : 'T']!, x, y, on && thick > 0.6 && down > 40 ? 2 : 1, 1);
				}
			}
			// Where it stops, and where it's dry behind whatever's in the way.
			for (const [y, spans, half] of wet) {
				if (on) { g.globalAlpha = 0.85; for (const side of [-1, 1]) { const x = o.x + side * half - (side > 0 ? 1 : 0); if ((y + Math.floor(time * 24)) % 5 < 3 && spans.some(([a, b]) => x >= a - 1 && x <= b + 1)) block(g, palette.l!, x + ((y * 7) % 3) - 1, y, 1, 1); } }
			}
			g.globalAlpha = 0.95;
			for (const [y, gaps] of marked) if (y % 4 < 2) for (const [a, b] of gaps) for (const x of [a, b - 1]) if (Math.abs(x - o.x) < MOUTH + (y - o.y) * part.wide - 1) block(g, palette.w!, Math.round(x), y, 1, 1);
			g.globalAlpha = 1;
		},
		stands(s, here) {
			const e = its(s.fight.growth, here), { part, left } = here;
			if (!e || left > 0) return [];
			// It breaks over the back of whatever's in the way.
			return screens(s).flatMap(([l, t, r, b]): [number, () => void][] => {
				const down = t - e.y + 2, half = Math.min(MOUTH + down * part.wide, part.reach), a = Math.max(l, e.x - half), to = Math.min(r, e.x + half);
				if (down <= 0 || to <= a) return [];
				return [[b + 0.1, () => { const roll = dice('breaks'), time = calm ? 0 : s.fight.time, high = b - t + 8; for (let i = 0; i < (to - a) * 0.8; i++) { const on = (time * 3 + roll()) % 1, x = a + roll() * (to - a); g.globalAlpha = 0.9 * (1 - on); block(g, palette[i % 3 ? 'l' : 'T']!, x + (x - e.x) * 0.12 * on, b - high - Math.sin(on * Math.PI) * (3 + roll() * 6), 1, 1 + (i % 2)); } g.globalAlpha = 1; }]];
			});
		},
		lights({ fight }, here) {
			const e = its(fight.growth, here), all: [number, number, number][] = [];
			if (!e) return all;
			all.push([e.x, e.y - 8, 58]);
			for (const y of [40, 80, 115]) for (const x of [-0.6, 0, 0.6]) all.push([e.x + x * y, e.y + y, 34]);
			return all;
		},
		glow({ fight }, here) {
			// What she gets into it while it's like that goes in a lot further.
			const since = fight.time - struck, e = its(fight.growth, here);
			if (!e || here.left > 0 || since > SHOWS || since < 0) return;
			const on = since / SHOWS, x = Math.round(at.x), y = Math.round(at.y - 15);
			g.globalAlpha = 1 - on * 0.5;
			for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, far = RAY * (i % 2 ? 0.65 : 1); for (let d = 5 + on * 6; d < 5 + far * (0.5 + on); d++) block(g, palette[i % 2 ? 'h' : 'l']!, x + Math.cos(a) * d, y + Math.sin(a) * d, i % 2 ? 1 : 2, i % 2 ? 1 : 2); }
			g.globalAlpha = 1;
		}
	};
};
