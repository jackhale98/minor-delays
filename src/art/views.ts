import type { Sun } from './places.ts';

// What goes by a car's windows. A line's windows.json has what's beside each of its stations and what the hour does to it, for fights
// and quiet rides alike. A fight's windows are smaller, so it also says which row of the car each layer starts at, and how much of the
// train's speed it goes by at. A place with rooms in the open has one too, for the sky over them.

/** Pieces side by side, each a list of drawings on top of each other. `far` and `near` are whatever's beside the next station. `apart` leaves a gap after each, and `drifts` is how fast it goes by itself, in pixels a second. With `beats` they aren't side by side: they're all one thing that moves, and each shows in turn, that many a second. */
export interface Layer { strips: string[][] | 'far' | 'near'; row: number; speed: number; apart?: number; drifts?: number; beats?: number }
/** What it's like out there at some hour, and in here because of it. */
export interface Hour {
	/** Its own drawing, and what its colors turn into. `lit` is whether that's by day, and `day` whether everything under it is. */
	sky: string; row: number; lit: boolean; day: boolean; tone?: Record<string, string>;
	/** The sky repeats all the way along, and there's only one of these. It's placed from the sky's corner. */
	moon?: { draw: string; x: number; y: number };
	/** How much of the usual dark there is inside, and daylight on the floor. */
	dark?: number; sun?: Sun;
}
/** What's a long way off, and what's just past the fence. Each is a list of drawings on top of each other. */
export interface Beside { far: string[][]; near: string[][] }
/** A line's windows.json. Layers go from the farthest to the nearest. */
export interface Windows { tunnel: Layer[]; open: Layer[]; /** A train going by on the next track. */ alongside?: Layer; /** What's beside the tracks nearest to each station. A quiet ride goes by it too. */ beside: Record<string, Beside>; hours: Record<string, Hour> }
/** Every drawing it could call for. */
export const passing = (w: Windows): string[] => [...[...w.tunnel, ...w.open, ...(w.alongside ? [w.alongside] : [])].flatMap(({ strips }) => (typeof strips === 'string' ? [] : strips.flat())), ...Object.values(w.beside).flatMap((b) => [...b.far, ...b.near].flat()), ...Object.values(w.hours).flatMap((h) => [h.sky, ...(h.moon ? [h.moon.draw] : [])])];
