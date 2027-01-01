import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { compose, deal, type Kit, type Layout, openOf, plainOf } from '../src/art/places.ts';
import { busiest, outfits, pieces } from '../src/art/trains.ts';
import { fightContent, home, lines } from '../src/content/index.ts';
import { dress, hourOf, plain } from '../src/drawing/dress.ts';
import { letter } from '../src/drawing/paint.ts';
import { upClose } from '../src/drawing/pages.ts';
import { Trains } from '../src/drawing/trains.ts';
import { placeAt } from '../src/rules/track.ts';
import { WALL } from '../src/rules/surroundings.ts';
import { pieces as homes, stands } from '../src/rules/builds.ts';
import { roomOf } from '../src/rules/cars.ts';
import type { Where } from '../src/drawing/rooms.ts';
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import { f, run, start, stations, where as spot } from './rules.ts';

const stand = (id: string) => spot(stations.indexOf(id));

const car = art.rooms['blue-car']!.car as Kit, drawings = art.places['blue-car']!;
const cars = Array.from({ length: 94 }, (_, i) => `0${700 + i}`), roomFor = (n: string) => roomOf(fightContent, 'Blue', n);
const dealt = (n: string, load = 1) => deal(car, n, roomFor(n), load);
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
			run.fight!.room = roomFor(hers);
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
		for (const [n] of finds) { expect(cars).toContain(n); expect(car.kinds.harbor!.rooms).not.toContain(roomFor(n)); }
		const others = new Set(cars.filter((n) => !car.finds![n]).flatMap((n) => dealt(n).bays.flat())), theirs = lists.map((l) => l.filter((d) => !others.has(d) && !d.startsWith('bulbs')));
		for (const l of theirs) expect(l.length).toBeGreaterThan(1);
		expect(new Set(theirs.flat()).size).toBe(theirs.flat().length);
	});
});

describe('the stations', () => {
	test('a bench is down the middle of a platform, clear of both tracks, and against the wall we look from anywhere else', () => {
		const benches = (tracks: boolean) => Object.values(fightContent.rooms).filter((r) => ['platform', 'stop', 'home', 'station'].includes(r.kind) === tracks).flatMap(({ top, bottom, things }) => things.filter((t) => t.thing === 'bench').map(({ y }) => [y - top, bottom - y]));
		expect([benches(true).length, benches(false).length].every(Boolean)).toBe(true);
		for (const [above, below] of benches(true)) expect(Math.min(above!, below!)).toBeGreaterThan(40);
		for (const [, below] of benches(false)) expect(below).toBeLessThan(4);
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
	const { run } = start(), from = stations.filter((id) => id !== run.home), at = (id: string, kind = 'platform') => { run.at = stand(id); const all = art.rooms[id], { width } = ((id === run.home && all?.home) || all?.platform || { width: 460 }) as Layout; return dress(art, { kind, width } as Where, run); };
	test('a platform is dressed by the station it\'s at, and one without drawings is a plain one', () => {
		for (const id of from) expect(at(id)?.sheet).toBe(art.rooms[id] ? art.places[id] : undefined);
		expect(at(stations.find((id) => !art.rooms[id])!)).toBeNull();
	});
	test('people move in wherever home is, more of them as stations come back, and stay put when the lights go out', () => {
		const { home, lit } = run;
		for (const id of Object.keys(art.rooms).filter((id) => stations.includes(id))) {
			run.home = id;
			const plain = (art.rooms[id]!.home ?? art.rooms[id]!.platform) as Layout, people = (l: Layout) => l.stands!.filter((s) => art.things[s.draw]!.notes.only?.[0] === 'lit').length;
			run.built = homes(fightContent).map((b) => b.id);
			let before: Layout = { ...plain, stands: [] };
			const moved: number[] = [];
			for (let n = 0; n < stations.length; n++) {
				run.lit = stations.filter((other) => other !== id).slice(0, n);
				const on = at(id, 'home')!, off = at(id)!;
				expect(on.layout.also!.slice(0, before.also?.length)).toEqual(before.also ?? []);
				expect([off.bright, off.layout.also, off.layout.bays, off.layout.working]).toEqual([false, on.layout.also, on.layout.bays, []]);
				expect([on.layout.light!.on, off.layout.light!.on]).toEqual([true, false]);
				// They turn up one at a time, and hide in the dark.
				expect([0, 1]).toContain(people(on.layout) - people(before));
				expect(off.layout.stands).toEqual(on.layout.stands!.filter((s) => art.things[s.draw]!.notes.only?.[0] !== 'lit'));
				expect(on.bright || on.layout.pools!.length > 1).toBe(true);
				for (const { draw, y } of on.layout.also!) expect(y + on.sheet[draw]!.rows.length).toBeLessThanOrEqual(180);
				before = on.layout;
				moved.push(on.layout.also!.length);
			}
			expect(people(before)).toBeGreaterThan(2);
			expect(dress(art, { kind: 'home', width: before.width } as Where, run)!.bright).toBe(true);
			// Some of it needs a platform across the tracks to be on.
			expect(new Set(moved).size).toBeGreaterThan(before.across === undefined ? 0 : 2);
			// Only a station with a platform across the tracks has anybody on it.
			expect(before.also!.some((p) => p.draw === 'tent')).toBe(before.across !== undefined);
		}
		Object.assign(run, { home, lit, built: [] });
	});
});

test('every station has something to read it on, and there\'s a drawing of that up close', () => {
	for (const { line, places } of lines.values()) {
		const ids = line.stations.map((s) => s.id), on = ids.map((_, i) => placeAt(places, ids, i).madeOf.page!);
		for (const [i, page] of on.entries()) expect(upClose(art, page), `${line.name}, ${ids[i]}`).toBeDefined();
		expect(new Set(on).size, line.name).toBeGreaterThan(line.id === home.line ? 1 : 0);
	}
});
test('a layout is only used for the plan it was drawn for', () => {
	const { run } = start(), layout = art.rooms['place-state']!.platform as Layout, here = (width: number) => dress(art, { kind: 'platform', width } as Where, Object.assign(run, { at: stand('place-state') }));
	expect(here(layout.width)!.layout).toBe(layout);
	expect(here(layout.width + 40)).toBe(null);
});

describe('a line\'s own plain platform', () => {
	// Some station's drawings, as if they were the whole line's. Its sign's only as long as the one on the line that has it needs.
	const { width } = fightContent.rooms.station!, whose = Object.keys(art.rooms).find((id) => art.places[id]!.sign && (art.rooms[id]!.station as Layout | undefined)?.width === width)!;
	const station = art.rooms[whose]!.station as Layout, platform = { ...station, looks: {} }, sheet = art.places[whose]!, { line, places } = lines.get(home.line)!, folder = plainOf(line.id), ids = line.stations.map((s) => s.id);
	const having = { ...art, rooms: { ...art.rooms, [folder]: { platform, station } }, places: { ...art.places, [folder]: sheet } }, open = (id: string) => placeAt(places, ids, ids.indexOf(id)).open, bare = ids.filter((id) => !art.rooms[id]);
	const at = (from: typeof art, on: string, id: string, kind: string, wide = width, outside = false) => { const { run } = start(); run.at = { line: on, station: id, platform: 'both' }; run.home = home.station; return dress(from, { kind, width: wide, open: outside, name: 'Somewhere' } as Where, run); };
	test('is what its stations in a tunnel have, if they\'ve none of their own', () => {
		const tunnel = bare.filter((id) => !open(id));
		expect(tunnel.length).toBeGreaterThan(0);
		for (const id of tunnel) {
			expect(at(having, line.id, id, 'station')!.layout).toEqual(station);
			expect(at(having, line.id, id, 'stop')).toMatchObject({ layout: platform, bright: true });
			for (const kind of ['station', 'stop']) expect(at(art, line.id, id, kind)).toBe(null);
			expect(at(having, line.id, id, 'station', width + 40)).toBe(null);
		}
	});
	test('isn\'t for one in the open, one with its own or another line\'s', () => {
		expect(at(having, line.id, bare.find(open)!, 'station', width, true)).toBe(null);
		const own = ids.find((id) => id !== home.station && art.rooms[id]?.station)!, its = art.rooms[own]!.station as Layout;
		expect(at(having, line.id, own, 'station', its.width)!.layout).toBe(its);
		const other = [...lines.values()].find((l) => l.line.id !== line.id)!.line;
		expect(at(having, other.id, other.stations.find((s) => !art.rooms[s.id])!.id, 'station')).toBe(null);
	});
	test('out of doors is a layout for each of its stations, if anybody\'s drawn them', () => {
		for (const { line, places } of lines.values()) {
			const ids = line.stations.map((s) => s.id), { [openOf(line.id)]: kinds } = art.rooms, outside = ids.filter((id, i) => placeAt(places, ids, i).open && !art.rooms[id]);
			expect(Object.keys(kinds ?? {}).sort(), line.name).toEqual(kinds ? [...outside].sort() : []);
			for (const id of outside) {
				expect(at(art, line.id, id, 'station', width, true)?.layout, id).toEqual(kinds?.[id]);
				expect(at(art, line.id, id, 'stop', width, true)?.layout, id).toEqual(kinds?.[id]);
				if (kinds) expect(hourOf(art, line.id, true, 'day'), id).not.toBe(null);
			}
		}
	});
	test('has nothing left about out of doors that hides whoever\'s behind it', () => {
		const left = [...lines.keys()].flatMap((line) => Object.values(art.rooms[openOf(line)] ?? {})).flatMap((kind) => (kind as Layout).stands ?? []);
		expect(left.length).toBeGreaterThan(0);
		for (const { draw } of left) expect(Number(art.things[draw]!.notes.hides?.[0] ?? 0) * 2, draw).toBeGreaterThanOrEqual(art.things[draw]!.frames.whole!.rows[0]!.length - 6);
	});
	test('has no two stations out of doors alike', () => {
		for (const [id, kinds] of Object.entries(art.rooms)) if ([...lines.keys()].some((line) => openOf(line) === id)) expect(new Set(Object.values(kinds).map((k) => JSON.stringify((k as Layout).bays))).size).toBe(Object.keys(kinds).length);
	});
	test('is the Red Line\'s own at every station it has in the open', () => {
		const { line, places } = lines.get('Red')!, ids = line.stations.map((s) => s.id), outside = ids.filter((_, i) => placeAt(places, ids, i).open);
		expect(outside).toHaveLength(10);
		for (const id of outside) for (const kind of ['station', 'stop']) expect(at(art, 'Red', id, kind, width, true), `${id} ${kind}`).not.toBe(null);
	});
	test('on the Blue and Orange Lines is still the one that\'s drawn in code', () => {
		for (const on of ['Blue', 'Orange']) {
			const { line, places } = lines.get(on)!, ids = line.stations.map((s) => s.id), outside = ids.filter((id, i) => placeAt(places, ids, i).open && !art.rooms[id]);
			expect(outside.length).toBeGreaterThan(0);
			for (const id of outside) for (const kind of ['station', 'stop']) expect(at(art, on, id, kind, width, true), id).toBe(null);
		}
	});
	test('has a sign that every one of their names fits on', () => {
		const fits = (sign: { rows: string[] }, name: string) => letter(null, name, 0, 0, '') + 10 <= sign.rows[0]!.length;
		expect([fits(sheet.sign!, 'State'), fits(sheet.sign!, 'A'.repeat(40))]).toEqual([true, false]);
		for (const { line, places } of lines.values()) for (const [i, { id, name }] of line.stations.entries()) {
			const its = art.rooms[id] ? null : plain(art, line.id, placeAt(places, line.stations.map((s) => s.id), i).open);
			if (its?.sheet.sign) expect(fits(its.sheet.sign, name), `${name} on ${plainOf(line.id)}`).toBe(true);
		}
	});

});

describe('home before anyone lived there', () => {
	const home = Object.values(fightContent.rooms).find((r) => r.kind === 'home')!, before = fightContent.rooms[home.before!], kit = art.rooms['place-state']!, sheet = art.places['place-state']!, station = kit.station as Layout, platform = kit.home as Layout;
	test('it\'s the same room, with nothing in it that anyone brought', () => {
		// The fight's only on part of it, so far.
		const { part = 0, width, top, bottom } = before!, here = home.things!.filter((t) => t.x > part && t.x < part + width).map((t) => ({ ...t, x: t.x - part, ...(t.box && { box: [t.box[0]! - part, t.box[1], t.box[2]! - part, t.box[3]] }) }));
		expect([top, bottom, part + width <= home.width]).toEqual([home.top, home.bottom, true]);
		expect(new Set(before!.things!.map((t) => JSON.stringify(t)))).toEqual(new Set(here.filter((t) => t.thing && !t.has && !t.up && (!t.until || t.box)).map(({ until: _, ...t }) => JSON.stringify(t))));
	});
	test('it\'s dark but for the switch, and once the lights come on the growth has gone and it\'s home', () => {
		const [dark, was] = [paint(sheet, station), paint(sheet, platform)], [lit, is] = [paint(sheet, station, true), paint(sheet, platform, true)], at = before!.things!.find((t) => 'thing' in t && t.thing === 'light-switch')!;
		expect(dark.lamps).toHaveLength(1);
		expect(Math.abs(dark.lamps[0]!.x - at.x - (before!.part ?? 0))).toBeLessThan(4);
		expect(Buffer.from(lit.pixels).equals(Buffer.from(is.pixels))).toBe(true);
		expect(Buffer.from(dark.pixels).equals(Buffer.from(was.pixels))).toBe(false);
		expect(station.looks!['light-switch']).toBe('light-switch-off');
		expect(station.lit!['light-switch']).toBe('light-switch');
	});
	test('the lights come on to the room she\'s about to be in', () => {
		const { run } = start(), at = (kind: string) => dress(art, { kind, width: home.width } as Where, run)!, lit = run.lit;
		run.at = stand('place-state'); run.home = 'place-state';
		run.lit = [];
		const first = at('station'), on = at('home');
		expect(first.then!.layout).toEqual(on.layout);
		expect([first.bright, first.then!.bright, on.bright]).toEqual([false, false, false]);
		run.lit = [...stations];
		const all = at('home');
		expect(all.layout.stands!.length).toBeGreaterThan(on.layout.stands!.length);
		expect(at('station').then!.layout).toEqual(all.layout);
		run.lit = lit;
	});
	test('what she brings home doesn\'t stand on the chalk that\'s for something else, or hide much of it', () => {
		const wide = (id: string) => art.things[id]!.frames.whole!.rows[0]!.length, over = (a: number, b: number, c: number, d: number) => Math.max(0, Math.min(b, d) - Math.max(a, c));
		let marks = 0;
		for (const [id, room] of Object.entries(fightContent.rooms)) for (const { draw, x, y, until } of (art.rooms[room.theme ?? '']?.[id] as Layout | undefined)?.stands ?? []) {
			const foot = Number(art.things[draw]!.notes.foot?.[0] ?? 0), half = wide(draw) / 2;
			if (!foot) continue;
			marks++;
			for (const t of room.things) if ('thing' in t && t.has && t.has !== until) {
				const of = wide(t.thing!) / 2, tall = art.things[t.thing!]!.frames.whole!.rows.length, hides = over(x - half, x + half, t.x - of, t.x + of) * over(y, y + foot, t.y - tall, t.y) / (half * 2 * foot);
				expect(hides, `${t.thing} on ${draw}`).toBeLessThan(0.2);
				const size = t.size ?? fightContent.things[t.thing!]!.size;
				expect(over(x - half, x + half, t.x - size, t.x + size) > 0 && t.y > y && t.y <= y + foot, `${t.thing} stands on ${draw}`).toBe(false);
			}
		}
		expect(marks).toBeGreaterThan(0);
	});
	test('nothing she can use at home is in the dark, however few stations are lit', () => {
		const { run } = start();
		run.at = stand('place-state'); run.home = 'place-state';
		run.lit = [];
		for (const built of [[], homes(fightContent).map((b) => b.id)]) {
			run.built = built;
			const { sheet, layout } = dress(art, { kind: 'home', width: home.width } as Where, run)!, { lamps } = paint(sheet as typeof drawings, layout);
			// What shows the way to a bus has a lamp of its own.
			for (const u of home.uses!.filter((u) => stands(u, built) && !(u.way && art.things[u.way.thing]!.notes.bright))) expect(Math.min(...lamps.map((l) => Math.hypot(l.x - u.x, l.y - u.y) / l.reach)), `${u.does}, ${built.length} up`).toBeLessThan(1);
		}
	});
	test('a layout is only used for the plan it was drawn for', () => {
		const { run } = start(), here = (width: number) => dress(art, { kind: 'station', width } as Where, Object.assign(run, { at: stand('place-state') }));
		expect(here(home.width)!.layout).toBe(station);
		expect(here(fightContent.rooms.station!.width)).toBe(null);
	});
});

describe('trains from the platform', () => {
	const out = art.trains['blue-car']!, sheet = art.places['blue-car']!, whole = (names: string[], load = 0.6) => outfits(car, out, sheet, names, (n) => roomFor(n), () => load), at = (n: string, load = 0.6) => whole([n], load).get(n)!, wide = (draw: string) => sheet[draw]!.rows[0]!.length;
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
			const who = { trip, direction, cars, loads: s.loads({ trip, cars, load: 'busy' }), station: stations.indexOf(s.here) }, stop = drawn.stop(who);
			s.board({ trip, service: trip, direction, to: stations.at(direction ? -1 : 0)!, load: 'busy', cars }, 90);
			const at = s.run.train!.at, left = stop.left + (direction ? 1 : -1) * (stop.at - at) * pitch;
			// One of its doors is at that doorway. A train of one car stops with it at the left one.
			expect([direction, count, trip, drawn.doors.some((d) => left + d === doors![count === 1 ? 0 : door])]).toEqual([direction, count, trip, true]);
			expect(s.run.train!.load).toBe(who.loads[at]);
		}
	});
	test('a car\'s picture shows something looking out whenever anything is, and it\'s of a window and not a door', () => {
		const windows = out.spots.window!.map(([x]) => x), doors = out.bays.flatMap((b, i): [number, number][] => (b === out.door ? [[out.bays.slice(0, i + 1).reduce((sum, b) => sum + wide(b), 0) - wide(b) / 2, wide(b) / 2]] : []));
		for (const load of [0.3, 0.6, 1]) for (const [name, { watched }] of trains.flatMap((t) => [...whole(t, load)])) {
			const x = busiest(windows, watched, 19, 80, out.width, doors), whole = windows.flatMap((at, i) => (at >= x && at + 19 <= x + 80 ? [i] : []));
			expect([name, x >= 0 && x + 80 <= out.width, watched.some((i) => whole.includes(i))]).toEqual([name, true, watched.length > 0]);
			expect([name, whole.length > 0, doors.every(([at, half]) => at + half < x + 9 || at - half > x + 71)]).toEqual([name, true, true]);
		}
	});
	test('the doors are where the platform says they are, and every piece stays on its car', () => {
		const { width } = out, middle = (i: number) => out.bays.slice(0, i).reduce((sum, b) => sum + wide(b), 0) + wide(out.bays[i]!) / 2, doors = out.bays.flatMap((b, i) => (b === out.door ? [middle(i)] : []));
		expect(out.bays.reduce((sum, b) => sum + wide(b), 0)).toBe(width);
		// The gap between two cars stops in the middle, with the last door of one and the first door of the other at the doorways.
		for (const room of Object.values(fightContent.rooms).filter((r) => r.doors && r.kind !== 'bus')) expect([room.doors![0]! + room.doors![1]!, room.doors![1]! - room.doors![0]!]).toEqual([room.width, width - doors.at(-1)! + wide(out.between) + doors[0]!]);
		for (const n of cars) for (const { draw, x, y } of at(n, 1).layout.also!) { expect([n, draw, x >= 0, x + wide(draw) <= width]).toEqual([n, draw, true, true]); expect(y).toBeGreaterThanOrEqual(0); }
	});
	test('the outside agrees with the car you walk into', () => {
		const run = (n: string) => { const shift = start(); shift.run.phase = 'boarding'; shift.board({ trip: 'x', service: 'x', direction: 1, to: stations.at(-1)!, load: 'busy', cars: [n] }, 90); return shift.run.fight!.room; };
		for (const n of cars) {
			const room = run(n), wet = room === 'car-flooded', { layout, open } = at(n), inside = deal(car, n, room, 0.6).bays.flat();
			expect(roomFor(n)).toBe(room);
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
		const plain = trains.flatMap((names) => { const train = whole(names); return names.filter((n) => roomFor(n) !== 'car-flooded' && !car.finds![n]).map((n) => extras(train.get(n)!).filter((d) => !growing.has(d)).length); });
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

/** She stops at its box, so anything of it past that she'd be drawn standing on. Past the walls at the ends there's nowhere for her to be. */
test('nothing big sticks out along the floor past where she\'s stopped', () => {
	const LOW = 7, PAST = 4;
	// These did already, so they may stay as they are and get no worse.
	const KNOWN: Record<string, number> = { 'toy-hill': 9, 'wooden-escalator': 10 };
	const out = Object.entries(fightContent.rooms).flatMap(([room, { things, width }]) => things.flatMap(({ thing, x, y, box }) => {
		const { frames, notes } = art.things[thing ?? ''] ?? {}, rows = (frames?.whole ?? Object.values(frames ?? {})[0])?.rows;
		if (!box || !rows) return [];
		const left = x - Math.floor(rows[0]!.length / 2), bottom = y + Number(notes?.foot?.[0] ?? 0), low = rows.filter((_, i) => { const at = bottom - rows.length + i; return at >= box[3] - LOW && at < box[3]; });
		const drawn = low.flatMap((row) => [...row].flatMap((letter, i) => (letter === '.' || left + i < WALL || left + i >= width - WALL ? [] : [left + i]))), by = drawn.length ? Math.max(box[0] - Math.min(...drawn), Math.max(...drawn) + 1 - box[2]) : 0;
		return by > (KNOWN[thing!] ?? PAST) ? [`${room}: its ${thing} sticks out ${by}`] : [];
	}));
	expect(out).toEqual([]);
});
