import { describe, expect, test, vi } from 'vitest';
import { lines } from '../src/content/index.ts';
import type { Input } from '../src/rules/state.ts';
import { Controls } from '../src/play/controls.ts';
import { PlatformTrains } from '../src/play/platform.ts';
import { dots, Railway } from '../src/play/railway.ts';
import { keep, load } from '../src/play/save.ts';
import { count, keepClean, nextTime } from '../src/play/words.ts';
import { MbtaFeed, readTrips, RequestBudget } from '../src/trains/mbta.ts';
import { TimetableStore } from '../src/trains/timetable-store.ts';
import type { BoardRow } from '../src/trains/types.ts';
import late from './recorded/predictions-blue-late.json' with { type: 'json' };
import { together, whole } from './whole.ts';

const { line, timetable } = lines.get('Blue')!, T0 = Date.parse(late.recorded);
const memory = () => { const kept = new Map<string, string>(); return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }; };
const row = (trip: string, at: number, direction: 0 | 1 = 1): BoardRow => ({ trip, at, direction, to: direction ? 11 : 0, load: 'busy', stops: new Map() } as unknown as BoardRow);

describe('trains at the platform', () => {
	/** Runs the platform for some seconds and notes when things happened. */
	const run = (trains: PlatformTrains, rows: BoardRow[], from: number, seconds: number) => {
		const seen: [string, number][] = [];
		// A real board drops a train once it's due.
		for (let t = 0; t < seconds; t += 1 / 60) { const now = T0 + (from + t) * 1e3, what = trains.step(1 / 60, now, rows.filter((r) => r.at >= now)); if (what) seen.push([what, Math.round(from + t)]); }
		return seen;
	};
	test('a train opens its doors when it\'s due, waits 20 seconds and goes', () => {
		const trains = new PlatformTrains();
		expect(run(trains, [row('a', T0 + 30e3)], 0, 60)).toEqual([['coming', 27], ['open', 30], ['closing', 50]]);
		expect(trains.here).toBeNull();
	});
	test('it comes in from behind and leaves ahead, whichever way it\'s going', () => {
		for (const direction of [0, 1] as const) {
			const trains = new PlatformTrains(), rows = [row('a', T0 + 3e3, direction)], way = direction ? 1 : -1;
			run(trains, rows, 0, 1);
			expect(trains.here!.x * way).toBeLessThan(0);
			run(trains, rows, 1, 3);
			expect(trains.here).toEqual({ x: 0, open: true, doors: 1 });
			run(trains, rows, 4, 20);
			expect(trains.here!.x * way).toBeGreaterThan(0);
			expect(trains.open).toBe(false);
		}
	});
	test('a long train still arrives on time, and all of it goes past before the next', () => {
		const trains = new PlatformTrains(() => ({ ahead: 466 * 2, behind: 466 * 3 })), rows = [row('a', T0 + 30e3)];
		const seen = run(trains, rows, 0, 49), last = () => trains.here!.x;
		expect(seen.map(([what, t]) => [what, t])).toEqual([['coming', 25], ['open', 30]]);
		run(trains, rows, 49, 3);
		let before = last();
		for (let i = 0; trains.here; i++) { run(trains, rows, 52 + i / 60, 1 / 60); if (trains.here) { expect(last()).toBeGreaterThanOrEqual(before); before = last(); } }
		expect(before).toBeGreaterThan(466 * 3 + 600);
	});
	test('the same train never comes twice, and a second one waits for the first to clear', () => {
		const trains = new PlatformTrains(), rows = [row('a', T0 + 5e3), row('b', T0 + 9e3, 0)];
		expect(run(trains, rows, 0, 90).map(([what]) => what)).toEqual(['coming', 'open', 'closing', 'coming', 'open', 'closing']);
	});
	test('once nothing goes anywhere from here, one that\'s in leaves at once, one that\'s coming doesn\'t open its doors, and none is held outside', () => {
		const on = (after: number) => {
			const trains = new PlatformTrains(), rows = [row('a', T0 + 5e3), row('b', T0 + 6e3)], seen: string[] = [];
			run(trains, rows, 0, after);
			for (let t = after; t < after + 60; t += 1 / 60) { const now = T0 + t * 1e3, what = trains.step(1 / 60, now, [], () => true); if (what) seen.push(`${what} ${Math.round(t - after)}`); }
			return [...seen, trains.busy];
		};
		expect([on(10), on(4)]).toEqual([['closing 0', false], ['passes 1', false]]);
	});
	test('two trains due at the same moment both come', () => {
		const trains = new PlatformTrains(), rows = [row('a', T0 + 10e3), row('b', T0 + 10e3, 0)];
		expect(run(trains, rows, 0, 9)).toEqual([['coming', 7]]);
		expect(trains.waiting.map((r) => r.trip)).toEqual(['b']);
		expect(run(trains, rows, 9, 60).map(([what]) => what)).toEqual(['open', 'closing', 'coming', 'open', 'closing']);
	});
	test('how long until one\'s doors open is right for each, held outside or not', () => {
		const trains = new PlatformTrains(() => ({ ahead: 466, behind: 466 * 2 })), rows = [row('a', T0 + 10e3), row('b', T0 + 12e3), row('c', T0 + 14e3)], said = rows.map((): number[] => []), opened: Record<string, number> = {};
		for (let t = 0; t < 90; t += 1 / 60) { const now = T0 + t * 1e3, what = trains.step(1 / 60, now, rows.filter((r) => r.at >= now)); if (what === 'open') opened[trains.row!.trip] = t; for (const [i, r] of rows.entries()) if (!(r.trip in opened) && (r === rows[0] || trains.waiting.includes(r) || r === trains.row)) said[i]!.push(t + trains.until(r, now)); }
		expect(Object.keys(opened)).toEqual(['a', 'b', 'c']);
		for (const [i, r] of rows.entries()) { expect(said[i]!.length).toBeGreaterThan(300); for (const at of said[i]!) expect(Math.abs(at - opened[r.trip]!)).toBeLessThan(0.3); }
	});
	test('a train that\'s been doesn\'t come back, whatever the feed says or calls it', () => {
		const trains = new PlatformTrains(), first = { ...row('a', T0 + 5e3), live: false };
		expect(trains.came(first)).toBe(false);
		expect(run(trains, [first], 0, 40)).toHaveLength(3);
		const moved = { ...first, at: T0 + 80e3 }, renamed = { ...row('real', T0 + 70e3), live: true }, other = { ...row('back', T0 + 70e3, 0), live: true };
		expect([moved, renamed, other].map((r) => trains.came(r))).toEqual([true, true, false]);
		expect(run(trains, [moved, renamed], 40, 60)).toEqual([]);
		expect(trains.came({ ...row('next', T0 + 300e3), live: true })).toBe(false);
	});
	test('it stands still while the platform\'s time is held', () => {
		const trains = new PlatformTrains();
		for (let i = 0; i < 600; i++) expect(trains.step(1 / 60, T0, [row('a', T0 + 10e3)])).toBeNull();
	});
});

describe('controls', () => {
	const dir = ({ x, y }: Input) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
	test('a thumb pushes from wherever it lands, and only on the left', () => {
		const c = new Controls();
		c.down(1, 500, 100, 600);
		expect(c.stick).toBeNull();
		c.down(1, 100, 100, 600);
		c.move(1, 120, 100, 40);
		expect(dir(c.read())).toEqual([0.5, 0]);
		c.move(1, 400, 100, 40);
		expect(dir(c.read())).toEqual([1, 0]);
		// The stick followed, so turning back doesn't take a long drag.
		c.move(1, 300, 100, 40);
		expect(dir(c.read())).toEqual([-0.9, 0]);
		c.up(1);
		expect(dir(c.read())).toEqual([0, 0]);
	});
	test('a second finger doesn\'t take the stick over', () => {
		const c = new Controls();
		c.down(1, 100, 100, 600); c.down(2, 50, 50, 600); c.move(2, 0, 0, 40); c.up(2);
		expect(c.stick).toMatchObject({ id: 1, x: 100 });
	});
	test('keys go no faster on a slant, and a held button counts once', () => {
		const c = new Controls();
		c.key('KeyW', true); c.key('ArrowRight', true);
		expect(dir(c.read())).toEqual([0.71, -0.71]);
		c.key('Space', true); c.key('Space', true, true);
		expect(c.read().dash).toBe(true);
		expect(c.read().dash).toBeUndefined();
	});
	test('after a refused train, you have to let go before you move again', () => {
		const c = new Controls();
		c.key('KeyW', true); c.mustLetGo();
		expect(dir(c.read())).toEqual([0, 0]);
		c.key('KeyW', false); c.read(); c.key('KeyW', true);
		expect(dir(c.read())).toEqual([0, -1]);
	});
	test('letting go forgets the stick, the keys and the buttons', () => {
		const c = new Controls();
		c.down(1, 10, 10, 600); c.move(1, 90, 10, 40); c.key('KeyD', true); c.press('dash');
		c.letGo();
		expect(c.read()).toEqual({ x: 0, y: 0 });
	});
	test('a thumb, a key and a controller can each hold the button for what\'s in reach, and it\'s only pressed the once', () => {
		const c = new Controls(), pad = (...on: number[]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }) as unknown as Gamepad;
		const ways: [() => void, () => void][] = [[() => { c.press('use'); c.hold(true); }, () => c.hold(false)], [() => { c.key('KeyF', true); }, () => { c.key('KeyF', false); }], [() => { c.pad(pad(3)); }, () => { c.pad(pad()); }]];
		for (const [on, off] of ways) {
			on();
			expect([c.read(), c.read()]).toMatchObject([{ use: true, holds: true }, { holds: true }]);
			on();
			off();
			c.read();
			expect(c.read().holds).toBeUndefined();
			off();
		}
	});
	test('what she\'s holding up stays there for a second after a menu, or until she presses something', () => {
		const held = () => { const c = new Controls(); c.press('use'); c.hold(true); c.read(); c.letGo(); c.hold(false); return c; }, c = held();
		// Moving isn't pressing: she may only be getting out from under it.
		c.key('KeyD', true);
		for (let i = 0; i < 55; i++) expect(c.read().holds).toBe(true);
		for (let i = 0; i < 10; i++) c.read();
		expect(c.read().holds).toBeUndefined();
		const other = held();
		expect(other.read().holds).toBe(true);
		other.press('dash');
		expect(other.read().holds).toBeUndefined();
		// With nothing in her hands there's nothing to keep up.
		const none = new Controls();
		none.letGo();
		expect(none.read().holds).toBeUndefined();
	});
	test('a controller moves and presses, with a dead center', () => {
		const c = new Controls(), pad = (...on: number[]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }) as unknown as Gamepad;
		expect(dir(c.read([0.1, 0.1]))).toEqual([0, 0]);
		expect(dir(c.read([-0.8, 0]))).toEqual([-0.8, 0]);
		expect(c.pad(pad(0))).toBe(false);
		c.pad(pad(0));
		expect(c.read().dash).toBe(true);
		expect(c.read().dash).toBeUndefined();
		expect(c.pad(pad(9))).toBe(true);
		expect(c.pad(pad(9))).toBe(false);
		// Holding down what picked something up doesn't put it away again.
		c.pad(pad(3));
		expect([c.menu(pad(3)), c.menu(pad()), c.menu(pad(3)), c.menu(pad(1))]).toEqual([null, null, 'use', 'back']);
	});
});

describe('what\'s kept on the device', () => {
	test('it comes back as it was', () => {
		const store = memory(), save = { ...load(store), lit: ['place-mvbcl'], weapon: 'coil', quiet: true, seen: ['move'] };
		keep(store as unknown as Storage, save);
		expect(load(store)).toEqual(save);
	});
	test('what she\'s found, opened and bought are kept side by side', () => {
		const store = memory(), save = { ...load(store), lit: ['place-aqucl'], tools: ['boots', 'long-gone'], tool: 'boots', opened: ['place-aqucl/a+b'], owns: ['coffee', 'long-gone'], purse: { cents: 45, tickets: { 3: 2 } } };
		for (let i = 0; i < 2; i++) { keep(store as unknown as Storage, save); expect(load(store)).toEqual(save); }
	});
	test('a save from before there was anything to buy or anywhere to explore still opens', () => {
		const store = memory(), old = { version: 2, lit: ['place-aqucl'], weapon: 'rivet-gun', seen: ['move'], quiet: true, camp: null, read: ['place-aqucl'], has: ['fish'], met: {}, purse: { cents: 700, tickets: { 3: 2 } }, skips: 2 };
		store.setItem('minor-delays.save', JSON.stringify(old));
		expect(load(store)).toEqual({ ...old, reports: true, built: null, knew: null, won: [], tools: [], tool: null, opened: [], owns: null, alerts: { told: [], fixed: [] } });
	});
	test('trip reports start off for anyone whose browser asks not to be tracked, and stay how she left them', () => {
		const store = memory();
		vi.stubGlobal('navigator', { globalPrivacyControl: true });
		expect(load(store).reports).toBe(false);
		keep(store, { ...load(store), reports: true });
		expect(load(store).reports).toBe(true);
		vi.unstubAllGlobals();
		keep(store, { ...load(store), reports: false });
		expect(load(store).reports).toBe(false);
	});
	test('a save from when each line had its own list still opens', () => {
		const store = memory();
		store.setItem('minor-delays.save', '{"version":1,"lit":{"Blue":["place-mvbcl","place-state"],"Orange":["place-state",7],"Red":"?"},"weapon":"rivet-gun","seen":["move"],"quiet":true}');
		expect(load(store)).toEqual({ version: 2, lit: ['place-mvbcl', 'place-state'], weapon: 'rivet-gun', seen: ['move'], quiet: true, reports: true, camp: null, read: [], has: [], built: null, knew: null, won: [], met: {}, tools: [], tool: null, opened: [], purse: { cents: 0, tickets: {} }, owns: null, skips: null, alerts: { told: [], fixed: [] } });
	});
	test('damage costs only the damaged part', () => {
		const store = memory();
		store.setItem('minor-delays.save', '{"lit":["place-aport",7],"weapon":3,"seen":null}');
		expect(load(store)).toEqual({ version: 2, lit: ['place-aport'], weapon: '', seen: [], quiet: false, reports: true, camp: null, read: [], has: [], built: null, knew: null, won: [], met: {}, tools: [], tool: null, opened: [], purse: { cents: 0, tickets: {} }, owns: null, skips: null, alerts: { told: [], fixed: [] } });
		store.setItem('minor-delays.save', '{"owns":["coffee",3,"coffee","long-gone"],"purse":{"cents":"x","tickets":{"3":2,"4":-1}}}');
		expect(load(store)).toMatchObject({ owns: ['coffee', 'long-gone'], purse: { cents: 0, tickets: { 3: 2 } } });
		store.setItem('minor-delays.save', '{"owns":"coffee"}');
		expect(load(store).owns).toBeNull();
		store.setItem('minor-delays.save', '{oh no');
		expect(load(store).lit).toEqual([]);
	});
});

describe('the line right now', () => {
	const maverick = line.stations.findIndex((s) => s.id === 'place-mvbcl');
	const railway = (answer: () => Promise<Response>, clock = () => T0) => new Railway(line, new MbtaFeed(answer as typeof fetch, clock, new RequestBudget()), new TimetableStore(line, timetable, memory() as unknown as Storage));
	test('a recorded evening puts trains along the line, going both ways', () => {
		const out = dots(line, timetable, T0, readTrips(line, late as never));
		expect(out.length).toBeGreaterThan(2);
		expect(new Set(out.map((d) => d.direction)).size).toBe(2);
		for (const { at } of out) { expect(at).toBeGreaterThanOrEqual(0); expect(at).toBeLessThanOrEqual(line.stations.length - 1); }
	});
	test('they move the way they\'re going, with a feed and without', () => {
		const trips = readTrips(line, late as never), noon = Date.parse('2026-12-29T17:00:00Z');
		for (const [at, live] of [[T0, trips], [noon, null]] as const) for (const direction of [0, 1] as const) {
			const middle = (now: number) => dots(line, timetable, now, live).filter((d) => d.direction === direction && d.at > 2 && d.at < 9).map((d) => d.at);
			const [before] = middle(at), after = middle(at + 20e3);
			expect(before).toBeDefined();
			// The same train is the nearest one ahead, and not far off.
			const moved = after.map((a) => (a - before!) * (direction ? 1 : -1)).filter((d) => Math.abs(d) < 0.5);
			expect(moved.some((d) => d > 0)).toBe(true);
			expect(moved.every((d) => d >= 0)).toBe(true);
		}
	});
	test('without a feed they come from the timetable', () => {
		// A Tuesday at 5 in the afternoon.
		const at = Date.parse('2026-12-29T22:00:00Z'), before = dots(line, timetable, at, null);
		expect(before.length).toBeGreaterThan(4);
		expect(dots(line, timetable, Date.parse('2026-12-29T08:00:00Z'), null)).toEqual([]);
	});
	test('it says it\'s live only while the answer is fresh, and asks no more often than it\'s told', async () => {
		let asked = 0;
		const r = railway(async () => { asked++; return new Response(JSON.stringify(late)); }), now = Date.now();
		expect(r.state(now)).toBe('looking');
		await r.look(now); await r.look(now + 5e3);
		expect(asked).toBe(1);
		expect(r.state(now + 1e3)).toBe('live');
		expect(r.live(now + 1e3)!.length).toBeGreaterThan(0);
		expect(r.state(now + 90e3)).toBe('timetable');
		expect(r.live(now + 90e3)).toBeNull();
	});
	test('two lines are one request, each gets its own trains out of it, and neither asks again until it\'s time', async () => {
		const other = lines.get('Orange')!, urls: URL[] = [], feed = new MbtaFeed((async (url: string) => { urls.push(new URL(url)); return new Response(JSON.stringify(url.includes('/alerts') ? { data: [] } : together(late, line.id, [other.line], T0))); }) as typeof fetch, () => T0, new RequestBudget());
		const both: Railway[] = [line, other.line].map((l) => new Railway(l, feed, new TimetableStore(l, lines.get(l.id)!.timetable, memory() as unknown as Storage), () => both)), now = Date.now();
		for (const one of both) { await one.look(now); await one.lookForAlerts(now); }
		expect(urls.map((u) => [u.pathname, u.searchParams.get('filter[route]')])).toEqual([['/predictions', 'Blue,Orange'], ['/alerts', 'Blue,Orange']]);
		expect(both.map((r) => r.state(now))).toEqual(['live', 'live']);
		// The two share every platform number at State, so whose a train is has to come from its route.
		expect(both[0]!.live(now)).toEqual(readTrips(line, late as never));
		expect(both[1]!.live(now)!.map((t) => [t.trip, t.stops.length])).toEqual([0, 1].map((way) => [`Orange-${way}`, other.line.stations.length]));
		await both[1]!.look(now + 5e3); await both[0]!.look(now + 5e3);
		expect(urls.length).toBe(2);
	});
	test('when the feed is down there\'s still a board', async () => {
		const r = railway(async () => { throw new Error('down'); }), at = Date.parse('2026-12-29T22:00:00Z');
		await r.look(Date.now()); await r.lookForAlerts(Date.now());
		expect(r.state(Date.now())).toBe('timetable');
		expect(r.alerts).toEqual([]);
		expect(r.board(maverick, at, null).length).toBeGreaterThan(5);
	});
	test('alerts are asked for once a minute at most, and the cars come with the trains', async () => {
		const asked: string[] = [], r = railway(async (...[url]: unknown[]) => { asked.push(/\/(\w+)\?/.exec(String(url))![1]!); return new Response('{"data":[]}'); });
		for (let t = 0; t < 120e3; t += 1e3) { await r.lookForAlerts(T0 + t); await r.look(T0 + t, 6e4); }
		expect(asked.sort()).toEqual(['alerts', 'alerts', 'predictions', 'predictions']);
	});
	test('a ride goes by the feed\'s times for its train, and by the last known without them', async () => {
		let answer: unknown = late;
		const r = railway(async () => new Response(JSON.stringify(answer))), trip = readTrips(line, late as never).find((t) => t.stops.length > 4)!, known = new Map([[trip.stops[3]!.station, 5], [99, 7]]);
		expect(r.stops(trip.trip, known)).toEqual(known);
		await r.look(T0);
		const now = new Map([[99, 7], ...trip.stops.map((s) => [s.station, s.at] as const)]);
		expect(r.stops(trip.trip, known)).toEqual(now);
		answer = { data: [] };
		await r.look(T0 + 21e3);
		expect(r.stops(trip.trip, now)).toEqual(now);
	});
	test('the number on the front of a train is the one the feed has first, but not for one that\'s just turned around', async () => {
		let answer: unknown = whole();
		const r = railway(async () => new Response(JSON.stringify(answer))), trains = whole().included.filter((v) => v.type === 'vehicle') as unknown as { attributes: { carriages: { label: string }[] }; relationships: { trip: { data: { id: string } }; stop: { data: { id: string } } } }[], of = (platform: string) => trains.find((v) => v.relationships.stop.data.id === platform)!.relationships.trip.data.id;
		expect(r.front(of('70044'))).toBeUndefined();
		await r.look(T0);
		expect([of('70044'), of('70045'), 'nobody'].map((trip) => r.front(trip))).toEqual(['0786', '0784', undefined]);
		// At Wonderland and about to leave.
		expect([r.cars(of('70059')).cars.length, r.front(of('70059'))]).toEqual([6, undefined]);
		// Without an answer it still has what it last heard, which counts for as long as the times do.
		answer = null;
		await r.look(T0 + 21e3);
		expect(r.front(of('70044'))).toBe('0786');
	});
	test('the time between stops is the real train\'s if it\'s known', () => {
		const r = railway(async () => { throw new Error('down'); });
		expect(r.seconds(4, 5, new Map([[4, T0], [5, T0 + 200e3]]), T0)).toBe(200);
		expect(r.seconds(4, 5, null, T0)).toBeGreaterThan(30);
	});
});

test('at the switchboard a train goes by its real number, or by what\'s on the board if nobody\'s said', () => {
	expect(([['0738', 2], ['0738', 0], ['', 2], ['', 0]] as const).map(([name, n]) => keepClean({ last: false, name, n }))).toEqual(['Keep train 0738 clean to', 'Keep train 0738 clean to', 'Keep train 2 clean to', 'Keep the green train clean to']);
	expect(['0738', ''].map((name) => keepClean({ last: true, name, n: 1 }))).toEqual(['Keep your train 0738 clean to', 'Keep your train clean to']);
});
test('times read like a departure board', () => {
	expect([nextTime(54e3), nextTime(400), nextTime(61e3), nextTime(170e3)]).toEqual(['54 sec', '1 sec', '1 min', '3 min']);
	expect([count(1, 'stop'), count(2, 'stop'), count(0, 'stop')]).toEqual(['1 stop', '2 stops', '0 stops']);
});
