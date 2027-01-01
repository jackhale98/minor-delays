import { describe, expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { board, loadOf, remember } from '../src/trains/board.ts';
import { hourOfDay, serviceDay } from '../src/trains/clock.ts';
import { sky, sun } from '../src/trains/daylight.ts';
import { FeedBusy, MbtaFeed, readTrains, readTrips, RequestBudget, type Answer } from '../src/trains/mbta.ts';
import { HOLD, PlatformClock } from '../src/trains/platform-clock.ts';
import { shiftKind } from '../src/trains/shift.ts';
import { runningTime, scheduled } from '../src/trains/timetable.ts';
import type { BoardRow, Departure, LiveTrip, Train } from '../src/trains/types.ts';
import late from './recorded/predictions-blue-late.json' with { type: 'json' };
import predictions from './recorded/predictions-maverick.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import orange from './recorded/vehicles-orange.json' with { type: 'json' };

const { line, timetable } = lines.get('Blue')!;
const NY = line.timezone, at = (iso: string) => Date.parse(iso);
const station = (name: string) => line.stations.findIndex((s) => s.name === name);
const MAVERICK = station('Maverick'), time = (t: number) => new Date(t).toLocaleTimeString('en-US', { timeZone: NY, hour: 'numeric', minute: '2-digit' });
type Predictions = Parameters<typeof readTrips>[1];
/** The Blue Line on December 28, 2026, after a signal problem: every train 6 to 22 minutes late. */
const trips = readTrips(line, late as unknown as Predictions), RECORDED = at(late.recorded);
/** Every train around some moment as the timetable has it, by its whole trip. */
const around = (now: number) => {
	const found = new Map<string, Departure>();
	for (let i = 0; i < line.stations.length; i++) for (const d of scheduled(line, timetable, i, now - 2 * 36e5, now + 36e5)) if (d.stops.size > (found.get(d.trip)?.stops.size ?? 0)) found.set(d.trip, d);
	return [...found.values()];
};
/** Those trains as the feed would report them, all the same number of minutes late. */
const running = (now: number, minutes: number, all = around(now)): LiveTrip[] => all.flatMap((d) => {
	const stops = [...d.stops].map(([i, planned]) => ({ station: i, planned, at: planned + minutes * 6e4, leaves: i === d.to ? null : planned + minutes * 6e4 })).filter((x) => x.at >= now);
	return stops.length ? [{ trip: d.trip, direction: d.direction, stops }] : [];
});

describe('service days', () => {
	test('count from midnight on an ordinary day', () => {
		expect(serviceDay(at('2026-12-28T15:00:00Z'), NY)).toEqual({ date: '2026-12-28', kind: 'weekday', start: at('2026-12-28T00:00:00-05:00') });
	});
	test('belong to the local date, not the one in London', () => {
		expect(serviceDay(at('2027-01-03T03:00:00Z'), NY)).toMatchObject({ date: '2027-01-02', kind: 'saturday' });
		expect(serviceDay(at('2027-01-03T03:00:00Z'), NY, 1)).toMatchObject({ date: '2027-01-03', kind: 'sunday' });
	});
	test('keep the 8 o\'clock train at 8 when the clocks change', () => {
		for (const [noon, eight] of [['2027-03-14T16:00:00Z', '2027-03-14T08:00:00-04:00'], ['2026-11-01T17:00:00Z', '2026-11-01T08:00:00-05:00']] as const)
			expect(serviceDay(at(noon), NY).start + 8 * 36e5).toBe(at(eight));
	});
	test('know the hour', () => expect(hourOfDay(at('2026-12-29T03:30:00Z'), NY)).toBe(22.5));
});

describe('the timetable', () => {
	const day = (date: string, where = MAVERICK) => scheduled(line, timetable, where, at(`${date}T04:00:00-05:00`), at(`${date}T04:00:00-05:00`) + 24 * 36e5 - 1);
	const ends = (date: string, direction: 0 | 1) => { const d = day(date).filter((x) => x.direction === direction); return [time(d[0]!.at), time(d.at(-1)!.at)]; };

	test('has the MBTA\'s own first and last trains at Maverick on a weekday', () => {
		expect(ends('2026-12-29', 0)).toEqual(['5:14 AM', '12:37 AM']);
		expect(ends('2026-12-29', 1)).toEqual(['5:31 AM', '12:58 AM']);
	});
	test('runs later on Saturday and starts later on Sunday', () => {
		expect(ends('2027-01-02', 1)[1]).toBe('1:57 AM');
		expect(ends('2027-01-03', 0)[0]).toBe('6:12 AM');
	});
	test('runs New Year\'s Day and New Year\'s Eve as they really are', () => {
		const count = (date: string) => day(date).length;
		expect(count('2027-01-01')).toBeLessThan(count('2026-12-29'));
		expect(count('2026-12-31')).toBeGreaterThan(count('2026-12-29'));
	});
	test('still has trains long after the dates it covers', () => expect(day('2027-06-15').length).toBe(day('2026-12-29').length));
	test('sends nothing out past the end of the line', () => {
		expect(day('2026-12-29', station('Wonderland')).every((d) => d.direction === 0)).toBe(true);
		expect(day('2026-12-29', station('Bowdoin')).every((d) => d.direction === 1)).toBe(true);
	});
	test('knows the stops ahead, in order', () => {
		const [first] = day('2026-12-29').filter((d) => d.direction === 1);
		expect([...first!.stops.keys()].map((i) => line.stations[i]!.name).slice(0, 3)).toEqual(['Maverick', 'Airport', 'Wood Island']);
		const times = [...first!.stops.values()];
		expect(times).toEqual(times.toSorted((a, b) => a - b));
	});
	test('gives the running time between two stations', () => {
		expect(runningTime(line, timetable, MAVERICK, station('Airport'), at('2026-12-29T12:00:00-05:00'))).toBe(120);
		expect(runningTime(line, timetable, MAVERICK, MAVERICK + 99, at('2026-12-29T12:00:00-05:00'))).toBeNull();
	});
});

describe('the live feed', () => {
	test('leaves out canceled trains', () => {
		const canceled = predictions.data.filter((p) => p.attributes.schedule_relationship === 'CANCELLED');
		expect(canceled.length).toBeGreaterThan(0);
		const found = readTrips(line, predictions as unknown as Predictions);
		expect(found.some((t) => canceled.some((c) => c.relationships.trip.data.id === t.trip))).toBe(false);
	});
	test('reads each train\'s stops ahead, and how late it is', () => {
		expect(trips.length).toBeGreaterThan(15);
		for (const trip of trips) {
			const stations = trip.stops.map((s) => s.station);
			expect(stations).toEqual(stations.toSorted((a, b) => (trip.direction ? a - b : b - a)));
			for (const s of trip.stops) expect(((s.leaves ?? s.at) - s.planned!) / 6e4).toBeGreaterThan(5);
		}
	});
	test('finds the line\'s trains and their real cars', () => {
		const trains = readTrains(line, vehicles as unknown as Parameters<typeof readTrains>[1]);
		expect(trains.length).toBe(vehicles.data.filter((v) => v.relationships.route.data?.id === 'Blue').length);
		expect(trains.length).toBeGreaterThan(5);
		for (const train of trains) {
			expect(train.cars).toHaveLength(6);
			expect(line.stations[train.station]).toBeDefined();
		}
	});

	test('a train\'s cars are in the order it\'s going, once it\'s past its first stop', () => {
		// The same trains in two recordings, hours apart. GTFS says the first car is the one in front.
		const { line } = lines.get('Orange')!, [before, after] = [vehicles, orange].map((all) => readTrains(line, all as unknown as Parameters<typeof readTrains>[1])), end = line.stations.length - 1, set = (cars: string[]) => cars.toSorted().join(), past = (t: Train) => (t.direction ? t.station : end - t.station) > 1;
		const pairs = before!.flatMap((a) => { const b = after!.find((b) => set(b.cars) === set(a.cars)); return b ? [[a, b] as const] : []; }), under = pairs.filter((p) => p.every(past)), turning = pairs.filter((p) => !p.every(past)), same = ([a, b]: readonly [Train, Train]) => a.cars.join() === b.cars.join(), turned = ([a, b]: readonly [Train, Train]) => a.cars.join() === b.cars.toReversed().join();
		expect(under.length).toBeGreaterThan(5);
		for (const p of under) expect(p[0].direction === p[1].direction ? same(p) : turned(p)).toBe(true);
		// At either end some have been turned and some haven't yet, whichever way they say they're going.
		expect(turning.every((p) => same(p) || turned(p))).toBe(true);
		expect(turning.some((p) => p[0].direction !== p[1].direction && turned(p)) && turning.some((p) => p[0].direction === p[1].direction && turned(p))).toBe(true);
	});
	test('and how full each car is, on the lines that count', () => {
		const { cars, crowds } = readTrains({ ...line, id: 'Orange', stations: [{ id: 'place-any', name: 'Any', platforms: orange.data.map((v) => v.relationships.stop.data.id) }] }, orange as unknown as Parameters<typeof readTrains>[1]).find((t) => t.cars[0] === '1458')!;
		expect(cars).toEqual(['1458', '1459', '1457', '1456', '1481', '1480']);
		expect(crowds).toEqual(['busy', 'busy', 'quiet', 'quiet', 'quiet', 'quiet']);
		// The Blue Line doesn't count.
		for (const train of readTrains(line, vehicles as unknown as Parameters<typeof readTrains>[1])) expect(train.crowds).toEqual(train.cars.map(() => null));
	});

	const ok = async () => new Response(JSON.stringify({ data: [] } satisfies Answer<unknown>));
	test('stops itself well short of the MBTA\'s limit, counting every line together, then carries on a minute later', async () => {
		let now = 0, sent = 0;
		const budget = new RequestBudget(3), feed = () => new MbtaFeed(() => { sent++; return ok(); }, () => now, budget), [a, b] = [feed(), feed()];
		await a.whole([line]); await b.whole([line]); await a.whole([line]);
		await expect(b.whole([line])).rejects.toBeInstanceOf(FeedBusy);
		expect(sent).toBe(3);
		now = 60_001;
		await b.whole([line]);
		expect(sent).toBe(4);
	});
	test('waits a minute when the MBTA says it\'s too many', async () => {
		let now = 0, sent = 0;
		const feed = new MbtaFeed(async () => { sent++; return new Response('', { status: 429 }); }, () => now, new RequestBudget());
		await expect(feed.whole([line])).rejects.toThrow('429');
		now = 59_000;
		await expect(feed.whole([line])).rejects.toBeInstanceOf(FeedBusy);
		now = 60_001;
		await expect(feed.whole([line])).rejects.toThrow('429');
		expect(sent).toBe(2);
	});
});

describe('the departure board', () => {
	const live = board(line, timetable, MAVERICK, RECORDED, trips);

	test('shows live trains first, then the timetable, in order and never in the past', () => {
		expect(live[0]!.live).toBe(true);
		expect(live.some((r) => !r.live)).toBe(true);
		expect(live.map((r) => r.at)).toEqual(live.map((r) => r.at).toSorted((a, b) => a - b));
		expect(live[0]!.at).toBeGreaterThanOrEqual(RECORDED);
		for (const direction of [0, 1]) {
			const row = live.filter((r) => r.direction === direction), lastLive = row.findLastIndex((r) => r.live);
			expect(row.slice(0, lastLive + 1).every((r) => r.live)).toBe(true);
		}
	});
	test('knows a train by the same name the timetable does, at every station', () => {
		const from = (station: number, live: LiveTrip[] | null) => board(line, timetable, station, RECORDED, live, 20), names = new Map<string, Set<string>>();
		let known = 0, all = 0;
		line.stations.forEach((_, i) => {
			// Every train is late, so look for its name a while back too.
			const planned = new Set(scheduled(line, timetable, i, RECORDED - 36e5, RECORDED + 20 * 36e5).map((d) => d.service));
			for (const r of from(i, trips).filter((r) => r.live)) { names.set(r.trip, (names.get(r.trip) ?? new Set()).add(r.service)); all++; if (planned.has(r.service)) known++; }
			const later = from(i, null);
			expect(new Set(later.map((r) => r.service)).size).toBe(later.length);
		});
		expect(names.size).toBeGreaterThan(10);
		for (const [trip, given] of names) expect([...given], trip).toHaveLength(1);
		expect(known / all).toBeGreaterThan(0.95);
		// One the timetable never had goes by its own id.
		const extra = trips.map((t) => ({ ...t, stops: t.stops.map((s) => ({ ...s, planned: null })) }));
		for (const r of from(MAVERICK, extra).filter((r) => r.live)) expect(r.service).toBe(r.trip);
	});
	test('is the same whatever order the trains come in', () => expect(board(line, timetable, MAVERICK, RECORDED, trips.toReversed())).toEqual(live));
	test('knows where each train is going and when it gets there', () => {
		for (const row of live) {
			expect([...row.stops.keys()][0]).toBe(MAVERICK);
			expect([...row.stops.keys()].at(-1)).toBe(row.to);
		}
		// Some trains turn back at Orient Heights.
		expect(new Set(live.map((r) => line.stations[r.to]!.name))).toEqual(new Set(['Bowdoin', 'Wonderland', 'Orient Heights']));
	});
	test('works from the timetable alone, at every station and every hour of the week', () => {
		for (let i = 0; i < line.stations.length; i++) for (let hour = 0; hour < 168; hour += 7) {
			const now = at('2026-12-28T00:00:00-05:00') + hour * 36e5;
			for (const row of board(line, timetable, i, now, null)) {
				expect(row.gap, `${line.stations[i]!.name} ${new Date(now).toISOString()}`).toBeGreaterThanOrEqual(0);
				expect(row.usual).toBeGreaterThan(0);
			}
		}
	});
	test('fills a train by the gap in front of it, against the usual one', () => {
		expect([loadOf(3, 5), loadOf(5, 5), loadOf(8, 5), loadOf(Infinity, 5)]).toEqual(['quiet', 'busy', 'packed', 'busy']);
		expect(new Set(live.filter((r) => r.live).map((r) => r.load)).size).toBeGreaterThan(1);
	});

	const noon = at('2026-12-29T12:00:00-05:00'), minutes = Array.from({ length: 30 }, (_, i) => noon + i * 6e4);
	test('keeps a train\'s crowding steady while it comes in, however late the line is running', () => {
		const all = around(noon);
		for (const lateness of [0, 3, 12]) for (let i = 0; i < line.stations.length; i++) {
			const seen = new Map<string, Set<string>>();
			for (const now of minutes) for (const row of board(line, timetable, i, now, running(now, lateness, all)).filter((r) => r.live)) seen.set(row.trip, (seen.get(row.trip) ?? new Set()).add(row.load));
			expect(seen.size).toBeGreaterThan(5);
			const changed = [...seen].filter(([, loads]) => loads.size > 1).map(([trip]) => trip);
			expect(changed, `${line.stations[i]!.name}, ${lateness} minutes late`).toEqual([]);
		}
	});
	test('measures from the train that has just left, not from when it was due', () => {
		// One train held for eight minutes: the one behind it closes up, so it's quiet, and stays so after the late one has gone.
		const now = noon, all = running(now - 20 * 6e4, 0).filter((t) => t.direction === 1), here = (t: LiveTrip) => t.stops.find((x) => x.station === MAVERICK)?.leaves ?? 0;
		const [first, second] = all.filter((t) => here(t) > now).sort((a, b) => here(a) - here(b)) as [LiveTrip, LiveTrip], hold = 5 * 6e4;
		const held: LiveTrip = { ...first, stops: first.stops.map((x) => ({ ...x, at: x.at + hold, leaves: x.leaves && x.leaves + hold })) };
		const load = (time: number) => {
			const known = [held, second].map((t) => ({ ...t, stops: t.stops.filter((x) => x.at >= time) }));
			return board(line, timetable, MAVERICK, time, known).find((r) => r.trip === second.trip)!.load;
		};
		expect(load(here(held) - 6e4)).toBe('quiet');
		expect(load(here(held) + 1000)).toBe('quiet');
	});
	test('never shows a train twice, on time or late', () => {
		const lastOne = at('2026-12-30T00:50:00-05:00');
		const early = running(lastOne, 0).map((t) => ({ ...t, stops: t.stops.map((x) => ({ ...x, at: x.at - 18e4, leaves: x.leaves && x.leaves - 18e4 })) }));
		expect(board(line, timetable, MAVERICK, lastOne, early).filter((r) => r.direction === 1)).toHaveLength(1);
		const due = live.map((r) => (r.live ? trips.find((t) => t.trip === r.trip)!.stops.find((x) => x.station === MAVERICK)!.planned! : r.at) + r.direction);
		expect(new Set(due).size).toBe(due.length);
	});
	test('goes back to the timetable at once on a platform that\'s run ahead of the feed', () => {
		// Two hours on, everything in the feed has been and gone.
		const ahead = RECORDED + 120 * 6e4;
		expect(board(line, timetable, MAVERICK, ahead, trips)[0]!.at - ahead).toBeGreaterThan(20 * 6e4);
		expect(board(line, timetable, MAVERICK, ahead, trips, 4, RECORDED)[0]!.at - ahead).toBeLessThan(12 * 6e4);
	});
	test('believes the feed when nothing is running', () => {
		const soon = (rows: { at: number }[]) => rows.filter((r) => r.at < noon + 20 * 6e4).length;
		expect(soon(board(line, timetable, MAVERICK, noon, []))).toBe(0);
		expect(soon(board(line, timetable, MAVERICK, noon, null))).toBeGreaterThan(3);
	});
	test('keeps a train that\'s being held for a player', () => {
		const before = running(noon, 0), next = board(line, timetable, MAVERICK, noon, before)[0]!;
		const real = next.at + 6e4, platform = next.at - 3e4, fresh = running(real, 0);
		expect(board(line, timetable, MAVERICK, platform, fresh)[0]!.trip).not.toBe(next.trip);
		const known = remember(before, fresh, real), [held] = board(line, timetable, MAVERICK, platform, known);
		expect(held).toMatchObject({ trip: next.trip, at: next.at });
		expect([...held!.stops.keys()]).toEqual([...next.stops.keys()]);
		expect(board(line, timetable, MAVERICK, real, known)[0]!.trip).not.toBe(next.trip);
	});
	test('keeps a held train that left early, but not one that was canceled', () => {
		const before = running(noon, 0), [next, later] = board(line, timetable, MAVERICK, noon, before).filter((r) => r.direction === 1), real = next!.at - 1e4;
		const fresh = running(real, 0).filter((t) => t.trip !== later!.trip).map((t) => (t.trip === next!.trip ? { ...t, stops: t.stops.filter((x) => x.station !== MAVERICK) } : t));
		const rows = board(line, timetable, MAVERICK, real - 3e4, remember(before, fresh, real));
		expect(rows.some((r) => r.trip === next!.trip)).toBe(true);
		expect(rows.some((r) => r.trip === later!.trip)).toBe(false);
	});
	test('knows a hole in the service from the night, and packs the train after it', () => {
		const from = noon, to = noon + 50 * 6e4;
		for (const where of [MAVERICK, station('Wonderland')]) for (const wait of [0, 5, 20]) {
			const now = from + wait * 6e4, here = (t: LiveTrip) => t.stops.find((x) => x.station === where)?.leaves ?? 0;
			const known = running(now, 0, around(noon)).filter((t) => !(here(t) > from && here(t) < to)), rows = board(line, timetable, where, now, known);
			expect(shiftKind(rows, now, NY), `${line.stations[where]!.name}, ${wait} minutes in`).toBe('day');
			expect(rows.filter((r) => r.live)[0]!.load).toBe('packed');
		}
	});
	test('remembers the train in front after it has finished its trip', () => {
		// Two trains in a row are canceled close to the end of the line, so the one after them is packed until it comes.
		const where = station('State'), all = around(noon), here = (d: Departure) => d.stops.get(where) ?? 0;
		const west = all.filter((d) => d.direction === 0 && here(d) > noon).sort((a, b) => here(a) - here(b)), [, x, y, next] = west as [Departure, Departure, Departure, Departure];
		let known: LiveTrip[] = [];
		const loads = new Set<string>();
		for (let now = noon; now < here(next); now += 3e4) {
			known = remember(known, running(now, 0, all.filter((d) => d !== x && d !== y)), now);
			loads.add(board(line, timetable, where, now, known).find((r) => r.trip === next.trip)!.load);
		}
		expect([...loads]).toEqual(['packed']);
	});
	test('is still the night when the feed hasn\'t listed the first train yet', () => {
		const five = at('2026-12-30T05:00:00-05:00');
		expect(shiftKind(board(line, timetable, MAVERICK, five, []), five, NY)).toBe('owl');
	});
});

describe('the first of the morning', () => {
	test.each([...lines.values()].map(({ line, timetable }) => [line.name, line, timetable] as const))('on the %s is the first to each end, and nothing in the day is', (_, line, timetable) => {
		for (const [i, { name }] of line.stations.entries()) for (const noon of ['2026-12-29T17:00:00Z', '2027-01-02T17:00:00Z', '2027-01-03T17:00:00Z']) {
			const rows = board(line, timetable, i, at(noon), null, 24), ends = new Set(rows.map((r) => r.to)), hour = (r: BoardRow) => hourOfDay(r.at, line.timezone);
			for (const r of rows) if (r.first) expect([name, hour(r) > 4 && hour(r) < 9], `${name} ${new Date(r.at).toISOString()}`).toEqual([name, true]);
			// The last train of the night to an end, and then the first one there again.
			for (const end of ends) { const there = rows.filter((r) => r.to === end), next = there.findIndex((r, k) => k && r.at - there[k - 1]!.at > 3 * 36e5); if (next > 0) expect(there[next]!.first, `${name} to ${line.stations[end]!.name}`).toBe(true); }
		}
	});
});

describe('kinds of shift', () => {
	const kind = (iso: string | number) => { const now = typeof iso === 'number' ? iso : at(iso); return shiftKind(board(line, timetable, MAVERICK, now, null), now, NY); };
	test('follow the trains on a weekday', () => {
		expect(kind('2026-12-29T08:00:00-05:00')).toBe('rush');
		expect(kind('2026-12-29T12:00:00-05:00')).toBe('day');
		expect(kind('2026-12-29T23:00:00-05:00')).toBe('late');
		expect(kind('2026-12-30T03:00:00-05:00')).toBe('owl');
	});
	test('stay after-hours until the first train has come', () => {
		expect(kind('2026-12-30T00:50:00-05:00')).toBe('late');
		for (const time of ['01:00', '04:35', '05:00', '05:13']) expect(kind(`2026-12-30T${time}:00-05:00`), time).toBe('owl');
		expect(kind('2026-12-30T05:15:00-05:00')).toBe('day');
	});
	test.each([...lines.values()].map(({ line, timetable }) => [line.name, line, timetable] as const))('on the %s aren\'t after-hours again once the first train\'s gone, at any station', (_, line, timetable) => {
		for (const [i, { name }] of line.stations.entries()) for (const day of ['2026-12-30', '2027-01-02', '2027-01-03']) {
			const rows = board(line, timetable, i, at(`${day}T04:00:00-05:00`), null), first = rows[0]!.at;
			for (let now = first - 2 * 6e4; now < first + 40 * 6e4; now += 6e4) expect(shiftKind(board(line, timetable, i, now, null), now, NY) === 'owl', `${name} ${new Date(now).toISOString()}`).toBe(now <= first);
		}
	});
	test('change only a few times in a day', () => {
		const day = Array.from({ length: 1440 }, (_, i) => kind(at('2026-12-29T04:00:00-05:00') + i * 6e4));
		expect(day.filter((k, i) => i && k !== day[i - 1])).toEqual(['day', 'rush', 'day', 'rush', 'day', 'late', 'owl']);
	});
	test('have no rush at the weekend or on New Year\'s Day', () => {
		for (const date of ['2027-01-02', '2027-01-03', '2027-01-01']) for (const hour of ['08', '17']) expect(kind(`${date}T${hour}:00:00-05:00`), `${date} ${hour}:00`).toBe('day');
	});
	test('go on later on Saturday night than on a weeknight', () => {
		expect(kind('2027-01-03T01:15:00-05:00')).toBe('late');
		expect(kind('2026-12-30T01:15:00-05:00')).toBe('owl');
	});
	test('don\'t mistake an hourly line\'s midday for the night', () => {
		const starts = Array.from({ length: 16 }, (_, i) => 360 + i * 60), hourly = { ...timetable, dates: {}, days: Object.fromEntries(['weekday', 'saturday', 'sunday'].map((d) => [d, [{ direction: 1, stops: [0, 1], minutes: [0, 9], starts }]])) } as unknown as typeof timetable;
		const rows = board(line, hourly, 0, noon(12), null), night = board(line, hourly, 0, noon(2), null);
		expect(rows[0]).toMatchObject({ gap: 60, usual: 60, first: false, load: 'busy' });
		expect(shiftKind(rows, noon(12), NY)).toBe('day');
		expect(shiftKind(night, noon(2), NY)).toBe('owl');
	});
	const noon = (hour: number) => at(`2026-12-29T${String(hour).padStart(2, '0')}:10:00-05:00`);
});

describe('the platform clock', () => {
	const minute = 6e4;
	test('holds the next train while a menu is open, and stays that far behind', () => {
		const clock = new PlatformClock();
		clock.open(0);
		expect(clock.time(minute)).toBe(0);
		clock.close(minute);
		expect(clock.time(minute + 5000)).toBe(5000);
	});
	test('goes back to real time once a menu has been open for more than two minutes', () => {
		const clock = new PlatformClock();
		clock.open(0);
		clock.close(HOLD + 1);
		expect(clock.lag(HOLD + 1)).toBe(0);
	});
	test('never falls more than two minutes behind, however many menus are opened', () => {
		const clock = new PlatformClock();
		for (let t = 0; t < 20 * minute; t += 2 * minute) { clock.open(t); clock.close(t + minute); expect(clock.lag(t + minute)).toBeLessThanOrEqual(HOLD); }
	});
	test('owes nothing once the player is aboard', () => {
		const clock = new PlatformClock();
		clock.open(0);
		clock.close(minute);
		clock.reset();
		expect(clock.time(minute)).toBe(minute);
	});
});

test('the sun comes up and goes down when it does in Boston', () => {
	for (const edge of ['2026-06-21T05:07:00-04:00', '2026-06-21T20:25:00-04:00', '2026-12-21T07:10:00-05:00', '2026-12-21T16:15:00-05:00']) expect(Math.abs(sun(at(edge)) + 0.8)).toBeLessThan(0.7);
	expect(['2026-12-28T12:00:00-05:00', '2026-12-28T16:30:00-05:00', '2026-12-28T18:00:00-05:00', '2026-06-28T18:00:00-04:00'].map((t) => sky(at(t)))).toEqual(['day', 'dusk', 'night', 'day']);
});
