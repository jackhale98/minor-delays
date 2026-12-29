import type { Report } from '../rules/report.ts';
import type { Store } from '../trains/timetable-store.ts';

const KEY = 'minor-delays.reports', WHERE = '../api/reports';
/** How many to hold on to while there's no signal. The oldest go first. */
const MOST = 20;
interface Waiting { id: string; report: Report }

/** Sends a report of each finished trip, for balancing. One that can't get through waits on the device for the next time. */
export class Reports {
	#sending = false;
	readonly #store: Store;
	constructor(store: Store) { this.#store = store; }

	get #waiting(): Waiting[] { try { const kept: unknown = JSON.parse(this.#store.getItem(KEY) ?? '[]'); return Array.isArray(kept) ? kept : []; } catch { return []; } }
	#keep(all: Waiting[]): void { try { this.#store.setItem(KEY, JSON.stringify(all.slice(-MOST))); } catch { /* no room, so it's lost */ } }

	add(report: Report): void { this.#keep([...this.#waiting, { id: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''), report }]); void this.send(); }
	/** Lets go of any that haven't been sent. */
	forget(): void { if (this.#waiting.length) this.#keep([]); }
	async send(): Promise<void> {
		if (this.#sending) return;
		this.#sending = true;
		try {
			for (let next = this.#waiting[0]; next; next = this.#waiting[0]) {
				const { id } = next, { ok, status } = await fetch(WHERE, { method: 'POST', body: JSON.stringify(next), keepalive: true, signal: AbortSignal.timeout(10000) });
				// Too many at once, or the server's trouble: later. Anything else it won't take, it never will.
				if (!ok && (status === 429 || status >= 500)) return;
				this.#keep(this.#waiting.filter((w) => w.id !== id));
			}
		} catch { /* no signal */ } finally { this.#sending = false; }
	}
}
