import { trainsAt } from '../src/play/railway.ts';
import { describe, expect, test } from 'vitest';
import { fightContent, lines, rails } from '../src/content/index.ts';
import { type Doors, doorways } from '../src/rules/parts/doors.ts';
import { Shift } from '../src/rules/shift.ts';
import { liveAlert, type RawAlert, underway } from '../src/trains/alerts.ts';
import recorded from './recorded/alerts-blue-shuttles.json' with { type: 'json' };
import { f, HOME, ids, line, LINES, put, run, start, stations, STILL, TRAIN, WEAPONS } from './rules.ts';

// The bus that runs when the MBTA says buses replace trains.

const [name, room] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'bus')!, doors = room.does![0] as Doors, OUT = doors.at![1 - doors.on!]!, FRONT = doors.at![doors.on!]!;
/** Whatever shows the way up to the buses, wherever there's one. */
const UPSTAIRS = Object.values(fightContent.rooms).flatMap((r) => (r.uses ?? []).flatMap((u) => u.way?.thing ?? []));
/** Stands her by the way up. */
const by = (s: Shift) => { const u = [f(s).room, 'home'].flatMap((id) => fightContent.rooms[id]!.uses ?? []).find((u) => u.does === 'bus')!; Object.assign(f(s).player, { x: u.x, y: u.y }); return s; };
const lit = (buses: string[][], at = HOME) => start(undefined, { lights: true, buses, home: stations[at]!, lit: [stations[at]!] });
/** On the bus, with nothing on it yet. Nothing hurts her for long. */
function aboard(way: 0 | 1 = 1, seconds = 100): Shift { const s = by(lit([[]])); expect(s.catch(way, seconds)).toBe(true); s.run.health = s.run.full = 1e6; return s; }
const quiet = (s: Shift) => { Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); return s; };
/** The doors it's stopping to open, or has open. */
const doorway = (s: Shift) => doorways(f(s))[0];
/** Until the next time the back door opens, with nobody about. */
function stopped(s: Shift): Shift { for (let i = 0; i < 1200 && !f(s).happened.some((h) => h.type === 'opens'); i++) { quiet(s); s.step(STILL); } expect(doorway(s)!.left).toBeLessThanOrEqual(0); return quiet(s); }
/** Rides to the end with nobody on it. */
function through(s: Shift): void { for (let i = 0; i < 60 * 80 && s.run.phase === 'fight' && f(s).kind === 'bus'; i++) { quiet(s); s.step(STILL); } }
/** Gets past the powers at the end of a ride. */
const settle = (s: Shift) => { for (let i = 0; i < 600 && s.run.phase !== 'fork'; i++) { if (s.run.phase === 'choose') s.choose(s.run.offers[0]!); else s.step(STILL); } expect(s.run.phase).toBe('fork'); };
/** Whether she can get to one from there. Where the stairs go somewhere else too, she's asked as she walks onto them. */
const offered = (s: Shift) => s.near?.does === 'bus' || !!s.shared;

describe('where the buses are', () => {
	test('there\'s a way up only where one goes, whichever platform she\'s on', () => {
		for (const [buses, to] of [[[], [null, null]], [[ids(HOME, HOME + 1, HOME + 2)], [null, HOME + 1]], [[ids(HOME - 1, HOME)], [HOME - 1, null]], [[ids(HOME - 1, HOME, HOME + 1)], [HOME - 1, HOME + 1]], [[[]], [HOME - 1, HOME + 1]], [[ids(HOME + 1, HOME + 2)], [null, null]]] as [string[][], (number | null)[]][]) {
			const s = lit(buses), there = to.some((t) => t !== null);
			expect([s.busTo(0), s.busTo(1)]).toEqual(to.map((t) => (t === null ? null : stations[t]!)));
			expect(f(s).things.some((t) => UPSTAIRS.includes(t.kind))).toBe(there);
			expect(offered(by(s))).toBe(there);
			expect(s.catch(1, 100)).toBe(to[1] !== null);
		}
	});
	test('two stretches of it are two stretches, and she can\'t ride from one into the other', () => {
		const s = lit([ids(HOME - 1, HOME), ids(HOME + 1, HOME + 2)]);
		expect([s.busTo(0), s.busTo(1)]).toEqual([stations[HOME - 1], null]);
	});
	test('from the ends of the line there\'s nowhere past them', () => {
		expect([lit([[]], 0).busTo(0), lit([[]], stations.length - 1).busTo(1)]).toEqual([null, null]);
	});
	test('no train goes into it, and one that comes up to it goes no farther', () => {
		const s = start(undefined, { buses: [ids(HOME + 1, HOME + 2, HOME + 3)] });
		s.run.phase = 'boarding';
		expect(s.board({ ...TRAIN, loads: Array<string>(6).fill('busy') }, 100)).toBe(true);
		expect(s.run.going).toEqual(ids(HOME + 1));
		through(s); quiet(s); f(s).left = 0; settle(s);
		expect(s.steps).toEqual([{ at: 0, number: null, load: room.load, to: stations[HOME + 2], by: stations.at(-1), pays: true, bus: true }]);
		s.ride(100);
		expect([f(s).kind, f(s).room, s.run.going]).toEqual(['bus', name, ids(HOME + 2)]);
		const none = start(undefined, { buses: [ids(HOME, HOME + 1)] });
		none.run.phase = 'boarding';
		expect([none.board({ ...TRAIN }, 100), none.run.phase, f(none).kind]).toEqual([false, 'fight', 'platform']);
	});
	test('she can always walk', () => {
		const s = lit([[]]);
		expect([s.toward(0), s.toward(1)]).toEqual(ids(HOME - 1, HOME + 1));
	});
	test('any line can have one', () => {
		for (const [id, folder] of lines) {
			const track = { [id]: rails(folder) }, at = track[id]!.stations[1]!, s = Shift.start(fightContent, { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: track, line: id, home: at, lit: [at], lights: true, buses: [[]] });
			expect(by(s).catch(1, 100)).toBe(true);
			expect([f(s).room, s.run.going]).toEqual([name, [track[id]!.stations[2]]]);
		}
	});
});

describe('on the bus', () => {
	test('one ride is one station, both ways, and it\'s as full and as long as a bus ever is', () => {
		for (const way of [0, 1] as const) {
			const s = aboard(way);
			expect(s.run.going).toEqual(ids(HOME + (way ? 1 : -1)));
			expect([s.run.train!.load, f(s).width]).toEqual([room.load, room.width]);
			expect(f(s).length).toBeGreaterThanOrEqual(room.takes!.least);
			expect(f(s).length).toBeLessThanOrEqual(room.takes!.most);
			through(s); settle(s);
			expect(s.here).toBe(stations[HOME + (way ? 1 : -1)]);
			expect(s.steps[0]).toMatchObject({ bus: true, to: stations[HOME + (way ? 2 : -2)] });
			s.getOff();
			expect(['platform', 'station', 'stop']).toContain(f(s).kind);
		}
	});
	test('the length doesn\'t depend on a time nobody has', () => { expect(f(aboard(1, 0)).length).toBe(room.takes!.least); });
	test('it goes past whatever\'s lit, to the first dark one or as far as the buses do, and it\'s still a fight', () => {
		for (const [buses, on, to] of [[[[]], [1, 2], 3], [[[]], [2, 3], 1], [[ids(HOME, HOME + 1, HOME + 2)], [1, 2, 3], 2], [[ids(HOME, HOME + 1, HOME + 2)], [1], 2]] as const) {
			const s = by(start(undefined, { lights: true, buses: buses.map((b) => [...b]), lit: ids(HOME, ...on.map((n) => HOME + n)) })), way = Array.from({ length: to }, (_, i) => HOME + 1 + i);
			expect(s.busTo(1)).toBe(stations[HOME + to]);
			expect(s.catch(1, 100)).toBe(true);
			expect([!!f(s).calm, s.run.going, f(s).kind]).toEqual([false, ids(...way), 'bus']);
			expect(f(s).length).toBeLessThanOrEqual(room.takes!.most);
			through(s);
			// One set of powers for the lot, and somebody has the kettle on at each.
			expect([s.run.phase, s.run.more, s.here]).toEqual(['choose', fightContent.shifts.loads[room.load!]!.powers, stations[HOME + to]]);
			expect(s.run.been).toEqual(ids(HOME, ...way));
			settle(s);
		}
	});
	test('it stops where the growth\'s back, and at home', () => {
		const lights = ids(HOME, HOME + 1, HOME + 2, HOME + 3), back = by(start(undefined, { lights: true, buses: [[]], lit: lights, alerts: [{ kind: 'dark', stations: ids(HOME + 2) }] }));
		expect(back.busPast(1)).toEqual(ids(HOME + 1, HOME + 2));
		const s = by(start(undefined, { lights: true, buses: [[]], lit: [...lights, stations[HOME - 1]!] }));
		s.catch(1, 100); through(s); settle(s);
		// She turns back: past two lit ones and home, and she's home.
		s.getOff(); by(s);
		expect(s.busTo(0)).toBe(stations[HOME]);
	});
	test('at every stop there\'s the same warning, seen and heard, then both doors, and then it goes on', () => {
		const s = aboard(), when: [string, number][] = [];
		for (let i = 0; i < 60 * 80 && f(s).left > 0; i++) { quiet(s); s.step(STILL); for (const h of f(s).happened) if (h.type === 'chime' || h.type === 'opens' || h.type === 'shuts' || (h.type === 'voice' && [doors.says, doors.ends, ...doors.stops!.map((a) => a.says)].includes(h.says))) when.push([h.type, f(s).time]); const d = doorway(s)?.now; if (d) expect([d.x, d.from]).toEqual([OUT, FRONT]); }
		const at = (type: string) => when.filter(([t]) => t === type).map(([, t]) => t), opens = at('opens');
		expect(opens.length).toBeGreaterThanOrEqual(3);
		opens.forEach((t, i) => { expect(t - at('chime')[i]!).toBeCloseTo(2, 1); expect(t - at('voice')[i]!).toBeCloseTo(2, 1); if (at('shuts')[i]) expect(at('shuts')[i]! - t).toBeGreaterThan(1); });
	});
	test('more get on at the front every time, and none at the back', () => {
		const s = aboard(), on: number[] = [];
		for (let i = 0, n = 0; i < 60 * 34; i++) {
			s.step(STILL);
			for (const h of f(s).happened) if (h.type === 'opens') n++;
			for (const c of f(s).coming) if (c.y < f(s).top + 12 && c.left > 0.33) { on[n] = (on[n] ?? 0) + 1; expect(Math.abs(c.x - FRONT)).toBeLessThan(12); }
			Object.assign(f(s), { growth: [], nextWave: 1e6 });
		}
		expect(on[1]).toBeGreaterThan(2);
		expect(on[3]).toBeGreaterThan(on[1]!);
	});
	test('what\'s in front of the back door can be knocked out of it for good, and nowhere else', () => {
		const s = stopped(aboard()), { top } = f(s), out = put(s, 'crawler', OUT, top + 20, { stun: 1 }), stays = put(s, 'crawler', FRONT, top + 20, { stun: 1 }), far = put(s, 'crawler', OUT + 60, top + 20, { stun: 1 }), firm = put(s, 'crawler', OUT - 40, top + 30, { stun: 0 });
		const killed = s.run.killed, all = run(s, 1);
		expect(all.filter((h) => h.type === 'out').map((h) => 'id' in h && h.id)).toEqual([out.id]);
		expect(f(s).growth.map((e) => e.id)).toEqual(expect.arrayContaining([stays.id, far.id, firm.id]));
		expect(s.run.killed).toBe(killed + 1);
	});
	test('the doors do nothing to her, and she can\'t go out of either', () => {
		for (const x of [OUT, FRONT]) {
			const s = stopped(aboard()), p = f(s).player, { health } = s.run;
			Object.assign(p, { x, y: f(s).top + 14 });
			for (let t = 0; t < 60 * 6; t++) { quiet(s); s.step({ x: 0, y: -1, dash: t % 40 === 0 }); expect(p.y).toBeGreaterThan(f(s).top - 1); }
			expect([s.run.health, p.thrown, f(s).kind]).toEqual([health, 0, 'bus']);
		}
	});
	test('the first stop isn\'t long coming', () => { expect(f(stopped(aboard())).time).toBeLessThan(5); });
	test('at the last one, whatever\'s near either door gets off by itself, and what\'s farther in doesn\'t', () => {
		const s = aboard();
		while (doorway(s)?.now.stop !== 'station' || doorway(s)!.left > 0) { quiet(s); s.step(STILL); }
		quiet(s);
		Object.assign(f(s).player, { x: 230, y: f(s).bottom - 4 });
		const off = [put(s, 'crawler', OUT + 50, f(s).top + 40), put(s, 'crawler', FRONT + 30, f(s).top + 40)].map((e) => e.id), stays = put(s, 'crawler', 110, f(s).bottom - 6);
		expect(run(s, 1.5).flatMap((h) => (h.type === 'out' ? [h.id] : [])).sort()).toEqual(off.sort());
		expect(f(s).growth.map((e) => e.id)).toContain(stays.id);
	});
	test('it gets there with both doors open, and once it\'s empty she\'s there', () => {
		const s = aboard();
		while (f(s).left > 0) { quiet(s); s.step(STILL); }
		put(s, 'crawler', 100, f(s).bottom - 10);
		run(s, 4);
		expect([f(s).kind, f(s).over, doorway(s)?.now.x]).toEqual(['bus', null, OUT]);
		through(s);
		settle(s);
	});
	test('it always empties in the end, whatever\'s left on it and however long she stands there', () => {
		for (const kind of Object.keys(fightContent.enemies)) for (const x of [30, 140, 250]) {
			const s = aboard();
			while (doorway(s)?.now.stop !== 'station' || doorway(s)!.left > 0) { quiet(s); s.step(STILL); }
			quiet(s);
			Object.assign(f(s).player, { x, y: f(s).bottom - 4 });
			// Out of her reach, and more than she could deal with.
			for (const at of [60, 220]) put(s, kind, at, f(s).bottom - 6, { health: 1e6, full: 1e6 });
			for (let i = 0; i < 60 * 40 && s.run.phase === 'fight'; i++) s.step(STILL);
			expect([kind, x, s.run.phase]).toEqual([kind, x, expect.not.stringMatching('fight')]);
		}
	});
	test('a ride where she never moves gets there', () => {
		for (let seed = 1; seed <= 8; seed++) {
			const s = by(start(WEAPONS[seed % WEAPONS.length], { seed, lights: true, buses: [[]] }));
			s.catch(1, 100);
			s.run.health = s.run.full = 1e6;
			// Something can hold the doors for half a minute at each stop, and there are never more than five.
			const most = f(s).length + 5 * 31 + 40;
			for (let i = 0; i < 60 * most && s.run.phase === 'fight'; i++) s.step(STILL);
			expect([seed, s.run.phase]).toEqual([seed, expect.not.stringMatching('fight')]);
		}
	});
	test('the same bus is the same bus, there and back, and pays once', () => {
		const s = aboard(), { service } = s.run.train!;
		through(s); settle(s); s.getOff();
		expect(s.run.been).toEqual(ids(HOME, HOME + 1));
		const back = by(Object.assign(aboard(), {}));
		expect(back.run.train!.service).toBe(service);
	});
});

describe('the cord', () => {
	const { powers, finds } = fightContent.shifts.loads[room.load!]!, said = (all: ReturnType<typeof run>) => all.flatMap((h) => (h.type === 'voice' ? [h.says] : []));
	/** On a bus that goes past this many lit stations to a dark one. */
	const past = (n: number, been = false) => { const s = by(start(undefined, { lights: true, buses: [[]], home: stations[0]!, lit: stations.slice(0, n + 1) })); if (been) s.run.stops = 1; expect(s.catch(1, 100)).toBe(true); s.run.health = s.run.full = 1e6; return s; };
	/** Rides with nobody on it for this long, and says what happened. */
	const on = (s: Shift, seconds: number) => { const all: ReturnType<typeof run> = [], { fight } = s.run; for (let i = 0; i < seconds * 60 && s.run.phase === 'fight' && s.run.fight === fight; i++) { quiet(s); s.step(STILL); all.push(...f(s).happened); } return all; };
	/** Takes whatever powers there are, and says how many. */
	const takes = (s: Shift) => { let n = 0; while (s.run.phase === 'choose') { s.choose(s.run.offers[0]!); n++; } return n; };

	test('it\'s there only while the next stop is one it\'d go past', () => {
		const s = past(2), seen: string[] = [];
		while (f(s).left > 0) { const { station, stops } = s.passing!, now = `${station} ${stops}`; if (seen.at(-1) !== now) seen.push(now); quiet(s); s.step(STILL); }
		expect(seen).toEqual([`${stations[1]} false`, `${stations[2]} false`, `${stations[3]} true`]);
		const none = aboard(), { left } = f(none);
		expect(none.passing).toEqual({ station: stations[HOME + 1], stops: true });
		none.request();
		expect([f(none).asked, f(none).left, f(none).since]).toEqual([false, left, []]);
	});
	test('whenever she pulls it, it finishes the stop it\'s at, warns her like any other, and lets her off at that one', () => {
		for (let at = 0; at < 26; at += 0.7) {
			const s = past(2), { length } = f(s);
			on(s, at);
			const { station } = s.passing!, opening = doorway(s)?.left, count = stations.indexOf(station), { time } = f(s);
			s.request(); s.request();
			expect([f(s).asked, s.run.going, s.passing]).toEqual([true, stations.slice(1, count + 1), { station, stops: true }]);
			// She's still on the bus, and it's gone no faster for being asked.
			const all: [string, number][] = [], { fight } = s.run;
			while (s.run.phase === 'fight' && s.run.fight === fight) { quiet(s); s.step(STILL); for (const h of f(s).happened) all.push([h.type === 'voice' ? h.says : h.type, f(s).time]); if (!f(s).over) expect(f(s).time).toBeLessThan(70); }
			const when = (what: string) => all.filter(([w]) => w === what).map(([, t]) => t), [rings, opens] = [when('chime').at(-1)!, when('opens').at(-1)!];
			expect(when(room.cord!)).toHaveLength(1);
			expect(opens - rings, `${at}`).toBeGreaterThan(1.9);
			expect(opens).toBeGreaterThanOrEqual(length / 3 * count - 0.1);
			if (opening !== undefined) expect(when('shuts')[0]!).toBeLessThan(rings);
			expect(when('opens').length, `${at}`).toBe(when('chime').length + (opening! > 0 ? 1 : 0));
			expect(time).toBeLessThan(opens);
			takes(s);
			expect([s.here, f(s).kind, s.run.phase, s.run.train]).toEqual([station, 'stop', 'fight', null]);
		}
	});
	test('what\'s left on it has to be seen to, and she gets off as she was, with the buses still there', () => {
		const s = past(2);
		on(s, 3); s.request();
		while (f(s).left > 0) { quiet(s); s.step(STILL); }
		s.run.health = 7; s.run.full = 9;
		const last = put(s, 'crawler', 110, f(s).bottom - 6);
		run(s, 3);
		expect([f(s).kind, f(s).over, f(s).growth.map((e) => e.id)]).toEqual(['bus', null, [last.id]]);
		on(s, 3); takes(s);
		// Somebody's got the kettle on.
		expect([s.here, s.run.health, s.run.found.length > 0, s.busTo(1), f(s).things.some((t) => UPSTAIRS.includes(t.kind))]).toEqual([stations[1], 8, true, stations[3], true]);
		expect(by(s).catch(1, 100)).toBe(true);
		expect(s.run.going).toEqual(stations.slice(2, 4));
	});
	test('however she breaks up the trip, it never pays more than riding on, and it pays for what she rode', () => {
		const N = 4, ride = (cords: boolean[], been: boolean) => {
			const s = past(N, been), paid = { powers: 0, finds: 0, skips: 0 }, early: number[] = [];
			s.run.skips = 0;
			for (;;) {
				const { going } = s.run, from = stations.indexOf(going[0]!), pull = cords.findIndex((c, i) => c && i + 1 >= from) + 1, stops = pull > 0 && pull < N + 1;
				if (stops) { while (s.passing!.station !== stations[pull]) { quiet(s); s.step(STILL); } s.request(); }
				const had = s.run.found.length;
				through(s);
				paid.powers += takes(s); paid.finds += s.run.found.length - had; paid.skips = s.run.skips;
				if (!stops) return { ...paid, early };
				early.push(s.run.found.length);
				expect([s.here, s.run.skips]).toEqual([stations[pull], 0]);
				by(s).catch(1, 100);
			}
		};
		for (const been of [false, true]) {
			const whole = ride(Array<boolean>(N).fill(false), been);
			expect(whole).toMatchObject({ powers: been ? 1 : powers, finds });
			let some = 0;
			for (let n = 1; n < 2 ** N; n++) {
				const cords = Array.from({ length: N }, (_, i) => !!(n >> i & 1)), broken = ride(cords, been);
				expect(broken.powers, cords.join()).toBeLessThanOrEqual(whole.powers);
				expect(broken.powers).toBeGreaterThan(0);
				expect(broken.finds, cords.join()).toBe(finds);
				some += +(broken.early.at(-1)! > 0);
			}
			expect(some).toBeGreaterThan(8);
		}
	});
	test('going back and forth and pulling it every time gets her nothing', () => {
		const s = past(3), hop = (way: 0 | 1) => { s.request(); through(s); const n = takes(s); return [s.here, n, by(s).catch(way, 100)]; };
		hop(1); expect(hop(0)[0]).toBe(stations[2]);
		const { found, health } = structuredClone(s.run);
		for (let i = 0; i < 4; i++) expect([hop(1), hop(0)]).toEqual([[stations[1], 0, true], [stations[2], 0, true]]);
		expect([s.run.found, s.run.health, s.run.skips]).toEqual([found, health, fightContent.shifts.skips.start]);
	});
	test('it keeps its place in a save, on the bus and on the platform after', () => {
		for (const seconds of [0, 1, 5]) {
			const s = past(2);
			on(s, 3); s.request(); on(s, seconds);
			const again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
			for (const one of [s, again]) { through(one); takes(one); }
			expect(JSON.stringify(again.run)).toBe(JSON.stringify(s.run));
			expect([again.here, f(again).kind]).toEqual([stations[1], 'stop']);
		}
		const s = past(2);
		on(s, 3); s.request(); through(s); takes(s);
		const camp = s.camp()!, now = { kind: 'day', lines: LINES, lit: s.run.lit, buses: [[]] }, { early } = s.run;
		expect([early! > 0, camp.early]).toEqual([true, early]);
		const woke = Shift.wake(s.content, JSON.parse(JSON.stringify(camp)), now)!, had = woke.run.found.length;
		expect(woke.run.early).toBe(early);
		by(woke).catch(1, 100); woke.run.health = woke.run.full = 1e6; through(woke);
		expect([woke.run.found.length - had, 'early' in woke.run]).toEqual([finds - early!, false]);
		for (const bad of [-1, 0, 1.5, '2', null]) expect('early' in Shift.wake(s.content, { ...camp, early: bad as number }, now)!.run).toBe(false);
	});
	test('the alert can end or move once she\'s pulled it, and she still gets off there', () => {
		for (const after of [[], [ids(HOME + 3, HOME + 4)]]) {
			const s = past(2);
			on(s, 3); s.request(); s.replace(after); through(s); takes(s);
			expect([s.here, f(s).kind]).toEqual([stations[1], 'stop']);
			s.replace(after);
			expect([s.busTo(1), f(s).things.some((t) => UPSTAIRS.includes(t.kind)), s.toward(1)]).toEqual([null, false, stations[2]]);
		}
	});
	test('what\'s said when she pulls it is said for nothing else', () => {
		expect([doors.says, doors.held, doors.ends, ...doors.stops!.map((d) => d.says)]).not.toContain(room.cord);
		expect(said(on(past(2), 90))).not.toContain(room.cord);
	});
});

describe('what\'s on the floor when it gets there', () => {
	test('no cell runs out once it\'s there, and what she hasn\'t picked up by the time it\'s empty is hers', () => {
		const s = aboard();
		while (f(s).left > 0) { quiet(s); s.step(STILL); }
		s.run.full = 9; s.run.health = 3;
		put(s, 'crawler', 110, f(s).bottom - 6, { health: 1e6 });
		Object.assign(f(s).player, { x: 240, y: 90 });
		f(s).hearts = [{ x: 60, y: 100, left: 1 }, { x: 150, y: 120, left: 0.5 }];
		run(s, 12);
		expect([f(s).hearts.length, s.run.health]).toEqual([2, 3]);
		f(s).growth = [];
		const all = run(s, 0.1);
		expect([f(s).over, s.run.health, f(s).hearts.length, all.filter((h) => h.type === 'heal').length]).toEqual(['arrived', 5, 0, 2]);
	});
});

describe('when the alert changes under her', () => {
	test('on a platform the way up comes and goes with it', () => {
		const s = lit([]), way = () => f(s).things.some((t) => UPSTAIRS.includes(t.kind));
		s.replace([[]]); expect([way(), offered(by(s))]).toEqual([true, true]);
		s.replace([[]]); expect(f(s).things.filter((t) => UPSTAIRS.includes(t.kind)).length).toBe(1);
		s.replace([ids(HOME + 3, HOME + 4)]); expect([way(), offered(by(s)), s.catch(1, 100)]).toEqual([false, false, false]);
		// There and gone while the lights are off, and while she's below.
		s.replace([]); expect(way()).toBe(false);
	});
	test('a ride that\'s under way goes on to where it was going, and then the trains are back', () => {
		const s = aboard();
		s.replace([]);
		expect(s.run.buses).toEqual([[]]);
		through(s); settle(s);
		s.replace([]);
		expect([s.here, s.steps]).toEqual([stations[HOME + 1], []]);
		// There's nothing to stay on, and she isn't stuck.
		s.ride(100);
		expect(s.run.phase).toBe('fork');
		s.getOff();
		expect(s.run.phase).toBe('fight');
	});
	test('it can move while she\'s aboard, so the bus goes no farther', () => {
		const s = aboard();
		through(s); settle(s);
		s.replace([ids(HOME, HOME + 1)]);
		expect(s.steps).toEqual([]);
		s.replace([ids(HOME, HOME + 1, HOME + 2)]);
		expect(s.steps.map((x) => x.to)).toEqual(ids(HOME + 2));
	});
	test('trains stopping at the next station don\'t turn into a bus on their own', () => {
		const s = start();
		s.run.phase = 'boarding';
		s.board({ ...TRAIN, loads: Array<string>(6).fill('busy') }, 100);
		quiet(s); f(s).left = 0; settle(s);
		expect(s.steps.some((x) => x.bus)).toBe(false);
		s.replace([ids(HOME + 1, HOME + 2)]);
		expect(s.steps.map((x) => x.bus)).toEqual([true]);
	});
	test('everything about it can be put away and got out again', () => {
		const s = stopped(aboard());
		put(s, 'crawler', OUT, 90);
		const back = JSON.parse(JSON.stringify(s.run));
		expect(back).toEqual(s.run);
	});
});

describe('the recorded alerts', () => {
	const read = (id: number) => liveAlert(line, recorded.data[id] as RawAlert)!, days = (d: string) => Date.parse(`${d}T12:00:00-05:00`);
	test('each says which stations, in order, and none of them is just an outage', () => {
		expect(read(0).shuttle!.stations).toEqual(ids(1, 2, 3, 4, 5));
		expect(read(1).shuttle!.stations).toEqual(ids(4, 5, 6, 7));
		expect(read(2).shuttle!.stations).toEqual(stations);
		expect(new Set(recorded.data.map((a) => a.attributes.effect))).toEqual(new Set(['SHUTTLE']));
		expect(read(1).kind).toBe('dark');
	});
	/** The first one, listing only these stations. */
	const listing = (on: typeof line, ...some: string[]) => { const { attributes, ...rest } = recorded.data[0]!; return liveAlert(on, { ...rest, attributes: { ...attributes, informed_entity: some.map((stop) => ({ stop, route: on.id })) } } as RawAlert); };
	test('it\'s one stretch from the first station listed to the last, whichever of them are listed', () => {
		const all = ids(3, 4, 5, 6, 7);
		for (const some of [all, ids(3, 7), ids(7, 3), ids(3, 4, 6, 7), ids(5, 7, 3)]) expect(listing(line, ...some)).toMatchObject({ stations: [3, 4, 5, 6, 7], shuttle: { stations: all } });
	});
	test('one station by itself is no stretch, so it\'s nothing at all', () => { expect(listing(line, ...ids(4))).toBeNull(); });
	test('on a line that forks it goes along the branches it\'s on, and no other', () => {
		const stop = (id: string) => ({ id, name: id, platforms: [] }), forks = { ...line, stations: ['a', 'b', 'c', 'x', 'y', 'p', 'q'].map(stop), runs: [['a', 'b', 'c', 'x', 'y'], ['a', 'b', 'c', 'p', 'q']] }, along = (...some: string[]) => listing(forks, ...some)!.shuttle!.stations;
		expect([along('b', 'y'), along('b', 'q'), along('a', 'c'), along('p', 'q'), along('c', 'y', 'q')]).toEqual([['b', 'c', 'x', 'y'], ['b', 'c', 'p', 'q'], ['a', 'b', 'c'], ['p', 'q'], ['c', 'x', 'y', 'p', 'q']]);
	});
	test('one that\'s for next month isn\'t running today', () => {
		expect([0, 1, 2, 3].map((i) => underway(read(i), days('2026-12-29')))).toEqual([true, true, true, false]);
		expect([0, 3].map((i) => underway(read(i), days('2027-01-30')))).toEqual([false, true]);
	});
	test('without a time it\'s now, and with no end it goes on', () => {
		const one = (active_period: RawAlert['attributes']['active_period']) => liveAlert(line, { ...recorded.data[0], attributes: { ...recorded.data[0]!.attributes, active_period } } as RawAlert)!;
		expect([underway(one(null), 5), underway(one([]), 5), underway(one([{ start: '2026-01-01T00:00:00Z', end: null }]), days('2030-01-01')), underway(one([{ start: null, end: '2026-01-01T00:00:00Z' }]), days('2030-01-01'))]).toEqual([true, true, true, false]);
	});
	test('any other effect is no shuttle', () => {
		expect('shuttle' in liveAlert(line, { ...recorded.data[0], attributes: { ...recorded.data[0]!.attributes, effect: 'SUSPENSION' } } as RawAlert)!).toBe(false);
	});
});
test('a train that\'s stopped where the buses start is still there, and one that\'d be past it isn\'t', () => {
	const closed = [false, true, true, false];
	expect([0, 0.5, 1, 1.01, 1.5, 2, 2.9, 3, 3.5, 4].filter((at) => trainsAt(at, closed))).toEqual([0, 0.5, 1, 3, 3.5, 4]);
	expect([0, 2.5].filter((at) => trainsAt(at, []))).toEqual([0, 2.5]);
	expect([0, 1, 1.5].filter((at) => trainsAt(at, [true]))).toEqual([1.5]);
});
