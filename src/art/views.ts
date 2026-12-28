import type { Sun } from './places.ts';

// What goes by a car's windows in a fight. The drawings are the ones seen from the seats on a quiet ride, cut down to these smaller
// windows. A line's windows.json says which row of the car each layer starts at, and how much of the train's speed it goes by at.

/** Pieces side by side, each a list of drawings on top of each other. `far` and `near` are whatever's beside the next station. `apart` leaves a gap after each. */
export interface Layer { strips: string[][] | 'far' | 'near'; row: number; speed: number; apart?: number }
/** What it's like out there at some hour, and in here because of it. */
export interface Hour {
	/** Its own drawing, and what its colors turn into. `lit` is whether that's by day, and `day` whether everything under it is. */
	sky: string; row: number; lit: boolean; day: boolean; tone?: Record<string, string>;
	/** How much of the usual dark there is inside, and daylight on the floor. */
	dark?: number; sun?: Sun;
}
/** A line's windows.json. Layers go from the farthest to the nearest. */
export interface Windows { tunnel: Layer[]; open: Layer[]; beside: Record<string, { far: string[][]; near: string[][] }>; hours: Record<string, Hour> }
/** Every drawing it could call for. */
export const passing = (w: Windows): string[] => [...[...w.tunnel, ...w.open].flatMap(({ strips }) => (typeof strips === 'string' ? [] : strips.flat())), ...Object.values(w.beside).flatMap((b) => [...b.far, ...b.near].flat()), ...Object.values(w.hours).map((h) => h.sky)];
