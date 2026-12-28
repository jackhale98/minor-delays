import type { Happened } from '../rules/state.ts';

// Stand-in sounds from the feel test, made as they're needed. The real ones come in the Look stage.

export type Sound = Happened['type'] | 'doors' | 'choose' | 'win';

export class Sounds {
	quiet = false;
	#out: AudioContext | null = null;
	#last = new Map<Sound, number>();

	/** Phones only allow sound after a touch, so call this from one. */
	wake(): void { try { this.#out ??= new AudioContext(); void this.#out.resume(); } catch { /* no sound, then */ } }

	#tone(from: number, to: number, lasts: number, type: OscillatorType = 'square', loud = 0.05, after = 0): void {
		const out = this.#out!, o = out.createOscillator(), g = out.createGain(), at = out.currentTime + after;
		o.type = type;
		o.frequency.setValueAtTime(from, at);
		o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + lasts);
		g.gain.setValueAtTime(loud, at);
		g.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
		o.connect(g).connect(out.destination);
		o.start(at);
		o.stop(at + lasts);
	}
	#zap(n: number): void { for (let i = 0; i < n; i++) this.#tone(900 + Math.random() * 900, 90, 0.07, 'sawtooth', 0.03, i * 0.022); }
	#notes(...notes: number[]): void { notes.forEach((f, i) => this.#tone(f, f, 0.16, 'square', 0.05, i * 0.11)); }

	readonly #make: Partial<Record<Sound, () => void>> = {
		shoot: () => this.#tone(520 + Math.random() * 90, 120, 0.07, 'square', 0.04),
		volley: () => this.#tone(620 + Math.random() * 120, 130, 0.06, 'square', 0.045),
		hit: () => this.#tone(330, 140, 0.05, 'square', 0.02),
		die: () => this.#tone(260, 50, 0.12, 'triangle', 0.09),
		slam: () => this.#tone(120, 35, 0.18, 'triangle', 0.14),
		arc: () => this.#zap(2),
		current: () => this.#zap(5),
		wire: () => this.#zap(8),
		break: () => { this.#tone(190, 45, 0.16, 'square', 0.07); this.#tone(90, 30, 0.2, 'triangle', 0.1); },
		special: () => { this.#tone(700, 90, 0.3, 'square', 0.06); this.#tone(180, 40, 0.3, 'triangle', 0.1); },
		dash: () => this.#tone(240, 520, 0.1, 'triangle', 0.05),
		bait: () => this.#tone(500, 900, 0.12, 'triangle', 0.05),
		blast: () => this.#tone(140, 25, 0.5, 'sawtooth', 0.12),
		full: () => this.#tone(660, 990, 0.12, 'triangle', 0.05),
		hurt: () => this.#tone(180, 40, 0.3, 'sawtooth', 0.1),
		heal: () => this.#notes(520, 780),
		down: () => this.#tone(300, 40, 0.8, 'triangle', 0.13),
		warning: () => { for (const t of [0, 0.22, 0.44]) this.#tone(880, 870, 0.12, 'square', 0.04, t); },
		brake: () => this.#tone(1300, 500, 0.55, 'sawtooth', 0.045),
		doors: () => this.#notes(660, 520),
		choose: () => this.#notes(520, 660),
		win: () => this.#notes(390, 520, 660, 780)
	};
	play(sound: Sound): void {
		const out = this.#out, make = this.#make[sound];
		if (!make || !out || this.quiet || out.state !== 'running') return;
		if (out.currentTime - (this.#last.get(sound) ?? -1) < 0.035) return;
		this.#last.set(sound, out.currentTime);
		make();
	}
}
