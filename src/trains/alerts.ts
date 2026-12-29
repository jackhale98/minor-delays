import type { Line } from '../content/types.ts';

/** dark: the lights are out. held: every stretch of track takes longer. live: patches of floor carry current. */
export type AlertKind = 'dark' | 'held' | 'live';

export interface LiveAlert {
	id: string;
	kind: AlertKind;
	/** The stations it's about, by index. Empty means the whole line. */
	stations: number[];
	header: string;
}

export interface RawAlert {
	id: string;
	attributes: { cause: string; effect: string; header: string | null; /** NEW for its first few days, and ONGOING after that. */ lifecycle?: string; description?: string | null; informed_entity?: { stop?: string; route?: string }[] | null };
}

/** What each kind of trouble becomes. Anything not listed, such as parking, bikes and notices, isn't an event. */
const KINDS: Record<string, AlertKind> = {
	DELAY: 'held', SCHEDULE_CHANGE: 'held', SERVICE_CHANGE: 'held', MODIFIED_SERVICE: 'held', TRACK_CHANGE: 'held', CANCELLATION: 'held',
	SUSPENSION: 'dark', NO_SERVICE: 'dark', SHUTTLE: 'dark', STATION_CLOSURE: 'dark', STOP_CLOSURE: 'dark', DOCK_CLOSURE: 'dark',
	ELEVATOR_CLOSURE: 'live', ESCALATOR_CLOSURE: 'live', STATION_ISSUE: 'live'
};
// Only trouble with the railway itself can be an event. An unknown cause is left out unless it's plainly about a lift or a building.
const RAILWAY = /^(CONSTRUCTION|MAINTENANCE|ELECTRICAL_WORK|SIGNAL_(PROBLEM|ISSUE)|SWITCH_(PROBLEM|ISSUE)|TRACK_(PROBLEM|WORK)|POWER_PROBLEM|MECHANICAL_(PROBLEM|ISSUE)|DISABLED_TRAIN|TECHNICAL_PROBLEM|TIE_REPLACEMENT|RAIL_DEFECT|SINGLE_TRACKING|SPEED_RESTRICTION|(SEVERE_)?WEATHER|SNOW|HIGH_WINDS|SLIPPERY_RAIL)$/;

// Someone may be hurt, or in trouble. These never appear, whatever cause the MBTA gives, and a harmless alert lost to this list is a
// fair price. "Passengers" and "riders" are in most alerts; just one of them is a person something has happened to.
const PEOPLE = new RegExp([
	/\b(?:persons?|people|some(?:one|body)|individuals?|(?:bi)?cyclists?|child(?:ren)?|m[ae]n|wom[ae]n|teens?|teenagers?|juveniles?|students?)\b/,
	/\b(?:customer|rider|passenger|driver|motorist|operator|employee|worker|patron|body)\b/,
	/\b(?:customers|riders|passengers|patrons)\b[^.]{0,40}\b(?:on|onto|in|into|along|near) the (?:tracks?|tunnels?|right)/,
	/\bpedestrians?\b(?! (?:bridge|plaza|tunnel|walkway|overpass|underpass|path|ramp|access|entrance))/,
	/medical|paramedic|ambulance|hospital|\bEM[ST]s?\b|responders?|police|security|\bfire|smoke|rescue|evacuat|overdose|incident/,
	/\b(?:ill|sick|unruly|unconscious|unresponsive|dead|died|deaths?)\b|injur|fatal|suicid/,
	/\bfell\b|\bfallen\b(?! (?:trees?|branch|branches|limbs?|wires?))|\bhit\b|struck|strikes?\b|collision|collided|crash|accident|derail/,
	/assault|altercation|\bfight|disturbance|disorderly|weapon|shooting|\bshots?\b|stabb|threat|suspicious|bomb|vandal/,
	/unauthori[sz]ed|trespass|investigat|emergency(?! (?:track|signal|switch|power|rail|repairs?|maintenance|work))/
].map((r) => r.source).join('|'), 'i');

/** The alert as something to deal with in the game, or null if it isn't about this line or has no place in a game. */
export function liveAlert(line: Line, { id, attributes: a }: RawAlert): LiveAlert | null {
	const kind = KINDS[a.effect], about = (a.informed_entity ?? []).filter((e) => !e.route || e.route === line.id);
	if (!kind || PEOPLE.test(`${a.header ?? ''} ${a.description ?? ''}`)) return null;
	if (!RAILWAY.test(a.cause) && !(kind === 'live' && a.cause === 'UNKNOWN_CAUSE')) return null;
	const stops = new Set(about.map((e) => e.stop));
	const stations = line.stations.flatMap((s, i) => (stops.has(s.id) || s.platforms.some((p) => stops.has(p)) ? [i] : []));
	if (!stations.length && !about.some((e) => e.route === line.id && !e.stop)) return null;
	// The MBTA leaves some outages up for years. One's only an event while it's new, and delays and closures are for as long as they're posted.
	if (kind === 'live' && a.lifecycle !== 'NEW') return null;
	return { id, kind, stations, header: a.header ?? '' };
}
