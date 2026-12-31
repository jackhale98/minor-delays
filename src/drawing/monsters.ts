import { type Frame, note, type Palette, type Sheet } from '../art/grids.ts';
import type { Wardrobe } from '../art/wear.ts';
import type { Behavior, FightContent } from '../rules/content.ts';
import { aloft, plug } from '../rules/habits.ts';
import { clamp } from '../rules/hits.ts';
import { atDoorway, doorways } from '../rules/parts/doors.ts';
import { comesAt } from '../rules/parts/ends.ts';
import type { Fight, Growth, Happened } from '../rules/state.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';
import { type Painted, SILL } from './rooms.ts';
import type { Sprites } from './sprites.ts';

// What some growth does that no drawing of it can show by itself: a cord to somebody across the room, arms up to a rail, the shadow
// of what's about to land, and a train's door sliding open for whoever's leaving. It goes by what the growth does, and never by its name.

/** The row of a car's picture the grab rail is on, and what a side door's opening takes up: half its width, and its rows. It opens for whoever's leaving once they're as close as `sees`. */
const RAIL = 17, DOOR = { half: 17, top: 20, bottom: 66, slides: 0.3, sees: 40 };
/** How long before it lands something lets go of what it drops, how long it takes somebody to go through a door, and what's taken to get to whoever took it. */
const LASTS = { falls: 0.16, leaves: 0.28, flies: 0.28, frays: 0.35, comes: 0.8, climbs: 0.35, hooks: 0.22, tips: 0.22, lies: 2.2 };
/** How far in from the end of a car the door to the next one is open. */
const SILL_IN = 3;

/** What it's doing, if that's a pose of its own. The rest is in growing.ts. */
export function busy(b: Behavior, e: Growth): string | undefined {
	if (b.do === 'steal' && e.stage >= 2) return 'loot';
	if (b.do === 'mend' && (e.on !== undefined || e.stage === 2)) return 'feed';
	if (b.do === 'hang' && e.stage === 3) return 'fetch';
	return undefined;
}

interface Dressed { id: string; sheet: Sheet }
interface Flying { x: number; y: number; toX: number; toY: number; left: number }

export class Monsters {
	/** The doors that opened last of their own accord, or the two of them, which show what's outside until they're shut. */
	#own: number[] = [];
	#open: number[] = []; #leaving: { kind: string; twist?: string; x: number; y: number; left: boolean; age: number; /** Gone out into the dark, and this is which way the train leaves it behind. */ out?: number }[] = [];
	#taken: Flying[] = []; #cut: Flying[] = []; #hooked: Flying[] = [];
	/** What she's pulled off somebody: over it goes, and then it lies there for a bit. */
	#off: { kind: string; x: number; y: number; way: number; age: number }[] = [];
	constructor(private g: Canvas, private sprites: Sprites, private wardrobe: Wardrobe, private content: FightContent, private palette: Palette, private calm: boolean, private worn: (e: { kind: string; twist?: string; pried?: true }) => Dressed) {}

	happen(h: Happened): void {
		if (h.type === 'leave') this.#leaving.push({ kind: h.kind, x: h.x, y: h.y, left: false, age: 0 });
		if (h.type === 'take') this.#taken.push({ x: h.x, y: h.y - 4, toX: h.toX, toY: h.toY - 10, left: LASTS.flies });
		if (h.type === 'hook') this.#hooked.push({ x: h.x, y: h.y - 12, toX: h.toX, toY: h.toY - 10, left: LASTS.hooks });
		if (h.type === 'pry') this.#off.push({ kind: h.kind, x: h.x, y: h.y, way: Math.sign(h.fromX - h.x) || 1, age: 0 });
		if (h.type === 'cut') this.#cut.push({ x: h.x, y: h.y - 8, toX: h.toX, toY: h.toY - 8, left: LASTS.frays });
	}
	step(fight: Fight, dt: number, back = -1): void {
		const doors = doorways(fight);
		for (const { now } of doors) this.#own = [now.x, now.from ?? now.x];
		for (const h of fight.happened) if (h.type === 'out') this.#leaving.push({ kind: h.kind, x: h.x, y: h.y, left: back > 0, age: 0, out: back });
		const here = (x: number) => (o: { x: number }) => Math.abs(o.x - x) < DOOR.half;
		this.#open = fight.exits.map((x, i) => {
			// They stay all the way open for whatever's holding them. Nothing ever closes on anybody.
			if (doors.some(({ left, now }) => (now.x === x || now.from === x) && left <= 0)) return clamp((this.#open[i] ?? 0) + dt / DOOR.slides, 0, 1);
			const open = fight.growth.some((e) => busy(this.#does(e), e) === 'loot' && Math.hypot(e.x - x, e.y - fight.top) < DOOR.sees) || this.#leaving.some(here(x));
			return clamp((this.#open[i] ?? 0) + (open ? dt : -dt) / DOOR.slides, 0, 1);
		});
		for (const l of this.#leaving) l.age += dt;
		this.#leaving = this.#leaving.filter((l) => l.age < LASTS.leaves);
		for (const list of [this.#taken, this.#cut, this.#hooked]) for (const o of list) o.left -= dt;
		this.#taken = this.#taken.filter((o) => o.left > 0);
		this.#cut = this.#cut.filter((o) => o.left > 0);
		this.#hooked = this.#hooked.filter((o) => o.left > 0);
		for (const o of this.#off) o.age += dt;
		this.#off = this.#off.filter((o) => o.age < LASTS.lies);
	}
	#does(e: { kind: string }): Behavior { return this.content.enemies[e.kind]!.behavior; }
	/** Up out of reach, so it's drawn in here. */
	hangs(e: Growth): boolean { return !e.under && this.content.enemies[e.kind]!.behavior.do === 'hang' && aloft({ content: this.content }, e); }

	/** The side doors, with their two halves apart as far as they've got, and whoever has just gone out or is on the way in. `beyond` draws what's outside, over this much of the room. */
	doors(fight: Fight, { image: room, from }: Pick<Painted, 'image' | 'from'>, beyond: (x: number, y: number, wide: number, high: number) => void = () => {}): void {
		const { g } = this, { half, bottom } = DOOR, high = bottom - DOOR.top, top = DOOR.top + fight.top - SILL;
		this.#open.forEach((open, i) => {
			const x = Math.round(fight.exits[i]!), apart = Math.round(open * (half - 3));
			if (!apart) return;
			block(g, this.palette.K!, x - half, top, half * 2, high);
			if (this.#own.includes(fight.exits[i]!)) { beyond(x - half, top, half * 2, high); this.#climbing(fight, x, apart, top, high); }
			for (const l of this.#leaving) if (Math.abs(l.x - x) < half) {
				g.save();
				g.beginPath();
				g.rect(x - apart, top, apart * 2, high);
				g.clip();
				if (l.out === undefined) g.globalAlpha = 1 - l.age / LASTS.leaves;
				const worn = this.worn(l), s = this.sprites.growth(worn, l.out === undefined ? 'loot' : worn.sheet.frames.hurt ? 'hurt' : 'move1', l.left);
				g.drawImage(s.image, Math.round(l.x + (l.out ?? 0) * l.age * l.age * 900) + s.x, Math.round(l.y - l.age * (l.out === undefined ? 30 : 70)) + s.y);
				g.restore();
			}
			g.drawImage(room, x - half + apart - from, top, half - apart, high, x - half, top, half - apart, high);
			g.drawImage(room, x - from, top, half - apart, high, x + apart, top, half - apart, high);
			for (const side of [-1, 1]) block(g, this.palette.k!, x + side * apart - (side < 0 ? 1 : 0), top, 1, high);
		});
	}

	/** Whoever's about to come in through an open door, up over the sill from outside. */
	#climbing(fight: Fight, x: number, apart: number, top: number, high: number): void {
		const { g } = this;
		g.save();
		g.beginPath();
		g.rect(x - apart, top, apart * 2, high);
		g.clip();
		for (const m of fight.coming) if (atDoorway({ fight }, m)) { const s = this.sprites.growth(this.worn(m), 'move1', m.x > x); g.drawImage(s.image, Math.round(m.x) + s.x, Math.round(m.y + clamp(m.left / 0.35, 0, 1) * 16) + s.y); }
		g.restore();
	}
	/** Whoever's coming in through the door at an end, over the sill. */
	#stepping(m: { kind: string; x: number; y: number; left: number }, end: number): void {
		const { g } = this, way = end ? -1 : 1, s = this.sprites.growth(this.worn(m), 'move1', end > 0);
		g.save();
		g.beginPath();
		g.rect(end ? end - 60 - SILL_IN : SILL_IN, m.y - 60, 60, 80);
		g.clip();
		g.drawImage(s.image, Math.round(m.x - way * clamp(m.left / LASTS.climbs, 0, 1) * 24) + s.x, Math.round(m.y) + s.y);
		g.restore();
	}

	/** Warnings on the floor: where something's about to land, and which way a plug is about to go. */
	floor(fight: Fight): void {
		const { g, palette } = this;
		for (const { kind, x, y, way, age } of this.#off) {
			const shell = this.wardrobe.shell(fight.wears[kind]), tips = clamp(age / LASTS.tips, 0, 1);
			if (!shell) continue;
			const s = this.sprites.growth(shell, tips < 1 ? 'off' : 'down', way < 0);
			g.globalAlpha = clamp((LASTS.lies - age) / 0.4, 0, 1);
			g.drawImage(s.image, Math.round(x + way * (8 + tips * 14)) + s.x, Math.round(y + 2 - Math.sin(tips * Math.PI) * 8) + s.y);
			g.globalAlpha = 1;
		}
		for (const e of fight.growth) {
			const b = this.#does(e);
			if (b.do === 'hang' && this.hangs(e)) {
				// It grows until it's as big as what it'll hit, and turns white when it's on its way.
				const part = e.stage === 1 ? clamp(1 - e.timer / b.windup, 0, 1) : 0, wide = e.stage === 1 ? 5 + (b.reach - 5) * part : 5, [x, y] = e.stage === 1 ? [e.ax, e.ay] : [e.x, e.y];
				g.globalAlpha = e.stage === 1 ? 0.45 + part * 0.25 : 0.35;
				oval(g, '#04161b', x, y, wide, wide * 0.6);
				g.globalAlpha = 1;
				if (e.stage === 1) ring(g, e.timer < 0.3 ? '#ffffff' : palette.P!, x, y, b.reach, b.reach * 0.6);
			}
			if (b.do === 'mend' && e.stage === 1 && !e.asleep) { const set = e.timer < 0.3; for (let i = 10; i < b.range; i += set ? 5 : 8) block(g, set ? '#ffffff' : palette.o!, e.x + e.ax * i, e.y - 3 + e.ay * i, 2, 2); }
		}
	}

	/** Somebody hanging from the rail, on the way down from it, or on the way back. */
	hang(fight: Fight, e: Growth): void {
		const b = this.#does(e) as Extract<Behavior, { do: 'hang' }>, { sheet } = this.worn(e), high = note(sheet.notes, 'high', 24), left = e.face < 0;
		const part = e.stage === 2 ? e.timer / b.climbs : e.stage === 4 ? 1 - e.timer / b.climbs : 1, up = high * clamp(part, 0, 1), free = e.stage === 2 || (e.stage === 1 && e.timer < LASTS.falls);
		const sway = this.calm || e.stage ? 0 : Math.sin(e.phase * 4), pose = e.stage === 1 ? 'poised' : `move${1 + Math.floor(e.phase * note(sheet.notes, 'rate', 4)) % 2}`;
		this.#reach(free ? { id: e.kind, sheet: this.wardrobe.bare(e.kind) } : this.worn(e), pose, e.x + sway, e.y - up, left);
		if (!free) return;
		// It has let go of what it was holding, so that's drawn by itself: in the air, and then where it lies.
		const air = e.stage === 1 ? clamp(e.timer / LASTS.falls, 0, 1) : 0, how = this.wardrobe.bare(e.kind).frames[air ? pose : 'fetch']!.notes.shell ?? [], shell = this.wardrobe.shell(fight.wears[e.kind]);
		if (!shell) return;
		const s = this.sprites.growth(shell, String(how.find((h) => typeof h === 'string' && shell.sheet.frames[h]) ?? ''), left);
		this.g.drawImage(s.image, Math.round(e.x + (air ? 0 : 7 * e.face)) + s.x, Math.round(e.y - high * air * air) + s.y);
	}
	/** One that's on its way in comes down off the rail, or in from the next car. */
	comes(fight: Fight, m: { kind: string; x: number; y: number; left: number }): boolean {
		if (atDoorway({ fight }, m)) return true;
		const end = comesAt(fight, m);
		if (end !== undefined) { this.#stepping(m, end); return true; }
		if (this.#does(m).do !== 'hang') return false;
		const { g } = this, { sheet } = this.worn(m);
		g.save();
		g.beginPath();
		g.rect(m.x - 60, RAIL - 2, 120, 200);
		g.clip();
		this.#reach(this.worn(m), 'move1', m.x, m.y - note(sheet.notes, 'high', 24) - (m.y - RAIL) * clamp(m.left / LASTS.comes, 0, 1), false);
		g.restore();
		return true;
	}
	/** Draws it with one row of its arms as many times as it takes to get to the rail. */
	#reach(what: Dressed, pose: string, x: number, y: number, left: boolean): void {
		const { g } = this, s = this.sprites.growth(what, pose, left), at = Math.round(x) + s.x, top = Math.round(y) + s.y, frame: Frame = what.sheet.frames[pose]!;
		const row = note(what.sheet.notes, 'arms', 0) - frame.rows.length - s.y, more = top - RAIL, { width, height } = s.image;
		if (more <= 0) { g.drawImage(s.image, at, top); return; }
		g.drawImage(s.image, 0, 0, width, row, at, RAIL, width, row);
		g.drawImage(s.image, 0, row, width, 1, at, RAIL + row, width, more);
		g.drawImage(s.image, 0, row, width, height - row, at, top + row, width, height - row);
	}

	/** Cords go over everybody, and over the dark, so they can be found in a crowd. */
	cords(fight: Fight, place: (e: Growth) => { x: number; y: number }): void {
		const { g, palette } = this;
		for (const e of fight.growth) {
			const b = this.#does(e);
			if (b.do !== 'mend' || e.asleep) continue;
			const fed = e.on === undefined ? undefined : fight.growth.find((o) => o.id === e.on), at = place(e), { sheet } = this.worn(e), { rows, notes } = sheet.frames.feed!, out = note(notes, 'cord', 0) - Math.floor(rows[0]!.length / 2);
			const x = at.x + (e.face < 0 ? -out : out), y = at.y + note(notes, 'cord', 0, 1) - rows.length;
			if (fed) {
				const to = place(fed), far = Math.hypot(to.x - x, to.y - y);
				this.#cord(x, y, to.x, to.y - 8, Math.max(2, 15 * (1 - far / b.cord)), this.calm ? 0.5 : fight.time * 1.4);
				// The plug, in whoever it's feeding.
				block(g, palette.k!, to.x - 3, to.y - 11, 6, 6);
				block(g, palette.o!, to.x - 2, to.y - 10, 4, 4);
				block(g, palette.y!, to.x - 1, to.y - 9, 2, 2);
			} else if (e.stage === 2) {
				const tip = plug(e, b);
				this.#cord(x, y, tip.x, tip.y - 6, 2);
				block(g, palette.k!, tip.x - 4, tip.y - 10, 8, 8);
				block(g, palette.o!, tip.x - 3, tip.y - 9, 6, 6);
				block(g, palette.w!, tip.x - 1 + Math.sign(e.ax) * 4, tip.y - 8, 2, 1);
				block(g, palette.w!, tip.x - 1 + Math.sign(e.ax) * 4, tip.y - 5, 2, 1);
				if (!this.calm) for (let i = 0; i < 2; i++) block(g, '#ffffff', tip.x + (Math.random() - 0.5) * 14, tip.y - 6 + (Math.random() - 0.5) * 12, 1, 1);
			}
		}
		// Pulled out, the two halves drop.
		for (const c of this.#cut) {
			const gone = 1 - c.left / LASTS.frays, midX = (c.x + c.toX) / 2, midY = (c.y + c.toY) / 2;
			for (const [fromX, fromY] of [[c.x, c.y], [c.toX, c.toY]] as const) this.#cord(fromX, fromY, fromX + (midX - fromX) * (1 - gone), midY + gone * 14, 3);
		}
		// Her line, out to what it caught.
		for (const h of this.#hooked) {
			for (const [color, wide] of [[palette.k!, 3], [palette.c!, 1]] as const) { g.fillStyle = color; line(h.x, h.y, h.toX, h.toY, (a, b) => g.fillRect(a - (wide >> 1), b - (wide >> 1), wide, wide)); }
			block(g, palette.w!, h.toX - 2, h.toY - 2, 5, 4);
		}
		for (const t of this.#taken) for (let i = 0; i < 4; i++) {
			const part = clamp(1 - t.left / LASTS.flies - i * 0.08, 0, 1);
			block(g, i ? palette.a! : '#ffffff', t.x + (t.toX - t.x) * part - 1, t.y + (t.toY - t.y) * part - Math.sin(part * Math.PI) * 12, i ? 2 : 3, i ? 2 : 3);
		}
	}
	/** A sagging cord, two pixels thick with a dark edge, and what's running along it if anything is. */
	#cord(x: number, y: number, toX: number, toY: number, sags: number, runs?: number): void {
		const { g, palette } = this, at = (part: number) => [x + (toX - x) * part, y + (toY - y) * part + Math.sin(part * Math.PI) * sags] as const, n = 10;
		for (const [color, off, thick] of [[palette.k!, -1, 4], [palette.o!, 0, 2]] as const) {
			g.fillStyle = color;
			for (let i = 0; i < n; i++) line(...at(i / n), ...at((i + 1) / n), (a, b) => g.fillRect(a + off, b + off, thick, thick));
		}
		if (runs !== undefined) for (let i = 0; i < 4; i++) { const [a, b] = at((runs + i / 4) % 1); block(g, palette.y!, a - 1, b - 1, 4, 4); block(g, '#ffffff', a, b, 2, 2); }
	}
	/** Whether a cord is mending it. */
	fed(fight: Fight, e: Growth): boolean { return fight.growth.some((o) => o.on === e.id); }
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		return [...this.#open.flatMap((open, i): [number, number, number][] => (open ? [[fight.exits[i]!, 48, Math.round(46 * open)]] : [])), ...fight.growth.flatMap((e): [number, number, number][] => {
			if (this.hangs(e)) return [[e.x, e.y - 34, 26], ...(e.stage === 1 ? [[e.ax, e.ay, 26] as [number, number, number]] : [])];
			return this.fed(fight, e) ? [[e.x, e.y - 8, 24]] : [];
		})];
	}
}
