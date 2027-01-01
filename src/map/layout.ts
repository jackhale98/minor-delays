import type { Art } from '../art/check.ts';
import type { Run, Side, System } from '../content/map.ts';

// Works out where everything on the map goes. It's all in the map's own pixels, and none of it needs a screen.

export type At = [number, number];
export interface Box { x: number; y: number; w: number; h: number }
/** A run's corners and stops, in order, and which of them are the stops. */
export interface Drawn { points: At[]; stops: number[] }
/** How much of each edge is covered, by a notch or the bar along the bottom of a phone. */
export interface Edges { left: number; right: number; top: number; bottom: number }
/** The screen. `dot` is how many CSS pixels go to one of the map's. */
export interface Page extends Edges { width: number; height: number; dot: number }
/** The lettering: how tall it is, and how wide a name comes out. */
export interface Letters { size: number; wide: (text: string) => number }
/** What there is to show. `up` is the line that's up close, or null for the whole map. */
export interface Showing { up: string | null; home: string; lit: ReadonlySet<string>; camp: string | null; /** The stations with trouble, and the sign for it in alert-signs.txt. */ trouble: ReadonlyMap<string, string> }

/** Where the lines go. The same lines have the same number of points in every shape, so one can turn into another. */
export interface Shape {
	runs: Drawn[]; sea: At[]; river: At[];
	/** Up close: the run that's up, where its names go and those of the line's other ways, and how far it can slide. */
	lead: number; sides: Map<string, Side | 'right' | 'over'>; reach: number;
}
export interface Stop { id: string; x: number; y: number; /** One for each line, where they run side by side. */ places: At[]; lines: Set<string>; open: boolean }
export interface Name extends Box { id: string; lines: string[]; lit: boolean; side: Side | 'right' | 'over' | 'loose' }
export interface Mark extends Box { kind: 'home' | 'camp' | 'trouble'; station: string; rows: string[]; /** From its stop to the sign, for trouble. */ thread?: At[] }
export interface Taped extends Box { station: string; rows: string[]; thread: At[] }
export interface Layout { shape: Shape; stops: Map<string, Stop>; names: Name[]; marks: Mark[]; notes: Taped[]; /** The left edge of the room for a card at the bottom right. Null if the line's in the way, so it goes at the top. */ card: number | null }

/** Fits the map to a screen, given in CSS pixels. Like the game's own view it's whole pixels, and a big screen shows bigger ones first. */
export function page(width: number, height: number, ratio: number, { left, right, top, bottom }: Edges = { left: 0, right: 0, top: 0, bottom: 0 }): Page {
	const [rows, columns] = height > 700 ? [230, 400] : [170, 300], dot = Math.max(1, Math.floor(Math.min(height * ratio / rows, width * ratio / columns))) / ratio;
	return { width: Math.ceil(width / dot), height: Math.ceil(height / dot), left: left / dot, right: right / dot, top: top / dot, bottom: bottom / dot, dot };
}
/** How big the names are, in CSS pixels. Never under 13, and small enough that a line's worth of them fits across. */
export const lettering = ({ width, left, right, dot }: Page): number => Math.max(13, Math.floor(Math.min(7.9 + dot * 5.5, (width - left - right) * dot / 37.5)));

/** How big the names on signs are, in CSS pixels, and how much sign there is on each side of one, in the map's. */
export const signing = ({ width, height, dot }: Page): number => Math.max(18, Math.min(28, height * dot / 17, width * dot / 32.6));
const SIGN = 8;

const between = (a: number, b: number, t: number) => a + (b - a) * t;
const distance = ([ax, ay]: At, [bx, by]: At) => Math.hypot(bx - ax, by - ay);
const nameOf = (system: System, id: string) => system.names.get(id) ?? id;
/** The stations that another line stops at too. */
const shared = (system: System, line: string): Set<string> => new Set(system.runs.filter((r) => r.line.id !== line).flatMap((r) => r.stations.map((s) => s.id)));

/** Part of the way along a level, upright or 45-degree stretch, a whole pixel at a time. If it isn't quite 45 degrees, the odd pixel comes at the end. */
export function walk([ax, ay]: At, [bx, by]: At, t: number): At {
	const dx = bx - ax, dy = by - ay, n = Math.round(t * Math.max(Math.abs(dx), Math.abs(dy)));
	return [ax + Math.sign(dx) * Math.min(n, Math.abs(dx)), ay + Math.sign(dy) * Math.min(n, Math.abs(dy))];
}
/** Puts a run's stops along its path. Those with no place of their own are spaced evenly between those that have. */
function lay({ stations, path }: Run, put: (at: At) => At): Drawn {
	const corners = path.map(([x, y]) => put([x, y])), far = [0];
	for (let i = 1; i < corners.length; i++) far.push(far[i - 1]! + distance(corners[i - 1]!, corners[i]!));
	const known = stations.map(({ id }) => far[path.findIndex((b) => b[2] === id)] ?? null);
	for (let i = 1; i < known.length; i++) if (known[i] === null) {
		let j = i;
		while (j < known.length - 1 && known[j] === null) j++;
		known[i] = between(known[i - 1]!, known[j]!, 1 / (j - i + 1));
	}
	const all = [...new Set([...far, ...known.map((d) => d ?? 0)])].sort((a, b) => a - b);
	return { stops: known.map((d) => all.indexOf(d!)), points: all.map((d) => { const i = Math.max(1, far.findIndex((f) => f >= d)); return walk(corners[i - 1]!, corners[i]!, (d - far[i - 1]!) / (far[i]! - far[i - 1]! || 1)); }) };
}

/** Everything at once, as big as fits. */
export function whole(system: System, { width, height, left, right, top, bottom }: Page): Shape {
	const { size: [across, down], middle: [cx, cy], sea, river } = system.ground, big = Math.min((width - right - left) / across!, (height - top - bottom) / down!) >= 1.25 ? 1.25 : 1;
	const put = ([x, y]: At): At => [Math.round((x - cx!) * big + (left + width - right) / 2), Math.round((y - cy!) * big + (top + height - bottom) / 2)];
	return { runs: system.runs.map((r) => lay(r, put)), sea: (sea as At[]).map(put), river: (river.path as At[]).map(put), lead: -1, sides: new Map(), reach: 0 };
}

/** Other lines spread out by this much around a station they share with the one that's up close. */
const SPREAD = 2.2;
/** Up close: how far a name is from its stop, going across or down, and the least there is between two stops. */
const ASIDE = 16, UNDER = 9, LEAST = 36;
/** Up close: how much more room there is over the last stop if there's a sign to hang by it. */
const SIGNED = 20;
/** Up close: the least there is between two names side by side. A line that's too long for the screen anyway leaves enough for the light behind one to end before the next. */
const GAP = { tight: 5, loose: 9 };
/** Up close: what's left clear between a name and the side of the screen. The buttons are on the left, so it's the right that looks cramped. */
const CLEAR = { left: 4, right: 6 };

/**
 * One line, as far apart as its names need: level, then a step up for each stop to the end if its file says it climbs. The other lines
 * keep to the ways they leave the stations they share with it. `foot` is how far down there's room, and `slide` is for a line that's
 * too long for the screen. `trouble` at the last stop needs room over it for its sign. Of a line that forks it's one run, `lead`, and any
 * branch off that goes along over it.
 */
export function close(system: System, screen: Page, up: string, { size, wide }: Letters, home: string, foot = screen.height - screen.bottom, slide = 0, trouble: Showing['trouble'] = new Map(), lead = system.runs.findIndex((r) => r.line.id === up)): Shape {
	const far = whole(system, screen), { line, stations } = system.runs[lead]!, { climbs, shore, names = {} } = line.close ?? {};
	const ids = stations.map((s) => s.id), last = ids.length - 1, crossed = shared(system, up), room = screen.width - screen.right - screen.left;
	const width = (id: string) => Math.max(...(names[id]?.lines ?? [nameOf(system, id)]).map(wide)), side = (id: string): Side => names[id]?.at ?? (crossed.has(id) ? 'below right' : 'below');
	const starts = climbs ? ids.indexOf(climbs) : last, tall = Math.max(...ids.slice(0, starts + 1).map((id) => (side(id) === 'above right' ? 1 : names[id]?.lines?.length ?? 1)));
	const y = Math.floor(foot - tall * size - UNDER - 3), least = Math.ceil(size) + 2, high = y - screen.top - size / 2 - 5;
	/** How many stops climb, and the last one that doesn't. */
	const steps = Math.min(last - starts, Math.max(0, Math.floor(high / least))), turn = last - steps;

	/** How much room a level stop needs to the left and right of it, over the line and under it. */
	const needs = (id: string): { over: At; under: At } => {
		const w = width(id), at = side(id), sign = id === home ? 11 : 7, track = crossed.has(id) ? 6 : 0;
		return { over: [sign, at === 'above right' ? 14 + w : sign], under: at === 'below' ? [w / 2, w / 2] : [track, at === 'below right' ? UNDER + w : track] };
	};
	const level = ids.slice(0, turn + 1).map(needs), spread = (gap: number): number[] => { const all = [Math.max(level[0]!.over[0], level[0]!.under[0]) + CLEAR.left]; for (let i = 1; i <= turn; i++) all.push(all[i - 1]! + Math.max(LEAST, 5 + level[i - 1]!.over[1] + level[i]!.over[0], gap + level[i - 1]!.under[1] + level[i]!.under[0])); return all; };
	const tight = spread(GAP.tight), fits = tight[turn]! + Math.max(level[turn]!.over[1], level[turn]!.under[1]) + CLEAR.right <= room, across = fits ? tight : spread(GAP.loose);
	const climbing = ids.slice(turn + 1).map((id, k) => ({ k: k + 1, right: across[turn]! + 5 + ASIDE + width(id) + CLEAR.right }));
	const step = Math.max(least, Math.min(Math.floor((high - (trouble.has(ids[last]!) ? SIGNED : 0)) / Math.max(1, steps)), ...climbing.map((c) => Math.floor((room - c.right) / c.k))));
	const length = Math.max(across[turn]! + Math.max(level[turn]!.over[1], level[turn]!.under[1]) + CLEAR.right, ...climbing.map((c) => c.right + c.k * step)), flat = new Map(ids.map((id, i): [string, number] => [id, across[Math.min(i, turn)]! + Math.max(0, i - turn) * step]));
	/** How far past each end of this one the line's other ways go, with their names. */
	const others = system.runs.flatMap((r, i) => { const its = r.stations.map((s) => s.id); return i !== lead && r.line.id === up && its.some((id) => flat.has(id)) ? [its] : []; }), ends = others.flatMap((its) => [...leaves(its, flat, width)].map(([id, x]) => [x - width(id) / 2 - CLEAR.left, x + width(id) / 2 + CLEAR.right] as const));
	const before = Math.max(0, ...ends.map(([x]) => -x)), full = before + Math.max(length, ...ends.map(([, x]) => x)), spare = Math.max(0, room - full) / Math.max(1, turn), reach = Math.max(0, full - room);
	const xs = across.map((x, i) => Math.round(screen.left + before + x + spare * i - Math.min(reach, Math.max(0, slide)))), bend: At = [xs[turn]! + 5, y];

	const points: At[] = [...xs.map((x): At => [x, y]), ...(steps ? [bend] : []), ...climbing.map(({ k }): At => [bend[0] + k * step, y - k * step])], stops = ids.map((_, i) => (i > turn ? i + 1 : i));
	// A line that's upright where the others cross it is lying on its side here, so they're turned along with it. Otherwise they'd run behind it.
	const was = far.runs[lead]!, ways = ids.flatMap((id, i) => (crossed.has(id) ? [along(was, i)] : [])), rises = ways.reduce((sum, w) => sum + w.dy, 0), lies = Math.abs(rises) > ways.reduce((sum, w) => sum + Math.abs(w.dx), 0), laid = ([x, y]: At): At => (!lies ? [x, y] : rises < 0 ? [-y, x] : [y, -x]);
	const fixed = new Map(ids.map((id, i) => [id, points[stops[i]!]!])), pins = ids.flatMap((id, i): At[] => (crossed.has(id) ? [[laid(was.points[was.stops[i]!]!)[0], fixed.get(id)![0]]] : []));
	const runs = far.runs.map((run, i) => { const its = system.runs[i]!.stations.map((s) => s.id); return i === lead ? { points, stops } : system.runs[i]!.line.id === up && its.some((id) => fixed.has(id)) ? branch(its, fixed, width) : aside(its.some((id) => fixed.has(id)) ? { ...run, points: run.points.map(laid) } : run, its, fixed, pins, screen.height); });

	const vast = 2000, end = points.at(-1)!, edge: At = steps ? [end[0] + 90, end[1] - 90] : end, from = shore && fixed.get(shore);
	const sea: At[] = from ? [[from[0], from[1]], ...(steps ? [bend] : []), edge, [vast, edge[1]], [vast, vast], [from[0], vast]] : far.sea.map(([x, v]) => [x, v + screen.height * 2]);
	return { runs, sea, river: far.river.map(([x, v]) => [x, v - screen.height * 2]), lead, reach, sides: new Map([...ids.map((id, i) => [id, i > turn ? 'right' : side(id)] as const), ...named(others, fixed).map((id) => [id, 'over'] as const)]) };
}
/** Up close: how far over the line a branch of it goes. Names are under the line, and the sign for home fits between. The branch's own names are over it. */
const OVER = 30;
/** Where another way the same line goes leaves the one that's up, at each end: which of its stops that's at, and the ones past it, going away. */
function forks(ids: string[], on: Pick<Map<string, unknown>, 'has'>): { from: string; rest: string[]; way: 1 | -1 }[] {
	const first = ids.findIndex((id) => on.has(id)), last = ids.findLastIndex((id) => on.has(id));
	return [{ from: ids[first]!, rest: ids.slice(0, first).reverse(), way: -1 as const }, { from: ids[last]!, rest: ids.slice(last + 1), way: 1 as const }].filter((f) => f.rest.length);
}
/** How far along the stops past a fork are. Each is over one of the line's, or farther out if its name needs the room. */
function leaves(ids: string[], flat: Map<string, number>, width: (id: string) => number): Map<string, number> {
	return new Map(forks(ids, flat).flatMap(({ from, rest, way }) => {
		const x = flat.get(from)!, under = [...flat.values()].filter((v) => (v - x) * way > 0).sort((a, b) => (a - b) * way), out: [string, number][] = [];
		rest.forEach((id, i) => { const last = out.at(-1), least = last ? last[1] + way * Math.max(LEAST, (width(last[0]) + width(id)) / 2 + GAP.loose) : x + way * OVER; out.push([id, way * Math.max(way * least, way * (under[i] ?? least))]); });
		return out;
	}));
}
/** The stops past a fork that get a name. Where two branches go the same way they're at the same height, so neither does. */
const named = (others: string[][], on: Map<string, unknown>): string[] => ([-1, 1] as const).flatMap((way) => { const all = others.flatMap((ids) => forks(ids, on).filter((f) => f.way === way)); return all.length === 1 ? all[0]!.rest : []; });
/** Another way the same line goes: along with the one that's up for as long as they share a track, and then up and along over it. */
function branch(ids: string[], fixed: Map<string, At>, width: (id: string) => number): Drawn {
	const points: At[] = [], stops: number[] = [], off = forks(ids, fixed), out = leaves(ids, new Map([...fixed].map(([id, [x]]) => [id, x])), width);
	for (const id of ids) {
		const before = off.find((f) => f.way < 0 && f.from === id), after = off.find((f) => f.way > 0 && f.rest[0] === id), [x, y] = fixed.get((before ?? after)?.from ?? '') ?? [0, 0];
		if (before) points.push([x - OVER, y - OVER]);
		if (after) points.push([x + OVER, y - OVER]);
		stops.push(points.push(fixed.get(id) ?? [out.get(id)!, fixed.get(off.find((f) => f.rest.includes(id))!.from)![1] - OVER]) - 1);
	}
	return { points, stops };
}
/** Another line, laid out again from the stations it shares, so its corners stay square and its slopes stay at 45 degrees. */
function aside({ points, stops }: Drawn, ids: string[], fixed: Map<string, At>, pins: At[], height: number): Drawn {
	const held = stops.filter((_, i) => fixed.has(ids[i]!)), out: At[] = [];
	if (!held.length) return { stops, points: points.map(([x, y]) => [x, y + height * 2]) };
	for (const p of held) out[p] = fixed.get(ids[stops.indexOf(p)]!)!;
	const spread = (x: number) => { const [from, to] = pins.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); return to + (x - from) * SPREAD; };
	const go = (i: number, way: number) => {
		const [ax, ay] = points[i - way]!, [bx, by] = points[i]!, [x, y] = out[i - way]!, right = Math.sign(Math.round(bx - ax)), down = Math.sign(Math.round(by - ay)), far = (spread(bx) - x) * right;
		const along = far > 0 ? far : Math.abs(bx - ax) * SPREAD;
		// Straight up or down goes off the screen, whatever its size.
		out[i] = right ? [x + right * along, y + down * along] : [x, y + (by - ay) * height / 12];
	};
	for (let i = held[0]! - 1; i >= 0; i--) go(i, -1);
	held.slice(1).forEach((b, n) => { const a = held[n]!; for (let i = a + 1; i < b; i++) { const t = (i - a) / (b - a); out[i] = [between(out[a]![0], out[b]![0], t), between(out[a]![1], out[b]![1], t)]; } });
	for (let i = held.at(-1)! + 1; i < points.length; i++) go(i, 1);
	return { stops, points: out };
}

/** The same run twice, with corners doubled up until both have as many between each two stops. */
function match(a: Drawn, b: Drawn): [Drawn, Drawn] {
	const out: [Drawn, Drawn] = [{ points: [], stops: [] }, { points: [], stops: [] }];
	a.stops.forEach((_, i) => {
		const parts = [a, b].map(({ points, stops }) => points.slice(stops[i]!, stops[i + 1] ?? points.length)), most = Math.max(...parts.map((p) => p.length));
		parts.forEach((p, n) => { const o = out[n]!; o.stops.push(o.points.length); o.points.push(...p, ...Array.from({ length: most - p.length }, () => p.at(-1)!)); });
	});
	return out;
}
const mix = (a: At[], b: At[], t: number): At[] => { const long = Math.max(a.length, b.length), pad = (p: At[], i: number) => p[Math.max(0, i - (long - p.length))]!; return Array.from({ length: long }, (_, i) => [between(pad(a, i)[0], pad(b, i)[0], t), between(pad(a, i)[1], pad(b, i)[1], t)]); };
/** Part of the way from one shape to another. */
export function turning(from: Shape, to: Shape, t: number): Shape {
	return { ...to, sea: mix(from.sea, to.sea, t), river: mix(from.river, to.river, t), runs: from.runs.map((run, i) => { const [a, b] = match(run, to.runs[i]!); return { stops: a.stops, points: mix(a.points, b.points, t) }; }) };
}

/** A place along a run, counted in stops, and the way it's going there. */
export function along({ points, stops }: Drawn, at: number): { x: number; y: number; dx: number; dy: number } {
	const i = Math.min(stops.length - 2, Math.max(0, Math.floor(at))), legs = points.slice(stops[i]!, stops[i + 1]! + 1), long = legs.slice(1).map((p, n) => distance(legs[n]!, p));
	let left = (at - i) * long.reduce((a, b) => a + b, 0), n = 0;
	while (n < long.length - 1 && left > long[n]!) left -= long[n++]!;
	const a = legs[n]!, b = legs[n + 1]!, whole = long[n]! || 1, dx = (b[0] - a[0]) / whole, dy = (b[1] - a[1]) / whole;
	return { x: a[0] + dx * left, y: a[1] + dy * left, dx, dy };
}

/** Whether a run's one of the line's that's up close. */
export const ofLine = ({ runs }: System, { lead }: Pick<Shape, 'lead'>, n: number): boolean => lead >= 0 && runs[n]!.line.id === runs[lead]!.line.id;
/** Every station on show, once. Up close that's only the one line's. */
function stopsOn(system: System, shape: Shape): Map<string, Stop> {
	const all = new Map<string, Stop>(), { runs, lead } = shape;
	system.runs.forEach((run, n) => {
		if (lead >= 0 && !ofLine(system, shape, n)) return;
		run.stations.forEach(({ id }, i) => {
			const at = runs[n]!.points[runs[n]!.stops[i]!]!, s = all.get(id) ?? { id, x: 0, y: 0, places: [], lines: new Set<string>(), open: false };
			if (!s.lines.has(run.line.id)) s.places.push(at);
			s.lines.add(run.line.id);
			s.open ||= !!run.open;
			all.set(id, s);
		});
	});
	for (const s of all.values()) for (const [i, k] of (['x', 'y'] as const).entries()) s[k] = s.places.reduce((sum, p) => sum + p[i]!, 0) / s.places.length;
	if (lead >= 0) for (const r of system.runs) for (const { id } of r.stations) all.get(id)?.lines.add(r.line.id);
	return all;
}

export const touch = (a: Box, b: Box, gap = 0): boolean => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Whether a line that's `wide` across runs through a box. */
export function through(box: Box, { points }: Drawn, wide: number): boolean {
	const near = (x: number, y: number) => Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h)) < wide / 2;
	return points.slice(1).some((b, i) => { const a = points[i]!, n = Math.ceil(distance(a, b) / 2) || 1; return Array.from({ length: n + 1 }, (_, k) => k / n).some((t) => near(between(a[0], b[0], t), between(a[1], b[1], t))); });
}

/** How wide a line is, and how far across its stops are, with the whole map in view and up close. */
export const WIDTHS = { whole: { line: 7, other: 5, stop: 9, change: 11 }, close: { line: 11, other: 9, stop: 13, change: 15 } };

/** How far apart the marks of two stations should be, so it's plain which one each belongs to. Where there's no room they only have to be clear of each other. */
const APART = 8;

/** Where a sign can hang: the way its thread goes, how far past the stop, and which end of the sign it's tied to. The first that's clear is the one. */
const HANGS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 21, 24, 28, 33, 39].flatMap((far) => [[0, -1, 0], [-1, -1, 0], [1, -1, 0], [0, -1, -0.5], [0, -1, 0.5], [0, -1, -1], [0, -1, 1], [-1, 0, 0], [1, 0, 0], [-1, 0, -1], [1, 0, -1], [0, 1, 0], [-1, 1, 0], [1, 1, 0], [0, 1, -1], [0, 1, 1]].map(([dx, dy, along]) => [dx!, dy!, far, along!] as const));

/** Everything that goes on the lines. `busy` is what's already on the screen, for signs, and the loose names of the whole map, to keep clear of. */
export function arrange(system: System, screen: Page, shape: Shape, { up, home, lit, camp, trouble }: Showing, { size, wide }: Letters, art: Pick<Art, 'map' | 'notes' | 'things'>, busy: Box[] = []): Layout {
	const stops = stopsOn(system, shape), names: Name[] = [], marks: Mark[] = [], over = up ? 7 : 5, right = screen.width - screen.right;
	const hints = system.runs[shape.lead]?.line.close?.names ?? {};
	for (const [id, side] of shape.sides) {
		const s = stops.get(id)!, lines = hints[id]?.lines ?? [nameOf(system, id)], w = Math.max(...lines.map(wide)), h = size * lines.length;
		const [x, y] = side === 'below' ? [s.x - w / 2, s.y + UNDER] : side === 'below right' ? [s.x + UNDER, s.y + UNDER] : side === 'above right' ? [s.x + 14, s.y - UNDER - 2 - h] : side === 'over' ? [s.x - w / 2, s.y - UNDER - h] : [s.x + ASIDE, s.y - h / 2];
		names.push({ id, lines, x, y, w, h, side, lit: lit.has(id) });
	}

	/** Which side of a stop its line is on, going up: 1 for the right, -1 for the left, and 0 where it's level or upright. */
	const slope = (id: string) => { const n = system.runs.findLastIndex((r) => r.stations.some((s) => s.id === id)), run = system.runs[n]!, i = run.stations.findIndex((s) => s.id === id), { dx, dy } = along(shape.runs[n]!, i === run.stations.length - 1 ? i - 0.01 : i + 0.01); return -Math.sign(Math.round(dx * 9) * Math.round(dy * 9)); };
	/** Marks a station in the first of some spots that's clear, or the first of all if none is. They're where its top left would go, from the stop. */
	const mark = (kind: Mark['kind'], station: string, frame: string, lean: number) => {
		const s = stops.get(station), rows = art.map[kind]?.frames[frame]?.rows;
		if (!s || !rows) return;
		const w = rows[0]!.length, h = rows.length, spots: At[] = [[-(w >> 1) - slope(station) * lean, -over - h], ...[0, 12, 24, 36].map((far): At => [-12 - w - far, Math.max(screen.top + 1 - s.y, 4 - h)])];
		const boxes = spots.map(([x, y]) => ({ x: Math.round(s.x + x), y: Math.round(s.y + y), w, h })), clear = (apart: number) => (b: Box) => b.x > screen.left && b.x + w < right && b.y >= screen.top + 1 && !names.some((o) => touch(b, o, 1)) && !marks.some((o) => touch(b, o, o.station === station ? 1 : apart));
		marks.push({ kind, station, rows, ...(boxes.find(clear(APART)) ?? boxes.find(clear(1)) ?? boxes[0]!) });
	};
	// Home and camp stand on their stops. Where the line climbs past, they lean away from it.
	mark('home', home, up ? 'near' : 'far', 3);
	if (camp && camp !== home) mark('camp', camp, 'whole', 8);
	/** Puts a name by a stop on the whole map, where it's clearest. */
	const loose = (id: string) => {
		const s = stops.get(id), text = nameOf(system, id), d = 8, end = id !== home;
		if (!s) return;
		// On one line if there's room, or on two if its file says how. The ends of a line are named above it if they can be, and home can go over its own sign.
		const forms = [[text], ...system.runs.flatMap((r) => r.line.close?.names?.[id]?.lines ? [r.line.close.names[id].lines] : [])], sign = marks.find((m) => m.kind === 'home')?.y ?? 0;
		const spots = forms.flatMap((lines) => {
			const w = Math.max(...lines.map(wide)), h = size * lines.length, under = s.y + d, above = s.y - d - h, low = [[9, under], [-9 - w, under]], high = [[7 - w, above], [-7, above]], sides = [[9, above], [-9 - w, above]], level = [[7, s.y - h / 2], [-7 - w, s.y - h / 2]];
			return (end ? [...high, ...low, ...sides, ...level] : [...low, ...sides, ...high, [-w / 2, sign - 3 - h]]).map(([x, y]) => ({ lines, x: s.x + x!, y: y!, w, h }));
		});
		const hits = (b: Box) => +(b.x < screen.left + 3) + +(b.x + b.w > right - 3) + +(b.y < screen.top + 2) + +(b.y + b.h > screen.height - screen.bottom - 2) + [...busy, ...marks, ...names].filter((o) => touch(b, o, 2)).length + marks.filter((m) => m.thread && through(b, { points: m.thread, stops: [] }, 5)).length
			+ shape.runs.filter((r, n) => through(b, r, (system.runs[n]!.open ? WIDTHS.whole.line : WIDTHS.whole.other) + 2)).length + [...stops.values()].filter((o) => o.lines.size > 1 && touch(b, { x: o.x - 7, y: o.y - 7, w: 14, h: 14 })).length;
		const best = spots.map((b) => [b, hits(b)] as const).reduce((a, b) => (b[1] < a[1] ? b : a));
		// Home always has its name. Another that can't sit clear is left off.
		if (!end || !best[1]) names.push({ id, ...best[0], lit: lit.has(id), side: 'loose' });
	};
	if (!up) loose(home);

	const notes: Taped[] = [];
	if (up) for (const [id, { station }] of system.notes) {
		const s = stops.get(station), rows = art.notes[id]?.frames.whole?.rows, climbing = shape.sides.get(station) === 'right';
		if (!s || !rows || trouble.has(station)) continue;
		// A thread goes up from the stop to the drawing. Off a slope it goes sideways first, and stays clear of the last one.
		const w = rows[0]!.length + 10, h = rows.length + 10, x = Math.round(s.x), y = Math.round(s.y), before = notes.at(-1), k = climbing ? Math.max(7, Math.min(17, x - w / 2 - (before ? before.x + before.w + 8 : 0))) : 0, rise = climbing ? 33 : 27;
		notes.push({ station, rows, x: Math.round(x - k - w / 2), y: y - rise + 1 - h, w, h, thread: [[x, y], ...(k ? [[x - k, y - k] as At] : []), [x - k, y - rise]] });
	}
	// Trouble hangs its sign from its own station by a thread, as near as there's room for: over it if it can, or off to the side the line isn't on.
	const lines = shape.runs.flatMap((r, n) => (up ? ofLine(system, shape, n) : system.runs[n]!.open) ? [r] : []), others = shape.runs.filter((r) => !lines.includes(r)), width = up ? WIDTHS.close : WIDTHS.whole;
	for (const [id, sign] of trouble) {
		const s = stops.get(id), rows = art.things['alert-signs']?.frames[sign]?.rows;
		if (!s || !rows) continue;
		const x = Math.round(s.x), y = Math.round(s.y), w = rows[0]!.length, h = rows.length, off = (b: Box, o: Stop) => Math.hypot(Math.max(b.x - o.x, 0, o.x - b.x - b.w), Math.max(b.y - o.y, 0, o.y - b.y - b.h));
		const spots = HANGS.map(([dx, dy, far, along]) => {
			// How far the end of the thread is, and then the sign goes on from there.
			const k = far + (dx && dy ? Math.ceil(over * 0.7) : over), at: At = [x + dx * k, y + dy * k];
			return { x: dx < 0 ? at[0] - w + 1 : dx ? at[0] : at[0] - (w >> 1) + along * (w >> 1), y: dy < 0 ? at[1] - h + 1 : dy ? at[1] : at[1] - (h >> 1) + along * (h >> 1), w, h, thread: [[x, y], at] as At[] };
		});
		const [drawn, threads, rest] = [[...busy, ...names, ...marks, ...notes], [...marks, ...notes].flatMap((m) => (m.thread ? [{ points: m.thread, stops: [] }] : [])), [...stops.values()].filter((o) => o !== s && (up || o.open))];
		/** What's in the way of one, the worst first: the edge of the screen, then anything it would cover, then going behind something else, then a stop that's nearer than its own. It can cross a line nobody rides if it has to. */
		const hits = (b: Box & { thread: At[] }, least: number) => {
			const own = off(b, s), tied = { points: b.thread, stops: [] };
			let n = 50 * (+(b.x < screen.left + 2) + +(b.x + w > right - 2) + +(b.y < screen.top + 2) + +(b.y + h > screen.height - screen.bottom - 2)) + 5 * +rest.some((o) => off(b, o) <= own);
			if (n < least) n += 20 * drawn.filter((o) => touch(b, o, 2)).length + 7 * [...marks, ...notes].filter((o) => o.station !== id && through(o, tied, 1)).length;
			if (n < least) n += 20 * (threads.filter((t) => through(b, t, 5)).length + names.filter((o) => through(o, tied, 3)).length + lines.filter((r) => through(b, r, width.line)).length + rest.filter((o) => through({ x: o.x - 4, y: o.y - 4, w: 8, h: 8 }, tied, 1)).length);
			return n < least ? n + others.filter((r) => through(b, r, width.other)).length : n;
		};
		let best = spots[0]!, least = Infinity;
		for (const b of spots) { const n = hits(b, least); if (n < least) { best = b; least = n; } if (!n) break; }
		marks.push({ kind: 'trouble', station: id, rows, ...best });
	}
	// The ends of the lines you can ride are named too, around everything else.
	if (!up) for (const id of new Set(system.runs.filter((r) => r.open).flatMap((r) => [r.stations[0]!.id, r.stations.at(-1)!.id]))) if (id !== home) loose(id);

	const flat = names.filter((n) => n.side !== 'right'), climbs = names.some((n) => n.side === 'right');
	return { shape, stops, names, marks, notes, card: up && climbs ? Math.max(...flat.filter((n) => n.side !== 'above right').map((n) => n.x + n.w)) + 6 : null };
}

/** A name as it goes on a sign with this much room: on two lines if it's too long for one, broken where they come out most even. */
export function sign(name: string, room: number, wide: Letters['wide']): string[] {
	const words = name.split(' '), ways = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]), most = (lines: string[]) => Math.max(...lines.map(wide));
	return wide(name) + SIGN * 2 <= room || !ways.length ? [name] : ways.reduce((a, b) => (most(b) < most(a) ? b : a));
}
/** How much room there is for the card's sign: beside the line, or half the screen if the card's at the top. */
export const beside = ({ card }: Layout, { width, left, right }: Page): number => (card === null ? (width - left - right) / 2 : width - right - CARD - card);
/** How far the card is from the edges of the screen. */
export const CARD = 5;
/** Where the middle of a sign for a stop goes: over it, or under it near the top or where something's in the way. Failing both, it's off to the right of that. It never leaves the side of the screen. */
export function held({ x, y }: Pick<Stop, 'x' | 'y'>, name: string, on: Page, wide: Letters['wide'], busy: Box[] = []): { x: number; y: number } {
	const half = wide(name) / 2 + SIGN + 2, tall = signing(on) / on.dot + 11, at = (x: number) => Math.min(on.width - on.right - half, Math.max(on.left + half, x));
	const behind = (y: number) => busy.find((b) => touch({ x: at(x) - half, y: y - tall / 2, w: half * 2, h: tall }, b)), over = y > 40 && !behind(y - 26) ? y - 26 : y + 26, by = behind(over);
	return { x: at(by ? by.x + by.w + half : x), y: over };
}

/** The stop you'd mean by touching the map at a spot. The sign for what's wrong there counts, and up close so does its name. */
export function touched({ stops, names, marks, shape }: Layout, x: number, y: number): string | null {
	const hung = marks.find((m) => m.kind === 'trouble' && touch(m, { x, y, w: 0, h: 0 }, 2));
	if (hung) return hung.station;
	const near = shape.lead >= 0 && names.find((n) => x > n.x - 3 && x < n.x + n.w + 3 && y > n.y - 1 && y < n.y + n.h + 1);
	if (near) return near.id;
	let best: string | null = null, least = 24;
	// One you can ride to counts as a little closer than it is.
	for (const s of stops.values()) { const d = Math.hypot(s.x - x, s.y - y) - (s.open ? 4 : 0); if (d < least) { least = d; best = s.id; } }
	return best;
}
/** The next stop over in the direction pushed, along any line that stops here. */
export function toward(system: System, { stops }: Layout, from: string, dx: number, dy: number): string | null {
	const a = stops.get(from);
	let best: string | null = null, most = 0.3;
	if (a) for (const { stations } of system.runs) stations.forEach(({ id }, i) => {
		if (id !== from) return;
		for (const next of [stations[i - 1], stations[i + 1]]) {
			const b = next && stops.get(next.id), far = b ? Math.hypot(b.x - a.x, b.y - a.y) || 1 : 1, how = b ? ((b.x - a.x) * dx + (b.y - a.y) * dy) / far : 0;
			if (how > most) { most = how; best = b!.id; }
		}
	});
	return best;
}
