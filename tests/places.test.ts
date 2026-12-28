import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { compose, deal, type Kit, type Layout } from '../src/art/places.ts';
import { busiest, outfits, pieces } from '../src/art/trains.ts';
import { fightContent, home, lines } from '../src/content/index.ts';
import { dress } from '../src/drawing/dress.ts';
import { Trains } from '../src/drawing/trains.ts';
import { placeAt } from '../src/rules/fight.ts';
import { settled } from '../src/rules/random.ts';
import type { Where } from '../src/drawing/rooms.ts';
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import { f, run, start, stations } from './rules.ts';

const car = art.rooms['blue-car']!.car as Kit, drawings = art.places['blue-car']!;
const cars = Array.from({ length: 94 }, (_, i) => `0${700 + i}`), rooms = Object.keys(fightContent.rooms).filter((id) => fightContent.rooms[id]!.kind === 'car');
const dealt = (n: string, load = 1) => deal(car, n, settled(n, rooms)!, load);
const paint = (sheet: typeof drawings, layout: Layout, lit = false) => compose(sheet, layout, art.palette, art.shades, lit, 180, 66);

describe('the cars', () => {
	test('a number always gets the same car, and a fuller train only adds growth', () => {
		for (const n of cars) {
			expect(dealt(n)).toEqual(dealt(n));
			const full = dealt(n);
			dealt(n, 0).bays.forEach((bay, i) => expect(full.bays[i]!.slice(0, bay.length)).toEqual(bay));
		}
		expect(new Set(cars.map((n) => JSON.stringify(dealt(n).bays))).size).toBe(cars.length);
	});
	test('the car you board is the one with that number, whatever trip it\'s on', () => {
		const inside = (trip: string, stops: number) => {
			const { run } = start(), cars = ['0712', '0713', '0745'], hers = cars[stops % 3]!;
			Object.assign(run, { stops, train: { trip, cars, load: 'busy', at: stops % 3 } });
			run.fight!.room = settled(hers, rooms)!;
			return [hers, dress(art, { kind: 'car' } as Where, run)!.layout] as const;
		};
		for (const trip of ['one', 'another', 'a third']) for (const stops of [0, 1, 2]) { const [hers, layout] = inside(trip, stops); expect(layout).toEqual(dealt(hers, 0.6)); }
	});
	test('nothing turns up twice in one car', () => {
		const plain = new Set(['wide', 'pair', 'door', ...Object.values(car.lamps), 'gap', 'gap-left', 'gap-right', ...Object.values(car.kinds).flatMap((k) => Object.values(k.over ?? {}))]);
		for (const n of cars) { const all = dealt(n).bays.flat().filter((d) => !plain.has(d)); expect([n, all.length]).toEqual([n, new Set(all).size]); }
	});
	test('every car can be drawn, and fills the room exactly', () => {
		for (const n of cars) {
			const l = dealt(n);
			expect([n, l.bays.reduce((sum, [bay]) => sum + drawings[bay!]!.rows[0]!.length, 0)]).toEqual([n, l.width]);
			paint(drawings, l);
		}
	}, 30_000);
	test('the rare cars are real numbers, each with somebody of its own, and never in a flooded one', () => {
		const finds = Object.entries(car.finds!), lists = finds.map(([, l]) => l.bays.flatMap((b) => b.slice(1)));
		for (const [n] of finds) { expect(cars).toContain(n); expect(car.kinds.harbor!.rooms).not.toContain(settled(n, rooms)!); }
		const others = new Set(cars.filter((n) => !car.finds![n]).flatMap((n) => dealt(n).bays.flat())), theirs = lists.map((l) => l.filter((d) => !others.has(d) && !d.startsWith('bulbs')));
		for (const l of theirs) expect(l.length).toBeGreaterThan(1);
		expect(new Set(theirs.flat()).size).toBe(theirs.flat().length);
	});
});

describe('the stations', () => {
	test('a bench stands against the wall we look from, never by the tracks', () => {
		for (const { bottom, things } of Object.values(fightContent.rooms)) for (const { thing, y } of things) if (thing === 'bench') expect(bottom - y).toBeLessThan(4);
	});
	const maverick = art.places['place-mvbcl']!, layouts = Object.values(art.rooms['place-mvbcl']!) as Layout[];
	test('a station with drawings is lit differently from the dark, and carries on past both ends', () => {
		for (const layout of layouts) {
			const dark = paint(maverick, layout), lit = paint(maverick, layout, true);
			expect(dark.from).toBeLessThan(-30);
			expect(dark.width + dark.from - layout.width).toBeGreaterThan(110);
			expect(Buffer.compare(Buffer.from(dark.pixels.buffer), Buffer.from(lit.pixels.buffer))).not.toBe(0);
			for (const id of Object.values(layout.looks ?? {})) expect(Object.keys(art.things)).toContain(id);
		}
	});
	const { run } = start(), from = run.stations.filter((_, i) => i !== run.home), at = (id: string, kind = 'platform') => { run.at = run.stations.indexOf(id); return dress(art, { kind, width: fightContent.rooms[kind]!.width } as Where, run); };
	test('a platform is dressed by the station it\'s at, and one without drawings is a plain one', () => {
		for (const id of from) expect(at(id)?.sheet).toBe(art.rooms[id] ? art.places[id] : undefined);
		expect(at(run.stations.find((id) => !art.rooms[id])!)).toBeNull();
	});
	test('people move in wherever home is, more of them as stations come back, and stay put when the lights go out', () => {
		const { home, lit } = run;
		for (const id of Object.keys(art.rooms).filter((id) => run.stations.includes(id))) {
			run.home = run.stations.indexOf(id);
			let before = art.rooms[id]!.platform as Layout;
			const moved: number[] = [];
			for (let n = 0; n < run.stations.length; n++) {
				run.lit = run.stations.filter((other) => other !== id).slice(0, n);
				const on = at(id, 'home')!, off = at(id)!;
				expect(on.layout.also!.slice(0, before.also?.length)).toEqual(before.also ?? []);
				expect([on.bright, off.bright, off.layout.also, off.layout.bays]).toEqual([true, false, on.layout.also, on.layout.bays]);
				for (const { draw, y } of on.layout.also!) expect(y + on.sheet[draw]!.rows.length).toBeLessThanOrEqual(180);
				before = on.layout;
				moved.push(on.layout.also!.length);
			}
			// With no platform across the tracks, all that turns up by itself is what's chalked on the floor. The rest is found.
			expect(new Set(moved).size).toBeGreaterThan(before.across === undefined ? 1 : 2);
			// Only a station with a platform across the tracks has anybody on it.
			expect(before.also!.some((p) => p.draw === 'tent')).toBe(before.across !== undefined);
		}
		Object.assign(run, { home, lit });
	});
});

test('every station has something to read it on, and there\'s a drawing of that up close', () => {
	for (const { line, places } of lines.values()) {
		const ids = line.stations.map((s) => s.id), on = ids.map((_, i) => placeAt(places, ids, i).madeOf.page!);
		for (const [i, page] of on.entries()) expect(art.pages[page], `${line.name}, ${ids[i]}`).toBeDefined();
		expect(new Set(on).size, line.name).toBeGreaterThan(line.id === home.line ? 1 : 0);
	}
});
test('a layout is only used for the plan it was drawn for', () => {
	const { run } = start(), layout = art.rooms['place-state']!.platform as Layout, here = (width: number) => dress(art, { kind: 'platform', width } as Where, Object.assign(run, { at: run.stations.indexOf('place-state') }));
	expect(here(layout.width)!.layout).toBe(layout);
	expect(here(layout.width + 40)).toBe(null);
});

describe('home before anyone lived there', () => {
	const home = Object.values(fightContent.rooms).find((r) => r.kind === 'home')!, before = fightContent.rooms[home.before!], kit = art.rooms['place-state']!, sheet = art.places['place-state']!, station = kit.station as Layout, platform = kit.platform as Layout;
	test('it\'s the same room, with nothing in it that anyone brought', () => {
		const brought = ['wall-map', 'workbench', 'book-shelf', 'kettle'];
		expect([before!.width, before!.top, before!.bottom]).toEqual([home.width, home.top, home.bottom]);
		expect(new Set(before!.things!.map((t) => JSON.stringify(t)))).toEqual(new Set(home.things!.filter((t) => t.thing && !t.has && !brought.includes(t.thing)).map((t) => JSON.stringify(t))));
	});
	test('it\'s dark but for the switch, and once the lights come on the growth has gone and it\'s home', () => {
		const [dark, was] = [paint(sheet, station), paint(sheet, platform)], [lit, is] = [paint(sheet, station, true), paint(sheet, platform, true)], at = before!.things!.find((t) => 'thing' in t && t.thing === 'light-switch')!;
		expect(dark.lamps).toHaveLength(1);
		expect(Math.abs(dark.lamps[0]!.x - at.x)).toBeLessThan(4);
		expect(Buffer.from(lit.pixels).equals(Buffer.from(is.pixels))).toBe(true);
		expect(Buffer.from(dark.pixels).equals(Buffer.from(was.pixels))).toBe(false);
		expect(station.looks!['light-switch']).toBe('light-switch-off');
		expect(station.lit!['light-switch']).toBe('light-switch');
	});
	test('a layout is only used for the plan it was drawn for', () => {
		const { run } = start(), here = (width: number) => dress(art, { kind: 'station', width } as Where, Object.assign(run, { at: run.stations.indexOf('place-state') }));
		expect(here(before!.width)!.layout).toBe(station);
		expect(here(fightContent.rooms.station!.width)).toBe(null);
	});
});

describe('trains from the platform', () => {
	const out = art.trains['blue-car']!, sheet = art.places['blue-car']!, whole = (names: string[], load = 0.6) => outfits(car, out, sheet, names, (n) => settled(n, rooms)!, () => load), at = (n: string, load = 0.6) => whole([n], load).get(n)!, wide = (draw: string) => sheet[draw]!.rows[0]!.length;
	/** Real trains, with their cars in order. */
	const trains = vehicles.data.filter((v) => v.relationships.route.data.id === 'Blue').map((v) => v.attributes.carriages.map((c) => c.label)), growing = new Set([...Object.values(out.styles).flatMap((s) => s.burst ?? []), ...Object.values(car.kinds).flatMap((k) => k.growth ?? []).flatMap((d) => out.shows[d]?.split('@')[0] ?? [])]);
	/** What was dealt out to a car, leaving out its number, its roof gear, what's looking out and what goes on every window. */
	const dealtOut = new Set(pieces(out).filter((p) => p.spot && !out.always.includes(`${p.draw}@${p.spot}`)).map((p) => p.draw)), extras = (o: ReturnType<typeof at>) => o.layout.also!.map((a) => a.draw).filter((d) => dealtOut.has(d));
	test('the car at each doorway is the one she boards by it', () => {
		const color = '#0000ff', { width, doors } = fightContent.rooms.platform!, drawn = new Trains(art, fightContent, 'Blue', color, width, doors!), pitch = out.width + wide(out.between);
		for (const direction of [0, 1] as const) for (const count of [1, 2, 6]) for (const trip of ['a', 'b', 'c', 'd']) for (const door of [0, 1]) {
			const s = start(), cars = Array.from({ length: count }, (_, i) => `${700 + i}`);
			f(s).player.x = doors![door]!;
			f(s).nextWave = 1e6;
			run(s, 2, { x: 0, y: -1, doors: 2 });
			const who = { trip, direction, cars, loads: s.loads({ trip, cars, load: 'busy' }), station: s.run.at }, stop = drawn.stop(who);
			s.board({ trip, service: trip, direction, to: stations.at(direction ? -1 : 0)!, load: 'busy', cars }, 90);
			const at = s.run.train!.at, left = stop.left + (direction ? 1 : -1) * (stop.at - at) * pitch;
			// One of its doors is at that doorway. A train of one car stops with it at the left one.
			expect([direction, count, trip, drawn.doors.some((d) => left + d === doors![count === 1 ? 0 : door])]).toEqual([direction, count, trip, true]);
			expect(s.run.train!.load).toBe(who.loads[at]);
		}
	});
	test('a car\'s picture shows something looking out whenever anything is', () => {
		const windows = out.spots.window!.map(([x]) => x);
		for (const load of [0.3, 0.6, 1]) for (const [name, { watched }] of trains.flatMap((t) => [...whole(t, load)])) {
			const x = busiest(windows, watched, 19, 80, out.width), seen = watched.filter((i) => windows[i]! >= x && windows[i]! + 19 <= x + 80);
			expect([name, x >= 0 && x + 80 <= out.width, seen.length > 0]).toEqual([name, true, watched.length > 0]);
		}
	});
	test('the doors are where the platform says they are, and every piece stays on its car', () => {
		const { width } = fightContent.rooms.platform!, middle = (i: number) => out.bays.slice(0, i).reduce((sum, b) => sum + wide(b), 0) + wide(out.bays[i]!) / 2, doors = out.bays.flatMap((b, i) => (b === out.door ? [middle(i)] : []));
		expect(out.width).toBe(width);
		expect(out.bays.reduce((sum, b) => sum + wide(b), 0)).toBe(width);
		// The gap between two cars stops in the middle, with the last door of one and the first door of the other at the doorways.
		for (const room of Object.values(fightContent.rooms).filter((r) => r.doors)) expect([room.doors![0]! + room.doors![1]!, room.doors![1]! - room.doors![0]!]).toEqual([room.width, width - doors.at(-1)! + wide(out.between) + doors[0]!]);
		for (const n of cars) for (const { draw, x, y } of at(n, 1).layout.also!) { expect([n, draw, x >= 0, x + wide(draw) <= width]).toEqual([n, draw, true, true]); expect(y).toBeGreaterThanOrEqual(0); }
	});
	test('the outside agrees with the car you walk into', () => {
		const run = (n: string) => { const shift = start(); shift.run.phase = 'boarding'; shift.board({ trip: 'x', service: 'x', direction: 1, to: shift.run.stations.at(-1)!, load: 'busy', cars: [n] }, 90); return shift.run.fight!.room; };
		for (const n of cars) {
			const room = run(n), wet = room === 'car-flooded', { layout, open } = at(n), inside = deal(car, n, room, 0.6).bays.flat();
			expect(settled(n, rooms)).toBe(room);
			expect([n, layout.bays.every((b) => b.length > 1), open === 'out-open-wet']).toEqual([n, wet, wet]);
			// Whatever the first thing in it that shows is, it's on the outside too.
			const shows = inside.find((d) => out.shows[d]);
			if (shows) expect([n, layout.also!.some((a) => inside.some((d) => out.shows[d]?.split('@')[0] === a.draw))]).toEqual([n, true]);
		}
	});
	test('it always looks the same, whatever else is on the line, and shows how full it is', () => {
		const quiet = cars.map((n) => at(n, 0.2)), busy = cars.map((n) => at(n)), packed = cars.map((n) => at(n, 1));
		expect(at('0754')).toEqual(at('0754'));
		cars.forEach((n, i) => {
			const [a, b, c] = [quiet[i]!, busy[i]!, packed[i]!].map((o) => o.watched.length) as [number, number, number];
			expect([n, a <= 1, b > a, c > b]).toEqual([n, true, true, true]);
		});
	});
	test('most cars have little on them, so the others stand out', () => {
		const plain = trains.flatMap((names) => { const train = whole(names); return names.filter((n) => settled(n, rooms) !== 'car-flooded' && !car.finds![n]).map((n) => extras(train.get(n)!).filter((d) => !growing.has(d)).length); });
		expect(Math.max(...plain)).toBeLessThanOrEqual(3);
		expect(plain.filter((m) => m <= 1).length / plain.length).toBeGreaterThan(0.5);
	});
	test('nothing turns up twice in one train, whichever end is the front', () => {
		expect(trains.length).toBeGreaterThan(8);
		for (const names of trains) for (const load of [0.2, 0.6, 1]) {
			const train = whole(names, load), all = names.flatMap((n) => extras(train.get(n)!)).map((d) => d.replace(/-(left|right)$/, ''));
			expect([names, all.filter((d, i) => all.indexOf(d) !== i)]).toEqual([names, []]);
			const back = whole([...names].reverse(), load);
			for (const n of names) expect(back.get(n)).toEqual(train.get(n));
		}
	});
	test('what\'s painted on a car stays with its number, whatever it\'s coupled to', () => {
		const painted = Object.entries(out.painted), pairs = trains.flat();
		expect(new Set(painted.map(([, p]) => p)).size).toBe(painted.length);
		expect(painted.filter(([, p]) => out.years.includes(p))).toEqual([]);
		for (const [n, p] of painted) {
			const where = (o: ReturnType<typeof at>) => o.layout.also!.find((a) => a.draw === p.split('@')[0]);
			expect([n, !!where(at(n))]).toEqual([n, true]);
			for (let i = 0; i < pairs.length - 5; i += 5) expect(where(whole([n, ...pairs.slice(i, i + 5).filter((other) => other !== n)]).get(n)!)).toEqual(where(at(n)));
		}
	});
	test('a fuller train only has more growth on it, and everything drawn is on some car', () => {
		const still = (names: string[], load: number) => { const train = whole(names, load); return names.map((n) => extras(train.get(n)!).filter((d) => !growing.has(d))); };
		for (const names of trains) { expect(still(names, 0.2)).toEqual(still(names, 0.6)); expect(still(names, 1)).toEqual(still(names, 0.6)); }
		const seen = new Set([...cars.map((n) => at(n, 1)), ...trains.flatMap((names) => [...whole(names, 1).values()])].flatMap(extras));
		// What rides the trains is only in the one car.
		const riding = Object.keys(fightContent.keeps).map((id) => out.shows[`in-${id}`]?.split('@')[0]);
		expect([...dealtOut].filter((d) => !seen.has(d) && !riding.includes(d))).toEqual([]);
	});
	test('without numbers a train goes by its trip, as the rules do', () => {
		expect(at('80662574/0')).toEqual(at('80662574/0'));
		expect(at('80662574/0').layout.also!.some((a) => a.draw === out.number.plate)).toBe(false);
	});
});
