import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { atPlatform, safe } from '../src/rules/fight.ts';
import { farOut } from '../src/rules/growth.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { board, f, HOME, light, line, OPEN, places, RIVET, run, start, stations, STILL } from './rules.ts';

// A trip: out from home to light a station, and back again.

const arrive = (s: Shift) => { s.run.health = s.run.full; Object.assign(f(s), { growth: [], left: 0.01, jolt: null, nextWave: 1e6 }); run(s, 2); while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); };
const BACK = { trip: 'back', direction: 0 as const, to: stations[0]! };
/** On the lit platform one stop out. */
const lit = (more = {}) => { const s = start(RIVET, more); board(s); arrive(s); s.getOff(); light(s); expect(f(s).kind).toBe('stop'); return s; };
const today = (more = {}) => ({ kind: 'day', line: line.id, stations, places, lit: [stations[HOME]!, stations[HOME + 1]!], ...more });

describe('a lit platform', () => {
	test('is safe, however long you stay, and pays nothing', () => {
		const s = lit(), { powers, paid } = structuredClone(s.run);
		expect(safe(f(s))).toBe(true);
		expect(atPlatform(f(s))).toBe(true);
		run(s, 200, (t) => ({ x: Math.sin(t), y: Math.cos(t), special: true, bait: true }));
		expect(f(s)).toMatchObject({ growth: [], coming: [] });
		expect(s.run).toMatchObject({ phase: 'fight', powers, paid });
	});
	test('has trains both ways', () => {
		for (const direction of [0, 1] as const) {
			const s = lit();
			expect(board(s, { direction, to: stations.at(-direction)! })).toBe(true);
			expect([s.run.direction, s.next]).toEqual([direction, stations[HOME + (direction ? 2 : 0)]]);
		}
	});
	test('has a tunnel only where nothing\'s coming, and never off the end of the line', () => {
		const walks = (x: number, tunnels: { down: boolean; up: boolean }) => { const s = lit(); run(s, 6, { x, y: 0, tunnels }); return f(s).kind; };
		expect([walks(1, { down: true, up: false }), walks(1, { down: false, up: true }), walks(-1, { down: true, up: false }), walks(-1, { down: false, up: true })]).toEqual(['stop', 'tunnel', 'tunnel', 'stop']);
		const end = start(RIVET, { home: stations.at(-1)!, lights: true });
		run(end, 6, { x: 1, y: 0, tunnels: OPEN });
		expect(f(end).kind).toBe('home');
	});
});

describe('going back', () => {
	test('getting off at home ends the shift, with what was lit on the way', () => {
		const s = lit();
		board(s, BACK);
		arrive(s);
		expect(s.run).toMatchObject({ phase: 'fork', at: HOME });
		s.getOff();
		expect(s.run).toMatchObject({ phase: 'over', end: 'home' });
		expect(report(s.run, 'x')).toMatchObject({ end: 'home', cleared: [stations[HOME + 1]], from: stations[HOME], to: stations[HOME] });
	});
	test('you can ride on past home', () => {
		const s = lit();
		board(s, BACK);
		arrive(s);
		s.ride(120);
		expect(s.next).toBe(stations[HOME - 1]);
		arrive(s);
		s.getOff();
		expect(f(s).kind).toBe('station');
	});
	test('a station pays once a trip, so going back and forth earns nothing', () => {
		const s = lit(), powers = () => Object.values(s.run.powers).reduce((a, b) => a + b, 0), had = powers();
		for (let i = 0; i < 6; i++) { board(s, i % 2 ? {} : BACK); arrive(s); expect(s.run.phase).toBe('fork'); if (i % 2) s.getOff(); else { s.run.phase = 'fight'; } }
		expect(powers()).toBe(had);
	});
	test('getting off where it\'s lit is a rest, not the end', () => {
		const s = start(RIVET, { lit: [stations[HOME]!, stations[HOME + 1]!] });
		board(s);
		arrive(s);
		s.getOff();
		expect(s.run).toMatchObject({ phase: 'fight', end: null, cleared: [] });
		expect(f(s).kind).toBe('stop');
	});
	test('growth is toughest far from home, and eases off on the way back', () => {
		const far = (at: number, direction: 0 | 1) => { const s = start(); board(s, { direction, to: stations.at(-direction)! }); s.run.at = at; return farOut({ run: s.run, fight: f(s) }); };
		expect([far(HOME, 1), far(HOME + 1, 1), far(HOME + 3, 1), far(HOME + 3, 0), far(HOME + 1, 0)]).toEqual([0, 1, 3, 2, 0]);
		expect(far(HOME - 2, 0)).toBe(2);
	});
});

describe('camp', () => {
	test('can only be made on a lit platform', () => {
		const s = start(RIVET, { lights: true });
		expect(s.camp()).toBeNull();
		run(s, 0.1);
		const out = start();
		expect(out.camp()).toBeNull();
		board(out);
		expect(out.camp()).toBeNull();
	});
	test('picks up where you left off, through a save', () => {
		const s = lit();
		s.run.health = 3;
		const camp = JSON.parse(JSON.stringify(s.camp())), again = Shift.wake(fightContent, camp, today({ kind: 'late' }))!;
		const { powers, weapon, health, been, cleared, stops, at, log, seed } = s.run;
		expect(again.run).toMatchObject({ phase: 'fight', kind: 'late', powers, weapon, health, been, cleared, stops, at, log, seed });
		expect(f(again)).toMatchObject({ kind: 'stop', growth: [] });
		expect(again.camp()).toEqual({ ...camp, ids: expect.any(Number), seed: expect.any(Number) });
		board(again, BACK);
		arrive(again);
		again.getOff();
		expect(again.run).toMatchObject({ end: 'home', cleared: [stations[HOME + 1]] });
	});
	test('the same camp plays out the same way', () => {
		const camp = lit().camp()!, plays = () => { const s = Shift.wake(fightContent, camp, today())!; board(s); run(s, 20, (t) => (t % 2 < 1 ? { x: 1, y: 0 } : STILL)); return JSON.stringify(s.run); };
		expect(plays()).toBe(plays());
	});
	test('one that doesn\'t fit any more is let go', () => {
		const camp = lit().camp()!, wakes = (more: object, now = {}) => Shift.wake(fightContent, { ...camp, ...more }, today(now));
		expect(wakes({})).not.toBeNull();
		for (const spoiled of [{ version: 9 }, { line: 'Purple' }, { at: 'place-nowhere' }, { at: stations[HOME] }, { weapon: 'spoon' }, { health: 0 }, { health: 'x' }]) expect(wakes(spoiled), JSON.stringify(spoiled)).toBeNull();
		expect(wakes({}, { lit: [stations[HOME]!] })).toBeNull();
		expect(wakes({ powers: { ...camp.powers, 'long-gone': 2 } })!.run.powers).toEqual(camp.powers);
	});
});

describe('a lit platform is checked', () => {
	const ID = Object.keys(fightContent.rooms).find((id) => fightContent.rooms[id]!.kind === 'stop')!;
	test('there\'s one, with somewhere to camp', () => expect(fightContent.rooms[ID]!.uses!.map((u) => u.does)).toEqual(['camp']));
});
