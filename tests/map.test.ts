import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Art } from '../src/art/check.ts';
import { checkArt } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { fightContent, home, lines, map, mapOf, published, rideable, ridden } from '../src/content/index.ts';
import { checkMap, type DrawnLine, drawn, ground, type Note, notes, system } from '../src/content/map.ts';
import type { LineFolder } from '../src/content/types.ts';
import { along, arrange, beside, type Box, close, type Edges, held, type Layout, lettering, type Letters, type Page, page, type Showing, sign, signing, through, touch, touched, toward, turning, WIDTHS, whole } from '../src/map/layout.ts';
import { paint } from '../src/map/paint.ts';
import { says, troubled, WallMap } from '../src/play/wall-map.svelte.ts';
import { readSpots } from '../src/trains/mbta.ts';
import { liveAlert, type RawAlert } from '../src/trains/alerts.ts';
import alerts from './recorded/alerts-blue-new-and-old.json' with { type: 'json' };
import official from './recorded/stations.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };

const LINE = home.line, stations = lines.get(LINE)!.line.stations, ids = stations.map((s) => s.id);
/** How wide each letter of the names' font is, in thousandths of its height, measured in a browser. */
const WIDE: Record<string, number> = { A: 577, B: 545, C: 536, D: 547, E: 511, F: 490, G: 540, H: 554, I: 246, J: 518, K: 558, L: 499, M: 631, N: 590, O: 547, P: 531, Q: 527, R: 543, S: 520, T: 526, U: 554, V: 555, W: 783, X: 553, Y: 546, Z: 485, a: 487, b: 505, c: 486, d: 505, e: 492, f: 342, g: 498, h: 497, i: 237, j: 235, k: 491, l: 227, m: 755, n: 497, o: 503, p: 508, q: 508, r: 354, s: 457, t: 335, u: 496, v: 478, w: 698, x: 488, y: 464, z: 416, '/': 444, '.': 247, '\'': 169, ' ': 200 };
const letters = (on: Page): Letters => { const size = lettering(on) / on.dot; return { size, wide: (text) => [...text].reduce((sum, c) => sum + (WIDE[c] ?? 1000), 0) * size / 1000 }; };
/** The signs' font, the same way. Most of its letters are one width. */
const SIGNS: Record<string, number> = { I: 426, J: 603, M: 779, W: 779, a: 692, i: 249, j: 515, l: 249, m: 779, t: 692, v: 593, w: 779, '/': 548, '.': 249, '\'': 293, ' ': 200 };
const signs = (on: Page) => { const size = signing(on) / on.dot; return (text: string) => [...text].reduce((sum, c) => sum + (SIGNS[c] ?? 603), 0) * size / 1000; };
const SIGNED = Object.keys(art.things['alert-signs']!.frames);
const none: Edges = { left: 0, right: 0, top: 0, bottom: 0 };
/** Phones with the browser's bars showing, a phone's Home Screen app, a tablet, and a desktop. */
const SCREENS: [string, Page][] = [['568 x 260', page(568, 260, 2)], ['667 x 290', page(667, 290, 2)], ['852 x 393', page(852, 393, 3, { ...none, left: 59, right: 59, bottom: 21 })], ['1180 x 820', page(1180, 820, 2)], ['1440 x 900', page(1440, 900, 1)]];
/** How tall the board is up close, in CSS pixels, measured in a browser: two trains, and those with the line that says it's on the timetable. */
const BOARDS: Record<string, [number, number]> = { '568 x 260': [47, 63], '667 x 290': [47, 63], '852 x 393': [57, 74], '1180 x 820': [69, 91], '1440 x 900': [74, 96] };
const showing = (change: Partial<Showing> = {}): Showing => ({ up: null, home: home.station, lit: new Set([home.station]), camp: null, trouble: new Map(), ...change });
/** Trouble at some stations, each with a different sign. */
const troubles = (...at: string[]) => new Map(at.map((id, i) => [id, SIGNED[i % SIGNED.length]!]));
const upClose = (on: Page, change: Partial<Showing> = {}, board = 47, from = map, slide = 0, drawings: Pick<Art, 'map' | 'notes' | 'things'> = art) => {
	const show = showing({ up: LINE, ...change }), type = letters(on), foot = on.height - on.bottom - board / on.dot - 4;
	return { foot, layout: arrange(from, on, close(from, on, show.up!, type, show.home, foot, slide, show.trouble), show, type, drawings) };
};
/** The button in the corner. */
const corner = (on: Page): Box => ({ x: 0, y: 0, w: on.left + 60 / on.dot, h: 56 / on.dot });
const atWhole = (on: Page, change: Partial<Showing> = {}) => arrange(map, on, whole(map, on), showing(change), letters(on), art, [corner(on)]);
const pairs = <T,>(all: T[]): [T, T][] => all.flatMap((a, i) => all.slice(i + 1).map((b): [T, T] => [a, b]));
const inside = (b: Box, on: Page) => b.x >= on.left && b.x + b.w <= on.width - on.right && b.y >= on.top && b.y + b.h <= on.height - on.bottom;
/** Everything that could make a name hard to read, in words. */
function tangles({ names, marks, stops, shape, notes }: Layout, on: Page, foot = on.height): string[] {
	const wide = shape.lead < 0 ? WIDTHS.whole : WIDTHS.close, said: string[] = [];
	for (const [a, b] of pairs(names)) if (touch(a, b)) said.push(`${a.lines} touches ${b.lines}`);
	for (const n of names) {
		if (!inside(n, on)) said.push(`${n.lines} is off the edge`);
		if (n.y + n.h > foot) said.push(`${n.lines} is behind the board`);
		for (const m of [...marks, ...notes]) if (touch(n, m)) said.push(`${n.lines} touches the ${'kind' in m ? m.kind : 'note'} at ${m.station}`);
		for (const s of stops.values()) if (shape.lead >= 0 || s.open) if (touch(n, { x: s.x - wide.stop / 2, y: s.y - wide.stop / 2, w: wide.stop, h: wide.stop })) said.push(`${n.lines} touches the stop at ${s.id}`);
		shape.runs.forEach((r, i) => { if (through(n, r, i === shape.lead || map.runs[i]?.open ? wide.line : wide.other)) said.push(`${map.runs[i]?.route} runs through ${n.lines}`); });
	}
	for (const [a, b] of pairs<Box & { station: string }>([...marks, ...notes])) if (touch(a, b)) said.push(`marks touch at ${a.station} and ${b.station}`);
	return said;
}

/** Whatever could keep someone from seeing a sign for trouble, or knowing which station it's for. */
function hidden({ marks, names, notes, stops, shape }: Layout, on: Page, ridden: (n: number) => boolean, busy: Box[] = []): string[] {
	const wide = shape.lead < 0 ? WIDTHS.whole : WIDTHS.close, said: string[] = [], away = (b: Box, o: { x: number; y: number }) => Math.hypot(Math.max(b.x - o.x, 0, o.x - b.x - b.w), Math.max(b.y - o.y, 0, o.y - b.y - b.h));
	for (const m of marks.filter((m) => m.kind === 'trouble')) {
		const say = (what: string) => said.push(`the sign at ${m.station} ${what}`), s = stops.get(m.station)!, thread = { points: m.thread!, stops: [] }, [from, to] = [m.thread![0]!, m.thread!.at(-1)!];
		if (!inside({ x: m.x - 1, y: m.y - 1, w: m.w + 2, h: m.h + 2 }, on)) say('is off the edge');
		for (const [what, all] of [['a name', names], ['a drawing', [...marks, ...notes].filter((o) => o !== m)], ['a button', busy]] as [string, Box[]][]) for (const o of all) if (touch(m, o, 1) || (what === 'a name' && through(o, thread, 1))) say(`touches ${what}`);
		for (const o of [...marks, ...notes]) if (o !== m && o.thread && through(m, { points: o.thread, stops: [] }, 3)) say('is over another thread');
		// The trains keep to the width of the line.
		shape.runs.forEach((r, n) => { if (ridden(n) && through(m, r, wide.line)) say('is on a line'); });
		if (Math.hypot(from[0] - s.x, from[1] - s.y) > 1 || !touch(m, { x: to[0], y: to[1], w: 0, h: 0 }, 1)) say('isn\'t tied to its stop');
		for (const o of stops.values()) if (o !== s && (shape.lead >= 0 || o.open)) { if (away(m, o) <= away(m, s)) say(`is nearer ${o.id}`); if (through({ x: o.x - 3, y: o.y - 3, w: 6, h: 6 }, thread, 1)) say(`has its thread over ${o.id}`); }
	}
	return said;
}

/** On the whole map there's only that line, in the bottom right corner: how wide and tall it is. */
const CORNER: Record<string, [number, number]> = { '568 x 260': [102, 27], '667 x 290': [102, 27], '852 x 393': [119, 34], '1180 x 820': [146, 41], '1440 x 900': [153, 46] };
/** Trouble along the whole line goes there instead, and stays there up close. */
const SLIP: Record<string, [number, number]> = { '568 x 260': [182, 45], '667 x 290': [182, 45], '852 x 393': [192, 51], '1180 x 820': [236, 60], '1440 x 900': [236, 67] };

describe.each(SCREENS)('the map at %s', (name, on) => {
	const [live, timetable] = BOARDS[name]!, corners = [CORNER[name]!, SLIP[name]!].map(([across, tall]): Box => { const w = across / on.dot + 5, h = tall / on.dot + 5; return { x: on.width - on.right - w, y: on.height - on.bottom - h, w, h }; });
	test('names are never under 13 pixels', () => expect(lettering(on)).toBeGreaterThanOrEqual(13));
	test.each([['live', live], ['on the timetable', timetable]] as const)('up close, every station is there with a name you can read, %s', (_, board) => {
		const { layout, foot } = upClose(on, {}, board);
		expect([...layout.stops.keys()]).toEqual(ids);
		expect(layout.names.map((n) => n.id)).toEqual(ids);
		for (const s of layout.stops.values()) expect(inside({ x: s.x - 7, y: s.y - 7, w: 14, h: 14 }, on), s.id).toBe(true);
		expect(tangles(layout, on, foot)).toEqual([]);
		expect(layout.shape.reach).toBe(0);
	});
	test('that\'s so wherever home, the camp and the trouble are', () => {
		for (const [i, station] of ids.entries()) for (const camp of [null, ids[(i + 1) % ids.length]!]) for (const trouble of [[], ...(camp && station === home.station ? [[camp]] : []), ...(!camp || station === home.station ? [[ids[(i + 2) % ids.length]!]] : [])]) {
			const { layout, foot } = upClose(on, { home: station, camp, trouble: troubles(...trouble), lit: new Set(ids) }, timetable);
			expect(tangles(layout, on, foot), `home at ${station}, trouble at ${trouble}`).toEqual([]);
			for (const m of layout.marks) expect(inside(m, on), `the ${m.kind} at ${m.station}`).toBe(true);
		}
	});
	test('all of it fits, with only the names that matter', () => {
		for (const station of ids) {
			const layout = atWhole(on, { home: station });
			expect(layout.stops.size).toBe(map.names.size);
			for (const s of layout.stops.values()) expect(inside({ x: s.x - 3, y: s.y - 3, w: 6, h: 6 }, on), s.id).toBe(true);
			expect(layout.names[0]!.id).toBe(station);
			expect(layout.names.length).toBeLessThanOrEqual(3);
			expect(tangles(layout, on), `home at ${station}`).toEqual([]);
		}
		expect(atWhole(on).names.map((n) => n.id).sort()).toEqual([home.station, ids[0]!, ids.at(-1)!].sort());
	});
	test('nothing\'s behind what\'s in the bottom corner, whether that\'s the timetable or trouble along the line', () => {
		for (const corner of corners) for (const { stops, names, marks } of [atWhole(on), ...(corner === corners[1] ? [upClose(on, {}, live).layout] : [])]) {
			for (const s of stops.values()) expect(touch(corner, { x: s.x - 3, y: s.y - 3, w: 6, h: 6 }), s.id).toBe(false);
			for (const b of [...names, ...marks]) expect(touch(corner, b)).toBe(false);
		}
	});
	test('the names have some room at the right', () => {
		for (const board of [live, timetable]) for (const n of upClose(on, {}, board).layout.names) expect(on.width - on.right - n.x - n.w, n.id).toBeGreaterThan(5);
	});
	test('every station\'s sign fits its card, and the screen', () => {
		const wide = signs(on);
		for (const board of [live, timetable]) {
			const { layout } = upClose(on, {}, board), room = beside(layout, on);
			for (const id of ids) {
				const name = map.names.get(id)!, lines = sign(name, room, wide);
				expect(lines.join(' ')).toBe(name);
				for (const line of lines) expect(wide(line) + 16, `${line} of ${name}`).toBeLessThanOrEqual(room);
			}
		}
		for (const s of atWhole(on).stops.values()) {
			const name = map.names.get(s.id)!, at = held(s, name, on, wide, [corner(on)]), half = wide(name) / 2 + 8, tall = signing(on) / on.dot + 9;
			expect(at.x - half >= on.left && at.x + half <= on.width - on.right && at.y > 12 && at.y < on.height - 12, name).toBe(true);
			expect(touch({ x: at.x - half, y: at.y - tall / 2, w: half * 2, h: tall }, corner(on)), `${name} is behind the button`).toBe(false);
		}
	});
	test('a sign for trouble hangs by its own station, in plain sight, wherever that is', () => {
		const ridden = (l: Layout) => (n: number) => (l.shape.lead < 0 ? !!map.runs[n]!.open : n === l.shape.lead), next = (i: number) => [ids[i - 1], ids[i + 1]].filter((id) => id !== undefined);
		for (const [i, id] of ids.entries()) for (const station of new Set([home.station, ...next(i)].filter((h) => h !== id))) for (const camp of new Set([null, id, ...next(i)].filter((c) => c !== station))) for (const lit of [[station], ids]) {
			const change = { home: station, camp, trouble: troubles(id), lit: new Set(lit) }, far = atWhole(on, change), { layout } = upClose(on, change, live), said = hidden(layout, on, ridden(layout), [corner(on)]);
			expect(hidden(far, on, ridden(far), [corner(on)]), `home at ${station}, camp at ${camp}`).toEqual([]);
			// Up close on a phone the stops are close together. With the tent next door it can only be on a longer thread, and with home next door it might have to touch something.
			expect(said.filter((s) => (station !== home.station ? s.endsWith('off the edge') : !camp || !s.includes('is nearer'))), `home at ${station}, camp at ${camp}`).toEqual([]);
		}
	});
	test('so do several at once', () => {
		for (const some of [ids.filter((id) => id !== home.station), ids.filter((id, i) => i % 2 && id !== home.station)]) for (const layout of [atWhole(on, { trouble: troubles(...some) }), upClose(on, { trouble: troubles(...some) }, live).layout]) {
			const signs = layout.marks.filter((m) => m.kind === 'trouble');
			expect(signs.map((m) => m.station)).toEqual(some);
			for (const m of signs) { expect(inside(m, on), m.station).toBe(true); expect(m.rows).toBe(art.things['alert-signs']!.frames[troubles(...some).get(m.station)!]!.rows); }
			if (some.length < 7) for (const [a, b] of pairs(layout.marks)) expect(touch(a, b), `${a.station} and ${b.station}`).toBe(false);
		}
	});
	test('two drawings fit too', () => {
		const pinned: Record<string, Note> = { 'one-place': { station: ids[3]!, text: 'Bring a hat.' }, 'another-place': { station: ids[5]!, text: 'Hold the rail.' } }, drawing = (w: number, h: number) => ({ notes: {}, frames: { whole: { notes: {}, rows: Array.from({ length: h }, () => 'k'.repeat(w)) } } });
		const { layout, foot } = upClose(on, { lit: new Set(ids) }, timetable, system(drawn, rideable, pinned), 0, { ...art, notes: { 'one-place': drawing(20, 20), 'another-place': drawing(26, 12) } });
		expect(layout.notes.map((n) => n.station)).toEqual([ids[3], ids[5]]);
		expect(tangles(layout, on, foot)).toEqual([]);
	});
});

/** Every folder there is, and another line's: the one it has, or one made up from the map. */
const opened = (id: string): Map<string, LineFolder> => {
	const from = Object.values(drawn).find((d) => d.id === id)!, folder = lines.get(LINE)!, known = map.runs.find((r) => r.line === from)!.stations;
	return new Map([...lines, [id, lines.get(id) ?? { ...folder, line: { ...folder.line, id, name: `${id} Line`, stations: known }, stations: Object.fromEntries(known.map((s) => [s.id, folder.stations[ids[0]!]!])) }]]);
};
describe('a line somebody adds', () => {
	const others = Object.values(drawn).filter((d) => d.id !== LINE), rooms = Object.values(fightContent.rooms).filter((r) => r.kind === 'home' && !r.hidden).map((r) => r.line!);
	test('you can ride the line home is on, and any that home has a room for', () => expect([...rideable.keys()].sort()).toEqual([...new Set([LINE, ...rooms])].sort()));
	test.each(others.map((d) => [d.id]))('with only its folder there, the %s line looks as it does without one', (id) => {
		const world = { ...published, lines: opened(id) };
		expect(mapOf(world)).toEqual(map);
		expect(checkMap(drawn, ridden(world), notes, ground)).toEqual([]);
	});
	test.each(others.map((d) => [d.id]))('once you can ride it, the %s line opens up close with nothing but its folder', (id) => {
		const all = opened(id), open = new Map([LINE, id].map((l) => [l, all.get(l)!])), bigger = system(drawn, open, {}, ground, all), run = bigger.runs.find((r) => r.line.id === id)!;
		expect(checkMap(drawn, open, notes, ground, all)).toEqual([]);
		for (const [name, on] of SCREENS) {
			const seen = new Set<string>(), { layout: { shape: { reach } } } = upClose(on, { up: id }, 47, bigger);
			for (let slide = 0; ; slide += 40) {
				const { layout, foot } = upClose(on, { up: id }, 47, bigger, slide), whole = layout.names.filter((n) => inside(n, on));
				for (const n of whole) seen.add(n.id);
				expect(tangles({ ...layout, names: whole, shape: { ...layout.shape, runs: layout.shape.runs.map((r, i) => (i === layout.shape.lead ? r : { points: [], stops: [] })) } }, on, foot), `${id} at ${name}`).toEqual([]);
				if (slide >= reach) break;
			}
			// Where it forks, the other way's are up too. With more ways than two they'd be on top of each other, so the next test only asks it of a line with two.
			expect([...seen].filter((s) => !bigger.runs.some((r) => r.line.id === id && r.stations.some((o) => o.id === s))), name).toEqual([]);
			expect([...seen], name).toEqual(expect.arrayContaining(run.stations.map((s) => s.id)));
		}
	});
	test.each(others.filter((d) => d.runs.length > 1).map((d) => [d.id]))('up close, each way along the %s line has every stop\'s name along it, and the rest of the line leaves it where it forks', (id) => {
		const all = opened(id), open = new Map([LINE, id].map((l) => [l, all.get(l)!])), bigger = system(drawn, open, {}, ground, all);
		for (const [lead, run] of bigger.runs.entries()) if (run.line.id === id) for (const [name, on] of SCREENS) {
			const show = showing({ up: id }), type = letters(on), foot = on.height - on.bottom - 47 / on.dot - 4, seen = new Set<string>();
			for (let slide = 0, reach = 0; slide < reach + 40; slide += 40) {
				const shape = close(bigger, on, id, type, show.home, foot, slide, show.trouble, lead), { names } = arrange(bigger, on, shape, show, type, art);
				reach = shape.reach;
				expect(shape.lead).toBe(lead);
				for (const n of names) if (inside(n, on)) seen.add(n.id);
				// Where both stop is in one place, and where only the other does is somewhere else.
				const spot = (r: number, stop: string) => { const { points, stops } = shape.runs[r]!, i = bigger.runs[r]!.stations.findIndex((s) => s.id === stop); return i < 0 || !stops.length ? null : points[stops[i]!]!; };
				for (const [r, other] of bigger.runs.entries()) if (r !== lead && other.line.id === id) for (const s of other.stations) { const [its, mine] = [spot(r, s.id), spot(lead, s.id)]; if (its && mine) expect(its.map(Math.round), `${s.name} at ${name}`).toEqual(mine.map(Math.round)); }
			}
			for (const s of run.stations) expect(seen, `${s.name} at ${name}`).toContain(s.id);
		}
	});
	test.each(others.filter((d) => d.runs.length === 2).map((d) => [d.id]))('up close, every stop on both ways along the %s line has its name, clear of everything, whichever way is up', (id) => {
		const all = opened(id), open = new Map([LINE, id].map((l) => [l, all.get(l)!])), bigger = system(drawn, open, {}, ground, all), own = (n: number) => bigger.runs[n]!.line.id === id, every = [...new Set(bigger.runs.filter((_, n) => own(n)).flatMap((r) => r.stations.map((s) => s.id)))];
		for (const lead of bigger.runs.keys()) if (own(lead)) for (const [name, on] of SCREENS) {
			const show = showing({ up: id }), type = letters(on), foot = on.height - on.bottom - 47 / on.dot - 4, seen = new Set<string>();
			for (let slide = 0, reach = 0; slide < reach + 40; slide += 40) {
				const layout = arrange(bigger, on, close(bigger, on, id, type, show.home, foot, slide, show.trouble, lead), show, type, art), names = layout.names.filter((n) => inside(n, on));
				reach = layout.shape.reach;
				for (const n of names) seen.add(n.id);
				expect(tangles({ ...layout, names, shape: { ...layout.shape, runs: layout.shape.runs.map((r, n) => (own(n) ? r : { points: [], stops: [] })) } }, on, foot), `${id} at ${name}, ${slide} along`).toEqual([]);
				// The button's at the top left.
				for (const n of names) expect(n.y, `${n.id} at ${name}`).toBeGreaterThan(on.top + 30);
			}
			expect([...seen].sort(), name).toEqual(every.toSorted());
		}
	});
	test('with every line that home has a room for open at once, their ends are named, and trouble anywhere on them hangs in plain sight', () => {
		const all = mapOf(published, [...rideable.keys()]), open = all.runs.filter((r) => r.open), stops = [...new Set(open.flatMap((r) => r.stations.map((s) => s.id)))], ends = open.flatMap((r) => [r.stations[0]!.id, r.stations.at(-1)!.id]), ridden = (n: number) => !!all.runs[n]!.open;
		expect(open.map((r) => r.line.id).sort()).toEqual([...rideable.keys()].sort());
		for (const [name, on] of SCREENS) {
			const type = letters(on), at = (trouble: string[]) => arrange(all, on, whole(all, on), showing({ trouble: troubles(...trouble), lit: new Set(stops) }), type, art, [corner(on)]);
			// One that would be on something else is left off, and there's only room for that at Forest Hills on a big screen.
			const names = at([]).names.map((n) => n.id);
			expect([home.station, ...ends], name).toEqual(expect.arrayContaining(names));
			expect(names.length, name).toBeGreaterThanOrEqual(ends.length + +(on.height * on.dot > 400));
			// On the smallest phone the stops past Back Bay are so close that a sign can only be tied to its own by the thread.
			const said = stops.filter((id) => id !== home.station).flatMap((id) => hidden(at([id]), on, ridden, [corner(on)]));
			expect(on.width > 568 ? said : said.filter((s) => !s.includes('is nearer')), name).toEqual([]);
		}
	});
	test('up close, no other line runs through a name on one of hers, or along behind it', () => {
		const all = mapOf(published, [...rideable.keys()]);
		for (const id of rideable.keys()) for (const [name, on] of SCREENS) for (let slide = 0, reach = 0; slide <= reach; slide += 40) {
			const { layout, foot } = upClose(on, { up: id }, 47, all, slide), { shape } = layout, own = shape.runs[shape.lead]!, stops = new Map(own.stops.map((p, i) => [all.runs[shape.lead]!.stations[i]!.id, own.points[p]!]));
			reach = shape.reach;
			expect(tangles({ ...layout, names: layout.names.filter((n) => inside(n, on)) }, on, foot), `${id} at ${name}, ${slide} along`).toEqual([]);
			// The next stop on another line is off to one side, unless they share that one too.
			for (const [n, run] of shape.runs.entries()) if (n !== shape.lead) for (const [i, { id: at }] of all.runs[n]!.stations.entries()) if (stops.has(at)) for (const next of [i - 1, i + 1]) {
				const to = all.runs[n]!.stations[next];
				if (to && !stops.has(to.id)) expect(Math.abs(run.points[run.stops[next]!]![1] - stops.get(at)![1]), `${all.runs[n]!.route} from ${at} to ${to.name}, with ${id} up`).toBeGreaterThan(5);
			}
		}
	});
	test('where two of them meet, a tap brings up the one she\'s on', () => {
		const all = mapOf(published, [...rideable.keys()]), up = (here: string | null, id = home.station) => { const m = new WallMap(all, home.station); m.open(all, here); m.choose(id); return m.up; };
		for (const id of rideable.keys()) { expect(up(id)).toBe(id); for (const other of rideable.keys()) expect(up(id, all.runs.find((r) => r.line.id === other)!.stations[0]!.id)).toBe(other); }
		expect(rideable.has(up(null)!)).toBe(true);
	});
	test('one with no drawing gets a sentence', () => {
		const { blue: _, ...rest } = drawn;
		expect(checkMap(rest, rideable, notes, ground).join()).toContain(`the ${lines.get(LINE)!.line.name} needs a file in content/map/lines`);
	});
	test('none of the map\'s code names a line or a station', () => {
		const names = [...map.names.values(), ...Object.values(drawn).map((d) => d.id)].filter((n) => n.length > 3), files = [...readdirSync('src/map').map((f) => `src/map/${f}`), 'src/content/map.ts', 'src/play/WallMap.svelte', 'src/play/wall-map.svelte.ts'];
		for (const file of files) {
			const code = readFileSync(file, 'utf8');
			expect(code, file).not.toMatch(/['"]place-/);
			for (const n of names) expect(new RegExp(`['"\`]${n}['"\`]`).test(code), `${file} names ${n}`).toBe(false);
		}
	});
});

describe('the map\'s files', () => {
	const broken = (change: (d: Record<string, DrawnLine>, n: Record<string, Note>) => void) => { const d = structuredClone(drawn), n: Record<string, Note> = {}; change(d, n); return checkMap(d, rideable, n, ground).join('\n'); };
	test.each<[string, (d: Record<string, DrawnLine>, n: Record<string, Note>) => void, RegExp]>([
		['a note for a station that isn\'t there', (_, n) => { n.boots = { station: 'place-nowhere', text: 'Bring boots.' }; }, /notes\/boots: "place-nowhere" isn't a station/],
		['a note on a line you can\'t ride', (d, n) => { n.boots = { station: Object.keys(Object.values(d).find((l) => l.stations)!.stations!)[1]!, text: 'Bring boots.' }; }, /isn't a station on a line you can ride/],
		['a note with nothing to say', (_, n) => { n.boots = { station: ids[3]!, text: '' }; }, /notes\/boots: text should be some text/],
		['too many notes', (_, n) => { for (const i of [2, 3, 4]) n[`n${i}`] = { station: ids[i]!, text: 'Look.' }; }, /more than 2 notes/],
		['a station out of order', (d) => { d.orange!.runs[0]!.path.reverse(); }, /start at its first station[^]*out of order/],
		['a station nobody\'s named', (d) => { delete d.red!.stations![d.red!.runs[0]!.stops![1]!]; }, /needs its name and platforms/],
		['lines that don\'t meet', (d) => { for (const b of d.orange!.runs[0]!.path) b[0] += 30; }, /don't meet/],
		['a shared station with no place of its own', (d) => { const p = d.orange!.runs[0]!.path; p.splice(p.findIndex((b) => b[2] === home.station), 1); }, /is on two lines, so Orange's path has to say where it is/],
		['a line that isn\'t like its folder', (d) => { d.blue!.runs[0]!.stops = ids.slice(1); }, /same stations as the Blue Line's folder/],
		['a shared station by another name', (d) => { d.red!.stations!['place-dwnxg']!.name = 'Slate'; }, /"(Slate|Downtown Crossing)" is (Slate|Downtown Crossing) on another line/],
		['something nothing reads', (d) => { (d.blue as unknown as Record<string, number>).size = 3; }, /nothing reads "size"/]
	])('the check catches %s', (_, change, expected) => expect(broken(change)).toMatch(expected));
	test('every station is called what the MBTA calls it', () => {
		const names: Record<string, string> = official.stations;
		for (const { line, stations } of map.runs) for (const s of stations) expect(`${line.id}: ${s.name}`, s.id).toBe(`${line.id}: ${names[s.id]}`);
		expect([...map.names.keys()].sort()).toEqual(Object.keys(names).sort());
	});
	test('a note needs its drawing', () => expect(checkArt(art, fightContent, ['boots']).join()).toContain('There\'s no art/notes/boots.txt'));
	test('the ones there are have theirs', () => expect(checkArt(art, fightContent, Object.keys(notes))).toEqual([]));
});

describe('what it shows', () => {
	const on = SCREENS[0]![1], marksAt = (kind: string, layout: Layout) => layout.marks.filter((m) => m.kind === kind).map((m) => m.station);
	test('home, the camp and trouble are where they\'re said to be, and nowhere else', () => {
		for (const show of [(c: Partial<Showing>) => atWhole(on, c), (c: Partial<Showing>) => upClose(on, c).layout]) {
			expect(show({}).marks.map((m) => [m.kind, m.station])).toEqual([['home', home.station]]);
			const layout = show({ camp: ids[4]!, trouble: troubles(ids[6]!, home.station) });
			expect(marksAt('camp', layout)).toEqual([ids[4]]);
			expect(marksAt('trouble', layout).sort()).toEqual([ids[6]!, home.station].sort());
		}
	});
	test('trouble is only ever at a station a real alert names, and never about a person', () => {
		const { line } = lines.get(LINE)!, raw = (alerts as unknown as { data: RawAlert[] }).data, about = (a: RawAlert) => new Set((a.attributes.informed_entity ?? []).map((e) => e.stop)), shown = raw.map((a) => [a, troubled(line, [liveAlert(line, a) ?? []].flat())] as const);
		expect(shown.some(([, at]) => at.size)).toBe(true);
		// With the sign the notice has.
		expect(new Set(shown.flatMap(([, at]) => [...at.values()]))).toEqual(new Set(['lift']));
		for (const [a, at] of shown) for (const id of at.keys()) { const { platforms } = stations.find((s) => s.id === id)!; expect([id, ...platforms].some((p) => about(a).has(p)), `${a.id} at ${id}`).toBe(true); }
		const [named] = shown.find(([, at]) => at.size)!, change = (more: Partial<RawAlert['attributes']>): RawAlert => ({ ...named, attributes: { ...named.attributes, ...more } });
		expect(troubled(line, [liveAlert(line, change({ header: 'Delays due to a medical emergency' })) ?? []].flat())).toEqual(new Map());
		expect(troubled(line, [liveAlert(line, change({ cause: 'POLICE_ACTIVITY' })) ?? []].flat())).toEqual(new Map());
		// One about the whole line is somewhere on it, but nobody says where.
		expect(liveAlert(line, change({ cause: 'SIGNAL_PROBLEM', effect: 'DELAY', informed_entity: [{ route: LINE }] }))).toMatchObject({ stations: [] });
		expect(troubled(line, [liveAlert(line, change({ cause: 'SIGNAL_PROBLEM', effect: 'DELAY', informed_entity: [{ route: LINE }] })) ?? []].flat())).toEqual(new Map());
		expect(troubled(line, [])).toEqual(new Map());
	});
	test('it changes in jumps, or all at once with nothing flickering for someone who\'s asked for less movement', () => {
		const view = new WallMap(map, home.station), lit = new Set([ids[3]!]), jumps = () => new Set(Array.from({ length: 60 }, (_, i) => view.turned(i * 10)));
		expect(jumps().size).toBeGreaterThan(5);
		expect(view.turned(0)).toBe(0);
		expect(view.turned(1000)).toBeNull();
		expect(view.flickers(lit, troubles(ids[3]!))).toBe(true);
		expect(view.flickers(lit, troubles(ids[4]!))).toBe(false);
		view.calm = true;
		expect([...jumps()]).toEqual([null]);
		expect(view.flickers(lit, troubles(ids[3]!))).toBe(false);
	});
	test('a card says one thing: trouble, then a note, then a fact, and only the name of a dark one', () => {
		const id = ids[3]!, fact = lines.get(LINE)!.stations[id]!.note, trouble = 'Elevator 890 is occupied.', noted = system(drawn, rideable, { boots: { station: id, text: 'Bring boots.' } });
		expect(says({ system: noted, id, lit: true, trouble })).toBe(trouble);
		expect(says({ system: noted, id, lit: true, trouble: '' })).toBe('Bring boots.');
		expect(says({ system: map, id, lit: true, trouble: '' })).toBe(fact);
		expect(says({ system: map, id, lit: false, trouble: '' })).toBe('');
		expect(says({ system: map, id: map.runs[0]!.stations[1]!.id, lit: true, trouble: '' })).toBe('');
	});
	test('the tent stands out from a lit wall', () => {
		const light = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
		const counts = new Map<string, number>(), wall = light('#e3e6df');
		for (const l of art.map.camp!.frames.whole!.rows.join('').replace(/[.k]/g, '')) counts.set(l, (counts.get(l) ?? 0) + 1);
		const canvas = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([l]) => l);
		for (const l of canvas) expect((wall + 0.05) / (light(art.palette[l]!) + 0.05), l).toBeGreaterThan(3);
	});
	test('it paints at every size, and halfway between', () => {
		for (const [, on] of SCREENS) {
			const show = showing({ lit: new Set(ids.slice(1, 7)), camp: ids[4]!, trouble: troubles(ids[6]!) }), look = { ...show, trains: [{ run: 0, at: 1.5, direction: 1 as const }, { run: map.runs.length - 1, at: 3, direction: 0 as const }], picked: ids[3]!, reading: true, flicker: false, moving: false };
			const far = atWhole(on, show), near = upClose(on, { ...show, up: LINE }).layout, between = arrange(map, on, turning(far.shape, near.shape, 0.5), show, letters(on), art);
			for (const [layout, up, moving] of [[far, null, false], [near, LINE, false], [between, LINE, true]] as const) {
				const p = paint(map, on, layout, { ...look, up, moving }, art.palette);
				expect(p.color.every((c) => c > 0)).toBe(true);
				expect(new Set(p.light)).toEqual(new Set([0, 1, 2]));
			}
		}
	});
	test('the light behind a name ends before the next one, with an edge to it', () => {
		const every = mapOf(published, [...rideable.keys()]);
		let seen = 0;
		for (const [line, { line: { stations } }] of rideable) {
			for (const [, on] of SCREENS) for (let i = 0; i + 1 < stations.length; i++) {
				const show = showing({ up: line, lit: new Set([home.station, stations[i]!.id]) }), { reach } = upClose(on, show, 47, every).layout.shape, { layout } = upClose(on, show, 47, every, reach * i / stations.length), p = paint(every, on, layout, { ...show, trains: [], picked: null, reading: false, flicker: false, moving: false }, art.palette);
				for (const [n, next] of layout.names.flatMap((n, i, names) => { const o = names[i + 1]; return o && n.lit !== o.lit && n.side !== 'right' && o.side !== 'right' && Math.abs(n.y - o.y) < 2 ? [[n, o] as const] : []; })) {
					const y = Math.round(n.y + 3), levels = [...p.light.slice(y * on.width + Math.max(0, Math.round(n.x)), y * on.width + Math.min(on.width, Math.round(next.x + next.w)))], steps = levels.filter((l, i) => l !== levels[i - 1]);
					if (steps.length > 1) seen++;
					expect(steps.every((l, i) => !i || Math.abs(l - steps[i - 1]!) === 1), `${n.lines} and ${next.lines}, ${on.width} wide: ${steps}`).toBe(true);
				}
			}
		}
		expect(seen).toBeGreaterThan(100);
	});
	test('home alone is a small pool of light', () => {
		const p = paint(map, on, atWhole(on), { ...showing(), trains: [], picked: null, reading: false, flicker: false, moving: false }, art.palette), lit = p.light.filter((l) => l === 2).length / p.light.length;
		expect(lit).toBeGreaterThan(0.01);
		expect(lit).toBeLessThan(0.05);
	});
	test('a train goes round every corner', () => {
		const { runs } = whole(map, on);
		for (const [i, run] of runs.entries()) for (let at = 0, before = along(run, 0); at <= run.stops.length - 1; at += 0.05) {
			const now = along(run, at);
			expect(Math.hypot(now.x - before.x, now.y - before.y), map.runs[i]!.route).toBeLessThan(6);
			before = now;
		}
	});
});

describe('getting around', () => {
	const on = SCREENS[0]![1];
	test('the arrows reach every stop on a line, and every station on the map', () => {
		for (const [layout, count] of [[upClose(on).layout, ids.length], [atWhole(on), map.names.size]] as const) {
			const reached = new Set([home.station]);
			for (const id of reached) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const to = toward(map, layout, id, dx, dy); if (to) reached.add(to); }
			expect([...map.names.keys()].filter((id) => !reached.has(id) && layout.stops.has(id))).toEqual([]);
			expect(reached.size).toBe(count);
		}
	});
	test('touching a stop or its name means that stop', () => {
		for (const [, on] of SCREENS) {
			const { layout } = upClose(on);
			for (const s of layout.stops.values()) expect(touched(layout, s.x, s.y)).toBe(s.id);
			for (const n of layout.names) expect(touched(layout, n.x + n.w / 2, n.y + n.h / 2)).toBe(n.id);
			for (const s of atWhole(on).stops.values()) if (s.open) expect(touched(atWhole(on), s.x, s.y)).toBe(s.id);
			// Its sign means it too, all of it, and doesn't get in the way of any other.
			for (const id of ids.filter((id) => id !== home.station)) for (const layout of [atWhole(on, { trouble: troubles(id) }), upClose(on, { trouble: troubles(id) }).layout]) {
				const { x, y, w, h } = layout.marks.find((m) => m.kind === 'trouble')!;
				for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]] as const) expect(touched(layout, x + w * i, y + h * j)).toBe(id);
				for (const s of layout.stops.values()) if (s.open) expect(touched(layout, s.x, s.y)).toBe(s.id);
			}
		}
	});
	test('picking a stop brings its line up close, and back steps out once', () => {
		const view = new WallMap(map, home.station), closed = map.runs.find((r) => !r.open)!.stations.find((s) => !ids.includes(s.id))!.id;
		view.choose(closed);
		expect(view).toMatchObject({ up: null, over: closed });
		view.choose(ids[3]!);
		expect(view).toMatchObject({ up: LINE, reading: false, picked: ids[3] });
		view.choose(ids[3]!);
		expect(view.reading).toBe(true);
		view.choose(ids[4]!);
		expect(view).toMatchObject({ reading: true, picked: ids[4] });
		view.push(upClose(on).layout, 1, 0);
		expect(view).toMatchObject({ reading: true, picked: ids[5] });
		view.choose(ids[5]!);
		expect(view.reading).toBe(false);
		expect(view.back()).toBe(true);
		expect(view).toMatchObject({ up: null, reading: false });
		expect(view.back()).toBe(false);
		view.show(LINE, ids[6]!);
		expect(view).toMatchObject({ up: LINE, picked: ids[6], reading: true });
	});
});

describe('every train on the subway', () => {
	const routes = map.runs.map((r) => ({ id: r.route, stations: r.stations })), answer = vehicles as unknown as Parameters<typeof readSpots>[1], spots = readSpots(routes, answer);
	test('each one in the recording is on its own route', () => {
		const said = (rows: string[]) => Object.fromEntries([...new Set(rows)].sort().map((r) => [r, rows.filter((x) => x === r).length]));
		const placed = vehicles.data.filter((v) => v.relationships.stop.data);
		expect(placed.length).toBeGreaterThan(50);
		expect(said(spots.map((s) => routes[s.route]!.id))).toEqual(said(placed.map((v) => v.relationships.route.data.id)));
		for (const s of spots) expect(s.at >= 0 && s.at <= routes[s.route]!.stations.length - 1).toBe(true);
	});
	test('one that\'s stopped is at its station, and one on the way is short of it', () => {
		const row = (stop: string, status: string, direction: 0 | 1) => ({ data: [{ id: 'x', attributes: { current_status: status, direction_id: direction }, relationships: { route: { data: { id: LINE } }, stop: { data: { id: stop } } } }] }), on = (r: ReturnType<typeof row>) => readSpots(routes, r)[0]!.at;
		expect(on(row(stations[4]!.platforms[0]!, 'STOPPED_AT', 1))).toBe(4);
		expect(on(row(stations[4]!.platforms[0]!, 'IN_TRANSIT_TO', 1))).toBe(3.5);
		expect(on(row(stations[4]!.platforms[0]!, 'IN_TRANSIT_TO', 0))).toBe(4.5);
		expect(on(row(stations[0]!.platforms[0]!, 'IN_TRANSIT_TO', 1))).toBe(0);
	});
	test('where branches meet, a train is on the one its platform is for', () => {
		const branches = map.runs.filter((r) => r.line.runs.some((run) => run.platforms));
		expect(branches.length).toBeGreaterThan(1);
		for (const run of branches) for (const [station, platforms] of Object.entries(run.line.runs.find((r) => r.path === run.path)!.platforms!)) for (const id of platforms) {
			const [spot] = readSpots(routes, { data: [{ id: 'x', attributes: { current_status: 'IN_TRANSIT_TO', direction_id: 1 }, relationships: { route: { data: { id: run.route } }, stop: { data: { id } } } }] });
			expect(map.runs[spot!.route]).toBe(run);
			expect(spot!.at).toBe(run.stations.findIndex((s) => s.id === station) - 0.5);
		}
	});
});
