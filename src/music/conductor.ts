import { struck } from './make.ts';
import type { Piece, Pitch, Sounds, Strike, Tune } from './read.ts';
import { type Line, lineOf } from './sing.ts';

// Decides what's played next, a beat at a time. It knows nothing of sound cards or screens, so it can be tested.
//
// Real trains steer it. On a platform it counts back from the moment the doors open, so the music arrives when the train does. A ride is as
// long as the real one makes it, so it picks the phrases that fit and pulls in on the last of them. The hook's last note is as late as the train.
// Past stations with their lights on there's a phrase to a station.
//
// When it's going somewhere slower, the band gets there together. The tune has a short piece for it, like [to home] or [down to home]. It slows
// down as it goes and ends on a strong beat of the old tune, and the new one starts there. A fight doesn't wait for any of that.
//
// Coming from somewhere quieter, nobody jumps in. A place starts with as many as were playing already, and the rest join one at a time, in the order the
// tune says. So the platform's tune comes up out of whatever she was walking through.
//
// A boss with a tune of its own has a piece for each thing it does: [asleep], [wakes], [stage 1] and so on, and [won]. It changes on the next beat after
// the boss does, unless the piece says to wait for the end of a few bars. One piece can last for several stages and build up as it goes: a phrase at a
// time, with somebody new in each, and nobody ever leaving.

export type Where = 'home' | 'platform' | 'ride' | 'sit' | 'tunnel' | 'nests' | 'lit' | 'down' | 'boss';
/** What the game can tell the music. */
export interface Scene {
	where: Where;
	/** 0 to 100: how bad the fight is, how much of the growth is awake, how many lit stations have gone by, or at home how many people have moved in. */
	level: number;
	/** When the doors open, or when the ride pulls in, or when a boss that's waking is up, on the same clock as the music. On a platform, leave it out if nobody knows. */
	lands?: number;
	/** How late the train is: 0 on time, 1 a little, 2 very. The game knows them as Quiet, Busy and Packed. */
	late: 0 | 1 | 2;
	/** The ride ends at home. */
	homeward?: boolean;
	/** With nothing to fight, how many seconds there are to a station, and whether it stops at the next one. */
	every?: number; stops?: boolean;
	/** The boss, where there's one: which it is, and its stage. The first is 1, and it's 0 until it's up. It `waits` while she's choosing something. */
	boss?: { kind: string; stage: number; dead?: boolean; waits?: boolean };
	/** Where the trains on this line are now: 0 is one end and `stations - 1` the other. */
	trains: { at: number; direction: 0 | 1 }[];
	stations: number;
}
export interface Note { part: string; sound: string; pitches: Pitch[]; at: number; lasts: number; loud: number; side: number; slides: { after: number; by: number }[]; late: boolean; station?: number; /** It starts this many keys away, and has got to its own pitch by `till`. */ runs?: { by: number; till: number }; /** What it sings, for as long as it lasts. */ line?: Line }
/** What becomes of the notes still going when the place changes: how long they take to stop, who's left to play on, and the chord it's changing to. Anything that would clash with that goes at once. */
export interface Lets { over: number; keeps?: string[]; chord?: Pitch[] }
export interface Beat { notes: Note[]; until: number; piece: string; bar: number; room: number; echo: number; lets?: Lets }

/** The furthest a beat stretches to make something land, either way. */
const GIVE = 0.045, MOST = 0.07;
/** How far things have to calm down before a part leaves again. */
const EASE = 8;
/** How close a train has to be, in seconds, before the waiting music starts to fill in, and when it's as full as it gets. */
const FAR = 150, NEAR = 25;
/** How many beats there have to be before the doors for the band to slow down first. */
const CLEAR = 8;
/** How many beats a phrase takes to get back to its own speed, when the one before had to stretch to meet a station. */
const SETTLES = 3;
/** Where the players come in one at a time. The fewest it starts with, how many beats back it looks to see who's playing, and how many bars there are to each one, usually and when there's no time. */
const JOINS: Where[] = ['home', 'platform', 'lit', 'nests'], FEWEST = 2, LATELY = 8, SLOWLY = 2, QUICKLY = 1, HASTY = ['nests', 'coming', 'open'];
/** How long held notes take to stop, in seconds: when there's no time to do it well, on the way out of a tune, and under the start of the next. */
const AT_ONCE = 0.1, LEAVING = 0.16, UNDER = 0.4;
/** Coming in halfway through a held note, a player picks it up if this many steps of it are left. */
const PICKS_UP = 2;

/** What each place starts with, if it isn't called the same. */
const FIRST: Partial<Record<Where, string>> = { platform: 'wait', sit: 'sit-in' };
/** What can't wait for anything to finish. */
export const HURRIES: Where[] = ['ride', 'nests', 'down'];
/** How soon a boss has to be up for it to be up already, in seconds. */
const UP = 0.1;
/** What comes on the end of the name of a piece that's only for getting into another, and of one that goes round until she's ready for it. */
const STARTS = ' starts', WAITS = ' waits';
/** The same for what's played on top of a piece: at the end of a phrase with something new after it, and as soon as a boss changes stage. */
const RISE = ' rise', HIT = ' hit';

export class Conductor {
	#where: Where | null = null;
	#piece = ''; #step = 0; #round = 0;
	/** What's left of a ride, or of the wait for a train: pieces in order, and beats to go. */
	#list: { piece: string; plus: boolean; beat: number }[] = [];
	#left = 0;
	/** How many beats there are to the end of this phrase, past stations that are lit. */
	#due = 0;
	#began = 0; #lands: number | undefined; #late: 0 | 1 | 2 = 1;
	#in = new Set<string>();
	#line = 0;
	/** Who's been let in so far, or null once they all are. Where the lights are on there may be more to come, once she's up on the platform. */
	#met: Set<string> | null = null;
	/** How many can start. A ride's as fast as anything, so from there it's everyone. */
	#few = 0;
	/** Which beat each player was last heard on, and how many there have been. */
	readonly #heard = new Map<string, number>(); #count = 0;
	/** The piece between two places while it's playing: where from, how many beats are left, how long a beat is where it's going, and when it began and ends. */
	#way: { piece: string; was: Where; left: number; pace: number; began: number; till: number } | null = null;
	/** How long the last beat was, and how many more it takes to settle into a new speed. */
	#last = 0; #eases = 0;
	/** How many phrases this ride has, and how many before it had as many, for the ones that take turns. */
	#phrases = 0; readonly #before = new Map<number, number>();
	/** Which of a boss's pieces it's on, whether or not it has got past the start of it. */
	#stage = '';
	/** How far up it has climbed, out of 100, and in which piece and which of the boss's stages that was. */
	#climb = 0; #climbs = ''; #now = 0;
	/** How far it is through what's on top of the piece for a boss changing stage, in steps, and whether everyone else is waiting for her to choose. */
	#hit = -1; #rests = false;
	/** How far it is through what leads up to the next phrase, or less than 0. */
	#rises = -1;
	/** The last it heard of the place it's in. */
	#here: Scene | null = null;

	constructor(private known: Tune, readonly sounds: Sounds) {}
	get tune(): Tune { return this.known; }
	/** Carries on in the same place in another tune. It can't if what it's playing isn't in there. */
	learn(tune: Tune): boolean {
		if ([this.#piece, this.#way?.piece, ...this.#list.map((p) => p.piece)].some((p) => p && p !== 'silence' && !tune.pieces[p])) return false;
		this.known = tune;
		return true;
	}
	#p(name: string): Piece { const p = name === 'silence' ? this.#silence : this.tune.pieces[name]; if (!p) throw new Error(`There's no piece called [${name}]`); return p; }
	get #silence(): Piece { const { bar, beat, speed } = this.tune; return { bars: 1, steps: bar * beat, speed, rows: {}, extra: [], chords: [], from: {}, until: {}, loud: {}, runs: {}, climbs: {}, rounds: {}, trains: 0, notes: {} }; }
	#long(name: string): number { return 60 / this.#p(name).speed; }
	#beats(name: string): number { return this.#p(name).bars * this.tune.bar; }

	/** The next beat, which starts at `at`. */
	beat(scene: Scene, at: number): Beat {
		// The end of a fight is heard to the end, wherever that leaves her, unless there's another.
		if (scene.where === this.#where) this.#here = scene; else if (this.#here && this.#step && this.#p(this.#piece).notes.whole && !HURRIES.includes(scene.where)) scene = this.#here;
		const moved = this.#lands !== undefined && scene.lands !== undefined && Math.abs(scene.lands - this.#lands) > 1.5;
		let lets: Lets | undefined;
		if (scene.where !== this.#where) {
			const piece = this.#between(scene, at);
			if (piece) lets = this.#leave(piece, scene, at); else { this.go(scene, at); lets = { over: AT_ONCE }; }
		}
		else if (this.#way) { /* it's getting there */ }
		// The real length can come in just after the doors close, and it carries on from as far through as it was. Once it has pulled in, it's the next ride.
		else if (scene.where === 'ride' && moved && scene.lands! > at + 3) this.#enter(scene, at, this.#lands! > at);
		// It has been somewhere and waited, and now it's off again.
		else if (scene.where === 'sit' && this.#lands === undefined && scene.lands !== undefined) this.#enter(scene, at);
		this.#lands = scene.lands;
		if (this.#way?.left) return { ...this.#cross(scene, at), ...(lets && { lets }) };
		const lands = !!this.#way;
		if (this.#way) { const eases = this.#eases; this.go(scene, at, this.#way.was); this.#eases = eases; }
		const before = this.#stage, lasts = this.#last = scene.where === 'platform' || scene.where === 'lit' ? this.#wait(scene, at) : scene.where === 'ride' ? this.#ride(scene, at) : scene.where === 'sit' ? this.#sit(scene, at) : scene.where === 'boss' ? this.#boss(scene, at) : this.#ease(this.#long(this.#piece));
		const turns = before && this.#stage !== before, chord = lands || turns ? this.#tones(this.#p(this.#piece), this.#step) : [], beat = this.#emit(scene, at, lasts, lands);
		if (lands || turns) lets = { over: lands || before.startsWith('asleep') ? UNDER : LEAVING, chord: [...chord, ...beat.notes.flatMap((n) => (n.part === 'trains' ? [] : n.pitches))] };
		return { ...beat, ...(lets && { lets }) };
	}

	/** Goes straight to a place, for the next beat to start it. */
	go(scene: Scene, at: number, was = this.#where): void {
		this.#way = null;
		this.#eases = 0;
		this.#enter(scene, at);
		this.#lands = scene.lands;
		this.#few = was === 'ride' ? Infinity : Math.max(FEWEST, [...this.#heard.values()].filter((b) => this.#count - b < LATELY).length);
		this.#met = this.tune.notes.joins && JOINS.includes(scene.where) && was !== 'down' && (was || scene.where === 'lit') ? new Set() : null;
		// Three notes went down with you. The fourth is waiting at home.
		if (was === 'down' && scene.where === 'home' && this.tune.pieces.back) this.#piece = 'back';
	}
	/** Whether what's next starts without waiting for the next beat: a piece for getting there that says so, or a boss waking. */
	now(scene: Scene, at: number): boolean { return scene.where !== this.#where ? !!this.#p(this.#between(scene, at) ?? 'silence').notes.now : this.#stage.startsWith('asleep') && scene.where === 'boss' && this.#first(scene) !== this.#stage; }
	/** The piece for getting there from here, if there's one and there's time for it: one for these two places, or one for getting there from anywhere faster. */
	#between(scene: Scene, at: number): string | null {
		const { pieces } = this.tune, own = `${this.#where} to ${scene.where}`, any = `to ${scene.where}`, next = this.#p(this.#first(scene)), name = scene.boss?.stage ? null : pieces[own] ? own : pieces[any] && this.#piece && this.#p(this.#piece).speed > next.speed ? any : null;
		return name && (scene.lands === undefined || scene.lands - at > (this.#takes(name) + CLEAR) * 60 / next.speed) ? name : null;
	}
	#takes(piece: string): number { return Number(this.#p(piece).notes.takes?.[0] ?? this.tune.bar / 2); }
	/** Sets off. It takes as many beats as get it to the old tune's next strong beat. */
	#leave(name: string, scene: Scene, at: number): Lets {
		const { beat } = this.tune, piece = this.#p(name), { notes } = piece, takes = this.#takes(name), pace = this.#long(this.#first(scene));
		// A wait is counted back from the train, so it hasn't moved on by itself.
		if (!this.#way && this.#counted) this.#move(beat);
		const left = notes.now ? takes : takes - this.#step / beat % takes;
		this.#eases = left + Number(notes.eases?.[0] ?? 0);
		// Every beat is longer than the last by the same amount, until it's settled.
		const till = at + left * (notes.speed ? this.#long(name) : this.#last + (pace - this.#last) * (left + 1) / 2 / (this.#eases + 1));
		this.#way = { piece: name, was: this.#where!, left, pace, began: at, till };
		this.#where = scene.where;
		return { over: LEAVING, keeps: (notes.keeps ?? []).map(String) };
	}
	/** One beat of getting there: whoever's still playing the old tune, and the piece itself, counted back from its end. */
	#cross(scene: Scene, at: number): Beat {
		const { beat, bar } = this.tune, way = this.#way!, { began, till } = way, piece = this.#p(way.piece), old = this.#p(this.#piece), from = this.#step, start = piece.steps - way.left * beat, { keeps = [], speed } = piece.notes;
		const lasts = this.#last = this.#ease(speed ? this.#long(way.piece) : way.pace, !!speed), step = lasts / beat;
		// With no chords of its own, it stays on the one it's leaving.
		const tones = piece.chords.length ? (s: number) => this.#tones(piece, s) : (s: number) => this.#tones(old, from + s - start);
		const its = this.#rows(piece, start, at, step, tones, () => true, at === began).map((n) => (piece.runs[n.part] ? { ...n, runs: { by: piece.runs[n.part]! * (till - n.at) / (till - began), till } } : n));
		const notes = [...this.#rows(old, from, at, step, (s) => this.#tones(old, s), (part) => keeps.includes(part) && this.#in.has(part) && this.#turn(old, part)), ...its, ...this.#trains(piece, start, at, step, tones, scene)];
		way.left--;
		this.#move(beat);
		this.#hears(notes);
		return { notes, until: at + lasts, ...this.#says(way.piece, piece, Math.floor(start / (beat * bar))) };
	}
	/** How long the next beat is, on the way to beats of `to`. `there` means it doesn't have to work up to it. */
	#ease(to: number, there = false): number { const lasts = this.#eases && !there ? this.#last + (to - this.#last) / (this.#eases + 1) : to; if (this.#eases) this.#eases--; return lasts; }
	/** The same, when so many beats have to take exactly this long. */
	#share(time: number, beats: number): number {
		const e = this.#eases = Math.min(this.#eases, beats - 1);
		return e ? this.#ease((time - e * this.#last / 2) / (beats - e / 2)) : time / beats;
	}
	/** Whether what's playing is counted back from a train. */
	get #counted(): boolean { return ['wait', 'lit', 'coming'].includes(this.#piece); }
	#move(steps: number): void { if ((this.#step += steps) >= this.#p(this.#piece).steps) { this.#step = 0; this.#round++; } }

	/** `same` is a ride it's already on, that turns out to be longer or shorter. */
	#enter(scene: Scene, at: number, same = false): void {
		this.#where = scene.where;
		this.#list = [];
		this.#left = this.#due = 0;
		this.#in.clear();
		this.#stage = this.#climbs = '';
		this.#now = this.#climb = 0; this.#hit = this.#rises = -1; this.#rests = false;
		if (!same) this.#began = at;
		this.#start(scene.where === 'platform' || scene.where === 'lit' ? '' : this.#first(scene), scene);
		if (scene.where === 'ride') {
			if (!same) this.#before.set(this.#phrases, (this.#before.get(this.#phrases) ?? 0) + 1);
			this.#plan(scene, at);
		}
	}
	#start(piece: string, scene: Scene): void { this.#piece = piece; this.#step = 0; this.#round = 0; this.#late = scene.late; }

	/** What a place starts with. For a boss that's whatever it's doing now, and it can have a way of its own of being asleep. */
	#first({ where, boss, lands }: Scene): string {
		if (where !== 'boss' || !boss) return FIRST[where] ?? where;
		const own = `asleep ${boss.kind}`;
		let { stage } = boss;
		while (stage > 1 && !this.tune.pieces[`stage ${stage}`]) stage--;
		return boss.dead ? 'won' : stage ? `stage ${stage}` : lands !== undefined ? 'wakes' : this.tune.pieces[own] ? own : 'asleep';
	}
	/** A boss. While it's getting up the beats are counted back from when it's up, so it can start at any moment and the first stage starts right there. While she's choosing, the band holds back until the next half bar after she has. */
	#boss(scene: Scene, at: number): number {
		const { pieces, beat } = this.tune, due = this.#first(scene), left = (scene.lands ?? 0) - at, now = due === 'wakes' && left < UP ? 'stage 1' : due, starts = pieces[now + STARTS] ? now + STARTS : now, after = Number(pieces[starts]?.notes.after?.[0] ?? 0) * this.tune.bar * beat;
		if (now !== this.#stage && !(after && this.#stage.startsWith('stage') && this.#step % after)) { this.#stage = now; this.#in.clear(); this.#start(starts, scene); }
		else if (this.#piece === (scene.boss!.waits ? now : now + WAITS) && pieces[now + WAITS] && this.#step % (beat * this.tune.bar / 2) === 0) { this.#start(scene.boss!.waits ? now + WAITS : now, scene); this.#in.clear(); }
		this.#goes(scene, after);
		if (now !== 'wakes') return this.#ease(this.#long(this.#piece));
		const all = this.#beats(now), long = this.#long(now), beats = Math.min(all, Math.max(1, Math.round(left / long))), step = (all - beats) * beat;
		// If it's no nearer to being up than it was, the game's been stopped, and nobody plays the same beat twice.
		this.#rests = step < this.#step;
		this.#step = step;
		// The first beat takes up the slack, and the rest are as long as they're written.
		return Math.min(left - (beats - 1) * long, long * 1.5);
	}

	/** Builds a boss's piece up. It climbs a step with every phrase, as far as this stage goes. When the stage changes it's halfway to the next one at once. */
	#goes({ boss }: Scene, after: number): void {
		const { beat, bar, pieces } = this.tune, name = this.#piece, piece = this.#p(name), stage = boss!.dead ? 0 : boss!.stage, { phrase, waits } = piece.notes, climb = piece.climbs[stage], long = Number(phrase?.[0] ?? 0) * bar * beat, by = Number(phrase?.[1] ?? 0);
		const changed = !!this.#now && stage > this.#now;
		if (changed && pieces[name + HIT]) this.#hit = 0;
		this.#now = stage;
		if (this.#step % (beat * bar / 2) === 0) this.#rests = !!boss!.waits && !!waits;
		if (climb && this.#climbs !== name) this.#climb = climb.from;
		else if (climb && this.#step % long === 0 && !this.#rests) this.#climb = this.#climb < climb.from ? climb.from : Math.min(Math.max(climb.to, this.#climb), this.#climb + by);
		else if (climb && changed) this.#climb = Math.max(this.#climb, climb.from - by / 2);
		this.#climbs = climb ? name : '';
		// What's coming at the end of this phrase, if anything is.
		const rise = pieces[name + RISE], every = Number(rise?.notes.every?.[0] ?? 1), turns = !boss!.dead && this.#first({ where: 'boss', boss } as Scene) !== this.#stage, left = turns && after ? after - this.#step % after : long - this.#step % long;
		this.#rises = rise && climb && !this.#rests && (turns ? !!after : this.#climb < climb.to && (this.#climb < climb.from || (Math.floor(this.#step / long) + 1) % every === 0)) && left <= rise.steps ? rise.steps - left : -1;
	}

	/** Waiting for a train. Beats are counted back from when the doors open, so the last one ends right there. */
	#wait(scene: Scene, at: number): number {
		const loop = scene.where === 'lit' ? 'lit' : 'wait';
		if (scene.lands === undefined) {
			// No train to count back from, so it goes round as it is.
			this.#left = 0;
			if (this.#piece !== loop) { this.#start(loop, scene); this.#in.clear(); } else this.#move(this.tune.beat);
			return this.#ease(this.#long(loop));
		}
		const left = scene.lands - at;
		if (left < 0.05) {
			if (this.#piece !== 'open') { this.#start('open', scene); this.#left = 0; this.#in.clear(); }
			return this.#long('open');
		}
		const run = this.#beats('coming'), round = this.#beats(loop), short = this.#long('coming'), long = this.#long(loop);
		// If it was going round already with no train to wait for, it goes on from there. If it has to skip ahead, it's from the end of one bar to another.
		const { bar, beat } = this.tune, along = this.#piece === loop && !this.#left ? this.#step / beat + 1 : 0;
		if (along % bar && left > run * short + bar * long) { this.#move(beat); return this.#ease(long); }
		const takes = (beats: number) => Math.min(beats, run) * short + Math.max(0, beats - run) * long;
		if (!this.#left || Math.abs(left / takes(this.#left) - 1) > MOST) {
			// Start as neatly as the train allows: at the top of a round, or a phrase, or a bar, or failing that on any beat.
			const guess = left <= run * short ? left / short : run + (left - run * short) / long;
			this.#left = Math.max(1, Math.round(guess));
			for (const unit of [round, bar * 4, bar * 2, bar]) {
				const on = (unit - along % unit) % unit, beats = guess >= run ? run + on + Math.round((guess - run - on) / unit) * unit : Math.round(guess / unit) * unit;
				if (beats > 0 && Math.abs(left / takes(beats) - 1) <= GIVE) { this.#left = beats; break; }
			}
		}
		const coming = this.#left <= run, piece = coming ? 'coming' : loop, before = this.#piece;
		if (piece !== before) { this.#start(piece, scene); this.#in.clear(); }
		const place = coming ? run - this.#left : (round - (this.#left - run) % round) % round;
		if (!coming && place === 0 && this.#step > 0) this.#round++;
		this.#step = place * beat;
		const lasts = left / takes(this.#left) * (coming ? short : long);
		this.#left--;
		return this.#left > this.#eases + 1 ? this.#ease(lasts) : lasts;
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
		if (scene.lands === undefined) return this.#ease(long);
		const share = (scene.every ?? 0) / whole, each = share / Math.max(1, Math.round(share / long)), pace = Math.abs(each / long - 1) < 0.2 ? each : long, phrase = whole * pace;
		const left = scene.lands - at, last = left > pace / 2 && left < phrase + pace / 2, ends = left - phrase * Math.floor((left - pace / 2) / phrase), due = this.#due - 1;
		// Once it knows how many beats there are to the end of the phrase, it counts them off. Coming from somewhere faster it would sooner have one more than
		// drag, and get down to its own speed in the phrase after.
		const guess = (ends + this.#eases * (pace - this.#last) / 2) / pace, beats = due > 0 && Math.abs(ends / due / pace - 1) < 0.2 ? due : Math.min(whole, Math.max(1, this.#eases ? Math.ceil(guess - 0.35) : Math.round(guess)));
		if (beats === whole && !this.#eases && this.#last && Math.abs(pace / this.#last - 1) > 0.03) this.#eases = SETTLES;
		this.#due = beats;
		if (last && scene.stops && this.#piece !== 'sit-end') this.#start('sit-end', scene);
		this.#step = (Math.floor(this.#step / beat / whole) * whole + whole - beats) * beat;
		return this.#share(ends, beats);
	}

	/** Whether a part is playing. Parts join on the next beat, and leave at the end of a phrase. */
	#plays(piece: Piece, part: string, level: number): boolean {
		if (!this.#turn(piece, part) || (this.#met && !this.#met.has(part) && this.tune.notes.joins!.includes(part)) || (this.#rests && !piece.notes.waits?.includes(part))) return false;
		const from = piece.from[part] ?? 0, until = piece.until[part] ?? Infinity, phrase = this.#step % (this.tune.beat * this.tune.bar * 2) === 0, key = `${part}`;
		if (level >= from && level <= until) this.#in.add(key);
		else if (phrase || !this.#in.has(key)) { if (level < from - EASE || level > until + EASE || !this.#in.has(key)) this.#in.delete(key); }
		return this.#in.has(key);
	}

	#hears(notes: Note[]): void { this.#count++; for (const n of notes) if (n.part !== 'trains') this.#heard.set(n.part, this.#count); }
	/** Lets in whoever's next, if it's time. One who has left again has to wait like anyone else. */
	#joins(piece: Piece, level: number): void {
		const met = this.#met, { bar, beat, notes } = this.tune;
		if (!met) return;
		const fits = (p: string) => level >= (piece.from[p] ?? 0) && level <= (piece.until[p] ?? Infinity);
		for (const p of met) if (piece.rows[p] && !fits(p) && !this.#in.has(p)) met.delete(p);
		const next = notes.joins!.map(String).filter((p) => !met.has(p) && piece.rows[p] && this.#turn(piece, p) && fits(p));
		const every = HASTY.includes(this.#piece) ? QUICKLY : SLOWLY;
		for (const p of next.slice(0, !met.size ? this.#few : this.#step % (every * bar * beat) ? 0 : 1)) met.add(p);
		if (!next.length && this.#where !== 'lit') this.#met = null;
	}
	/** Whether this is a time round that a part plays in. */
	#turn(piece: Piece, part: string): boolean { const turn = piece.rounds[part]; return (!piece.extra.includes(part) || this.#plus) && (!turn || turn.on.includes(this.#round % turn.of + 1)); }
	#tones(piece: Piece, step: number): Pitch[] { return this.tune.chords[piece.chords[step] ?? ''] ?? []; }

	/** A beat of a piece's rows, from step `start`. Coming in halfway through, `joins`, whoever should be holding a note picks it up. */
	#rows(piece: Piece, start: number, at: number, step: number, tones: (step: number) => Pitch[], plays: (part: string) => boolean, joins = false, grown = 1): Note[] {
		const { beat, bar, band } = this.tune, notes: Note[] = [];
		for (const [part, row] of Object.entries(piece.rows)) {
			const { sound, side } = band[part]!, loud = (piece.loud[part] ?? band[part]!.loud) * grown;
			if (!plays(part)) continue;
			for (const s of row) {
				const lands = this.#arrives(s), held = joins && lands < start && !s.slides.length && !s.sings && s.step + s.lasts - start >= PICKS_UP, moved = held ? start : lands;
				if (moved < start || moved >= start + beat) continue;
				const of = tones(s.step), what = s.what, pitches = s.sings ? [...new Set(s.sings.flatMap((n) => n.pitches))] : struck(this.sounds[sound]) ? [] : what === null ? of : typeof what === 'number' ? [what] : of.length ? [of[(what.nth - 1) % of.length]! + 12 * Math.floor((what.nth - 1) / of.length)] : [];
				if (!pitches.length && !struck(this.sounds[sound])) continue;
				// The first beat of a bar leans in a little, and the steps between beats hold back.
				const place = moved % (beat * bar), weight = place === 0 ? 1.06 : place % beat === 0 ? 1 : 0.92;
				notes.push({ part, sound, pitches, at: at + (moved - start) * step, lasts: Math.max(1, s.lasts - (moved - s.step)) * step, loud: loud / 100 * s.loud * weight, side, slides: typeof what === 'number' ? s.slides.map((l, i) => ({ after: Math.max(0.5, l.step - moved, moved > s.step && this.#holds ? this.#holds + i : 0) * step, by: l.to - what })) : [], late: s.due !== undefined, ...(s.sings && { line: lineOf(s, 60 / piece.speed / beat) }) });
			}
		}
		return notes;
	}
	/** The trains that are out now, for a beat. */
	#trains(piece: Piece, start: number, at: number, step: number, tones: (step: number) => Pitch[], scene: Scene): Note[] {
		const { beat, band } = this.tune, notes: Note[] = [];
		if (piece.trains && band.trains) for (let i = 0; i < beat; i++, this.#line++) {
			if (this.#line % piece.trains) continue;
			const station = this.#line / piece.trains % scene.stations, of = tones(start + i);
			if (!of.length) continue;
			// The far end of the line is the top of the chord, two octaves up, and the near end is the bottom.
			const ladder = [...of, ...of.map((p) => p + 12)], pitch = ladder[Math.round(station / Math.max(1, scene.stations - 1) * (ladder.length - 1))]!;
			for (const way of [0, 1] as const) if (scene.trains.some((t) => t.direction === way && Math.round(t.at) === station)) notes.push({ part: 'trains', sound: band.trains.sound, pitches: [way ? pitch : pitch - 12 < 60 ? pitch : pitch - 12], at: at + i * step, lasts: step * 4, loud: band.trains.loud / 100 * (way ? 1 : 0.8), side: way ? band.trains.side : -band.trains.side, slides: [], late: false, station });
		} else this.#line += beat;
		return notes;
	}
	#says(name: string, { notes }: Piece, bar: number, climb = 0): Pick<Beat, 'piece' | 'bar' | 'room' | 'echo'> { const [low = 100, high = low] = (notes.room ?? []).map(Number); return { piece: name, bar, room: (low + (high - low) * climb) / 100, echo: Number(notes.echo?.[0] ?? 0) / 100 }; }

	#emit(scene: Scene, at: number, lasts: number, joins: boolean): Beat {
		const { beat, bar } = this.tune, name = this.#piece, piece = this.#p(name), step = lasts / beat, start = this.#step, tones = (s: number) => this.#tones(piece, s);
		const climbs = this.#climbs === name, level = climbs ? this.#climb : name === 'wait' && scene.lands !== undefined ? Math.min(100, Math.max(0, (FAR - (scene.lands - at)) / (FAR - NEAR) * 100)) : scene.level;
		const least = Number(piece.notes.grows?.[0] ?? 100) / 100, grown = climbs ? least + (1 - least) * level / 100 : 1;
		this.#joins(piece, level);
		const notes = [...this.#rows(piece, start, at, step, tones, (part) => this.#plays(piece, part, level), joins, grown), ...this.#over(name + RISE, this.#rises, at, step, tones, grown), ...this.#over(name + HIT, this.#hit, at, step, tones, grown), ...this.#trains(piece, start, at, step, tones, scene)];
		this.#hears(notes);
		const out: Beat = { notes, until: at + lasts, ...this.#says(name, piece, Math.floor(start / (beat * bar)), climbs ? level / 100 : 0) };
		this.#rises = -1;
		if (this.#hit >= 0 && (this.#hit += beat) >= (this.tune.pieces[name + HIT]?.steps ?? 0)) this.#hit = -1;
		if (!this.#counted) { this.#step += beat; if (this.#step >= piece.steps) { this.#step = 0; this.#round++; if (this.#where !== 'ride') this.#late = scene.late; if (this.#where === 'down') this.#piece = this.tune.pieces.hum ? 'hum' : 'silence'; if (name === 'back') { this.#piece = 'home'; this.#round = 0; } if (piece.notes.whole) { this.#piece = 'silence'; this.#heard.clear(); } if (name.endsWith(STARTS)) { const next = name.slice(0, -STARTS.length); this.#piece = scene.boss?.waits && this.tune.pieces[next + WAITS] ? next + WAITS : next; this.#round = 0; } } }
		return out;
	}
	/** A beat of what's on top of a piece, if there's anything now. */
	#over(name: string, start: number, at: number, step: number, tones: (step: number) => Pitch[], grown: number): Note[] { const piece = this.tune.pieces[name]; return piece && start >= 0 ? this.#rows(piece, start, at, step, (s) => tones(this.#step + s - start), () => true, false, grown) : []; }
	/** Where a late note really lands: on time, a little late as it's written, or twice as late, if that leaves it the time to be heard. */
	#arrives(s: Strike): number {
		if (s.due === undefined || this.#late === 1) return s.step;
		return this.#late === 0 ? s.due : Math.max(s.step, Math.min(s.step + s.lasts - (this.#holds ? this.#holds + s.slides.length : 1), s.step * 2 - s.due));
	}
	get #holds(): number { return Number(this.tune.notes.holds?.[0] ?? 0); }
}
