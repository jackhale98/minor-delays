import { note } from '../../art/grids.ts';
import { ahead, BODY, type Doing, FRONT, middle, set } from '../../rules/parts/charges.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth, Sim } from '../../rules/state.ts';
import { block, line, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { glow } from '../sprites.ts';

// Something big with an engine, and whoever's at the wheel of it. The strip it's going to go along is lit by its lamps, and that's exactly where it hurts.

/** How many ways it's drawn from facing down the room to facing up it, how many turns of its drum there are, and how far it goes for the next. */
const WAYS = 9, TURNS = 3, ROLLS = 4;
/** The strip's edges are dashes this long, with this much between them, until it's made up its mind. */
const DASH = { long: 5, gap: 5 };
/** How long the marks it leaves on the ground last, and how far apart its drum prints them. */
const MARKS = { lasts: 7, apart: 5 };
/** How long a nest takes to pop back up, how little of it's left while it's flat, and how far past its own height it goes first. */
const POPS = { lasts: 0.35, flat: 0.34, over: 0.16 };
/** How far back from it and how far to either side she's behind it, and how much of it's left then. */
const HIDES = { high: 46, wide: 27, thin: 0.55 };
/** How long whoever's driving takes to see it's over, to get down, and to be gone, how high they hop, and which growth's drawing they are. */
const QUITS = { sees: 0.5, hops: 0.45, runs: 2.4, high: 12, fast: 95, who: 'small-fry' };

/** Whether there's anywhere it's going to go yet. It isn't going to hurt anybody backing off. */
const lines = ({ is }: Doing['now']): boolean => is === 'warns' || is === 'goes';

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind }) => {
	const { palette } = art, marks: { x: number; y: number; way: { x: number; y: number }; at: number }[] = [], downs = new Map<number, number>();
	/** How far along its way it last left a mark, and the way it's facing. */
	let marked = 0, faces: { x: number; y: number } | null = null;
	const beat = (time: number, often: number) => Math.floor(time * often) % 2 === 0;
	/** Which drawing it is, and whether that's turned round. Its drum turns with where it's got to. */
	const drawn = ({ part, now: o }: Doing, empty = false) => {
		const way = faces ?? o.way, up = Math.atan2(way.y, Math.abs(way.x)) / Math.PI * 180, n = Math.max(0, Math.min(WAYS - 1, Math.round((90 - up) / (180 / (WAYS - 1))))), turn = ((Math.floor(o.been / ROLLS) % TURNS) + TURNS) % TURNS;
		const name = `${n}-${empty ? 'empty' : turn + 1}`, left = way.x < -0.01;
		return { sprite: sprites.still('things', part.thing, name, left), frame: art.things[part.thing]!.frames[name]!, foot: note(art.things[part.thing]!.notes, 'foot', 0), left };
	};
	/** Where one of its notes is in the room. */
	const spots = (here: Doing, name: string): [number, number][] => {
		const { now: o } = here, { frame: { rows, notes }, foot, left } = drawn(here), all = (notes[name] ?? []).map(Number), half = Math.floor(rows[0]!.length / 2);
		return Array.from({ length: all.length >> 1 }, (_, i) => [Math.round(o.x) + (left ? half - 1 - all[i * 2]! : all[i * 2]! - half), Math.round(o.y) + foot - rows.length + all[i * 2 + 1]!] as [number, number]).sort(([a], [b]) => a - b);
	};
	/** Everywhere in the strip, a row at a time across it: how far along, and the two ends of that. */
	const strip = (s: Sim, here: Doing): { from: number; to: number; at: (on: number, off: number) => [number, number] } => {
		const { part, now: o } = here, { far } = ahead(s, part, o);
		return { from: -BODY.long, to: far + FRONT, at: (on, off) => [o.x + o.way.x * on - o.way.y * off, o.y + o.way.y * on + o.way.x * off] };
	};
	const fill = (color: string, corners: [number, number][]) => {
		// Row by row, so it's in whole pixels like everything else.
		const ys = corners.map(([, y]) => y), low = Math.ceil(Math.min(...ys)), high = Math.floor(Math.max(...ys));
		for (let y = low; y <= high; y++) {
			const xs = corners.flatMap(([x0, y0], i) => { const [x1, y1] = corners[(i + 1) % corners.length]!; return (y0 <= y) !== (y1 <= y) ? [x0 + (y - y0) / (y1 - y0) * (x1 - x0)] : []; });
			if (xs.length > 1) { const a = Math.round(Math.min(...xs)); block(g, color, a, y, Math.round(Math.max(...xs)) - a, 1); }
		}
	};
	const track = (s: Sim, { now: o }: Doing) => {
		const { time } = s.fight;
		// It's turned round to face her by the time it's shaking, and it stays the way it stopped.
		faces = o.way.x || o.way.y ? o.way : { x: -1, y: 0 };
		if (o.is === 'goes') {
			if (o.been < marked) marked = 0;
			if (o.been - marked >= MARKS.apart) { marks.push({ x: o.x, y: o.y, way: { ...o.way }, at: time }); marked = o.been; }
		}
		while (marks.length && time - marks[0]!.at > MARKS.lasts) marks.shift();
	};
	return {
		// The ground it's been over is pressed flat, until the grass gets up again.
		laid(s, here) {
			track(s, here);
			const half = here.part.wide / 2 - 5;
			for (const m of marks) {
				g.globalAlpha = 0.34 * (1 - (s.fight.time - m.at) / MARKS.lasts);
				line(m.x - m.way.y * half, m.y + m.way.x * half, m.x + m.way.y * half, m.y - m.way.x * half, (x, y) => block(g, palette.k!, x, y, 2, 1));
			}
			g.globalAlpha = 1;
		},
		floor(s, here) {
			const { part, now: o } = here, { time, growth } = s.fight;
			if (rests(s.fight) || !lines(o)) return;
			const sure = set(part, o), { from, to, at } = strip(s, here), half = part.wide / 2, corners = [at(from, -half), at(to, -half), at(to, half), at(from, half)];
			// Its lamps come up as it turns to face her, and then they're full on.
			g.globalAlpha = sure ? 0.3 : 0.1 + 0.06 * (1 - o.left / part.warns);
			fill(sure ? palette.w! : palette.a!, corners);
			g.globalAlpha = 1;
			const color = sure ? '#ffffff' : palette.P!, edge = (a: [number, number], b: [number, number]) => { let n = 0; line(...a, ...b, (x, y) => { if (sure || n++ % (DASH.long + DASH.gap) < DASH.long) block(g, color, x, y, 2, 2); }); };
			edge(corners[0]!, corners[1]!);
			edge(corners[3]!, corners[2]!);
			edge(corners[1]!, corners[2]!);
			// Corners round any nest it'd go square over.
			const over = ahead(s, part, o).over;
			for (const e of growth) if (over.includes(e)) {
				const { y } = middle(e), { size } = s.content.enemies[e.kind]!, w = size + 9 + (calm || !beat(time, 5) ? 0 : 1), h = size - 2;
				for (const i of [-1, 1]) for (const j of [-1, 1]) { const cx = Math.round(e.x + i * w), cy = Math.round(y + 2 + j * h); block(g, '#ffffff', i > 0 ? cx - 6 : cx, cy, 7, 2); block(g, '#ffffff', i > 0 ? cx - 1 : cx, j > 0 ? cy - 4 : cy, 2, 6); }
			}
		},
		stands(s, here) {
			const { part, now: o } = here, { time, player: p } = s.fight, off = rests(s.fight), out = off ? o.quit ?? 0 : null, all: [number, () => void][] = [];
			all.push([o.y + 4, () => {
				const { sprite: { image, x, y } } = drawn(here, (out ?? 0) >= QUITS.sees), sure = !off && set(part, o), warns = !off && o.is === 'warns' && !sure;
				const shakes = calm ? 0 : warns ? (beat(time, 18) ? 1 : 0) : o.is === 'goes' && !off && beat(time, 24) ? 1 : 0, dx = warns && !calm && beat(time, 13) ? 1 : 0;
				g.globalAlpha = 0.45;
				oval(g, palette.k!, o.x, o.y + 3, 30, 15);
				// With her behind it, it's thin enough to see her through.
				g.globalAlpha = p.y < o.y + 4 && p.y > o.y - HIDES.high && Math.abs(p.x - o.x) < HIDES.wide ? HIDES.thin : 1;
				g.drawImage(image, Math.round(o.x) + x + dx, Math.round(o.y) + y - shakes);
				g.globalAlpha = 1;
				behind(s, { x: o.x, y: o.y + 4 }, image);
				const eyes = spots(here, 'eyes'), lamps = spots(here, 'lamps'), [beacon] = spots(here, 'beacon');
				// Somebody's in there: asleep until it starts up, then wide awake and looking for her, and then they've made up their mind.
				if (eyes.length && (out ?? 0) < QUITS.sees) {
					const [[ax, ay], [bx, by]] = eyes as [[number, number], [number, number]], mid = Math.round((ax + bx) / 2), look = Math.sign(Math.round((p.x - o.x) / 30)), low = Math.max(ay, by);
					g.globalAlpha = 0.9;
					block(g, palette.d!, mid - 4 + dx, low - shakes, 9, 4);
					block(g, palette.d!, mid - 3 + dx, low - 2 - shakes, 7, 2);
					g.globalAlpha = 1;
					const blinks = (time * 0.4) % 1 < 0.05;
					for (const [i, [ex, ey]] of eyes.entries()) {
						const left = ex + dx, top = ey - shakes, inner = i === 0 ? 1 : 0;
						if (out !== null) block(g, palette.w!, left - 1, top - 2, 3, 4);
						else if (o.is === 'rests' && !blinks) { block(g, palette.w!, left - 1, top, 2, 1); }
						else if (sure || o.is === 'goes') { block(g, '#ffffff', left - 1, top - 1, 3, 3); block(g, palette.k!, left - 1 + (inner ? 2 : 0), top - 1, 1, 1); block(g, palette.k!, left, top - 2, 1, 1); }
						else { block(g, palette.w!, left - 1, top - 2, 3, 4); block(g, palette.k!, left + look, top, 1, 2); }
					}
				}
				for (const [lx, ly] of lamps) { const lit = !off && (sure || o.is === 'goes' || (warns && (calm || beat(time, 9)))); if (lit) { block(g, palette.a!, lx - 2 + dx, ly - 2 - shakes, 5, 5); block(g, '#ffffff', lx - 1 + dx, ly - 1 - shakes, 3, 3); } }
				if (beacon && !off && o.is !== 'rests' && (calm || beat(time, sure ? 10 : 5))) block(g, palette.w!, beacon[0] - 1 + dx, beacon[1] - shakes, 3, 2);
				if (!off && o.is !== 'rests' && !calm) for (let k = 0; k < 4; k++) { const t = (time * 1.6 + k / 4) % 1, back = faces ?? o.way; g.globalAlpha = 0.5 * (1 - t); oval(g, palette.S!, o.x - back.x * (18 + t * 6), o.y - back.y * 12 - 38 - t * 18, 2 + t * 4, 2 + t * 3); g.globalAlpha = 1; }
				// What its drum throws up at the front.
				if (!off && o.is === 'goes' && !calm) for (let k = 0; k < 7; k++) { const t = (time * 5 + k * 0.37) % 1, side = ((k * 0.618) % 1 - 0.5) * (part.wide - 8), far = 23 + t * 7; block(g, palette[k % 2 ? 'S' : 'B']!, o.x + o.way.x * far - o.way.y * side, o.y + o.way.y * far * 0.7 + o.way.x * side - Math.sin(t * Math.PI) * 9, 2, 2); }
			}]);
			// Whoever was driving gives up, gets down and runs for it.
			if (out !== null && out >= QUITS.sees && out < QUITS.sees + QUITS.hops + QUITS.runs) {
				const [door = [o.x, o.y - 18]] = spots(here, 'door'), t = out - QUITS.sees, hop = Math.min(1, t / QUITS.hops), ran = Math.max(0, t - QUITS.hops) * QUITS.fast, flees = Math.sign(o.x - p.x) || 1, y = o.y + 12, sheet = art.enemies[QUITS.who]!;
				const x = door[0]! + flees * (hop * 6 + ran), foot = hop < 1 ? door[1]! + (y - door[1]!) * hop - Math.sin(hop * Math.PI) * QUITS.high : y - (calm ? 0 : Math.abs(Math.sin(t * 18)) * 3);
				all.push([y + 1, () => {
					const { image } = sprites.growth({ id: QUITS.who, sheet }, 'move1', flees < 0);
					g.globalAlpha = Math.min(1, (QUITS.sees + QUITS.hops + QUITS.runs - out) * 2) * 0.35;
					oval(g, palette.k!, x, y, 6, 2);
					g.globalAlpha = Math.min(1, (QUITS.sees + QUITS.hops + QUITS.runs - out) * 2);
					g.drawImage(image, Math.round(x - image.width / 2), Math.round(foot) - image.height);
					g.globalAlpha = 1;
				}]);
			}
			return all;
		},
		flat({ fight }, { part, now: o }, e: Growth) {
			if (!e.nest) return 1;
			const was = downs.get(e.id);
			if (o.hit.includes(e.id) && o.is === 'goes' && e.stun > part.shuts + 0.1 && was === undefined) downs.set(e.id, fight.time);
			if (!downs.has(e.id)) return 1;
			if (e.stun <= 0) { downs.delete(e.id); return 1; }
			if (e.stun < POPS.lasts) { const t = 1 - e.stun / POPS.lasts; return calm ? POPS.flat + (1 - POPS.flat) * t : Math.min(1, POPS.flat + (1 - POPS.flat) * t); }
			return POPS.flat;
		},
		shut: ({ fight }, { part }, e) => !!e.nest && !rests(fight) && !downs.has(e.id) && e.stun > 0 && e.stun <= part.shuts,
		lights(s, here) {
			const { part, now: o } = here, off = rests(s.fight), all: [number, number, number][] = [[o.x, o.y - 14, off ? 34 : 44]];
			if (off || !lines(o)) return all;
			const { to, at } = strip(s, here), sure = set(part, o);
			for (let d = 30; d < to; d += 22) all.push([...at(d, 0), sure ? 40 : 26]);
			return all;
		},
		glow(s, here) {
			const { part, now: o } = here;
			if (rests(s.fight) || !lines(o)) return;
			const much = set(part, o) ? 1 : 0.45;
			for (const [x, y] of spots(here, 'lamps')) { g.globalAlpha = 0.5 * much; g.drawImage(glow(palette.a!, 18), x - 18, y - 18); }
			g.globalAlpha = 1;
		}
	};
};
