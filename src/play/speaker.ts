import { type Mix, mix } from '../music/mix.ts';

/** How long it takes to fade out before it sleeps, in milliseconds. Stopping dead makes a click. */
const FADE = 60;

/** The way out for everything you can hear. It's asleep unless something's wanted, and asleep it costs a phone nothing. */
export class Speaker {
	context: AudioContext | null = null;
	mix: Mix | null = null;
	#gate: GainNode | null = null;
	#wanted = true;
	/** It wouldn't go together, so there's no sound. */
	#broken = false;
	/** Whether there's been a touch yet, even one while nothing was wanted. */
	#touched = false;
	#sleep: ReturnType<typeof setTimeout> | undefined;
	/** What its clock said at the last touch, and when that was. */
	#clock = { said: -1, at: 0 };

	get awake(): boolean { return this.#wanted && this.context?.state === 'running'; }

	/**
	 * Phones only allow sound after a touch, and a call or another app can stop it again at any time, so every touch comes here. The first
	 * one that finds sound wanted starts it.
	 */
	touch(): void {
		this.#touched = true;
		if (!this.#wanted || this.#broken) return;
		try {
			const context = this.context ?? this.#build(), now = performance.now(), stuck = context.state === 'running' && context.currentTime === this.#clock.said && now - this.#clock.at > 500;
			if (context.currentTime !== this.#clock.said) this.#clock = { said: context.currentTime, at: now };
			// After a call it can say it's running with its clock stopped. Sleeping and waking gets it going again.
			if (stuck) void context.suspend().then(() => (this.#wanted ? context.resume() : undefined)).catch(() => {});
			else if (context.state !== 'running') void context.resume().catch(() => {});
		} catch { /* no sound, then */ }
	}
	/** Puts it all together. Nobody gets to use any of it until it's all there. */
	#build(): AudioContext {
		const context = new AudioContext();
		try {
			const gate = context.createGain();
			gate.connect(context.destination);
			this.mix = mix(context, gate);
			this.#gate = gate;
			return (this.context = context);
		} catch (e) {
			this.#broken = true;
			void context.close().catch(() => {});
			throw e;
		}
	}
	/** Says whether there's anything to hear. Everything stops where it is, and goes on from there. */
	want(on: boolean): void {
		if (on === this.#wanted) return;
		this.#wanted = on;
		clearTimeout(this.#sleep);
		if (on && this.#touched) this.touch();
		const { context } = this;
		if (!context) return;
		this.#gate!.gain.cancelScheduledValues(context.currentTime);
		this.#gate!.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, FADE / 5e3);
		if (!on) this.#sleep = setTimeout(() => void context.suspend().catch(() => {}), FADE);
	}
}
