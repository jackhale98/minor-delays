import { struck } from './make.ts';
import type { Piece, Pitch, Sounds, Strike, Tune } from './read.ts';

// Decides what's played next, a beat at a time. It knows nothing of sound cards or screens, so it can be tested.
//
// Real trains steer it. On a platform it counts back from the moment the doors open, so the music arrives when the train does. A ride is as
// long as the real one makes it, so it picks the phrases that fit and pulls in on the last of them. The hook's last note is as late as the train.
// Past stations with their lights on there's a phrase to a station.

export type Where = 'home' | 'platform' | 'ride' | 'sit' | 'tunnel' | 'nests' | 'lit' | 'down';
/** What the game can tell the music. */
export interface Scene {
	where: Where;
	/** 0 to 100: how bad the fight is, how much of the growth is awake, how many lit stations have gone by, or at home how many people have moved in. */
	level: number;
	/** When the doors open, or when the ride pulls in, on the same clock as the music. On a platform, leave it out if nobody knows. */
	lands?: number;
	/** How late the train is: 0 on time, 1 a little, 2 very. The game knows them as Quiet, Busy and Packed. */
	late: 0 | 1 | 2;
	/** The ride ends at home. */
	homeward?: boolean;
	/** With nothing to fight, how many seconds there are to a station, and whether it stops at the next one. */
	every?: number; stops?: boolean;
	/** Where the trains on this line are now: 0 is one end and `stations - 1` the other. */
	trains: { at: number; direction: 0 | 1 }[];
	stations: number;
}
export interface Note { part: string; sound: string; pitches: Pitch[]; at: number; lasts: number; loud: number; side: number; slides: { after: number; by: number }[]; late: boolean; station?: number }
export interface Beat { notes: Note[]; until: number; piece: string; bar: number; room: number; echo: number }

/** The furthest a beat stretches to make something land, either way. */
const GIVE = 0.045, MOST = 0.07;
/** How far things have to calm down before a part leaves again. */
const EASE = 8;
/** How close a train has to be, in seconds, before the waiting music starts to fill in, and when it's as full as it gets. */
const FAR = 150, NEAR = 25;

export class Conductor {
	#where: Where | null = null;
	#piece = ''; #step = 0; #round = 0;
	/** What's left of a ride, or of the wait for a train: pieces in order, and beats to go. */
	#list: { piece: string; plus: boolean; beat: number }[] = [];
	#left = 0;
	#began = 0; #lands: number | undefined; #late: 0 | 1 | 2 = 1;
	#in = new Set<string>();
	#line = 0;
	/** How many phrases this ride has, and how many before it had as many, for the ones that take turns. */
	#phrases = 0; #before = new Map<number, number>();

	constructor(readonly tune: Tune, readonly sounds: Sounds) {}
	#p(name: string): Piece { const p = name === 'silence' ? this.#silence : this.tune.pieces[name]; if (!p) throw new Error(`There's no piece called [${name}]`); return p; }
	get #silence(): Piece { const { bar, beat, speed } = this.tune; return { bars: 1, steps: bar * beat, speed, rows: {}, extra: [], chords: [], from: {}, until: {}, loud: {}, rounds: {}, trains: 0, notes: {} }; }
	#long(name: string): number { return 60 / this.#p(name).speed; }
	#beats(name: string): number { return this.#p(name).bars * this.tune.bar; }

	/** Takes over from another tune at the same point in the story. Two that count the same way change over without missing a beat. */
	follow(other: Conductor): void {
		const { beat, bar } = this.tune, step = other.#p(other.#piece || 'silence').steps * other.#round + other.#step, alike = other.tune.beat === beat && other.tune.bar === bar;
		this.#began = other.#began;
		this.#lands = other.#lands;
		this.#next = { piece: other.#piece, step: alike ? step : Math.floor(step / (other.tune.beat * other.tune.bar)) * beat * bar, left: alike ? other.#list.length || other.#left : 0 };
		this.#line = other.#line;
		this.#phrases = other.#phrases;
		this.#before = new Map(other.#before);
		this.#joining = true;
	}
	#next: { piece: string; step: number; left: number } | null = null; #joining = false;

	/** The next beat, which starts at `at`. */
	beat(scene: Scene, at: number): Beat {
		const moved = this.#lands !== undefined && scene.lands !== undefined && Math.abs(scene.lands - this.#lands) > 1.5;
		if (scene.where !== this.#where) {
			// Three notes went down with you. The fourth is waiting at home.
			const back = this.#where === 'down' && scene.where === 'home' && !!this.tune.pieces.back;
			this.#enter(scene, at);
			if (back) this.#piece = 'back';
		}
		// The real length can come in just after the doors close, and it carries on from as far through as it was. Once it has pulled in, it's the next ride.
		else if (scene.where === 'ride' && moved && scene.lands! > at + 3) { this.#joining = this.#lands! > at; this.#enter(scene, at); }
		// It has been somewhere and waited, and now it's off again.
		else if (scene.where === 'sit' && this.#lands === undefined && scene.lands !== undefined) this.#enter(scene, at);
		this.#lands = scene.lands;
		let lasts = 60 / this.tune.speed;
		if (scene.where === 'platform' || scene.where === 'lit') lasts = this.#wait(scene, at);
		else if (scene.where === 'ride') lasts = this.#ride(scene, at);
		else if (scene.where === 'sit') lasts = this.#sit(scene, at);
		else lasts = this.#long(this.#piece);
		return this.#emit(scene, at, lasts);
	}

	#enter(scene: Scene, at: number): void {
		const same = this.#joining;
		this.#joining = false;
		this.#where = scene.where;
		this.#list = [];
		this.#left = 0;
		this.#in.clear();
		if (!same) this.#began = at;
		this.#start(scene.where === 'platform' || scene.where === 'lit' ? '' : scene.where === 'sit' ? 'sit-in' : scene.where, scene);
		if (scene.where === 'ride') {
			if (!same) this.#before.set(this.#phrases, (this.#before.get(this.#phrases) ?? 0) + 1);
			this.#plan(scene, at);
		}
		const next = this.#next;
		this.#next = null;
		if (!next) return;
		if (scene.where === 'ride') { if (next.left) this.#list.splice(0, this.#list.length - next.left); } else this.#left = next.left;
		if (this.tune.pieces[next.piece]) this.#piece = next.piece;
		if (this.tune.pieces[this.#piece]) { const { steps } = this.#p(this.#piece); this.#step = next.step % steps; this.#round = Math.floor(next.step / steps); }
	}
	#start(piece: string, scene: Scene): void { this.#piece = piece; this.#step = 0; this.#round = 0; this.#late = scene.late; }

	/** Waiting for a train. Beats are counted back from when the doors open, so the last one ends right there. */
	#wait(scene: Scene, at: number): number {
		const loop = scene.where === 'lit' ? 'lit' : 'wait';
		if (scene.lands === undefined) {
			// No train to count back from, so it goes round as it is.
			this.#left = 0;
			if (this.#piece !== loop) { this.#start(loop, scene); this.#in.clear(); } else if ((this.#step += this.tune.beat) >= this.#p(loop).steps) { this.#step = 0; this.#round++; }
			return this.#long(loop);
		}
		const left = scene.lands - at;
		if (left < 0.05) {
			if (this.#piece !== 'open') { this.#start('open', scene); this.#left = 0; this.#in.clear(); }
			return this.#long('open');
		}
		const run = this.#beats('coming'), round = this.#beats(loop), short = this.#long('coming'), long = this.#long(loop);
		const takes = (beats: number) => Math.min(beats, run) * short + Math.max(0, beats - run) * long;
		if (!this.#left || Math.abs(left / takes(this.#left) - 1) > MOST) {
			// Start as neatly as the train allows: at the top of a round, or a phrase, or a bar, or failing that on any beat.
			const { bar } = this.tune, guess = left <= run * short ? left / short : run + (left - run * short) / long;
			this.#left = Math.max(1, Math.round(guess));
			for (const unit of [round, bar * 4, bar * 2, bar]) {
				const beats = guess >= run ? run + Math.round((guess - run) / unit) * unit : Math.round(guess / unit) * unit;
				if (beats > 0 && Math.abs(left / takes(beats) - 1) <= GIVE) { this.#left = beats; break; }
			}
		}
		const coming = this.#left <= run, piece = coming ? 'coming' : loop, before = this.#piece;
		if (piece !== before) { this.#start(piece, scene); this.#in.clear(); }
		const place = coming ? run - this.#left : (round - (this.#left - run) % round) % round;
		if (!coming && place === 0 && this.#step > 0) this.#round++;
		this.#step = place * this.tune.beat;
		const lasts = left / takes(this.#left) * (coming ? short : long);
		this.#left--;
		return lasts;
	}

	/** Picks the phrases for a ride. The last ones are always the pulling in, and the first is always the pulling out. */
	#plan(scene: Scene, at: number): void {
		const { bar, rides } = this.tune, from = this.#began;
		if (scene.lands === undefined || scene.lands <= at) return;
		const out = this.#p('ride').bars, end = scene.homeward ? 'end-home' : 'end', sizes = Object.keys(rides).map(Number).sort((a, b) => a - b), first = rides[sizes[0]!]![0]![0]!.replace('+', ''), phrase = this.#p(first).bars;
		const total = scene.lands - from, bars = Math.max(1, Math.round(total / (this.#long(first) * bar))), spare = bars - this.#p(end).bars;
		// Pulling out takes up the slack, so any number of bars comes out even.
		let phrases = Math.max(0, Math.floor((spare - 1) / phrase)), lead = spare - phrases * phrase;
		while (lead > out && phrases < 99) { phrases++; lead -= phrase; }
		lead = Math.min(out, Math.max(0, lead));
		const order: string[] = [], turn = this.#before.get(this.#phrases = phrases) ?? 0;
		for (let need = phrases; need > 0;) { const size = sizes.filter((s) => s <= need).at(-1) ?? sizes[0]!, orders = rides[size]!; order.push(...orders[turn % orders.length]!.slice(0, need)); need -= size; }
		const add = (name: string, skip = 0) => { const plus = name.endsWith('+'), piece = name.replace(/\+$/, ''); for (let b = skip * bar; b < this.#beats(piece); b++) this.#list.push({ piece, plus, beat: b }); };
		if (lead > 0) add('ride', out - lead);
		for (const p of order) add(p);
		add(end, Math.max(0, this.#p(end).bars - bars));
		const gone = Math.round((at - from) / total * this.#list.length);
		if (gone > 0) this.#list.splice(0, gone);
	}
	#plus = false;
	#ride(scene: Scene, at: number): number {
		const next = this.#list.shift(), left = (scene.lands ?? 0) - at;
		if (next) {
			if (next.piece !== this.#piece || next.beat === 0) { this.#piece = next.piece; this.#round = 0; this.#late = scene.late; }
			this.#plus = next.plus;
			this.#step = next.beat * this.tune.beat;
			// The beats left to play share the time left to play them in.
			return Math.min(this.#long(this.#piece) * 1.25, Math.max(this.#long(this.#piece) * 0.8, left / (this.#list.length + 1)));
		}
		const held = scene.homeward ? 'held-home' : 'held';
		if (this.#piece !== held) this.#start(held, scene);
		return this.#long(held);
	}

	/**
	 * Riding past lit stations with nothing to do. Phrases are counted back from where it's going, as many beats to each as makes one end as
	 * every station goes by. So when it's asked to stop at the next, that's where the phrase was going to end anyway.
	 */
	#sit(scene: Scene, at: number): number {
		const { beat } = this.tune, whole = this.#beats('sit-end'), long = this.#long('sit');
		if (this.#piece !== 'sit' && this.#round) this.#start('sit', scene);
		if (scene.lands === undefined) return long;
		const share = (scene.every ?? 0) / whole, each = share / Math.max(1, Math.round(share / long)), pace = Math.abs(each / long - 1) < 0.2 ? each : long, phrase = whole * pace;
		const left = scene.lands - at, last = left > pace / 2 && left < phrase + pace / 2, ends = left - phrase * Math.floor((left - pace / 2) / phrase), beats = Math.min(whole, Math.max(1, Math.round(ends / pace)));
		if (last && scene.stops && this.#piece !== 'sit-end') this.#start('sit-end', scene);
		this.#step = (Math.floor(this.#step / beat / whole) * whole + whole - beats) * beat;
		return ends / beats;
	}

	/** Whether a part is playing. Parts join on the next beat, and leave at the end of a phrase. */
	#plays(piece: Piece, part: string, level: number): boolean {
		if (piece.extra.includes(part) && !this.#plus) return false;
		const turn = piece.rounds[part];
		if (turn && !turn.on.includes(this.#round % turn.of + 1)) return false;
		const from = piece.from[part] ?? 0, until = piece.until[part] ?? Infinity, phrase = this.#step % (this.tune.beat * this.tune.bar * 2) === 0, key = `${part}`;
		if (level >= from && level <= until) this.#in.add(key);
		else if (phrase || !this.#in.has(key)) { if (level < from - EASE || level > until + EASE || !this.#in.has(key)) this.#in.delete(key); }
		return this.#in.has(key);
	}

	#emit(scene: Scene, at: number, lasts: number): Beat {
		const { beat, bar, band, chords } = this.tune, name = this.#piece, piece = this.#p(name), step = lasts / beat, start = this.#step, notes: Note[] = [];
		const waiting = name === 'wait' || name === 'lit', level = waiting && scene.lands !== undefined ? Math.min(100, Math.max(0, (FAR - (scene.lands - at)) / (FAR - NEAR) * 100)) : scene.level;
		const chord = (s: number) => chords[piece.chords[s] ?? ''] ?? [];
		for (const [part, row] of Object.entries(piece.rows)) {
			const { sound, side } = band[part]!, loud = piece.loud[part] ?? band[part]!.loud;
			if (!this.#plays(piece, part, level)) continue;
			for (const s of row) {
				const moved = this.#arrives(s);
				if (moved < start || moved >= start + beat) continue;
				const of = chord(s.step), what = s.what, pitches = struck(this.sounds[sound]) ? [] : what === null ? of : typeof what === 'number' ? [what] : of.length ? [of[(what.nth - 1) % of.length]! + 12 * Math.floor((what.nth - 1) / of.length)] : [];
				if (!pitches.length && !struck(this.sounds[sound])) continue;
				// The first beat of a bar leans in a little, and the steps between beats hold back.
				const place = moved % (beat * bar), weight = place === 0 ? 1.06 : place % beat === 0 ? 1 : 0.92;
				notes.push({ part, sound, pitches, at: at + (moved - start) * step, lasts: Math.max(1, s.lasts - (moved - s.step)) * step, loud: loud / 100 * s.loud * weight, side, slides: typeof what === 'number' ? s.slides.map((l, i) => ({ after: Math.max(0.5, l.step - moved, moved > s.step && this.#holds ? this.#holds + i : 0) * step, by: l.to - what })) : [], late: s.due !== undefined });
			}
		}
		if (piece.trains && band.trains) for (let i = 0; i < beat; i++, this.#line++) {
			if (this.#line % piece.trains) continue;
			const station = this.#line / piece.trains % scene.stations, of = chord(start + i);
			if (!of.length) continue;
			// The far end of the line is the top of the chord, two octaves up, and the near end is the bottom.
			const ladder = [...of, ...of.map((p) => p + 12)], pitch = ladder[Math.round(station / Math.max(1, scene.stations - 1) * (ladder.length - 1))]!;
			for (const way of [0, 1] as const) if (scene.trains.some((t) => t.direction === way && Math.round(t.at) === station)) notes.push({ part: 'trains', sound: band.trains.sound, pitches: [way ? pitch : pitch - 12 < 60 ? pitch : pitch - 12], at: at + i * step, lasts: step * 4, loud: band.trains.loud / 100 * (way ? 1 : 0.8), side: way ? band.trains.side : -band.trains.side, slides: [], late: false, station });
		} else this.#line += beat;
		const out: Beat = { notes, until: at + lasts, piece: name, bar: Math.floor(start / (beat * bar)), room: Number(piece.notes.room?.[0] ?? 100) / 100, echo: Number(piece.notes.echo?.[0] ?? 0) / 100 };
		if (!waiting && name !== 'coming') { this.#step += beat; if (this.#step >= piece.steps) { this.#step = 0; this.#round++; if (this.#where !== 'ride') this.#late = scene.late; if (this.#where === 'down') this.#piece = 'silence'; if (name === 'back') { this.#piece = 'home'; this.#round = 0; } } }
		return out;
	}
	/** Where a late note really lands: on time, a little late as it's written, or twice as late, if that leaves it the time to be heard. */
	#arrives(s: Strike): number {
		if (s.due === undefined || this.#late === 1) return s.step;
		return this.#late === 0 ? s.due : Math.max(s.step, Math.min(s.step + s.lasts - (this.#holds ? this.#holds + s.slides.length : 1), s.step * 2 - s.due));
	}
	get #holds(): number { return Number(this.tune.notes.holds?.[0] ?? 0); }
}
