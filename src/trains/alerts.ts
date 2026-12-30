import type { Line } from '../content/types.ts';
import { harmless } from './harmless.ts';

/** dark: the lights are out. held: every stretch of track takes longer. live: patches of floor carry current. */
export type AlertKind = 'dark' | 'held' | 'live';

export interface LiveAlert {
	id: string;
	kind: AlertKind;
	/** The stations it's about, by index. Empty means the whole line. */
	stations: number[];
	header: string;
	/** If there are buses in place of trains: every station from one end of that to the other, by id, or none for the whole line, and when. */
	shuttle?: { stations: string[]; when: { from: number; to: number | null }[] };
}
/** Whether an alert's buses are running at some moment. The MBTA posts some of them weeks before. */
export const underway = ({ shuttle }: LiveAlert, now: number): boolean => !!shuttle && (!shuttle.when.length || shuttle.when.some(({ from, to }) => from <= now && (to === null || now < to)));

export interface RawAlert {
	id: string;
	attributes: { cause: string; effect: string; header: string | null; /** NEW for its first few days, and ONGOING after that. */ lifecycle?: string; description?: string | null; informed_entity?: { stop?: string; route?: string }[] | null; active_period?: { start: string | null; end: string | null }[] | null };
}

/** What each kind of trouble becomes. Anything not listed, such as parking, bikes and notices, isn't an event. */
const KINDS: Record<string, AlertKind> = {
	DELAY: 'held', SCHEDULE_CHANGE: 'held', SERVICE_CHANGE: 'held', MODIFIED_SERVICE: 'held', TRACK_CHANGE: 'held', CANCELLATION: 'held',
	SUSPENSION: 'dark', NO_SERVICE: 'dark', SHUTTLE: 'dark', STATION_CLOSURE: 'dark', STOP_CLOSURE: 'dark', DOCK_CLOSURE: 'dark',
	ELEVATOR_CLOSURE: 'live', ESCALATOR_CLOSURE: 'live', STATION_ISSUE: 'live'
};
// Only trouble with the railway itself can be an event. An unknown cause is left out unless it's plainly about a lift or a building.
const RAILWAY = /^(CONSTRUCTION|MAINTENANCE|ELECTRICAL_WORK|SIGNAL_(PROBLEM|ISSUE)|SWITCH_(PROBLEM|ISSUE)|TRACK_(PROBLEM|WORK)|POWER_PROBLEM|MECHANICAL_(PROBLEM|ISSUE)|DISABLED_TRAIN|TECHNICAL_PROBLEM|TIE_REPLACEMENT|RAIL_DEFECT|SINGLE_TRACKING|SPEED_RESTRICTION|(SEVERE_)?WEATHER|SNOW|HIGH_WINDS|SLIPPERY_RAIL)$/;

// A station can be shut for a wedding or a film, and the MBTA often gives no cause for those. That's nothing to fight.
const PARTY = /\b(?:private|special) (?:events?|functions?|part(?:y|ies)|ceremon(?:y|ies))\b|\bfor an? event\b|\bfilm(?:ing| shoots?)\b|\bphoto ?shoots?\b/i;

/** Whether it could ever be in a game. What the MBTA says about one can change, and one that isn't fit any more goes at once, even if she's on her way to it. */
export const fit = ({ cause, effect, header, description }: RawAlert['attributes']): boolean => (RAILWAY.test(cause) || (KINDS[effect] === 'live' && cause === 'UNKNOWN_CAUSE')) && ![header, description].some((said) => PARTY.test((said ?? '').replace(/\s+/g, ' '))) && harmless(header ?? '', description ?? '');
/** Every station from the first of these to the last, along each way the line goes. The MBTA can list only the ends of a stretch, or miss one out. */
function through({ stations, runs = [stations.map((s) => s.id)] }: Line, some: readonly number[]): number[] {
	const all = new Set(some);
	for (const run of runs) {
		const at = run.map((id) => stations.findIndex((s) => s.id === id)), on = at.flatMap((i, n) => (some.includes(i) ? [n] : []));
		if (on.length) for (const i of at.slice(on[0], on.at(-1)! + 1)) all.add(i);
	}
	return [...all].sort((a, b) => a - b);
}
/** The alert as something to deal with in the game, or null if it isn't about this line or has no place in a game. */
export function liveAlert(line: Line, { id, attributes: a }: RawAlert): LiveAlert | null {
	const kind = KINDS[a.effect], about = (a.informed_entity ?? []).filter((e) => !e.route || e.route === line.id);
	if (!kind || !fit(a)) return null;
	const stops = new Set(about.map((e) => e.stop)), buses = a.effect === 'SHUTTLE';
	const listed = line.stations.flatMap((s, i) => (stops.has(s.id) || s.platforms.some((p) => stops.has(p)) ? [i] : []));
	if (!listed.length && !about.some((e) => e.route === line.id && !e.stop)) return null;
	// A bus from a station to itself is no bus.
	if (buses && listed.length === 1) return null;
	const stations = buses ? through(line, listed) : listed;
	// The MBTA leaves some outages up for years. One's only an event while it's new, and delays and closures are for as long as they're posted.
	if (kind === 'live' && a.lifecycle !== 'NEW') return null;
	const when = (a.active_period ?? []).map(({ start, end }) => ({ from: start ? Date.parse(start) : 0, to: end ? Date.parse(end) : null }));
	return { id, kind, stations, header: a.header ?? '', ...(buses && { shuttle: { stations: stations.map((i) => line.stations[i]!.id), when } }) };
}
