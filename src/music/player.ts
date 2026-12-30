import { type Beat, Conductor, type Lets, type Note, type Scene, type Where } from './conductor.ts';
import { from, rateOf, rings, struck } from './make.ts';
import { between, type Pitch, type Sounds, type Tune } from './read.ts';
import { LEAD, type Line, lineOf } from './sing.ts';

// Turns what the conductor says into sound. Every note is worked out once, off to the side, and kept, so playing one costs next to nothing.

/** Works out a note somewhere that isn't the page: a worker, usually. */
export type Maker = (sound: string, pitches: Pitch[], rate: number, seconds: number, line?: Line) => Promise<Float32Array> | Float32Array;
/** How far ahead to line notes up, in seconds. Long enough that a busy page never leaves a gap, short enough that a fight is heard. */
const AHEAD = 0.28;
/** The most notes that sound at once. Past this the quietest old one gives way. */
const VOICES = 22;
/** How long a blown or bowed note takes to stop, and how long one that rings is left to. */
const STOP = 0.07, RING = 0.35;

interface Voice { source: AudioBufferSourceNode; gain: GainNode; part: string; pitches: Pitch[]; ends: number; loud: number; from: number; long: boolean; gone?: boolean }
interface Bus { part: string; in: GainNode; send: GainNode }

/** The sound of a tiled room: a few early bounces, then a tail that loses its top as it goes. */
export function room(context: BaseAudioContext, seconds: number): AudioBuffer {
	const { sampleRate: rate } = context, long = Math.ceil(seconds * rate), out = context.createBuffer(2, long, rate);
	for (let side = 0; side < 2; side++) {
		const x = out.getChannelData(side);
		let s = 12345 + side * 777, low = 0;
		for (let i = 0; i < long; i++) {
			s = (s * 1103515245 + 12345) & 0x7fffffff;
			const t = i / rate, v = s / 0x3fffffff - 1, soft = 0.25 + 0.6 * Math.min(1, t / seconds * 1.6);
			low += (v - low) * (1 - soft);
			x[i] = low * Math.exp(-6.2 * t / seconds) * Math.min(1, t / 0.012);
		}
		for (const [at, loud] of [[0.011, 0.5], [0.017, -0.4], [0.026, 0.32], [0.037, -0.22]] as const) x[Math.round((at + side * 0.0023) * rate)]! += loud;
		// Nothing low in it. A long low tail only makes mud, and a phone can't play it.
		let a = 0; for (let i = 0; i < long; i++) { a += (x[i]! - a) * 0.035; x[i]! -= a; }
		let sum = 0; for (const v of x) sum += v * v;
		const even = 1 / Math.sqrt(sum); for (let i = 0; i < long; i++) x[i]! *= even;
	}
	return out;
}

export class Music {
	readonly #out: GainNode; readonly #duck: GainNode; readonly #room: ConvolverNode; readonly #wet: GainNode; readonly #echo: DelayNode; readonly #echoes: GainNode;
	readonly #buses = new Map<string, Bus>();
	readonly #made = new Map<string, { lasts: number; buffer?: AudioBuffer; done?: Promise<void> }>();
	/** Everything each tune can call for. Working it out takes a phone a moment, so it's done once. */
	readonly #all = new WeakMap<Tune, Map<string, Needed>>();
	#voices: Voice[] = [];
	#conductor: Conductor | null = null;
	#next = 0; #scene: Scene | null = null;
	/** When the last few beats start, and what's in them. The page that shows this off reads it. */
	readonly beats: (Beat & { at: number })[] = [];
	/** The most notes there have been at once, and how many had to give way or weren't ready. */
	readonly count = { most: 0, gaveWay: 0, missed: 0, notes: 0 };

	constructor(readonly context: BaseAudioContext, readonly sounds: Sounds, private readonly maker: Maker, to: AudioNode = context.destination) {
		this.#out = context.createGain(); this.#duck = context.createGain(); this.#room = context.createConvolver(); this.#wet = context.createGain(); this.#echo = context.createDelay(1); this.#echoes = context.createGain();
		this.#room.normalize = false;
		this.#room.buffer = room(context, 1.3);
		this.#wet.gain.value = 0.5; this.#echo.delayTime.value = 0.36; this.#echoes.gain.value = 0;
		const damp = context.createBiquadFilter(), back = context.createGain();
		damp.type = 'lowpass'; damp.frequency.value = 1900; back.gain.value = 0.46;
		this.#wet.connect(this.#room).connect(this.#duck);
		this.#wet.connect(this.#echoes).connect(this.#echo).connect(damp).connect(back).connect(this.#echo);
		damp.connect(this.#duck); damp.connect(this.#room);
		this.#duck.connect(this.#out).connect(to);
	}

	#key(sound: string, pitches: Pitch[], line?: Line): string { return `${sound} ${line ? JSON.stringify(line) : pitches.join(' ')}`; }
	/** Gets a note ready, or makes it again if something needs it to last longer. */
	#get({ sound, pitches, lasts, line }: Needed): Promise<void> {
		const key = this.#key(sound, pitches, line), known = this.#made.get(key);
		if (known && known.lasts >= lasts - 0.01) return known.done!;
		const mine: { lasts: number; buffer?: AudioBuffer; done?: Promise<void> } = { lasts, buffer: known?.buffer }, order = async () => {
			const rate = rateOf(this.sounds[sound], this.context.sampleRate), x = await this.maker(sound, pitches, rate, lasts + (rings(this.sounds[sound]) ? RING : STOP) * 2.5, line), buffer = this.context.createBuffer(1, x.length, rate);
			buffer.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
			mine.buffer = buffer;
			// If something has asked for a longer one since, this one will do until that's ready.
			const now = this.#made.get(key);
			if (now) now.buffer ??= buffer;
		};
		this.#made.set(key, mine);
		return (mine.done = order());
	}
	#needs(tune: Tune): Map<string, Needed> {
		let all = this.#all.get(tune);
		if (!all) this.#all.set(tune, all = new Map(needed(tune, this.sounds, Object.keys(tune.pieces)).map((n) => [this.#key(n.sound, n.pitches, n.line), n])));
		return all;
	}
	/** Gets every note a tune can play ready, or only what some of its pieces need, or whoever's in them by `upTo`. */
	async prepare(tune: Tune, pieces = Object.keys(tune.pieces), upTo?: number): Promise<void> {
		const all = this.#needs(tune);
		await Promise.all(needed(tune, this.sounds, pieces, upTo).map((n) => this.#get(all.get(this.#key(n.sound, n.pitches, n.line))!)));
	}
	/** How much memory the notes take, in bytes. */
	get memory(): number { let sum = 0; for (const { buffer } of this.#made.values()) sum += (buffer?.length ?? 0) * 4; return sum; }

	/** Starts a tune. */
	play(tune: Tune): void {
		this.#conductor = new Conductor(tune, this.sounds);
		this.#seat(tune);
	}
	#seat(tune: Tune): void { for (const [name, player] of Object.entries(tune.band)) for (const side of name === 'trains' ? [-player.side, player.side] : [player.side]) this.#bus(tune, name, side, player.room); }
	/** Carries on in another tune without missing a beat, if what's playing is in that one too. */
	learn(tune: Tune): boolean {
		if (!this.#conductor?.learn(tune)) return false;
		this.#seat(tune);
		return true;
	}
	/** Lets go of every note and player this tune has no use for, so a phone gets its memory back. */
	forget(): void {
		const { tune } = this.#conductor!, all = this.#needs(tune);
		for (const key of this.#made.keys()) if (!all.has(key)) this.#made.delete(key);
		for (const [key, { part, in: way }] of this.#buses) if (!tune.band[part]) { way.disconnect(); this.#buses.delete(key); }
	}
	#bus(tune: Tune, part: string, side: number, wet: number): Bus {
		const key = `${tune.notes.name ?? ''} ${part} ${side}`, known = this.#buses.get(key);
		if (known) return known;
		const pan = this.context.createStereoPanner(), bus = { part, in: this.context.createGain(), send: this.context.createGain() };
		pan.pan.value = side / 100; bus.send.gain.value = wet / 100;
		bus.in.connect(pan).connect(this.#duck);
		pan.connect(bus.send).connect(this.#wet);
		this.#buses.set(key, bus);
		return bus;
	}

	/** Tells it what's going on. It takes this in on the next beat, or if she's been waiting in the dark, right away. */
	tell(scene: Scene): void {
		const now = this.context.currentTime, soon = now + 0.06;
		this.#scene = scene;
		if (this.#next < now || !this.#conductor?.now(scene, soon)) return;
		for (const v of this.#voices) if (v.from >= soon) this.#drop(v, now);
		this.#next = soon;
	}
	/** Lets go of whatever's still being held, so one place doesn't hang over the next. A ringing note is left to ring, unless it's wrong for what's coming. */
	#settle(at: number, { over, keeps, chord }: Lets): void {
		for (const v of this.#voices) {
			if (v.from >= at || keeps?.includes(v.part)) continue;
			const wrong = !!chord?.length && v.pitches.some((p) => !chord.some((c) => (c - p) % 12 === 0)), takes = wrong ? Math.min(over, 0.1) : over;
			if ((v.long || wrong) && v.ends > at + takes) this.#end(v, at, takes);
		}
	}
	/** One that hasn't started never does. */
	#drop(v: Voice, at: number): void { try { v.source.stop(at); } catch { /* it had already gone */ } v.ends = at; }
	#end(v: Voice, at: number, over: number): void {
		// One that's already on its way out is left alone, or it would never get there.
		if (v.ends <= at + over * 2.5) return;
		v.gain.gain.cancelScheduledValues(at);
		v.gain.gain.setTargetAtTime(0, at, over / 3);
		v.source.stop(at + over * 2.5);
		v.ends = at + over * 2.5;
		// One that's being hurried off to make room doesn't count any more.
		v.gone = over < 0.03;
	}

	/** Lines up every beat that starts before `AHEAD` from now. Call it ten times a second or so, or with a time to work up to. */
	step(until = this.context.currentTime + AHEAD): void {
		const now = this.context.currentTime;
		if (!this.#conductor || !this.#scene) return;
		// After a stop, or if the page was held up for a long time, carry on from here and don't rush to catch up.
		if (this.#next < now) this.#next = now + 0.06;
		this.#voices = this.#voices.filter((v) => v.ends > now);
		while (this.#next < until) {
			const at = this.#next, beat = this.#conductor.beat(this.#scene, at);
			if (beat.lets) this.#settle(at, beat.lets);
			this.#wet.gain.setTargetAtTime(0.5 * beat.room, at, 0.1);
			this.#echoes.gain.setTargetAtTime(beat.echo, at, 0.1);
			for (const n of [...beat.notes].sort((a, b) => a.at - b.at)) this.#play(n);
			this.beats.push({ ...beat, at });
			if (this.beats.length > 12) this.beats.shift();
			this.#next = beat.until;
		}
	}
	#play(n: Note): void {
		const { context } = this, sound = this.sounds[n.sound], { pitches, up } = n.line ? { pitches: n.pitches, up: 0 } : from(sound, n.pitches), quicker = 2 ** (up / 12), buffer = this.#made.get(this.#key(n.sound, pitches, n.line))?.buffer, tune = this.#conductor!.tune, long = !rings(sound);
		this.count.notes++;
		if (!buffer) { this.count.missed++; void this.#get({ sound: n.sound, pitches, lasts: n.lasts * quicker, line: n.line }); return; }
		if (n.line) { this.#sing(n, buffer); return; }
		const going = this.#voices.filter((v) => v.ends > n.at && v.from <= n.at && !v.gone);
		// One player can't blow two notes at once, and a plucked note stops the last one on its string.
		if (n.part !== 'trains') for (const v of going) if (v.part === n.part && v.from < n.at - 0.001 && v.ends > n.at + 0.03) this.#end(v, n.at, long ? 0.03 : 0.12);
		if (going.length >= VOICES) {
			const quiet = going.filter((v) => v.from < n.at).sort((a, b) => a.loud - b.loud || a.from - b.from)[0];
			this.count.gaveWay++;
			if (!quiet || quiet.loud > n.loud) return;
			this.#end(quiet, n.at, 0.02);
		}
		// One that starts higher than it ends goes through its recording quicker.
		const { runs } = n, swift = quicker * (runs && runs.by > 0 ? 2 ** (runs.by / 24) : 1);
		const source = context.createBufferSource(), gain = context.createGain(), ends = Math.min(n.at + buffer.duration / swift, n.at + n.lasts + (long ? STOP : RING) * 2.5);
		source.buffer = buffer;
		gain.gain.setValueAtTime(n.loud, n.at);
		if (n.lasts < buffer.duration / swift - 0.02) gain.gain.setTargetAtTime(0, n.at + n.lasts * (long ? 0.96 : 1), (long ? STOP : RING) / 3);
		// One that slides down gets through its recording slower, so it can be stopped before the end of it, and has to be faded out by then.
		else if (n.slides.length || runs) gain.gain.setTargetAtTime(0, ends - 0.05, 0.01);
		let speed = quicker;
		source.playbackRate.value = speed;
		if (runs) { source.playbackRate.setValueAtTime(quicker * 2 ** (runs.by / 12), n.at); source.playbackRate.exponentialRampToValueAtTime(speed, Math.max(n.at + 0.01, runs.till)); }
		for (const s of n.slides) {
			const at = n.at + s.after - 0.05;
			source.playbackRate.setValueAtTime(speed, at);
			source.playbackRate.linearRampToValueAtTime(speed = quicker * 2 ** (s.by / 12), at + 0.09);
		}
		source.connect(gain).connect(this.#bus(tune, n.part, n.side, tune.band[n.part]?.room ?? 0).in);
		source.start(n.at);
		source.stop(ends);
		this.#voices.push({ source, gain, part: n.part, pitches: n.pitches, ends, loud: n.loud, from: n.at, long });
		this.count.most = Math.max(this.count.most, this.#voices.filter((v) => v.ends > n.at && v.from <= n.at && !v.gone).length);
	}

	/** A line that's sung is played as it was made. It starts a little early, so its first vowel lands on the beat and not its first consonant. */
	#sing(n: Note, buffer: AudioBuffer): void {
		const { context } = this, from = Math.max(context.currentTime, n.at - LEAD), missed = from - (n.at - LEAD), source = context.createBufferSource(), gain = context.createGain(), ends = from + buffer.duration - missed, tune = this.#conductor!.tune;
		source.buffer = buffer;
		gain.gain.setValueAtTime(n.loud, from);
		source.connect(gain).connect(this.#bus(tune, n.part, n.side, tune.band[n.part]?.room ?? 0).in);
		source.start(from, missed);
		this.#voices.push({ source, gain, part: n.part, pitches: n.pitches, ends, loud: n.loud, from, long: true });
		this.count.most = Math.max(this.count.most, this.#voices.filter((v) => v.ends > n.at && v.from <= n.at && !v.gone).length);
	}

	/** Makes room for a warning: down fast to this much of itself, held for as long as it takes, and back up slowly. */
	makeRoom(seconds: number, to = 0.18, at = this.context.currentTime): void {
		const g = this.#duck.gain;
		g.cancelScheduledValues(at);
		g.setTargetAtTime(to, at, 0.015);
		g.setTargetAtTime(1, at + seconds, 0.18);
	}
	/** The power goes. Everything runs down in pitch, like a record with its plug pulled, and then there's nothing until the next beat after `quiet`. */
	powerCut(quiet = 1.5, at = this.context.currentTime): number {
		for (const v of this.#voices) {
			if (v.ends <= at) continue;
			if (v.from > at + 0.05) { this.#drop(v, at); continue; }
			v.source.playbackRate.cancelScheduledValues(at);
			v.source.playbackRate.setTargetAtTime(0.35, at, 0.28);
			v.gain.gain.cancelScheduledValues(at);
			v.gain.gain.setTargetAtTime(0, at, 0.3);
			v.source.stop(at + 1.4);
			v.ends = at + 1.4;
		}
		this.#next = at + quiet;
		// Whatever's next, it's in the new place already. She could be gone again before there's a note.
		if (this.#scene) this.#conductor?.go(this.#scene, this.#next);
		return this.#next;
	}
	/** Stops everything, quickly and without a click. */
	stop(): void { const at = this.context.currentTime; for (const v of this.#voices) { if (v.from > at) this.#drop(v, at); else this.#end(v, at, 0.05); } this.#voices = []; this.#next = 0; }
}

/** The pieces that can play in a place, and on the way there. */
export function piecesFor(tune: Tune, where: Where): string[] {
	const there = { home: ['home', 'back'], platform: ['wait', 'coming', 'open'], lit: ['lit', 'coming', 'open'], ride: ['ride', ...new Set(Object.values(tune.rides).flat(2).map((p) => p.replace(/\+$/, ''))), 'end', 'end-home', 'held', 'held-home'], sit: ['sit-in', 'sit', 'sit-end'], tunnel: ['tunnel'], nests: ['nests'], down: ['down', 'hum'], boss: Object.keys(tune.pieces).filter((p) => /^(asleep|wakes|stage|won)\b/.test(p)) }[where];
	return [...there, ...Object.keys(tune.pieces).filter((p) => between(p)?.to === where)];
}
export interface Needed { sound: string; pitches: Pitch[]; lasts: number; line?: Line }
/** Every note some pieces can call for, and the longest each is held, in seconds. `upTo` leaves out whoever comes in later than that. */
export function needed(tune: Tune, sounds: Sounds, pieces: string[], upTo = Infinity): Needed[] {
	const found = new Map<string, Needed>(), slowest = Math.min(...Object.values(tune.pieces).map((p) => p.speed));
	for (const name of pieces) {
		const piece = tune.pieces[name];
		if (!piece) continue;
		// A little over, because a beat can stretch to meet a train. On the way somewhere it could be as slow as anything.
		const way = !!between(name), step = 60 / (way ? slowest : piece.speed) / tune.beat * 1.1, want = (sound: string, played: Pitch[], steps: number) => {
			const { pitches, up } = from(sounds[sound], played), key = `${sound} ${pitches.join(' ')}`, known = found.get(key), lasts = steps * step * 2 ** (up / 12);
			if (known) known.lasts = Math.max(known.lasts, lasts); else found.set(key, { sound, pitches, lasts });
		};
		for (const [part, row] of Object.entries(piece.rows)) {
			const { sound } = tune.band[part]!;
			if ((piece.from[part] ?? 0) > upTo) continue;
			for (const s of row) {
				if (s.sings) { const line = lineOf(s, 60 / piece.speed / tune.beat); found.set(`${sound} ${JSON.stringify(line)}`, { sound, pitches: [], lasts: line.lasts, line }); continue; }
				const long = (s.lasts + (s.due === undefined ? 0 : s.step - s.due)) * 2 ** (Math.max(0, piece.runs[part] ?? 0) / 24);
				if (struck(sounds[sound])) want(sound, [], long);
				else if (typeof s.what === 'number') want(sound, [s.what], long);
				else { const of = tune.chords[piece.chords[s.step] ?? ''] ?? [], { what } = s; if (of.length) want(sound, what === null ? of : [of[(what.nth - 1) % of.length]! + 12 * Math.floor((what.nth - 1) / of.length)], long); }
			}
		}
		// With no chords of its own, it's on whichever one it left.
		if (piece.trains && tune.band.trains) for (const chord of piece.chords.length ? new Set(piece.chords) : Object.keys(tune.chords)) for (const p of tune.chords[chord] ?? []) for (const up of [-12, 0, 12]) if (p + up >= 60 || up >= 0) want(tune.band.trains.sound, [p + up], 4);
	}
	return [...found.values()];
}
