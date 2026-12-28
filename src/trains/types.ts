import type { Direction } from '../content/types.ts';

/** A train leaving a platform. */
export interface Departure {
	/** The MBTA's trip id when live, or one made from the timetable. The same for every player. */
	trip: string;
	direction: Direction;
	/** When it leaves, in milliseconds. */
	at: number;
	live: boolean;
}

export type Load = 'quiet' | 'busy' | 'packed';

/** A departure as the board shows it. */
export interface BoardRow extends Departure {
	/** Minutes since the train before it, going the same way. Infinity if there's been none for twelve hours. */
	gap: number;
	/** The usual gap at that hour, going the same way. */
	usual: number;
	/** How much growth has boarded: the longer the gap against the usual one, the more. */
	load: Load;
}

/** A train out on the line. */
export interface Train {
	trip: string | null;
	direction: Direction;
	/** Where it is along the line's stations: 3.5 is halfway between the fourth and the fifth. */
	position: number;
	/** The numbers of its actual cars, front to back. */
	cars: string[];
}

/** When a train reaches each station still ahead of it, by station index. */
export type StopTimes = Map<number, number>;
