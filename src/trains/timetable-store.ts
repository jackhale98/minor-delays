import { checkTimetable } from '../content/check.ts';
import type { Line, Timetable } from '../content/types.ts';

const WEEK = 7 * 864e5;
/** Local storage, or anything that works like it. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Saved { fetched: number; timetable: Timetable }

/**
 * Keeps a line's timetable on the player's device and fetches a new one once a week, when the game is opened. The site rebuilds
 * the file every week. Whatever goes wrong, there's always a timetable: the saved one, or the one the game came with.
 */
export class TimetableStore {
	#fetched: Timetable | null = null;
	/** Worked out once, because reading and checking the saved one takes longer than a frame. */
	#best: Timetable | null = null;
	constructor(private line: Line, private bundled: Timetable, private store: Store, private fetcher: typeof fetch = (...args) => fetch(...args), private base = '') {}

	get #key() { return `minor-delays.timetable.${this.line.id}`; }

	#saved(): Saved | null {
		try {
			const saved = JSON.parse(this.store.getItem(this.#key) ?? 'null') as Saved | null;
			return saved && Number.isFinite(saved.fetched) && !checkTimetable(this.line, saved.timetable).length ? saved : null;
		} catch { return null; }
	}

	/** The best timetable on the device, straight away. A newer one that came with an update to the game wins. */
	current(): Timetable {
		return this.#best ??= [this.#saved()?.timetable, this.#fetched].reduce<Timetable>((best, t) => (t && t.from >= best.from ? t : best), this.bundled);
	}

	/** Fetches a new one if the saved one is a week old, or the dates it covers are running out. Resolves to the one to use. */
	async refresh(now: number): Promise<Timetable> {
		const saved = this.#saved();
		if (saved && now >= saved.fetched && now - saved.fetched < WEEK && Date.parse(saved.timetable.to) > now) return this.current();
		try {
			const reply = await this.fetcher(`${this.base}timetables/${this.line.id}.json`, { signal: AbortSignal.timeout(8000), cache: 'no-cache' });
			if (!reply.ok) return this.current();
			const timetable = await reply.json() as Timetable;
			// The site falls back on an older file if it can't reach the MBTA. Never swap a newer one for that.
			if (checkTimetable(this.line, timetable).length || timetable.from < this.current().from) return this.current();
			this.#fetched = timetable;
			this.#best = null;
			this.store.setItem(this.#key, JSON.stringify({ fetched: now, timetable } satisfies Saved));
		} catch { /* no connection, or no room to save: carry on with what there is */ }
		return this.current();
	}
}
