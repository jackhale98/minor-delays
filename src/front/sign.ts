import type { Direction, Line, Timetable } from '../content/types.ts';
import { clockTime } from '../play/words.ts';
import { board } from '../trains/board.ts';
import { shiftKind } from '../trains/shift.ts';
import { runningTime } from '../trains/timetable.ts';
import type { LiveTrip, Train } from '../trains/types.ts';

/** What the MBTA said, and when. The page asks once, so there's only ever one of these. */
export interface Heard { at: number; trips: LiveTrip[]; trains: Train[] }
/** What's on the sign in the car, a line at a time. `at` is where the train is, for the light on the map: 2.5 is halfway between the third station and the fourth. It's null if nobody knows. */
export interface Sign { says: string[]; at: number | null; direction?: Direction; /** Whether it's stopped at a station. */ standing?: boolean }

/** How old an answer can be and still be about now, and how old before it's not worth saying at all. In between, it says when it was. */
const FRESH = 75e3, OLD = 20 * 6e4;

interface Running { trip: string; direction: Direction; at: number; standing: boolean; next: number; to: number; car: string | null; late: number | null }
/** Every train that was out on the line at some moment. One that hasn't set out isn't. */
function running(line: Line, timetable: Timetable, { trips, trains }: Heard, now: number): Running[] {
	const last = line.stations.length - 1;
	return trips.flatMap((t) => {
		const way = t.direction ? 1 : -1, next = t.stops.find((s) => (s.leaves ?? s.at) > now), to = t.stops.at(-1)?.station;
		if (!next || to === undefined) return [];
		const standing = next.at <= now, before = next.station - way, first = before < 0 || before > last;
		if (first && !standing && next.at - now > 3e4) return [];
		const run = first ? 0 : (runningTime(line, timetable, before, next.station, now) ?? 120) * 1000, away = standing || !run ? 0 : (next.at - now) / run;
		// The feed can have the time for a train that's still a long way behind another.
		if (away > 3) return [];
		return [{ trip: t.trip, direction: t.direction, at: next.station - way * Math.min(1, away), standing: standing || first, next: next.station, to, car: trains.find((c) => c.trip === t.trip)?.cars[0] ?? null, late: next.planned === null ? null : Math.round(((next.leaves ?? next.at) - next.planned) / 6e4) }];
	});
}
const lateness = (late: number) => (late > 1 ? `${late} minutes late` : late < -1 ? `${-late} minutes early` : 'On time');

/**
 * What to say about the trains now. `home` is the station the game sets out from. The train is the one nearest there when the MBTA
 * answered, and stays the same one. Pass null when there was no answer.
 */
export function sign(line: Line, timetable: Timetable, home: number, now: number, answer: Heard | null): Sign {
	const heard = answer && now - answer.at < OLD ? answer : null, fresh = !!heard && now - heard.at < FRESH, clock = (at: number) => clockTime(at, line.timezone);
	if (heard) {
		const far = (t: Running) => Math.abs(t.at - home), ending = (t: Running) => t.next === t.to;
		const [hers] = running(line, timetable, heard, heard.at).filter((t) => !t.standing || !ending(t)).sort((a, b) => Number(!a.car) - Number(!b.car) || Number(ending(a)) - Number(ending(b)) || far(a) - far(b) || b.direction - a.direction);
		if (hers) {
			const still = fresh ? running(line, timetable, heard, now).find((t) => t.trip === hers.trip) : undefined, t = still ?? hers, late = t.late === null ? '' : lateness(t.late), when = still ? '' : clock(heard.at), last = late && when ? `${late} at ${when}` : when ? `At ${when}` : late;
			return { says: [`${line.name}${t.car ? ` car ${t.car}` : ` to ${line.stations[t.to]!.name}`}`, `${t.standing ? 'Now at' : 'Next stop'} ${line.stations[t.next]!.name}`, ...(last ? [last] : [])], at: t.at, direction: t.direction, standing: t.standing };
		}
	}
	const rows = board(line, timetable, home, now, fresh ? heard!.trips : null, 20), next = rows[0], morning = shiftKind(rows, now, line.timezone) === 'owl';
	if (!next) return { says: [line.name, 'No trains today'], at: null };
	// It answered, and there's nothing out there in the middle of the day.
	if (heard && !morning && (fresh ? !next.live : !heard.trips.length)) return { says: [line.name, fresh ? 'No trains right now' : `No trains at ${clock(heard.at)}`], at: null };
	return { says: [morning ? `${line.name}, first train` : `${line.name} to ${line.stations[next.to]!.name}`, `Leaves ${line.stations[home]!.name} ${clock(next.at)}`, ...(next.live ? [] : ['By the timetable'])], at: null };
}
