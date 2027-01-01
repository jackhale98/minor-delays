import type { Direction } from '../content/types.ts';

/** When a train reaches each station still ahead of it, by station index, in the order it calls. */
export type StopTimes = Map<number, number>;

/** A train leaving a platform. */
export interface Departure {
	/** The MBTA's trip id when live, or one made from the timetable. The same for every player. */
	trip: string;
	/** What to know it by whether it comes from the feed or the timetable, at any station: its direction, where it ends and when it's due there. An extra train has only its trip's id. */
	service: string;
	direction: Direction;
	/** The station where it ends its trip. On a line with branches, this tells them apart. */
	to: number;
	/** When it leaves, in milliseconds. */
	at: number;
	live: boolean;
	/** This station and each one after it. */
	stops: StopTimes;
}

export type Load = 'quiet' | 'busy' | 'packed';

/** A departure as the board shows it. */
export interface BoardRow extends Departure {
	/** Minutes since the train before it, going the same way. Infinity if there's been none for twelve hours. */
	gap: number;
	/** The usual gap at that hour, going the same way, from the timetable. */
	usual: number;
	/** It's the first train to where it goes after a night, or after a long stretch with no service. Where a line forks there's one for each branch. */
	first: boolean;
	/** It's the first train this way to anywhere since the night, so until it's come nothing's run. */
	opens: boolean;
	/** How much growth has boarded: the longer the gap against the usual one, the more. */
	load: Load;
}

/** A train running now, with the stations still ahead of it. */
export interface LiveTrip {
	trip: string;
	direction: Direction;
	/** Which way along the line it goes, if the platform it's coming to says. */
	run?: number;
	stops: {
		station: number;
		/** When it gets there. */
		at: number;
		/** When it leaves, or null where it ends its trip. */
		leaves: number | null;
		/** When the timetable had it there, or null if it's an extra train. */
		planned: number | null;
	}[];
}

/** Where a train is, and what it's made of. */
export interface Train {
	trip: string | null;
	direction: Direction;
	/** The station it's at or heading for. */
	station: number;
	/** How far off that station is: 0 at the platform, 0.2 pulling in, 0.5 on the way. */
	away: number;
	/** The numbers of its actual cars, front to back. */
	cars: string[];
	/** How full each car is, where the MBTA says. Its Orange Line cars all count, some Red Line ones do, and the rest don't. */
	crowds: (Load | null)[];
}
