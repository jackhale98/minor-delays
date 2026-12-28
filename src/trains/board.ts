import type { Line, Timetable } from '../content/types.ts';
import { scheduled } from './timetable.ts';
import type { BoardRow, Departure, Load } from './types.ts';

const MINUTE = 6e4;
/** Gaps longer than this are the night, or a day with no service, and say nothing about crowding. */
const NIGHT = 40;

const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1];

/** The longer the gap in front of a train, against what's usual at that hour, the more has boarded. */
export function loadOf(gap: number, usual: number): Load {
	if (gap > NIGHT || !usual) return 'busy';
	const ratio = gap / usual;
	return ratio < 0.85 ? 'quiet' : ratio < 1.2 ? 'busy' : 'packed';
}

/**
 * The departure board at a station: live trains first, then the timetable once the feed runs out. Pass null for live when the feed
 * can't be reached. It's worked out only from the trains, so every player sees the same board.
 */
export function board(line: Line, timetable: Timetable, station: number, now: number, live: Departure[] | null, hours = 4): BoardRow[] {
	const planned = scheduled(line, timetable, station, now - 12 * 60 * MINUTE, now + (hours + 1) * 60 * MINUTE);
	const rows: BoardRow[] = [];
	for (const direction of [0, 1] as const) {
		const real = (live ?? []).filter((d) => d.direction === direction).toSorted((a, b) => a.at - b.at);
		const first = real[0]?.at ?? Infinity, last = real.at(-1)?.at ?? -Infinity;
		// Before the first live train the timetable stands in only for trains that have gone, so there's a gap to measure from.
		const filler = planned.filter((d) => d.direction === direction && (!real.length || d.at > last + 1.5 * MINUTE || d.at < Math.min(first - 1.5 * MINUTE, now)));
		const all: Departure[] = [...real, ...filler.map(({ stops: _, ...d }) => d)].sort((a, b) => a.at - b.at);
		const gaps = all.map((d, i) => (i ? (d.at - all[i - 1]!.at) / MINUTE : Infinity));
		all.forEach((d, i) => {
			if (d.at < now || d.at > now + hours * 60 * MINUTE) return;
			const around = gaps.filter((gap, k) => gap <= NIGHT && Math.abs(all[k]!.at - d.at) < 75 * MINUTE);
			const gap = gaps[i]!, usual = middle(around) ?? 0;
			rows.push({ ...d, gap, usual, load: loadOf(gap, usual) });
		});
	}
	return rows.sort((a, b) => a.at - b.at);
}
