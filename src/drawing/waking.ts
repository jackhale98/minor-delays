import { clamp } from '../rules/hits.ts';
import type { Boss } from '../rules/state.ts';

// A boss getting up, on the beat. In the first bar the room goes quiet and whatever else was alive goes into it. Its name comes up with the second. It moves on
// every beat from there on, a little more each time, and it's up on the first beat of the fight. Each boss has its own way of showing that.

/** A beat of the bosses' tune, in seconds. The rules don't know there's any music, so beats are counted back from when it's up, and so are the tune's own. A test keeps the two the same. */
export const BEAT = 60 / 126;
/** How many beats are in a bar, and how many it takes altogether. */
const BAR = 4;
export const BEATS = BAR * 3;

export interface Waking {
	/** How many beats it's been, and which bar this is: 0, 1 or 2. */
	beats: number; bar: number;
	/** How far it's thrown: a lot right on a beat, and nothing by the next. It goes from 0 to 1, and a little further on each beat. */
	push: number;
	/** The way it's thrown, one way on one beat and the other on the next. */
	way: 1 | -1;
}
/** How far along that is, or null if it's asleep or up. */
export function waking(boss: Pick<Boss, 'wakes' | 'id'> | null | undefined): Waking | null {
	if (!boss || boss.wakes === null || boss.id !== null) return null;
	const beats = clamp(BEATS - boss.wakes / BEAT, 0, BEATS - 0.001), at = Math.floor(beats), bar = Math.floor(at / BAR);
	return { beats, bar, push: (1 - (beats - at)) ** 2 * (at + 1) / BEATS, way: at % 2 ? 1 : -1 };
}
