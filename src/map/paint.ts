import type { Palette } from '../art/grids.ts';
import type { System } from '../content/map.ts';
import { along, type At, type Box, type Layout, ofLine, type Page, type Showing, walk, WIDTHS } from './layout.ts';

/** A train on one of the map's runs, by the run's place in the list. Or it's a stretch of it with buses in place of trains. Nobody knows where those are, so it's in the middle. */
export interface OnMap { run: number; at: number; direction: 0 | 1; bus?: true }
/** A bus, with the whole map in view and up close. */
const BUSES = { whole: ['kkkkkkkkk', 'kwwwwwwwk', 'kwNwNwNwk', 'kwwwwwwwk', 'kkkkkkkkk', '.kk...kk.'], close: ['.kkkkkkkkkkk.', 'kwwwwwwwwwwwk', 'kwNNwNNwNNwNk', 'kwNNwNNwNNwNk', 'kwwwwwwwwwwwk', 'koooooooooook', 'kkkkkkkkkkkkk', '..kk.....kk..'] };

/** The wall and the water, lit and unlit. The rest of the colors are from the palette, or belong to a line. */
const WALL = ['#e3e6df', '#1d3f49'] as const, FRAME = ['#a7b0ae', '#0c2830'] as const, WATER = ['#b4c6c8', '#0e4b58'] as const;
/** Glass and paper: a train too far off to matter yet, paper in the dark and near you, and the tape. */
const DIM = '#d0943a', GLASS = '#ffe9a8', PAPER = ['#f5ebc8', '#ddd0ab'] as const, OLD = ['#bdb391', '#8f8869'] as const, TAPE = '#e8d2a4';

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
const packed = ([r, g, b]: number[]) => ((255 << 24) | (b! << 16) | (g! << 8) | r!) >>> 0;

/** The middle of a round pen of each width, as offsets. Its corners are cut at 45 degrees, like the lines. */
const pens = new Map<number, At[]>();
function pen(d: number): At[] {
	let at = pens.get(d);
	if (!at) {
		const cut = d < 4 ? 0 : d < 7 ? 1 : d < 9 ? 2 : Math.round(d * 0.29), half = d >> 1;
		at = Array.from({ length: d * d }, (_, i): At => [i % d, Math.floor(i / d)]).filter(([x, y]) => Math.min(x, d - 1 - x) + Math.min(y, d - 1 - y) >= cut).map(([x, y]) => [x - half, y - half]);
		pens.set(d, at);
	}
	return at;
}

/** The map as numbered colors, and how much light falls on each pixel: none, some or plenty. Every color looks different in each. */
export class Painting {
	readonly color: Uint8Array; readonly light: Uint8Array;
	#numbers = new Map<string, number>(); #levels = [0, 1, 2].map(() => new Uint32Array(256));
	constructor(readonly width: number, readonly height: number) { this.color = new Uint8Array(width * height); this.light = new Uint8Array(width * height); }

	/** A color by its number. With two, the second is how it looks in the dark. */
	ink(lit: string, dark = lit): number {
		const name = lit + dark, known = this.#numbers.get(name);
		if (known !== undefined) return known;
		const n = this.#numbers.size + 1, a = channels(dark), b = channels(lit);
		this.#numbers.set(name, n);
		[a, a.map((v, i) => Math.round(v * 0.55 + b[i]! * 0.45)), b].forEach((c, level) => (this.#levels[level]![n] = packed(c)));
		return n;
	}
	fill(x: number, y: number, w: number, h: number, ink: number): this {
		const x0 = Math.max(0, Math.round(x)), x1 = Math.min(this.width, Math.round(x) + w), y0 = Math.max(0, Math.round(y)), y1 = Math.min(this.height, Math.round(y) + h);
		if (x1 > x0) for (let j = y0; j < y1; j++) this.color.fill(ink, j * this.width + x0, j * this.width + x1);
		return this;
	}
	dab(x: number, y: number, wide: number, ink: number): this {
		const i = Math.round(x), j = Math.round(y);
		for (const [dx, dy] of pen(wide)) { const px = i + dx, py = j + dy; if (px >= 0 && py >= 0 && px < this.width && py < this.height) this.color[py * this.width + px] = ink; }
		return this;
	}
	/** A line drawn with the round pen, one pixel at a time. */
	path(points: readonly At[], wide: number, ink: number): this {
		points.forEach(([bx, by], i) => {
			const from = points[Math.max(0, i - 1)]!, n = Math.ceil(Math.max(Math.abs(bx - from[0]), Math.abs(by - from[1]))) || 1;
			for (let k = i ? 1 : n; k <= n; k++) this.dab(...walk(from, [bx, by], k / n), wide, ink);
		});
		return this;
	}
	area(points: readonly At[], ink: number): this {
		for (let y = 0; y < this.height; y++) {
			const xs = points.flatMap(([x1, y1], i) => { const [x2, y2] = points[(i + 1) % points.length]!; return (y1 <= y && y2 > y) || (y2 <= y && y1 > y) ? [x1 + (y - y1) / (y2 - y1) * (x2 - x1)] : []; }).sort((a, b) => a - b);
			for (let i = 0; i + 1 < xs.length; i += 2) this.fill(xs[i]!, y, Math.round(xs[i + 1]!) - Math.round(xs[i]!), 1, ink);
		}
		return this;
	}
	rows(rows: readonly string[], x: number, y: number, palette: Palette): this {
		rows.forEach((row, j) => [...row].forEach((letter, i) => { if (letter !== '.') this.fill(x + i, y + j, 1, 1, this.ink(palette[letter]!)); }));
		return this;
	}

	/** Lights a box with its corners cut, never dimming what's lit already. */
	#shine(x0: number, y0: number, x1: number, y1: number, cut: number, level: number): void {
		for (let y = Math.max(0, y0); y <= Math.min(this.height - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.width - 1, x1); x++) {
			const k = y * this.width + x;
			if (this.light[k]! < level && Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y) >= cut) this.light[k] = level;
		}
	}
	/** A pool of light around a spot. */
	pool(x: number, y: number, r: number): void { const i = Math.round(x), j = Math.round(y); for (const [level, far] of [[1, r + 4], [2, r]] as const) this.#shine(i - far, j - far, i + far, j + far, Math.round(far * 0.58), level); }
	/** A lit patch behind a name, with `soft` around it. It keeps between `from` and `to`, however little room that leaves for the edge. */
	patch({ x, y, w, h }: Box, soft: number, from = -Infinity, to = Infinity): void { for (const [level, by, edge] of [[1, soft, 0], [2, 0, 2]] as const) this.#shine(Math.max(Math.round(x - by), from + edge), Math.round(y - by), Math.min(Math.round(x + w + by), to - edge), Math.round(y + h + by), 2, level); }
	shade({ x, y, w, h }: Box): void {
		for (let j = Math.max(0, Math.floor(y)); j <= Math.min(this.height - 1, y + h); j++) this.light.fill(0, j * this.width + Math.max(0, Math.floor(x)), j * this.width + Math.max(0, Math.min(this.width, Math.ceil(x + w))));
	}
	show(canvas: HTMLCanvasElement): void {
		if (canvas.width !== this.width || canvas.height !== this.height) Object.assign(canvas, { width: this.width, height: this.height });
		const g = canvas.getContext('2d')!, image = g.createImageData(this.width, this.height), out = new Uint32Array(image.data.buffer);
		for (let i = 0; i < this.color.length; i++) out[i] = this.#levels[this.light[i]!]![this.color[i]!]!;
		g.putImageData(image, 0, 0);
	}
}

/** How far apart the dots are where there are buses, in hundredths of the way from one stop to the next. */
const DOTS = 20;

export interface Look extends Showing {
	trains: readonly OnMap[];
	/** The stop being pointed at or picked, if one is. And whether its note is being read. */
	picked: string | null; reading: boolean;
	/** The lights at a station with trouble go out for a moment, now and then. */
	flicker: boolean;
	/** It's on its way from one view to the other, so there are no names or notes to light. */
	moving: boolean;
}
export function paint(system: System, screen: Page, layout: Layout, look: Look, palette: Palette): Painting {
	const p = new Painting(screen.width, screen.height), { shape, stops, names, marks, notes } = layout, { up, lit } = look, size = up ? WIDTHS.close : WIDTHS.whole;
	const ink = p.ink(palette.k!), white = p.ink(palette.l!), pale = p.ink(palette.M!), wall = p.ink(...WALL), water = p.ink(...WATER), frame = p.ink(...FRAME), light = up ? 15 : 14;

	// Every lit stop lights the wall around it, and so does the track between two of them.
	for (const s of stops.values()) if (lit.has(s.id)) p.pool(s.x, s.y, light);
	system.runs.forEach((run, n) => { if (up ? ofLine(system, shape, n) : run.open) run.stations.forEach(({ id }, i) => { if (i && lit.has(id) && lit.has(run.stations[i - 1]!.id)) for (let k = 0; k <= 1; k += 0.05) { const q = along(shape.runs[n]!, i - 1 + k); p.pool(q.x, q.y, light); } }); });
	// Light falls on a stop and its name together, in a piece that stops short of the name next door. Nothing lights a dark one.
	if (!look.moving) {
		const gap = up ? Math.min(4, Math.max(0, Math.floor(Math.min(...names.filter((n) => n.side === 'right').flatMap((n, i, all) => (i ? [Math.abs(all[i - 1]!.y - n.y) - n.h] : []))) - 3))) : 4;
		for (const n of names) if (n.lit) {
			const s = stops.get(n.id)!, beside = n.side === 'right', top = beside ? n.y - 1 : Math.min(n.y - 1, s.y), bottom = beside ? n.y + n.h + 1 : Math.max(n.y + n.h + 2, s.y);
			// The dark ones on either side of it, which it closes before.
			const dark = names.filter((o) => !o.lit && o.y - 2 < bottom + 4 && o.y + o.h + 2 > top - 4), from = Math.max(...dark.filter((o) => o.x + o.w <= n.x).map((o) => Math.ceil(o.x + o.w + 3) + 1)), to = Math.min(...dark.filter((o) => o.x >= n.x + n.w).map((o) => Math.floor(o.x - 3) - 1));
			p.patch({ x: n.x - 4, y: top, w: n.w + 8, h: bottom - top }, beside ? gap : 4, from, to);
		}
		for (const n of names) if (!n.lit) p.shade({ x: n.x - 3, y: n.y - 2, w: n.w + 6, h: n.h + 4 });
	}

	p.fill(0, 0, p.width, p.height, wall).area(shape.sea, water).path(shape.river, system.ground.river.wide, water);
	p.fill(0, 0, p.width, 1, frame).fill(0, p.height - 1, p.width, 1, frame).fill(0, 0, 1, p.height, frame).fill(p.width - 1, 0, 1, p.height, frame);
	system.runs.forEach(({ line, open }, n) => {
		const [bright, dark, darker] = line.colors as [string, string, string], { points } = shape.runs[n]!, mine = up ? line.id === up : !!open, wide = mine ? size.line : size.other;
		// Lines you can't ride keep to their darker shades, and while one line's up close the rest keep darker still.
		p.path(points, wide, mine ? ink : up ? p.ink(darker) : p.ink(dark, darker)).path(points, wide - 2, up && !mine ? p.ink(dark, darker) : p.ink(bright, dark));
		if (line.stripe && !up) p.path(points, 1, p.ink(palette.w!, palette.G!));
	});
	for (const { thread } of [...(look.moving ? [] : notes), ...marks]) if (thread) p.path(thread, 3, ink).path(thread, 1, p.ink(PAPER[0]));
	for (const s of stops.values()) {
		const change = s.lines.size > 1;
		if (!s.open) { if (change) p.path(s.places, 7, frame).path(s.places, 5, pale); continue; }
		const on = lit.has(s.id) && !(look.flicker && look.trouble.has(s.id)), d = change ? size.change : size.stop;
		p.path(s.places, d, ink).path(s.places, d - 2, on ? white : pale).path(s.places, d - 4, on ? white : ink);
	}
	const glow = p.ink(palette.a!), brass = p.ink(palette.A!), glass = p.ink(GLASS), far = p.ink(DIM);
	for (const t of look.trains) {
		const run = shape.runs[t.run];
		if (!run) continue;
		if (t.bus) {
			// The line's only dots where there are no trains on it.
			const from = Math.floor(t.at), ends = [along(run, from), along(run, from + 1)] as const, clear = size.stop / 2 + 2, rows = up ? BUSES.close : BUSES.whole, q = along(run, t.at);
			for (let k = 0; k <= 1; k += 0.01) { const d = along(run, from + k); if (ends.every((e) => Math.hypot(d.x - e.x, d.y - e.y) > clear) && Math.round(k * 100) % DOTS < DOTS / 2) p.dab(Math.round(d.x), Math.round(d.y), up ? 3 : 2, ink); }
			p.rows(rows, Math.round(q.x - rows[0]!.length / 2), Math.round(q.y - rows.length / 2), palette);
			continue;
		}
		// It keeps to its own track, so two can pass.
		const q = along(run, t.at), way = t.direction ? 1 : -1, x1 = Math.sign(Math.round(q.dx * 9)) * way, y1 = Math.sign(Math.round(q.dy * 9)) * way, slope = x1 && y1, open = !!system.runs[t.run]!.open, side = !open ? 0 : up && !slope ? 2 : 1;
		const x = Math.round(q.x - y1 * side), y = Math.round(q.y + x1 * side), back = slope ? 3 : 4;
		if (!open) p.dab(x, y, 2, far);
		else if (!up) p.dab(x, y, 5, ink).dab(x, y, 3, glow);
		// Up close it's a bulb on its side: the glass goes first and the brass cap follows.
		else p.dab(x - x1 * back, y - y1 * back, 5, ink).dab(x, y, 7, ink).dab(x - x1 * back, y - y1 * back, 3, brass).dab(x, y, 5, glow).dab(x + x1, y + y1, 3, glass).dab(x + x1, y + y1, 1, white);
	}
	if (!look.moving) for (const n of notes) {
		const [paper, edge] = look.reading && look.picked === n.station ? PAPER : OLD;
		p.fill(n.x + 1, n.y + 1, n.w, n.h, ink).fill(n.x, n.y, n.w, n.h, p.ink(paper)).fill(n.x, n.y + n.h - 1, n.w, 1, p.ink(edge)).rows(n.rows, n.x + 5, n.y + 6, palette).fill(n.x + (n.w >> 1) - 6, n.y - 2, 12, 5, p.ink(TAPE));
	}
	for (const m of marks) p.rows(m.rows, m.x, m.y, palette);

	const s = look.picked ? stops.get(look.picked) : null, name = up && names.find((n) => n.id === look.picked);
	if (name) { const x = Math.round(name.x) - 4, y = Math.round(name.y) - 1, w = Math.round(name.w) + 8, h = Math.round(name.h) + 4, plate = p.ink(system.runs[shape.lead]!.line.colors[1]!); p.fill(x, y + 1, w, h - 2, plate).fill(x + 1, y, w - 2, h, plate); }
	// With no name to put a plate behind, it's a bracket at each corner.
	if (s && !up) for (const [d, c] of [[1, ink], [0, white]] as const) for (const i of [-1, 1]) for (const j of [-1, 1]) {
		const x = Math.round(s.x) + i * 9, y = Math.round(s.y) + j * 9;
		p.fill(x - (i > 0 ? 4 : 0) - d, y - d, 5 + d * 2, 1 + d * 2, c).fill(x - d, y - (j > 0 ? 4 : 0) - d, 1 + d * 2, 5 + d * 2, c);
	}
	return p;
}
