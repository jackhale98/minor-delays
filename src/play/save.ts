import type { Purse } from '../rules/finds.ts';
import type { Camp } from '../rules/state.ts';
import type { Store } from '../trains/timetable-store.ts';
import type { Wait } from './switches.ts';

/** What's kept on the device between shifts. It will move to the player's account, so it's plain data with a version. */
export interface Save {
	version: 2;
	/** The ids of the stations that are lit. One that's on two lines is lit on both. */
	lit: string[];
	weapon: string;
	/** Hints that have done their job. */
	seen: string[];
	quiet: boolean;
	/** Whether to send a report of each trip. Off to begin with for anyone whose browser says not to. */
	reports: boolean;
	/** The trip you're on, as it was at the last lit platform. */
	camp: Camp | null;
	/** The stations whose page she's found and read. They're on the shelf at home. */
	read: string[];
	/** What she's brought back to live with. */
	has: string[];
	/** The pieces of home she's put up, or null in a save from when they were all there to begin with. They're home's and not the station's, so they come along if it moves. */
	built: string[] | null;
	/** Every piece of home there was when this was kept, or null in a save from when only the first room had any. One that's new since is up already in a room she'd brought things back to. */
	knew: string[] | null;
	/** The rooms at home she's taken back, besides the first, which is hers once home is lit. The passages to them are in `opened`. */
	won: string[];
	/** The room at home she was last in, unless it's the first. */
	room?: string;
	/** The days she's ridden with something that isn't home yet, such as 2026-12-28. */
	met: Record<string, string[]>;
	/** The tools she has, the one she brings along, and the doors she's opened beyond the stations. Nothing ever takes these away. */
	tools: string[]; tool: string | null; opened: string[];
	purse: Purse;
	/** What she's bought, by its id, or null in a save from before anything was sold. Kept beside the purse, so nothing's ever paid for and lost. */
	owns: string[] | null;
	/** How many trains she's seen in clean in a row at the switchboard, and the most ever, for each line she's played on. */
	rows?: Record<string, { now: number; best: number }>;
	/** What she's won and picked at the switchboard on the wait she's on. */
	wait?: Wait;
	/** Waits she can still skip, or null in a new game. */
	skips: number | null;
	/** The real alerts she's been told about, by their ids, and the ones she's sorted out, each with its station's after it. The MBTA posts the same one again after a weekend, so they're never forgotten. */
	alerts: { told: string[]; fixed: string[] };
}
const KEY = 'minor-delays.save';
/** Where the ?test page keeps its own, so it never touches the real one. */
export const TRY = `${KEY}.try`;
const fresh = (): Save => ({ version: 2, lit: [], weapon: '', seen: [], quiet: false, reports: !(globalThis.navigator as { globalPrivacyControl?: boolean } | undefined)?.globalPrivacyControl, camp: null, read: [], has: [], built: null, knew: null, won: [], met: {}, tools: [], tool: null, opened: [], purse: { cents: 0, tickets: {} }, owns: null, skips: null, alerts: { told: [], fixed: [] } });

/** What a new game starts with. How somebody likes the game set up isn't part of what they've done in it. */
export const anew = ({ quiet, reports }: Save): Save => ({ ...fresh(), quiet, reports });

/** The device's storage. Some browsers block it, and then this one forgets everything when the page closes. */
export function deviceStore(): Store { try { localStorage.getItem(`${KEY}.test`); return localStorage; } catch { return forgets(); } }
/** One that's gone when the page is. */
export function forgets(): Store {
	const kept = new Map<string, string>();
	return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
}
/** A wait from a save, or nothing if it's damaged. Losing one costs little, and half of one could do anything. */
function waited(v: unknown): Wait | undefined {
	const { at, line, way, by, when, paid, board, numbers } = (v ?? {}) as Partial<Wait>, { picks, offers, met, jobs, heat, turned, trains } = (board ?? {}) as Partial<Wait['board']>, words = (all: unknown): all is string[] => Array.isArray(all) && all.every((x) => typeof x === 'string'), count = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
	if (typeof at !== 'string' || !words(picks) || !words(offers) || !words(met) || ![when, paid, jobs, heat, turned].every(count) || !trains || typeof trains !== 'object' || !Object.values(trains).every((t) => count(t?.now) && count(t?.was))) return undefined;
	return { at, ...(typeof line === 'string' && { line }), ...((way === 0 || way === 1) && { way, ...(typeof by === 'string' && { by }) }), when: when!, paid: paid!, numbers: Object.fromEntries(Object.entries(numbers ?? {}).filter(([, n]) => typeof n === 'string')), board: { picks, offers, met, jobs: jobs!, heat: heat!, turned: turned!, trains } };
}
/** Reads the save. Anything missing or damaged is replaced, never the lot. */
export function load(store: Pick<Store, 'getItem'>, key = KEY): Save { try { return from(store.getItem(key)); } catch { return fresh(); } }
function from(text: string | null): Save {
	const save = fresh();
	try {
		const old = JSON.parse(text ?? 'null') as Partial<Omit<Save, 'lit'>> & { lit?: unknown } | null, words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
		if (!old || typeof old !== 'object') return save;
		// Version 1 kept a list for each line.
		save.lit = [...new Set(old.lit && typeof old.lit === 'object' && !Array.isArray(old.lit) ? Object.values(old.lit).flatMap(words) : words(old.lit))];
		if (typeof old.weapon === 'string') save.weapon = old.weapon;
		save.seen = words(old.seen);
		save.read = [...new Set(words(old.read))];
		save.has = [...new Set(words(old.has))];
		if (Array.isArray(old.built)) save.built = [...new Set(words(old.built))];
		if (Array.isArray(old.knew)) save.knew = [...new Set(words(old.knew))];
		save.won = [...new Set(words(old.won))];
		if (typeof old.room === 'string') save.room = old.room;
		if (old.met && typeof old.met === 'object') for (const [id, days] of Object.entries(old.met)) { const them = [...new Set(words(days))]; if (them.length) save.met[id] = them; }
		save.tools = [...new Set(words(old.tools))];
		save.opened = [...new Set(words(old.opened))];
		save.tool = save.tools.find((id) => id === old.tool) ?? null;
		save.quiet = old.quiet === true;
		if (typeof old.reports === 'boolean') save.reports = old.reports;
		const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
		if (whole(old.purse?.cents)) save.purse.cents = old.purse.cents;
		for (const [zone, n] of Object.entries(old.purse?.tickets ?? {})) if (whole(n)) save.purse.tickets[zone] = n;
		if (old.rows && typeof old.rows === 'object') for (const [line, r] of Object.entries(old.rows)) if (whole(r?.best)) (save.rows ??= {})[line] = { now: whole(r.now) ? Math.min(r.now, r.best) : 0, best: r.best };
		const wait = waited(old.wait);
		if (wait) save.wait = wait;
		if (Array.isArray(old.owns)) save.owns = [...new Set(words(old.owns))];
		if (Number.isSafeInteger(old.skips) && old.skips! >= 0) save.skips = old.skips!;
		save.alerts = { told: [...new Set(words(old.alerts?.told))], fixed: [...new Set(words(old.alerts?.fixed))] };
		// The rules look at it closely before they use it.
		if (old.camp && typeof old.camp === 'object') save.camp = old.camp;
	} catch { /* unreadable, so start again */ }
	return save;
}
function write(store: Store, key: string, text: string): boolean { try { store.setItem(key, text); return store === localStorage; } catch { return false; } }
/** Says whether it's still there once the page is closed. Without room, or permission, you play on without. */
export const keep = (store: Store, save: Save, key = KEY): boolean => write(store, key, JSON.stringify(save));
/** Leaves a note of whose drawings she'll need next time, for the page to read before the game's here (play/index.html). */
export function note(store: Store, lines: readonly string[]): void { const key = `${KEY.split('.')[0]}.on`, now = lines.join(' '); try { if (store.getItem(key) !== now) store.setItem(key, now); } catch { /* it only makes her wait */ } }
/** Whether anything can be kept here. It leaves the save alone, because the game may be open in another tab that's got further. */
export const canKeep = (store: Store): boolean => write(store, `${KEY}.test`, '');
/**
 * Everything she's done, out of a save as it's written. Which hints and alerts she's seen, and how she likes the sound, aren't part of it. Nor
 * is a round at the switchboard, which is over as soon as the wait is, and what it paid is in the purse. An older save says the same things
 * another way, so it's read first.
 */
function done(text: string | null): string { const { quiet: _, reports: __, seen: ___, wait: ____, alerts: { fixed }, ...rest } = from(text); return JSON.stringify([rest, fixed]); }
/**
 * The save, as one open page has it. The game can be open in two tabs, or a tab and the app, and an old one could write over what she's
 * done since in the other. So the last page she was on puts its mark beside the save. Any other one stops writing once there's more in
 * the save than it knows about, and catches up when she comes back to it.
 */
export class Tab {
	readonly #store: Store; readonly #key: string; readonly #mark: string;
	readonly #me = crypto.getRandomValues(new Uint32Array(2)).join();
	/** The save as this page last read or wrote it. */
	#last: string | null = null;
	/** One that's opened behind another hasn't been looked at yet, so it leaves no mark. */
	constructor(store: Store, key = KEY) { this.#store = store; this.#key = key; this.#mark = `${key}.open`; if (!document.hidden) this.#claim(); }
	#read(key: string): string | null { try { return this.#store.getItem(key); } catch { return null; } }
	#claim(): void { if (this.#read(this.#mark) !== this.#me) write(this.#store, this.#mark, this.#me); }
	get #behind(): boolean { const now = this.#read(this.#key); return now !== null && now !== this.#last && done(now) !== done(this.#last); }
	load(): Save { this.#last = this.#read(this.#key); return load(this.#store, this.#key); }
	/** Whether it's still there once the page is closed, or null if she's further on in another one. Then nothing's written. */
	keep(save: Save): boolean | null {
		if (this.#read(this.#mark) !== this.#me && this.#behind) return null;
		const there = keep(this.#store, save, this.#key);
		this.#last = this.#read(this.#key);
		return there;
	}
	/** She's on this page. Says whether she's got further in another since. */
	here(): boolean { this.#claim(); return this.#behind; }
	/** The save as another page has left it, if all that's changed since this one looked is how she likes the game and what she's been told. */
	liked(): Pick<Save, 'quiet' | 'reports' | 'seen' | 'alerts'> | null {
		const now = this.#read(this.#key);
		return now === null || now === this.#last || this.#behind ? null : this.load();
	}
}
