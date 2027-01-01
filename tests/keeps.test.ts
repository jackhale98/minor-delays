import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { deal, type Kit, settle } from '../src/art/places.ts';
import { outfits } from '../src/art/trains.ts';
import { checkKeeps } from '../src/content/checks/keeps.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, lines } from '../src/content/index.ts';
import { Trains } from '../src/drawing/trains.ts';
import { pieces, stands } from '../src/rules/builds.ts';
import { atGap, roomOf } from '../src/rules/cars.ts';
import { aboard, dayOut } from '../src/play/rider.ts';
import { load } from '../src/play/save.ts';
import type { FightContent } from '../src/rules/content.ts';
import { Shift } from '../src/rules/shift.ts';
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import { f, HOME, light, board, plain, RIVET, run, start, stations, LINES } from './rules.ts';

// Two made-up things to bring home, whatever the real ones are.
const THERE = stations[HOME + 1]!, NEXT = stations[HOME + 2]!;
// A station's own thing has been in its room all along where the room has a spot for it. These two haven't, wherever they are.
const rooms = Object.fromEntries(Object.entries(plain.rooms).map(([id, r]) => [id, { ...r, things: r.things.filter((t) => t.role !== 'keep') }]));
const content: FightContent = { ...plain, rooms, things: { ...fightContent.things, parcel: { size: 6, solid: true }, crate: { size: 6 } }, keeps: { clock: { name: 'the clock', at: THERE, thing: 'parcel' }, radio: { name: 'the radio', at: NEXT, thing: 'crate' } } };
const begin = (more = {}) => start(RIVET, more, content);
/** Out to the next station, with its lights on by the end of it. */
function out(s: Shift): Shift {
	board(s);
	run(s, 90, () => { s.run.health = s.run.full; return { x: 0, y: 0 }; });
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	s.getOff();
	if (f(s).kind === 'station') light(s);
	return s;
}
const reach = (s: Shift) => { const { x, y } = content.rooms[f(s).room]!.uses!.find((u) => u.does === 'take')!; Object.assign(f(s).player, { x, y }); return s; };
const kinds = (s: Shift) => f(s).things.map((t) => t.kind);

describe('things to bring home', () => {
	test('are on the platform once it\'s lit, and picked up by hand', () => {
		const s = out(begin());
		expect(f(s).kind).toBe('stop');
		expect(kinds(s)).toContain('parcel');
		expect(s.take()).toBeNull();
		expect(reach(s).near?.does).toBe('take');
		expect(s.take()).toBe('clock');
		expect(kinds(s)).not.toContain('parcel');
		expect(s.near?.does).not.toBe('take');
		expect(s.take()).toBeNull();
		expect(s.run.carrying).toEqual(['clock']);
	});
	test('are hers when she gets home, and back where they were if she doesn\'t', () => {
		for (const [end, brought] of [['home', ['clock']], ['down', []], ['gave-up', []]] as const) {
			const s = reach(out(begin()));
			s.take();
			expect(s.brought).toEqual([]);
			s.run.end = end;
			expect(s.brought, end).toEqual(brought);
		}
	});
	test('aren\'t there any more once they\'re at home', () => {
		const s = out(begin({ has: ['clock'] }));
		expect(kinds(s)).not.toContain('parcel');
		expect(reach(s).near).toBeNull();
	});
	test('come along when she camps, and only the ones that exist', () => {
		const s = reach(out(begin()));
		s.take();
		const camp = s.camp()!, now = { kind: 'day', lines: LINES, lit: [...s.run.lit] }, wake = (carrying: unknown, has: string[] = []) => Shift.wake(content, { ...camp, carrying: carrying as string[] }, { ...now, has })!.run.carrying;
		expect(wake(camp.carrying)).toEqual(['clock']);
		expect(kinds(Shift.wake(content, camp, now)!)).not.toContain('parcel');
		expect(wake(['gone', 7, 'radio', 'radio'])).toEqual(['radio']);
		expect(wake(undefined)).toEqual([]);
		expect(wake(['clock'], ['clock'])).toEqual([]);
	});
	test('one that\'s retired doesn\'t turn up', () => {
		const s = out(start(RIVET, {}, { ...content, keeps: { clock: { ...content.keeps.clock!, hidden: true } } }));
		expect(kinds(s)).not.toContain('parcel');
	});
	test('each has a station of its own that\'s really there, and a drawing', () => {
		const wrong = (change: (c: FightContent) => void) => { const c = structuredClone(content); change(c); return checkKeeps(c, stations).join('\n'); };
		expect(wrong(() => {})).toBe('');
		expect(wrong((c) => { c.keeps.clock!.at = 'place-gone'; })).toContain('no station called "place-gone"');
		expect(wrong((c) => { c.keeps.clock!.thing = 'gone'; })).toContain('no thing called "gone"');
		expect(wrong((c) => { c.keeps.radio!.at = THERE; })).toContain('only room for one');
		for (const { thing } of Object.values(fightContent.keeps)) if (thing) expect(art.things[thing], thing).toBeDefined();
		expect(wrong((c) => { delete c.keeps.clock!.at; })).toContain('either "at" and "thing", or "rides"');
		expect(wrong((c) => { c.keeps.clock!.rides = 3; })).toContain('either "at" and "thing", or "rides"');
		expect(checkKeeps(fightContent, [...lines.values()].flatMap((l) => l.line.stations.map((s) => s.id)))).toEqual([]);
	});
	test('stand at home only once she has them', () => {
		const home = { ...fightContent.rooms.home!, things: [{ thing: 'crate', x: 200, y: 140, has: 'clock' }, { thing: 'parcel', x: 240, y: 140 }] }, here = { ...content, rooms: { ...content.rooms, home } };
		expect(kinds(start(RIVET, { lights: true }, here))).toEqual(['parcel']);
		expect(kinds(start(RIVET, { lights: true, has: ['clock'] }, here))).toEqual(['crate', 'parcel']);
		home.things[0]!.has = 'gone';
		expect(checkFight(here, { kinds: [], loads: [], alerts: [] }).join('\n')).toContain('no thing to bring home called "gone"');
	});
	test('all have a place at home', () => {
		const { pieces, looks, stands } = art.home.camp, used = new Set([...pieces, ...looks, ...stands, ...Object.values(fightContent.rooms).flatMap((r) => r.things), ...Object.values(art.rooms).flatMap(Object.values).flatMap((r) => ('kinds' in r ? [] : [...r.also ?? [], ...r.stands ?? []]))].map((p) => p.has).concat(fightContent.rooms.home!.roams!.flatMap((r) => r.has)));
		expect(Object.keys(fightContent.keeps).filter((id) => !used.has(id))).toEqual([]);
	});
	test('show up at home when she has them, and people when their stations are lit', () => {
		const sheet = art.home.sheet, [a, b] = Object.keys(sheet) as [string, string], camp = { ...art.home.camp, pieces: [{ draw: a, x: 0, y: 0, has: 'clock' }, { draw: b, x: 9, y: 0, lit: 2 }], looks: [{ thing: 'kettle', draw: 'kettle-home', has: 'radio' }] };
		const drawn = (lit: number, has: string[]) => { const { also, looks } = settle({ width: 460, floor: [], bays: [] }, camp, sheet, { lit, has }); return [...also!.map((p) => p.draw), ...Object.values(looks!)]; };
		expect(drawn(0, [])).toEqual([]);
		expect(drawn(0, ['clock'])).toEqual([a]);
		expect(drawn(2, ['radio'])).toEqual([b, 'kettle-home']);
	});
});

describe('what rides the trains', () => {
	const trains = vehicles.data.filter((v) => v.relationships.route.data.id === 'Blue').map((v) => v.attributes.carriages.map((c) => c.label)), running = trains.flat(), DAY = '2026-12-28';
	const on = (day: string, out = trains) => out.flatMap((cars) => { const at = aboard('cat', day, { service: 'x', cars }, out.flat()); return at === null ? [] : [cars[at]!]; });
	const riders = Object.entries(fightContent.keeps).filter(([, k]) => k.rides).map(([id]) => id);
	test('is in one car at a time, the same for everybody, and somewhere else tomorrow', () => {
		const days = Array.from({ length: 28 }, (_, i) => `2026-12-${`${i + 1}`.padStart(2, '0')}`), its = days.map((d) => on(d));
		for (const cars of its) expect(cars).toHaveLength(1);
		expect(new Set(its.flat()).size).toBeGreaterThan(14);
		const [car] = on(DAY), without = trains.filter((t) => !t.includes(car!));
		// Trains can go in for the night around it. It moves when its own does.
		expect(on(DAY, [...trains].reverse())).toEqual([car]);
		expect(on(DAY, trains.filter((t) => t.includes(car!) || t !== without[0]))).toEqual([car]);
		expect(on(DAY, without)).toHaveLength(1);
	});
	test('the last trains of the night count as the same day as the evening', () => {
		const days = ['2026-12-29T04:50:00Z', '2026-12-29T05:05:00Z', '2026-12-29T07:30:00Z', '2026-12-29T10:00:00Z'].map((t) => dayOut(Date.parse(t), 'America/New_York'));
		expect(days).toEqual(['2026-12-28', '2026-12-28', '2026-12-28', '2026-12-29']);
	});
	test('is on some of the timetable\'s trains when there are no car numbers', () => {
		const got = Array.from({ length: 400 }, (_, i) => aboard('cat', DAY, { service: `t${i}`, cars: [] }, [])), seen = got.filter((at) => at !== null);
		expect(seen.length).toBeGreaterThan(25);
		expect(seen.length).toBeLessThan(80);
		expect(new Set(seen)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
	});
	test('can be seen in any car, and at one of its windows, and moves nothing else inside', () => {
		const { special, own } = fightContent.fleets.Blue!, numbers = [...new Set([...running, ...Object.values(special).flat(), ...Object.keys(own)])];
		expect(riders.length).toBeGreaterThan(0);
		for (const [place, out] of Object.entries(art.trains)) for (const id of riders) for (const load of [0, 0.6, 1]) for (const name of [...numbers, 'x/0', 'x/1']) {
			const kit = art.rooms[place]!.car as Kit, room = roomOf(fightContent, 'Blue', name), its = deal(kit, name, room, load, id), plain = deal(kit, name, room, load);
			expect(its.bays.flat().filter((d) => d === `in-${id}`)).toHaveLength(1);
			expect({ ...its, bays: its.bays.map((b) => b.filter((d) => d !== `in-${id}`)) }).toEqual(plain);
			const draw = out.shows[`in-${id}`]!.split('@')[0];
			expect(art.places[place]![draw!]).toBeDefined();
			expect(outfits(kit, out, art.places[place]!, [name], () => room, () => load, () => ({ id, x: 120 })).get(name)!.layout.also!.filter((a) => a.draw === draw)).toHaveLength(1);
		}
	});
	test('sits on the sill on a quiet ride, inside the middle window and clear of the seats', () => {
		for (const [place, { window: w, seat }] of Object.entries(art.rides)) for (const id of riders) {
			const { notes, rows } = art.places[place]![`ride-${id}`]!, [x, y] = notes.at!.map(Number) as [number, number], sill = w.top + w.tall;
			expect(x).toBeGreaterThan(w.left);
			expect(x + rows[0]!.length).toBeLessThan(w.left + w.wide);
			expect(y).toBeGreaterThan(w.top);
			expect(y).toBeLessThan(sill);
			expect(y + rows.length).toBeGreaterThan(sill);
			expect(y + rows.length).toBeLessThan(seat.top);
		}
	});
	test('looks out on the side of the car that stops by her', () => {
		const { width, doors } = fightContent.rooms.platform!, middle = doors!.reduce((sum, x) => sum + x, 0) / doors!.length, out = art.trains['blue-car']!;
		for (const cars of trains) for (const direction of [0, 1] as const) for (const trip of ['a', 'b', 'c']) {
			const drawn = new Trains(art, fightContent, 'Blue', '#0000ff', width, doors!), who = { trip, direction, cars, loads: cars.map(() => 'busy'), station: HOME }, gap = atGap(trip, cars.length, HOME), { left, at } = drawn.stop(who);
			for (const i of gap) {
				const edge = left + (direction ? 1 : -1) * (at - i) * (out.width + art.places['blue-car']![out.between]!.rows[0]!.length), x = drawn.lookout({ ...who, riders: [{ id: 'cat', at: i }] }, i)!;
				// A small phone shows a good 280 columns, with her in the middle of them.
				expect([cars[i], direction, edge + x > middle - 140 && edge + x + 17 < middle + 140]).toEqual([cars[i], direction, true]);
			}
		}
	});
	test('has the run of home once it lives there, and stays put while the lights are off', () => {
		const spots = fightContent.rooms.home!.roams!, all = pieces(fightContent).map((b) => b.id), at = (has: string[]) => { const s = start(RIVET, { lights: true, has }, fightContent); return s; };
		expect(f(at([])).roam).toBeNull();
		expect(f(at(['rug', 'fish'])).roam).toBeNull();
		const where = (has: string[], built: string[]) => new Set(Array.from({ length: 60 }, (_, seed) => { const s = start(RIVET, { lights: true, has, built, seed }, fightContent); return f(s).roam!; }));
		for (const built of [[], all]) for (const has of [['cat'], ['cat', 'rug'], ['cat', 'rug', 'fish']]) expect(where(has, built)).toEqual(new Set(spots.flatMap((r, i) => (r.has.every((h) => has.includes(h)) && stands(r, built) ? [i] : []))));
		for (let seed = 0; seed < 9; seed++) {
			const s = start(RIVET, { lights: true, has: ['cat', 'rug', 'fish'], built: all, seed }, fightContent), { roam } = f(s), cats = () => kinds(s).filter((k) => k.startsWith('cat-')).length;
			expect(cats()).toBe(spots[roam!]!.thing ? 1 : 0);
			const { x, y } = fightContent.rooms.home!.uses!.find((u) => u.does === 'lights')!;
			Object.assign(f(s).player, { x, y });
			s.throwSwitch();
			expect([f(s).kind, f(s).roam, cats()]).toEqual(['platform', roam, spots[roam!]!.thing ? 1 : 0]);
		}
	});
	test('is remembered by the day, and nonsense isn\'t', () => {
		const read = (met: unknown) => load({ getItem: () => JSON.stringify({ version: 2, met }) }).met;
		expect(read({ cat: [DAY, DAY, 7, '2026-12-29'], dog: 'no', bird: [] })).toEqual({ cat: [DAY, '2026-12-29'] });
		for (const met of [null, 7, 'cat', undefined]) expect(read(met)).toEqual({});
	});
});
