/** 0 is toward the first station in the line's list, 1 toward the last, as the MBTA numbers them. */
export type Direction = 0 | 1;

export interface Station {
	/** The MBTA's own id, such as `place-mvbcl`. Never changes. */
	id: string;
	name: string;
	/** The MBTA's ids for its platforms on this line, which is what the live feed uses. */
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
}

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
	stations: Record<string, StationFacts>;
}
