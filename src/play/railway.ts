import type { Direction, Line, Timetable } from '../content/types.ts';
import { board, remember } from '../trains/board.ts';
import type { LiveAlert } from '../trains/alerts.ts';
import type { MbtaFeed, Route, Spot } from '../trains/mbta.ts';
import { type ShiftKind, shiftKind } from '../trains/shift.ts';
import { runningTime, scheduled } from '../trains/timetable.ts';
import type { TimetableStore } from '../trains/timetable-store.ts';
import type { BoardRow, LiveTrip, StopTimes, Train } from '../trains/types.ts';
import { alongOf, runsOf, wayOf } from '../trains/ways.ts';

/** Where a train is along the line: 2.5 is halfway between the third station and the fourth. Where the line forks it's along the way this one goes, and `run` is which that is. */
export interface Dot { run: number; at: number; direction: Direction; trip: string; /** The stations it gets to next, and when. */ ahead: { to: number; at: number }[] }

/** Trains out on the line now, from the feed, or from the timetable without one. */
export function dots(line: Line, timetable: Timetable, now: number, live: LiveTrip[] | null): Dot[] {
	const runs = runsOf(line), dot = (trip: string, direction: Direction, ahead: Dot['ahead'], run: number, next: number, part: number): Dot => ({ trip, run, direction, ahead: ahead.filter((s) => s.at > now), at: Math.min(runs[run]!.length - 1, Math.max(0, runs[run]!.indexOf(next) - (direction ? 1 : -1) * part)) });
	if (live) return live.flatMap((t) => {
		const next = t.stops.find((s) => (s.leaves ?? s.at) >= now);
		if (!next) return [];
		// Where it's been is only known for as long as anyone's been looking.
		const been = t.stops.indexOf(next), on = wayOf(line, timetable, t.direction, t.stops.slice(Math.max(0, been - 1)).map((s) => s.station), t.stops[Math.max(0, been - 1)]!.planned, t.run), way = runs[on]!, before = way[way.indexOf(next.station) - (t.direction ? 1 : -1)];
		const takes = before === undefined ? 0 : runningTime(line, timetable, before, next.station, now) ?? 120, away = (next.at - now) / 1000;
		// One that hasn't set out yet isn't on the line.
		return takes === 0 && away > 60 ? [] : away > takes * 3 ? [] : [dot(t.trip, t.direction, t.stops.map((s) => ({ to: s.station, at: s.at })), on, next.station, takes ? Math.min(1, Math.max(0, away / takes)) : 0)];
	});
	return line.stations.flatMap((_, station) => scheduled(line, timetable, station, now - 15 * 6e4, now).flatMap((d) => {
		const next = [...d.stops].find(([s]) => s !== station);
		return next && next[1] > now ? [dot(d.trip, d.direction, [...d.stops].map(([to, at]) => ({ to, at })), wayOf(line, timetable, d.direction, [...d.stops.keys()], null), next[0], (next[1] - now) / (next[1] - d.at))] : [];
	}));
}

/** Whether there could be a train there, when buses have taken over between some of the stations. `closed` is whether they have on each stretch from one to the next, in order. One that's at the last station before the buses is still a train. */
export function trainsAt(at: number, closed: readonly boolean[]): boolean {
	const on = Math.floor(at), beside = (at % 1 ? [on] : [on - 1, on]).filter((i) => i in closed);
	return !beside.length || beside.some((i) => !closed[i]);
}

/** The trains that are really out, when buses have taken over on some of a line's stretches. */
export const stillOut = (line: Line, all: readonly Dot[], closed: readonly boolean[]): Dot[] => all.filter((d) => trainsAt(d.at, closed.length ? alongOf(line)[d.run]!.map((i) => closed[i]!) : []));

export type FeedState = 'looking' | 'live' | 'timetable';
/** How old an answer can be and still count as live. */
const FRESH = 75e3;
/** How long to leave between two requests for where the trains are, whichever they're for. */
const APART = 2e4;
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
/** How long an alert goes on counting at home after the last answer, in milliseconds. */
const HEARD = 18e4;

/** One line, as it really is right now. It asks the MBTA only when told to, and always has the timetable to fall back on. */
export class Railway {
	#trips: LiveTrip[] | null = null; #trains: Train[] = [];
	asked = -Infinity; #answered = -Infinity;
	/** Whether it's asking now, and heard back the time before. */
	#asking = false;
	alerts: LiveAlert[] = []; /** The ids of any posted now that have no place in a game. */ unfit: string[] = []; #alertsAt = -Infinity;
	#tried = false;
	/** `along` are the lines worth asking about in the same request, so that two of them cost no more than one. It can count this one or not. */
	constructor(readonly line: Line, private feed: MbtaFeed, private store: TimetableStore, private along: () => readonly Railway[] = () => []) {}
	get #together(): Railway[] { return [...new Set([this, ...this.along()])]; }

	get timetable(): Timetable { return this.store.current(); }
	/** While a new answer's on its way, one that's a little too old still counts, so the board doesn't change twice in a second. */
	state(real: number): FeedState { return real - this.#answered < FRESH * (this.#asking ? 3 : 1) ? 'live' : this.#tried ? 'timetable' : 'looking'; }
	/** What the feed last said, if it's recent enough to go by. */
	live(real: number): LiveTrip[] | null { return this.state(real) === 'live' ? this.#trips : null; }

	/** Asks where the trains are and which cars they have, at most once in `every` milliseconds. */
	async look(real: number, every = APART): Promise<void> {
		if (real - this.asked < every) return;
		const all = this.#together;
		for (const one of all) {
			// Only if it answered last time. With no connection it would seem to come back at every try.
			one.#asking = one.#answered >= one.asked;
			one.asked = real;
		}
		try {
			const said = await this.feed.whole(all.map((one) => one.line)), at = Date.now();
			all.forEach((one, i) => { const { trips, trains } = said[i]!; one.#trips = remember(one.#trips ?? [], trips, real); one.#trains = trains; one.#answered = at; });
		} catch { /* the timetable carries on */ }
		for (const one of all) { one.#tried = true; one.#asking = false; }
	}
	/** Alerts change slowly, so once a minute is plenty. */
	async lookForAlerts(real: number): Promise<void> {
		if (real - this.#alertsAt < 6e4) return;
		const all = this.#together;
		for (const one of all) one.#alertsAt = real;
		try { const said = await this.feed.alerts(all.map((one) => one.line)); all.forEach((one, i) => { Object.assign(one, said[i]!); one.#heardAt = real; }); } catch { /* keep what they last said */ }
	}
	/** Whether what it last said is recent enough to send her up to a bus by, before she sets off. Once she has, the last answer stands until there's a newer one. */
	heard(real: number): boolean { return real - this.#heardAt < HEARD; }
	#heardAt = -Infinity;
	/** The numbers of every car out on the line, as far as the feed says. None once it's stopped answering. */
	running(real: number): string[] { return this.state(real) === 'live' ? this.#trains.flatMap((t) => t.cars) : []; }
	/** The numbers of a train's cars, and how full each one is, as far as the feed says. */
	cars(trip: string): Pick<Train, 'cars' | 'crowds'> { return this.#trains.find((t) => t.trip === trip) ?? { cars: [], crowds: [] }; }
	/**
	 * The number on the front of a train, if the feed has it. For its first stop or so after turning around, a train can still have its
	 * cars the old way round, so until it's past that nobody can say.
	 */
	front(trip: string): string | undefined {
		const train = this.#trains.find((t) => t.trip === trip);
		return train && runsOf(this.line).every((run) => { const at = run.indexOf(train.station); return at < 0 || (train.direction ? at : run.length - 1 - at) > 1; }) ? train.cars[0] : undefined;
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
