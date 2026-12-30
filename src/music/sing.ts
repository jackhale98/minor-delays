import type { Pitch, Strike } from './read.ts';

// People singing words. Like everything else here, it's worked out with arithmetic: a buzz for the cords in the throat, five hollows for the mouth
// that move from one sound to the next, and hiss for the consonants. A few of them sing together, and no two are quite alike.
//
// Words are spelled the way they sound: a e i o u, y as in yes, j as in jet, x as in box, and sh, ch and ts. An r is rolled.

/** One syllable, in seconds from the start of the line. With nothing to say it's the last vowel going on at a new pitch. */
export interface Sung { at: number; pitches: Pitch[]; says: string | null; loud: number }
export interface Line { sung: Sung[]; lasts: number }
/** How much of a line comes before its first beat, in seconds, so that the consonant is out of the way and the vowel lands on it. */
export const LEAD = 0.16;
/** A line from a tune, for steps this long. Rounded, so the same line in two places is only made once. */
export const lineOf = ({ sings = [], lasts }: Strike, step: number): Line => ({ sung: sings.map((s) => ({ at: Math.round(s.step * step * 1e3) / 1e3, pitches: s.pitches, says: s.says, loud: s.loud })), lasts: Math.round(lasts * step * 1e3) / 1e3 });
/** What's left after a line ends, for its last consonant. */
const TAIL = 0.22;

const TAU = Math.PI * 2;
const hz = (p: Pitch) => 440 * 2 ** ((p - 69) / 12);

/** Where the hollows of a man's mouth ring, in hertz, how wide the first two are, and how much louder it needs to be to sound as loud as an "ah". */
interface Shape { rings: [number, number, number, number, number]; wide: [number, number]; lift: number }
const VOWELS: Record<string, Shape> = {
	a: { rings: [730, 1130, 2560, 3050, 3500], wide: [75, 85], lift: 1 },
	e: { rings: [510, 1800, 2560, 3150, 3650], wide: [60, 90], lift: 1.15 },
	i: { rings: [290, 2250, 2900, 3350, 3800], wide: [50, 95], lift: 1.6 },
	o: { rings: [555, 870, 2520, 3000, 3450], wide: [65, 75], lift: 1.1 },
	u: { rings: [320, 760, 2350, 2900, 3400], wide: [55, 75], lift: 1.5 }
};
/** A hiss between two pitches, and how loud. */
interface Hiss { above: number; below: number; loud: number; lasts: number }
/** The rest: how long it takes, how much of the voice gets through, where the mouth is, and any hiss. `shut` is how long it's closed before it bursts. */
interface Stop { lasts: number; voice: number; rings: Shape['rings']; hiss?: Hiss; shut?: number; taps?: boolean }
const S: Hiss = { above: 4300, below: 9500, loud: 0.5, lasts: 0.115 }, SH: Hiss = { above: 2100, below: 6200, loud: 0.5, lasts: 0.12 };
const OTHERS: Record<string, Stop> = {
	m: { lasts: 0.085, voice: 0.36, rings: [250, 900, 2200, 3000, 3500] },
	n: { lasts: 0.075, voice: 0.36, rings: [260, 1600, 2500, 3100, 3600] },
	l: { lasts: 0.06, voice: 0.6, rings: [350, 1050, 2750, 3200, 3600] },
	r: { lasts: 0.04, voice: 0.75, rings: [430, 1350, 2150, 3000, 3500], taps: true },
	v: { lasts: 0.065, voice: 0.4, rings: [290, 1050, 2300, 3000, 3500], hiss: { above: 1500, below: 8000, loud: 0.1, lasts: 0.065 } },
	y: { lasts: 0.06, voice: 0.8, rings: [270, 2250, 2950, 3400, 3800] },
	w: { lasts: 0.06, voice: 0.8, rings: [290, 650, 2300, 2900, 3400] },
	f: { lasts: 0.09, voice: 0, rings: [320, 1050, 2300, 3000, 3500], hiss: { above: 1500, below: 9000, loud: 0.16, lasts: 0.095 } },
	s: { lasts: 0.105, voice: 0, rings: [320, 1650, 2600, 3100, 3600], hiss: S },
	sh: { lasts: 0.11, voice: 0, rings: [300, 1850, 2500, 3100, 3600], hiss: SH },
	b: { lasts: 0.055, voice: 0.14, rings: [220, 850, 2150, 3000, 3500], shut: 0.045, hiss: { above: 300, below: 2000, loud: 0.3, lasts: 0.012 } },
	d: { lasts: 0.055, voice: 0.14, rings: [220, 1700, 2650, 3100, 3600], shut: 0.043, hiss: { above: 2600, below: 7500, loud: 0.3, lasts: 0.014 } },
	g: { lasts: 0.06, voice: 0.14, rings: [230, 1900, 2250, 3000, 3500], shut: 0.045, hiss: { above: 1300, below: 3200, loud: 0.35, lasts: 0.02 } },
	p: { lasts: 0.07, voice: 0, rings: [300, 850, 2150, 3000, 3500], shut: 0.055, hiss: { above: 400, below: 2600, loud: 0.45, lasts: 0.018 } },
	t: { lasts: 0.075, voice: 0, rings: [300, 1700, 2650, 3100, 3600], shut: 0.052, hiss: { above: 3000, below: 8500, loud: 0.55, lasts: 0.026 } },
	k: { lasts: 0.08, voice: 0, rings: [300, 1700, 2300, 3000, 3500], shut: 0.052, hiss: { above: 1300, below: 4200, loud: 0.5, lasts: 0.03 } },
	ts: { lasts: 0.115, voice: 0, rings: [300, 1700, 2650, 3100, 3600], shut: 0.04, hiss: { ...S, lasts: 0.078 } },
	ch: { lasts: 0.115, voice: 0, rings: [290, 1850, 2500, 3100, 3600], shut: 0.04, hiss: { ...SH, lasts: 0.078 } },
	j: { lasts: 0.09, voice: 0.18, rings: [260, 1850, 2500, 3100, 3600], shut: 0.035, hiss: { ...SH, loud: 0.26, lasts: 0.055 } }
};
/** The sounds in a syllable: what comes before the vowel, the vowels, and what comes after. */
export function spell(says: string): { before: string[]; vowels: string[]; after: string[] } {
	const all = says.toLowerCase().replaceAll('x', 'ks').match(/sh|ch|ts|./g) ?? [], first = all.findIndex((s) => VOWELS[s]), last = all.findLastIndex((s) => VOWELS[s]);
	for (const s of all) if (!VOWELS[s] && !OTHERS[s]) throw new Error(`Nobody can sing the "${s}" in "${says}"`);
	if (first < 0) throw new Error(`There's no vowel in "${says}"`);
	return { before: all.slice(0, first), vowels: all.slice(first, last + 1), after: all.slice(last + 1) };
}

/** Noise that's the same every time, from 0 to 1. */
function chance(seed: number): () => number {
	let s = (seed * 2654435761) >>> 0 || 1;
	return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Goes over a row of numbers and rounds off its corners. */
function soften(x: Float32Array, over: number): Float32Array {
	const out = new Float32Array(x.length), half = Math.max(1, Math.round(over / 2)), weights = Array.from({ length: half * 2 + 1 }, (_, i) => 1 + Math.cos(Math.PI * (i - half) / (half + 1))), all = weights.reduce((a, b) => a + b);
	for (let i = 0; i < x.length; i++) { let sum = 0; for (let j = -half; j <= half; j++) sum += x[Math.min(x.length - 1, Math.max(0, i + j))]! * weights[j + half]!; out[i] = sum / all; }
	return out;
}

const TABLE = 1024;
/** The buzz the throat makes, before the mouth gets hold of it. A pressed voice keeps more of its top. */
function buzz(most: number, falls: number): Float32Array {
	const x = new Float32Array(TABLE + 1);
	for (let n = 1; n <= most; n++) { const loud = n ** -falls; for (let i = 0; i <= TABLE; i++) x[i]! += loud * Math.sin(TAU * n * i / TABLE + 0.5 * Math.PI + n * 0.35); }
	return x;
}

/** `front` is how much louder the first singer in each part is, and `crisp` how hard they hit their consonants. */
export interface Choir { singers: number; throat: number; vibrato: number; pressed: number; loose: number; front: number; crisp: number; seed: number }

/** Everybody in one part singing one line, from `LEAD` before it starts. */
export function sing({ sung, lasts }: Line, { singers, throat, vibrato, pressed, loose, front, crisp, seed }: Choir, rate: number): Float32Array {
	// Everything the mouth does is worked out every two thousandths of a second, and there's a little before the start for whoever comes in early.
	const TICK = 0.002, ticks = Math.ceil((LEAD + lasts + TAIL) / TICK) + 1, tick = (t: number) => Math.max(0, Math.min(ticks, Math.round((LEAD + t) / TICK)));
	const tracks = Array.from({ length: 7 }, () => new Float32Array(ticks)), voice = new Float32Array(ticks), push = new Float32Array(ticks), hisses: (Hiss & { at: number })[] = [];
	const put = (from: number, to: number, rings: number[], wide: number[], loud: number) => { for (let i = tick(from); i < tick(to); i++) { rings.forEach((r, k) => { tracks[k]![i] = r; }); wide.forEach((w, k) => { tracks[5 + k]![i] = w; }); voice[i] = loud; } };
	const say = (name: string, from: number, lasts: number, loud: number) => {
		const { voice, rings, hiss, shut = 0, taps } = OTHERS[name]!, all = OTHERS[name]!.lasts;
		put(from, from + lasts, rings, [90, 160], voice * loud);
		// A rolled r is the tongue touching the roof of the mouth, about 25 times a second.
		if (taps) for (let t = 0; t < lasts - 0.01; t += 0.04) put(from + t + 0.008, from + Math.min(lasts, t + 0.028), rings, [110, 200], 0.12 * loud);
		if (hiss) hisses.push({ ...hiss, loud: hiss.loud * loud, at: from + shut * lasts / all, lasts: hiss.lasts * lasts / all });
	};
	const said = sung.filter((s) => s.says !== null).map((s) => ({ ...s, ...spell(s.says!) })), time = (names: string[]) => names.reduce((sum, n) => sum + OTHERS[n]!.lasts, 0);
	const opens = Math.min(1.6, (LEAD - 0.01) / (time(said[0]!.before) || 1));
	said.forEach((s, i) => {
		const next = said[i + 1], end = next?.at ?? lasts, between = time(s.after) + (next ? time(next.before) : 0), room = end - s.at;
		// In a hurry, the consonants are clipped so there's still a vowel to hear.
		const squeeze = next ? Math.min(1, room * 0.5 / (between || 1)) : 1, closes = next ? end - between * squeeze : lasts;
		// Nobody's in a hurry at the start of a line, so the first one gets all the room there is.
		if (!i) { let t = -time(s.before) * opens; for (const name of s.before) { say(name, t, OTHERS[name]!.lasts * opens, s.loud); t += OTHERS[name]!.lasts * opens; } }
		// A word like "clau" goes from one vowel to the other at the end.
		const turns = s.vowels.length > 1 ? Math.max(s.at + (closes - s.at) * 0.55, closes - 0.14) : closes, first = VOWELS[s.vowels[0]!]!, last = VOWELS[s.vowels.at(-1)!]!;
		put(s.at, turns, first.rings, first.wide, first.lift * s.loud);
		put(turns, closes, last.rings, last.wide, last.lift * s.loud * 0.9);
		for (let k = tick(s.at); k < tick(end); k++) push[k] = (s.loud - 1) * 0.5 + 0.16 * Math.exp(-(k * TICK - LEAD - s.at) / 0.12);
		let t = closes;
		for (const name of s.after) { const long = OTHERS[name]!.lasts * (next ? squeeze : 1) * (name === 'r' && !next ? 2.6 : 1); say(name, t, long, s.loud * (next ? 1 : 0.8)); t += long; }
		for (const name of next?.before ?? []) { const long = OTHERS[name]!.lasts * squeeze; say(name, t, long, next!.loud); t += long; }
	});
	const first = tick(-time(said[0]!.before) * opens);
	for (const track of tracks) for (let i = 0; i < first; i++) track[i] = track[first]!;
	for (const track of tracks) for (let i = 1; i < ticks; i++) if (!track[i]) track[i] = track[i - 1]!;
	const mouth = tracks.map((x) => soften(x, 0.05 / TICK)), open = soften(voice, 0.018 / TICK), presses = soften(push, 0.02 / TICK);

	const out = new Float32Array(Math.ceil((LEAD + lasts + TAIL) * rate)), n = chance(seed + 77), parts = Math.max(...sung.map((s) => s.pitches.length));
	for (let part = 0; part < parts; part++) for (let who = 0; who < singers; who++) {
		const r = chance(seed * 131 + part * 17 + who * 7 + 3), early = (r() - 0.5) * loose, sour = (r() - 0.5) * 17, size = throat * (1 + (r() - 0.5) * 0.07), speed = 5.1 + r() * 0.9, wide = vibrato * (0.75 + r() * 0.5), turn = r() * TAU, slow = 0.4 + r() * 0.5, stands = who ? 1 : 1 + front;
		const tables = new Map<number, [Float32Array, Float32Array]>(), table = (p: number) => { const key = Math.ceil(p / 3), known = tables.get(key); if (known) return known; const most = Math.max(4, Math.floor(rate * 0.46 / hz(key * 3 + 0.7))), made: [Float32Array, Float32Array] = [buzz(most, 1.45), buzz(most, 0.85)]; tables.set(key, made); return made; };
		const keep = Array(10).fill(0) as number[], a = Array(5).fill(0) as number[], b = Array(5).fill(0) as number[], c = Array(5).fill(0) as number[];
		let at = r() * TABLE, note = 0, p = sung[0]!.pitches[part] ?? sung[0]!.pitches[0]!, since = 0, step = 0, [soft, hard] = table(p), loud = 0, press = pressed;
		for (let i = 0; i < out.length; i += 32) {
			const t = i / rate - LEAD - early;
			while (note + 1 < sung.length && t > sung[note + 1]!.at - 0.02) { note++; since = t; }
			const to = sung[note]!.pitches[part] ?? sung[note]!.pitches[0]!;
			// The voice slides to the next note, and it takes a moment to settle into its wobble.
			p += (to - p) * 0.0245 * (24000 / rate) * 2;
			const settled = Math.min(1, Math.max(0, t - since - 0.12) / 0.3), key = p + (sour + 6 * Math.sin(slow * t * TAU + turn) + wide * settled * Math.sin(TAU * speed * t + turn)) / 100;
			step = hz(key) * TABLE / rate;
			[soft, hard] = table(p);
			const place = Math.min(ticks - 2, Math.max(0, (t + LEAD) / TICK)), k = place | 0, f = place - k, read = (x: Float32Array) => x[k]! + (x[k + 1]! - x[k]!) * f;
			for (let h = 0; h < 5; h++) {
				let ring = read(mouth[h]!) * size;
				// Up high, a singer opens her mouth until its lowest ring is up there with the note.
				if (!h) ring = Math.max(ring, hz(p) * 1.04);
				const width = h < 2 ? read(mouth[5 + h]!) : [0, 0, 110, 150, 200][h]!, shrink = Math.exp(-Math.PI * width / rate);
				c[h] = -shrink * shrink; b[h] = 2 * shrink * Math.cos(TAU * Math.min(ring, rate * 0.46) / rate); a[h] = 1 - b[h]! - c[h]!;
			}
			const goal = read(open), from = loud, lean = Math.min(1, Math.max(0, pressed + read(presses)));
			for (let j = 0; j < 32 && i + j < out.length; j++) {
				const q = at | 0, m = at - q, low = soft[q]! + (soft[q + 1]! - soft[q]!) * m, high = hard[q]! + (hard[q + 1]! - hard[q]!) * m;
				let v = (low + (high - low) * press + (n() - 0.5) * 0.05) * (from + (goal - from) * j / 32);
				for (let h = 0; h < 5; h++) { const y = a[h]! * v + b[h]! * keep[h * 2]! + c[h]! * keep[h * 2 + 1]!; keep[h * 2 + 1] = keep[h * 2]!; keep[h * 2] = y; v = y; }
				out[i + j]! += v * stands;
				at += step;
				if (at >= TABLE) at -= TABLE;
			}
			loud = goal; press += (lean - press) * 0.5;
		}
	}
	steady(out, sung, lasts, rate);
	// Consonants are measured against the voices, so a big part hisses as much as a small one.
	let power = 0, count = 0;
	for (let i = 0; i < out.length; i += 7) if (Math.abs(out[i]!) > 1e-4) { power += out[i]! ** 2; count++; }
	const level = Math.sqrt(power / (count || 1));
	for (const h of hisses) {
		const long = Math.ceil((h.lasts + 0.03) * rate), x = new Float32Array(long), start = Math.round((LEAD + h.at) * rate);
		for (let i = 0; i < long; i++) x[i] = n() * 2 - 1;
		band(x, rate, h.above, h.below);
		let sum = 0; for (const v of x) sum += v * v;
		const even = h.loud * crisp * level * 1.3 / (Math.sqrt(sum / long) || 1), rises = h.lasts > 0.05 ? 0.022 : 0.002;
		for (let i = 0; i < long; i++) { const t = i / rate, shape = Math.min(1, t / rises) * Math.min(1, Math.max(0, (h.lasts + 0.025 - t) / 0.03)); if (start + i >= 0 && start + i < out.length) out[start + i]! += x[i]! * even * shape; }
	}
	return out;
}
/** How long a note's held before the singer starts to even it out, and by when they have, in seconds. */
const HELD = 0.8, SET = 1;
/** Some vowels boom on some notes and are lost on others. On a long note a singer hears that and makes up for it. A short one's gone too soon. */
function steady(x: Float32Array, sung: Sung[], lasts: number, rate: number): void {
	const spans = sung.map((s, i) => {
		const long = (sung[i + 1]?.at ?? lasts) - s.at, from = Math.round((LEAD + s.at) * rate), to = Math.min(x.length, Math.round((LEAD + s.at + long) * rate));
		let sum = 0; for (let k = from; k < to; k++) sum += x[k]! ** 2;
		return { from, to, long, loud: s.loud, power: sum / Math.max(1, to - from) / s.loud ** 2, sets: Math.min(1, Math.max(0, (long - HELD) / (SET - HELD))) };
	});
	if (!spans.some((s) => s.sets)) return;
	const usual = spans.reduce((sum, s) => sum + s.power * s.long, 0) / lasts, over = Math.round(rate * 0.06), by = spans.map((s) => (usual / (s.power || usual)) ** (0.45 * s.sets));
	for (const [i, { from, to }] of spans.entries()) for (let k = i ? from : 0, end = spans[i + 1] ? to : x.length; k < end; k++) x[k]! *= k < from + over ? by[Math.max(0, i - 1)]! + (by[i]! - by[Math.max(0, i - 1)]!) * Math.max(0, k - from) / over : by[i]!;
}
/** Keeps what's between two pitches. Twice over, so the edges are steep. */
function band(x: Float32Array, rate: number, above: number, below: number): void {
	for (const [low, at] of [[false, above], [true, Math.min(below, rate * 0.45)], [false, above], [true, Math.min(below, rate * 0.45)]] as const) {
		const w = TAU * at / rate, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, b1 = low ? 1 - c : -(1 + c), b0 = Math.abs(b1) / 2;
		let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
		for (let i = 0; i < x.length; i++) { const v = x[i]!, y = (b0 * v + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
	}
}
