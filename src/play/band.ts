import type { Scene } from '../music/conductor.ts';
import { bosses, sounds, tunes } from '../music/index.ts';
import { make } from '../music/make.ts';
import { type Maker, Music, piecesFor } from '../music/player.ts';
import { joined, type Tune } from '../music/read.ts';
import Workshop from './notes.ts?worker';

// The tune and everything that plays it. It's big, so it comes on its own after the page.

/** The order the rest of the notes are made in, once wherever she is has been seen to. */
const PLACES = ['home', 'platform', 'ride', 'sit', 'down', 'tunnel', 'nests', 'lit'] as const;
/** How long it's quiet after the lights go, in seconds, when a train runs on past the last lit station. */
const DARK = 0.9;
/** How long after she's done with a boss its notes are kept, in seconds. She could be going straight back. */
const KEEPS = 10;
/** What's played on top of another piece. There's not much to it, so it's made first. */
const OVER = / (rise|hit)$/;

/** A boss's tune, and which of its pieces are ready. */
interface Ahead { id: string; tune: Tune; ready: Set<string>; first: Promise<void> }

export class Band {
	readonly #tune = Object.values(tunes)[0]!;
	#bench: Workbench | null = null;
	#music: Music | null = null;
	#playing = false;
	#scene: Scene | null = null;
	#boss: Ahead | null = null;
	/** When she was last anywhere near it. */
	#near = 0;
	/** The last thing it was told that wasn't about a boss. */
	#before: Scene | null = null;

	/** Tells it what's going on, and lines up what comes next. The first time, it makes the notes it needs and starts when they're ready. `boss` is the tune of the one that's here or up ahead. */
	play(context: AudioContext, to: AudioNode, scene: Scene, boss?: string): void {
		const was = this.#scene?.where, starts = !this.#music;
		this.#scene = scene;
		this.#music ??= new Music(context, sounds, (this.#bench = new Workbench()).make, to);
		this.#meet(this.#music, boss, context.currentTime);
		if (starts) this.#start(this.#music, scene).catch(() => {});
		if (!this.#playing) return;
		this.#music.tell(this.#now(scene));
		if (scene.where === 'down' && was !== 'down') this.#music.powerCut();
		if (scene.where === 'ride' && was === 'sit') this.#music.powerCut(DARK);
		this.#music.step();
	}
	async #start(music: Music, { where }: Scene): Promise<void> {
		await (where === 'boss' && this.#boss ? this.#boss.first : music.prepare(this.#tune, piecesFor(this.#tune, where === 'boss' ? 'nests' : where)));
		music.tell(this.#now(this.#scene!));
		music.play(this.#boss?.tune ?? this.#tune);
		this.#playing = true;
		for (const place of PLACES) await music.prepare(this.#tune, piecesFor(this.#tune, place));
	}

	/** There's a boss up ahead, or there isn't any more. Its notes are made on the way there, a piece at a time, and let go of afterwards. */
	#meet(music: Music, id: string | undefined, now: number): void {
		const own = id === undefined || this.#bench!.lost ? undefined : bosses[id];
		if (own) this.#near = now;
		if (own ? this.#boss?.id === id : !this.#boss || now - this.#near < KEEPS) return;
		const tune = own ? joined(this.#tune, own) : this.#tune;
		if (this.#playing) { if (!music.learn(tune)) return; music.forget(); }
		if (!own) { this.#boss = null; return; }
		const ready = new Set<string>(), pieces = Object.keys(own.pieces).sort((a, b) => Number(OVER.test(b)) - Number(OVER.test(a))), quiet = pieces.filter((p) => p.startsWith('asleep')), boss: Ahead = this.#boss = { id: id!, tune, ready, first: Promise.resolve() };
		// One that climbs is made in the order they come in: everyone in its first stage, and then whoever joins in the next.
		const prepare = async (some: string[]) => {
			for (const piece of some) {
				const climbs = Object.entries(own.pieces[piece]!.climbs);
				for (const [stage, { to }] of climbs.length ? climbs : [['', { to: Infinity }] as const]) { if (this.#boss !== boss) return; await music.prepare(tune, [piece], to); ready.add(piece).add(`${piece} ${stage}`); }
			}
		};
		boss.first = prepare(quiet);
		void boss.first.then(() => prepare(pieces.filter((p) => !quiet.includes(p)))).catch(() => {});
	}
	/** What there is to play it with. If she gets to a boss before its notes are ready, she hears the last part of it that is. */
	#now(scene: Scene): Scene {
		const { boss, lands, ...rest } = scene, { tune, ready } = this.#boss ?? {};
		if (!boss) return (this.#before = scene);
		if (!tune || this.#bench!.lost) return { ...rest, where: 'nests' };
		const has = (...all: string[]) => all.flatMap((p) => [`${p} starts`, p, `${p} waits`, `${p} rise`, `${p} hit`]).every((p) => !tune.pieces[p] || ready!.has(p));
		if (!has('asleep', `asleep ${boss.kind}`)) return this.#before ?? { ...rest, where: 'nests', level: 0 };
		if (boss.dead) return scene;
		// A stage with no piece of its own carries on in the one before, so every stage up to this one counts.
		let stage = 0, goes = '';
		for (let n = 1; n <= boss.stage && has(`stage ${n}`); n++) {
			if (tune.pieces[`stage ${n}`]) goes = `stage ${n}`;
			if (tune.pieces[goes]?.climbs[n] && !ready!.has(`${goes} ${n}`)) break;
			stage = n;
		}
		// While it gets up there's time to make the rest.
		return stage === boss.stage && (lands === undefined || has('wakes')) ? scene : { ...rest, boss: { ...boss, stage } };
	}
	makeRoom(seconds: number, to?: number): void { if (this.#playing) this.#music!.makeRoom(seconds, to); }
}

/** Has notes made off to the side, so a fight never waits for one. Where that can't be done they're made here, one at a time. */
class Workbench {
	readonly #waiting = new Map<number, { done: (x: Float32Array) => void; here: () => void }>();
	#worker: Worker | null = null; #orders = 0;
	/** There's nowhere else to make them. A choir would hold the game up, so nobody sings. */
	lost = false;
	constructor() {
		try {
			this.#worker = new Workshop();
			this.#worker.onmessage = ({ data }: MessageEvent<{ id: number; x: Float32Array }>) => { this.#waiting.get(data.id)?.done(data.x); this.#waiting.delete(data.id); };
			// It's fetched on its own, so it can get lost on the way. Whatever it was asked for is made here.
			this.#worker.onerror = () => { this.#worker = null; this.lost = true; for (const { here } of this.#waiting.values()) here(); this.#waiting.clear(); };
		} catch { this.lost = true; }
	}
	readonly make: Maker = (sound, pitches, rate, seconds, line) => new Promise((done) => {
		const id = this.#orders++, here = () => { if (!line) setTimeout(() => done(make(sounds[sound]!, pitches, rate, seconds)), 4 * id); };
		if (!this.#worker) return here();
		this.#waiting.set(id, { done, here });
		this.#worker.postMessage({ id, sound: sounds[sound], pitches, rate, seconds, line });
	});
}
