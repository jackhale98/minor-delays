import { describe, expect, test } from 'vitest';
import { fightContent, lines } from '../src/content/index.ts';
import { lamps, since, stretches } from '../src/play/switches.ts';
import { leftIn } from '../src/rules/finds.ts';
import { STEP } from '../src/rules/fight.ts';
import { begin, cleared, type Hand, type Light, RULES, step, type Stretch, type Switchboard } from '../src/rules/switchboard.ts';
import { dots } from '../src/play/railway.ts';
import { board } from '../src/trains/board.ts';
import { readTrips } from '../src/trains/mbta.ts';
import { board as onto, f, HOME, start, stations } from './rules.ts';
import late from './recorded/predictions-blue-late.json' with { type: 'json' };

/** Five stations in a row, and one with a branch at its third station. */
const ROW: Stretch[] = [[0, 1], [1, 2], [2, 3], [3, 4]], FORK: Stretch[] = [...ROW, [2, 5], [5, 6]];
const train = (on: number, at = 0.5, more: Partial<Light> = {}): Light => ({ id: 'hers', on, at, load: 3, coming: true, ...more });
/** Plays on for some seconds, and collects everything that happened. `cut` is asked ten times a second. */
function play(s: Switchboard, line: Stretch[], hand: Partial<Hand>, seconds: number, cut: (s: Switchboard) => number | undefined = () => undefined) {
	const all = [];
	for (let i = 0; i < seconds / STEP; i++) { step(s, line, { here: 0, mine: 'hers', lights: [train(2)], since: line.map(() => 4), ...hand, cut: i % 6 ? undefined : cut(s) }, STEP); all.push(...s.happened); }
	return all;
}
/** One growth, wide awake, and nothing else coming up. */
const lone = (line: Stretch[], on: number, at: number) => { const s = begin(1, line.length); s.time = 1; s.next = 1e6; s.growth = [{ id: 1, on, at, asleep: 0, starved: 0 }]; return s; };

describe('the switchboard', () => {
	test('the same start, trains and cuts always play out the same way', () => {
		const go = (seed: number) => { const s = begin(seed, ROW.length); play(s, ROW, {}, 40, ({ time }) => Math.floor(time) % ROW.length); return s; };
		expect(go(5)).toEqual(go(5));
		expect(go(5)).not.toEqual(go(6));
	});
	test('left alone, growth gets to her platform and onto her train', () => {
		const s = begin(3, ROW.length), all = play(s, ROW, {}, 60);
		expect(all.some((h) => h.type === 'arrived')).toBe(true);
		expect(s.trains.hers!.now).toBe(RULES.full);
		expect(cleared(s.trains.hers)).toBe(0);
	});
	test('growth starves where it\'s been dark long enough, and gets out if it\'s near the edge', () => {
		const [middle, edge] = [0.5, 0.05].map((at) => { const s = lone(ROW, 2, at); play(s, ROW, { lights: [] }, RULES.dark, ({ time }) => (time < 1.1 ? 2 : undefined)); return s; });
		expect(middle!.growth).toEqual([]);
		expect(edge!.growth).toMatchObject([{ on: 1 }]);
	});
	test('a cut ends by itself, before any real train would have to stop, and never moves one', () => {
		const s = begin(1, ROW.length), lights = [train(1), train(2, 0.3, { id: 'other', coming: false })], was = structuredClone(lights);
		s.time = 1; s.next = 1e6;
		const all = play(s, ROW, { lights }, RULES.dark + 0.1, ({ time }) => (time < 1.1 ? 1 : undefined));
		expect(all.map((h) => h.type)).toEqual(['cut', 'shaken', 'back']);
		expect(s.dark).toEqual([0, 0, 0, 0]);
		expect(lights).toEqual(was);
		// One's let go of hers, and it's drawing hard now.
		expect(s.trains.hers).toMatchObject({ now: 2, was: 3 });
		expect(s.trains.hers!.pull).toBeGreaterThan(0);
	});
	test('there are only so many cuts at once, and a switch has to cool', () => {
		const s = begin(1, ROW.length), all = play(s, ROW, {}, 0.9, () => 0);
		expect(all.filter((h) => h.type === 'cut')).toHaveLength(1);
		const t = begin(1, ROW.length), more = play(t, ROW, {}, 0.5, ({ dark }) => dark.findIndex((d) => !d));
		expect(more.filter((h) => h.type === 'cut')).toHaveLength(RULES.most);
	});
	test('growth finds its way from a branch', () => {
		const s = lone(FORK, 5, 0.9), been = new Set<number>();
		for (let i = 0; i < 90 && s.growth.length; i++) { play(s, FORK, { lights: [] }, 0.5); for (const g of s.growth) been.add(g.on); }
		expect([...been]).toEqual([5, 4, 1, 0]);
		expect(s.growth).toEqual([]);
	});
	test('over a real evening\'s trains, it\'s lost by leaving it and won by keeping the way clear', () => {
		const { line, timetable } = lines.get('Blue')!, all = stretches(line), here = HOME, now = Date.parse('2026-12-29T17:20:20-05:00'), rows = board(line, timetable, here, now, null), hers = rows.find((r) => r.at - now > 60e3)!;
		const ends = (seed: number, careful: boolean) => {
			const s = begin(seed, all.length);
			for (let i = 0; i < ((hers.at - now) / 1e3 - 10) / STEP; i++) {
				const at = now + i * STEP * 1e3; if (i % 60 === 0) lights = lamps(line, timetable, at, null, rows.filter((r) => r.at >= at), here);
				const mine = lights.find((l) => l.id === hers.service)!, near = s.growth.filter((g) => !s.hot[g.on] && g.at > 0.3 && g.at < 0.7 && Math.abs(g.on + g.at - here) < 3), close = s.growth.some((g) => Math.abs(g.on + g.at - mine.on - mine.at) < 1.2);
				step(s, all, { here, mine: hers.service, lights, since: since(line, lights), cut: !careful || i % 20 || s.fuses < 1 ? undefined : near[0]?.on ?? (s.trains[hers.service]?.now && !close ? mine.on : undefined) }, STEP);
			}
			return cleared(s.trains[hers.service]);
		};
		let lights = lamps(line, timetable, now, null, rows, here);
		const mean = (careful: boolean) => [1, 2, 3, 4, 5].reduce((sum, seed) => sum + ends(seed, careful), 0) / 5;
		expect(mean(false)).toBe(0);
		expect(mean(true)).toBeGreaterThan(0.6);
	});
	test('the trains on it are the ones on the sign, and hers is never past her before it\'s gone', () => {
		const { line, timetable } = lines.get('Blue')!, live = readTrips(line, late as never), t0 = Date.parse(late.recorded);
		let standing = 0;
		for (let here = 1; here < line.stations.length - 1; here++) for (let now = t0; now < t0 + 6 * 6e4; now += 5e3) {
			const rows = board(line, timetable, here, now, live), all = lamps(line, timetable, now, live, rows, here), out = dots(line, timetable, now, live);
			// The first train each way on the sign is always there, and everything else is a train that's really out.
			for (const way of [0, 1]) { const next = rows.find((r) => r.direction === way); if (next) expect(all.filter((l) => l.row?.trip === next.trip)).toHaveLength(1); }
			expect(all.filter((l) => !l.parked)).toHaveLength(out.length);
			for (const l of all) if (l.row) { expect(l.direction ? l.on + 1 : -l.on).toBeLessThanOrEqual(l.direction ? here : -here); if (out.some((d) => d.trip === l.row!.trip && d.at === here)) standing++; }
		}
		expect(standing).toBeGreaterThan(0);
	});
	test('a good game takes a little off the ride, or leaves one more thing on a quiet one', () => {
		const { loads } = fightContent.shifts, load = (lit: string) => Object.keys(loads).find((id) => loads[id]!.lit === lit)!, ride = (lit: string, done?: number) => { const s = start(undefined, { lit: stations.slice(HOME, HOME + 3) }); onto(s, { load: load(lit), cleared: done }); return s; };
		const [left, good] = [ride('each'), ride('each', 1)];
		expect(f(good).load / f(left).load).toBeCloseTo(0.75);
		expect(f(ride('each', 0.5)).load).toBeGreaterThan(f(good).load);
		expect(good.run.found).toEqual(left.run.found);
		expect(ride('sit', 0.9).run.found).toEqual([]);
		expect(ride('sit', 1).run.found.map((x) => x.find)).toEqual([leftIn(fightContent, 'test', load('sit'), 1).at(-1)]);
	});
});
