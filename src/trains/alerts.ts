import type { Line } from '../content/types.ts';

/** dark: the lights are out. held: every stretch of track takes longer. live: patches of floor carry current. */
export type AlertKind = 'dark' | 'held' | 'live';

export interface LiveAlert { id: string; station: number; kind: AlertKind; header: string }

export interface RawAlert {
	id: string;
	attributes: { cause: string; effect: string; header: string | null; description?: string | null; informed_entity?: { stop?: string }[] | null };
}

// Only trouble with the railway itself can be an event. An unknown cause is left out unless it's plainly about a lift or a building.
const RAILWAY = /^(CONSTRUCTION|MAINTENANCE|ELECTRICAL_WORK|SIGNAL_(PROBLEM|ISSUE)|SWITCH_(PROBLEM|ISSUE)|TRACK_(PROBLEM|WORK)|POWER_PROBLEM|MECHANICAL_(PROBLEM|ISSUE)|DISABLED_TRAIN|TECHNICAL_PROBLEM|TIE_REPLACEMENT|(SEVERE_)?WEATHER|SNOW|HIGH_WINDS|SLIPPERY_RAIL)$/;
const BUILDING = /^(ELEVATOR_CLOSURE|ESCALATOR_CLOSURE|STATION_ISSUE)$/;
// Someone may be hurt. These never appear, whatever cause the MBTA gives.
const PEOPLE = /medical|police|person|people|passenger (?:ill|sick|struck|hit)|injur|emergency|ambulance|\bfire\b|smoke|fatal|unauthori[sz]ed|trespass|investigat|struck|collision/i;

/** The alert as something to deal with in the game, or null if it isn't on this line or has no place in a game. */
export function liveAlert(line: Line, { id, attributes: a }: RawAlert): LiveAlert | null {
	const stops = new Set((a.informed_entity ?? []).map((e) => e.stop));
	const station = line.stations.findIndex((s) => stops.has(s.id) || s.platforms.some((p) => stops.has(p)));
	if (station < 0 || PEOPLE.test(`${a.header ?? ''} ${a.description ?? ''}`)) return null;
	const building = BUILDING.test(a.effect);
	if (!RAILWAY.test(a.cause) && !(building && a.cause === 'UNKNOWN_CAUSE')) return null;
	const kind = building ? 'live' : /DELAY|SCHEDULE|TRACK_CHANGE|SERVICE_CHANGE/.test(a.effect) ? 'held' : 'dark';
	return { id, station, kind, header: a.header ?? '' };
}
