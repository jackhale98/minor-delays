// A lit station while something's back in its wiring. A draft: the owner hasn't seen it.

/** How dark it is wherever a lamp's out. The station's still hers, so it never gets as dark as one she hasn't won. */
export const DIM = 0.72;
/** How far apart the lamps are along the ceiling, in game pixels, and how many seconds pass between one dipping and the next. */
const APART = 66, EVERY = 1.9;

/**
 * The ceiling's lamps, and how well each one's working, from 0 to 1. Those by the trouble, which is `at`, are out. The rest take turns to dip twice, one
 * at a time, so nothing ever flashes more than twice in a second or all over the screen. `calm` holds them still.
 */
export function lamps(width: number, at: number, time: number, calm: boolean): { x: number; on: number }[] {
	const n = Math.round(width / APART), near = (i: number) => Math.max(0, 1 - Math.abs((i + 0.5) * width / n - at) / (width * 0.5)), working = Array.from({ length: n }, (_, i) => i).filter((i) => near(i) <= 0.75);
	const turn = Math.floor(time / EVERY), t = time % EVERY, dips = !calm && (t < 0.1 || (t > 0.22 && t < 0.4)) ? working[(turn * 3 + Math.floor(turn / 2)) % working.length] : undefined;
	return Array.from({ length: n }, (_, i) => ({ x: (i + 0.5) * width / n, on: working.includes(i) ? (i === dips ? 0.1 : 1) * (1 - near(i) * 0.5) : 0.05 }));
}
