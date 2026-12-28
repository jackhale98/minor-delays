import type { Direction, Line, Timetable } from '../content/types.ts';
import { serviceDay } from './clock.ts';
import type { Departure, StopTimes } from './types.ts';

export interface ScheduledDeparture extends Departure {
	/** When it reaches this station and each one after it. */
	stops: StopTimes;
}

/**
 * Every timetabled train leaving a station between two moments, in order. Trains that end there don't leave, so aren't included.
 */
export function scheduled(line: Line, timetable: Timetable, station: number, from: number, to: number): ScheduledDeparture[] {
	const found: ScheduledDeparture[] = [];
	// The day before is needed too: its last trains leave after midnight.
	for (let on = -1; ; on++) {
		const day = serviceDay(from, line.timezone, on);
		if (day.start > to) break;
		for (const [n, pattern] of (timetable.days[timetable.dates[day.date] ?? day.kind] ?? []).entries()) {
			const here = pattern.stops.indexOf(station);
			if (here < 0 || here === pattern.stops.length - 1) continue;
			for (const start of pattern.starts) {
				const time = (i: number) => day.start + (start + pattern.minutes[i]!) * 6e4, at = time(here);
				if (at < from || at > to) continue;
				found.push({
					trip: `${day.date}-${pattern.direction}-${n}-${start}`, direction: pattern.direction, at, live: false,
					stops: new Map(pattern.stops.slice(here).map((stop, i) => [stop, time(here + i)]))
				});
			}
		}
	}
	return found.sort((a, b) => a.at - b.at);
}

/** The usual running time from one station to its neighbor around some moment, in seconds, or null if nothing makes that trip. */
export function runningTime(line: Line, timetable: Timetable, from: number, direction: Direction, around: number): number | null {
	const next = from + (direction ? 1 : -1);
	const near = scheduled(line, timetable, from, around - 432e5, around + 432e5).filter((d) => d.direction === direction && d.stops.has(next));
	const closest = near.sort((a, b) => Math.abs(a.at - around) - Math.abs(b.at - around))[0];
	return closest ? (closest.stops.get(next)! - closest.at) / 1000 : null;
}
