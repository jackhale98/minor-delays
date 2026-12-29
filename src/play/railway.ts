import type { Direction, Line, Timetable } from '../content/types.ts';
import { board, remember } from '../trains/board.ts';
import type { LiveAlert } from '../trains/alerts.ts';
import type { MbtaFeed, Route, Spot } from '../trains/mbta.ts';
import { type ShiftKind, shiftKind } from '../trains/shift.ts';
import { runningTime, scheduled } from '../trains/timetable.ts';
import type { TimetableStore } from '../trains/timetable-store.ts';
import type { BoardRow, LiveTrip, StopTimes, Train } from '../trains/types.ts';

/** Where a train is along the line: 2.5 is halfway between the third station and the fourth. */
export interface Dot { at: number; direction: Direction; trip: string; /** The stations it gets to next, and when. */ ahead: { to: number; at: number }[] }

/** Trains out on the line now, from the feed, or from the timetable without one. */
export function dots(line: Line, timetable: Timetable, now: number, live: LiveTrip[] | null): Dot[] {
	const last = line.stations.length - 1, dot = (trip: string, direction: Direction, ahead: Dot['ahead'], next: number, part: number): Dot => ({ trip, direction, ahead: ahead.filter((s) => s.at > now), at: Math.min(last, Math.max(0, next - (direction ? 1 : -1) * part)) });
	if (live) return live.flatMap((t) => {
		const next = t.stops.find((s) => (s.leaves ?? s.at) >= now);
		if (!next) return [];
		const before = next.station - (t.direction ? 1 : -1), run = before >= 0 && before <= last ? runningTime(line, timetable, before, next.station, now) ?? 120 : 0, away = (next.at - now) / 1000;
		// One that hasn't set out yet isn't on the line.
		return run === 0 && away > 60 ? [] : away > run * 3 ? [] : [dot(t.trip, t.direction, t.stops.map((s) => ({ to: s.station, at: s.at })), next.station, run ? Math.min(1, Math.max(0, away / run)) : 0)];
	});
	return line.stations.flatMap((_, station) => scheduled(line, timetable, station, now - 15 * 6e4, now).flatMap((d) => {
		const next = [...d.stops].find(([s]) => s !== station);
		return next && next[1] > now ? [dot(d.trip, d.direction, [...d.stops].map(([to, at]) => ({ to, at })), next[0], (next[1] - now) / (next[1] - d.at))] : [];
	}));
}

export type FeedState = 'looking' | 'live' | 'timetable';
/** How old an answer can be and still count as live. */
const FRESH = 75e3;
/** How long to leave between two requests for where the trains are, whichever they're for. */
const APART = 2e4;
/** How long what it said about a train's cars holds, which is more than it takes to get to the end of a line. */
const LATELY = 60 * 6e4;
/** Whether to ask again now, with `last` the latest request of either kind. One whose own answer is too old to show doesn't wait its turn. */
export const due = (one: { asked: number }, last: number, real: number): boolean => real - last >= APART || real - one.asked >= FRESH;

/** Every train on the map at once, in one request. Lines that aren't open have no timetable, so without an answer nobody knows where their trains are. */
export class Subway {
	#spots: Spot[] = [];
	asked = -Infinity; #answered = -Infinity;
	constructor(private routes: Route[], private feed: MbtaFeed) {}
	spots(real: number): Spot[] | null { return real - this.#answered < FRESH ? this.#spots : null; }
	async look(real: number): Promise<void> {
		this.asked = real;
		try { this.#spots = await this.feed.spots(this.routes); this.#answered = Date.now(); } catch { /* they're left off */ }
	}
}

/** One line, as it really is right now. It asks the MBTA only when told to, and always has the timetable to fall back on. */
export class Railway {
	#trips: LiveTrip[] | null = null;
	asked = -Infinity; #answered = -Infinity;
	/** Whether it's asking now, and heard back the time before. */
	#asking = false;
	#trains: Train[] = []; #trainsAt = -Infinity; /** When it last said. */ #carsAt = -Infinity;
	alerts: LiveAlert[] = []; /** The ids of any posted now that have no place in a game. */ unfit: string[] = []; #alertsAt = -Infinity;
	#tried = false;
	constructor(readonly line: Line, private feed: MbtaFeed, private store: TimetableStore) {}

	get timetable(): Timetable { return this.store.current(); }
	/** While a new answer's on its way, one that's a little too old still counts, so the board doesn't change twice in a second. */
	state(real: number): FeedState { return real - this.#answered < FRESH * (this.#asking ? 3 : 1) ? 'live' : this.#tried ? 'timetable' : 'looking'; }
	/** What the feed last said, if it's recent enough to go by. */
	live(real: number): LiveTrip[] | null { return this.state(real) === 'live' ? this.#trips : null; }

	/** Asks where the trains are, at most once in `every` milliseconds. */
	async look(real: number, every = APART): Promise<void> {
		if (real - this.asked < every) return;
		// Only if it answered last time. With no connection it would seem to come back at every try.
		this.#asking = this.#answered >= this.asked;
		this.asked = real;
		try { this.#trips = remember(this.#trips ?? [], await this.feed.trips(), real); this.#answered = Date.now(); } catch { /* the timetable carries on */ }
		this.#tried = true;
		this.#asking = false;
	}
	/** Alerts change slowly, so once a minute is plenty. */
	async lookForAlerts(real: number): Promise<void> {
		if (real - this.#alertsAt < 6e4) return;
		this.#alertsAt = real;
		try { Object.assign(this, await this.feed.alerts()); } catch { /* keep what it last said */ }
	}
	/** Which cars each train is made of. */
	async lookAtTrains(real: number): Promise<void> {
		if (real - this.#trainsAt < 6e4) return;
		this.#trainsAt = real;
		try { this.#trains = await this.feed.trains(); this.#carsAt = Date.now(); } catch { /* the layouts come from the trip instead */ }
	}
	/** The numbers of every car out on the line, as far as the feed says. None once it's stopped answering. */
	running(real: number): string[] { return this.state(real) === 'live' ? this.#trains.flatMap((t) => t.cars) : []; }
	/** The numbers of a train's cars, and how full each one is, as far as the feed says. */
	cars(trip: string): Pick<Train, 'cars' | 'crowds'> { return this.#trains.find((t) => t.trip === trip) ?? { cars: [], crowds: [] }; }
	/**
	 * The number on the front of a train, if the feed's said lately: tomorrow the same trip has other cars. For its first stop or so
	 * after turning around, a train can still have them the old way round, so until it's past that nobody can say.
	 */
	front(trip: string, real: number): string | undefined {
		const train = this.#trains.find((t) => t.trip === trip), last = this.line.stations.length - 1;
		return train && real - this.#carsAt < LATELY && (train.direction ? train.station : last - train.station) > 1 ? train.cars[0] : undefined;
	}

	/** The board at a station. `now` is the platform's time, which runs behind the real one while a menu is open. */
	board(station: number, now: number, live: LiveTrip[] | null, real = now): BoardRow[] { return board(this.line, this.timetable, station, now, live, 20, real); }
	kind(rows: BoardRow[], now: number): ShiftKind { return shiftKind(rows, now, this.line.timezone); }

	/** When a train really reaches each stop, from the feed if it still lists it. */
	stops(trip: string, known: StopTimes): StopTimes {
		const now = this.#trips?.find((t) => t.trip === trip);
		return now ? new Map([...known, ...now.stops.map((s) => [s.station, s.at] as const)]) : known;
	}
	/** Seconds from one station to the next. */
	seconds(from: number, to: number, stops: StopTimes | null, around: number): number {
		const a = stops?.get(from), b = stops?.get(to);
		return a !== undefined && b !== undefined && b > a ? (b - a) / 1000 : runningTime(this.line, this.timetable, from, to, around) ?? 120;
	}
}
