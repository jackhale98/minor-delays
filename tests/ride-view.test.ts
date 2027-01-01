import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { checkArt } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { compose, type Kit, type Layout, plainOf } from '../src/art/places.ts';
import { lookOf, shown } from '../src/art/ride.ts';
import { passing } from '../src/art/views.ts';
import { fightContent } from '../src/content/index.ts';
import { type Meeting, Ride } from '../src/drawing/ride.ts';
import { Passing } from '../src/drawing/rooms.ts';
import { power, Route, stopping } from '../src/drawing/route.ts';
import { Scene } from '../src/drawing/scene.ts';
import { Trains } from '../src/drawing/trains.ts';
import { fit } from '../src/drawing/view.ts';
import { roomOf } from '../src/rules/cars.ts';
import { enter, STEP } from '../src/rules/fight.ts';
import type { Shift } from '../src/rules/shift.ts';
import { placeAt } from '../src/rules/track.ts';
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import { board, f, line, places, RIVET, start, stations, STILL, where } from './rules.ts';

/** What rides the trains, from content/keeps/. */
const riders = Object.keys(fightContent.keeps).filter((id) => fightContent.keeps[id]!.rides && !fightContent.keeps[id]!.hidden);
const { loads } = fightContent.shifts, SEAT = Object.keys(loads).find((id) => loads[id]!.lit === 'sit')!, inside = art.rides['blue-car']!, outside = art.views['blue-car']!, fleet = fightContent.fleets.Blue!, END = stations.length - 1;
/** Real cars, as the feed had them. */
const real = vehicles.data.filter((v) => v.relationships.route.data.id === 'Blue').map((v) => v.attributes.carriages.map((c) => c.label));
/** On a quiet train at `from`, with the next few stations lit. */
function sit(from: number, direction: 0 | 1, ahead: number, more: { to?: number; home?: number; kind?: string; cars?: string[] } = {}): Shift {
	const way = direction ? 1 : -1, lit = Array.from({ length: ahead + 1 }, (_, i) => stations[from + i * way]!), home = more.home ?? from, s = start(RIVET, { home: stations[home]!, lit: [...new Set([...lit, stations[home]!])], kind: more.kind ?? 'day' });
	s.run.at = where(from);
	board(s, { load: SEAT, direction, to: stations[more.to ?? (direction ? END : 0)]!, cars: more.cars ?? real[0]! });
	return s;
}
/** Every start, both ways, with every number of lit stations ahead. */
const all = stations.flatMap((_, from) => ([0, 1] as const).flatMap((direction) => Array.from({ length: direction ? END - from : from }, (_, i) => [from, direction, i + 1] as const)));
/** Rides to the end, and says what's outside her window after each step. */
function along(s: Shift, each: (route: Route, t: number) => void = () => {}): Route {
	const route = new Route(s.run), { fight } = s.run;
	for (let i = 0; i < 60 * 40 && s.run.fight === fight && s.run.phase === 'fight' && !fight!.over; i++) { s.step(STILL); route.step(s.run, STEP); each(route, f(s).time); }
	expect(fight!.over).toBe('arrived');
	return route;
}

describe('where everything is on a quiet ride', () => {
	test('the platform outside is the one the rules say she\'s passing, wherever she got on', () => {
		for (const [from, direction, ahead] of all) {
			const s = sit(from, direction, ahead), seen: string[] = [], label = `${stations[from]} ${direction} ${ahead}`;
			expect(f(s).calm, label).toBe(true);
			const { going } = s.run;
			along(s, ({ beside }) => {
				if (!beside || beside.station === stations[from]) return;
				if (beside.station !== seen.at(-1)) seen.push(beside.station);
				// The step the ride ends on isn't passing anything.
				if (s.passing) expect(s.passing.station, label).toBe(beside.station);
			});
			expect(seen, label).toEqual(going);
		}
	});
	test('it comes to rest at the last one, or goes on past it into the dark', () => {
		for (const [from, direction, ahead] of all) {
			const s = sit(from, direction, ahead), label = `${stations[from]} ${direction} ${ahead}`, stops = stopping(s.run), last = s.run.going.at(-1)!, route = along(s), end = route.platforms.at(-1)!;
			expect(stops, label).toBe(last === stations[direction ? END : 0]);
			if (stops) { expect(route.dark, label).toBeNull(); expect(Math.abs(route.gone - end.x), label).toBeLessThan(12); expect(route.speed, label).toBeLessThan(20); }
			else { expect(route.dark, label).toBeGreaterThan(0.9); expect(route.gone, label).toBeGreaterThan(end.x + end.half); }
		}
	});
	test('home and this train\'s last stop are stops, though there\'s more line after them', () => {
		for (const more of [{ home: 6 }, { to: 6 }]) { const s = sit(3, 1, 3, more), route = along(s); expect(route.deadFrom).toBeNull(); expect(route.beside?.station).toBe(stations[6]); }
	});
	test('asked at any time that it can be, it stops at that station', () => {
		for (const [from, direction, ahead] of [[1, 1, 4], [8, 0, 6], [5, 1, 1], [3, 1, 2]] as const) for (let at = 0.2; at < 30; at += 0.35) {
			const s = sit(from, direction, ahead), { length } = f(s);
			if (at >= length) break;
			let asked = '', was = 0, left = 0;
			const route = along(s, (r, t) => {
				if (!asked && t >= at) { asked = r.late || s.passing?.stops ? 'too late' : s.passing!.station; if (asked !== 'too late') { s.request(); left = f(s).left; } }
				// It never throws anybody out of their seat.
				expect(Math.abs(r.speed - was)).toBeLessThanOrEqual(500 * STEP + 1e-6);
				was = r.speed;
			});
			if (asked === 'too late') continue;
			// Asked at the very last moment, its end is still in the glass.
			const stop = route.platforms.find((p) => p.station === asked)!;
			expect([at, asked, Math.abs(route.gone - stop.x) < stop.half + 20]).toEqual([at, asked, true]);
			expect(route.dark).toBeNull();
			// It takes half a second to pull up from full speed.
			if (left > 0.6) expect([at, route.speed < 20]).toEqual([at, true]);
		}
	});
	test('it\'s in the air where the real line is', () => {
		const airport = stations.indexOf('place-aport'), out = new Route(sit(1, 1, 6).run), back = new Route(sit(8, 0, 6).run);
		for (const r of [out, back]) {
			expect(r.mouths).toHaveLength(1);
			for (const p of r.platforms) { expect(p.open).toBe(stations.indexOf(p.station) >= airport); expect(r.openAt(p.x)).toBe(p.open); }
		}
	});
	test('the lights go twice and then for good, never fast enough to hurt anybody', () => {
		for (const rest of [1, 1.5, 1.9, 2.2]) {
			const off = Array.from({ length: 121 }, (_, i) => power(i / 60, rest).off), goes = off.flatMap((v, i) => (v > 0.5 && !(off[i - 1]! > 0.5) ? [i / 60] : []));
			for (const at of goes) expect(goes.filter((t) => t >= at && t < at + 1).length).toBeLessThanOrEqual(3);
			expect(power(rest, rest)).toMatchObject({ off: 1, lamp: true, hiding: true });
			const calm = Array.from({ length: 121 }, (_, i) => power(i / 60, rest, true).off);
			expect(calm).toEqual([...calm].sort((a, b) => a - b));
		}
		expect(power(null, 0)).toEqual({ off: 0, lamp: false, hiding: false, seen: false });
	});
});

describe('what it calls for', () => {
	test('what\'s missing is said', () => {
		const broken = structuredClone(art);
		delete broken.places['blue-car']!['view-fence'];
		delete broken.home.sheet['glass-cook'];
		delete broken.views['blue-car']!.hours.night;
		const { looks, finds } = broken.rides['blue-car']!;
		looks[0]!.rooms!.push('car-attic');
		looks.splice(looks.findIndex((l) => l.rooms?.includes('car-garden')), 1);
		finds['0701'] = finds['0767']!;
		delete finds['0748'];
		const said = checkArt(broken, fightContent).join('\n');
		for (const text of ['it calls for view-fence, and', 'no drawing called glass-cook', 'there\'s no night in it', 'no content/rooms/car-attic.json', 'at the windows of car-garden', 'car 0701 has things of its own here and not', 'car 0748 has things of its own in cars.json and not']) expect(said).toContain(text);
	});
	test('every drawing for it is used', () => {
		const used = new Set([...shown(inside), ...passing(outside), ...riders.map((id) => `ride-${id}`)]), theirs = Object.keys(art.places['blue-car']!).filter((name) => /^(ride|view)-/.test(name));
		expect(theirs.filter((name) => !used.has(name))).toEqual([]);
	});
	test('every open-air station has something beside it, and it\'s this line\'s', () => {
		const open = stations.filter((_, i) => places.some((p) => p.open && stations.indexOf(p.from) <= i && i <= stations.indexOf(p.to)));
		expect(Object.keys(outside.beside).sort()).toEqual([...open].sort());
	});
	test('the cars with something of their own on a fight have it here too', () => {
		expect(Object.keys(inside.finds).sort()).toEqual(Object.keys((art.rooms['blue-car']!.car as Kit).finds!).sort());
		const plain = inside.looks.find((l) => !l.rooms), theirs = Object.keys(fleet.special).map((id) => lookOf(inside, fleet.special[id]![0]!, id));
		expect(theirs).not.toContain(plain);
		expect(new Set(theirs.map((l) => JSON.stringify(l))).size).toBe(theirs.length);
		// The same number is the same car, whether she's fighting in it or sitting in it.
		expect(lookOf(inside, '0703', roomOf(fightContent, 'Blue', '0703')).windows.flat()).toContain('ride-planter');
	});
	test('one more person comes along for each station, each in a seat of their own', () => {
		const { seated, gives } = art.home.camp.riders;
		expect(seated.map((r) => r.lit)).toEqual(seated.map((_, i) => i + 1));
		expect(new Set([0, ...seated.map((r) => r.seat)]).size).toBe(seated.length + 1);
		expect(seated.find((r) => r.who === gives.who)).toMatchObject({ lit: 1, seat: 1 });
	});
	test('health and the title are over the wall, and the one beside her is clear of the buttons', () => {
		for (const [w, h, clear] of [[568, 260, 0], [667, 290, 0], [852, 393, 59]] as const) {
			const { columns, rows, scale } = fit(w * 2, h * 2), top = Math.max(0, Math.floor((rows - 200) / 2));
			expect(top + inside.window.top).toBeGreaterThanOrEqual(23);
			// The two buttons are 160 across, and end at the notch.
			expect(Math.floor(columns / 2) - inside.seat.her + 64 + 31).toBeLessThan((w - clear - 160) * 2 / scale);
		}
	});
	test('a line nobody has drawn it for goes without', () => {
		expect(Ride.drawn(art, 'Blue')).toBe(true);
		expect(Ride.drawn(art, 'Nobody has drawn it')).toBe(false);
	});
});

describe('drawing it', () => {
	const canvas = () => { const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : name === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true }); return { width: 0, height: 0, getContext: () => pen }; };
	const name = (id: string) => line.stations.find((s) => s.id === id)!.name, view = fit(852 * 2, 393 * 2), meeting = (at: number, direction: 0 | 1 = 0, cars = real[1]!): Meeting => ({ at, who: { trip: `m${at}`, direction, cars, loads: cars.map(() => SEAT), station: 5 } });
	beforeEach(() => void vi.stubGlobal('document', { createElement: canvas }));
	afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
	/** Draws a whole ride, a few frames a second, and says which trains were on screen in each. */
	function draw(s: Shift, meets: Meeting[] = [], calm = false): { t: number; who: string; front: number }[][] {
		const ride = new Ride(art, fightContent, s.run, '#0000ff', calm), pen = canvas().getContext() as CanvasRenderingContext2D, pass = vi.spyOn(Trains.prototype, 'pass'), frames: { t: number; who: string; front: number }[][] = [], { fight } = s.run;
		for (let i = 0; s.run.fight === fight && s.run.phase === 'fight'; i++) {
			s.step(STILL);
			ride.step(s.run, STEP, meets);
			if (i % 6) continue;
			pass.mockClear();
			ride.draw(pen, view, s.run, name, meets);
			frames.push(pass.mock.calls.map(([, who, front]) => ({ t: fight!.time, who: who.trip, front })));
		}
		return frames;
	}
	test('it never changes the run', () => {
		for (const calm of [false, true]) for (const [from, direction, ahead, kind] of [[1, 1, 4, 'day'], [8, 0, 8, 'late'], [3, 1, 1, 'owl']] as const) {
			const [a, b] = [sit(from, direction, ahead, { kind }), sit(from, direction, ahead, { kind })], { fight } = b.run;
			draw(a, [meeting(3, direction ? 0 : 1)], calm);
			while (b.run.fight === fight && b.run.phase === 'fight') b.step(STILL);
			expect(a.run).toEqual(b.run);
		}
	});
	test('every real car on record can be ridden in, with one or none of a number', () => {
		for (const cars of [...real.slice(0, 3), Object.keys(inside.finds), []]) for (let at = 0; at < Math.max(1, cars.length); at++) {
			const s = sit(2, 1, 5, { cars });
			s.run.train!.at = at;
			s.run.fight!.room = s.carRoom();
			for (const rider of [undefined, ...riders]) new Ride(art, fightContent, s.run, '#0000ff', false, 'day', rider).draw(canvas().getContext() as CanvasRenderingContext2D, view, s.run, name);
		}
	});
	test('something riding in the car sits on the sill all the way, and hides whatever\'s behind it in the dark', () => {
		for (const rider of riders) {
			const s = sit(2, 1, 3), ride = new Ride(art, fightContent, s.run, '#0000ff', false, 'day', rider), { fight } = s.run, eyes = art.home.sheet[art.home.camp.riders.growth[1]]!.rows, { rows, notes } = art.places['blue-car']![`ride-${rider}`]!, [x, y] = notes.at!.map(Number) as [number, number];
			while (s.run.fight === fight && s.run.phase === 'fight') { s.step(STILL); ride.step(s.run, STEP); if (ride.route.dark !== null || fight!.time < 0.1) ride.draw(canvas().getContext() as CanvasRenderingContext2D, view, s.run, name); }
			expect(ride.route.dark).toBeGreaterThan(0.9);
			// It isn't in front of all of them.
			const wide = inside.window.left + inside.window.wide / 2 - 67, showing = eyes.flatMap((r, down) => [...r].map((c, i) => c !== '.' && (rows[down + 29 - y]?.[i + wide - x] ?? '.') === '.')).filter(Boolean).length;
			expect(showing).toBeGreaterThan(eyes.join('').replaceAll('.', '').length / 2);
		}
	});
	test('the sky is the real one, and it goes dark with the lights by day, unless that\'s turned off', () => {
		const told = (pixels: Uint8ClampedArray) => Buffer.from(pixels).toString('base64'), sheet = art.places['blue-car']!;
		const known = new Map(Object.entries(outside.hours).map(([id, { sky, lit, tone }]) => { const { length, 0: row } = sheet[sky]!.rows; return [told(compose(sheet, { width: row!.length, floor: [], bays: [[sky]], light: { tone } }, art.palette, art.shades, lit, length, length).pixels), id]; }));
		expect(known.size).toBe(3);
		/** Every sky painted from Airport to past the last lit station, in order. */
		const seen = (sky: string, from = art) => {
			const all: string[] = [], pixels = new WeakMap<object, string>();
			vi.stubGlobal('document', { createElement: () => { const image = canvas(), pen: unknown = new Proxy({}, { get: (_, name) => (name === 'putImageData' ? (d: ImageData) => pixels.set(image, told(d.data)) : (image.getContext() as unknown as Record<string | symbol, unknown>)[name]), set: () => true }); return { ...image, getContext: () => (pen as CanvasRenderingContext2D), get made() { return pixels.get(image); } }; } });
			const s = sit(stations.indexOf('place-aport'), 1, 2), ride = new Ride(from, fightContent, s.run, '#0000ff', false, sky), { fight } = s.run;
			const pen = new Proxy({}, { get: (_, name) => (name === 'drawImage' ? (image: { made?: string }) => { const id = known.get(image.made ?? ''); if (id && all.at(-1) !== id) all.push(id); } : (canvas().getContext() as unknown as Record<string | symbol, unknown>)[name]), set: () => true }) as CanvasRenderingContext2D;
			while (s.run.fight === fight && s.run.phase === 'fight') { s.step(STILL); ride.step(s.run, STEP); if (ride.route.dark === null ? all.length < 1 : all.at(-1) !== 'night') ride.draw(pen, view, s.run, name); }
			return all;
		};
		expect(['day', 'dusk', 'night'].map((sky) => seen(sky))).toEqual([['day', 'night'], ['dusk', 'night'], ['night']]);
		const steady = structuredClone(art);
		steady.rides['blue-car']!.air.goesDark = false;
		expect(['day', 'dusk', 'night'].map((sky) => seen(sky, steady))).toEqual([['day'], ['dusk'], ['night']]);
	});
	test('a station in a tunnel without drawings of its own has its line\'s, and one in the open doesn\'t', () => {
		const whose = Object.keys(art.rooms).find((id) => art.places[id]!.sign && art.rooms[id]!.station)!, used = new Set<string>(), folder = plainOf('Blue');
		const sheet = new Proxy(art.places[whose]!, { get: (all, name: string) => { used.add(name); return all[name]; } }), having = { ...art, rooms: { ...art.rooms, [folder]: { platform: art.rooms[whose]!.station! } }, places: { ...art.places, [folder]: sheet } }, [bay] = (art.rooms[whose]!.station as Layout).bays[0]!;
		const passes = (from: number) => {
			const s = sit(from, 1, 1), ride = new Ride(having, fightContent, s.run, '#0000ff'), { fight } = s.run;
			used.clear();
			while (s.run.fight === fight && s.run.phase === 'fight') { s.step(STILL); ride.step(s.run, STEP); ride.draw(canvas().getContext() as CanvasRenderingContext2D, view, s.run, name); }
			return used.has(bay!);
		}, bare = (open: boolean) => stations.findIndex((id, i) => i < END && [id, stations[i + 1]!].every((at) => !art.rooms[at] && placeAt(places, stations, stations.indexOf(at)).open === open));
		expect([passes(bare(false)), passes(bare(true))]).toEqual([true, false]);
	});
	test('a platform in the open looks out at its own station, under the same sky, and one underground doesn\'t', () => {
		const still = vi.spyOn(Passing.prototype, 'still').mockImplementation(() => {});
		let open = 0;
		for (const kind of ['station', 'tunnel', 'stop']) for (const [i, id] of stations.entries()) for (const sky of ['day', 'dusk', 'night']) {
			const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!] }), { rooms } = fightContent, room = Object.keys(rooms).find((r) => rooms[r]!.kind === kind && !rooms[r]!.at && !rooms[r]!.hidden)!;
			s.run.at = where(i);
			const { fight } = enter(fightContent, s.run, room, id), scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, fightContent), own = !!art.rooms[id];
			if (fight.open) open++;
			still.mockClear();
			scene.resize(1136, 520);
			scene.draw(s.run, { name: '', color: '#123456', sky }, { train: null, exits: { down: false, up: false }, name: () => '', stick: null });
			const seen = still.mock.contexts.map((c) => [(c as Passing).hour, (c as Passing).station]), out = kind === 'tunnel' ? stations[i + s.run.direction * 2 - 1] ?? '' : id;
			expect(seen, `${kind} ${id} ${sky}`).toEqual(fight.open && !own ? Array.from({ length: kind === 'station' ? 2 : 1 }, () => [outside.hours[sky], out]) : []);
		}
		expect(open).toBeGreaterThan(0);
		still.mockRestore();
	});
	test('it changes while she\'s standing there, but never in the middle of a fight', () => {
		const still = vi.spyOn(Passing.prototype, 'still').mockImplementation(() => {});
		for (const lights of ['on', 'off'] as const) {
			const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!] }), id = stations.find((_, i) => { s.run.at = where(i); return !art.rooms[stations[i]!] && enter(fightContent, s.run, Object.keys(fightContent.rooms).find((r) => { const { kind, at, hidden } = fightContent.rooms[r]!; return kind === 'station' && !at && !hidden; })!, stations[i]!).fight.open; })!;
			s.run.fight!.lights = lights;
			const scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, fightContent), skies = (sky: string) => { still.mockClear(); scene.draw(s.run, { name: '', color: '#123456', sky }, { train: null, exits: { down: false, up: false }, name: () => '', stick: null }); return [...new Set(still.mock.contexts.map((c) => (c as Passing).hour))]; };
			scene.resize(1136, 520);
			expect([id, skies('day')]).toEqual([expect.any(String), [outside.hours.day]]);
			expect([skies('day'), skies('dusk'), skies('dusk')]).toEqual(lights === 'on' ? [[], [outside.hours.dusk], []] : [[], [], []]);
		}
		still.mockRestore();
	});
	test('no train goes by unless it was handed one that\'s coming the other way', () => {
		for (const calm of [false, true]) {
			expect(draw(sit(1, 1, 4), [], calm).flat()).toEqual([]);
			expect(draw(sit(1, 1, 4), [meeting(5, 1)], calm).flat()).toEqual([]);
			expect(new Set(draw(sit(1, 1, 4), [meeting(5)], calm).flat().map((p) => p.who))).toEqual(new Set(['m5']));
		}
	});
	test('its front is at her window when it was said to be', () => {
		for (const direction of [0, 1] as const) {
			const seen = draw(sit(direction ? 1 : 8, direction, 4), [meeting(6, direction ? 0 : 1)]).flat(), middle = Math.floor(view.columns / 2), nearest = seen.reduce((a, b) => (Math.abs(b.t - 6) < Math.abs(a.t - 6) ? b : a));
			expect(Math.abs(nearest.front - middle)).toBeLessThan(70);
			// From where they're all headed to where they've been.
			expect(Math.sign(seen.at(-1)!.front - seen[0]!.front)).toBe(direction ? -1 : 1);
		}
	});
	test('two can\'t be in the same place, and none comes out of the dark', () => {
		const pairs = draw(sit(1, 1, 4), [meeting(5), meeting(5.2), meeting(19.5)]), long = real[1]!.length * art.trains['blue-car']!.width;
		for (const frame of pairs) if (frame.length > 1) expect(Math.abs(frame[0]!.front - frame[1]!.front)).toBeGreaterThan(long);
		expect(new Set(pairs.flat().map((p) => p.who))).toEqual(new Set(['m5', 'm5.2']));
	});
});
