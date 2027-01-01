import { describe, expect, test } from 'vitest';
import { fightContent, lines, rails } from '../src/content/index.ts';
import type { Line } from '../src/content/types.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Track } from '../src/rules/state.ts';
import { ahead, between, joins, lay, minutesFrom, onward, stand, stopsFrom } from '../src/rules/track.ts';
import { stretches } from '../src/play/switches.ts';
import { scheduled } from '../src/trains/timetable.ts';
import { dots } from '../src/play/railway.ts';
import { readTrips } from '../src/trains/mbta.ts';
import { alongOf, endsOf, runsOf, stopsApart, stretchesOf, wayOf } from '../src/trains/ways.ts';

// A line that forks: a, b and c, and from there either x and y or p. The list has one branch and then the other.
const LIST = ['a', 'b', 'c', 'x', 'y', 'p'], RUNS = [['a', 'b', 'c', 'x', 'y'], ['a', 'b', 'c', 'p']];
// The same the other way up, with the branches first in the list, and one that forks twice.
const UP = ['p', 'y', 'x', 'c', 'b', 'a'], UP_RUNS = [['y', 'x', 'c', 'b', 'a'], ['p', 'c', 'b', 'a']];
const list = (ids: readonly string[], runs?: string[][]) => ({ stations: ids.map((id) => ({ id, name: id, platforms: [] })), ...(runs && { runs }) }) as unknown as Pick<Line, 'stations' | 'runs'>;
const track = (stations: string[], runs: string[][]): Track => lay({ stations, runs, minutes: stations.map((_, i) => i), places: [{ id: 'all', from: stations[0]!, to: stations.at(-1)!, open: false, madeOf: {}, wears: {} } as never] });
const named = (ids: readonly string[], pairs: readonly (readonly [number, number])[]) => pairs.map(([a, b]) => `${ids[a]}${ids[b]}`);
/** The lines there are that fork. */
const forked = [...lines.values()].filter(({ line }) => line.runs);

describe('the ways along a line', () => {
	test('one that doesn\'t fork has one way, which is the whole list', () => {
		const one = list(['a', 'b', 'c']);
		expect([runsOf(one), stretchesOf(one), alongOf(one)]).toEqual([[[0, 1, 2]], [[0, 1], [1, 2]], [[0, 1]]]);
	});
	test('one that forks has each stretch of track once, a branch at a time, and never one between two branches', () => {
		const down = list(LIST, RUNS), up = list(UP, UP_RUNS);
		expect(named(LIST, stretchesOf(down))).toEqual(['ab', 'bc', 'cx', 'xy', 'cp']);
		expect(alongOf(down)).toEqual([[0, 1, 2, 3], [0, 1, 4]]);
		expect(named(UP, stretchesOf(up))).toEqual(['pc', 'yx', 'xc', 'cb', 'ba']);
		expect(stretches(up as Line)).toEqual(stretchesOf(up));
	});
	test('from one branch to the other is by way of where they meet', () => {
		const down = list(LIST, RUNS), at = (a: string, b: string) => stopsApart(down, LIST.indexOf(a), LIST.indexOf(b));
		expect([at('a', 'a'), at('a', 'y'), at('y', 'p'), at('p', 'y'), at('p', 'c')]).toEqual([0, 4, 3, 3, 1]);
	});
});

describe('going along it, by id', () => {
	const down = track(LIST, RUNS), up = track(UP, UP_RUNS);
	test('where it forks there\'s one way on for each station that could be next, and everywhere else one', () => {
		expect([onward(down, 'c', 1), onward(down, 'b', 1), onward(down, 'c', 0), onward(down, 'x', 0)]).toEqual([['y', 'p'], ['y'], ['a'], ['a']]);
		expect([onward(up, 'c', 0), onward(up, 'c', 1), onward(up, 'y', 0), onward(up, 'a', 1)]).toEqual([['y', 'p'], ['a'], [], []]);
	});
	test('going somewhere keeps to the branch it\'s on', () => {
		expect([ahead(down, 'b', 1, 'p'), ahead(down, 'b', 1, 'y'), ahead(down, 'p', 0)]).toEqual([['c', 'p'], ['c', 'x', 'y'], ['c', 'b', 'a']]);
		expect(between(down, 'p', 'a')).toEqual({ way: 0, stops: ['c', 'b', 'a'] });
		expect([between(down, 'p', 'y'), between(down, 'a', 'a')]).toEqual([null, null]);
	});
	test('how far it is, and where she\'d get on a line, go over every line she could change to', () => {
		const other = { stations: ['m', 'b', 'n'], minutes: [0, 1, 2] }, all = { one: { stations: LIST, runs: RUNS }, other };
		expect(stopsFrom(['m'], all)).toEqual({ m: 0, b: 1, a: 2, c: 2, n: 2, x: 3, p: 3, y: 4 });
		const lines = { one: down, other: track(other.stations, [other.stations]) };
		expect([joins({ lines, home: 'm', out: { m: 0, b: 1, n: 2, a: 2, c: 2, x: 3, p: 3, y: 4 } }, 'one'), joins({ lines, home: 'm', out: { m: 3, b: 2, n: 3, a: 1, c: 1, x: 0, p: 2, y: 1 } }, 'one')]).toEqual(['b', 'x']);
	});
});

describe.each(forked.map((f) => [f.line.name, f] as const))('%s', (_, folder) => {
	const { line, timetable } = folder, ids = line.stations.map((s) => s.id), runs = runsOf(line), laid = lay(rails(folder)), fork = ids.find((id) => ([0, 1] as const).some((way) => onward(laid, id, way).length > 1))!, side = ([0, 1] as const).find((way) => onward(laid, fork, way).length > 1)!;
	/** A shift standing on its platform where it forks. */
	const there = (more: Partial<Parameters<typeof Shift.start>[1]> = {}) => {
		const shift = Shift.start(fightContent, { seed: 1, weapon: Object.keys(fightContent.weapons)[0]!, kind: 'day', lines: { [line.id]: rails(folder) }, line: line.id, home: fork, lit: [fork], ...more });
		shift.run.at = stand(shift.run.lines, line.id, fork, side);
		return shift;
	};
	const day = scheduled(line, timetable, ids.indexOf(fork), Date.parse('2026-12-29T14:00:00Z'), Date.parse('2026-12-29T17:00:00Z')).filter((d) => d.direction === side);

	test('every station is on a way, every way goes along the list in order, and trains run to each end', () => {
		expect(new Set(runs.flat())).toEqual(new Set(ids.keys()));
		for (const run of runs) expect(run).toEqual(run.toSorted((a, b) => a - b));
		const ends = new Set(day.map((d) => d.to));
		for (const end of onward(laid, fork, side)) expect(ends, end).toContain(ids.indexOf(end));
	});
	test('no train calls at two branches', () => {
		for (const d of day) expect(runs.some((run) => [...d.stops.keys()].every((i) => run.includes(i))), d.trip).toBe(true);
	});
	test('a train that\'s coming into the fork from a branch is known to be on that one, by the timetable', () => {
		// Its stops from there on are the same whichever branch it's on.
		const back = side ? 0 : 1 as const, past = ids.indexOf(fork);
		const near = (r: number) => { const run = runs[r]!; return run[run.indexOf(ids.indexOf(fork)) + (side ? 1 : -1)]!; };
		for (const r of runs.keys()) {
			const all = scheduled(line, timetable, near(r), Date.parse('2026-12-29T14:00:00Z'), Date.parse('2026-12-29T16:00:00Z')).filter((d) => d.direction === back && d.stops.has(past));
			expect(all.length).toBeGreaterThan(2);
			const right = all.filter((d) => wayOf(line, timetable, back, [...d.stops.keys()].slice([...d.stops.keys()].indexOf(past)), d.stops.get(past)!) === r).length;
			expect(right / all.length, ids[near(r)]).toBeGreaterThan(0.9);
		}
	});
	test('a train coming into the fork that isn\'t in the timetable is on the branch its platform says', () => {
		const at = ids.indexOf(fork), back: 0 | 1 = side ? 0 : 1, past = ids.slice().filter((id) => runs.every((run) => run.includes(ids.indexOf(id))) && id !== fork), now = Date.parse('2026-12-29T15:00:00Z'), own = line.apart![fork]!, [next] = past.toSorted((a, b) => Math.abs(ids.indexOf(a) - at) - Math.abs(ids.indexOf(b) - at));
		expect(own.flat().toSorted()).toEqual(line.stations[at]!.platforms.filter((p) => own.flat().includes(p)).toSorted());
		for (const [r, platforms] of own.entries()) for (const platform of platforms) {
			const row = (stop: string, minutes: number) => ({ id: stop, attributes: { direction_id: back, arrival_time: new Date(now + minutes * 6e4).toISOString(), departure_time: new Date(now + minutes * 6e4 + 2e4).toISOString() }, relationships: { trip: { data: { id: 'ADDED-1' } }, stop: { data: { id: stop } } } });
			const live = readTrips(line, { data: [row(platform, 1), row(line.stations[ids.indexOf(next!)]!.platforms[0]!, 4)] });
			expect(dots(line, timetable, now, live).map((d) => d.run), platform).toEqual([r]);
		}
		// Where it calls comes first: one that's going to a branch is on that one.
		for (const [r, run] of runs.entries()) { const end = side ? run.at(-1)! : run[0]!; expect(wayOf(line, timetable, side, [at, end], null, runs.length - 1 - r)).toBe(r); }
	});
	test('the ends of a stretch are a station on each branch it takes in, after the one they all lead to', () => {
		const end = (r: number) => ids[side ? runs[r]!.at(-1)! : runs[r]![0]!]!, far = ids[side ? runs[0]![0]! : runs[0]!.at(-1)!]!, both = runs.map((_, r) => end(r)), stretch = (some: readonly number[]) => ids.filter((_, i) => some.includes(i));
		const branch = (run: readonly number[]) => (side ? run.slice(run.indexOf(ids.indexOf(fork))) : run.slice(0, run.indexOf(ids.indexOf(fork)) + 1));
		expect(endsOf(line, ids)).toEqual([[far], both]);
		expect(endsOf(line, stretch(runs.flatMap(branch)))).toEqual([[fork], both]);
		for (const [r, run] of runs.entries()) expect(endsOf(line, stretch(branch(run))).flat().toSorted()).toEqual([fork, end(r)].toSorted());
		expect(endsOf(line, [])).toEqual([]);
	});
	test('she can walk to either station that\'s next, and set off for the one she picks', () => {
		const next = onward(laid, fork, side).map((by) => ahead(laid, fork, side, by)[0]!);
		expect(there().walks(side)).toEqual(next);
		expect(there().walks(side ? 0 : 1)).toHaveLength(1);
	});
	test('a bus goes along each branch that\'s closed, and not the one that isn\'t', () => {
		const shift = there(), ends = onward(laid, fork, side), [one] = ends, first = ahead(laid, fork, side, one);
		shift.run.buses = [[fork, ...first]];
		expect(shift.buses.map(({ way, by }) => ({ way, by }))).toEqual([{ way: side, by: one }]);
		shift.run.buses = [[]];
		expect(shift.buses.filter((b) => b.way === side).map((b) => b.by)).toEqual(ends);
	});
	test('home is the same number of minutes off however its list is ordered', () => {
		const r = rails(folder), out = minutesFrom([fork], { [line.id]: r }, 3), at = (id: string) => r.minutes[ids.indexOf(id)]!;
		for (const id of ids) if (ahead(laid, fork, 0, id).length || ahead(laid, fork, 1, id).length) expect(out[id], id).toBeCloseTo(Math.abs(at(id) - at(fork)));
	});
});
