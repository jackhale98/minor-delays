/** How long a train waits for someone with a menu open. */
export const HOLD = 12e4;

/**
 * The time on the platform. It's the real time, except that a menu holds the trains while it's open, so nobody misses one by
 * choosing an upgrade. Past two minutes they stop waiting, and the platform is back on real time. Once it's closed, whoever knows
 * the trains says how much of that can be made up without losing one.
 */
export class PlatformClock {
	#held = 0;
	#opened: number | null = null;

	/** How far behind the real time the platform is. */
	lag(real: number): number {
		const open = this.#opened === null ? 0 : real - this.#opened;
		return open > HOLD ? 0 : Math.min(HOLD, this.#held + open);
	}
	time(real: number): number { return real - this.lag(real); }
	/** Whether a menu is holding the trains right now. */
	holding(real: number): boolean { return this.#opened !== null && real - this.#opened <= HOLD; }
	open(real: number): void { this.#opened ??= real; }
	close(real: number): void {
		if (this.#opened === null) return;
		this.#held = this.lag(real);
		this.#opened = null;
	}
	/** Makes up some of the time a menu held. */
	give(ms: number): void { if (this.#opened === null) this.#held = Math.max(0, this.#held - ms); }
	/** Once aboard, or on a new platform, nothing is being held. */
	reset(): void { this.#held = 0; this.#opened = null; }
}
