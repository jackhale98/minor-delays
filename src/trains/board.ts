import type { Direction, Line, Timetable } from '../content/types.ts';
import { scheduled, serviceOf } from './timetable.ts';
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
 * station sees the same board. `real` is the real time, for a platform that's running ahead of it or behind.
 */
export function board(line: Line, timetable: Timetable, station: number, now: number, live: LiveTrip[] | null, hours = 4, real = now): BoardRow[] {
	const planned = scheduled(line, timetable, station, now - 12 * 60 * MINUTE, now + (hours + 1) * 60 * MINUTE), until = now + hours * 60 * MINUTE;
	return ([0, 1] as const)
		.flatMap((direction) => oneWay(station, now, planned.filter((d) => d.direction === direction), live && live.filter((t) => t.direction === direction), direction, real))
		.filter((row) => row.at >= now && row.at <= until)
		.sort((a, b) => a.at - b.at);
}

function oneWay(station: number, now: number, planned: Departure[], live: LiveTrip[] | null, direction: Direction, real: number): BoardRow[] {
	// What the timetable says is normal here. Lines that run hourly have longer nights than ones that run every five minutes.
	const gaps = planned.map((d, i) => (i ? (d.at - planned[i - 1]!.at) / MINUTE : Infinity));
	const typical = middle(gaps.filter(Number.isFinite)) ?? 0, night = Math.max(40, typical * 3);
	// The first of the morning to where it ends, if it's that long since one went there or past it. Where the line forks there's one for each branch.
	const firsts = planned.map((d, i) => { let k = i - 1; while (k >= 0 && !planned[k]!.stops.has(d.to)) k--; return k < 0 || d.at - planned[k]!.at > night * MINUTE; });
	const usualAt = (time: number) => middle(gaps.filter((gap, i) => gap <= night && Math.abs(planned[i]!.at - time) < 75 * MINUTE)) ?? typical;
	const row = (d: Departure, gap: number, time: number, first: boolean, opens: boolean): BoardRow => {
		const usual = usualAt(time);
		return { ...d, gap, usual, first, opens, load: first ? 'busy' : loadOf(gap, usual) };
	};

	// Trains still to come, and ones that have been. How late those are running says when they were really here.
	const coming: { departure: Departure; planned: number | null }[] = [], gone: number[] = [];
	for (const trip of live ?? []) {
		const here = trip.stops.findIndex((s) => s.station === station), next = trip.stops[0];
		if (here >= 0) {
			const { leaves, planned } = trip.stops[here]!, stops = trip.stops.slice(here), { station: to, planned: ends } = stops.at(-1)!;
			if (leaves === null || stops.length < 2) continue;
			coming.push({ planned, departure: { trip: trip.trip, service: ends === null ? trip.trip : serviceOf(direction, to, ends), direction, to, at: leaves, live: true, stops: new Map(stops.map((s, i) => [s.station, i ? s.at : leaves])) } });
		} else if (next) {
			const was = planned.find((d) => same(d.stops.get(next.station), next.planned));
			if (was) gone.push(was.at + (next.leaves ?? next.at) - next.planned!);
		}
	}
	coming.sort((a, b) => a.departure.at - b.departure.at);

	const rows = coming.map(({ departure, planned: due }, i) => {
		const before = coming[i - 1]?.departure.at ?? gone.filter((at) => at <= departure.at).sort((a, b) => b - a)[0];
		// Only the timetable can say it's the first of the day. A long wait at noon is a hole in the service, not the night.
		const k = planned.findIndex((p) => same(p.at, due)), d = { ...departure, service: planned[k]?.service ?? departure.service }, time = due ?? d.at, first = k >= 0 && firsts[k]!, opens = k >= 0 && gaps[k]! > night;
		if (before !== undefined) return row(d, (d.at - before) / MINUTE, time, first, opens);
		// The train in front has finished its trip and left the feed. The gap is what the timetable says, or longer if it must be:
		// that train left here at least as long ago as it takes to reach the end of the line.
		const front = planned[k - 1], run = front ? [...front.stops.values()].at(-1)! - front.at : 0;
		return row(d, opens || !front ? gaps[k] ?? usualAt(time) : Math.max(gaps[k]!, (d.at - now + run) / MINUTE), time, first, opens);
	});

	// The timetable carries on after the last live train, going by when that one was due and not by when it's coming.
	const ahead = coming.filter((c) => c.departure.at >= now), last = ahead.at(-1), due = Math.max(...ahead.map((c) => c.planned ?? c.departure.at));
	const missed: Departure[] = [];
	let morning = false;
	planned.forEach((d, i) => {
		if (live === null || (last ? d.at > due + MINUTE / 2 && d.at > last.departure.at : d.at > real + EXPECTED)) {
			const late = missed.findIndex((m) => m.stops.has(d.to));
			rows.push(row(d, gaps[i]!, d.at, firsts[i]! || late >= 0, gaps[i]! > night || morning));
			morning = false;
			if (late >= 0) missed.splice(late, 1);
		} else if (!last && d.at >= now) { morning ||= gaps[i]! > night; if (firsts[i]) missed.push(d); } // the day's first train isn't in the feed yet, so it's still the night
	});
	return rows;
}

/**
 * Joins a new answer from the feed to what was already known. The feed drops each stop as a train leaves it, and drops the train at
 * the end of its trip. Remembering the last hour of them keeps two things right: how far behind the train in front the next one is,
 * and a train that's being held for a player with a menu open, which has gone from the real platform but not from theirs.
 */
export function remember(before: LiveTrip[], fresh: LiveTrip[], real: number): LiveTrip[] {
	const found = new Map(fresh.map((trip) => [trip.trip, trip]));
	for (const old of before) {
		const now = found.get(old.trip);
		// Trains can leave a little before they were expected to. A stop further off than that has been canceled, not made.
		const made = old.stops.filter((s) => { const at = s.leaves ?? s.at; return at < real + MINUTE && at > real - 60 * MINUTE && !now?.stops.some((n) => n.station === s.station); });
		if (made.length) found.set(old.trip, { ...old, stops: [...made, ...(now?.stops ?? [])].sort((a, b) => a.at - b.at) });
	}
	return [...found.values()];
}
