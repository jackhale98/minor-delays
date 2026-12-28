import type { TrainHere } from '../drawing/scene.ts';
import type { BoardRow } from '../trains/types.ts';

/** How long a train takes to come in, in seconds. */
export const COMING = 3;
/** How long it waits and takes to leave, in seconds, and how far off screen it starts. */
const WAITS = 20, GOING = 2.2, AWAY = 640;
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
	#done = new Set<string>();
	/** The last train each way, to know it again when the feed comes back and gives it another name. */
	#last: BoardRow[] = [];
	/** Trains that are due while another is at the platform. They're held outside until it's gone. */
	waiting: BoardRow[] = [];

	/** Whether a train has already been, or is here now. The feed can still move its time after that. */
	came(r: BoardRow): boolean {
		const last = this.#last[r.direction];
		return this.#done.has(r.trip) || (!!last && twins(last, last.at, r));
	}
	/** Moves everything on. Returns what just happened, for the sound and the message. */
	step(dt: number, now: number, rows: BoardRow[]): 'coming' | 'open' | 'closing' | null {
		for (const r of rows) {
			if (r.at - now > (COMING + 0.2) * 1e3) break;
			if (!this.came(r)) { this.#done.add(r.trip); this.#last[r.direction] = r; this.waiting.push(r); }
		}
		if (!this.row) {
			this.row = this.waiting.shift() ?? null;
			if (!this.row) return null;
			this.#stage = 'coming';
			this.#left = COMING;
			return 'coming';
		}
		if ((this.#left -= dt) > 0) return null;
		if (this.#stage === 'coming') { this.#stage = 'open'; this.#left = WAITS; return 'open'; }
		if (this.#stage === 'open') { this.#stage = 'going'; this.#left = GOING; return 'closing'; }
		this.row = null;
		return null;
	}
	get coming(): boolean { return !!this.row && this.#stage === 'coming'; }
	get open(): boolean { return !!this.row && this.#stage === 'open'; }
	/** Seconds until the doors close, once they're open. */
	get closes(): number { return this.open ? this.#left : Infinity; }
	/** Where to draw it. Trains slow down as they come in and speed up as they go. */
	get here(): TrainHere | null {
		if (!this.row) return null;
		const way = this.row.direction ? 1 : -1;
		return this.#stage === 'coming' ? { x: -way * AWAY * (Math.max(0, this.#left) / COMING) ** 2, open: false }
			: this.#stage === 'open' ? { x: 0, open: true } : { x: way * AWAY * (1 - Math.max(0, this.#left) / GOING) ** 2, open: false };
	}
}
