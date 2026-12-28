import { clamp } from '../rules/hits.ts';

/** Rooms are this many game pixels tall, and are never shown cut down by more than a sliver. */
export const ROOM = 180;
const LEAST = { rows: 170, columns: 300 };

export interface View {
	/** Screen pixels to one game pixel, always a whole number so every pixel is the same size. */
	scale: number;
	columns: number; rows: number;
	/** How far down the room starts. */
	drop: number;
}
/** Fits the game to a screen, given in the screen's own pixels. A bigger screen shows bigger pixels first, then more room. */
export function fit(width: number, height: number): View {
	const scale = Math.max(1, Math.floor(Math.min(height / LEAST.rows, width / LEAST.columns))), rows = Math.ceil(height / scale);
	return { scale, columns: Math.ceil(width / scale), rows, drop: Math.floor((rows - ROOM) / 2) };
}
/**
 * Where the left of the screen is in the room. `left` and `right` are the columns a notch covers, so nobody ends up behind one.
 * `buttons` is how many the buttons cover. You're kept in the middle of the whole screen, but it scrolls that much farther at the right.
 */
export function camera(x: number, width: number, columns: number, left = 0, right = 0, buttons = 0): number {
	const least = width + left + right <= columns ? (width - columns + right - left) / 2 : -left;
	return Math.round(clamp(x - (columns + left - right) / 2, least, Math.max(least, width - columns + right + buttons))) || 0;
}
