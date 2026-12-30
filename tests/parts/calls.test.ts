import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { soon } from '../../src/rules/parts.ts';
import { type Calls, carsOf } from '../../src/rules/parts/calls.ts';
import { doorways, due } from '../../src/rules/parts/doors.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { did, f, put, run, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { aboard, apart, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

everywhere((room) => fitted(room, (left, top, right, bottom): Calls => ({ do: 'calls', thing: 'toy-train', cars: 2, long: 12, gap: 2, wide: 10, around: [left, top, right, bottom], pace: 60, early: 1.5, trips: { growth: 1, her: 0.3, damage: 1 } })));

describe('a toy train that runs to time', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), middle = ({ width, top, bottom }: ReturnType<typeof f>) => ({ x: width / 2, y: (top + bottom) / 2 });
	/** Runs until something's so, and says how long that took. */
	const until = (s: Shift, so: () => boolean, most = 60) => { let t = 0; for (; t < most && !so(); t += STEP) { f(s).growth = []; f(s).coming = []; run(s, STEP); } return t; };
	/** The spot on its track that it's going to reach first, a little way ahead of it. */
	const ahead = (s: Shift) => { const [front] = carsOf(s, hereOf(s, 'calls')); return { x: front!.x + front!.dx * 40, y: front!.y }; };
	const moving = () => { const all = aboard('calls'); place(all.s, middle(f(all.s)).x, middle(f(all.s)).y); until(all.s, () => all.here.now.speed > 60 && Math.abs(carsOf(all.s, all.here)[0]!.dy) < 0.01 && carsOf(all.s, all.here)[0]!.x > 120 && carsOf(all.s, all.here)[0]!.x < 330); return all; };

	test('it has its doors open at the right pair before the chime, every time, whichever way the train\'s going', () => {
		for (const direction of [1, 0] as const) {
			const { s, here } = aboard('calls');
			s.run.direction = direction;
			for (let i = 0; i < 5; i++) {
				until(s, () => (due(sim(s))?.left ?? 9) < 0.6 && !due(sim(s))!.open);
				const { x } = due(sim(s))!;
				expect([direction, i, here.now.open], `at ${here.now.at}`).toEqual([direction, i, true]);
				expect(Math.min(...carsOf(s, here).map((c) => Math.abs(c.x - x)))).toBeLessThan(2);
				until(s, () => !!doorways(f(s))[0]);
				expect(doorways(f(s))[0]!.now.x).toBe(x);
				until(s, () => !doorways(f(s))[0]);
			}
		}
	});
	test('it trips growth that\'s on the track and does it a little harm', () => {
		const { s, here } = moving(), { x, y } = ahead(s), e = put(s, CRAWLER, x, y, { stun: 0.4 }), was = e.health, all: Happened[] = [];
		place(s, x < 224 ? 430 : 18, f(s).bottom - 4);
		for (let t = 0; t < 1.5 && e.health === was; t += STEP) all.push(...run(s, STEP, { x: x < 224 ? 1 : -1, y: 0 }));
		expect(e.stun).toBeGreaterThan(0.2);
		expect(e.health).toBe(was - here.part.trips.damage);
		expect(rang(all, partOf(fightContent.rooms['car-train-set']!, 'calls').trips.sounds!.comes!)).toBe(1);
	});
	test('it trips her for a moment and never costs her anything, and she can jump it', () => {
		for (const dash of [false, true]) {
			const { s } = moving(), { x, y } = ahead(s), { health } = s.run;
			place(s, x, y);
			let thrown = 0;
			for (let t = 0; t < 1.4; t += STEP) {
				const near = dash && Math.min(...soon(sim(s), f(s).player).map((o) => o.left)) < 0.05;
				run(s, STEP, near ? { x: 0, y: 1, dash: true } : STILL);
				if (f(s).player.thrown > 0) thrown += STEP;
			}
			expect([thrown > 0, thrown < 0.5, s.run.health]).toEqual([!dash, true, health]);
		}
	});
	test('standing still it does nothing to anybody', () => {
		const { s, here } = aboard('calls');
		until(s, () => here.now.open);
		const on = carsOf(s, here)[0]!, e = put(s, CRAWLER, on.x, on.y, { stun: 9 }), { health } = e, all: Happened[] = [];
		place(s, on.x - 9, on.y);
		all.push(...run(s, 0.4, { x: -0.01, y: 0 }));
		expect([rang(all, here.part.trips.sounds!.comes!), e.health, f(s).player.thrown]).toEqual([0, health, 0]);
	});
	test('says when it\'ll be anywhere on its track, and never for anywhere off it', () => {
		const { s, here } = moving(), to = ahead(s), left = Math.min(...soon(sim(s), to).map((o) => o.left)), t = until(s, () => carsOf(s, here).some((c) => apart(c, to) < here.part.long / 2 + 5));
		expect(t).toBeCloseTo(left, 0);
		expect(soon(sim(s), middle(f(s)))).toEqual([]);
	});
	test('it stands with the real one while something\'s holding its doors', () => {
		const { s, here } = aboard('calls');
		until(s, () => (doorways(f(s))[0]?.left ?? 1) <= 0);
		put(s, 'door-holder', doorways(f(s))[0]!.now.x, f(s).top + 8, { stun: 0, health: 1e6 });
		f(s).player.safe = 1e6;
		place(s, 30, f(s).bottom - 4);
		const { at } = here.now;
		run(s, 12, (t) => ({ x: Math.sin(t * 9), y: 0 }));
		expect([here.now.at, here.now.open]).toEqual([at, true]);
	});
	test('it all stays on the floor and on its track', () => {
		const { s, here } = aboard('calls'), { around: [l, t, r, b], wide } = here.part;
		for (let i = 0; i < 30 * 60; i++) { f(s).growth = []; f(s).coming = []; run(s, STEP); for (const c of carsOf(s, here)) expect(c.x > l - wide && c.x < r + wide && c.y > t - 3 && c.y < b + 3).toBe(true); }
	});
	test('a file with one that\'s too long, or a line off the floor, says so', () => {
		const say = (change: Partial<Calls>) => { const c = structuredClone(fightContent), part = partOf(c.rooms['car-train-set']!, 'calls'); Object.assign(part, change); return checkFight(c, REAL).join(' '); };
		expect(say({})).toBe('');
		expect(say({ cars: 40 })).toMatch(/too long for its track/);
		expect(say({ other: 158 })).toMatch(/its other line runs off the floor/);
	});
	test('it goes by on time in a whole ride, whatever else happens', () => { const { s } = aboard('calls'); expect(did(run(s, 40, STILL), 'opens')).toBeGreaterThan(2); });
});
