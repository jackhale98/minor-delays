import type { Art } from '../art/check.ts';
import { add } from '../art/index.ts';
import { unpack } from '../art/pack.ts';

/** How long to wait before asking again for one that didn't come, in milliseconds. It's longer each time, and the last is for as long as it takes. */
const AGAIN = [1500, 3000, 6000, 12e3, 24e3];
/** The least there is between two tries, in milliseconds, when she gets to the door of one. With nothing of it for that long, trying again means giving up on the last try. */
const PRESSED = 3000;
/** With nothing more of a file for this long, in milliseconds, it isn't coming. In a tunnel a phone can hang on to a dead connection for minutes. */
const STALLS = 15e3;
/** How long to read drawings for at a stretch, in milliseconds: when she's playing, so nothing she's doing stutters, and when she's waiting for them. */
const READS = { playing: 5, waiting: 80 };

/** One that's on its way: whether it's failed, and whether that's because it isn't up there. `asked` is when it last was, `heard` is when any of it last came, `waits` cuts short the wait for another try, if that's what it's doing, and `pressed` is whether she's asked for one since. */
interface Coming { failed: boolean; gone: boolean; asked: number; heard: number; pressed: boolean; stop: AbortController; waits: (() => void) | null }

/** The file isn't up there, so it's from a version that's gone, or one that's still going up. */
class Gone extends Error {}

/**
 * The drawings that are only for one line, which come when she's heading there. The game starts without them, and nothing of a line's can
 * be drawn until all of them are here. Whatever goes wrong on the way, it goes on trying. `later` says where each one is, and a line that
 * isn't in it is here from the start.
 */
export class Deliveries {
	readonly #art: Art; readonly #later: Record<string, string>;
	readonly #here = new Set<string>();
	readonly #coming = new Map<string, Coming>();
	/** Whether there's nothing she can do until they're here. */
	#waiting = false;
	constructor(art: Art, later: Record<string, string>) { this.#art = art; this.#later = later; }

	/** Every line that has any. */
	get all(): string[] { return Object.keys(this.#later); }
	/** Whether a line can be drawn. */
	has(line: string): boolean { return !Object.hasOwn(this.#later, line) || this.#here.has(line); }
	/** Whether it's asked for any of these and not got them. */
	failed(lines: readonly string[]): boolean { return lines.some((line) => this.#coming.get(line)?.failed); }
	/** Whether it's asking for any of these this moment, and not waiting to. */
	asks(lines: readonly string[]): boolean { return lines.some((line) => this.#coming.get(line)?.waits === null); }
	/** Whether any of what it's asking for isn't up there. */
	get gone(): boolean { return [...this.#coming.values()].some((c) => c.gone); }
	/** Gets some lines' drawings straight away, whatever else is on its way. `waiting` is whether there's nothing she can do until they're here. */
	want(lines: readonly string[], waiting = false): void {
		this.#waiting = waiting;
		for (const line of lines) if (!this.has(line) && !this.#coming.has(line)) void this.#get(line);
	}
	/** She's just got to where she needs these, so it doesn't wait out the rest of a long wait. */
	hurry(lines: readonly string[]): void { for (const line of lines) { const c = this.#coming.get(line); if (c && Date.now() - c.asked >= PRESSED) c.waits?.(); } }
	/** Gets the first of some that isn't here yet, if there's nothing else to do. On a connection somebody pays for, or a very slow one, it's left until she's on her way. */
	quietly(lines: readonly string[]): void {
		const { connection } = navigator as { connection?: { saveData?: boolean; effectiveType?: string } }, next = lines.find((line) => !this.has(line));
		if (next !== undefined && !this.#coming.size && !connection?.saveData && !/2g$/.test(connection?.effectiveType ?? '')) this.want([next]);
	}
	/** Asks now for whatever it was going to ask for again: she's pressed the button, or the phone's back in touch. One that's been asked for and gone quiet is given up on, once it's had a fair chance. */
	again(): void { for (const c of this.#coming.values()) if (c.waits) c.waits(); else c.pressed = true; }

	async #get(line: string): Promise<void> {
		const how: Coming = { failed: false, gone: false, asked: 0, heard: 0, pressed: false, stop: new AbortController(), waits: null };
		this.#coming.set(line, how);
		for (let tries = 0; ; tries++) {
			how.asked = how.heard = Date.now();
			how.pressed = false;
			const { signal } = how.stop = new AbortController();
			try {
				// A file's name changes with what's in it, so one the phone has kept will do, and needs no signal. Unless that's what was wrong with it.
				await this.#read(unpack(await ask(this.#later[line]!, tries ? 'reload' : 'force-cache', how)));
				this.#here.add(line);
				this.#coming.delete(line);
				return;
			} catch (e) { how.failed = true; how.gone = e instanceof Gone; }
			if (signal.reason !== PRESSED) await new Promise<void>((go) => { const wait = setTimeout(go, AGAIN[Math.min(tries, AGAIN.length - 1)]); how.waits = () => { clearTimeout(wait); go(); }; });
			how.waits = null;
		}
	}
	/** Adds a line's drawings to the rest, a little at a time. */
	async #read(files: Record<string, string>): Promise<void> {
		const reading = add(this.#art, files);
		for (let from = performance.now(); !reading.next().done;) if (performance.now() - from > READS[this.#waiting ? 'waiting' : 'playing']) { await new Promise((go) => setTimeout(go)); from = performance.now(); }
	}
}

/** All of a file, however long it takes, as long as it keeps coming. */
async function ask(url: string, cache: RequestCache, how: Coming): Promise<string> {
	const words = new TextDecoder(), { stop } = how, stalls = setInterval(() => { const quiet = Date.now() - how.heard; if (how.pressed && quiet >= PRESSED) stop.abort(PRESSED); else if (quiet >= STALLS) stop.abort(); }, 250);
	try {
		const reply = await fetch(url, { cache, signal: stop.signal });
		if (reply.status === 404 || reply.status === 410) throw new Gone(url);
		if (!reply.ok) throw new Error(`${url} answered ${reply.status}`);
		// It's read as it comes. All of it at the end would be long enough to see.
		const reader = reply.body!.getReader();
		let text = '';
		for (;;) {
			how.heard = Date.now();
			const { done, value } = await reader.read();
			if (done) return text + words.decode();
			text += words.decode(value, { stream: true });
		}
	} finally { clearInterval(stalls); }
}
