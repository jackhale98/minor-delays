import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkArt } from '../src/art/check.ts';
import { carOf } from '../src/art/places.ts';
import { checkCars } from '../src/content/checks/lines.ts';
import { fightContent, lines } from '../src/content/index.ts';
import { roomOf } from '../src/rules/cars.ts';
import type { FightContent, Fleet } from '../src/rules/content.ts';
import { settled } from '../src/rules/random.ts';
import vehicles from './recorded/vehicles.json' with { type: 'json' };

const every = ({ numbers }: Fleet) => numbers.flatMap(([first, last]) => Array.from({ length: Number(last) - Number(first) + 1 }, (_, i) => String(Number(first) + i).padStart(first.length, '0')));
const blue = fightContent.fleets.Blue!, cars = every(blue), special = ({ each, special, own }: Fleet) => [...Object.values(special).flatMap((all) => all.slice(0, each)), ...Object.keys(own)];
const changed = (change: (c: FightContent) => void) => { const c = structuredClone(fightContent); change(c); return c; };
const moved = (c: FightContent) => cars.filter((n) => roomOf(c, 'Blue', n) !== roomOf(fightContent, 'Blue', n));

describe('a real car is the same car for good', () => {
	test('the file says what the special ones are, and the rest are dealt an ordinary room by their number', () => {
		for (const [room, all] of Object.entries(blue.special)) all.forEach((n, i) => expect([n, roomOf(fightContent, 'Blue', n)]).toEqual([n, i < blue.each ? room : settled(n, blue.ordinary)]));
		for (const [n, room] of Object.entries(blue.own)) expect(roomOf(fightContent, 'Blue', n)).toBe(room);
		for (const n of cars.filter((n) => !special(blue).includes(n))) expect(roomOf(fightContent, 'Blue', n)).toBe(settled(n, blue.ordinary));
	});
	test('a new kind changes the cars it\'s given and no others', () => {
		const drawn = changed((c) => { c.rooms['car-new'] = c.rooms['car-poles']!; });
		expect(moved(drawn)).toEqual([]);
		drawn.fleets.Blue!.special['car-new'] = ['0700', '0713'];
		expect(moved(drawn)).toEqual(['0700', '0713']);
	});
	test('a kind that\'s retired leaves ordinary cars behind, and the rest as they were', () => {
		const gone = changed((c) => { c.rooms['car-garden']!.hidden = true; });
		expect(checkCars(gone, [...lines.keys()])).toEqual([]);
		expect(moved(gone).sort()).toEqual(blue.special['car-garden']!.slice(0, blue.each).sort());
		for (const n of moved(gone)) expect(blue.ordinary).toContain(roomOf(gone, 'Blue', n));
	});
	test('a train nobody has the numbers of is all ordinary cars', () => {
		for (let i = 0; i < 200; i++) expect(blue.ordinary).toContain(roomOf(fightContent, 'Blue', `8066${2500 + i}/3`));
	});
	test('about one in three is special, and a real train has about two, of different kinds', () => {
		const all = special(blue), trains = vehicles.data.filter((v) => v.relationships.route.data.id === 'Blue').map((v) => v.attributes.carriages.map((c) => c.label));
		expect(all.length / cars.length).toBeGreaterThan(0.25);
		expect(all.length / cars.length).toBeLessThan(0.4);
		for (const all of Object.values(blue.special)) expect(all.length).toBeLessThanOrEqual(5);
		const met = trains.map((names) => names.filter((n) => all.includes(n)).length);
		expect(met.reduce((a, b) => a + b, 0) / trains.length).toBeCloseTo(2, 0);
		// They run in pairs, 0700 with 0701, and no pair has two.
		expect(new Set(all.map((n) => Number(n) >> 1)).size).toBe(all.length);
	});
	test('whoever rides the trains has somewhere to sit on every line, and can be seen there from the platform', () => {
		for (const [id, { rides }] of Object.entries(fightContent.keeps)) if (rides) for (const line of Object.keys(fightContent.fleets)) {
			expect(art.places[carOf(line)]![`in-${id}`], line).toBeDefined();
			expect(art.trains[carOf(line)]!.shows, line).toHaveProperty(`in-${id}`);
		}
	});
	test('every car the MBTA has out is in its line\'s file', () => {
		for (const id of Object.keys(fightContent.fleets)) {
			const out = vehicles.data.filter((v) => v.relationships.route.data.id === id).flatMap((v) => v.attributes.carriages.map((c) => c.label));
			expect(out.length).toBeGreaterThan(0);
			expect(out.filter((n) => !every(fightContent.fleets[id]!).includes(n))).toEqual([]);
		}
	});
});

test.each<[string, (c: any) => void]>([
	['there\'s no car 0794 on the line', (c) => { c.fleets.Blue.special['car-garden'].push('0794'); }],
	['there\'s no car 703 on the line', (c) => { c.fleets.Blue.special['car-garden'][0] = '703'; }],
	['0703 is in there twice', (c) => { c.fleets.Blue.special['car-bait'].push('0703'); }],
	['0754 is in there twice', (c) => { c.fleets.Blue.special['car-bait'].push('0754'); }],
	['"car-gardn" isn\'t one of the cars', (c) => { c.fleets.Blue.special['car-gardn'] = ['0700']; }],
	['"platform" isn\'t one of the cars', (c) => { c.fleets.Blue.ordinary.push('platform'); }],
	['all its ordinary cars are hidden', (c) => { for (const id of c.fleets.Blue.ordinary) c.rooms[id].hidden = true; }],
	['car-garden is both ordinary and special', (c) => { c.fleets.Blue.ordinary.push('car-garden'); }],
	['rooms/car-new: no line\'s cars.json has it', (c) => { c.rooms['car-new'] = c.rooms['car-poles']; }],
	['0793 to 0700 isn\'t a run of numbers', (c) => { c.fleets.Blue.numbers = [['0793', '0700']]; }],
	['Orange: its folder needs a cars.json', (c) => { delete c.fleets.Orange; }],
	['Blue: cars: each should be a number', (c) => { delete c.fleets.Blue.each; }]
])('%s', (sentence, spoil) => { expect(checkCars(changed(spoil), [...lines.keys()]).join('\n')).toContain(sentence); });

test('a special car has to be drawn as one', () => {
	expect(checkArt(art, fightContent)).toEqual([]);
	const said = (change: (c: FightContent) => void) => checkArt(art, changed(change)).join('\n');
	expect(said((c) => { c.fleets.Blue!.special['car-new'] = ['0700']; })).toContain('no kind of car is for car-new');
	expect(said((c) => { delete c.fleets.Blue!.own['0754']; })).toContain('car 0754 is laid out by hand here and not in cars.json');
	expect(said((c) => { c.fleets.Blue!.own['0700'] = 'car-poles'; })).toContain('car 0700 is laid out by hand in cars.json and not here');
});
