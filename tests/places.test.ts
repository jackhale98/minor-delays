import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { compose, deal, type Kit, type Layout } from '../src/art/places.ts';
import { fightContent } from '../src/content/index.ts';
import { dress } from '../src/drawing/dress.ts';
import { settled } from '../src/rules/random.ts';
import type { Where } from '../src/drawing/rooms.ts';
import { start } from './rules.ts';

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
			const { run } = start(), train = ['0712', '0713', '0745'];
			Object.assign(run, { stops, train: { trip, cars: train, load: 'busy' } });
			run.fight!.room = settled(train[stops % 3]!, rooms)!;
			return dress(art, { kind: 'car' } as Where, run)!.layout;
		};
		expect(inside('one', 1)).toEqual(inside('another', 1));
		expect(inside('one', 1)).toEqual(dealt('0713', 0.6));
		expect(inside('one', 2)).toEqual(dealt('0745', 0.6));
	});
	test('nothing turns up twice in one car', () => {
		const plain = new Set(['wide', 'pair', 'door', ...Object.values(car.lamps), 'tide', 'gap', 'gap-left', 'gap-right']);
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
	test('a platform is dressed by the station it\'s at, and one without drawings is a plain one', () => {
		const { run } = start(), where = { kind: 'platform' } as Where;
		for (const at of run.stations) { run.at = run.stations.indexOf(at); expect(dress(art, where, run)?.sheet).toBe(art.rooms[at] ? art.places[at] : undefined); }
		run.at = run.stations.indexOf('place-state');
		expect(dress(art, where, run)).toBeNull();
	});
});
