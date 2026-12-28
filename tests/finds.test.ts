import { describe, expect, test } from 'vitest';
import { checkFight, fightContent } from '../src/content/fight.ts';
import { REAL } from '../src/content/index.ts';
import { byZone, cargo, type Found, kept, leftIn, look, pocket } from '../src/rules/finds.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { money } from '../src/play/words.ts';
import { load } from '../src/play/save.ts';
import { board, f, HOME, light, line, places, RIVET, run, start, stations } from './rules.ts';

const [CARD, TICKET] = (['cents', 'zone'] as const).map((does) => Object.keys(fightContent.finds).find((id) => fightContent.finds[id]!.worth.do === does)!) as [string, string];
const trips = Array.from({ length: 400 }, (_, i) => `7${i}4410`), tripWith = (find: string) => trips.find((t) => cargo(fightContent, t) === find)!;
const arrive = (s: Shift) => { s.run.health = s.run.full; Object.assign(f(s), { growth: [], left: 0.01, jolt: null, nextWave: 1e6 }); run(s, 2); while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); };
/** What turns up so many minutes from home, many times over. */
const finds = (find: string, minutes: number) => Array.from({ length: 200 }, (_, seed) => { const s = start(RIVET, { seed }); s.run.train = { service: tripWith(find) } as never; s.run.out[s.run.at = HOME + 1] = minutes; return look(fightContent, s.run, find).worth; });
const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length;

describe('what a train carries', () => {
	test('is the same for everyone, and one in three has tickets', () => {
		const all = trips.map((t) => cargo(fightContent, t));
		expect(trips.map((t) => cargo(fightContent, t))).toEqual(all);
		expect(all.filter((c) => c === TICKET).length / all.length).toBeCloseTo(1 / 3, 1);
	});
	test('there\'s something to find on foot', () => expect(cargo(fightContent, null)).toBe(CARD));
	test('is worth more farther out', () => {
		for (const find of [CARD, TICKET]) for (const [near, far] of [[1, 6], [6, 12]] as const) expect(mean(finds(find, far))).toBeGreaterThan(mean(finds(find, near)));
		expect(finds(CARD, 1).every((c) => c >= 20 && c % 5 === 0)).toBe(true);
		const { zones } = fightContent.finds[TICKET]!.worth as { zones: string[] };
		expect(new Set(finds(TICKET, 1).map((z) => zones[z]))).toEqual(new Set(['1A', '1']));
	});
});

describe('a trip', () => {
	test('finds things at each new stop, and nothing where it\'s been', () => {
		const s = start();
		board(s, { service: tripWith(TICKET), load: 'quiet' });
		arrive(s); s.ride(120); arrive(s);
		expect(s.run.found.map((x) => x.find)).toEqual([TICKET, TICKET]);
		s.getOff(); light(s);
		board(s, { service: tripWith(CARD), direction: 0, to: stations[0]! });
		arrive(s); s.ride(120); arrive(s);
		expect(s.run).toMatchObject({ at: HOME, found: { length: 2 } });
		s.getOff();
		expect(kept(s.run)).toEqual(s.run.found);
	});
	test('the fuller the car, the more there is in it, and it\'s the car she rode in that counts', () => {
		const loads = Object.keys(fightContent.shifts.loads), amounts = loads.map((load) => { const s = start(); board(s, { service: tripWith(TICKET), load }); arrive(s); return s.run.found.length; });
		expect(amounts).toEqual(loads.map((l) => fightContent.shifts.loads[l]!.finds));
		expect(amounts).toEqual([1, 2, 3]);
		// However full it is, there's only ever one ticket.
		for (const [i, load] of loads.entries()) { const s = start(); board(s, { service: tripWith(TICKET), load }); arrive(s); expect(s.run.found.map((x) => x.find)).toEqual([TICKET, ...Array(i).fill(CARD)]); expect(leftIn(fightContent, tripWith(TICKET), load)).toEqual(s.run.found.map((x) => x.find)); }
		for (const pick of [0, 1]) {
			const s = start();
			board(s, { loads: ['quiet', 'busy', 'packed', 'quiet', 'busy', 'packed'], cars: ['1', '2', '3', '4', '5', '6'] });
			arrive(s);
			const had = s.run.found.length, car = s.steps[pick]!;
			s.ride(120, car.at); arrive(s);
			expect(s.run.found.length - had).toBe(fightContent.shifts.loads[car.load]!.finds);
		}
	});
	test('holding a platform and killing growth earn nothing', () => {
		const s = start();
		s.run.health = s.run.full = 1e6;
		run(s, 70, (t) => ({ x: Math.sin(t), y: 0 }));
		expect(s.run.killed + s.run.paid).toBeGreaterThan(1);
		expect(s.run.found).toEqual([]);
	});
	test('a camp remembers what\'s in your pockets, and an old one had none', () => {
		const s = start();
		board(s); arrive(s); s.getOff(); light(s);
		const camp = s.camp()!, now = { kind: 'day', line: line.id, stations, minutes: line.minutes, places, lit: [...s.run.lit] };
		expect(Shift.wake(fightContent, camp, now)!.run.found).toEqual(s.run.found);
		const { found: _, ...old } = camp;
		expect(Shift.wake(fightContent, old as never, now)!.run.found).toEqual([]);
	});
	test('damage to what was found loses only that', () => {
		const s = start();
		board(s); arrive(s); s.getOff(); light(s);
		const camp = s.camp()!, now = { kind: 'day', line: line.id, stations, minutes: line.minutes, places, lit: [...s.run.lit] }, good = [{ find: CARD, worth: 35 }, { find: TICKET, worth: 0 }], zones = (fightContent.finds[TICKET]!.worth as { zones: string[] }).zones.length;
		const bad = [{ find: 'gone', worth: 1 }, { find: CARD, worth: null }, { find: CARD, worth: -500 }, { find: CARD, worth: 0.5 }, { find: TICKET, worth: zones }, { find: 7, worth: 7 }, { worth: 5 }, null, 'x', []];
		const wake = (found: unknown) => Shift.wake(fightContent, { ...camp, found } as never, now);
		expect(wake([bad[0], good[0], ...bad.slice(1), good[1]])!.run).toMatchObject({ found: good, at: s.run.at, cleared: s.run.cleared });
		for (const found of [null, 7, 'x', {}]) expect(wake(found)!.run.found).toEqual([]);
	});
	test('giving up costs the same as going down, and is told apart', () => {
		const s = start();
		board(s); arrive(s);
		s.giveUp();
		expect(s.run).toMatchObject({ phase: 'over', end: 'gave-up' });
		expect(report(s.run, 'x').end).toBe('gave-up');
		s.getOff();
		expect(s.run.end).toBe('gave-up');
	});
});

describe('skips', () => {
	const { start: START, most, found } = fightContent.shifts.skips;
	test('turn up at new stops, never past what you can hold', () => {
		const after = (skips: number, seed: number) => { const s = start(RIVET, { seed, skips }); board(s); arrive(s); return s.run.skips; };
		const got = Array.from({ length: 200 }, (_, seed) => after(0, seed));
		expect(mean(got)).toBeGreaterThan(found * 0.5);
		expect(mean(got)).toBeLessThan(found * 1.5);
		expect(Math.max(...Array.from({ length: 40 }, (_, seed) => after(most, seed)))).toBe(most);
		expect([start().run.skips, start(RIVET, { skips: 99 }).run.skips]).toEqual([START, most]);
	});
	test('don\'t turn up again where she\'s already been', () => {
		for (let seed = 0; seed < 40; seed++) {
			const s = start(RIVET, { seed });
			board(s); arrive(s);
			s.run.skips = 0;
			s.run.been.push(s.run.at + 1);
			s.ride(120); arrive(s);
			expect(s.run).toMatchObject({ skips: 0, stops: 2 });
		}
	});
	test('are used up on a platform, and only there', () => {
		const s = start(RIVET, { skips: 1 });
		expect([s.skip(), s.skip()]).toEqual([true, false]);
		expect(s.run).toMatchObject({ skips: 0, log: { skipped: 1 } });
		const riding = start();
		board(riding);
		expect(riding.skip()).toBe(false);
		expect(riding.run.skips).toBe(START);
	});
	test('go with you into a camp', () => {
		const s = start();
		board(s); arrive(s); s.getOff(); light(s);
		s.run.skips = 1;
		const now = { kind: 'day', line: line.id, stations, minutes: line.minutes, places, lit: [...s.run.lit] };
		expect(Shift.wake(fightContent, s.camp()!, now)!.run.skips).toBe(1);
		// One from before there were any has what a new game has.
		const { skips: _, ...old } = s.camp()!;
		for (const camp of [old, { ...old, skips: 'x' }, { ...old, skips: -1 }, { ...old, skips: null }]) expect(Shift.wake(fightContent, camp as never, now)!.run.skips).toBe(START);
		expect(Shift.wake(fightContent, { ...old, skips: 0 }, now)!.run.skips).toBe(0);
		expect(Shift.wake(fightContent, { ...old, skips: 99 }, now)!.run.skips).toBe(most);
	});
});

describe('what you keep', () => {
	const card = (worth: number): Found => ({ find: CARD, worth }), ticket = (worth: number): Found => ({ find: TICKET, worth }), all = [card(35), ticket(1), card(610), card(120), ticket(4)];
	test('is all of it if you get home, and half if you don\'t, best first', () => {
		expect(kept({ found: all, end: 'home' })).toEqual(all);
		expect(kept({ found: all, end: 'down' })).toEqual([card(610), card(35), ticket(4)]);
		expect(kept({ found: all, end: 'gave-up' })).toEqual(kept({ found: all, end: 'down' }));
		expect(kept({ found: [], end: 'down' })).toEqual([]);
		expect(kept({ found: [card(35)], end: 'down' })).toEqual([card(35)]);
	});
	test('adds up at home, by zone', () => {
		const purse = pocket(fightContent, { cents: 100, tickets: { 3: 1 } }, all);
		expect(purse).toEqual({ cents: 865, tickets: { 1: 1, 3: 1, 4: 1 } });
		expect(pocket(fightContent, purse, [{ find: 'gone', worth: 5 }, ticket(99)])).toEqual(purse);
	});
	test('lists tickets from the nearest zone out', () => {
		expect(byZone(fightContent, { 10: 1, 2: 3, '1A': 1, gone: 1, 1: 2 }).map(([zone]) => zone)).toEqual(['1A', '1', '2', '10', 'gone']);
	});
	test('is said the way a person would', () => expect([35, 100, 610, 1205].map(money)).toEqual(['35 cents', '$1.00', '$6.10', '$12.05']));
	test('a damaged purse costs only the damaged part', () => {
		const read = (purse: unknown) => load({ getItem: () => JSON.stringify({ version: 2, lit: ['x'], purse }) }).purse;
		expect(read({ cents: 40, tickets: { 3: 2, 4: -1, 5: 'x' } })).toEqual({ cents: 40, tickets: { 3: 2 } });
		for (const broken of [null, 7, { cents: -4 }, { cents: 1.5, tickets: 'abc' }]) expect(read(broken)).toEqual({ cents: 0, tickets: {} });
	});
});

describe('finds are checked', () => {
	const broken = (spoil: (c: typeof fightContent) => void) => { const c = structuredClone(fightContent); spoil(c); return checkFight(c, REAL).join('\n'); };
	test('their words fit, and something can be found on foot', () => {
		expect(broken((c) => { c.finds[CARD]!.text = 'A card'; })).toContain('needs {worth}');
		expect(broken((c) => { c.finds[CARD]!.many = 'Some cards'; })).toContain('needs {worth}');
		expect(broken((c) => { c.shifts.loads.packed!.finds = 0; })).toContain('finds');
		expect(broken((c) => { c.finds[CARD]!.board = 'Old fare cards'; })).toContain('too long for the board');
		expect(broken((c) => { delete c.finds[CARD]!.onFoot; })).toContain('nothing to find on foot');
		for (const bad of [0, 0.5, -1]) for (const key of ['trains', 'most'] as const) expect(broken((c) => { c.finds[TICKET]![key] = bad; }), `${key} ${bad}`).toContain('whole number');
	});
});
