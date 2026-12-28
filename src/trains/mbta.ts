import type { Direction, Line } from '../content/types.ts';
import { liveAlert, type LiveAlert, type RawAlert } from './alerts.ts';
import type { Departure, StopTimes, Train } from './types.ts';

interface Row<A> { id: string; attributes: A; relationships?: Record<string, { data?: { id: string } | null }> }
interface Prediction { arrival_time: string | null; departure_time: string | null; direction_id: Direction }
interface Vehicle { current_status: string; direction_id: Direction; carriages?: { label: string }[] | null }
export interface Answer<A> { data: Row<A>[] }

const related = (row: Row<unknown>, name: string) => row.relationships?.[name]?.data?.id ?? null;
const stationOf = (line: Line, platform: string | null) => line.stations.findIndex((s) => platform !== null && (s.id === platform || s.platforms.includes(platform)));

/** Trains leaving one platform. Canceled ones have no departure time, and trains that end here don't leave. */
export function readDepartures({ data }: Answer<Prediction>): Departure[] {
	return data.flatMap((row) => {
		const trip = related(row, 'trip'), { departure_time: time, direction_id: direction } = row.attributes;
		return trip && time ? [{ trip, direction, at: Date.parse(time), live: true }] : [];
	}).sort((a, b) => a.at - b.at);
}

/** One train's times at the stations still ahead of it. */
export function readStopTimes(line: Line, { data }: Answer<Prediction>): StopTimes {
	const times: StopTimes = new Map();
	for (const row of data) {
		const station = stationOf(line, related(row, 'stop')), time = row.attributes.arrival_time ?? row.attributes.departure_time;
		if (station >= 0 && time) times.set(station, Date.parse(time));
	}
	return times;
}

/** Where the line's trains are, and the numbers of their cars. */
export function readTrains(line: Line, { data }: Answer<Vehicle>): Train[] {
	return data.flatMap((row) => {
		const route = related(row, 'route'), station = stationOf(line, related(row, 'stop')), { current_status: status, direction_id: direction, carriages } = row.attributes;
		if ((route !== null && route !== line.id) || station < 0) return [];
		// The feed names the station it's at or heading for.
		const short = status === 'STOPPED_AT' ? 0 : status === 'INCOMING_AT' ? 0.2 : 0.5;
		const position = Math.max(0, Math.min(line.stations.length - 1, station + (direction ? -short : short)));
		return [{ trip: related(row, 'trip'), direction, position, cars: (carriages ?? []).map((c) => c.label).filter(Boolean) }];
	});
}

export class FeedBusy extends Error {}

/**
 * The live feed. It needs no key, but allows 20 requests a minute for each internet address, and people on the same Wi-Fi share
 * that. So this stops itself at 10 and says so, and the game carries on with the timetable.
 */
export class MbtaFeed {
	#sent: number[] = [];
	constructor(private line: Line, private fetcher: typeof fetch = (...args) => fetch(...args), private clock: () => number = Date.now, private perMinute = 10) {}

	async #get<A>(path: string): Promise<Answer<A>> {
		const now = this.clock();
		this.#sent = this.#sent.filter((t) => now - t < 6e4);
		if (this.#sent.length >= this.perMinute) throw new FeedBusy('Enough requests for this minute');
		this.#sent.push(now);
		const reply = await this.fetcher(`https://api-v3.mbta.com${path}`, { signal: AbortSignal.timeout(8000) });
		if (!reply.ok) throw new Error(`The MBTA feed answered ${reply.status}`);
		return reply.json() as Promise<Answer<A>>;
	}
	async departures(station: number): Promise<Departure[]> {
		const at = this.line.stations[station];
		if (!at) throw new Error(`No station ${station} on the ${this.line.name}`);
		return readDepartures(await this.#get(`/predictions?filter[stop]=${at.id}&filter[route]=${this.line.id}&fields[prediction]=arrival_time,departure_time,direction_id`));
	}
	async stopTimes(trip: string): Promise<StopTimes> {
		return readStopTimes(this.line, await this.#get(`/predictions?filter[trip]=${encodeURIComponent(trip)}&fields[prediction]=arrival_time,departure_time,direction_id`));
	}
	async trains(): Promise<Train[]> {
		return readTrains(this.line, await this.#get(`/vehicles?filter[route]=${this.line.id}&fields[vehicle]=current_status,direction_id,carriages`));
	}
	async alerts(): Promise<LiveAlert[]> {
		const { data } = await this.#get<RawAlert['attributes']>(`/alerts?filter[route]=${this.line.id}&filter[datetime]=NOW`);
		return data.flatMap((row) => liveAlert(this.line, row) ?? []);
	}
}
