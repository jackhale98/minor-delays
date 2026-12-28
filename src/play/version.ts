/** How often to look, in milliseconds. */
const EVERY = 10 * 6e4;
const KEY = 'minor-delays.reloaded';

/** The version a page was built as, which the build writes at the top of it. Null for any other page, such as a hotel's sign-in. */
const versionOf = (page: string): string | null => /<meta name="version" content="(\w+)"/.exec(page)?.[1] ?? null;

/** The script and the styles a page can't do without, as Vite writes them in it. */
const filesOf = (page: string): string[] => [...page.matchAll(/<script [^>]*src="([^"]+)"|<link rel="(?:stylesheet|modulepreload)"[^>]* href="([^"]+)"/g)].map(([, script, link]) => new URL((script ?? link)!, location.href).href);
/** Gets all of a file, or throws. `seconds` is how long to wait for it. */
async function get(url: string, cache: RequestCache, seconds: number): Promise<string> {
	const reply = await fetch(url, { cache, signal: AbortSignal.timeout(seconds * 1000) });
	if (!reply.ok) throw new Error(`${url} answered ${reply.status}`);
	return reply.text();
}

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
		// The one a reload didn't get is worth another try by now.
		if (Number.isFinite(this.#looked)) this.#tried = null;
		this.#looked = now;
		// Without an answer there's nothing to reload from, whatever it said last time.
		this.#latest = null;
		try { this.#latest = versionOf(await get(location.href, 'reload', 8)); } catch { /* no connection */ }
	}
	/** Not now. It can ask again once the game's been away and come back. */
	later(): void { this.#later = true; }
	returned(): void { this.#later = false; }
	/**
	 * Gets the new page and what it's made of, all of it, and says which version it is. Null if any of it didn't come: reloading then would
	 * leave an iPhone's Home Screen app with nothing on it and no way back.
	 */
	async fetch(): Promise<string | null> {
		try {
			const page = await get(location.href, 'reload', 8), files = filesOf(page);
			await Promise.all(files.map((file) => get(file, 'default', 20)));
			if (files.length) return versionOf(page);
		} catch { /* no connection */ }
		// It isn't there to be had, so there's nothing to ask about until the next look.
		this.#latest = null;
		return null;
	}
	/** Opens the page again from what's just been fetched. A real reload would ask the site first, and she'd be left on the old page for as long as that took. */
	reload(version: string): void {
		try { sessionStorage.setItem(KEY, version); } catch { /* storage is blocked */ }
		location.replace(location.pathname + location.search);
	}
}
