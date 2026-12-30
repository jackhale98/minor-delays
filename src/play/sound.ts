import { BEAT } from '../drawing/waking.ts';
import type { Tone } from '../rules/content.ts';
import type { Happened } from '../rules/state.ts';
import type { Speaker } from './speaker.ts';

// Stand-in sounds from the feel test, made as they're needed. The real ones come in the Look stage. What a room does of its own accord has
// its sounds in content/sounds/.

export type Sound = Exclude<Happened['type'], 'sound'> | 'doors' | 'choose' | 'win' | 'tool' | 'across' | 'cord';

/** The spray: how high it goes, the two parts of it and how loud each is, and how many times a second the pump beats and how much of a beat it is. */
const SPRAY = { dull: 1500, sounds: [['bandpass', 700, 0.032], ['lowpass', 200, 0.05]], beats: 13, deep: 0.22 } as const;

/** How much there is of these in the yard. On a ride they come once and the music makes way for them. There the train brakes and pulls away every few seconds, over a boss's own tune. */
const YARD: Partial<Record<Sound, number>> = { brake: 0.7, starts: 0.55 };

export class Sounds {
	/** How much there is of whatever's being made. */
	#much = 1;
	#last = new Map<string, number>();
	constructor(private speaker: Speaker, private own: Record<string, Tone[]> = {}) {}

	#tone(from: number, to: number, lasts: number, type: OscillatorType = 'square', loud = 0.05, after = 0): void {
		const out = this.speaker.context!, o = out.createOscillator(), g = out.createGain(), at = out.currentTime + after;
		o.type = type;
		o.frequency.setValueAtTime(from, at);
		o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + lasts);
		g.gain.setValueAtTime(loud * this.#much, at);
		g.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
		o.connect(g).connect(this.speaker.mix!.effects);
		o.start(at);
		o.stop(at + lasts);
	}
	#hiss: AudioBuffer | null = null;
	/** Two seconds of every note at once, which is what water sounds like. */
	#water(): AudioBufferSourceNode {
		const out = this.speaker.context!, source = out.createBufferSource();
		if (!this.#hiss) { this.#hiss = out.createBuffer(1, out.sampleRate * 2, out.sampleRate); const all = this.#hiss.getChannelData(0); for (let i = 0; i < all.length; i++) all[i] = Math.random() * 2 - 1; }
		source.buffer = this.#hiss;
		source.loop = true;
		return source;
	}
	/** One splash of it, from this high down to this low. */
	#splash(from: number, to: number, lasts: number, loud: number, after = 0): void {
		const out = this.speaker.context!, water = this.#water(), through = out.createBiquadFilter(), g = out.createGain(), at = out.currentTime + after;
		through.type = 'lowpass';
		through.frequency.setValueAtTime(from, at);
		through.frequency.exponentialRampToValueAtTime(to, at + lasts);
		g.gain.setValueAtTime(loud, at);
		g.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
		water.connect(through).connect(g).connect(this.speaker.mix!.effects);
		water.start(at, Math.random() * 1.5);
		water.stop(at + lasts);
	}
	/** The pressure washer's spray, once it's been heard. `room` is turned down for as long as something bigger comes out of it. */
	#spray: { loud: GainNode; room: GainNode; told: number } | null = null;
	/**
	 * Called for as long as water's coming out of it. It dies away by itself soon after nobody does, so nothing has to say it's over. It goes on
	 * for longer than anything else she does, so it's well under a volley from the rivet gun, with none of the high hiss. The pump beats in it.
	 */
	rush(): void {
		const out = this.speaker.context;
		if (!out || !this.speaker.awake) return;
		try {
			if (!this.#spray) {
				const loud = out.createGain(), room = out.createGain(), beats = out.createGain(), pump = out.createOscillator(), deep = out.createGain(), water = this.#water(), dull = out.createBiquadFilter();
				loud.gain.value = 0;
				pump.frequency.value = SPRAY.beats; deep.gain.value = SPRAY.deep;
				pump.connect(deep).connect(beats.gain);
				dull.type = 'lowpass'; dull.frequency.value = SPRAY.dull;
				water.connect(dull);
				for (const [type, at, much] of SPRAY.sounds) { const through = out.createBiquadFilter(), g = out.createGain(); through.type = type; through.frequency.value = at; through.Q.value = 0.5; g.gain.value = much; dull.connect(through).connect(g).connect(beats); }
				beats.connect(loud).connect(room).connect(this.speaker.mix!.effects);
				water.start(); pump.start();
				this.#spray = { loud, room, told: -1 };
			}
			const { loud: { gain }, told } = this.#spray, now = out.currentTime;
			if (now - told < 0.05) return;
			this.#spray.told = now;
			gain.cancelScheduledValues(now);
			gain.setTargetAtTime(1, now, 0.05);
			gain.setTargetAtTime(0, now + 0.12, 0.05);
		} catch { /* it goes unheard */ }
	}
	/** Something bigger takes the spray's place for this long, so the two never add up. */
	#over(seconds: number): void {
		if (!this.#spray) return;
		const { gain } = this.#spray.room, now = this.speaker.context!.currentTime;
		gain.cancelScheduledValues(now);
		gain.setTargetAtTime(0, now, 0.01);
		gain.setTargetAtTime(1, now + seconds, 0.1);
	}
	#zap(n: number): void { for (let i = 0; i < n; i++) this.#tone(900 + Math.random() * 900, 90, 0.07, 'sawtooth', 0.03, i * 0.022); }
	#notes(notes: number[], loud = 0.05): void { notes.forEach((f, i) => this.#tone(f, f, 0.16, 'square', loud, i * 0.11)); }

	readonly #make: Partial<Record<Sound, () => void>> = {
		shoot: () => this.#tone(520 + Math.random() * 90, 120, 0.07, 'square', 0.04),
		volley: () => this.#tone(620 + Math.random() * 120, 130, 0.06, 'square', 0.045),
		hit: () => this.#tone(330, 140, 0.05, 'square', 0.02),
		die: () => this.#tone(260, 50, 0.12, 'triangle', 0.09),
		slam: () => this.#tone(120, 35, 0.18, 'triangle', 0.14),
		// Off steel, and nothing like the sound of a hit.
		block: () => { this.#tone(1900, 1500, 0.09, 'square', 0.035); this.#tone(2870, 2400, 0.14, 'triangle', 0.05); },
		land: () => { this.#tone(150, 40, 0.16, 'square', 0.08); this.#tone(820, 610, 0.18, 'triangle', 0.05); },
		take: () => this.#notes([780, 1040], 0.035),
		leave: () => this.#notes([660, 520], 0.05),
		plug: () => this.#tone(110, 220, 0.18, 'sawtooth', 0.04),
		cut: () => { this.#zap(4); this.#tone(420, 60, 0.16, 'square', 0.06); },
		hook: () => { this.#tone(300, 900, 0.1, 'sawtooth', 0.03); this.#tone(1500, 1300, 0.08, 'triangle', 0.06, 0.07); this.#tone(130, 50, 0.16, 'triangle', 0.1, 0.09); },
		arc: () => this.#zap(2),
		current: () => this.#zap(5),
		wire: () => this.#zap(8),
		break: () => { this.#tone(190, 45, 0.16, 'square', 0.07); this.#tone(90, 30, 0.2, 'triangle', 0.1); },
		special: () => { this.#tone(700, 90, 0.3, 'square', 0.06); this.#tone(180, 40, 0.3, 'triangle', 0.1); },
		// A bar dropping into its hooks, and the padlock on it. Then the same the other way round, and quieter.
		locks: () => { this.#tone(260, 90, 0.09, 'square', 0.08); this.#tone(1500, 1100, 0.05, 'square', 0.05, 0.1); this.#tone(120, 50, 0.16, 'triangle', 0.14); },
		unlocks: () => { this.#tone(1100, 1500, 0.05, 'square', 0.035); this.#tone(100, 180, 0.1, 'triangle', 0.08, 0.06); },
		rattles: () => { for (let i = 0; i < 4; i++) this.#tone(i % 2 ? 900 : 700, 420, 0.035, 'square', 0.022, i * 0.075); },
		shuts: () => { this.#tone(120, 45, 0.18, 'triangle', 0.12); this.#tone(320, 160, 0.06, 'square', 0.03, 0.05); },
		dash: () => this.#tone(240, 520, 0.1, 'triangle', 0.05),
		bait: () => this.#tone(500, 900, 0.12, 'triangle', 0.05),
		blast: () => this.#tone(140, 25, 0.5, 'sawtooth', 0.12),
		full: () => this.#tone(660, 990, 0.12, 'triangle', 0.05),
		hurt: () => this.#tone(180, 40, 0.3, 'sawtooth', 0.1),
		heal: () => this.#notes([520, 780]),
		rise: () => this.#notes([260, 390, 520]),
		freeze: () => { this.#tone(1300, 90, 0.7, 'sawtooth', 0.05); this.#tone(1800, 1800, 0.5, 'triangle', 0.03); },
		down: () => this.#tone(300, 40, 0.8, 'triangle', 0.13),
		warning: () => { for (const t of [0, 0.22, 0.44]) this.#tone(880, 870, 0.12, 'square', 0.04, t); },
		brake: () => this.#tone(1300, 500, 0.55, 'sawtooth', 0.045),
		// Louder than the rest, because they open on the band's loudest beat.
		doors: () => this.#notes([660, 520], 0.08),
		// A hammer on a board, and then the whole thing dropping into place.
		knock: () => { this.#tone(310 + Math.random() * 40, 120, 0.05, 'square', 0.07); this.#tone(150, 60, 0.09, 'triangle', 0.12); },
		built: () => { this.#tone(120, 38, 0.22, 'triangle', 0.16); this.#notes([390, 520, 780], 0.05); },
		choose: () => this.#notes([520, 660]),
		tool: () => this.#notes([520, 660, 780, 1040]),
		found: () => this.#notes([660, 880]),
		open: () => { this.#tone(110, 50, 0.4, 'square', 0.06); this.#tone(300, 180, 0.3, 'triangle', 0.08, 0.2); },
		// One bell, up by the driver.
		cord: () => { this.#tone(1568, 1560, 0.7, 'triangle', 0.1); this.#tone(3136, 3120, 0.35, 'triangle', 0.03); },
		// Its motors run down until it's standing, and up again as it pulls away.
		stops: () => { this.#tone(420, 70, 0.95, 'sawtooth', 0.045); this.#tone(210, 38, 1, 'triangle', 0.12); this.#tone(1700, 900, 0.35, 'sawtooth', 0.01, 0.6); },
		starts: () => { this.#tone(70, 420, 1.5, 'sawtooth', 0.03, 0.15); this.#tone(40, 200, 1.5, 'triangle', 0.1, 0.15); },
		flash: () => { this.#tone(2600, 300, 0.2, 'square', 0.05); this.#tone(160, 40, 0.24, 'triangle', 0.13); },
		fed: () => this.#notes([330, 494, 740], 0.045),
		out: () => this.#tone(700, 110, 0.35, 'triangle', 0.07),
		shut: () => this.#tone(130, 60, 0.12, 'square', 0.05),
		overhead: () => { for (let i = 0; i < 9; i++) this.#tone(58 + (i % 2) * 14, 34, 0.32, 'triangle', 0.14 * Math.sin((i + 1) / 10 * Math.PI), i * 0.28); },
		// Something very big, turning over. It's on the first four beats, with its music coming up underneath.
		stir: () => { for (let i = 0; i < 4; i++) this.#tone(70 + i * 12, 28, 0.5, 'sawtooth', 0.034 + i * 0.005, i * BEAT); this.#tone(40, 95, 1.9, 'triangle', 0.09); },
		// Something giving way under the floor, and then all of it at once.
		rumble: () => { for (let i = 0; i < 6; i++) this.#tone(46 + (i % 2) * 12, 30, 0.34, 'triangle', 0.05 + i * 0.022, i * 0.2); this.#tone(900, 1500, 1.1, 'sawtooth', 0.006, 0.2); },
		turned: () => { this.#tone(130, 24, 0.9, 'sawtooth', 0.13); this.#tone(70, 26, 1.2, 'triangle', 0.18); for (let i = 0; i < 9; i++) this.#tone(500 + Math.random() * 1400, 160, 0.12, 'sawtooth', 0.018, 0.05 + i * 0.09); this.#tone(210, 60, 0.3, 'square', 0.09, 0.55); this.#tone(95, 30, 0.5, 'triangle', 0.16, 0.6); },
		drink: () => { this.#tone(520, 40, 0.9, 'sawtooth', 0.07); this.#tone(95, 30, 1, 'triangle', 0.14); this.#zap(6); },
		// Its weight moving along inside a train, behind the panels.
		looks: () => { this.#tone(96 + Math.random() * 16, 44, 0.2, 'triangle', 0.12); this.#tone(330, 210, 0.16, 'sawtooth', 0.014, 0.03); },
		// All of that weight going out of it at once.
		gives: () => { this.#tone(240, 26, 2, 'sawtooth', 0.09); this.#tone(110, 24, 2.2, 'triangle', 0.16); for (let i = 0; i < 6; i++) this.#tone(600 - i * 70, 90, 0.2, 'sawtooth', 0.02, 0.3 + i * 0.2); },
		// The ballasts catch, one car after the other, and hum.
		glows: () => { for (const t of [0, 0.08, 0.5, 0.6]) this.#tone(1900, 1500, 0.03, 'square', 0.03, t); for (const t of [0.12, 0.64]) this.#tone(120, 122, 1.8, 'triangle', 0.05, t); this.#tone(60, 240, 1.4, 'sawtooth', 0.012, 0.2); },
		smolder: () => { this.#zap(3); for (let i = 0; i < 5; i++) this.#tone(1400 + Math.random() * 900, 200, 0.04, 'sawtooth', 0.02, 0.4 + i * 0.35 + Math.random() * 0.1); },
		burn: () => { this.#tone(210, 45, 0.7, 'sawtooth', 0.08); this.#tone(95, 30, 0.8, 'triangle', 0.13); for (let i = 0; i < 6; i++) this.#tone(700 + Math.random() * 700, 120, 0.05, 'sawtooth', 0.02, 0.1 + i * 0.1); },
		// A train coming in on the far side of the platform: a rumble, and its brakes.
		across: () => { for (let i = 0; i < 7; i++) this.#tone(66 + (i % 2) * 14, 40, 0.32, 'triangle', 0.08 * Math.sin((i + 1) / 8 * Math.PI), i * 0.28); this.#tone(1500, 900, 1.1, 'sawtooth', 0.008, 1.3); },
		// Out in a yard: the signal before a switch, the wheels finding their way over it, the horn, and something heavy against steel.
		signal: () => { for (const t of [0, 0.3]) { this.#tone(988, 980, 0.22, 'triangle', 0.06, t); this.#tone(1976, 1960, 0.1, 'triangle', 0.022, t); } },
		swerve: () => { this.#tone(2100, 1250, 0.6, 'sawtooth', 0.012); for (const t of [0, 0.1, 0.24, 0.34]) this.#tone(88, 40, 0.1, 'triangle', 0.11, t); this.#tone(300, 160, 0.06, 'square', 0.04, 0.1); },
		horn: () => { for (const [t, lasts] of [[0, 0.32], [0.42, 0.75]] as const) { this.#tone(233, 230, lasts, 'sawtooth', 0.026, t); this.#tone(294, 291, lasts, 'square', 0.013, t); this.#tone(116, 115, lasts, 'triangle', 0.05, t); } },
		// The pressure let go, and then the rush of it, which is in `rush`.
		jet: () => { this.#splash(2200, 500, 0.2, 0.05); this.#tone(150, 45, 0.2, 'triangle', 0.045); },
		burst: () => { this.#over(0.35); this.#splash(3000, 250, 0.5, 0.1); this.#tone(130, 30, 0.4, 'triangle', 0.09); },
		dribble: () => this.#splash(1800, 500, 0.09, 0.07),
		// Something still plugged in, under water: it fizzes faster and faster.
		shorts: () => { for (let i = 0; i < 9; i++) { const at = 1.1 * (1 - (1 - i / 9) ** 1.6); this.#tone(1700 + Math.random() * 1500, 240, 0.06, 'sawtooth', 0.026 + i * 0.003, at); } this.#tone(118, 124, 1.1, 'square', 0.022); },
		gushes: () => { this.#splash(2400, 180, 1.1, 0.24); this.#splash(5000, 700, 0.4, 0.1, 0.05); },
		// Her boots and her breath, and then wood on wood as the drum gets going.
		pushes: () => { this.#tone(170, 90, 0.12, 'square', 0.04); for (let i = 0; i < 6; i++) this.#tone(92 + (i % 2) * 16, 52, 0.12, 'triangle', 0.11 - i * 0.012, 0.08 + i * 0.11); },
		// Something heavy gets hold of it, and then it's on its way back.
		grips: () => { this.#tone(74, 112, 0.36, 'sawtooth', 0.03); this.#tone(210, 120, 0.1, 'square', 0.045, 0.3); },
		shoves: () => { this.#tone(130, 40, 0.26, 'sawtooth', 0.055); for (let i = 0; i < 6; i++) this.#tone(104 + (i % 2) * 18, 56, 0.1, 'triangle', 0.13 - i * 0.012, 0.05 + i * 0.09); },
		bangs: () => { this.#tone(105, 27, 0.55, 'triangle', 0.12); this.#tone(1250, 480, 0.2, 'square', 0.035); this.#tone(612, 598, 0.7, 'triangle', 0.035, 0.02); this.#tone(917, 900, 0.45, 'triangle', 0.02, 0.03); },
		win: () => this.#notes([390, 520, 660, 780])
	};
	/** One going at the switchboard, a step higher for each before it. */
	link(n: number): void {
		if (!this.speaker.context || !this.speaker.awake) return;
		const note = 330 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(n, 11) - 1]! / 12);
		try { this.#tone(note, note, 0.18, 'square', 0.05); this.#tone(note * 2, note / 2, 0.09, 'triangle', 0.06); if (n > 2) this.#zap(2); } catch { /* it goes unheard */ }
	}
	/** `yard` is for one on a train that's going round its yard, with a boss at the front of it. */
	play(sound: Sound, yard = false): void { this.#go(sound, this.#make[sound], yard ? YARD[sound] : 1); }
	/** One of a room's own. */
	room(name: string): void { const tones = this.own[name]; this.#go(`room ${name}`, tones && (() => { for (const { from, to, lasts, type, loud, after } of tones) if (type === 'hiss') this.#splash(from, to, lasts, loud, after); else this.#tone(from, to, lasts, type, loud, after); })); }
	#go(what: string, make?: () => void, much = 1): void {
		const out = this.speaker.context;
		if (!make || !out || !this.speaker.awake) return;
		if (out.currentTime - (this.#last.get(what) ?? -1) < 0.035) return;
		this.#last.set(what, out.currentTime);
		this.#much = much;
		try { make(); } catch { /* it goes unheard */ }
		this.#much = 1;
	}
}
