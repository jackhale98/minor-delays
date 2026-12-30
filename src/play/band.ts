import type { Scene } from '../music/conductor.ts';
import { sounds, tunes } from '../music/index.ts';
import { make } from '../music/make.ts';
import { type Maker, Music, piecesFor } from '../music/player.ts';
import Workshop from './notes.ts?worker';

// The tune and everything that plays it. It's big, so it comes on its own after the page.

/** The order the rest of the notes are made in, once wherever she is has been seen to. */
const PLACES = ['home', 'platform', 'ride', 'sit', 'down', 'tunnel', 'nests', 'lit'] as const;
/** How long it's quiet after the lights go, in seconds, when a train runs on past the last lit station. */
const DARK = 0.9;

export class Band {
	readonly #tune = Object.values(tunes)[0]!;
	#music: Music | null = null;
	#playing = false;
	#scene: Scene | null = null;

	/** Tells it what's going on, and lines up what comes next. The first time, it makes the notes it needs and starts when they're ready. */
	play(context: AudioContext, to: AudioNode, scene: Scene): void {
		const was = this.#scene?.where;
		this.#scene = scene;
		if (!this.#music) { this.#music = new Music(context, sounds, maker(), to); this.#start(this.#music, scene).catch(() => {}); }
		if (!this.#playing) return;
		this.#music.tell(scene);
		if (scene.where === 'down' && was !== 'down') this.#music.powerCut();
		if (scene.where === 'ride' && was === 'sit') this.#music.powerCut(DARK);
		this.#music.step();
	}
	async #start(music: Music, { where }: Scene): Promise<void> {
		await music.prepare(this.#tune, piecesFor(this.#tune, where));
		music.tell(this.#scene!);
		music.play(this.#tune);
		this.#playing = true;
		for (const place of PLACES) await music.prepare(this.#tune, piecesFor(this.#tune, place));
	}
	makeRoom(seconds: number): void { if (this.#playing) this.#music!.makeRoom(seconds); }
}

/** Has notes made off to the side, so a fight never waits for one. Where that can't be done they're made here, one at a time. */
function maker(): Maker {
	const waiting = new Map<number, { done: (x: Float32Array) => void; here: () => void }>();
	let workshop: Worker | null = null, orders = 0;
	try {
		workshop = new Workshop();
		workshop.onmessage = ({ data }: MessageEvent<{ id: number; x: Float32Array }>) => { waiting.get(data.id)?.done(data.x); waiting.delete(data.id); };
		// It's fetched on its own, so it can get lost on the way. Whatever it was asked for is made here.
		workshop.onerror = () => { workshop = null; for (const { here } of waiting.values()) here(); waiting.clear(); };
	} catch { /* they're made here */ }
	return (sound, pitches, rate, seconds, line) => new Promise((done) => {
		const id = orders++, here = () => void setTimeout(() => done(make(sounds[sound]!, pitches, rate, seconds, line)), 4 * id);
		if (!workshop) return here();
		waiting.set(id, { done, here });
		workshop.postMessage({ id, sound: sounds[sound], pitches, rate, seconds, line });
	});
}
