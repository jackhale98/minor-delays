import type { Notes } from './grids.ts';

// What a boss's drawing says about its arms. src/drawing/arms.ts draws them.

export const EDGES = ['top', 'left', 'right'] as const;
/** One arm: where it leaves the body, the edge of the screen it goes off and where along that, and how thick it is. */
export interface Arm { x: number; y: number; off: (typeof EDGES)[number]; at: number; thick: number }
/** Its notes are arm1 and on. */
export const armsIn = (notes: Notes): [string, (string | number)[]][] => Object.entries(notes).filter(([name]) => /^arm\d+$/.test(name));
export const armsOf = (notes: Notes): Arm[] => armsIn(notes).map(([, [x, y, off, at, thick]]) => ({ x, y, off, at, thick }) as Arm);
/** The letters for an arm's outline, its color and the shine on it. */
export const skin = (notes: Notes): string[] => (notes.skin ?? []).map(String);
