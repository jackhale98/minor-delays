import type { BoardRow } from '../trains/types.ts';

/** How long one car takes to come in and leave, in seconds, and how far off screen it starts. A longer train brakes just as hard, so it takes longer. */
const COMING = 3, WAITS = 20, GOING = 2.2, AWAY = 640;
/** No train takes longer than this to come in, in milliseconds. */
const SOON = 1e4;
/** How long the doors take to slide. */
const SLIDES = 0.4;
/** One from the timetable and one from the feed this close together, in milliseconds, are the same train. */
const TWIN = 9e4;

/** Whether these are one train under two names. `at` is when the first one is here. */
export const twins = (a: BoardRow, at: number | undefined, b: BoardRow): boolean => at !== undefined && a.direction === b.direction && a.live !== b.live && Math.abs(at - b.at) < TWIN;

/**
 * The trains at a platform. Give it the board and the platform's own time, and it brings in each train when it's really due. It only
 * goes by those, so a menu that holds the platform's time holds the trains too.
 */
export class PlatformTrains {
	/** The train coming in, standing here or leaving. */
	row: BoardRow | null = null;
	#stage: 'coming' | 'open' | 'going' = 'coming';
	#left = 0;
	/** How far the train has to go in this stage, and how long that takes. */
	#far = AWAY; #time = COMING;
	/** `reach` is how much of a train is ahead of the car you'd board and how much behind it, in game pixels. */
	constructor(readonly reach: (row: BoardRow) => { ahead: number; behind: number } = () => ({ ahead: 0, behind: 0 })) {}
	/** How long a train takes to come in, in seconds. */
	takes(row: BoardRow): number { return COMING * Math.sqrt((AWAY + this.reach(row).ahead) / AWAY); }
	/** And to leave. */
	#goes(row: BoardRow): number { return GOING * Math.sqrt((AWAY + this.reach(row).behind) / AWAY); }
	/** The trains that have been, and when each was due. */
	#done = new Map<string, number>();
	/** The last train each way, to know it again when the feed comes back and gives it another name. */
	#last: BoardRow[] = [];
	/** Trains that are due while another is at the platform. They're held outside until it's gone. */
	waiting: BoardRow[] = [];

	/** Whether a train has already been, or is here now. The feed can still move its time after that. */
	came(r: BoardRow): boolean {
		const last = this.#last[r.direction];
		return this.#done.has(r.trip) || (!!last && twins(last, last.at, r));
	}
	/** Moves everything on. Returns what just happened, for the sound and the message. A train that's `idle` doesn't go anywhere from here any more: one that's in shuts its doors and leaves, one that's coming in never opens them, and it isn't held outside. */
	step(dt: number, now: number, rows: BoardRow[], idle: (row: BoardRow) => boolean = () => false): 'coming' | 'open' | 'closing' | 'passes' | null {
		for (const r of rows) {
			// They're in order, so once one is far off the rest are too.
			if (r.at - now > SOON) break;
			if (r.at - now > (this.takes(r) + 0.2) * 1e3) continue;
			if (!this.came(r)) { this.#done.set(r.trip, r.at); this.#last[r.direction] = r; this.waiting.push(r); }
		}
		this.waiting = this.waiting.filter((r) => !idle(r));
		const done = !!this.row && idle(this.row);
		if (done && this.open) this.#left = 0;
		if (!this.row) {
			this.row = this.waiting.shift() ?? null;
			if (!this.row) return null;
			this.#stage = 'coming';
			this.#far = AWAY + this.reach(this.row).ahead;
			this.#left = this.#time = this.takes(this.row);
			return 'coming';
		}
		if ((this.#left -= dt) > 0) return null;
		if (this.#stage === 'coming' && !done) { this.#stage = 'open'; this.#left = WAITS; return 'open'; }
		if (this.#stage !== 'going') { const was = this.#stage; this.#stage = 'going'; this.#far = AWAY + this.reach(this.row).behind; this.#left = this.#time = this.#goes(this.row); return was === 'open' ? 'closing' : 'passes'; }
		this.row = null;
		return null;
	}
	/** Whether one's here, or held outside. */
	get busy(): boolean { return !!this.row || this.waiting.length > 0; }
	/** Whatever was here, or held outside, left while nobody was looking. */
	left(): void { this.row = null; this.waiting = []; }
	/** The platform's time has gone back to `now`, after a skip. Trains that came since then haven't yet. */
	forget(now: number): void {
		for (const [trip, at] of this.#done) if (at > now) this.#done.delete(trip);
		this.#last.forEach((r, way) => { if (r.at > now) delete this.#last[way]; });
	}
	get coming(): boolean { return !!this.row && this.#stage === 'coming'; }
	get open(): boolean { return !!this.row && this.#stage === 'open'; }
	/** Seconds until the next train's doors open, 0 while one's are, or null with nothing due. */
	opens(now: number, rows: BoardRow[]): number | null {
		if (this.open) return 0;
		if (this.coming) return this.#left;
		const next = this.waiting.length ? 0 : Math.min(...rows.filter((r) => !this.came(r)).map((r) => (r.at - now) / 1e3 - COMING - 0.2));
		return Number.isFinite(next) ? Math.max(0, next, this.row ? this.#left : 0) + COMING : null;
	}
	/** Seconds until one train's doors open: the one that's coming in, one held outside until the platform's clear, or one that isn't here yet. 0 once they have. */
	until(r: BoardRow, now: number): number {
		const { row, waiting } = this, held = waiting.indexOf(r);
		if (r === row) return this.coming ? this.#left : 0;
		if (held < 0) return (r.at - now) / 1e3;
		const clear = row ? this.#left + (this.coming ? WAITS : 0) + (this.coming || this.open ? this.#goes(row) : 0) : 0;
		return waiting.slice(0, held).reduce((sum, w) => sum + this.takes(w) + WAITS + this.#goes(w), clear) + this.takes(r);
	}
	/** Seconds until the doors close, once they're open. */
	get closes(): number { return this.open ? this.#left : Infinity; }
	/** Where to draw it. Trains slow down as they come in and speed up as they go. */
	get here(): { x: number; open: boolean; doors: number } | null {
		if (!this.row) return null;
		const way = this.row.direction ? 1 : -1;
		const gone = Math.max(0, this.#left);
		if (this.#stage === 'coming') return { x: -way * this.#far * (gone / this.#time) ** 2, open: false, doors: 0 };
		if (this.#stage === 'open') return { x: 0, open: true, doors: Math.min(1, (WAITS - gone) / SLIDES, gone / SLIDES) };
		return { x: way * this.#far * (1 - gone / this.#time) ** 2, open: false, doors: 0 };
	}
}
