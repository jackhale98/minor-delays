/** Something a phone's sound can be asked to make. */
type Part = Record<string, unknown> & { to: Part[] };
/** A note as it was asked for: when, by whose clock, how loud the loudest bit is, and whether it comes out of the speaker. Then when it stops, and every time it's told to fade. */
export interface Started { at: number; asked: number; loudest: number; heard: boolean; ends: number; fades: { at: number; over: number }[] }

/** A phone's sound: its clock only goes while it's running, and a call can stop it. It writes down what it's asked to play. */
export class Phone {
	/** Every one there's been, and what goes wrong with them, if anything does. */
	static made: Phone[] = [];
	static breaks: string | null = null;
	state: 'suspended' | 'running' | 'interrupted' | 'closed' = 'suspended';
	/** Set when a phone stops the clock and doesn't say so. */
	stuck = false;
	/** How many times something has gone wrong. */
	broke = 0;
	/** The game's own beeps, and the band's notes. */
	beeps = 0; readonly notes: Started[] = [];
	#ran = 0; #from = 0;
	sampleRate = 24000;
	readonly destination: Part = { to: [] };
	constructor() { Phone.made.push(this); }
	get currentTime(): number { return this.#ran + (this.state === 'running' && !this.stuck ? (Date.now() - this.#from) / 1000 : 0); }
	#go(state: Phone['state']): Promise<void> { this.#ran = this.currentTime; this.#from = Date.now(); this.state = state; return Promise.resolve(); }
	resume() { return this.#go('running'); }
	suspend() { const s = this.#go('suspended'); this.stuck = false; return s; }
	close() { return this.#go('closed'); }
	call() { void this.#go('interrupted'); }
	#may(what: string): void { if (Phone.breaks === what) { this.broke++; throw new Error(`${what} went wrong`); } }
	#part(what: string, turns: string[]): Part {
		this.#may(what);
		const part: Part = { to: [], connect: (to: Part) => { part.to.push(to); return to; }, disconnect: () => { part.to.length = 0; } };
		for (const name of turns) {
			const fades: Started['fades'] = [];
			part[name] = { value: 0, fades, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(to: number, at: number, over: number) { if (!to) fades.push({ at, over }); }, cancelScheduledValues(at: number) { fades.splice(0, fades.length, ...fades.filter((f) => f.at < at)); } };
		}
		return part;
	}
	#heard(from: Part, seen = new Set<Part>()): boolean { if (from === this.destination) return true; if (seen.has(from)) return false; seen.add(from); return from.to.some((p) => this.#heard(p, seen)); }
	createGain() { return this.#part('createGain', ['gain']); }
	createDynamicsCompressor() { return this.#part('createDynamicsCompressor', ['threshold', 'knee', 'ratio', 'attack', 'release']); }
	createConvolver() { return this.#part('createConvolver', []); }
	createDelay() { return this.#part('createDelay', ['delayTime']); }
	createBiquadFilter() { return this.#part('createBiquadFilter', ['frequency']); }
	createStereoPanner() { return this.#part('createStereoPanner', ['pan']); }
	createOscillator() { return Object.assign(this.#part('createOscillator', ['frequency']), { start: () => { this.#may('start'); this.beeps++; }, stop() {} }); }
	createBuffer(sides: number, length: number, rate: number) {
		const x = Array.from({ length: sides }, () => new Float32Array(length));
		return { length, sampleRate: rate, duration: length / rate, getChannelData: (n: number) => x[n]!, copyToChannel: (from: Float32Array, n: number) => x[n]!.set(from) };
	}
	createBufferSource() {
		const part = this.#part('createBufferSource', ['playbackRate']);
		let note: Started | undefined;
		return Object.assign(part, { stop: (at: number) => { if (note) note.ends = at; }, start: (at: number) => { this.#may('start'); this.notes.push(note = { at, asked: this.currentTime, loudest: (part.buffer as ReturnType<Phone['createBuffer']>).getChannelData(0).reduce((a, v) => Math.max(a, Math.abs(v)), 0), heard: this.#heard(part), ends: Infinity, fades: (part.to[0]!.gain as { fades: Started['fades'] }).fades }); } });
	}
}
