import type { Line } from '../content/types.ts';
import { MbtaFeed } from '../trains/mbta.ts';
import type { Heard } from './sign.ts';

/** What the MBTA says about the line. It's asked once, however long the page stays open: people on the same Wi-Fi share what it'll answer, and the game needs some of that. */
export class Asked {
	/** The answer, or null until there is one, which may be never. */
	heard: Heard | null = null;
	/** Done when it's answered, or it's clear that it won't. */
	readonly ready: Promise<void>;
	constructor(line: Line, feed = new MbtaFeed(), clock: () => number = Date.now) {
		this.ready = feed.whole([line]).then(([all]) => { this.heard = { at: clock(), ...all! }; }, () => {});
	}
}
