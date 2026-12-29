import type { Art } from '../art/check.ts';
import type { Doing, Part } from '../rules/parts.ts';
import type { Happened, Sim } from '../rules/state.ts';
import type { Canvas } from './paint.ts';
import type { Sprites } from './sprites.ts';

// What a room does of its own accord, on screen. Each part has a file in parts/ with the same name as its rules, and that's all it takes to
// be drawn.

export interface Pen { g: Canvas; art: Art; sprites: Sprites; /** Less movement, for people who ask their phone for that. */ calm: boolean }
/** How a part looks from when she's told of it until it's over, in the order the picture's put together. It only has the ones it needs. What says it's coming goes by its `soon`. */
export interface Drawing<D extends Doing = Doing> {
	happen?(h: Happened): void;
	/** On the next track, outside a car's windows: how many seconds it's been going by, less than nothing if it's going left. */
	beside?(here: D): number | null;
	/** Flat on the wall behind everybody, and flat on the floor. */
	wall?(s: Sim, here: D): void;
	floor?(s: Sim, here: D): void;
	/** Holes in the dark: a spot, and how far. */
	lights?(s: Sim, here: D): [number, number, number][];
	/** Over everything. */
	glow?(s: Sim, here: D): void;
}
export type Draw<D extends Doing> = (pen: Pen) => Drawing<D>;
const files = import.meta.glob<{ draw: Draw<Doing> }>('./parts/*.ts', { eager: true }), named = (part: Part) => files[`./parts/${part.do}.ts`]?.draw;

/** The parts of one room. */
export class Parts {
	/** One each, to remember what it needs to for as long as she's in here. */
	#all = new Map<Part, Drawing>();
	constructor(private pen: Pen) {}
	#of({ part }: Doing): Drawing { let made = this.#all.get(part); if (!made) this.#all.set(part, (made = named(part)?.(this.pen) ?? {})); return made; }
	#going({ fight }: Pick<Sim, 'fight'>): Doing[] { return fight.does.filter((h) => h.now); }

	happen(s: Pick<Sim, 'fight'>, h: Happened): void { for (const here of this.#going(s)) this.#of(here).happen?.(h); }
	beside(s: Pick<Sim, 'fight'>): number | null { for (const here of this.#going(s)) { const at = this.#of(here).beside?.(here); if (at !== undefined && at !== null) return at; } return null; }
	draw(what: 'wall' | 'floor' | 'glow', s: Sim): void { for (const here of this.#going(s)) this.#of(here)[what]?.(s, here); }
	lights(s: Sim): [number, number, number][] { return this.#going(s).flatMap((here) => this.#of(here).lights?.(s, here) ?? []); }
}
