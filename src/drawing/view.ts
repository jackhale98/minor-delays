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
/** What's over the edges of the picture: how much of each side a notch covers, and how far in the buttons at the right reach. `stack` is the two that are one above the other: how far in they come, and how far up. */
export interface Clear { left: number; right: number; top: number; buttons: number; stack?: { wide: number; high: number } }
/** Fits the game to a screen, given in the screen's own pixels. A bigger screen shows bigger pixels first, then more room. */
export function fit(width: number, height: number): View {
	const scale = Math.max(1, Math.floor(Math.min(height / LEAST.rows, width / LEAST.columns))), rows = Math.ceil(height / scale);
	return { scale, columns: Math.ceil(width / scale), rows, drop: Math.floor((rows - ROOM) / 2) };
}
/** The least that's left on the screen below her feet when it stays at the top for the sign, so she's clear of what's written along the bottom. */
const UNDER = 28;
/**
 * Where the top of the screen is, in a room that's taller than it. It shows the top of the room until you're far enough down it, and then it goes with you, so you end up clear of the buttons.
 * With the sign up, `stays` is 1, and it doesn't go with you until you're nearly at the bottom of the screen. That keeps the sign over the wall, and off the doors and whatever's on the floor.
 */
export function tilt(y: number, bottom: number, rows: number, tall: number, stays = 0): number {
	const most = tall - rows, goes = bottom - 1 - most;
	return most <= 0 ? Math.ceil(most / 2) : Math.round(clamp(y - goes - Math.max(0, rows - UNDER - goes) * stays, 0, most));
}
/**
 * Where the left of the screen is in the room. `left` and `right` are the columns a notch covers, so nobody ends up behind one.
 * `buttons` is how many the buttons cover. You're kept in the middle of the whole screen, but it scrolls that much farther at the right.
 */
export function camera(x: number, width: number, columns: number, left = 0, right = 0, buttons = 0): number {
	const least = width + left + right <= columns ? (width - columns + right - left) / 2 : -left;
	return Math.round(clamp(x - (columns + left - right) / 2, least, Math.max(least, width - columns + right + buttons))) || 0;
}
/** The same in a room that's all there at once: wherever she is, it's in the middle of what a notch and the buttons leave. */
export function middle(width: number, columns: number, left = 0, right = 0, buttons = 0): number { return Math.round((width - columns + right + buttons - left) / 2) || 0; }
