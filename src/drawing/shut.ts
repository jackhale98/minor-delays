import { clamp } from '../rules/hits.ts';
import type { Fight } from '../rules/state.ts';

// A fight can be on part of a room, with the rest of it closed off. Growth fills both ends. Once the lights come on it burns back, and there's
// the rest of the room. Nobody can go there until the fight's over, so all of this is only drawn.

/** Seconds after the lights start to come on: when the first of it goes, how far apart the rest are, and when the view starts to reach the ends and when it gets there. */
const BURNS = { from: 0.5, apart: 0.09, view: 0.8, done: 2.4 };
/** At an end she's just come in by it grows up behind her: when, in seconds, how far apart each bit is, and how near the end she has to be. */
const GROWS = { from: 0.25, apart: 0.1, near: 40 };
/** How far past the floor it stands, how far apart its rows are, and how dark it is behind it. */
const STANDS = { out: 9, rows: 20, dark: 0.92, deep: 26 };

export interface Clump { x: number; y: number; comes: number; goes: number; way: 'whole' | 'two'; /** A wall of the fight's own, if this is one, that isn't in the rest of the room. */ thing?: string }

/** What's closed off, on each side, and how much of it's still there. */
export class Shut {
	readonly clumps: Clump[] = []; #since = 0; #here = 0;
	constructor(readonly part: number, readonly rest: number, width: number, { top, bottom }: Pick<Fight, 'top' | 'bottom'>, by?: number, own: readonly { thing: string; x: number; y: number }[] = []) {
		for (const { thing, x, y } of own) this.clumps.push({ x, y, thing, comes: 0, goes: BURNS.from, way: 'whole' });
		for (const [there, at, way] of [[part > 0, -STANDS.out, -1], [rest > 0, width + STANDS.out, 1]] as const) if (there) for (let y = top + 14, i = 0; y < bottom + 4; y += STANDS.rows, i++) this.clumps.push({ x: at + way * (i % 2) * 7, y, comes: by !== undefined && Math.abs(by - at) < GROWS.near ? GROWS.from + i * GROWS.apart : 0, goes: BURNS.from + i * BURNS.apart, way: i % 2 ? 'two' : 'whole' });
	}
	/** Returns what goes this moment. */
	step(dt: number, over: boolean): Clump[] {
		this.#here += dt;
		if (!over) return [];
		const was = this.#since, now = this.#since += dt;
		return this.clumps.filter((c) => c.goes > was && c.goes <= now);
	}
	get left(): Clump[] { return this.clumps.filter((c) => c.goes > this.#since && c.comes <= this.#here); }
	/** From 0, when it's all closed off, to 1. */
	get open(): number { const t = clamp((this.#since - BURNS.view) / (BURNS.done - BURNS.view), 0, 1); return t * t * (3 - 2 * t); }
	/** The dark behind it, on each side: from where, how far, and how it gets there. */
	dark(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, width: number, cx: number, columns: number, high: [number, number]): void {
		const much = STANDS.dark * (1 - this.open);
		if (much < 0.02) return;
		for (const [there, from, to] of [[this.part > 0, -STANDS.out, cx - 1], [this.rest > 0, width + STANDS.out, cx + columns + 1]] as const) {
			if (!there || (to - from) * (from < 0 ? -1 : 1) <= 0) continue;
			const way = from < 0 ? -1 : 1, fade = g.createLinearGradient(from, 0, from + way * STANDS.deep, 0);
			fade.addColorStop(0, 'rgba(4,22,27,0)');
			fade.addColorStop(1, `rgba(4,22,27,${much})`);
			g.fillStyle = fade;
			g.fillRect(Math.min(from, to), high[0], Math.abs(to - from), high[1]);
		}
	}
}
