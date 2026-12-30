import type { Art } from '../art/check.ts';
import { note } from '../art/grids.ts';
import type { FightContent } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import type { Fight, Growth, Happened, ThingHere } from '../rules/state.ts';
import { block, type Canvas, line, ring } from './paint.ts';
import type { Shown } from './parts.ts';
import type { Sprites } from './sprites.ts';

// The screens on the walls: what's on them, what feeds from them, and the flash when one goes off.

/** How long a picture stays up on a screen before the next, and how long a flash lights up the car. */
const SCREEN = { each: 2.6, flash: 0.22 };

export class Screens {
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

	/** Flat on the wall behind everybody. `place` is where growth is drawn, and `looks` the drawing a kind of thing uses here instead of its own. `shown` is what a part of the room has put up. */
	walls(fight: Fight, place: (e: Growth) => { x: number; y: number }, looks: Record<string, string> = {}, shown: Shown | null = null): void { for (const t of fight.things) if (this.hung(t)) this.#screen(fight, t, looks[t.kind] ?? t.kind, place, shown); }
	#screen(fight: Fight, t: ThingHere, drawing: string, place: (e: Growth) => { x: number; y: number }, shown: Shown | null): void {
		const { g, art } = this, { palette } = art, { frames, notes } = art.things[drawing]!, bottom = t.y - note(notes, 'wall', 0), { flashes, feeds } = this.content.things[t.kind]!, dark = t.spent > 0;
		let ads = this.#ads.get(drawing);
		if (!ads) this.#ads.set(drawing, ads = ['whole', ...Object.keys(frames).filter((f) => f.startsWith('ad'))]);
		const flash = this.#flashes.some((f) => f.x === t.x && f.y === t.y), frame = flash ? 'flash' : dark ? 'dark' : shown?.frame ?? ads[Math.floor(fight.time / note(notes, 'each', SCREEN.each) + t.x) % ads.length]!, s = this.sprites.still('things', drawing, frame), middle = Math.round(t.x) + note(notes, 'in', 0) * Math.sign(fight.width / 2 - t.x), left = middle + s.x, top = bottom + s.y, { width, height } = s.image;
		g.drawImage(s.image, left, top);
		if (!flash && !dark) shown?.paint?.(left, top);
		// It starts up again the way anything does.
		if (dark && !flash) { const wide = width - 8, part = 1 - t.spent / (flashes?.rests ?? 10); block(g, palette.j!, left + 4, top + height - 5, wide, 1); block(g, palette.M!, left + 4, top + height - 5, wide * clamp(part, 0, 1), 1); }
		const e = t.fed ? fight.growth.find((o) => o.id === t.by) : undefined;
		if (!e || !feeds) return;
		// Drained from the top, down two feelers that hang from it.
		const part = clamp(t.fed! / feeds.takes, 0, 1), at = place(e), empty = this.sprites.still('things', drawing, 'dark').image, rows = 1 + Math.round((height - 2) * part);
		g.drawImage(empty, 0, 0, width, rows, left, top, width, rows);
		for (const side of [-1, 1]) {
			const from = { x: middle + side * 5, y: top + height - 2 }, to = { x: at.x + side * 3, y: at.y - 11 }, sway = this.calm ? 0 : Math.sin(fight.time * 9 + side) * 1.5, mid = { x: (from.x + to.x) / 2 + side * 3 + sway, y: (from.y + to.y) / 2 };
			for (const [color, wide] of [[palette.k!, 4], [palette.p!, 2]] as const) { g.fillStyle = color; for (const [a, b] of [[from, mid], [mid, to]] as const) line(a.x, a.y, b.x, b.y, (x, y) => g.fillRect(x - wide / 2, y, wide, 1)); }
			if (!this.calm) { const run = (fight.time * 2.4 + (side + 1) / 4) % 1, a = run < 0.5 ? from : mid, b = run < 0.5 ? mid : to, k = (run * 2) % 1; block(g, palette.h!, a.x + (b.x - a.x) * k - 1, a.y + (b.y - a.y) * k, 2, 2); }
		}
	}
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		return [
			...fight.things.filter((t) => this.hung(t) && t.spent <= 0).flatMap((t): [number, number, number][] => [[t.x, t.y - 38, 30], [t.x, t.y + 14, 34]]),
			...this.#flashes.map((f): [number, number, number] => [f.x, f.y, Math.round((f.reach + 40) * (this.calm ? 0.7 : 1))])
		];
	}
	/** What a flash reaches. */
	glow(): void { for (const f of this.#flashes) { const part = 1 - f.left / SCREEN.flash; ring(this.g, '#ffffff', f.x, f.y + 4, f.reach * (0.5 + part * 0.5), f.reach * (0.5 + part * 0.5) * 0.6); } }
}
