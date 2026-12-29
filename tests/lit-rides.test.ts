import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { Shift } from '../src/rules/shift.ts';
import { rideLength, safe } from '../src/rules/fight.ts';
import { board, f, HOME, light, put, RIVET, run, start, stations, STILL, LINES, ids, where } from './rules.ts';

const { loads, sit, passing } = fightContent.shifts, load = (lit: string) => Object.keys(loads).find((id) => loads[id]!.lit === lit)!, [SEAT, ONCE, EACH] = [load('sit'), load('once'), load('each')];
/** Home, with this many stations lit toward the end of the line. */
const lit = (ahead: number, more: Parameters<typeof start>[1] = {}) => start(RIVET, { lit: stations.slice(HOME, HOME + ahead + 1), ...more });
const finish = (s: Shift) => { const { fight } = s.run; Object.assign(f(s), { growth: [], left: Math.min(f(s).left, 0.01), jolt: null, nextWave: 1e6 }); for (let i = 0; i < 50 && s.run.phase === 'fight' && s.run.fight === fight; i++) run(s, 0.1); };
const take = (s: Shift) => { let n = 0; while (s.run.phase === 'choose') { s.choose(s.run.offers[0]!); n++; } return n; };

describe('past stations that are lit', () => {
	test('a quiet car is a seat with the lights on, all the way to where they stop', () => {
		const s = lit(3);
		s.run.health = 2;
		board(s, { load: SEAT });
		expect(f(s)).toMatchObject({ kind: 'car', calm: true, dark: 0, shorts: false });
		expect(safe(f(s))).toBe(true);
		expect(f(s).length).toBe(Math.max(sit.least, sit.each * 3));
		const seen: string[] = [];
		for (let i = 0; i < 60 * 40 && s.run.phase === 'fight'; i++) { const { passing } = s; if (passing && passing.station !== seen.at(-1)) { expect(passing.stops).toBe(false); seen.push(passing.station); } s.step(STILL); expect(f(s).growth).toEqual([]); }
		expect(seen).toEqual(stations.slice(HOME + 1, HOME + 4));
		// People aboard give her powers, whatever they had goes in her pocket, and each lit station healed her.
		expect(s.run).toMatchObject({ phase: 'choose', from: 'aboard', at: where(HOME + 3), health: 5, stops: 1, found: { length: loads[SEAT]!.finds }, log: { passed: 2, rooms: [{ at: stations[HOME] }] } });
		expect(take(s)).toBe(2);
		// Then it's the same car, in the dark, on the way to the first station that isn't lit.
		expect(s.run).toMatchObject({ phase: 'fight', going: ids(HOME + 4), train: { load: SEAT } });
		expect(f(s).calm).toBe(false);
		expect(f(s).dark).toBeGreaterThan(0);
		finish(s);
		expect(s.run).toMatchObject({ at: where(HOME + 4), from: 'stop', stops: 2 });
	});
	test('a busy one is one fight and one stop', () => {
		const s = lit(3);
		board(s, { load: ONCE }, 90);
		expect(f(s)).toMatchObject({ calm: false, length: 60 });
		expect(s.passing).toBeNull();
		finish(s);
		expect(s.run).toMatchObject({ phase: 'choose', from: 'stop', at: where(HOME + 3), stops: 1, found: { length: loads[ONCE]!.finds } });
		expect(take(s)).toBe(2);
		expect(s.run.phase).toBe('fork');
	});
	test('a packed one stops everywhere, as it does in the dark', () => {
		const s = lit(3);
		for (let i = 1; i <= 3; i++) {
			if (i === 1) board(s, { load: EACH }); else { s.run.train!.loads = s.run.train!.loads.map(() => EACH); s.ride(120); }
			finish(s);
			expect(s.run).toMatchObject({ at: where(HOME + i), stops: i, found: { length: i * loads[EACH]!.finds } });
			expect(take(s)).toBe(i === 1 ? loads[EACH]!.powers : 1);
		}
	});
	test('the ride into the dark takes as long as the real train does', () => {
		const s = lit(2);
		s.run.phase = 'boarding';
		s.board({ trip: 't', service: 't', direction: 1, to: stations.at(-1)!, load: SEAT, loads: Array<string>(6).fill(SEAT), cars: [] }, [60, 60, 120, 150]);
		finish(s); take(s);
		expect(f(s)).toMatchObject({ calm: false, length: 40 });
	});
	test('nothing hurts her there, and nothing she does starts a fight', () => {
		const s = lit(6);
		board(s, { load: SEAT });
		put(s, 'crawler', f(s).player.x + 6, f(s).player.y, { stun: 0, timer: 0 });
		const all = run(s, 8, (t) => ({ x: Math.sin(t * 3), y: Math.cos(t * 2), special: true, bait: true, dash: true }));
		expect(s.run).toMatchObject({ health: 5, log: { specials: 0, baits: 0, hurtBy: {} } });
		expect(all.some((h) => h.type === 'hit')).toBe(false);
	});
	test('she can ask it to stop, and gets off at the next one', () => {
		for (const wait of [0, 1, 2]) {
			const s = lit(4);
			board(s, { load: SEAT });
			run(s, sit.each * wait + 1);
			expect(s.passing).toEqual({ station: stations[HOME + 1 + wait], stops: false });
			s.request(); s.request();
			expect(s.passing).toEqual({ station: stations[HOME + 1 + wait], stops: true });
			const before = f(s).left;
			expect(before).toBeCloseTo(sit.each - 1, 1);
			run(s, before + 0.1);
			expect(s.run).toMatchObject({ at: where(HOME + 1 + wait), stops: 1, been: ids(...Array.from({ length: wait + 2 }, (_, i) => HOME + i)) });
			expect(take(s)).toBe(Math.floor((wait + 1) / passing));
			expect(s.run).toMatchObject({ phase: 'fight', train: null, fight: { kind: 'stop' } });
			expect(s.camp()).toMatchObject({ at: where(HOME + 1 + wait) });
		}
	});
	test('half a minute at most, however far the lights go, and no less than a glance', () => {
		const long = lit(8), short = lit(1);
		board(long, { load: SEAT }); board(short, { load: SEAT });
		expect([f(long).length, f(short).length]).toEqual([sit.most, sit.least]);
	});
	test('trouble at a station brings the growth back there', () => {
		const alerts = [{ kind: 'live', stations: [stations[HOME + 3]!] }], s = lit(5, { alerts });
		board(s, { load: SEAT });
		expect(s.run.going).toEqual(ids(HOME + 1, HOME + 2));
		finish(s); take(s);
		expect(s.run.going).toEqual(ids(HOME + 3));
		expect(f(s).calm).toBe(false);
		finish(s); take(s);
		// Past it, the lights are on again.
		s.run.train!.loads = s.run.train!.loads.map(() => SEAT);
		s.ride(120);
		expect(s.run).toMatchObject({ going: ids(HOME + 4, HOME + 5), fight: { calm: true } });
	});
	test('so does trouble on the whole line, which names no station', () => {
		const s = lit(5, { alerts: [{ kind: 'live', stations: [] }] });
		board(s, { load: SEAT });
		expect(s.run).toMatchObject({ going: ids(HOME + 1), fight: { calm: false } });
	});
	test('trouble somewhere else leaves the seat as it is, with the lights on', () => {
		const dark = Object.keys(fightContent.shifts.alerts).find((id) => fightContent.shifts.alerts[id]!.dark)!, s = lit(3, { alerts: [{ kind: dark, stations: [stations[0]!] }] }), plain = lit(3);
		for (const x of [s, plain]) board(x, { load: SEAT });
		expect(s.run.fight).toMatchObject({ calm: true, dark: f(plain).dark });
	});
	test('home is a stop with lit stations past it too', () => {
		const s = start(RIVET, { lit: stations.slice(HOME - 1, HOME + 3) });
		board(s, { load: ONCE }); finish(s); take(s); s.getOff();
		board(s, { direction: 0, to: stations[0]!, load: ONCE });
		expect(s.run.going).toEqual(ids(HOME + 1, HOME));
	});
	test('only stations she hasn\'t reached yet count toward a power', () => {
		const s = lit(4);
		board(s, { load: ONCE });
		s.run.been.push(...ids(HOME + 1, HOME + 2));
		finish(s);
		expect(take(s)).toBe(Math.max(loads[ONCE]!.powers, 1));
		const t = lit(6);
		board(t, { load: SEAT });
		t.run.been.push(...ids(HOME + 1, HOME + 2, HOME + 3, HOME + 4));
		finish(t);
		expect(take(t)).toBe(1);
	});
	test('each ride gets the real time to its own stop', () => {
		const s = lit(2);
		board(s, { load: SEAT }, [60, 70, 150, 300] as unknown as number);
		finish(s); take(s);
		expect(s.run).toMatchObject({ going: ids(HOME + 3), hops: [300] });
		expect(f(s).length).toBeCloseTo(rideLength(150), 5);
	});
	test('a busy ride doesn\'t say what it\'s passing', () => {
		const s = lit(3);
		board(s, { load: ONCE });
		expect(s.passing).toBeNull();
	});
	test('home is always a stop, and there\'s nothing to earn on the way back', () => {
		const s = lit(3);
		board(s, { load: ONCE }); finish(s); take(s); s.getOff();
		const { found, powers } = structuredClone(s.run);
		board(s, { direction: 0, to: stations[0]!, load: SEAT });
		expect(s.run.going).toEqual(ids(HOME + 2, HOME + 1, HOME));
		run(s, f(s).length - 1);
		expect(s.passing).toEqual({ station: stations[HOME], stops: true });
		s.request();
		run(s, 2);
		expect(s.run).toMatchObject({ phase: 'fork', at: where(HOME), found, powers });
		s.getOff();
		expect(s.run).toMatchObject({ phase: 'over', end: 'home' });
	});
	test('a train that ends in the light stops there', () => {
		const s = lit(5);
		board(s, { load: SEAT, to: stations[HOME + 2]! });
		expect(s.run.going).toEqual(ids(HOME + 1, HOME + 2));
		finish(s); take(s);
		expect(s.run).toMatchObject({ phase: 'fork', at: where(HOME + 2) });
		expect(s.next).toBeNull();
	});
	test('each car says where it would take her and whether there\'s anything in it for her', () => {
		const s = start(RIVET, { lit: stations.slice(HOME, HOME + 5).filter((_, i) => i !== 1) });
		board(s, { loads: [SEAT, EACH, SEAT, EACH, SEAT, EACH], load: EACH });
		finish(s); take(s);
		const steps = s.steps;
		expect(steps.map((c) => c.load).toSorted()).toEqual([SEAT, EACH].toSorted());
		for (const c of steps) expect(c).toMatchObject({ to: stations[c.load === SEAT ? HOME + 5 : HOME + 2], pays: true });
		s.run.been.push(...ids(HOME + 2));
		expect(s.steps.map((c) => [c.load, c.pays]).toSorted()).toEqual([[SEAT, true], [EACH, false]].toSorted());
	});
	test('riding past lit stations is worth a power for every couple of them, on any car that doesn\'t stop', () => {
		for (const kind of [SEAT, ONCE]) for (const ahead of [1, 2, 3, 4, 5, 6]) {
			const s = lit(ahead);
			board(s, { load: kind });
			finish(s);
			expect(take(s), `${kind} ${ahead}`).toBe(Math.max(loads[kind]!.powers, Math.ceil(ahead / passing)));
		}
		// Stopping at every one is still worth more.
		expect(passing).toBeGreaterThan(1);
	});
	test('it comes to the same however she breaks up the trip', () => {
		const out = (ahead: number, stops: number[]) => {
			const s = lit(ahead);
			let n = 0;
			for (const wait of [...stops, 0]) {
				board(s, { load: SEAT });
				if (wait) { run(s, f(s).length / s.run.going.length * (wait - 1) + 0.2); s.request(); }
				finish(s);
				n += take(s);
				// Camping in between keeps count too.
				if (wait) { const camp = s.camp()!; expect(Shift.wake(fightContent, camp, { kind: 'day', lines: LINES, lit: [...s.run.lit] })!.run.odd).toBe(s.run.odd); }
			}
			while (s.here !== stations[HOME + ahead + 1]) { finish(s); n += take(s); }
			expect(s.run.odd).toBe(0);
			return n;
		};
		for (const ahead of [2, 3, 4, 5, 6]) for (const stops of [[1], [2], [1, 1], ...(ahead > 3 ? [[3], [1, 2], [2, 1], [1, 1, 1]] : [])]) if (stops.reduce((a, b) => a + b, 0) < ahead) expect(out(ahead, stops), `${ahead} past, stopping after ${stops}`).toBe(out(ahead, []));
	});
	test('a camp from before that was counted starts from nothing', () => {
		const s = lit(3);
		board(s, { load: SEAT }); s.request(); finish(s);
		const camp = s.camp()!, now = { kind: 'day', lines: LINES, lit: [...s.run.lit] };
		expect(camp.odd).toBe(1);
		for (const odd of [undefined, -1, 7, 'x']) expect(Shift.wake(fightContent, { ...camp, odd: odd as number }, now)!.run.odd).toBe(0);
	});
	test('in the dark, every car is a ride to the next stop', () => {
		for (const id of [SEAT, ONCE, EACH]) { const s = start(); board(s, { load: id }); expect(s.run).toMatchObject({ going: ids(HOME + 1), fight: { calm: false } }); }
	});
	test('lighting a station on the way makes it part of the ride home', () => {
		const s = start();
		board(s, { load: ONCE }); finish(s); take(s); s.getOff(); light(s);
		board(s, { load: ONCE }); finish(s); take(s); s.getOff(); light(s);
		board(s, { direction: 0, to: stations[0]!, load: SEAT });
		expect(s.run.going).toEqual(ids(HOME + 1, HOME));
	});
});
