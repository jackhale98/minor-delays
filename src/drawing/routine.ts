import type { Art } from '../art/check.ts';
import { note } from '../art/grids.ts';
import type { FightContent } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import { BEND, DOORWAY, PASSING } from '../rules/routine.ts';
import type { Alongside, Fight, Growth, Happened, ThingHere } from '../rules/state.ts';
import { block, type Canvas, line, ring } from './paint.ts';
import type { Sprites } from './sprites.ts';

// What a car does of its own accord, on screen: the lamps over a pair of doors that's about to open and the air going out of it, the
// screens on the walls, and the lights of a train on the next track. The doors themselves slide in monsters.ts.

/** The lamps over each half of a pair of doors: the rows they're on, and how far from the middle they start and stop. */
const OVER = { top: 19, high: 3, from: 4, to: 20 };
/** How long a picture stays up on a screen before the next, and how long a flash lights up the car. */
const SCREEN = { each: 2.6, flash: 0.22 };
/** How far off each side of the car the other train's headlight starts and stops, and how much of the floor it lights up. */
const BEAM = { from: 90, reach: 74 };

export class Routine {
	#flashes: { x: number; y: number; reach: number; left: number }[] = [];
	readonly #ads = new Map<string, string[]>();
	constructor(private g: Canvas, private art: Art, private sprites: Sprites, private content: FightContent, private calm: boolean) {}

	happen(h: Happened): void { if (h.type === 'flash') this.#flashes.push({ x: h.x, y: h.y, reach: h.size, left: SCREEN.flash }); }
	step(dt: number): void {
		for (const f of this.#flashes) f.left -= dt;
		this.#flashes = this.#flashes.filter((f) => f.left > 0);
	}
	/** On the wall, so it's drawn with that and not with what stands on the floor. */
	hung(t: ThingHere): boolean { return !!this.art.things[t.kind]?.notes.wall; }

	/** Flat on the wall behind everybody. `place` is where growth is drawn. */
	walls(fight: Fight, place: (e: Growth) => { x: number; y: number }): void {
		const { g, art: { palette } } = this, d = fight.doorway;
		for (const t of fight.things) if (this.hung(t)) this.#screen(fight, t, place);
		if (!d) return;
		// Blinking until it opens, and then on for as long as it is.
		const on = d.warns <= 0 || this.calm || Math.floor(d.warns * 7) % 2 === 0;
		for (const x of [d.x - OVER.to, d.x + OVER.from]) { block(g, palette.k!, x - 1, OVER.top - 1, OVER.to - OVER.from + 2, OVER.high + 2); block(g, palette[on ? 'a' : 'A']!, x, OVER.top, OVER.to - OVER.from, OVER.high); }
	}
	#screen(fight: Fight, t: ThingHere, place: (e: Growth) => { x: number; y: number }): void {
		const { g, art } = this, { palette } = art, { frames, notes } = art.things[t.kind]!, bottom = t.y - note(notes, 'wall', 0), { flashes, feeds } = this.content.things[t.kind]!, dark = t.spent > 0;
		let ads = this.#ads.get(t.kind);
		if (!ads) this.#ads.set(t.kind, ads = ['whole', ...Object.keys(frames).filter((f) => f.startsWith('ad'))]);
		const flash = this.#flashes.some((f) => f.x === t.x && f.y === t.y), frame = flash ? 'flash' : dark ? 'dark' : ads[Math.floor(fight.time / SCREEN.each + t.x) % ads.length]!, s = this.sprites.still('things', t.kind, frame), left = Math.round(t.x) + s.x, top = bottom + s.y, { width, height } = s.image;
		g.drawImage(s.image, left, top);
		// It starts up again the way anything does.
		if (dark && !flash) { const wide = width - 8, part = 1 - t.spent / (flashes?.rests ?? 10); block(g, palette.j!, left + 4, top + height - 5, wide, 1); block(g, palette.M!, left + 4, top + height - 5, wide * clamp(part, 0, 1), 1); }
		const e = t.fed ? fight.growth.find((o) => o.id === t.by) : undefined;
		if (!e || !feeds) return;
		// Drained from the top, down two feelers that hang from it.
		const part = clamp(t.fed! / feeds.takes, 0, 1), at = place(e), empty = this.sprites.still('things', t.kind, 'dark').image, rows = 1 + Math.round((height - 2) * part);
		g.drawImage(empty, 0, 0, width, rows, left, top, width, rows);
		for (const side of [-1, 1]) {
			const from = { x: t.x + side * 5, y: top + height - 2 }, to = { x: at.x + side * 3, y: at.y - 11 }, sway = this.calm ? 0 : Math.sin(fight.time * 9 + side) * 1.5, mid = { x: (from.x + to.x) / 2 + side * 3 + sway, y: (from.y + to.y) / 2 };
			for (const [color, wide] of [[palette.k!, 4], [palette.p!, 2]] as const) { g.fillStyle = color; for (const [a, b] of [[from, mid], [mid, to]] as const) line(a.x, a.y, b.x, b.y, (x, y) => g.fillRect(x - wide / 2, y, wide, 1)); }
			if (!this.calm) { const run = (fight.time * 2.4 + (side + 1) / 4) % 1, a = run < 0.5 ? from : mid, b = run < 0.5 ? mid : to, k = (run * 2) % 1; block(g, palette.h!, a.x + (b.x - a.x) * k - 1, a.y + (b.y - a.y) * k, 2, 2); }
		}
	}
	/** Flat on the floor: the air going out of an open door, from as far off as it takes hold of anything. */
	floor(fight: Fight): void {
		const { g, art: { palette } } = this, d = fight.doorway;
		this.#bend(fight);
		if (!d || d.warns > 0) return;
		for (let i = 0; i < 12; i++) {
			const part = this.calm ? (i % 3 + 0.5) / 3 : (fight.time * 1.7 + i * 0.37) % 1, side = (i / 11 * 2 - 1) * (DOORWAY.half + DOORWAY.beside), x = d.x + side * (1 - part * 0.55), y = fight.top + DOORWAY.deep * (1 - part), long = 2 + part * 4;
			g.globalAlpha = 0.25 + part * 0.45;
			block(g, palette.g!, x, y - long, 1, long);
		}
		g.globalAlpha = 1;
	}

	/** Arrows all along the floor, going the way everything's about to, and a ring round each pole there is to hold. */
	#bend(fight: Fight): void {
		const { g, art: { palette } } = this, c = fight.curve;
		if (!c) return;
		const on = c.left <= 0, part = on ? 1 : 1 - c.left / c.of, high = fight.bottom - fight.top, run = this.calm ? 0 : (fight.time * (on ? 95 : 34)) % 31;
		for (let x = 26, i = 0; x < fight.width; x += 53, i++) for (let n = -1; n < 4; n++) {
			const along = n * 31 + run + (i % 2) * 15;
			if (along < 3 || along > high - 9) continue;
			g.globalAlpha = (0.25 + part * 0.6) * Math.min(1, along / 14, (high - 6 - along) / 14);
			const y = c.way > 0 ? fight.top + along : fight.bottom - along;
			for (let k = 0; k < 5; k++) for (const side of [-1, 1]) block(g, palette[on ? 'y' : 'Y']!, x + side * (9 - k * 2) - 1, y + k * c.way, 3, 2);
		}
		g.globalAlpha = 1;
		for (const t of fight.things) if (this.content.things[t.kind]!.grip) {
			const near = Math.hypot(t.x - fight.player.x, t.y - fight.player.y) < BEND.grip;
			for (let i = near ? 0 : 1; i < 2; i++) ring(g, palette[near ? 'w' : 'a']!, t.x, t.y + i, BEND.grip - 1, (BEND.grip - 1) * 0.6);
		}
	}
	/** How far the car leans, in pixels: a little the other way as the squealing starts, and then over. */
	static lean({ curve: c }: Fight): number { return !c ? 0 : c.left > 0 ? -c.way * (1 - c.left / c.of) * 1.5 : c.way * 5 * Math.sin(Math.min(1, -c.left / BEND.lasts) * Math.PI); }

	/** How far along the car the other train's headlight is, or null. */
	#beam(fight: Fight): number | null {
		const a = fight.alongside;
		if (!a || a.left <= 0) return null;
		// It comes on faster the nearer it is.
		const part = (1 - a.left / a.of) ** 1.6, far = fight.width + BEAM.from * 2;
		return a.way > 0 ? -BEAM.from + far * part : fight.width + BEAM.from - far * part;
	}
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const beam = this.#beam(fight), d = fight.doorway;
		return [
			...fight.things.filter((t) => this.hung(t) && t.spent <= 0).flatMap((t): [number, number, number][] => [[t.x, t.y - 38, 30], [t.x, t.y + 14, 34]]),
			...this.#flashes.map((f): [number, number, number] => [f.x, f.y, Math.round((f.reach + 40) * (this.calm ? 0.7 : 1))]),
			...(d ? [[d.x, fight.top + 6, d.warns > 0 && !this.calm && Math.floor(d.warns * 7) % 2 ? 22 : 44] as [number, number, number]] : []),
			...(beam === null ? [] : [30, 88, 140].map((y): [number, number, number] => [beam + (y - 88) * 0.35, y, BEAM.reach]))
		];
	}
	/** Over everything: a warm edge to the headlight, and what a flash reaches. */
	glow(fight: Fight): void {
		const { g } = this, beam = this.#beam(fight);
		if (beam !== null) {
			g.globalCompositeOperation = 'lighter';
			for (const [wide, bright] of [[58, 0.08], [30, 0.1]] as const) {
				g.globalAlpha = bright;
				g.fillStyle = this.art.palette.w!;
				for (let y = 19; y < fight.bottom + 2; y++) g.fillRect(Math.round(beam + (y - 88) * 0.35 - wide), y, wide * 2, 1);
			}
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
		}
		for (const f of this.#flashes) { const part = 1 - f.left / SCREEN.flash; ring(g, '#ffffff', f.x, f.y + 4, f.reach * (0.5 + part * 0.5), f.reach * (0.5 + part * 0.5) * 0.6); }
	}
	/** Where the other train is as it goes by, as how far it's come, or null if there isn't one. */
	static alongside(a: Alongside | null): number | null { return a && a.left <= 0 && a.left > -PASSING ? -a.left * a.way : null; }
}
