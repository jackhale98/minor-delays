import type { Direction, Line, Timetable } from '../content/types.ts';
import { scheduled } from './timetable.ts';
import type { BoardRow, Departure, LiveTrip, Load } from './types.ts';

const MINUTE = 6e4;
/** The feed lists trains well before they come. One the timetable has sooner than this, but the feed doesn't, isn't running. */
const EXPECTED = 20 * MINUTE;

const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1];
const same = (a: number | null | undefined, b: number | null | undefined) => a != null && b != null && Math.abs(a - b) < MINUTE / 2;

/** The longer the gap in front of a train, against what's usual at that hour, the more has boarded. */
export function loadOf(gap: number, usual: number): Load {
	if (!usual || !Number.isFinite(gap)) return 'busy';
	const ratio = gap / usual;
	return ratio < 0.85 ? 'quiet' : ratio < 1.2 ? 'busy' : 'packed';
}

/**
 * The departure board at a station: live trains first, then the timetable once the feed runs out. Pass null for live when the feed
 * can't be reached; an empty list means it was, and nothing is running. It's worked out only from the trains, so everyone at a
 * station sees the same board.
 */
export function board(line: Line, timetable: Timetable, station: number, now: number, live: LiveTrip[] | null, hours = 4): BoardRow[] {
	const planned = scheduled(line, timetable, station, now - 12 * 60 * MINUTE, now + (hours + 1) * 60 * MINUTE), until = now + hours * 60 * MINUTE;
	return ([0, 1] as const)
		.flatMap((direction) => oneWay(station, now, planned.filter((d) => d.direction === direction), live && live.filter((t) => t.direction === direction), direction))
		.filter((row) => row.at >= now && row.at <= until)
		.sort((a, b) => a.at - b.at);
}

function oneWay(station: number, now: number, planned: Departure[], live: LiveTrip[] | null, direction: Direction): BoardRow[] {
	// What the timetable says is normal here. Lines that run hourly have longer nights than ones that run every five minutes.
	const gaps = planned.map((d, i) => (i ? (d.at - planned[i - 1]!.at) / MINUTE : Infinity));
	const typical = middle(gaps.filter(Number.isFinite)) ?? 0, night = Math.max(40, typical * 3);
	const usualAt = (time: number) => middle(gaps.filter((gap, i) => gap <= night && Math.abs(planned[i]!.at - time) < 75 * MINUTE)) ?? typical;
	const row = (d: Departure, gap: number, time: number): BoardRow => {
		const usual = usualAt(time), first = gap > night;
		return { ...d, gap, usual, first, load: first ? 'busy' : loadOf(gap, usual) };
	};

	// Trains still to come, and ones that have been. How late those are running says when they were really here.
	const coming: { departure: Departure; planned: number | null }[] = [], gone: number[] = [];
	for (const trip of live ?? []) {
		const here = trip.stops.findIndex((s) => s.station === station), next = trip.stops[0];
		if (here >= 0) {
			const { leaves, planned } = trip.stops[here]!, stops = trip.stops.slice(here);
			if (leaves === null || stops.length < 2) continue;
			coming.push({ planned, departure: { trip: trip.trip, direction, to: stops.at(-1)!.station, at: leaves, live: true, stops: new Map(stops.map((s, i) => [s.station, i ? s.at : leaves])) } });
		} else if (next) {
			const was = planned.find((d) => same(d.stops.get(next.station), next.planned));
			if (was) gone.push(was.at + (next.leaves ?? next.at) - next.planned!);
		}
	}
	coming.sort((a, b) => a.departure.at - b.departure.at);

	const rows = coming.map(({ departure: d, planned: due }, i) => {
		const before = coming[i - 1]?.departure.at ?? gone.filter((at) => at <= d.at).sort((a, b) => b - a)[0];
		// With no live train in front to measure from, it's as far behind the last one as the timetable has it.
		const k = planned.findIndex((p) => same(p.at, due)), time = due ?? d.at;
		return row(d, before !== undefined ? (d.at - before) / MINUTE : k >= 0 ? gaps[k]! : usualAt(time), time);
	});

	// The timetable carries on after the last live train, going by when that one was due and not by when it's coming.
	const last = coming.at(-1), due = Math.max(...coming.map((c) => c.planned ?? c.departure.at));
	planned.forEach((d, i) => {
		if (live === null || (last ? d.at > due + MINUTE / 2 && d.at > last.departure.at : d.at > now + EXPECTED)) rows.push(row(d, gaps[i]!, d.at));
	});
	return rows;
}

/**
 * A new answer from the feed leaves out trains that have gone. One that's being held for a player with a menu open has gone from
 * the real platform but not from theirs, so it's kept until the platform's own clock reaches it.
 */
export function keepHeld(before: LiveTrip[], fresh: LiveTrip[], station: number, platform: number, real: number): LiveTrip[] {
	const leaves = (trip: LiveTrip) => trip.stops.find((s) => s.station === station)?.leaves ?? null;
	const held = before.filter((trip) => {
		const at = leaves(trip);
		return at !== null && at >= platform && at < real && !fresh.some((f) => f.trip === trip.trip && leaves(f) !== null);
	});
	return [...fresh.filter((f) => !held.some((h) => h.trip === f.trip)), ...held];
}
