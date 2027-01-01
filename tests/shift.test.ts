import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import type { FightContent } from '../src/rules/content.ts';
import { report } from '../src/rules/report.ts';
import type { Shift } from '../src/rules/shift.ts';
import { board, did, empty, f, HOME, put, RIVET, run, start, stations, STILL, thing, OPEN, away, where } from './rules.ts';

/** Skips to the next stop: the ride is over and the car is clear. */
function arrive(s: Shift) { f(s).growth = []; f(s).coming = []; f(s).left = -0.7; f(s).nextWave = 1e6; run(s, 1); }
const takeAll = (s: Shift) => { let n = 0; while (s.run.phase === 'choose') { s.choose(s.run.offers[0]!); n++; } return n; };
/** A shift that has just reached the station after home. */
function atFork(more: Parameters<typeof start>[1] = {}, train: Parameters<typeof board>[1] = {}): Shift { const s = start(RIVET, more); board(s, train); arrive(s); takeAll(s); return s; }

describe('the platform', () => {
	const DOOR = fightContent.rooms.platform!.doors![0]!;
	test('you board by walking through an open door, and nowhere else', () => {
		const walk = (x: number, doors: number) => { const s = start(); f(s).player.x = x; f(s).nextWave = 1e6; run(s, 2, { x: 0, y: -1, doors }); return s.run.phase; };
		expect([walk(DOOR, 2), walk(DOOR, 0), walk(230, 2)]).toEqual(['boarding', 'fight', 'fight']);
		// A train of one car has nothing standing at the second doorway.
		const SECOND = fightContent.rooms.platform!.doors![1]!;
		expect([walk(DOOR, 1), walk(SECOND, 1), walk(SECOND, 2)]).toEqual(['boarding', 'fight', 'boarding']);
	});
	test('a hit never knocks you onto a train or down a tunnel, and walking still works after one', () => {
		const hit = (x: number, y: number, vx: number, vy: number, input: object) => { const s = start(); Object.assign(f(s).player, { x, y: f(s).top + y, vx, vy }); f(s).nextWave = 1e6; run(s, 1, { ...STILL, ...input }); return s; };
		const thrown = hit(DOOR, 6, 0, -400, { doors: 2 });
		expect(thrown.run.phase).toBe('fight');
		expect(f(thrown).player.y).toBe(f(thrown).top + 4);
		expect(hit(DOOR, 6, 0, -400, { doors: 2, y: -1 }).run.phase).toBe('boarding');
		expect(hit(DOOR, 6, 200, 0, { doors: 2, y: -1, x: -1 }).run.phase).toBe('boarding');
		for (const [x, vx] of [[30, -400], [f(start()).width - 30, 400]] as const) {
			expect(f(hit(x, 40, vx, 0, { tunnels: OPEN })).kind).toBe('platform');
			expect(f(hit(x, 40, vx, 0, { tunnels: OPEN, x: -Math.sign(vx) })).kind).toBe('platform');
			expect(f(hit(x, 40, 0, 0, { tunnels: OPEN, x: Math.sign(vx) })).kind).toBe('tunnel');
			// A dash carries on after you let go.
			const s = start();
			Object.assign(f(s).player, { x: x + Math.sign(vx) * 2, dx: Math.sign(vx), dy: 0, dashing: 0.17 });
			run(s, 0.3, { ...STILL, tunnels: OPEN });
			expect(f(s).kind).toBe('tunnel');
		}
	});
	test('a train that goes nowhere from here leaves you on the platform', () => {
		for (const train of [{ direction: 0, to: stations.at(-1)! }, { to: stations[HOME]! }, { to: 'place-nowhere' }] as const) {
			const s = start();
			expect(board(s, train)).toBe(false);
			expect(s.run).toMatchObject({ phase: 'fight', train: null });
			run(s, 0.2);
			expect(f(s).kind).toBe('platform');
		}
	});
	test('nobody can board a second time, on the way or at a stop', () => {
		const s = empty();
		run(s, 1);
		const before = JSON.stringify(s.run);
		expect(s.board({ trip: 'other', service: 'other', direction: 0, to: stations[0]!, load: 'packed', cars: [] }, 90)).toBe(false);
		expect(JSON.stringify(s.run)).toBe(before);
		arrive(s);
		expect(s.board({ trip: 'other', service: 'other', direction: 0, to: stations[0]!, load: 'packed', cars: [] }, 90)).toBe(false);
		expect(s.run.phase).toBe('choose');
	});
	test('waiting a minute pays a power, three times at most, and the wait goes on', () => {
		const s = start();
		const paid: number[] = [];
		for (let t = 0; t < 300; t++) {
			f(s).nextWave = 1e6;
			run(s, 1);
			if (s.run.phase === 'choose') { paid.push(t); takeAll(s); expect(s.run.phase).toBe('fight'); }
		}
		expect(paid).toHaveLength(3);
		expect(paid[0]).toBeGreaterThanOrEqual(59);
		expect(s.run.log.choices.map((c) => c.from)).toEqual(['wait', 'wait', 'wait']);
	});
});

describe('along the line', () => {
	test('a packed train pays two powers at the first stop, a quiet one pays one, and an alert adds one', () => {
		const paid = (load: string, alert: { kind: string; stations: string[] } | null = null) => { const s = start(RIVET, { alerts: alert ? [alert] : [] }); board(s, { load }); arrive(s); return takeAll(s); };
		expect([paid('quiet'), paid('busy'), paid('packed'), paid('packed', { kind: 'held', stations: [] })]).toEqual([1, 1, 2, 3]);
	});
	test('and one at each stop after that', () => {
		const s = atFork({}, { load: 'packed' });
		s.ride(120);
		arrive(s);
		expect(takeAll(s)).toBe(1);
		expect(s.run.log.choices.map((c) => c.stop)).toEqual([1, 1, 2]);
	});
	test('a lit station heals one, and never past full', () => {
		const lit = [stations[HOME]!, stations[HOME + 1]!, stations[HOME + 2]!];
		const s = start(RIVET, { lit });
		s.run.health = 4;
		board(s);
		arrive(s);
		expect(s.run.health).toBe(5);
		s.run.offers = ['arc-weld'];
		takeAll(s);
		s.ride(120);
		arrive(s);
		expect(s.run.health).toBe(s.run.full);
		const dark = start();
		dark.run.health = 3;
		board(dark);
		arrive(dark);
		expect(dark.run.health).toBe(3);
	});
	test('getting off where it\'s dark means burning out every nest, and then it\'s lit', () => {
		const s = atFork();
		s.getOff();
		const nests = f(s).growth.filter((e) => e.nest);
		expect(nests).toHaveLength(2);
		nests[0]!.health = 0.1;
		nests[0]!.rust = nests[0]!.rusting = 1;
		run(s, 1);
		expect(f(s).over).toBeNull();
		expect(f(s).growth.filter((e) => e.nest)).toHaveLength(1);
		f(s).growth.find((e) => e.nest)!.health = 0.1;
		Object.assign(f(s).growth.find((e) => e.nest)!, { rust: 1, rusting: 1 });
		run(s, 4);
		expect(s.run).toMatchObject({ phase: 'fight', end: null, cleared: [stations[HOME + 1]] });
		expect(s.run.lit).toContain(stations[HOME + 1]);
		expect(f(s)).toMatchObject({ kind: 'stop', growth: [] });
	});
	test('growth that breeds but isn\'t a nest doesn\'t count toward lighting a station', () => {
		const s = atFork();
		s.getOff();
		for (let i = 0; i < 3; i++) Object.assign(put(s, 'nest', 100 + i * 30, 150), { health: 0.1, rust: 1, rusting: 1 });
		run(s, 1);
		expect(f(s).over).toBeNull();
	});
	test('nests are tougher further out and later on', () => {
		const health = (stops: number) => { const s = atFork(); for (let i = 1; i < stops; i++) { s.ride(120); arrive(s); takeAll(s); } s.getOff(); return f(s).growth.filter((e) => e.nest).map((e) => e.health); };
		expect(health(1)).toEqual([50, 50]);
		expect(health(3)).toEqual([66, 66, 66]);
		expect(health(6)).toHaveLength(4);
	});
	test('a train that ends early takes you no further than its last stop', () => {
		const s = atFork({}, { to: stations[HOME + 2]! });
		expect(s.next).toBe(stations[HOME + 2]);
		s.ride(120);
		arrive(s);
		takeAll(s);
		expect(s.next).toBeNull();
		s.ride(120);
		expect(s.run.phase).toBe('fork');
		s.getOff();
		expect(f(s).kind).toBe('station');
	});
	test('and nothing runs past the end of the line', () => {
		const s = start(RIVET, { home: stations[1]! });
		board(s, { direction: 0, to: stations[0]! });
		arrive(s);
		takeAll(s);
		expect(s.next).toBeNull();
		s.ride(120);
		expect(s.run).toMatchObject({ phase: 'fork', at: where(0) });
	});
	test('a ride needs a real time, and a missing one from the live feed changes nothing', () => {
		const s = empty();
		s.retime(NaN);
		expect(f(s).length).toBe(60);
		const fork = atFork();
		expect(() => fork.ride(NaN)).toThrow(/real time/);
	});
	test('an alert about a station only matters there and on the ride to it, and never at home', () => {
		const [house, next, later] = [HOME, HOME + 1, HOME + 2].map((i) => stations[i]!);
		for (const kind of Object.keys(fightContent.shifts.alerts)) {
			const made = (stations: string[] | null) => {
				const s = start(RIVET, { alerts: stations ? [{ kind, stations }] : [] });
				board(s, { cars: ['0700'] }, 90);
				const { length, shorts, dark } = s.run.fight!;
				arrive(s);
				return { length, shorts, dark, more: s.run.more };
			};
			const none = made(null);
			expect(made([later!]), kind).toEqual(none);
			expect(made([house!]), kind).toEqual(none);
			expect(made([next!]), kind).toEqual(made([]));
			expect(made([next!]), kind).not.toEqual(none);
		}
	});
	test('alerts: held makes rides longer, live makes the floor short out, dark turns the lights off', () => {
		const ride = (kind: string | null) => { const s = start(RIVET, { alerts: kind ? [{ kind, stations: [] }] : [] }); board(s, { cars: ['0700'] }, 90); return s; };
		expect([f(ride(null)).length, f(ride('held')).length]).toEqual([30, 45]);
		const held = ride('held');
		held.retime(60);
		expect(f(held).length).toBe(30);
		expect(f(ride('live')).shorts).toBe(true);
		expect(f(ride('dark')).dark).toBe(0.9);
	});
	test('a car she\'s made easier at the switchboard is written down as one', () => {
		const rode = (cleared: number) => { const s = start(RIVET); board(s, { load: 'packed', cleared }); return s.run.log.rooms.at(-1)!; };
		expect([rode(0).less, rode(0.5).less, rode(1).less]).toEqual([undefined, 0.15, 0.25]);
	});
	test('a floor that shorts out warns you first, then hurts', () => {
		const s = empty();
		Object.assign(f(s), { shorts: true, nextSpark: 1e6 });
		const { x, y } = f(s).player;
		f(s).sparks.push({ x, y, left: 2.6, hit: false });
		expect(did(run(s, 1), 'hurt')).toBe(0);
		expect(did(run(s, 0.3), 'hurt')).toBe(1);
		expect(s.run.log.hurtBy).toEqual({ short: 1 });
	});
});

describe('how hard it gets', () => {
	const coming = (kind: string, load: string) => { const s = start(RIVET, { kind }); board(s, { load }); Object.assign(f(s), { jolt: null, nextWave: 0 }); run(s, 0.02); return f(s).coming.length; };
	test('a fuller train and a busier hour bring more growth', () => {
		expect([coming('day', 'quiet'), coming('day', 'busy'), coming('day', 'packed')]).toEqual([2, 3, 4]);
		expect([coming('late', 'busy'), coming('rush', 'packed')]).toEqual([2, 4]);
	});
	test('growth is tougher late in the evening, and farther from home', () => {
		const health = (kind: string, minutes: number) => { const s = start(RIVET, { kind }); board(s); away(s, minutes); f(s).coming = [{ kind: 'crawler', x: 60, y: 90, left: 0.01 }]; Object.assign(f(s), { nextWave: 1e6 }); run(s, 0.03); return +f(s).growth[0]!.health.toFixed(2); };
		expect([health('day', 0), health('late', 0), health('day', 4)]).toEqual([3, 4.8, +(3 * (1 + 4 * fightContent.shifts.far.health)).toFixed(2)]);
	});
	test('each minute from home adds what shifts.json says: to waves, to how many there can be, to what nests make, and to who\'s asleep', () => {
		const { crowd } = Object.values(fightContent.enemies).flatMap((e) => (e.behavior.do === 'breed' ? [e.behavior] : []))[0]!;
		/** How many places they take up. Small ones share. */
		const places = (all: { kind: string; more?: number }[]) => Math.floor(all.reduce((sum, { kind, more = 0 }) => sum + (fightContent.enemies[kind]!.counts ?? 1) * (1 + more), 1e-6));
		/** The most there ever is, in a room far from home or by it, with only one of the four turned on. */
		const most = (what: 'wave' | 'crowd' | 'breed' | 'tunnel', minutes: number, by: number) => {
			const { shifts } = fightContent, s = start(RIVET, {}, { ...fightContent, shifts: { ...shifts, far: { ...shifts.far, health: 0, wave: 0, crowd: 0, breed: 0, tunnel: 0, change: 0, [what]: by } } });
			away(s, minutes);
			if (what === 'tunnel') { Object.assign(f(s).player, { x: f(s).width - 1, y: 80 }); run(s, 0.3, { x: 1, y: 0, tunnels: OPEN }); return f(s).growth.filter((e) => e.asleep).length; }
			board(s, { load: 'busy' });
			let n = 0;
			const watch = (seconds: number, count: () => number) => run(s, seconds, () => { s.run.health = s.run.full; f(s).player.safe = 1; n = Math.max(n, count()); return { x: 0, y: 0 }; });
			if (what === 'breed') {
				Object.assign(f(s), { nextWave: 1e6, left: 1e6, jolt: null, things: [], growth: [] });
				for (const [id, e] of Object.entries(fightContent.enemies)) if (e.behavior.do === 'breed') for (let i = 0; i < 2; i++) Object.assign(put(s, id, 60 + i * 250, 80), { stun: 0, timer: 0, second: 1e6, health: 1e6 });
				watch(200, () => { for (const e of f(s).growth) e.health = 1e6; return places(f(s).growth); });
				return n;
			}
			Object.assign(f(s), { nextWave: 0.1, left: 1e6, jolt: null });
			if (what === 'wave') { watch(0.5, () => f(s).coming.length); return n; }
			watch(120, () => { for (const e of f(s).growth) e.health = 1e6; return places([...f(s).growth, ...f(s).coming]); });
			return n;
		};
		expect(most('breed', 0, 1)).toBe(crowd);
		expect(most('breed', 6, 0.5)).toBe(crowd + 3);
		expect(most('crowd', 0, 1)).toBe(9);
		expect(most('crowd', 6, 1)).toBe(15);
		expect(most('wave', 10, 0.5) - most('wave', 0, 0.5)).toBeGreaterThanOrEqual(4);
		expect(most('tunnel', 10, 0.5) - most('tunnel', 0, 0.5)).toBe(5);
	});
	test('you charge faster in the rush', () => {
		const charge = (kind: string) => { const s = start(RIVET, { kind }); board(s); run(s, 0.5, { x: 1, y: 0 }); return f(s).player.charge; };
		expect(charge('rush') / charge('day')).toBeCloseTo(1.3, 1);
	});
});

describe('being down', () => {
	test('is the end: no healing, no dashing, no last release', () => {
		const s = empty(), p = f(s).player;
		s.run.health = 1;
		p.safe = 0;
		put(s, 'crawler', p.x + 5, p.y, { stun: 0 });
		f(s).hearts.push({ x: p.x, y: p.y, left: 9 }, { x: p.x + 12, y: p.y, left: 9 });
		s.run.full = 1;
		run(s, 0.2);
		expect(f(s).over).toBe('down');
		s.run.full = 5;
		f(s).hearts.push({ x: p.x, y: p.y, left: 9 });
		const after = run(s, 2, { x: 1, y: 0, dash: true });
		expect([did(after, 'heal'), did(after, 'dash')]).toEqual([0, 0]);
		expect(s.run).toMatchObject({ phase: 'over', end: 'down', health: 0 });
	});
});

describe('a line that isn\'t the Blue Line', () => {
	test('works from its stations and places alone', () => {
		const content: FightContent = { ...fightContent, things: { ...fightContent.things, crate: { size: 8, solid: true, health: 3, hurtBy: ['strike', 'shock'] } } };
		const s = start(RIVET, { lines: { 'Made-up': { stations: ['x-1', 'x-2', 'x-3'], minutes: [0, 2, 5], places: [{ id: 'all', from: 'x-1', to: 'x-3', open: true, madeOf: { panel: 'crate' } }] } }, line: 'Made-up', home: 'x-2', lit: ['x-2'] }, content);
		board(s, { to: 'x-3', cars: ['1'] });
		arrive(s);
		takeAll(s);
		s.getOff();
		expect(f(s).things.some((t) => t.kind === 'crate')).toBe(true);
		for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		run(s, 4);
		board(s, { direction: 0, to: 'x-1' });
		arrive(s);
		s.getOff();
		expect(report(s.run, 'x')).toMatchObject({ line: 'Made-up', from: 'x-2', to: 'x-2', cleared: ['x-3'], end: 'home', direction: 0 });
	});
});

describe('the report', () => {
	test('tells two trips apart that ended on the first ride', () => {
		const dies = (direction: 0 | 1) => { const s = start(); board(s, { direction, to: stations.at(direction - 1 === 0 ? -1 : 0)! }); s.run.health = 1; f(s).player.safe = 0; put(s, 'crawler', f(s).player.x + 5, f(s).player.y, { stun: 0 }); run(s, 2); return report(s.run, 'x'); };
		expect([dies(0), dies(1)].map((r) => [r.direction, r.end, r.to, r.rooms[1]!.at])).toEqual([[0, 'down', stations[HOME], stations[HOME - 1]], [1, 'down', stations[HOME], stations[HOME]]]);
	});
	test('counts a special only when it did something, and growth the water finished', () => {
		const s = empty('third-rail-coil'), p = f(s).player;
		run(s, 3, { x: 0, y: 0, special: true });
		expect(s.run.log.specials).toBe(0);
		thing(s, 'puddle', p.x + 60, p.y, 30);
		put(s, 'crawler', p.x + 50, p.y);
		put(s, 'crawler', p.x + 76, p.y, { health: 0.5 });
		f(s).player.specialWait = 0;
		f(s).things[0]!.live = 0.01;
		run(s, 0.02);
		expect([s.run.log.byPlace, s.run.killed]).toEqual([1, 1]);
		run(s, 0.05, { x: 0, y: 0, special: true });
		expect(s.run.log.specials).toBe(1);
	});
	test('counts bait', () => { const s = empty(); run(s, 1, { ...STILL, bait: true }); expect(s.run.log.baits).toBe(1); });
});
