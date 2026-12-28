import type { Store } from '../trains/timetable-store.ts';

/** What's kept on the device between shifts. It will move to the player's account, so it's plain data with a version. */
export interface Save {
	version: 1;
	/** The ids of the stations that are lit, for each line. */
	lit: Record<string, string[]>;
	weapon: string;
	/** Hints that have done their job. */
	seen: string[];
	quiet: boolean;
}
const KEY = 'minor-delays.save';
const fresh = (): Save => ({ version: 1, lit: {}, weapon: '', seen: [], quiet: false });

/** The device's storage. Some browsers block it, and then this one forgets everything when the page closes. */
export function deviceStore(): Store {
	try { localStorage.getItem(KEY); return localStorage; } catch {
		const kept = new Map<string, string>();
		return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
	}
}
/** Reads the save. Anything missing or damaged is replaced, never the lot. */
export function load(store: Pick<Store, 'getItem'>): Save {
	const save = fresh();
	try {
		const old = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Save> | null, words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
		if (!old || typeof old !== 'object') return save;
		if (old.lit && typeof old.lit === 'object') for (const [line, stations] of Object.entries(old.lit)) save.lit[line] = words(stations);
		if (typeof old.weapon === 'string') save.weapon = old.weapon;
		save.seen = words(old.seen);
		save.quiet = old.quiet === true;
	} catch { /* unreadable, so start again */ }
	return save;
}
export function keep(store: Store, save: Save): void { try { store.setItem(KEY, JSON.stringify(save)); } catch { /* no room, or not allowed: play on without */ } }
