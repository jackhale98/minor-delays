import { describe, expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { board, loadOf } from '../src/trains/board.ts';
import { hourOfDay, serviceDay } from '../src/trains/clock.ts';
import { FeedBusy, MbtaFeed, readDepartures, readStopTimes, readTrains, type Answer } from '../src/trains/mbta.ts';
import { HOLD, PlatformClock } from '../src/trains/platform-clock.ts';
import { shiftKind } from '../src/trains/shift.ts';
import { runningTime, scheduled } from '../src/trains/timetable.ts';
import type { Departure } from '../src/trains/types.ts';
import predictions from './recorded/predictions-maverick.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };

const { line, timetable } = lines.get('Blue')!;
const NY = line.timezone, at = (iso: string) => Date.parse(iso);
const station = (name: string) => line.stations.findIndex((s) => s.name === name);
const MAVERICK = station('Maverick'), time = (t: number) => new Date(t).toLocaleTimeString('en-US', { timeZone: NY, hour: 'numeric', minute: '2-digit' });
type Predictions = Parameters<typeof readDepartures>[0];
const recorded = readDepartures(predictions as unknown as Predictions), RECORDED = at(predictions.recorded);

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
	test('gives the running time to the next station', () => {
		expect(runningTime(line, timetable, MAVERICK, 1, at('2026-12-29T12:00:00-05:00'))).toBe(120);
		expect(runningTime(line, timetable, station('Wonderland'), 1, at('2026-12-29T12:00:00-05:00'))).toBeNull();
	});
});

describe('the live feed', () => {
	test('leaves out canceled trains', () => {
		const canceled = predictions.data.filter((p) => p.attributes.schedule_relationship === 'CANCELLED').length;
		expect(canceled).toBeGreaterThan(0);
		expect(recorded.length).toBeLessThanOrEqual(predictions.data.length - canceled);
		expect(recorded.every((d) => Number.isFinite(d.at) && d.live)).toBe(true);
	});
	test('finds the line\'s trains and their real cars', () => {
		const trains = readTrains(line, vehicles as unknown as Parameters<typeof readTrains>[1]);
		expect(trains.length).toBe(vehicles.data.filter((v) => v.relationships.route.data?.id === 'Blue').length);
		expect(trains.length).toBeGreaterThan(5);
		for (const train of trains) {
			expect(train.cars).toHaveLength(6);
			expect(train.position).toBeGreaterThanOrEqual(0);
			expect(train.position).toBeLessThanOrEqual(line.stations.length - 1);
		}
	});
	test('reads one train\'s times by station', () => {
		const row = (stop: string, arrival: string | null, departure: string | null) => ({ id: stop, attributes: { arrival_time: arrival, departure_time: departure, direction_id: 1 as const }, relationships: { stop: { data: { id: stop } } } });
		const times = readStopTimes(line, { data: [row('70046', null, '2026-12-28T06:00:00-05:00'), row('70048', '2026-12-28T06:03:00-05:00', null), row('70001', '2026-12-28T06:04:00-05:00', null), row('70050', null, null)] });
		expect([...times.keys()].map((i) => line.stations[i]!.name)).toEqual(['Maverick', 'Airport']);
	});
	test('stops itself well short of the MBTA\'s limit, then carries on a minute later', async () => {
		let now = 0, sent = 0;
		const feed = new MbtaFeed(line, async () => { sent++; return new Response(JSON.stringify({ data: [] } satisfies Answer<unknown>)); }, () => now, 3);
		for (let i = 0; i < 3; i++) await feed.trains();
		await expect(feed.trains()).rejects.toBeInstanceOf(FeedBusy);
		expect(sent).toBe(3);
		now = 60_001;
		await feed.trains();
		expect(sent).toBe(4);
	});
	test('says so when the MBTA refuses', async () => {
		await expect(new MbtaFeed(line, async () => new Response('', { status: 429 })).departures(MAVERICK)).rejects.toThrow('429');
	});
});

describe('the departure board', () => {
	const live = board(line, timetable, MAVERICK, RECORDED, recorded);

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
	test('is the same for every player', () => expect(board(line, timetable, MAVERICK, RECORDED, recorded.toReversed())).toEqual(live));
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
		expect([loadOf(3, 5), loadOf(5, 5), loadOf(8, 5), loadOf(300, 5)]).toEqual(['quiet', 'busy', 'packed', 'busy']);
		const now = at('2026-12-29T12:00:00-05:00'), trains: Departure[] = [2, 8, 14, 26, 29, 35].map((m) => ({ trip: `t${m}`, direction: 1, at: now + m * 6e4, live: true }));
		const loads = Object.fromEntries(board(line, timetable, MAVERICK, now, trains).filter((r) => r.live).map((r) => [r.trip, r.load]));
		expect(loads).toMatchObject({ t14: 'busy', t26: 'packed', t29: 'quiet' });
	});
	test('has a mix of trains to choose from through a weekday', () => {
		const loads = new Set(live.map((r) => r.load));
		expect(loads.size).toBeGreaterThan(1);
	});
});

describe('kinds of shift', () => {
	const kind = (iso: string) => { const now = at(iso); return shiftKind(board(line, timetable, MAVERICK, now, null, 12), now, NY); };
	test('follow the trains on a weekday', () => {
		expect(kind('2026-12-29T08:00:00-05:00')).toBe('rush');
		expect(kind('2026-12-29T12:00:00-05:00')).toBe('day');
		expect(kind('2026-12-29T23:00:00-05:00')).toBe('late');
		expect(kind('2026-12-30T03:00:00-05:00')).toBe('owl');
	});
	test('have no rush at the weekend or on New Year\'s Day', () => {
		for (const date of ['2027-01-02', '2027-01-03', '2027-01-01']) for (const hour of ['08', '17']) expect(kind(`${date}T${hour}:00:00-05:00`), `${date} ${hour}:00`).toBe('day');
	});
	test('go on later on Saturday night than on a weeknight', () => {
		expect(kind('2027-01-03T01:15:00-05:00')).toBe('late');
		expect(kind('2026-12-30T01:15:00-05:00')).toBe('owl');
	});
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
