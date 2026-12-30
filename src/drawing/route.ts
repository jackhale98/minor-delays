import { clamp } from '../rules/hits.ts';
import type { Run } from '../rules/state.ts';
import { ahead, trackOf } from '../rules/track.ts';

// Where everything is on a quiet ride. The rules only say how long it takes and that the stations are the same time apart. This puts
// their platforms along the track so that each one is outside while the rules say she's passing it. It knows nothing of the screen.

/** How fast the world goes by, in game pixels a second. */
export const PACE = 230;
/** Seconds to pull out, and to pull in. */
const [OUT, IN] = [1, 2];
/** It never stops harder than this, however late she asks. */
const BRAKES = 500;
/** Seconds from the middle of the last lit platform to the end of the ride, when it's going on into the dark, and the most of its last stretch that can be. */
const AFTER = 3.2, MOST = 0.62;
/** A platform is 460 long, unless the next one is too close. */
const HALF = { most: 230, least: 90, between: 140 };

export interface Platform { /** Which station, by its id. */ station: string; /** Its middle, from the middle of the one she left. */ x: number; half: number; lit: boolean; open: boolean }

/** Whether the train stops at the last station of this ride, as the rules see it. If not, it's going on into the dark. */
export function stopping(run: Run): boolean {
	const at = run.going.at(-1)!;
	return run.fight!.asked || run.homes.includes(at) || !ahead(trackOf(run), at, run.direction, run.train?.to).length;
}

export class Route {
	/** The one she left, then each one ahead. */
	readonly platforms: Platform[];
	/** What's in the air along the way, the station after the last one included, though it never gets there. */
	readonly outdoors: { station: string; x: number }[];
	/** From here on no lamp works, or null if the lights go on past the end. */
	readonly deadFrom: number | null;
	/** Whether the line goes in or out of the air at each of these. `open` is what it is past there. */
	readonly mouths: { x: number; open: boolean }[] = [];
	/** 1 if what's ahead comes from the right. */
	readonly way: 1 | -1;
	gone = 0; speed = 0;
	/** Seconds since the last light went by, and how long there was until the ride ends when it did. */
	dark: number | null = null; rest = 0;

	constructor(run: Run) {
		const { going, direction } = run, track = trackOf(run), { places } = track, fight = run.fight!, n = going.length, each = fight.length / n, on = !stopping(run);
		this.way = direction ? 1 : -1;
		const x = going.map((_, i) => PACE * ((i + 1) * each - (on && i === n - 1 ? Math.min(AFTER, each * MOST) : IN / 2) - OUT / 2)), all = [0, ...x];
		this.platforms = [run.at.station, ...going].map((station, i) => ({
			station, x: all[i]!, lit: run.lit.includes(station), open: places[station]!.open,
			half: Math.round(clamp((Math.min(...[all[i - 1], all[i + 1]].filter((v) => v !== undefined).map((v) => Math.abs(v - all[i]!))) - HALF.between) / 2, HALF.least, HALF.most))
		}));
		// A train that ends there still has more line past it.
		const last = this.platforms.at(-1)!, [after] = [run.train?.to, undefined].flatMap((to) => ahead(track, last.station, direction, to)), next = after === undefined ? undefined : places[after];
		this.outdoors = [...this.platforms, ...(next ? [{ station: after!, x: last.x + PACE * each, open: next.open }] : [])].filter((p) => p.open).map(({ station, x }) => ({ station, x }));
		this.deadFrom = on ? last.x + last.half : null;
		this.platforms.forEach((p, i) => {
			const after = this.platforms[i + 1];
			if (after ? after.open !== p.open : next && next.open !== p.open) this.mouths.push({ x: after ? (p.x + p.half + after.x - after.half) / 2 : p.x + p.half + 260, open: after ? after.open : next!.open });
		});
	}
	/** After each step of the rules. */
	step(run: Run, dt: number): void {
		const { left } = run.fight!, end = this.platforms[run.going.length]!, stops = stopping(run) && this.dark === null, to = end.x - this.gone;
		const want = !stops ? PACE : to > 0 ? Math.min(PACE, 2 * to / Math.max(left, dt)) : 0;
		this.speed += clamp(want - this.speed, -BRAKES * dt, PACE / OUT * dt);
		this.gone += this.speed * dt;
		if (this.dark !== null) this.dark += dt;
		else if (!stops && this.deadFrom !== null && this.gone >= this.deadFrom) { this.dark = 0; this.rest = left; }
	}
	/** Too far past the last lit platform to stop at it. */
	get late(): boolean { const last = this.platforms.at(-1)!; return this.deadFrom !== null && this.gone > last.x + last.half / 2; }
	/** The platform outside her window, or null. */
	get beside(): Platform | null { return this.platforms.find((p) => Math.abs(this.gone - p.x) < p.half) ?? null; }
	/** Whether it's in the air at a spot along the track. */
	openAt(x: number): boolean { let open = this.platforms[0]!.open; for (const m of this.mouths) if (x >= m.x) open = m.open; return open; }
}

/** With less time than this left when the lights stop, there isn't enough for them to go twice and come back. */
export const FULL = 1.9;
/** What the car's lights are doing, some seconds after the last lamp outside. They go twice and come back, then go for good, and never flash more than three times in a second. With less time than that they just go. */
export function power(dark: number | null, rest: number, calm = false): { /** 0 is on and 1 is off. */ off: number; /** Her own lamp. */ lamp: boolean; /** They know what's coming. */ hiding: boolean; /** What's in the glass behind them. */ seen: boolean } {
	if (dark === null) return { off: 0, lamp: false, hiding: false, seen: false };
	if (calm) return { off: Math.min(1, dark / 0.6), lamp: dark > 0.8, hiding: dark > 0.6, seen: false };
	if (rest < FULL) return { off: 1, lamp: dark > 0.3, hiding: true, seen: false };
	const on = (dark > 0.12 && dark < 0.6) || (dark > 0.76 && dark < 1.16);
	return { off: on ? 0 : dark < 1.16 ? 0.8 : 1, lamp: dark > 1.5, hiding: dark > 0.6, seen: dark > 0.76 && dark < 1.16 };
}
