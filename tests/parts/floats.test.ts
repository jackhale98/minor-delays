import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { drifts, type Floats, pace, SLOWS, wrong } from '../../src/rules/parts/floats.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { inWater } from '../../src/rules/surroundings.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, hereOf, outAndBack, partOf, place } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.does?.some((p) => p.do === 'floats'))!, PART = partOf(ROOM, 'floats');
// Somewhere along the middle of the floor, with room for two.
everywhere((room): Floats => { const y = Math.round((room.top + room.bottom) / 2); return { ...PART, rows: [y - 9, y + 9], from: 20, at: [[50, y], [Math.round(room.width * 0.6), y]], long: 24, deep: 12 }; });

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), boats = (s: Shift) => f(s).things.filter((t) => t.floats);
/** In there with the nests asleep, and her out of everybody's way. */
function there() {
	const { s, here } = at('floats');
	f(s).growth = f(s).growth.filter((e) => e.nest);
	f(s).does = f(s).does.filter((h) => h.part.do === 'floats');
	Object.assign(s.run, { health: 1e3, full: 1e3 });
	place(s, 90, ROOM.bottom - 6);
	s.step(STILL);
	return { s, here };
}
const wait = (s: Shift, seconds: number, each = () => {}) => { for (let t = STEP / 2; t < seconds; t += STEP) { f(s).player.fire = 9; f(s).coming = []; s.step(STILL); each(); } };

describe('what floats', () => {
	test('it goes along with the water, which slows down, stops and runs the other way', () => {
		const { s, here } = there(), middle = PART.turns / 2, now = () => boats(s).map((t) => t.x);
		here.now.left = middle + 1;
		let was = now();
		wait(s, 1);
		for (const [i, x] of now().entries()) expect(x - was[i]!).toBeCloseTo(PART.way * PART.speed, 1);
		here.now.left = 0.2;
		was = now();
		wait(s, 0.1);
		for (const [i, x] of now().entries()) expect(Math.abs(x - was[i]!)).toBeLessThan(PART.speed * 0.02);
		here.now.left = 0.01;
		wait(s, SLOWS + 1);
		for (const [i, x] of now().entries()) expect((x - was[i]!) * PART.way).toBeLessThan(-PART.speed);
	});
	test('it\'s slow at both ends of a turn, and full speed in between', () => {
		const T = PART.turns;
		expect([T, T - SLOWS / 2, T / 2, SLOWS / 2, 0].map((left) => pace(left, T))).toEqual([0, 0.5, 1, 0.5, 0]);
	});
	test('where it says one\'s going to be is where it gets to, past a turn or two', () => {
		for (const left of [0.5, 1.7, 4, PART.turns - 0.5]) for (const later of [0.4, 2, 5]) {
			const { s, here } = there();
			here.now.left = left;
			s.step(STILL);
			const [, t] = boats(s), was = t!.x, off = drifts(t!.floats!, later);
			wait(s, later);
			expect(t!.x - was, `${left} ${later}`).toBeCloseTo(off, 0);
		}
	});
	test('only its own rows are wet', () => {
		const { s } = there(), [top, bottom] = PART.rows, x = ROOM.width - 60;
		expect([top - 4, (top + bottom) / 2, bottom + 4].map((y) => inWater(sim(s), { x, y }))).toEqual([false, true, false]);
		expect(inWater(sim(s), { x: PART.from - 6, y: (top + bottom) / 2 })).toBe(false);
	});
	test('she can walk straight through one, and it gets out of her way', () => {
		const { s } = there(), [t] = boats(s);
		s.run.tools.push('rubber-boots');
		place(s, t!.x, ROOM.bottom - 10);
		for (let i = 0; i < 150; i++) { f(s).coming = []; s.step({ x: 0, y: -1 }); }
		expect(f(s).player.y).toBeLessThan(PART.rows[0]);
	});
	test('they never get on top of each other, or out of the water', () => {
		const { s } = there(), [top, bottom] = PART.rows;
		put(s, CRAWLER, 300, 130, { health: 1e3, full: 1e3 });
		wait(s, 40, () => {
			const all = boats(s);
			for (const { box } of all) { const [l, a, r, b] = box!; expect(l >= PART.from - 1 && r <= ROOM.width + 1 && a >= top - 1 && b <= bottom + 1, JSON.stringify(box)).toBe(true); }
			for (const [i, t] of all.entries()) for (const o of all.slice(i + 1)) expect(Math.abs(t.x - o.x) >= PART.long - 2 || Math.abs(t.y - o.y) >= PART.deep - 2).toBe(true);
		});
	});
	test('they\'ve gone on without her when she comes back in, and there\'s only one of each', () => {
		const { s } = there();
		wait(s, 3);
		const was = boats(s).map((t) => t.x);
		outAndBack(s);
		s.step(STILL);
		expect(boats(s)).toHaveLength(PART.at.length);
		expect(f(s).things.filter((t) => t.kind === PART.water)).toHaveLength(1);
		for (const [i, t] of boats(s).entries()) expect(Math.abs(t.x - was[i]!)).toBeLessThan(3);
	});
	test('they\'re still there with the lights on, and the water does nothing to anybody', () => {
		const { s } = there();
		f(s).things = f(s).things.filter((t) => !t.floats && t.kind !== PART.water);
		f(s).nests = 0;
		f(s).growth = [];
		s.step(STILL);
		expect(hereOf(s, 'floats').now.boats).toHaveLength(PART.at.length);
		expect(boats(s)).toHaveLength(PART.at.length);
		expect(f(s).things.find((t) => t.kind === PART.water)!.still).toBe(true);
	});
	test('its file can\'t put one out of the water, have it stop her, or turn before it\'s got going', () => {
		const solid = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.solid)!, bad = (more: Partial<Floats>) => wrong(fightContent, { ...PART, ...more }, ROOM).length;
		expect([bad({}), bad({ at: [[120, ROOM.bottom]] }), bad({ thing: solid }), bad({ water: PART.thing }), bad({ turns: SLOWS })]).toEqual([0, 1, 1, 1, 1]);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
	});
});
