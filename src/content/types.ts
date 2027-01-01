import type { Place } from '../rules/content.ts';

/** The MBTA's own numbers. On every line here, 0 runs toward the start of the station list and 1 toward the end. */
export type Direction = 0 | 1;

export interface Station {
	/** The MBTA's own id, such as `place-mvbcl`. Never changes. */
	id: string;
	name: string;
	/** The MBTA's ids for its platforms, which is what the live feed uses. */
	platforms: string[];
}

export interface Line {
	id: string;
	name: string;
	color: string;
	/** Where trains in each direction are headed, by direction. */
	ends: [string, string];
	timezone: string;
	stations: Station[];
	/** The ids of the stations along each way its trains go, if it forks, in the same order as the list. A branch is one of its own, and has the stations it shares too. The one that's listed first is the one a tunnel leads into. */
	runs?: string[][];
	/** At a station where each of those has platforms of its own, which ones those are, in the same order. It comes from the line's drawing on the map (content/map/lines/). */
	apart?: Record<string, string[][]>;
	/** How many minutes along the line each station is, by the real timetable on a weekday. On a branch that's still counted from the start of the line. It's kept here because a station has to stay as hard as it is, whatever this week's trains do. */
	minutes: number[];
}

/** Where every shift starts. It can move: a save keeps its lit stations wherever home is. */
/** A ride to try on the ?test page: which line, where from, and which way. 1 is toward the end of the line's list of stations. */
export interface Try { name: string; line: string; from: string; way: 0 | 1; /** Where it ends, by its id, if that's farther than the next station. */ to?: string; /** How full it is, if that isn't busy, and the tool she has, if it isn't her own. */ load?: string; tool?: string }
/** Somewhere to try on the same page: a station she hasn't lit, the room with its tool in it, just before she takes that, the room with its boss, or a station she has, with every tool there is. */
export interface Visit { name: string; at: string; /** Which line's platform, if it isn't the one home's on. */ line?: string; as: 'dark' | 'tool' | 'swap' | 'boss' | 'lit' }
export interface Home { line: string; station: string }

export type DayKind = 'weekday' | 'saturday' | 'sunday';

/** Trips that call at the same stops with the same running times. */
export interface Pattern {
	direction: Direction;
	/** Indexes into the line's stations, in the order the train calls. */
	stops: number[];
	/** Minutes after the start, one for each stop. */
	minutes: number[];
	/** When each trip starts, in minutes after the service day begins. Late trains run past 1440. */
	starts: number[];
}

export interface Timetable {
	/** The first and last dates it was taken from. Past the last, ordinary weeks are assumed. */
	from: string;
	to: string;
	/** The ids of the line's stations, in order. Patterns count along this list, so it has to match the line's own. */
	stations: string[];
	/** The usual weekday, Saturday and Sunday, and any others that dates needs. */
	days: Record<DayKind, Pattern[]> & Record<string, Pattern[]>;
	/** Dates that don't run as their day of the week usually does, such as holidays, and which of the days they run as. */
	dates: Record<string, string>;
}

/** What a station's page in the book says. Only facts with a source belong here. */
export interface StationFacts {
	opened?: string;
	note: string;
	facts: string[];
	source: string;
}

export interface LineFolder {
	line: Line;
	timetable: Timetable;
	places: Place[];
	stations: Record<string, StationFacts>;
	/** The growth on its switchboard, in the order it comes along. Without a file, it's every kind there is. */
	switchboard?: string[];
}
