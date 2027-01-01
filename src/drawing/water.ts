import type { Fight, ThingHere } from '../rules/state.ts';
import { fill, filledAt, flood } from './beyond.ts';
import { block, oval } from './paint.ts';
import type { Picture } from './picture.ts';
import { blank } from './sprites.ts';

/** What's wet, and whatever else covers a stretch of the floor. */
export class Water {
	readonly #waters = new Map<string, HTMLCanvasElement>();
	#pool = (([canvas, g]) => ({ canvas, g }))(blank(1, 1));
	constructor(private readonly pic: Picture) {}

	/** What covers one end of the room. Whatever's in the air is in front of anybody in it. */
	fills(fight: Fight, where: 'floor' | 'air'): void {
		for (const t of fight.things) {
			if (!t.fills || t.lean !== undefined) continue;
			const { water, fills } = this.pic.art.things[t.kind]!.notes, air = fills?.[0] === 'air';
			if (air !== (where === 'air')) continue;
			if (water) flood(this.pic.g, t, fight.width, fight.top, fight.time, this.pic.art.palette, this.wet(t), this.pic.calm, !!this.pic.content.things[t.kind]!.live && !t.still);
			else fill(this.pic.g, t, fight.width, fight.top, this.pic.sprites.still('things', t.kind, 'whole').image, air, fight.time, this.pic.calm);
		}
	}
	/** The water somebody's in, if they are: its letters, and how far up them it comes when that isn't to the waist. */
	deep(fight: Fight, at: { x: number; y: number; nest?: boolean }): { letters: string[]; up?: number } | null { const t = filledAt(fight, at); return t && this.pic.art.things[t.kind]!.notes.water ? { letters: this.wet(t) } : this.pic.parts.wades({ content: this.pic.content, fight }, at); }
	/** The letters for water, and the light on it. */
	wet(t: ThingHere): string[] { return this.pic.art.things[t.kind]!.notes.water!.map(String); }
	/** A puddle's outline, or only the water in it, for the size nearest to what the room asked for. Which outline, and which way round, comes from where it is. */
	#puddle(t: ThingHere, only: 'all' | 'water' | 'live'): HTMLCanvasElement | null {
		const { frames, notes } = this.pic.art.things[t.kind]!, [size] = Object.keys(frames).map((name) => Number.parseInt(name)).filter((n) => n > 0).sort((a, b) => Math.abs(a - t.size) - Math.abs(b - t.size)), at = Math.round(t.x), flip = at % 4 > 1;
		if (!size) return null;
		const shape = `${size}${at % 2 ? 'a' : 'b'}`, { image } = this.pic.sprites.still('things', t.kind, shape, flip), name = `${t.kind}/${shape}/${flip}`, made = this.#waters.get(name);
		if (only === 'live') return this.#bolts(t, size, shape, flip);
		if (only === 'all' || made) return made && only === 'water' ? made : image;
		const [c, g] = blank(image.width, image.height), { rows } = frames[shape]!;
		rows.forEach((row, y) => [...row].forEach((letter, x) => { if (notes.water!.includes(letter)) block(g, this.pic.art.palette[letter]!, flip ? row.length - 1 - x : x, y, 1, 1); }));
		this.#waters.set(name, c);
		return c;
	}
	/** What the current looks like in one puddle just now. It stops at the water's edge, and puddles side by side never look the same. */
	#bolts(t: ThingHere, size: number, shape: string, flip: boolean): HTMLCanvasElement {
		const nth = this.pic.fight!.things.indexOf(t), turned = Math.round(t.x) % 3 > 1, way = (nth + (this.pic.calm ? 0 : Math.floor(this.pic.fight!.time * 9 + nth * 0.4))) % 4, name = `${t.kind}/${shape}/${flip}/${way}/${turned}`, made = this.#waters.get(name);
		if (made) return made;
		const water = this.pic.sprites.still('things', t.kind, shape, flip).image, bolt = this.pic.sprites.still('things', t.kind, `live${size}${'abcd'[way]}`, turned).image, [c, g] = blank(water.width, water.height);
		g.drawImage(bolt, Math.round((water.width - bolt.width) / 2), Math.round((water.height - bolt.height) / 2));
		g.globalCompositeOperation = 'destination-in';
		g.drawImage(water, 0, 0);
		this.#waters.set(name, c);
		return c;
	}
	/** Water on the floor. Puddles that touch are one puddle: every bank goes down first, then the water over all of them, and only then is it see-through. */
	lay(fight: Fight, cx: number, cy: number): void {
		const wet = fight.things.filter((t) => this.pic.art.things[t.kind]!.notes.water && this.#puddle(t, 'all')), g = this.pic.g, { columns, rows } = this.pic.view;
		const lay = (to: CanvasRenderingContext2D, only: 'all' | 'water' | 'live') => { for (const t of wet) if (only !== 'live' || t.live !== null) { const image = this.#puddle(t, only)!; to.globalAlpha = t.left === null ? 1 : Math.min(1, t.left); to.drawImage(image, Math.round(t.x - image.width / 2), Math.round(t.y - image.height / 2)); } };
		if (wet.length) {
			const [canvas, pool] = this.#pool.canvas.width === columns && this.#pool.canvas.height === rows ? [this.#pool.canvas, this.#pool.g] : blank(columns, rows);
			this.#pool = { canvas, g: pool };
			pool.setTransform(1, 0, 0, 1, 0, 0);
			pool.clearRect(0, 0, columns, rows);
			pool.setTransform(1, 0, 0, 1, -cx, -cy);
			lay(pool, 'all');
			lay(pool, 'water');
			g.globalAlpha = 0.8;
			g.drawImage(canvas, cx, cy);
			g.globalAlpha = 1;
			if (this.pic.room!.over) g.drawImage(this.pic.room!.over, 0, 0);
			lay(g, 'live');
			g.globalAlpha = 1;
		}
	}
	/** Water there's no drawing for that size of. */
	patches(fight: Fight): void {
		const { g } = this.pic, { palette } = this.pic.art;
		for (const t of fight.things) {
			const wet = this.pic.art.things[t.kind]!.notes.water;
			if (!wet || t.fills || this.#puddle(t, 'all')) continue;
			const live = t.live !== null, left = t.left === null ? 1 : Math.min(1, t.left), down = t.size / 1.7;
			g.globalAlpha = 0.8 * left;
			oval(g, live ? '#d8f6ff' : palette[wet[0]!]!, t.x, t.y, t.size, down);
			g.globalAlpha = left;
			for (const [x, y, w] of [[-0.4, -0.4, 0.5], [0.15, 0.3, 0.35]] as const) block(g, palette[wet[1]!]!, t.x + t.size * x, t.y + down * y, t.size * w, 1);
			g.globalAlpha = 1;
		}
	}
}
