import type { Art } from '../art/check.ts';
import type { Doing, Part } from '../rules/parts.ts';
import type { Growth, Happened, Player, Sim } from '../rules/state.ts';
import type { Canvas } from './paint.ts';
import type { Look, Sprites } from './sprites.ts';

// What a room does of its own accord, on screen. Each part has a file in parts/ with the same name as its rules, and that's all it takes to
// be drawn.

export interface Pen {
	g: Canvas; art: Art; sprites: Sprites;
	/** Less movement, for people who ask their phone for that. */
	calm: boolean;
	/** What the sky's like now, for whatever comes in through a window: day, dusk or night. */
	hour: () => string;
	/** Whether there's a train on the track along the top of a platform, stopped or on its way in. */
	comes: () => boolean;
	/** The top row of what the screen shows. */
	top: () => number;
	/** Outlines whoever's behind a drawing whose foot is there. `thin` is its note for that, if it's something pale. */
	behind: (s: Sim, at: { x: number; y: number }, image: HTMLCanvasElement, thin?: number) => void;
	/** Something that always looks the same, painted the first time it's asked for and kept. */
	once: (part: Part, what: string, paint: () => HTMLCanvasElement) => HTMLCanvasElement;
}
/** Somewhere to keep those, for as long as the game's open. */
export function keeper(): Pen['once'] { const all = new WeakMap<Part, Record<string, HTMLCanvasElement>>(); return (part, what, paint) => { let kept = all.get(part); if (!kept) all.set(part, (kept = {})); return (kept[what] ??= paint()); }; }
/** How a part looks for as long as it's going, or from when she's told of it until it's over, in the order the picture's put together. It only has the ones it needs. What says it's coming goes by its `soon`. */
export interface Drawing<D extends Doing = Doing> {
	happen?(h: Happened): void;
	/** On the next track, outside a car's windows: how many seconds it's been going by, less than nothing if it's going left. */
	beside?(here: D): number | null;
	/** Past the holes in the back wall and the ends of the room, before the room itself. */
	past?(s: Sim, here: D): void;
	/** On the car's screens instead of the usual: which of their frames, and what's painted over it from its top left. */
	shows?(s: Sim, here: D): Shown | null;
	/** How a growth looks because of it, if it isn't as usual. */
	looks?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): Look | Held | null;
	/** What a nest's drawn as instead, and which side of it shows from here, by where it is. */
	stance?(s: Pick<Sim, 'fight' | 'content'>, here: D, at: { x: number; y: number }): Stance | null;
	/** How much of somebody's down in the floor because of it, as a share of how tall they are. */
	sunk?(s: Pick<Sim, 'fight' | 'content'>, here: D, who: Growth | Player): number;
	/** How much of how tall it is a growth still has, because something's been over it. */
	flat?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): number;
	/** Whether a nest has its door shut because of it. */
	shut?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): boolean;
	/** Whether it's off behind something, where the part draws it itself. */
	away?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): boolean;
	/** How much health it's about to lose, from what's landed on it and hasn't counted yet. It's outlined, and that much of its bar is white. */
	owes?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): number;
	/** Whether it keeps how much it has left to itself. */
	bare?(s: Pick<Sim, 'fight' | 'content'>, here: D, e: Growth): boolean;
	/** How far up somebody the water comes that the room has running over its floor, and its letters: the water, the light on it and the dark. */
	wades?(s: Pick<Sim, 'fight' | 'content'>, here: D, who: { x: number; y: number; nest?: boolean }): Wet | null;
	/** Whether it keeps its own colors when it's hit, because something else about it is what she has to see. */
	keeps?(s: Pick<Sim, 'fight'>, here: D, e: Growth): boolean;
	/** How far to one side a growth's shaken, this moment. */
	shakes?(s: Pick<Sim, 'fight'>, here: D, e: Growth): number;
	/** Flat on the wall behind everybody. Then what's set in the floor, with any water on top of it, and what's flat on the floor. */
	wall?(s: Sim, here: D): void;
	laid?(s: Sim, here: D): void;
	floor?(s: Sim, here: D): void;
	/** What stands on the floor with everybody else, and how far down the room its foot is. */
	stands?(s: Sim, here: D): [number, () => void][];
	/** Something on the wall that she has to be able to see: its top row. The picture never goes lower than that, and she puts her head back to look at it. */
	reads?(s: Sim, here: D): number | null;
	/** Holes in the dark: a spot, and how far. */
	lights?(s: Sim, here: D): [number, number, number][];
	/** Over everything. */
	glow?(s: Sim, here: D): void;
}
/** How it looks, and the frame it's stopped in, if it has one like that. */
export interface Held { look: Look; as: string }
/** The thing in art/things with the drawings, what goes in front of a frame's name for that side of it, and whether it's turned over. `away` is a side with no light in it. */
export interface Stance { thing: string; side: string; left: boolean; away: boolean }
export interface Wet { up: number; letters: string[] }
export interface Shown { frame?: string; paint?: (left: number, top: number) => void }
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
	shows(s: Sim): Shown | null { for (const here of this.#going(s)) { const on = this.#of(here).shows?.(s, here); if (on) return on; } return null; }
	looks(s: Pick<Sim, 'fight' | 'content'>, e: Growth): Look | Held | null { for (const here of this.#going(s)) { const how = this.#of(here).looks?.(s, here, e); if (how) return how; } return null; }
	stance(s: Pick<Sim, 'fight' | 'content'>, at: { x: number; y: number }): Stance | null { for (const here of this.#going(s)) { const how = this.#of(here).stance?.(s, here, at); if (how) return how; } return null; }
	sunk(s: Pick<Sim, 'fight' | 'content'>, who: Growth | Player): number { return Math.max(0, ...this.#going(s).map((here) => this.#of(here).sunk?.(s, here, who) ?? 0)); }
	flat(s: Pick<Sim, 'fight' | 'content'>, e: Growth): number { return Math.min(1, ...this.#going(s).map((here) => this.#of(here).flat?.(s, here, e) ?? 1)); }
	shut(s: Pick<Sim, 'fight' | 'content'>, e: Growth): boolean { return this.#going(s).some((here) => !!this.#of(here).shut?.(s, here, e)); }
	away(s: Pick<Sim, 'fight' | 'content'>, e: Growth): boolean { return this.#going(s).some((here) => !!this.#of(here).away?.(s, here, e)); }
	owes(s: Pick<Sim, 'fight' | 'content'>, e: Growth): number { return this.#going(s).reduce((sum, here) => sum + (this.#of(here).owes?.(s, here, e) ?? 0), 0); }
	bare(s: Pick<Sim, 'fight' | 'content'>, e: Growth): boolean { return this.#going(s).some((here) => !!this.#of(here).bare?.(s, here, e)); }
	wades(s: Pick<Sim, 'fight' | 'content'>, who: { x: number; y: number; nest?: boolean }): Wet | null { for (const here of this.#going(s)) { const wet = this.#of(here).wades?.(s, here, who); if (wet) return wet; } return null; }
	keeps(s: Pick<Sim, 'fight'>, e: Growth): boolean { return this.#going(s).some((here) => !!this.#of(here).keeps?.(s, here, e)); }
	shakes(s: Pick<Sim, 'fight'>, e: Growth): number { return this.#going(s).reduce((sum, here) => sum + (this.#of(here).shakes?.(s, here, e) ?? 0), 0); }
	/** Whether any of them draws on the floor, which is where they say what's about to land. */
	marks(s: Pick<Sim, 'fight'>): boolean { return this.#going(s).some((here) => !!this.#of(here).floor); }
	draw(what: 'past' | 'wall' | 'laid' | 'floor' | 'glow', s: Sim): void { for (const here of this.#going(s)) this.#of(here)[what]?.(s, here); }
	stands(s: Sim): [number, () => void][] { return this.#going(s).flatMap((here) => this.#of(here).stands?.(s, here) ?? []); }
	reads(s: Sim): number | null { for (const here of this.#going(s)) { const top = this.#of(here).reads?.(s, here); if (top !== undefined && top !== null) return top; } return null; }
	lights(s: Sim): [number, number, number][] { return this.#going(s).flatMap((here) => this.#of(here).lights?.(s, here) ?? []); }
}
