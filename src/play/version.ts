/** How often to look, in milliseconds. */
const EVERY = 10 * 6e4;
const KEY = 'minor-delays.reloaded';

/** The version a page was built as, which the build writes at the top of it. Null for any other page, such as a hotel's sign-in. */
const versionOf = (page: string): string | null => /<meta name="version" content="(\w+)"/.exec(page)?.[1] ?? null;

/** Whether the site has a newer game than the one that's running. */
export class Version {
	readonly #running = document.querySelector<HTMLMetaElement>('meta[name=version]')?.content ?? 'dev';
	#latest: string | null = null;
	#looked = -Infinity;
	#later = false;
	/** The one it last reloaded for. If that's still not what's running, asking again straight away would only go round in circles. */
	#tried: string | null = null;
	constructor() { try { this.#tried = sessionStorage.getItem(KEY); } catch { /* storage is blocked */ } }

	/** Whether to ask. */
	get newer(): boolean { return !this.#later && this.#latest !== null && this.#latest !== this.#running && this.#latest !== this.#tried; }
	/** Asks the site for this same page, at most once in ten minutes. `reload` puts the answer in the phone's cache, so reloading really gets it. */
	async look(now: number): Promise<void> {
		if (this.#running === 'dev' || now - this.#looked < EVERY) return;
		this.#looked = now;
		// Without an answer there's nothing to reload from, whatever it said last time.
		this.#latest = null;
		try {
			const page = await fetch(location.href, { cache: 'reload', signal: AbortSignal.timeout(8000) });
			this.#latest = versionOf(await page.text());
		} catch { /* no connection */ }
	}
	/** Not now. It can ask again once the game's been away and come back. */
	later(): void { this.#later = true; }
	returned(): void { this.#later = false; this.#tried = null; }
	/** Whether the page is there right now. With no signal, a reload would leave an iPhone's Home Screen app with nothing on it and no way back. */
	async ready(now: number): Promise<boolean> {
		this.#looked = -Infinity;
		await this.look(now);
		return this.#latest !== null;
	}
	reload(): void {
		try { sessionStorage.setItem(KEY, this.#latest!); } catch { /* storage is blocked */ }
		location.reload();
	}
}
