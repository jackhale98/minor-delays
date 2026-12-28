import type { Direction, Line, Timetable } from '../content/types.ts';
import { serviceDay } from './clock.ts';
import type { Departure } from './types.ts';

/** `ends` is when the timetable has it at its last station. */
export const serviceOf = (direction: Direction, to: number, ends: number): string => `${direction}-${to}-${Math.round(ends / 6e4)}`;

/** Every timetabled train leaving a station between two moments, in order. Trains that end there don't leave, so aren't included. */
export function scheduled(line: Line, timetable: Timetable, station: number, from: number, to: number): Departure[] {
	const found: Departure[] = [];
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
					trip: `${day.date}-${pattern.direction}-${n}-${start}`, service: serviceOf(pattern.direction, pattern.stops.at(-1)!, time(pattern.stops.length - 1)), direction: pattern.direction, to: pattern.stops.at(-1)!, at, live: false,
					stops: new Map(pattern.stops.slice(here).map((stop, i) => [stop, time(here + i)]))
				});
			}
		}
	}
	return found.sort((a, b) => a.at - b.at);
}

/** The timetabled running time between two stations around some moment, in seconds, or null if no train makes that trip. */
export function runningTime(line: Line, timetable: Timetable, from: number, to: number, around: number): number | null {
	const near = scheduled(line, timetable, from, around - 432e5, around + 432e5).filter((d) => d.stops.has(to));
	const closest = near.sort((a, b) => Math.abs(a.at - around) - Math.abs(b.at - around))[0];
	return closest ? (closest.stops.get(to)! - closest.at) / 1000 : null;
}
