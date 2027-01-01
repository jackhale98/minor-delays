import type { Game } from './game.svelte.ts';

/** Whether the address has ?test on it. */
export const testing = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('test');
/** How long a new menu ignores presses, in milliseconds. A thumb may still be on its way to a button from the fight. */
export const SETTLE = 400;
/** Close enough to the day's first train to wait for it, in milliseconds. */
export const SOON = 3 * 6e4;

/**
 * One of the game's jobs, in a file of its own. It has the game before any of its own fields are made, so they can be worked out from it.
 * What changes on screen is a `$state` field of the part whose job it is, and everybody reads it from there each time, as in
 * `game.trains.board`. Nobody keeps a copy, because a copy doesn't change. Anything no other file uses has a `#`.
 */
export class Part {
	readonly game: Game;
	constructor(game: Game) { this.game = game; }
}
