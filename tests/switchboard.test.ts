import { describe, expect, test } from 'vitest';
import { PLAYERS, sit } from '../src/bots/switchboard.ts';
import { contentProblems, fightContent, lines, rideable } from '../src/content/index.ts';
import { boardFor, switchboards } from '../src/content/switchboard.ts';
import type { Place } from '../src/rules/content.ts';
import { load } from '../src/play/save.ts';
import { type Lamp, lamps, since, soonest, stretches, Switches } from '../src/play/switches.ts';
import { leftIn } from '../src/rules/finds.ts';
import { STEP } from '../src/rules/fight.ts';
import { begin, type Board, type Clack, cleared, type Crawler, hard, type Hand, keeps, type Knack, type Light, putAway, RULES, step, type Stretch, type Switchboard, ways } from '../src/rules/switchboard.ts';
import { dots } from '../src/play/railway.ts';
import { board } from '../src/trains/board.ts';
import { readTrips } from '../src/trains/mbta.ts';
import { alongOf, runsOf } from '../src/trains/ways.ts';
import { board as onto, f, HOME, start, stations } from './rules.ts';
import late from './recorded/predictions-blue-late.json' with { type: 'json' };

const { growth, picks } = switchboards;
/** Five stations in a row, and one with a branch at its third station. */
const ROW: Stretch[] = [[0, 1], [1, 2], [2, 3], [3, 4]], FORK: Stretch[] = [...ROW, [2, 5], [5, 6]], { dark, starve } = RULES;
const plain = { speed: 1, counts: 1, share: 1 }, knack = (does: Knack) => ({ name: '', text: '', does });
const BOARD: Board = {
	order: ['plain'], kinds: { plain, darts: { ...plain, does: { do: 'dart', far: 1.1, lasts: 8 } }, big: { ...plain, counts: 2, speed: 3, does: { do: 'straddle', stands: 5 } } },
	picks: { tie: knack({ do: 'tie', costs: 0.25 }), roll: knack({ do: 'roll', lasts: 3 }), burst: knack({ do: 'burst', of: 3 }), cool: knack({ do: 'cool', of: 3 }), follow: knack({ do: 'follow', near: 0.3 }), plow: knack({ do: 'plow' }) }
};
/** One that's nearly in, so nothing new comes up. */
const train = (on: number, at = 0.5, more: Partial<Light> = {}): Light => ({ id: 'one', on, at, load: 0, next: [{ to: on, left: 3 }], ...more });
/** Plays on for some seconds, and collects everything that happened. `cut` is asked at every step. */
function play(s: Switchboard, line: Stretch[], hand: Partial<Hand>, seconds: number, cut: (s: Switchboard) => number | undefined = () => undefined, on = BOARD) {
	const all: Clack[] = [];
	for (let i = 0; i < seconds / STEP; i++) { step(s, line, on, { mine: null, lights: [train(0)], since: line.map(() => 4), ...hand, cut: cut(s) }, STEP); all.push(...s.happened); }
	return all;
}
const types = (all: Clack[]) => all.map((h) => h.type), once = (on: number) => { let done = false; return () => { if (done) return undefined; done = true; return on; }; };
/** A round with these to look after, long enough to be missed. */
const round = (...all: Light[]) => ({ trains: all.map((l) => ({ train: l.id, to: l.next[0]!.to, left: 100, had: 0 })), left: 100, whole: 100, last: false, worth: all.length, since: 0 });
/** A train marked, some growth wide awake, and nothing else coming up. */
function lone(line: Stretch[], to: Light, all: Partial<Crawler>[]) {
	const s = begin(1, line.length);
	s.job = round(to);
	s.next = 1e6; s.jobs = 2; s.met = Object.keys(BOARD.kinds); s.time = 1;
	s.growth = all.map((g, i) => ({ id: i + 1, kind: 'plain', on: 0, at: 0.5, asleep: 0, starved: 0, age: 0, dart: 0, back: 0, node: null, ...g }));
	return s;
}

describe('the switchboard', () => {
	test('the same start, trains and cuts always play out the same way', () => {
		const go = (seed: number) => { const s = begin(seed, ROW.length); play(s, ROW, { lights: [train(1, 0.5, { next: [{ to: 1, left: 60 }] })] }, 40, ({ time }) => Math.floor(time) % ROW.length); return s; };
		expect(go(5)).toEqual(go(5));
		expect(go(5)).not.toEqual(go(6));
	});
	test('growth goes for the train that\'s marked, and gets on it', () => {
		const lights = [train(3), train(0, 0.5, { id: 'other' })], s = lone(ROW, lights[0]!, [{ on: 1 }]), all = play(s, ROW, { lights }, 20);
		expect(types(all)).toEqual(['boarded']);
		expect([s.trains.one!.now, s.trains.other!.now]).toEqual([1, 0]);
	});
	test('it finds its way from a branch, and onto one', () => {
		for (const [from, to, way] of [[5, 0, [5, 4, 1, 0]], [0, 5, [0, 1, 4, 5]]] as const) {
			const s = lone(FORK, train(to), [{ on: from }]), been = new Set<number>();
			for (let i = 0; i < 90 && s.growth.length; i++) { play(s, FORK, { lights: [train(to)] }, 0.5); for (const g of s.growth) been.add(g.on); }
			expect([...been]).toEqual(way);
			expect(s.trains.one!.now).toBe(1);
		}
	});
	test('with a train on each branch it goes for the nearer, and turned back from one it comes off that branch and goes for the other', () => {
		const lights = [train(3, 0.5), train(5, 0.5, { id: 'two' })], on = (from: number, at: number) => { const s = lone(FORK, lights[0]!, [{ on: from, at, to: lights[+(from === 5)]!.id }]); s.job = round(...lights); return s; };
		const up = on(2, 0.5), all = play(up, FORK, { lights }, 30);
		expect([types(all), up.trains.one!.now]).toEqual([['boarded'], 1]);
		// The way in front of it's shut just as it gets there.
		const back = on(2, 0.9), been = new Set<number>(), cut = once(3);
		for (let i = 0; i < 120 && back.growth.length; i++) { play(back, FORK, { lights }, 0.5, cut); for (const g of back.growth) been.add(g.on); }
		expect([[...been], back.turned, back.trains.one!.now, back.trains.two!.now]).toEqual([[2, 4, 5], 1, 0, 1]);
	});
	test('one that\'s astride the station where the line forks goes with any two of the three dark, and not with one', () => {
		for (const some of [[1, 2], [1, 4], [4, 2], [1], [2], [4]]) {
			const s = lone(FORK, train(0), [{ on: some[0]!, at: FORK[some[0]!]![0] === 2 ? 0 : 1, kind: 'big', node: 2 }]), left = [...some];
			play(s, FORK, {}, starve + 0.5, () => left.shift());
			expect(s.growth.length, `${some}`).toBe(some.length > 1 ? 0 : 1);
		}
	});
	test('another train sweeps the stretch it\'s about to go onto, round the corner from a branch too', () => {
		const s = lone(FORK, train(0), [{ on: 1 }, { on: 2 }]), other = train(4, 0.5, { id: 'other', next: [{ to: 2, left: 5 }, { to: 1, left: 30 }] });
		s.picks = ['plow'];
		play(s, FORK, { lights: [train(0), other] }, 1.5, once(4));
		expect(s.growth.map((g) => g.on)).toEqual([2]);
	});
	test('it goes if it\'s in the middle when the power\'s cut, and gets out if it\'s near an end', () => {
		const [middle, edge] = [0.5, 0.1].map((at) => { const s = lone(ROW, train(0), [{ on: 2, at }]); play(s, ROW, {}, dark - 0.1, once(2)); return s; });
		expect(middle!.growth).toEqual([]);
		expect(edge!.growth).toMatchObject([{ on: 1 }]);
	});
	test('it turns back from a stretch that\'s dark already, and comes on again', () => {
		const s = lone(ROW, train(0), [{ on: 2, at: 0.1 }]), all = play(s, ROW, {}, 2, once(1));
		expect(types(all)).toEqual(['cut', 'turned']);
		expect(s.growth).toMatchObject([{ on: 2 }]);
		expect(s.growth[0]!.at).toBeGreaterThan(0.1);
		expect(types(play(s, ROW, {}, 20))).toEqual(['back', 'boarded']);
	});
	test('a few in one cut go one after another, and every third gives it back', () => {
		const cuts = [1, 2, 3].map((many) => { const s = lone(ROW, train(0), Array.from({ length: many }, (_, i) => ({ on: 2, at: 0.4 + i * 0.1 }))), all = play(s, ROW, {}, starve + 0.6, once(2)); return { fuses: s.fuses, run: all.flatMap((h) => (h.type === 'gone' ? [h.n] : [])) }; });
		expect(cuts.map((c) => c.run)).toEqual([[1], [1, 2], [1, 2, 3]]);
		expect(cuts[1]!.fuses).toBe(cuts[0]!.fuses);
		expect(cuts[2]!.fuses).toBeCloseTo(Math.min(RULES.most, cuts[0]!.fuses + 1));
	});
	test('a cut ends by itself, before any real train would have to stop, and never moves one', () => {
		const lights = [train(1, 0.5, { load: 3 }), train(1, 0.3, { id: 'other', load: 2 })], was = structuredClone(lights), s = lone(ROW, lights[0]!, []), all = play(s, ROW, { lights }, dark + 0.1, once(1));
		expect(types(all)).toEqual(['cut', 'shaken', 'back']);
		expect(s.dark).toEqual([0, 0, 0, 0]);
		expect(lights).toEqual(was);
		expect(s.trains.one).toMatchObject({ now: 2, was: 3 });
		expect(s.trains.other!.now).toBe(2);
	});
	test('there are only so many cuts at once, and a switch has to cool', () => {
		const s = lone(ROW, train(0), []);
		expect(types(play(s, ROW, {}, 0.9, () => 0)).filter((t) => t === 'cut')).toHaveLength(1);
		// Only the ones with growth on them take one.
		const go = (all: Partial<Crawler>[]) => types(play(lone(FORK, train(0), all), FORK, {}, 0.5, ({ dark }) => dark.findIndex((d) => !d))).filter((t) => t === 'cut');
		expect(go(FORK.map((_, on) => ({ on, asleep: 5 })))).toHaveLength(RULES.most);
		expect(go([])).toHaveLength(FORK.length);
	});
	test('one pressed too soon waits its turn, however long that is, and goes as soon as it can', () => {
		const grown = [{ on: 2, asleep: 90 }], go = (set: (s: Switchboard) => void, all: Partial<Crawler>[], seconds: number) => { const s = lone(ROW, train(0), all); set(s); return { s, first: types(play(s, ROW, {}, STEP / 2, once(2))), waits: [...s.waits], soon: types(play(s, ROW, {}, seconds - 0.2)), then: types(play(s, ROW, {}, 0.4)) }; };
		// The switch is hot, or there's no cut for it.
		expect(go((s) => { s.hot[2] = RULES.dark + RULES.cool; }, [], RULES.dark + RULES.cool)).toMatchObject({ first: ['waits'], waits: [2], soon: [], then: ['cut'], s: { waits: [] } });
		expect(go((s) => { s.fuses = 0; }, grown, RULES.refill)).toMatchObject({ first: ['waits'], waits: [2], soon: [], then: ['cut'] });
		// A second press takes it back.
		const back = lone(ROW, train(0), []);
		back.hot[2] = 2;
		expect(types(play(back, ROW, {}, 1, once(2)))).toEqual(['waits']);
		expect(types(play(back, ROW, {}, 3, once(2)))).toEqual(['waits']);
		expect(back.waits).toEqual([]);
	});
	test('a few that wait go in the order they were pressed, as the cuts come back, and a round that\'s over forgets them', () => {
		const s = lone(FORK, train(0), [1, 2, 3].map((on) => ({ on, asleep: 90 }))), left = [3, 1, 2];
		s.fuses = 0;
		const all = play(s, FORK, {}, RULES.refill * 2 + 0.3, () => left.shift());
		expect(all.flatMap((h) => (h.type === 'cut' ? [h.on] : []))).toEqual([3, 1]);
		expect(s.waits).toEqual([2]);
		s.trains.one!.now = RULES.lost;
		play(s, FORK, {}, STEP / 2);
		expect([s.job, s.waits]).toEqual([null, []]);
	});
	test('a double tap throws a switch once, and doesn\'t leave it waiting', () => {
		const s = lone(ROW, train(0), []), taps = [2, undefined, 2];
		expect(types(play(s, ROW, {}, RULES.dark + RULES.cool + 1, () => taps.shift()))).toEqual(['cut', 'back']);
	});
});

describe('each kind wants something else of the switches', () => {
	test('one that darts only moves when its own stretch is cut, and dries up if it\'s left alone', () => {
		const alone = lone(ROW, train(0), [{ kind: 'darts', on: 2 }]);
		expect(types(play(alone, ROW, {}, 7, once(3)))).toEqual(['cut', 'back']);
		expect(alone.growth).toMatchObject([{ on: 2, at: 0.5 }]);
		expect(types(play(alone, ROW, {}, 1.2))).toEqual(['dried']);
		const cut = lone(ROW, train(0), [{ kind: 'darts', on: 2 }]);
		play(cut, ROW, {}, 2, once(2));
		expect(cut.growth).toMatchObject([{ on: 1 }]);
		expect(cut.growth[0]!.at).toBeCloseTo(0.4, 1);
	});
	test('a big one between two stretches only goes with both of them dark at once', () => {
		const go = (...cuts: number[]) => { const s = lone(FORK, train(0), [{ kind: 'big', on: 2, at: 0, node: 2 }]), left = [...cuts]; play(s, FORK, {}, 2.5, () => left.shift()); return s.growth.length; };
		expect([go(1), go(2), go(1, 2), go(2, 4), go(1, 3)]).toEqual([1, 1, 0, 0, 1]);
		// Left alone it goes from station to station, and takes up twice the room.
		const s = lone(ROW, train(0), [{ kind: 'big', on: 2, at: 0, node: 2 }]);
		play(s, ROW, {}, 9);
		expect(s.growth[0]?.node).toBe(1);
		play(s, ROW, {}, 6.5);
		expect(s.trains.one!.now).toBe(2);
	});
	test('there\'s only one new kind to a job, it\'s the first thing up, and it takes its time waking', () => {
		const on = { ...BOARD, order: Object.keys(BOARD.kinds) };
		for (let jobs = 0; jobs < 6; jobs++) {
			const s = begin(jobs + 1, ROW.length), known = on.order.filter((_, i) => RULES.meets[i]! < jobs), fresh = on.order.find((_, i) => RULES.meets[i] === jobs);
			Object.assign(s, { jobs, met: [...known] });
			const lights = [train(0, 0.5, { next: [{ to: 0, left: 100 }] })];
			play(s, ROW, { lights }, 1.5, undefined, on);
			if (fresh) { expect(s.growth[0]!.kind).toBe(fresh); expect(s.growth[0]!.asleep).toBeGreaterThan(1); }
			play(s, ROW, { lights }, 40, undefined, on);
			expect(s.met.length).toBe(known.length + (fresh ? 1 : 0));
		}
	});
});

describe('one train after another', () => {
	const at = (left: number, more: Partial<Light> = {}) => [train(1, 0.5, { next: [{ to: 1, left }, { to: 0, left: left + 90 }], ...more })];
	test('it\'s in when the real one is. Clean, it\'s one more in a row, and with anything on it the row\'s over', () => {
		for (const [now, row, type] of [[0, 5, 'kept'], [1, 0, 'missed']] as const) {
			const s = begin(3, ROW.length, 4);
			play(s, ROW, { lights: at(60) }, 1);
			expect(s.job).toMatchObject({ trains: [{ train: 'one' }], last: false });
			s.trains.one!.now = now; s.growth = [];
			const { to } = s.job!.trains[0]!;
			expect(types(play(s, ROW, { lights: [train(1, 0.5, { next: [{ to: to === 1 ? 0 : 7, left: 30 }] })] }, STEP / 2))).toContain(type);
			expect([s.row, s.job, s.growth, s.offers.length, s.heat]).toEqual([row, null, [], 2, now ? 0 : RULES.harder]);
			// And nothing's marked, and nothing comes up, until she's picked.
			play(s, ROW, { lights: at(60) }, 20);
			expect([s.job, s.growth]).toEqual([null, []]);
			play(s, ROW, { lights: at(60), choose: 1 }, STEP / 2);
			expect([s.picks.length, s.offers]).toEqual([1, []]);
			play(s, ROW, { lights: at(60) }, 2);
			expect(s.job).not.toBeNull();
		}
	});
	test('a long wait for one train is only ever asked of her when there\'s nothing shorter', () => {
		const marks = (...lefts: number[]) => Array.from({ length: 60 }, (_, seed) => { const s = begin(seed + 1, ROW.length); play(s, ROW, { lights: [train(1, 0.5, { next: lefts.map((left, i) => ({ to: i, left })) })] }, 0.5); return Math.round(s.job!.whole); });
		expect(Math.max(...marks(60, 240))).toBeLessThan(61);
		expect(Math.min(...marks(15, 60))).toBeGreaterThan(58);
		expect(Math.min(...marks(240))).toBeGreaterThan(200);
	});
	test('a train that\'s taken off costs her nothing, or a board she only looked at. Once she\'s on a train, putting it away is as good as missing it', () => {
		const go = (seconds: number) => { const s = begin(3, ROW.length, 4); play(s, ROW, { lights: at(60) }, seconds); s.heat = 6; s.trains.one!.now = 3; return s; }, [off, glance, closed] = [go(9), go(1), go(9)] as const;
		expect(types(play(off, ROW, { lights: [] }, STEP / 2))).toEqual(['off']);
		for (const s of [glance, closed]) putAway(s, BOARD, 'closed');
		expect([types(glance.happened), types(closed.happened)]).toEqual([['off'], ['missed']]);
		// And there's nothing to pick for it.
		expect([off, glance, closed].map((s) => [s.row, s.heat, s.job, s.jobs, s.offers])).toEqual([[4, 6, null, 0, []], [4, 6, null, 0, []], [0, 6 - RULES.easier, null, 0, []]]);
	});
	test('if she leaves the page, there never was a round: the row, and what was on the train, are as they were', () => {
		for (const last of [false, true]) for (const [had, now] of [[2, 0], [2, 1], [1, 3]] as const) {
			const s = begin(1, ROW.length, 4), lights = [train(3, 0.5, { id: 'it', load: 3, next: [{ to: 2, left: 70 }] })];
			s.trains.it = { now: had, was: 3 };
			play(s, ROW, { lights, mine: last ? { id: 'it', left: 70 } : null }, 9);
			expect(s.job).toMatchObject({ last, trains: [{ had }] });
			Object.assign(s, { heat: 6 }); s.trains.it.now = now;
			putAway(s, BOARD, 'left');
			expect([types(s.happened), s.row, s.heat, s.job, s.jobs, s.offers, s.trains.it]).toEqual([['off'], 4, 6, null, 0, [], { now: had, was: 3 }]);
		}
		// Between two there's nothing to undo, and what she was picking from is still there.
		const s = begin(1, ROW.length, 4);
		s.offers = ['tie', 'roll'];
		putAway(s, BOARD, 'left');
		expect([s.happened, s.row, s.offers]).toEqual([[], 4, ['tie', 'roll']]);
	});
	test('called away before her own train\'s in, it only counts if it was clean', () => {
		for (const [now, row, type] of [[0, 3, 'kept'], [1, 2, 'off']] as const) {
			const s = begin(1, ROW.length, 2), lights = [train(3, 0.5, { id: 'hers', load: now, next: [{ to: 2, left: 70 }] })];
			play(s, ROW, { lights, mine: { id: 'hers', left: 70 } }, 1);
			putAway(s, BOARD, 'called');
			expect([types(s.happened), s.row, s.job]).toEqual([[type], row, null]);
		}
	});
	test('if she changes her mind about which is hers, the train she was on is still the one to see in', () => {
		const s = begin(1, ROW.length, 2), lights = (left: number) => [train(3, 0.5, { id: 'hers', next: [{ to: 2, left }, { to: 1, left: left + 60 }] }), train(0, 0.5, { id: 'another', next: [{ to: 2, left: 200 }] })];
		play(s, ROW, { lights: lights(70), mine: { id: 'hers', left: 70 } }, 1);
		expect(s.job).toMatchObject({ trains: [{ train: 'hers' }], last: true });
		s.trains.hers!.now = 1;
		play(s, ROW, { lights: lights(10), mine: { id: 'hers', left: 10 } }, STEP / 2);
		play(s, ROW, { lights: lights(9), mine: { id: 'another', left: 200 } }, 1);
		expect(s.job).toMatchObject({ trains: [{ train: 'hers', to: 2 }], last: false });
		play(s, ROW, { lights: lights(8), mine: { id: 'hers', left: 8 } }, STEP / 2);
		expect(s.job).toMatchObject({ trains: [{ train: 'hers' }], last: true });
		play(s, ROW, { lights: lights(7), mine: { id: 'another', left: 200 } }, STEP / 2);
		expect(types(play(s, ROW, { lights: [train(3, 0.5, { id: 'hers', next: [{ to: 1, left: 60 }] })], mine: { id: 'another', left: 190 } }, STEP / 2))).toEqual(['missed']);
		expect(s.row).toBe(0);
	});
	test('hers is the last, with enough time to do something about it, and it counts when it comes in', () => {
		for (const [left, last] of [[400, false], [70, true]] as const) for (let seed = 1; seed < 9; seed++) {
			const s = begin(seed, ROW.length, 2), lights = [...at(60), train(3, 0.5, { id: 'hers', load: 2, next: [{ to: 3, left: 50 }, { to: 2, left: left + 9 }] })];
			play(s, ROW, { lights, mine: { id: 'hers', left } }, 1);
			expect(s.job).toMatchObject({ trains: [{ train: last ? 'hers' : 'one' }], last });
			if (!last) continue;
			putAway(s, BOARD, 'in');
			expect([s.row, s.job]).toEqual([0, null]);
		}
	});
	test('one that\'s coming to where she is comes before one that isn\'t, unless it\'s a long way off, and the first is a short one', () => {
		const share = (jobs: number, left: number) => { let here = 0; for (let seed = 1; seed < 41; seed++) { const s = begin(seed, ROW.length); s.jobs = jobs; play(s, ROW, { lights: [...at(60), train(2, 0.5, { id: 'here', wanted: true, next: [{ to: 2, left }] })] }, 1); here += +((s.job ?? s.roads[0])!.trains[0]!.train === 'here'); } return here / 40; };
		expect([share(0, 70), share(1, 70), share(1, 95)]).toEqual([1, 1, 1]);
		for (const [jobs, left] of [[0, 95], [0, 115], [1, 115]] as const) expect(share(jobs, left)).toBeLessThan(0.1);
	});
	/** Two trains a few stretches apart that are in within half a minute of each other, `off` seconds from now. */
	const two = (off = 0) => [train(1, 0.5, { next: [{ to: 1, left: 60 - off }] }), train(3, 0.5, { id: 'far', next: [{ to: 2, left: 80 - off }] })];
	const pair = () => { const s = begin(2, ROW.length); s.jobs = 2; play(s, ROW, { lights: two() }, 1); return s; };
	test('after the first round she can look after one train or both, and both counts as two', () => {
		const first = begin(2, ROW.length);
		play(first, ROW, { lights: two() }, 1);
		expect([first.job?.trains.length, first.roads]).toEqual([1, []]);
		const s = pair();
		expect([s.job, s.roads.map((j) => [j.trains.length, j.worth])]).toEqual([null, [[1, 1], [2, 2]]]);
		play(s, ROW, { lights: two(1), choose: 1 }, STEP / 2);
		expect([s.job!.trains.map((t) => t.train).sort(), s.roads]).toEqual([['far', 'one'], []]);
		// The first one in is safe, and it isn't over until they both are.
		s.growth = []; s.next = 1e6;
		expect(types(play(s, ROW, { lights: [train(0, 0.5, { next: [{ to: 0, left: 60 }] }), two(61)[1]!] }, STEP / 2))).toEqual(['in']);
		expect([s.row, s.job!.trains.filter((t) => t.in).map((t) => t.train)]).toEqual([0, ['one']]);
		expect(types(play(s, ROW, { lights: [] , mine: null }, STEP / 2))).toEqual(['kept']);
		expect(s.row).toBe(2);
	});
	test('the trains don\'t wait for her to make up her mind', () => {
		const s = pair();
		play(s, ROW, { lights: two(35) }, STEP / 2);
		expect(s.roads).toEqual([]);
		expect(s.job === null || s.job.trains.length === 1).toBe(true);
	});
	test('it\'s only ever both when they\'re near enough together, and in at about the same time', () => {
		const roads = (on: number, left: number, line = ROW) => { const s = begin(2, line.length); s.jobs = 2; play(s, line, { lights: [two()[0]!, train(on, 0.5, { id: 'far', next: [{ to: 2, left }] })] }, 1); return s.roads.length; }, long: Stretch[] = Array.from({ length: 12 }, (_, i) => [i, i + 1]);
		expect([roads(3, 80, long), roads(3, 60 + RULES.both.together + 5, long), roads(2, 80, long), roads(9, 80, long)]).toEqual([2, 0, 0, 0]);
		// A branch is as good as a straight line.
		expect(roads(5, 80, FORK)).toBe(2);
	});
	test('growth that turns back from one goes for the other, if that\'s where it\'s going', () => {
		const line: Stretch[] = Array.from({ length: 6 }, (_, i) => [i, i + 1]), [a, b] = [train(0), train(5, 0.5, { id: 'far' })], go = (both: boolean) => { const s = lone(line, a, [{ on: 2, at: 0.1, to: 'one' }]); if (both) s.job = round(a, b); play(s, line, { lights: [a, b] }, 40, once(1)); return [s.trains.one!.now, s.trains.far!.now]; };
		expect([go(false), go(true)]).toEqual([[1, 0], [0, 1]]);
	});
	test('with four on a train it\'s over there and then, and it\'s as it was when she first saw it', () => {
		const s = lone(ROW, train(0), [{ on: 0, at: 0.4 }]);
		s.row = 5; s.trains.one = { now: RULES.lost - 1, was: 1 };
		expect(types(play(s, ROW, {}, 2))).toEqual(['boarded', 'missed']);
		expect([s.job, s.row, s.offers.length, s.trains.one]).toEqual([null, 0, 2, { now: 1, was: 1 }]);
		// One of two is enough.
		const both = lone(ROW, train(0), []), lights = [train(0), train(3, 0.5, { id: 'far' })];
		both.job = round(...lights); both.trains.far = { now: RULES.lost, was: 0 };
		expect(types(play(both, ROW, { lights }, STEP / 2))).toEqual(['missed']);
	});
	test('hers starts again as it was if there\'s still time, and only then', () => {
		for (const [left, again] of [[60, true], [RULES.least - 2, false]] as const) {
			const lights = [train(1, 0.5, { next: [{ to: 1, left }] })], s = lone(ROW, lights[0]!, []);
			s.job = { ...round(lights[0]!), last: true }; s.trains.one = { now: RULES.lost, was: 2 };
			const all = types(play(s, ROW, { lights, mine: { id: 'one', left } }, 1));
			expect([all, s.trains.one.now, s.job?.last]).toEqual(again ? [['missed', 'marked'], 2, true] : [[], RULES.lost, true]);
		}
	});
	test('every clean round before hers gets one off her own train', () => {
		const go = (now: number, load: number) => { const s = lone(ROW, train(1), []); s.trains.one = { now, was: 1 }; const all = types(play(s, ROW, { lights: [train(1, 0.5, { next: [{ to: 7, left: 60 }] }), train(3, 0.5, { id: 'hers', load })], mine: { id: 'hers', left: 300 } }, STEP / 2)); return [all, s.trains.hers!.now]; };
		expect([go(0, 3), go(1, 3), go(0, 0)]).toEqual([[['kept', 'eased'], 2], [['missed'], 3], [['kept'], 0]]);
	});
	test('she holds three picks at most, and says which to leave out for another', () => {
		const go = (choose: number) => { const s = begin(1, ROW.length); Object.assign(s, { picks: ['tie', 'roll', 'burst'], offers: ['cool', 'plow'] }); play(s, ROW, { choose: 1 }, STEP / 2); const { taking, picks } = s; play(s, ROW, { choose }, STEP / 2); return [taking, picks.length, s.picks, s.taking, s.offers]; };
		expect(go(0)).toEqual(['plow', 3, ['roll', 'burst', 'plow'], null, []]);
		// Or she keeps what she's got.
		expect(go(3)).toEqual(['plow', 3, ['tie', 'roll', 'burst'], null, []]);
		// A wait that had more goes on with the first three.
		expect(begin(1, 4, 0, { ...keeps(begin(1, 4)), picks: Object.keys(BOARD.picks) }).picks).toHaveLength(RULES.holds);
		// A train could have more on it once than loses a round now. It starts as it was when she first saw it.
		expect(begin(1, 4, 0, { ...keeps(begin(1, 4)), trains: { full: { now: 6, was: 2 }, fuller: { now: 5, was: 5 }, some: { now: 3, was: 2 } } }).trains).toEqual({ full: { now: 2, was: 2 }, fuller: { now: 3, was: 5 }, some: { now: 3, was: 2 } });
	});
	test('it gets harder the better she does and the more she\'s picked, and eases off after one she\'s missed', () => {
		const s = begin(1, ROW.length), jobs = (n: number) => { s.jobs = n; return hard(s); };
		expect(jobs(0)).toBeLessThan(jobs(1));
		expect(jobs(1)).toBeLessThan(jobs(2));
		const was = hard(s);
		s.picks = ['tie'];
		expect(hard(s)).toBeGreaterThan(was);
		s.heat = 6; s.row = 6; s.job = { ...round(train(1)), whole: 60 };
		s.trains.one = { now: 1, was: 1 };
		play(s, ROW, { lights: [train(1, 0.5, { next: [{ to: 7, left: 9 }] })] }, STEP / 2);
		expect([s.row, s.heat, s.picks]).toEqual([0, 6 - RULES.easier, ['tie']]);
	});
});

describe('every pick changes what a cut does', () => {
	const three = [0.4, 0.5, 0.6].map((at) => ({ on: 2, at })), go = (id: string, all: Partial<Crawler>[], seconds: number, cut?: number, lights?: Light[]) => { const s = lone(ROW, train(0), all); s.picks = [id].filter(Boolean); const happened = play(s, ROW, lights ? { lights } : {}, seconds, cut === undefined ? undefined : once(cut)); return { s, types: types(happened), cuts: happened.flatMap((h) => (h.type === 'cut' ? [h.on] : [])) }; };
	test('the switch beside it goes too, the one with more on it', () => {
		expect(go('tie', [{ on: 3 }], STEP / 2, 2).cuts).toEqual([2, 3]);
		expect(go('', [{ on: 3 }], STEP / 2, 2).cuts).toEqual([2]);
		// It's a bit more with growth on both, and it goes alone without that.
		const tied = (fuses: number, ...on: number[]) => { const s = lone(ROW, train(0), on.map((on) => ({ on, asleep: 9 }))); s.picks = ['tie']; s.fuses = fuses; const all = play(s, ROW, {}, STEP / 2, once(2)); return [all.filter((h) => h.type === 'cut').length, Math.round(s.fuses * 10) / 10]; };
		expect([tied(3, 2, 3), tied(3, 2), tied(1, 2, 3)]).toEqual([[2, 1.8], [2, 2], [1, 0]]);
	});
	test('the dark moves on one stretch, away from the train, and only one', () => {
		expect(go('roll', [], dark + 0.5, 1).s.dark.map((d) => d > 0)).toEqual([false, false, true, false]);
		expect(go('roll', [], dark * 2 + 0.5, 1).s.dark.map((d) => d > 0)).toEqual([false, false, false, false]);
	});
	test('a few in one cut take what\'s beside them, or cool every switch', () => {
		const beside = [...three, { on: 3, at: 0.9 }];
		expect([go('burst', beside, starve + 1, 2).s.growth.length, go('', beside, starve + 1, 2).s.growth.length]).toEqual([0, 1]);
		expect(go('cool', three, starve + 0.6, 2).s.hot[2]).toBeLessThan(dark);
		expect(go('', three, starve + 0.6, 2).s.hot[2]).toBeGreaterThan(dark);
	});
	test('one that turns back takes along what it meets', () => {
		const all = [{ on: 2, at: 0.05 }, { on: 2, at: 0.3 }];
		expect([go('follow', all, 1.2, 1).s.turned, go('', all, 1.2, 1).s.turned]).toEqual([2, 1]);
	});
	test('a cut under another train has it clear the stretch ahead, and hers doesn\'t', () => {
		const lights = [train(0), train(2, 0.5, { id: 'other', next: [{ to: 3, left: 20 }, { to: 4, left: 80 }] })], all = [{ on: 3, at: 0.3 }, { on: 3, at: 0.6 }];
		expect([go('plow', all, 1, 2, lights).s.growth.length, go('', all, 1, 2, lights).s.growth.length, go('plow', all, 1, 1, lights).s.growth.length]).toEqual([0, 2, 2]);
		// Its own, marked, would only be running into what she's keeping off it.
		const it = train(1, 0.5, { next: [{ to: 2, left: 20 }, { to: 3, left: 80 }] }), s = lone(ROW, it, [{ on: 2, asleep: 9 }]);
		s.picks = ['plow'];
		play(s, ROW, { lights: [it] }, 1, once(1));
		expect(s.growth).toHaveLength(1);
	});
	test('whatever a pick clears counts along with what goes in the same cut, however much later that is', () => {
		const runs = (id: string, all: Partial<Crawler>[], seconds: number, lights: Light[] = [train(0)]) => { const s = lone(ROW, train(0), all); s.picks = [id]; return play(s, ROW, { lights }, seconds, once(2)).flatMap((h) => (h.type === 'gone' ? h.n : [])); };
		// The train ahead clears two at once, and the two in the dark go a good while after.
		const other = train(2, 0.5, { id: 'other', next: [{ to: 3, left: 20 }, { to: 4, left: 80 }] });
		expect(runs('plow', [{ on: 3, at: 0.3 }, { on: 3, at: 0.6 }, { on: 2, at: 0.45 }, { on: 2, at: 0.55 }], starve + 1, [train(0), other])).toEqual([1, 2, 3, 4]);
		// The dark moves on, and what's asleep there goes too.
		expect(runs('roll', [{ on: 2, at: 0.45 }, { on: 2, at: 0.55 }, { on: 3, at: 0.5, asleep: 9 }], dark + starve + 0.5)).toEqual([1, 2, 3]);
	});
	test('another cut starts counting over, unless something goes in it right after', () => {
		const runs = (wait: number) => { const s = lone(ROW, train(0), [{ on: 2, at: 0.5, asleep: 9 }, { on: 3, at: 0.5, asleep: 9 }]); return [...play(s, ROW, {}, wait, once(2)), ...play(s, ROW, {}, starve + 0.5, once(3))].flatMap((h) => (h.type === 'gone' ? h.n : [])); };
		expect([runs(0.5), runs(1.5)]).toEqual([[1, 2], [1, 1]]);
	});
	test('it\'s the same ones that are in the game', () => { expect(new Set(Object.values(picks).map((p) => p.does.do))).toEqual(new Set(Object.values(BOARD.picks).map((p) => p.does.do))); });
});

describe('with real trains', () => {
	const { line, timetable } = lines.get('Blue')!;
	test('the content\'s sound, and every line has its own board', () => {
		expect(contentProblems()).toEqual([]);
		for (const folder of lines.values()) { const { order, kinds } = boardFor(switchboards, folder.switchboard); expect(order.length).toBeGreaterThan(0); for (const id of order) expect([id, !!kinds[id], !!fightContent.enemies[id]]).toEqual([id, true, true]); }
		expect(Object.keys(growth).length).toBeGreaterThan(2);
	});
	test('a line she can ride has a board of its own, and whatever wears something on the trains wears that line\'s here', () => {
		const wearing = ({ places }: { places: Place[] }) => new Set(places.flatMap((p) => Object.keys(p.wears ?? {}))), all = new Set([...lines.values()].flatMap((l) => [...wearing(l)]));
		for (const [id, folder] of rideable) {
			const here = wearing(folder), { order } = boardFor(switchboards, folder.switchboard);
			expect(folder.switchboard, id).toBeDefined();
			expect(order.filter((k) => all.has(k) && !here.has(k)), id).toEqual([]);
			// Something plain, something that darts and something that takes two cuts, so each of them asks for something else.
			expect(order.map((k) => growth[k]!.does?.do ?? null).sort(), id).toEqual([...new Set(order.map((k) => growth[k]!.does?.do ?? null))].sort());
		}
	});
	test('while trains are running there\'s always one to mark', () => {
		for (const day of ['2026-12-29', '2027-01-03']) for (let m = 6 * 60; m < 24 * 60 + 30; m += 7) {
			const now = Date.parse(`${day}T00:00:00-05:00`) + m * 6e4, all = lamps(line, timetable, now, null, [], HOME), s = begin(m, stretches(line).length);
			play(s, stretches(line), { lights: all, since: since(line, all) }, 0.5);
			expect(s.job, new Date(now).toISOString()).not.toBeNull();
		}
	});
	test('the trains on it are the ones on the sign, and hers is never past her before it\'s gone', () => {
		const live = readTrips(line, late as never), t0 = Date.parse(late.recorded);
		let standing = 0;
		for (let here = 1; here < line.stations.length - 1; here++) for (let now = t0; now < t0 + 6 * 6e4; now += 5e3) {
			const rows = board(line, timetable, here, now, live), all = lamps(line, timetable, now, live, rows, here), out = dots(line, timetable, now, live);
			// Those on the sign are always there, with at least one each way, and everything else is a train that's really out.
			const next = soonest(line, here, rows);
			for (const r of [...next, ...[0, 1].flatMap((way) => rows.find((r) => r.direction === way) ?? [])]) { expect(next).toContain(r); expect(all.filter((l) => l.row?.trip === r.trip)).toHaveLength(1); }
			expect(all.filter((l) => !l.parked)).toHaveLength(out.length);
			for (const l of all) if (l.row) { expect(l.direction ? l.on + 1 : -l.on).toBeLessThanOrEqual(l.direction ? here : -here); if (out.some((d) => d.trip === l.row!.trip && d.at === here)) standing++; }
		}
		expect(standing).toBeGreaterThan(0);
	});
	/** Buses in place of trains on these stretches, and what's on the sign then: nothing that would go that way from here. */
	const buses = (...of: number[]) => stretches(line).map((_, i) => of.includes(i)), sign = (rows: ReturnType<typeof board>, here: number, closed: boolean[]) => rows.filter((r) => !closed[r.direction ? here : here - 1]);
	test('where there are buses, the trains turn back on either side of them, and there\'s nothing in between', () => {
		const live = readTrips(line, late as never), t0 = Date.parse(late.recorded), shut = [4, 5, 6], closed = buses(...shut);
		let setsOut = 0, turned = 0;
		for (const feed of [live, null]) for (let here = 0; here < line.stations.length; here++) for (let now = t0; now < t0 + 6 * 6e4; now += 1e4) {
			const rows = sign(board(line, timetable, here, now, feed), here, closed), all = lamps(line, timetable, now, feed, rows, here, undefined, closed);
			// None at all where nothing runs, but for the rest of the line.
			if (here === 5 || here === 6) expect(all.filter((l) => l.row)).toEqual([]);
			for (const r of soonest(line, here, rows)) expect(all.filter((l) => l.row?.trip === r.trip)).toHaveLength(1);
			for (const l of all) {
				expect([closed[l.on], l.on + l.at < 4 || l.on + l.at > 7]).toEqual([false, true]);
				// None of them is ever going to be seen in on the far side.
				for (const { to } of l.next) { expect(l.on < 4 ? to <= 4 : to >= 7).toBe(true); if (to === 4 && l.direction) turned++; }
				if (l.row) expect(l.on < 4).toBe(here <= 4);
				if (l.from !== undefined) { expect([l.parked, l.from, l.direction]).toEqual([true, here <= 4 ? 4 : 7, here <= 4 ? 0 : 1]); setsOut++; }
			}
			since(line, all, closed).forEach((ago, i) => { if (closed[i]) expect(ago).toBe(15); });
		}
		expect([setsOut > 0, turned > 0]).toEqual([true, true]);
	});
	test('without any buses it\'s as it was', () => {
		const now = Date.parse('2026-12-29T12:40:00-05:00'), rows = board(line, timetable, HOME, now, null), all = lamps(line, timetable, now, null, rows, HOME);
		expect(lamps(line, timetable, now, null, rows, HOME, undefined, buses())).toEqual(all);
		expect(since(line, all, buses())).toEqual(since(line, all));
	});
	test('buses taking over on the way to where a train was to be seen in costs nothing, and any other round goes on', () => {
		const now = Date.parse('2026-12-29T12:40:00-05:00');
		for (const over of [true, false]) {
			const s = new Switches(line, HOME, 1, boardFor(switchboards, lines.get('Blue')!.switchboard), 3), rows = board(line, timetable, HOME, now, null), see = (closed: boolean[]) => s.see(timetable, now, null, sign(rows, HOME, closed), undefined, closed);
			see(buses());
			s.mine = rows.at(-1)!.service; s.left = 900;
			for (let i = 0; i < 3 / STEP && !s.state.job; i++) s.step(STEP);
			const { train, to } = s.state.job!.trains[0]!, l = s.lamps.find((l) => l.id === train)!, on = l.direction ? to - 1 : to, away = l.direction ? (to < 9 ? 10 : 0) : to > 1 ? 0 : 10;
			see(buses(over ? on : away));
			expect([s.state.job?.trains[0]!.train, s.state.row]).toEqual([over ? undefined : train, 3]);
		}
	});
	test('a train\'s still the same one once it\'s been to her station', () => {
		const now = Date.parse('2026-12-29T12:40:00-05:00'), rows = board(line, timetable, HOME, now, null), s = new Switches(line, HOME, 1, boardFor(switchboards, lines.get('Blue')!.switchboard)), known = new Map<string, string>();
		for (let t = now; t < now + 12 * 6e4; t += 1e4) { s.see(timetable, t, null, rows.filter((r) => r.at >= t)); for (const l of s.lamps) { expect(known.get(l.trip) ?? l.id).toBe(l.id); known.set(l.trip, l.id); } }
		expect(known.size).toBeGreaterThan(5);
	});
	test('ten minutes of it never goes quiet, gets busier, and is better played well', () => {
		const at = Date.parse('2026-12-29T22:30:00-05:00'), go = (who: string) => [1, 2, 3, 4, 5, 6].map((seed) => sit(at + seed * 5 * 61e3, PLAYERS[who]!, seed, { here: HOME })!), [good, nearest, middling, careless] = ['good', 'nearest', 'middling', 'careless'].map(go), sum = (all: { kept: number }[]) => all.reduce((n, s) => n + s.kept, 0), acts = (from: number) => middling!.reduce((n, s) => n + s.acts[from]! + s.acts[from + 1]!, 0);
		for (const s of [...good!, ...middling!]) { expect(s.idle).toBeLessThan(9); expect(s.met).toBe(3); expect(s.pays).toBeLessThanOrEqual(2); }
		expect(sum(good!)).toBeGreaterThan(sum(nearest!));
		expect(sum(good!)).toBeGreaterThan(sum(middling!));
		expect(sum(middling!)).toBeGreaterThan(sum(careless!) * 1.5);
		expect(sum(careless!)).toBeGreaterThan(0);
		expect(acts(7)).toBeGreaterThan(acts(0));
	});
	test('a good game takes a little off the ride, or leaves one more thing on a quiet one', () => {
		const { loads } = fightContent.shifts, load = (lit: string) => Object.keys(loads).find((id) => loads[id]!.lit === lit)!, ride = (lit: string, done?: number) => { const s = start(undefined, { lit: stations.slice(HOME, HOME + 3) }); onto(s, { load: load(lit), cleared: done }); return s; };
		const [left, good] = [ride('each'), ride('each', 1)];
		expect(cleared({ now: 0, was: 2 })).toBe(1);
		expect(f(good).load / f(left).load).toBeCloseTo(0.75);
		expect(f(ride('each', 0.5)).load).toBeGreaterThan(f(good).load);
		// All of it's only for a clean one, however near the others came.
		expect(f(ride('each', 0.99)).load / f(left).load).toBeCloseTo(0.8);
		expect(good.run.found).toEqual(left.run.found);
		expect(ride('sit', 0.9).run.found).toEqual([]);
		expect(ride('sit', 1).run.found.map((x) => x.find)).toEqual([leftIn(fightContent, 'test', load('sit'), 1).at(-1)]);
	});
	test('how many in a row is kept for each line, and a save without any has nothing about it', () => {
		const read = (rows: unknown) => load({ getItem: () => JSON.stringify({ version: 2, lit: [], rows }) }).rows;
		expect(read({ Blue: { now: 3, best: 7 }, Orange: { now: 0, best: 2 } })).toEqual({ Blue: { now: 3, best: 7 }, Orange: { now: 0, best: 2 } });
		expect(read({ Blue: { now: 9, best: 4 }, Red: null, Green: { best: 'x' } })).toEqual({ Blue: { now: 4, best: 4 } });
		expect(read(undefined)).toBeUndefined();
	});
	test('a wait that\'s kept is all there or not at all, and a save without one has nothing about it', () => {
		const read = (wait: unknown) => load({ getItem: () => JSON.stringify({ version: 2, lit: [], wait }) }), s = begin(1, ROW.length);
		Object.assign(s, { jobs: 3, heat: 2, turned: 1, met: ['plain'], picks: ['tie'], offers: ['roll', 'cool'], trains: { one: { now: 0, was: 2 }, two: { now: 1, was: 1 } } });
		const wait = { at: 'here', when: 5, paid: 1, board: keeps(s), numbers: { one: '0738' } };
		expect(read(wait).wait).toEqual({ ...wait, board: { jobs: 3, heat: 2, turned: 1, met: ['plain'], picks: ['tie'], offers: ['roll', 'cool'], trains: { one: { now: 0, was: 2 } } } });
		expect(begin(1, ROW.length, 4, read(wait).wait!.board)).toMatchObject({ row: 4, jobs: 3, picks: ['tie'], offers: ['roll', 'cool'], trains: { one: { now: 0, was: 2 } } });
		expect(read({ ...wait, numbers: { one: '0738', two: 7 } }).wait!.numbers).toEqual({ one: '0738' });
		expect(read({ ...wait, numbers: undefined }).wait!.numbers).toEqual({});
		for (const bad of [undefined, 7, {}, { ...wait, at: 3 }, { ...wait, paid: -1 }, { ...wait, board: null }, { ...wait, board: { ...wait.board, picks: 'tie' } }, { ...wait, board: { ...wait.board, trains: { one: null } } }]) expect('wait' in read(bad)).toBe(false);
	});
});

describe.each([...lines.values()].filter(({ line }) => line.runs).map((f) => [f.line.name, f] as const))('the switchboard where the %s forks', (_, { line, timetable, switchboard }) => {
	const runs = runsOf(line), along = alongOf(line), all = stretches(line), shared = [...line.stations.keys()].filter((s) => runs.every((run) => run.includes(s))), down = new Set(runs.map((run) => run[0])).size > 1, fork = down ? shared[0]! : shared.at(-1)!, trunk = shared[Math.floor(shared.length / 2)]!, NOON = Date.parse('2026-12-29T17:00:00Z'), content = boardFor(switchboards, switchboard);
	/** The stretches only one way goes over, and which way that is. */
	const branch = new Map(along.flatMap((on, run) => on.filter((i) => !along.some((o, r) => r !== run && o.includes(i))).map((i) => [i, run] as const)));
	/** Opens the board in the middle of the line with a pair to take on, by where the two are. Then it's hers to play. */
	const pair = (fits: (a: Lamp, b: Lamp) => boolean) => {
		for (let m = 0; m < 600; m++) {
			const game = new Switches(line, trunk, m + 1, content), now = NOON + m * 3e4, see = (t: number) => game.see(timetable, now + t * 1e3, null, board(line, timetable, trunk, now + t * 1e3, null));
			game.state.rest = 0; game.state.jobs = 3; game.state.met = [...content.order];
			see(0);
			game.step(STEP);
			const which = game.state.roads.findIndex((j) => { const [a, b] = j.trains.map((t) => game.lamps.find((l) => l.id === t.train)); return !!a && !!b && fits(a, b); });
			if (which >= 0) return { game, see, job: game.state.roads[which]!, which };
		}
		throw new Error('No two like that');
	};
	const off = ({ on, run, direction }: Lamp) => branch.get(on) === run && direction === (down ? 1 : 0), onto = ({ on, run, direction }: Lamp) => branch.get(on) === run && direction === (down ? 0 : 1);
	test.each([
		['on different branches', (a: Lamp, b: Lamp) => branch.has(a.on) && branch.has(b.on) && a.run !== b.run],
		['with one coming off a branch', (a: Lamp, b: Lamp) => [a, b].some(off)],
		['with one going out along a branch', (a: Lamp, b: Lamp) => [a, b].some(onto)]
	] as const)('two trains %s can both be seen in', (_, fits) => {
		const { game, see, job, which } = pair(fits), { state: s } = game, where = new Map<string, number>(), after = new Set<string>();
		game.choose(which);
		for (let t = 0; t < job.left + 30 && !(t && !s.job); t += STEP) {
			if (Math.round(t / STEP) % 15 === 0) see(t);
			// Nothing's let near either, so how it goes is down to the trains.
			for (const g of s.growth) after.add(g.to!);
			if (s.growth.length > 6) s.growth = [];
			for (const { train, to, in: there } of s.job?.trains ?? []) {
				const l = game.lamps.find((l) => l.id === train);
				if (!l || there) continue;
				// It keeps to the way it goes, and where it's going is on that.
				const way = along[l.run]!, at = way.indexOf(l.on), was = where.get(train);
				expect([at >= 0, runs[l.run]!.includes(to)]).toEqual([true, true]);
				if (was !== undefined) expect(l.direction ? at - was : was - at).toBeGreaterThanOrEqual(0);
				where.set(train, at);
				s.trains[train]!.now = 0;
			}
			const all = game.step(STEP);
			if (all.some((h) => h.type === 'kept' || h.type === 'missed')) { expect(all.filter((h) => h.type === 'kept' || h.type === 'missed')).toMatchObject([{ type: 'kept' }]); break; }
		}
		expect(s.row).toBe(2);
		// Growth went for each of them.
		expect(after).toEqual(new Set(job.trains.map((t) => t.train)));
	});
	test('growth that\'s after the train on the other branch gets there past where they meet, and only ever by track that\'s there', () => {
		const { game, see, which } = pair((a, b) => branch.has(a.on) && branch.has(b.on) && a.run !== b.run), { state: s } = game, been = new Set<number>();
		game.choose(which);
		game.step(STEP);
		const [one, two] = s.job!.trains.map((t) => game.lamps.find((l) => l.id === t.train)!), far = ways(all, two!.on, two!.at), [a, b] = all[one!.on]!;
		s.growth = [{ id: 999, kind: content.order[0]!, on: one!.on, at: far.get(a)! < far.get(b)! ? 0.02 : 0.98, asleep: 0, starved: 0, age: 0, dart: 0, back: 0, node: null, to: two!.id }];
		let on = one!.on, aboard = '';
		for (let t = 0; t < 60 && !aboard; t += STEP) {
			if (Math.round(t / STEP) % 15 === 0) see(t);
			s.next = 99;
			for (const h of game.step(STEP)) if (h.type === 'boarded') aboard = h.train;
			const [g] = s.growth;
			if (g && g.on !== on) { expect(all[on]!.some((n) => all[g.on]!.includes(n))).toBe(true); on = g.on; been.add(on); }
		}
		expect([aboard, been.has(two!.on) || been.size > 0]).toEqual([two!.id, true]);
	});
	test('every branch still ahead has its next train on the sign, and so has hers', () => {
		for (let m = 0; m < 240; m += 7) for (const here of shared) {
			const rows = board(line, timetable, here, NOON + m * 6e4, null), next = soonest(line, here, rows), ends = runs.map((run) => (down ? run[0]! : run.at(-1)!)), later = rows[8]!;
			if (here !== fork || ends.every((e) => e !== here)) for (const e of ends) expect(next.filter((r) => r.to === e).length, `${m} ${here}`).toBeGreaterThan(0);
			expect(next).toHaveLength(3);
			expect(soonest(line, here, rows, later.service)).toContain(later);
		}
	});
	test('each player sees trains in on it, and somebody good sees in more', () => {
		const kept = (who: keyof typeof PLAYERS) => { let kept = 0, missed = 0, pairs = 0; for (const from of [0, 47, 95]) for (const seed of [1, 2]) { const s = sit(NOON + from * 6e4, PLAYERS[who]!, seed, { line: line.id, here: trunk, minutes: 8 }); kept += s?.kept ?? 0; missed += s?.missed ?? 0; pairs += s?.rounds.filter((r) => r.trains > 1).length ?? 0; } return { share: kept / (kept + missed), pairs }; };
		const good = kept('good'), careless = kept('careless');
		expect(good.pairs).toBeGreaterThan(0);
		expect(good.share).toBeGreaterThan(careless.share);
	});
});
