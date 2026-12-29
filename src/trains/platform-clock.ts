/** How long a train waits for someone with a menu open. */
export const HOLD = 12e4;

/**
 * The time on the platform. It's the real time, except that a menu holds the trains while it's open, so nobody misses one by
 * choosing an upgrade. Past two minutes they stop waiting, and the platform is back on real time. It's also back once whatever was
 * held has gone, which is for whoever knows the trains to say.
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
	/** Once aboard, or on a new platform, or with nothing due, nothing is being held. */
	reset(): void { this.#held = 0; this.#opened = null; }
}
