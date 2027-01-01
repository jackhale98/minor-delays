import type { Direction, Line } from '../content/types.ts';
import { fit, liveAlert, type LiveAlert, type RawAlert } from './alerts.ts';
import type { LiveTrip, Load, Train } from './types.ts';

interface Row<A> { id: string; type?: string; attributes: A; relationships?: Record<string, { data?: { id: string } | null }> }
interface Times { arrival_time: string | null; departure_time: string | null }
interface Prediction extends Times { direction_id: Direction }
interface Vehicle { current_status: string; direction_id: Direction; carriages?: { label: string; occupancy_status?: string | null }[] | null }
export interface Answer<A, I = unknown> { data: Row<A>[]; included?: Row<I>[] }

const related = (row: Row<unknown>, name: string) => row.relationships?.[name]?.data?.id ?? null;
const moment = (text: string | null | undefined) => (text ? Date.parse(text) : null);
const stationOf = (line: Pick<Line, 'stations'>, platform: string | null) => line.stations.findIndex((s) => platform !== null && (s.id === platform || s.platforms.includes(platform)));

/** Every train on the line, with the stations still ahead of it. Canceled trains have no times, so they drop out, and so does another line's train at a platform they share. */
export function readTrips(line: Line, { data, included = [] }: Answer<Prediction, Times>): LiveTrip[] {
	const schedule = new Map(included.map((row) => [row.id, row.attributes])), trips = new Map<string, LiveTrip>();
	for (const row of data) {
		if ((related(row, 'route') ?? line.id) !== line.id) continue;
		const trip = related(row, 'trip'), station = stationOf(line, related(row, 'stop')), { arrival_time, departure_time, direction_id: direction } = row.attributes;
		const leaves = moment(departure_time), at = moment(arrival_time) ?? leaves;
		if (!trip || station < 0 || at === null) continue;
		const due = schedule.get(related(row, 'schedule') ?? '');
		if (!trips.has(trip)) trips.set(trip, { trip, direction, stops: [] });
		const found = trips.get(trip)!, own = line.apart?.[line.stations[station]!.id]?.findIndex((some) => some.includes(related(row, 'stop')!)) ?? -1;
		if (own >= 0) found.run = own;
		found.stops.push({ station, at, leaves, planned: moment(due?.departure_time ?? due?.arrival_time) });
	}
	for (const trip of trips.values()) trip.stops.sort((a, b) => a.at - b.at);
	return [...trips.values()];
}

/** What the MBTA says about a car, and what that is here. Anything else, such as NO_DATA_AVAILABLE, is nothing. */
const CROWDS: Record<string, Load> = { EMPTY: 'quiet', MANY_SEATS_AVAILABLE: 'quiet', FEW_SEATS_AVAILABLE: 'busy', STANDING_ROOM_ONLY: 'packed', CRUSHED_STANDING_ROOM_ONLY: 'packed', FULL: 'packed' };

/** How far off its next station a train is, in stations. */
const away = (status: string) => (status === 'STOPPED_AT' ? 0 : status === 'INCOMING_AT' ? 0.2 : 0.5);
/** Where the line's trains are, the numbers of their cars, and how full those are if it says. */
export function readTrains(line: Line, { data }: Answer<Vehicle>): Train[] {
	return data.flatMap((row) => {
		const route = related(row, 'route'), station = stationOf(line, related(row, 'stop')), { current_status: status, direction_id: direction, carriages } = row.attributes;
		if ((route !== null && route !== line.id) || station < 0) return [];
		const cars = (carriages ?? []).filter((c) => c.label);
		return [{ trip: related(row, 'trip'), direction, station, away: away(status), cars: cars.map((c) => c.label), crowds: cars.map((c) => CROWDS[c.occupancy_status ?? ''] ?? null) }];
	});
}

/** A route and the stations its trains call at. A line's branches are routes of their own here, even where the MBTA gives them one id. */
export type Route = Pick<Line, 'id' | 'stations'>;
/** Where a train is on one of several routes, counted in stations: 2.5 is halfway between the third and the fourth. */
export interface Spot { route: number; at: number; direction: Direction }
/** Where every train is, on any of these routes. Where branches share a track it doesn't matter which one a train's on, so the first has it. */
export function readSpots(routes: Route[], { data }: Answer<Vehicle>): Spot[] {
	return data.flatMap((row) => {
		const id = related(row, 'route'), platform = related(row, 'stop'), route = routes.findIndex((r) => r.id === id && stationOf(r, platform) >= 0);
		if (route < 0) return [];
		const { current_status: status, direction_id: direction } = row.attributes, station = stationOf(routes[route]!, platform);
		return [{ route, direction, at: Math.min(routes[route]!.stations.length - 1, Math.max(0, station - (direction ? 1 : -1) * away(status))) }];
	});
}

export class FeedBusy extends Error {}

/**
 * The MBTA allows 20 requests a minute for each internet address, and people on the same Wi-Fi or phone network can share one. So
 * a phone stops itself at 10, counting every line together, and waits a full minute if the MBTA ever says it's too many.
 */
export class RequestBudget {
	#sent: number[] = [];
	#wait = -Infinity;
	constructor(private perMinute = 10) {}
	spend(now: number): void {
		this.#sent = this.#sent.filter((t) => now - t < 6e4);
		if (now < this.#wait || this.#sent.length >= this.perMinute) throw new FeedBusy('Enough requests for this minute');
		this.#sent.push(now);
	}
	refused(now: number): void { this.#wait = now + 6e4; }
}
const shared = new RequestBudget();

/** What's posted for a line, and the ids of what's posted that has no place in a game. */
export interface PostedNow { alerts: LiveAlert[]; unfit: string[] }
const routesOf = (lines: readonly Pick<Line, 'id'>[]) => [...new Set(lines.map((l) => l.id))].join(',');

/** The live feed. It needs no key. Whatever goes wrong it throws, and the game carries on with the timetable. However many lines it's asked about at once, that's one request, and the answers come in the same order. */
export class MbtaFeed {
	constructor(private fetcher: typeof fetch = (...args) => fetch(...args), private clock: () => number = Date.now, private budget = shared) {}

	async #get<A, I = unknown>(path: string): Promise<Answer<A, I>> {
		this.budget.spend(this.clock());
		const reply = await this.fetcher(`https://api-v3.mbta.com${path}`, { signal: AbortSignal.timeout(8000) });
		if (reply.status === 429) this.budget.refused(this.clock());
		if (!reply.ok) throw new Error(`The MBTA feed answered ${reply.status}`);
		return reply.json() as Promise<Answer<A, I>>;
	}
	/** Everything about some lines: every station's board, how late each train is and when it reaches each stop, and which cars it has. */
	async whole(lines: readonly Line[]): Promise<{ trips: LiveTrip[]; trains: Train[] }[]> {
		const times = 'arrival_time,departure_time';
		const answer = await this.#get<Prediction, Times | Vehicle>(`/predictions?filter[route]=${routesOf(lines)}&include=schedule,vehicle&fields[prediction]=${times},direction_id&fields[schedule]=${times}&fields[vehicle]=current_status,direction_id,carriages`);
		const vehicles = { data: (answer.included ?? []).filter((row) => row.type === 'vehicle') as Row<Vehicle>[] };
		return lines.map((line) => ({ trips: readTrips(line, answer as Answer<Prediction, Times>), trains: readTrains(line, vehicles) }));
	}
	/** Every train on all of these routes. */
	async spots(routes: Route[]): Promise<Spot[]> {
		return readSpots(routes, await this.#get(`/vehicles?filter[route]=${routesOf(routes)}&fields[vehicle]=current_status,direction_id`));
	}
	async alerts(lines: readonly Line[]): Promise<PostedNow[]> {
		// Without activity=ALL the MBTA leaves out elevators and escalators.
		const { data } = await this.#get<RawAlert['attributes']>(`/alerts?filter[route]=${routesOf(lines)}&filter[datetime]=NOW&filter[activity]=ALL&fields[alert]=cause,effect,header,lifecycle,description,informed_entity,active_period`);
		const unfit = data.filter((row) => !fit(row.attributes)).map((row) => row.id);
		return lines.map((line) => ({ alerts: data.flatMap((row) => liveAlert(line, row) ?? []), unfit }));
	}
}
