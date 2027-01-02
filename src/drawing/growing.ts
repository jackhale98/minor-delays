import { note, type Notes, type Sheet } from '../art/grids.ts';
import { isBoss } from '../rules/boss.ts';
import type { FightContent } from '../rules/content.ts';
import { apart } from '../rules/hits.ts';
import { over } from '../rules/growth.ts';
import type { Fight, Growth, Happened, ThingHere } from '../rules/state.ts';
import { busy } from './monsters.ts';
import { BEAT } from './waking.ts';

// What growth looks like from moment to moment. The rules say what it's doing, and this remembers the rest: when it was hit, which door it came out of, and what's left of it.

interface Seen { kind: string; twist?: string; pried?: true; x: number; y: number; left: boolean; doing: string; since: number; hurt: number; strike: number; /** Seconds until it's out of the nest, and how far the door is from where the rules have it. */ out: number; doorX: number; doorY: number; /** How high up something solid it has climbed, and how far down the screen it's drawn at once it's on top. */ up: number; onto: number }
/** Growth that has just died. The rules have forgotten it. */
export interface Dying { kind: string; twist?: string; /** She'd had what it wears off it. */ pried?: true; x: number; y: number; left: boolean; /** Less than 0 and it's still waiting to go. */ age: number; /** What it goes into, if it does. */ into?: { x: number; y: number }; /** On top of something, how far down the screen that is. */ onto?: number }

/** How long each lasts, in seconds. */
const LASTS = { frame: 0.12, hurt: 0.2, spit: 0.3, strike: 0.18, loaded: 0.5, warned: 0.3, out: 0.4, dying: 0.13, rests: 0.35 };
/**
 * Something that only touches you gets ready when it's near, and opens up when it's about to touch you. It has to get `more` pixels further away again to change back.
 * Only the first few open up, or a crowd would all shout at once. After one of them gets you, the rest can't hurt you for a moment anyway.
 */
const NEAR = { ready: 32, poised: 19, more: 5, first: 3 };

/**
 * Shut in, growth climbs over what's in its way, which the rules only know as walking through it. So it goes up one side, over the top and down the other.
 * It's at the top once it's this far in, and it goes up and down this fast, in game pixels a second. The top is seen from above, so it's this deep.
 */
const CLIMB = { by: 0.4, pace: 240, deep: 0.15 };

/** How many go into a boss on each beat as it wakes. They're all gone in a bar. */
const EACH = 2;
const LOOPS = new Set(['move', 'ready', 'rush', 'locked', 'shut']);
const count = (sheet: Sheet, name: string) => { let n = 0; while (sheet.frames[name + (n + 1)]) n++; return n; };
/** The last moment of a death lasts as long as the art says. */
export const gone = (notes: Notes) => LASTS.dying * 2 + note(notes, 'rests', LASTS.rests);

export class Growing {
	readonly #seen = new Map<number, Seen>();
	dying: Dying[] = [];
	constructor(readonly content: FightContent, /** How high the top of something is above where it stands. */ readonly tall: (t: ThingHere) => number = () => 0) {}

	/** Something that happened, moved to where the picture shows it. */
	happen(h: Happened, fight: Fight): Happened {
		// What the big one does is drawn in boss.ts.
		if ('kind' in h && isBoss(this.content, h.kind)) return h;
		if (h.type === 'hit' || h.type === 'die') {
			const m = this.#seen.get(h.id);
			if (h.type === 'die') this.dying.push({ kind: h.kind, twist: m?.twist, ...(m?.pried && { pried: true as const }), x: h.x, y: h.y - (m?.up ?? 0), left: m?.left ?? false, age: h.into ? -((this.dying.filter((d) => d.into).length % (EACH * 4)) + 0.5) * BEAT / EACH : 0, ...(m?.onto && { onto: m.onto }), ...(h.into && { into: h.into }) });
			else if (m) m.hurt = LASTS.hurt;
			if (m?.up) return { ...h, y: h.y - m.up };
		} else if (h.type === 'pry') {
			const m = this.#seen.get(h.id);
			if (m) m.pried = true;
		} else if (h.type === 'spawn') {
			// It comes out of the front of a nest and not through the side. Anything headed round the back is out of sight already.
			const nest = fight.growth.find((n) => n.id !== h.id && this.content.enemies[n.kind]!.rooted && Math.abs(n.x - h.x) < 19 && Math.abs(n.y - h.y) < 13), e = fight.growth.find((n) => n.id === h.id);
			if (!nest || !e || (h.y < nest.y - 4 && Math.abs(h.x - nest.x) < 13)) return h;
			const door = { x: nest.x, y: nest.y + 4 };
			this.#seen.set(h.id, { ...this.#look(e), out: LASTS.out, doorX: door.x - h.x, doorY: door.y - h.y });
			return { ...h, ...door };
		} else if (h.type === 'hurt') {
			// The rules don't say which one it was, so it's the nearest that could have.
			const [e] = this.#closest(fight).filter((n) => apart(n, h) < this.content.enemies[n.kind]!.size + 8), m = e && this.#seen.get(e.id);
			if (m) m.strike = LASTS.strike;
		}
		return h;
	}
	/** What hurts by touching her and is ready to, nearest first. */
	#closest(fight: Fight): Growth[] {
		return fight.growth.filter((e) => ['chase', 'follow'].includes(this.content.enemies[e.kind]!.behavior.do) && !e.asleep && e.stun <= 0).sort((a, b) => apart(a, fight.player) - apart(b, fight.player));
	}
	#look(e: Growth): Seen { return { kind: e.kind, twist: e.twist, ...(e.pried && { pried: true as const }), x: e.x, y: e.y, left: this.left(e), doing: 'move', since: 0, hurt: 0, strike: 0, out: 0, doorX: 0, doorY: 0, up: 0, onto: 0 }; }
	/** As high as it should be by now, given how far over things it is. */
	#climb(e: Growth, m: Seen, fight: Fight, dt: number): void {
		let up = 0;
		m.onto = 0;
		for (const t of e.round?.over || m.up ? fight.things : []) {
			const part = Math.min(1, over(this.content, e, t) / CLIMB.by), top = this.tall(t) - 2 + (e.y - t.y) * (1 - CLIMB.deep);
			if (!part) continue;
			up = Math.max(up, part * part * (3 - 2 * part) * top);
			// From behind, it comes into sight at the top.
			if (m.up > top - 4) m.onto = Math.max(m.onto, t.y + 0.1);
		}
		m.up += Math.max(-CLIMB.pace * dt, Math.min(CLIMB.pace * dt, up - m.up));
	}

	/** After each step of the rules, once everything that happened has been told. */
	step(fight: Fight, dt: number): void {
		const here = new Set<number>(), p = fight.player, open = new Set<number>();
		// Nothing warns her while it can't hurt her, and then she isn't hidden behind it. One that's already open keeps its turn.
		if (p.safe < LASTS.warned) {
			const already = (e: Growth) => this.#seen.get(e.id)?.doing === 'poised', close = this.#closest(fight).filter((e) => apart(e, p) < NEAR.poised + (already(e) ? NEAR.more : 0));
			for (const e of [...close.filter(already), ...close.filter((e) => !already(e))].slice(0, NEAR.first)) open.add(e.id);
		}
		for (const e of fight.growth) {
			let m = this.#seen.get(e.id);
			if (!m) this.#seen.set(e.id, m = this.#look(e));
			here.add(e.id);
			m.hurt -= dt;
			// Whatever a hit stuns stays hurt until it can move.
			if (m.hurt > 0) m.hurt = Math.max(m.hurt, e.stun);
			m.out -= dt;
			m.strike -= dt;
			m.since += dt;
			m.left = this.left(e);
			this.#climb(e, m, fight, dt);
			const doing = this.#doing(e, m, apart(e, p), open.has(e.id), fight.key?.on === 'cabinet' && fight.key.id === e.id);
			if (doing !== m.doing) Object.assign(m, { doing, since: 0 });
		}
		for (const id of this.#seen.keys()) if (!here.has(id)) this.#seen.delete(id);
		for (const d of this.dying) d.age += dt;
	}
	/** When several things are going on, a warning always wins. */
	#doing(e: Growth, m: Seen, far: number, open: boolean, locked: boolean): string {
		const { behavior: b } = this.content.enemies[e.kind]!;
		if (locked) return 'locked';
		if (e.asleep) return 'asleep';
		if (b.do === 'lunge' && e.stage === 2 && e.timer > 0) return Math.abs(e.ay) > Math.abs(e.ax) ? e.ay < 0 ? 'rush-up' : 'rush-down' : 'rush';
		if (e.stage === 1 || (b.do === 'breed' && e.second < LASTS.loaded) || open) return 'poised';
		if (m.strike > 0) return 'strike';
		if ((b.do === 'spit' && e.stage === 0 && e.timer > b.every - LASTS.spit) || (b.do === 'breed' && e.second > b.ringEvery - LASTS.spit)) return 'spit';
		if (m.hurt > 0) return 'hurt';
		const pose = busy(b, e);
		if (pose) return pose;
		return b.do === 'chase' && e.stun <= 0 && far < NEAR.ready + (m.doing === 'ready' || m.doing === 'poised' ? NEAR.more : 0) ? 'ready' : 'move';
	}

	/** Something rooted doesn't turn round. */
	left(e: Growth): boolean { return e.face < 0 && !this.content.enemies[e.kind]!.rooted; }
	/** It goes dark for a moment when it spits. */
	spent(e: Growth): boolean { return this.#seen.get(e.id)?.doing === 'spit'; }
	/** The frame it's in, for one with its door `shut` or not, seen from this `side`. Drawings that come in several start at the first and stay on the last, except the ones that go round. */
	frame(e: Growth, sheet: Sheet, shut = false, side = ''): string {
		const m = this.#seen.get(e.id), doing = m?.doing ?? (e.asleep ? 'asleep' : 'move'), worn = (e.health < e.full / 2 ? ['worn-', ''] : ['']).map((w) => side + w);
		// A flinch isn't worth looking unhurt for. A warning is.
		const flinch = doing === 'hurt' && worn.length > 1 && !count(sheet, `${side}worn-hurt`) && !sheet.frames[`${side}worn-hurt`] && count(sheet, `${side}worn-move`);
		for (const name of new Set(shut ? [`shut-${doing}`, 'shut', 'locked'] : flinch ? ['move'] : [doing, 'move'])) for (const w of worn) {
			const n = count(sheet, w + name), at = ['move', 'locked', 'shut'].includes(name) ? (e.asleep ? 0 : Math.floor(e.phase * note(sheet.notes, 'rate', 4))) : Math.floor((m?.since ?? 0) / LASTS.frame);
			if (sheet.frames[w + name]) return w + name;
			if (n) return w + name + (1 + (LOOPS.has(name) ? at % n : Math.min(at, n - 1)));
		}
		return `${side}move1`;
	}
	last(d: Dying, side = ''): string { return side + (d.age < 0 ? 'move1' : `dying${Math.min(3, 1 + Math.floor(d.age / LASTS.dying))}`); }
	/** Where to draw it, and the depth to draw it at: on its way out of a nest it's in front of the nest, and on top of something it's in front of that. */
	place(e: Growth): { x: number; y: number; depth: number } {
		const m = this.#seen.get(e.id);
		if (!m || m.out <= 0) return { x: e.x, y: e.y - (m?.up ?? 0), depth: Math.max(e.y, m?.onto ?? 0) };
		const part = m.out / LASTS.out, y = e.y + m.doorY * part;
		return { x: e.x + m.doorX * part, y, depth: Math.max(y, e.y + m.doorY) };
	}
}
