import type { Pitch, Sounds } from './read.ts';
import { type Line, sing } from './sing.ts';

// Every sound is worked out here with arithmetic. Nothing is recorded. music/sounds.txt says what each one is made of.

type Sound = Sounds[string];
/** How long the longest note of each kind is, in seconds, unless its file says. */
const LASTS: Record<string, number> = { string: 1.8, reed: 3.2, bars: 2.4, speaker: 2.2, motor: 1.6, wire: 5, hit: 0.5, pipes: 4, voices: 8 };
export const KINDS = Object.keys(LASTS);
/** Struck, so it has no pitch. */
export const struck = (s: Sound | undefined): boolean => s?.is === 'hit';
/** Sung, so it's worked out a line at a time and not a note at a time. */
export const sung = (s: Sound | undefined): boolean => s?.is === 'voices';
/** Whether a note rings on by itself. The others are blown or bowed, and stop when the player does. */
export const rings = (s: Sound | undefined): boolean => ['string', 'bars', 'hit'].includes(s?.is ?? '');

/**
 * Which recording a note is played from, and how many keys up from there it is. A sound that says `every 2` has one for every other key,
 * and the key between plays it a little faster.
 */
export function from(s: Sound | undefined, pitches: Pitch[]): { pitches: Pitch[]; up: number } {
	const every = Number((s?.every as number[] | undefined)?.[0] ?? 1), up = pitches.length === 1 ? pitches[0]! % every : 0;
	return { pitches: up ? [pitches[0]! - up] : pitches, up };
}
/** The sample rate a sound is kept at. One with nothing high in it says `half`, and takes half the room. */
export const rateOf = (s: Sound | undefined, rate: number): number => (s?.half ? rate / 2 : rate);

const TAU = Math.PI * 2;
const hz = (p: Pitch) => 440 * 2 ** ((p - 69) / 12);
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
/** Noise that's the same every time. */
function noise(seed: number): () => number {
	let s = (seed * 2654435761) >>> 0 || 1;
	return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; };
}

type Pass = 'low' | 'high' | 'band';
/** A filter, run over the sound where it is. */
function filter(x: Float32Array, rate: number, pass: Pass, at: number, q = 0.707): void {
	const w = TAU * Math.min(at, rate * 0.45) / rate, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
	const [b0, b1, b2] = pass === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : pass === 'high' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
	let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
	for (let i = 0; i < x.length; i++) {
		const v = x[i]!, y = (b0! * v + b1! * x1 + b2! * x2 + 2 * c * y1 - (1 - a) * y2) / a0;
		x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
	}
}
const add = (to: Float32Array, from: Float32Array, loud = 1, after = 0) => { for (let i = 0; i + after < to.length && i < from.length; i++) to[i + after]! += from[i]! * loud; };
/** A gentle overdrive. It's what gives a low note overtones a phone can play. */
const drive = (x: Float32Array, hard: number) => { if (hard > 0) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]! * (1 + hard)) / Math.tanh(1 + hard); };

/** Something that rings: tones that each die away at their own speed. */
function ring(out: Float32Array, rate: number, tones: { hz: number; loud: number; dies: number }[]): void {
	for (const t of tones) {
		if (t.hz > rate * 0.45) continue;
		// Each tone is a spinning arrow that shrinks a little every sample, which is far quicker than asking for a sine.
		const turn = TAU * t.hz / rate, shrink = Math.exp(-6.9 / (t.dies * rate)), c = Math.cos(turn) * shrink, s = Math.sin(turn) * shrink;
		let x = t.loud, y = 0;
		for (let i = 0; i < out.length; i++) { out[i]! += y; const n = x * c - y * s; y = x * s + y * c; x = n; }
	}
}

const TABLE = 2048;
const SINE = Float32Array.from({ length: TABLE }, (_, i) => Math.sin(TAU * i / TABLE));
/**
 * A steady tone whose overtones change as it goes. `loudness` says how loud each overtone is, at `frames` moments spread over `over` seconds.
 * `bend` is how far out of tune it is at a moment, in hundredths of a key.
 */
function tone(rate: number, seconds: number, pitch: number, over: number, frames: number, loudness: (nth: number, hz: number, moment: number) => number, bend: (t: number) => number, phase = 0): Float32Array {
	const most = Math.max(1, Math.floor(Math.min(7500, rate * 0.42) / pitch)), tables: Float32Array[] = [];
	for (let f = 0; f < frames; f++) {
		const table = new Float32Array(TABLE + 1);
		for (let n = 1; n <= most; n++) {
			const loud = loudness(n, n * pitch, frames > 1 ? f / (frames - 1) : 0);
			if (loud < 0.0005) continue;
			// Starting every overtone at a different point keeps the tone from being one sharp spike.
			const start = Math.round(n * n * 0.7 / TAU * TABLE);
			for (let i = 0, k = start; i <= TABLE; i++, k += n) table[i]! += loud * SINE[k & TABLE - 1]!;
		}
		tables.push(table);
	}
	const out = new Float32Array(Math.ceil(seconds * rate));
	let at = phase * TABLE, step = 0;
	for (let i = 0; i < out.length; i++) {
		if (!(i & 31)) step = pitch * 2 ** (bend(i / rate) / 1200) * TABLE / rate;
		const place = Math.min(frames - 1, i / rate / over * (frames - 1)), f = Math.floor(place), mix = place - f, k = at | 0, between = at - k;
		const a = tables[f]!, v = a[k]! + (a[k + 1]! - a[k]!) * between;
		if (mix) { const b = tables[f + 1]!; out[i] = v + (b[k]! + (b[k + 1]! - b[k]!) * between - v) * mix; } else out[i] = v;
		at += step;
		if (at >= TABLE) at -= TABLE;
	}
	return out;
}
const shape = (x: Float32Array, rate: number, loud: (t: number) => number) => { let a = loud(0); for (let i = 0; i < x.length; i += 32) { const b = loud((i + 32) / rate); for (let j = 0; j < 32 && i + j < x.length; j++) x[i + j]! *= a + (b - a) * j / 32; a = b; } };
/** Noise around one pitch: breath, bow or bellows. */
function breath(rate: number, seconds: number, at: number, q: number, seed: number): Float32Array {
	const out = new Float32Array(Math.ceil(seconds * rate)), n = noise(seed);
	for (let i = 0; i < out.length; i++) out[i] = n();
	filter(out, rate, 'band', at, q);
	return out;
}

type Maker = (of: (name: string, or: number) => number, all: (name: string, or: number[]) => number[], pitch: number, rate: number, seconds: number) => Float32Array;

const makers: Record<string, Maker> = {
	/** A plucked string: a burst of noise going round a loop as long as the note, losing its edge each time. */
	string(of, all, pitch, rate, seconds) {
		const out = new Float32Array(Math.ceil(seconds * rate)), damp = of('damp', 0.4), dies = of('rings', 1.2) * (220 / pitch) ** 0.35;
		const loop = rate / pitch - damp / (1 - damp), long = Math.floor(loop - 0.1), part = loop - long, all1 = (1 - part) / (1 + part), keep = 10 ** (-3 / (pitch * dies));
		const line = new Float32Array(long), n = noise(Math.round(pitch * 7)), soft = 1 - of('bright', 0.5), pick = Math.max(1, Math.round(long * of('pick', 0.18)));
		let last = 0;
		for (let i = 0; i < long; i++) line[i] = last = n() * (1 - soft) + last * soft;
		const burst = line.slice(), mean = burst.reduce((a, b) => a + b, 0) / long;
		// Plucking a string part of the way along leaves some of its overtones out.
		for (let i = 0; i < long; i++) line[i] = burst[i]! - mean - (burst[(i + long - pick) % long]! - mean) * 0.9;
		let low = 0, before = 0, y = 0;
		for (let i = 0, k = 0; i < out.length; i++) {
			const v = line[k]!;
			out[i] = v;
			low = v * (1 - damp) + low * damp;
			y = all1 * (low - y) + before;
			before = low;
			line[k] = y * keep;
			if (++k === long) k = 0;
		}
		const wood = out.slice();
		for (const f of all('body', [])) { const r = wood.slice(); filter(r, rate, 'band', f, 2.5); add(out, r, 0.8); }
		drive(out, of('drive', 0));
		if (of('thump', 0)) { const t = breath(rate, 0.05, of('thump', 0), 1.2, 5); shape(t, rate, (s) => Math.exp(-s * 90)); add(out, t, 1.2); }
		shape(out, rate, (t) => clamp(t / 0.0015));
		return out;
	},
	/** Two reeds a little out of tune with each other, and the bellows behind them. */
	reed(of, _all, pitch, rate, seconds) {
		const apart = of('apart', 8), bright = of('bright', 0.5), attack = of('attack', 0.05), slope = 2.1 - bright * 1.3;
		const loud = (n: number, f: number) => n ** -slope * (n % 2 ? 1 : 0.75) * (1 + 1.4 * Math.exp(-(((f - 1300) / 600) ** 2))) / (1 + (f / 4200) ** 4);
		const out = tone(rate, seconds, pitch, 1, 1, loud, () => -apart / 2), second = tone(rate, seconds, pitch, 1, 1, loud, (t) => apart / 2 + Math.sin(t * 3) * 1.5, 0.37);
		add(out, second, 0.85);
		if (of('low', 0)) add(out, tone(rate, seconds, pitch / 2, 1, 1, loud, () => 2, 0.6), of('low', 0));
		add(out, breath(rate, seconds, Math.min(3000, pitch * 4), 0.8, 11), 0.02 + of('air', 0.04));
		// The bellows lean in after the note starts, then ease off.
		shape(out, rate, (t) => smooth(t / attack) * (0.78 + 0.22 * smooth((t - attack) / 0.25)) * (1 - 0.18 * smooth((t - 0.6) / 1.6)));
		return out;
	},
	/** Metal or wooden bars that are struck. `tones` says how far each overtone is above the note, `shares` how loud and `dying` how long each lasts. */
	bars(of, all, pitch, rate, seconds) {
		const out = new Float32Array(Math.ceil(seconds * rate)), tones = all('tones', [1, 4, 10]), shares = all('shares', [1, 0.25, 0.08]), dying = all('dying', [2.4, 0.6, 0.12]);
		ring(out, rate, tones.map((r, i) => ({ hz: pitch * r, loud: shares[i] ?? 0.05, dies: (dying[i] ?? 0.1) * (440 / pitch) ** 0.3 })));
		const knock = breath(rate, 0.03, of('mallet', 900), 0.8, 7);
		shape(knock, rate, (t) => Math.exp(-t * 180));
		add(out, knock, 0.6 * of('knock', 0.4));
		drive(out, of('drive', 0));
		shape(out, rate, (t) => clamp(t / 0.0012));
		return out;
	},
	/** A voice through a bad loudspeaker. It says "wow", which is all anyone ever hears. `clear` mends the speaker. */
	speaker(of, all, pitch, rate, seconds) {
		const clear = of('clear', 0), wah = of('wah', 0.16), [f1a, f2a, f1b, f2b] = all('mouth', [320, 760, 640, 1250]) as [number, number, number, number];
		const near = (f: number, at: number, wide: number) => 1 / (1 + ((f - at) / wide) ** 2);
		const loud = (n: number, f: number, m: number) => {
			const open = m < 0.35 ? smooth(m / 0.35) : 1 - 0.35 * smooth((m - 0.35) / 0.65), one = f1a + (f1b - f1a) * open, two = f2a + (f2b - f2a) * open;
			const mouth = near(f, one, 90) + 0.75 * near(f, two, 130) + 0.3 * near(f, 2650, 220);
			// A small horn: nothing low, nothing high.
			return n ** -0.45 * mouth * (clear ? 1 : 1 / (1 + (430 / f) ** 4)) / (1 + (f / (clear ? 5200 : 3300)) ** 6);
		};
		const out = tone(rate, seconds, pitch, wah * 3, 12, loud, (t) => -35 * Math.exp(-t * 30) + 14 * smooth((t - 0.25) / 0.3) * Math.sin(TAU * 5.4 * t));
		if (clear) add(out, tone(rate, seconds, pitch, wah * 3, 12, loud, (t) => 7 + 10 * smooth((t - 0.2) / 0.3) * Math.sin(TAU * 4.7 * t), 0.4), 0.8);
		let peak = 0;
		for (const v of out) peak = Math.max(peak, Math.abs(v));
		for (let i = 0; i < out.length; i++) out[i]! /= peak || 1;
		if (!clear) { drive(out, of('buzz', 2)); add(out, breath(rate, seconds, 2100, 0.7, 31), of('crackle', 0.05)); filter(out, rate, 'high', 380); filter(out, rate, 'low', 3400); }
		shape(out, rate, (t) => smooth(t / (clear ? 0.05 : 0.018)) * (0.85 + 0.15 * Math.exp(-t * 6)));
		return out;
	},
	/** A chopper motor. The current is switched on and off so fast that the switching is a note of its own, above the one you're playing. */
	motor(of, _all, pitch, rate, seconds) {
		const open = of('open', 1600), shut = of('shut', 380), close = of('closes', 0.22), whine = of('whine', 0.2), chop = of('chop', 7);
		const out = tone(rate, seconds, pitch, close * 3, 14, (n, f, m) => {
			const edge = shut + (open - shut) * Math.exp(-m * 3) * smooth(m * 14 + 0.35), side = n === chop - 1 || n === chop + 1 ? 1 : n === chop ? 0.6 : 0;
			return n ** -0.8 * (n % 2 ? 1 : 0.8) / (1 + (f / edge) ** 3) + side * whine * (0.35 + 0.65 * Math.exp(-m * 4));
		}, (t) => 25 * Math.exp(-t * 60));
		drive(out, of('drive', 0.8));
		shape(out, rate, (t) => smooth(t / 0.004) * (0.72 + 0.28 * Math.exp(-t * 9)) * Math.exp(-t / of('rings', 1.4)));
		return out;
	},
	/** The overhead wire, bowed like a saw. */
	wire(of, _all, pitch, rate, seconds) {
		const wobble = of('wobble', 22), attack = of('attack', 0.12), glass = of('glass', 0.06);
		const out = tone(rate, seconds, pitch, 1, 1, (n) => [0, 1, 0.16, glass, 0.03, 0.02][n] ?? 0, (t) => -30 * Math.exp(-t * 14) + wobble * (0.35 + 0.65 * smooth((t - 0.15) / 0.7)) * Math.sin(TAU * 5.6 * t + 0.4));
		add(out, breath(rate, seconds, pitch * 2, 3, 41), of('bow', 0.05));
		shape(out, rate, (t) => smooth(t / attack) * (0.9 + 0.1 * Math.sin(TAU * 5.6 * t)) * (0.75 + 0.25 * smooth(t / 0.6)));
		return out;
	},
	/** Organ pipes. `stops` says how far each row of pipes is above the note, with 0.5 an octave below, and `shares` how loud it is. */
	pipes(of, all, pitch, rate, seconds) {
		const stops = all('stops', [0.5, 1, 2, 3, 4]), shares = all('shares', [0.6, 1, 0.7, 0.35, 0.4]), bright = of('bright', 0.5), attack = of('attack', 0.03), apart = of('apart', 7), base = pitch / 2;
		// Every row is a set of overtones of the lowest one, so they can all be worked out together. Two sets that don't quite agree sound like a big room full of them.
		const loud = (n: number, f: number) => stops.reduce((sum, s, i) => { const over = n / (s * 2); return Number.isInteger(over) ? sum + (shares[i] ?? 0.3) * over ** -(2.3 - bright * 1.4) : sum; }, 0) / (1 + (f / 5200) ** 4);
		const out = tone(rate, seconds, base, 1, 1, loud, (t) => -apart / 2 - 20 * Math.exp(-t * 60)), second = tone(rate, seconds, base, 1, 1, loud, (t) => apart / 2 + Math.sin(t * 2.2), 0.31);
		add(out, second, 0.8);
		// The air gets going before the note does.
		const chiff = breath(rate, 0.09, Math.min(4200, pitch * 5), 1.2, 23);
		shape(chiff, rate, (t) => smooth(t / 0.006) * Math.exp(-t * 45));
		drive(out, of('drive', 0));
		shape(out, rate, (t) => smooth(t / attack));
		add(out, chiff, of('chiff', 0.5));
		return out;
	},
	/** Something that's hit, scraped or let go: tones at fixed pitches and a burst of noise between two others. */
	hit(of, all, _pitch, rate, seconds) {
		const out = new Float32Array(Math.ceil(seconds * rate)), shares = all('shares', []), dying = all('dying', []);
		ring(out, rate, all('tones', []).map((f, i) => ({ hz: f, loud: shares[i] ?? 0.5, dies: dying[i] ?? 0.08 })));
		const [high = 0, low = 0, takes = 0.1] = all('drops', []);
		if (high) { let at = 0; for (let i = 0; i < out.length; i++) { const t = i / rate; at += (low + (high - low) * Math.exp(-t * 5 / takes)) / rate; out[i]! += Math.sin(TAU * at) * Math.exp(-t * 3.2 / takes) * of('weight', 1); } }
		if (of('noise', 0)) {
			const from = of('above', 1000), to = of('below', 8000), n = noise(3 + Math.round(from)), hiss = new Float32Array(out.length), swish = of('swish', 0.001);
			for (let i = 0; i < hiss.length; i++) hiss[i] = n();
			filter(hiss, rate, 'high', from); filter(hiss, rate, 'low', to);
			shape(hiss, rate, (t) => smooth(t / swish) * Math.exp(-Math.max(0, t - swish) * 6.9 / of('fades', 0.1)));
			add(out, hiss, of('noise', 0));
		}
		drive(out, of('drive', 0));
		shape(out, rate, (t) => clamp(t / 0.0006));
		return out;
	}
};

/** Brings every note to about the same loudness, whatever its pitch, so the numbers in the tune files mean what they say. */
function level(x: Float32Array, rate: number): void {
	const slice = Math.round(rate * 0.04);
	let most = 0, peak = 0;
	for (let i = 0; i + slice <= x.length; i += slice >> 1) { let sum = 0; for (let j = i; j < i + slice; j++) sum += x[j]! ** 2; most = Math.max(most, Math.sqrt(sum / slice)); }
	for (const v of x) peak = Math.max(peak, Math.abs(v));
	const loud = Math.min(0.25 / (most || 1), 0.9 / (peak || 1));
	for (let i = 0; i < x.length; i++) x[i]! *= loud;
	// So that it ends on silence and not in the middle of a wave.
	const fade = Math.min(x.length, Math.round(rate * 0.03));
	for (let i = 0; i < fade; i++) x[x.length - 1 - i]! *= i / fade;
}

/** Works out one note, or several struck together as a chord. `most` is the longest it's ever held for, so nothing's made that isn't heard. */
export function make(sound: Sound, pitches: Pitch[], rate: number, most = Infinity, line?: Line): Float32Array {
	const of = (name: string, or: number) => { const v = sound[name]; return typeof v === 'object' && Number.isFinite(v[0]) ? v[0]! : or; };
	const all = (name: string, or: number[]) => { const v = sound[name]; return typeof v === 'object' ? v : or; };
	if (sung(sound)) {
		const { sung: said, lasts } = line ??= { sung: [{ at: 0, pitches, says: 'a', loud: 1 }], lasts: 1 }, out = sing(line, { singers: of('singers', 4), throat: of('throat', 1), vibrato: of('vibrato', 30), pressed: of('pressed', 0.5), loose: of('loose', 24) / 1000, front: of('front', 0.5), crisp: of('crisp', 1), seed: of('seed', 3) }, rate);
		drive(out, of('drive', 0));
		level(out, rate);
		// Every note's made as loud as the next, but a line that's sung softly has to stay soft.
		const all = Math.sqrt(said.reduce((sum, s, i) => sum + s.loud ** 2 * ((said[i + 1]?.at ?? lasts) - s.at), 0) / lasts);
		for (let i = 0; i < out.length; i++) out[i]! *= all;
		return out;
	}
	const maker = makers[sound.is], seconds = Math.min(most, of('lasts', LASTS[sound.is] ?? 1));
	if (!maker) throw new Error(`Nothing is made of ${sound.is}`);
	const spread = of('strum', 0.011), notes = (pitches.length ? pitches : [69]).map((p) => maker(of, all, hz(p), rate, seconds));
	let out = notes[0]!;
	if (notes.length > 1) {
		out = new Float32Array(out.length);
		for (const [i, n] of notes.entries()) { level(n, rate); add(out, n, 1, Math.round(i * spread * rate)); }
	}
	level(out, rate);
	return out;
}
