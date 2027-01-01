import type { Scene } from '../music/conductor.ts';
import { beaten } from '../rules/beyond.ts';
import { body, bossOf } from '../rules/boss.ts';
import type { FightContent } from '../rules/content.ts';
import { atPlatform, safe } from '../rules/fight.ts';
import { clamp } from '../rules/hits.ts';
import type { Fight, Outcome, Run } from '../rules/state.ts';
import { trackOf } from '../rules/track.ts';
import type { Band } from './band.ts';
import type { Dot } from './railway.ts';
import type { Speaker } from './speaker.ts';

// What the music follows. The rules know nothing of it, and the notes themselves come once the page is up.

/** What the game knows that the music could want. */
export interface Going {
	run: Run; content: FightContent;
	/** The next stop's id. */
	next: string | null;
	/** She's sitting on a train with its lights on, and it stops at the next station. */
	stops: boolean;
	/** Seconds until the next train's doors open here, 0 while they are, or null if nobody knows or a menu is holding it. */
	doors: number | null;
	/** How full that train is. */
	load: string | undefined;
	/** The shift has ended, and its last screen is up. */
	ended: boolean;
}
/** The moment, as the music wants it. `left` is seconds from now. */
export type Moment = Omit<Scene, 'lands' | 'trains' | 'stations'> & { left?: number };

/** At home with the lights on it plays its own tune until a train is this close, in seconds, unless it's already too close to say so. */
const NEAR = 18, TOO_NEAR = 8;
/** How full the music gets with nothing to fight and with each growth that's awake. Usually there's one. Five is a bad day. */
const CALM = 22, EACH = 16;
/** How far she is from a boss that's asleep when she first hears more of it, how close she is when there's no more to hear, and how much that adds. */
const HEARS = { from: 300, to: 100, adds: 18 };
/** How much each lit station adds as she rides by it. */
const PAST = 20;
/**
 * How long a boss's own tune gives way to a warning, in seconds, and how much of it's left. On a ride the brakes come once and everything makes way for them. At a boss they can come
 * every few seconds, and it's the tune that carries the fight.
 */
export const NUDGE = { lasts: 0.35, to: 0.75 };
/** How a fight ends with the lights coming on. */
const WON: (Outcome | null)[] = ['lit', 'steady', 'cleared'];
/** How fast it empties again, a second. Otherwise it would come and go with every kill. */
const EMPTIES = 7;

/** What to play. `was` is what's playing now. */
export function moment({ run, content, content: { shifts }, next, stops, doors, load, ended }: Going, was: Scene['where'] | null): Moment | null {
	const f = run.fight;
	if (!f) return null;
	const full = Object.keys(shifts.loads).sort((a, b) => shifts.loads[a]!.growth - shifts.loads[b]!.growth), as = (id: string | undefined) => (id === undefined ? 1 : Math.min(2, Math.max(0, full.indexOf(id))) as Scene['late']);
	const awake = f.growth.filter((e) => !e.dead && !e.nest && !e.asleep).length, all = f.growth.filter((e) => !e.dead && !e.nest).length, fight = f.over || f.boss?.gone !== undefined || (f.boss?.within && f.boss.wakes === null) ? 0 : f.boss?.id != null ? 100 : Math.min(100, CALM + EACH * awake), late = as(run.train?.load), wait = { late: as(load), ...(doors === null ? {} : { left: doors }) };
	if (ended ? run.end !== 'home' : f.over === 'down') return { where: 'down', level: 0, late };
	if (ended) return { where: 'home', level: lit(run), late };
	if (f.boss && tuneOf(content, f.boss.kind)) {
		const { kind, stage, wakes, id } = f.boss;
		return { where: 'boss', level: fight + (wakes === null && id === null ? HEARS.adds * clamp((HEARS.from - Math.hypot(f.player.x - f.boss.x, f.player.y - f.boss.y)) / (HEARS.from - HEARS.to), 0, 1) : 0), late: 1, boss: { kind, stage: id === null ? 0 : stage + 1, dead: id !== null && !body(f), waits: run.phase === 'choose' }, ...(id === null && wakes !== null && { left: wakes }) };
	}
	// Once it's there it goes on as it was, for as long as she takes to choose.
	if (f.calm) return { where: 'sit', level: PAST * Math.floor((1 - Math.max(0, f.left) / f.length) * run.going.length + 0.01), late, ...(f.over ? {} : { left: f.left, every: f.length / run.going.length, stops }) };
	if (f.kind === 'car' || f.kind === 'bus') return { where: 'ride', level: fight, late, left: f.left, homeward: run.homes.includes((run.phase === 'fight' ? next : run.at.station) ?? '') };
	if (f.kind === 'tunnel') return { where: 'tunnel', level: all ? 100 * awake / all : 0, late };
	if (f.kind === 'passage') return { where: 'home', level: lit(run), late: 1 };
	// Once she's done with a place it's calm all the way out of it: the platform's own tune, with hardly anyone playing. The rest are waiting for her upstairs.
	if (!atPlatform(f)) return !awake && (WON.includes(f.over) || safe(f) || beaten(content, run)) ? { where: 'lit', level: 0, ...wait } : { where: 'nests', level: fight, late };
	if (!safe(f)) return { where: 'platform', level: fight, ...wait };
	if (f.kind !== 'home') return { where: 'lit', level: 100, ...wait };
	const coming = doors !== null && doors <= NEAR && (was === 'platform' || (doors > TOO_NEAR && f.time > NEAR - TOO_NEAR));
	return coming ? { where: 'platform', level: 0, ...wait } : { where: 'home', level: lit(run), late: 1 };
}
const tuneOf = ({ enemies }: FightContent, kind: string | undefined): string | undefined => (kind === undefined ? undefined : enemies[kind]!.tune);
/** The boss in a room that a passage leads to, if she hasn't taken it back yet. */
const through = ({ rooms }: FightContent, { fight, won }: Run): string | undefined => Object.values(rooms[fight!.room]?.leads ?? {}).flatMap(({ room }) => (won.includes(room) ? [] : rooms[rooms[room]!.before ?? '']?.boss ?? [])).at(0);
/** The tune of the boss that's in here, or at the end of wherever she is. It's got ready on the way there. */
export function ahead({ run, content, ended }: Pick<Going, 'run' | 'content' | 'ended'>): string | undefined {
	if (ended || !run.fight) return undefined;
	return tuneOf(content, run.fight.boss?.kind ?? (run.beyond && !beaten(content, run) ? bossOf(content, run.beyond.place) : through(content, run)));
}
/** Whether a fight that's over dies down first, in case it isn't. There's no need where the lights have come on, or once she's out of there. */
const diesDown = (f: Fight): boolean => !atPlatform(f) && !WON.includes(f.over);
/** How much of the line is lit, past home. */
const lit = (run: Run): number => { const { stations } = trackOf(run); return 100 * stations.filter((id) => id !== run.home && run.lit.includes(id)).length / Math.max(1, stations.length - 1); };

/** Keeps the band up with the game. Nothing in it runs by itself: the game calls it as it draws, so when the game stops, it does. */
export class Soundtrack {
	#band: Band | null = null;
	/** Whether it's here or on its way, and whether it got lost on the way last time. */
	#asked = false; #lost = false;
	#where: Scene['where'] | null = null;
	#level = 0; #before = 0;
	constructor(private speaker: Speaker) {}

	/** Fetches the band. Call it once the page is up, if there's going to be any sound. Without it the game's own sounds carry on alone. */
	load(): void {
		if (this.#asked) return;
		this.#asked = true;
		this.#lost = false;
		void import('./band.ts').then(({ Band }) => (this.#band = new Band()), () => { this.#asked = false; this.#lost = true; });
	}
	/** Fetches it again if it didn't get here, as it won't where there's no signal. */
	again(): void { if (this.#lost) this.load(); }
	/** Ten times a second or so. `going` and `trains` are only asked for if anyone's listening. */
	follow(going: () => Going | null, trains: () => Pick<Dot, 'at' | 'direction'>[], stations: number): void {
		const now = performance.now();
		if (this.#band && this.speaker.awake && now - this.#before >= 80) this.#try((band) => this.#play(band, now, going(), trains, stations));
	}
	/** The game goes on whatever happens to the music. Something that's gone wrong once would only go wrong again, so that's the end of it. */
	#try(what: (band: Band) => void): void { try { if (this.#band) what(this.#band); } catch { this.#band = null; } }
	#play(band: Band, now: number, g: Going | null, trains: () => Pick<Dot, 'at' | 'direction'>[], stations: number): void {
		const { speaker } = this, passed = Math.min(1, (now - this.#before) / 1000), next = g && moment(g, this.#where);
		this.#before = now;
		if (!next) return;
		const m = next.where === 'lit' && this.#where === 'nests' && this.#level > CALM && diesDown(g.run.fight!) ? { ...next, where: 'nests' as const } : next;
		this.#level = m.where === this.#where ? Math.max(m.level, this.#level - EMPTIES * passed) : m.level;
		this.#where = m.where;
		const { left, ...rest } = m;
		band.play(speaker.context!, speaker.mix!.music, { ...rest, level: this.#level, trains: trains(), stations, ...(left === undefined ? {} : { lands: speaker.context!.currentTime + left }) }, ahead(g));
	}
	/** Dips for a warning, and hardly at all in a boss's own tune. */
	makeRoom(seconds: number): void { if (this.speaker.awake) this.#try((band) => (this.#where === 'boss' ? band.makeRoom(NUDGE.lasts, NUDGE.to) : band.makeRoom(seconds))); }
}
