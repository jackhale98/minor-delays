import type { Art } from '../art/check.ts';
import { keepOff } from '../rules/boss.ts';
import type { FightContent } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import type { Fight, Mark } from '../rules/state.ts';
import { fromWater } from '../rules/surroundings.ts';
import { block, type Canvas, dice, stamp } from './paint.ts';
import type { Dress } from './rooms.ts';
import { blank } from './sprites.ts';
import { ROOM } from './view.ts';

// The dry floor smoldering, burning and burnt. The rules say how far each spot is from the nearest one that fire can't get to, and all of it is
// drawn from that, so its edge is exactly where it starts to burn. The flames are in art/things/flame.txt. The owner approved both on Dec 29, 2026.

type Fire = Extract<Mark, { do: 'fire' }>;
/** A spot something burns on: whether there's room for a tall one, and where it is in its turns. */
interface Flame { x: number; y: number; tall: boolean; turn: number }
interface Floor { key: string; top: number; width: number; height: number; far: Float32Array; flames: Flame[] }

/** The line round the water, how near it the smoldering starts closing in from, and how far apart flames are. */
const EDGE = 2, CLOSES = 130, GAP = { x: 13, y: 9 };
/** In seconds: when it's too late to change your mind, how long flames take to go down, how long the scorching shows, and how soon a mark goes that came to nothing. */
const LASTS = { late: 0.2, dies: 0.16, scorch: 1.4, stops: 0.25 };
/** How strong each color is, out of 1. The first two are what every other mark on the floor has. */
const TINT = { marked: 0.3, filled: 0.55, burning: 0.5, scorched: 0.5 };
/** How many shades of it there are on the way, so it's only painted again when it looks any different. */
const STEPS = 60;

type Inks = Record<'o' | 'a' | 'y' | 'k' | 'G', string>;
const isFire = (m: Mark): m is Fire => m.do === 'fire';

export class Blaze {
	readonly #flames: Record<string, HTMLCanvasElement>; readonly #cables: { x: number; y: number }[]; readonly #c: Inks;
	#floor: Floor | null = null; #mark: Fire | null = null; #out = 0;
	#paint: { canvas: HTMLCanvasElement; g: Canvas; image: ImageData; was: string } | null = null;
	constructor(private g: Canvas, art: Art, private content: FightContent, { layout, sheet }: Dress, private calm: boolean) {
		this.#c = art.palette as Inks;
		this.#flames = Object.fromEntries(Object.entries(art.things.flame!.frames).map(([name, frame]) => { const [c, on] = blank(frame.rows[0]!.length, frame.rows.length); stamp(on, art.palette, frame, c.width >> 1, c.height); return [name, c]; }));
		// Where current jumps out of whatever is hanging loose in here.
		this.#cables = (layout.also ?? []).flatMap(({ draw, x, y }) => { const at = sheet[draw]!.notes.sparks ?? []; return Array.from({ length: at.length >> 1 }, (_, i) => ({ x: x + Number(at[i * 2]), y: y + Number(at[i * 2 + 1]) })); });
	}

	step({ boss }: Fight, dt: number): void {
		const mark = boss?.marks.find(isFire);
		if (mark) { this.#mark = mark; this.#out = 0; } else if (this.#mark && (this.#out += dt) > (this.#mark.left > 0 ? LASTS.stops : LASTS.scorch)) this.#mark = null;
	}

	/** On the floor, under everything else that's there, its own arms too. */
	draw(fight: Fight): void {
		const m = this.#mark;
		if (!m) return;
		const { g, calm } = this, c = this.#c, { time } = fight, floor = this.#map(fight), warns = m.left > 0, part = clamp(1 - m.left / m.of, 0, 1), closes = (1 - part) * CLOSES, burns = !warns && !this.#out;
		g.globalAlpha = warns ? 1 - this.#out / LASTS.stops : this.#out ? 1 - this.#out / LASTS.scorch : 1;
		g.drawImage(this.#tinted(floor, warns ? 'marked' : burns ? 'burning' : 'scorched', part, m.left < LASTS.late), 0, floor.top);
		g.globalAlpha = 1;
		if (warns && this.#out) return;
		const { x: left, width, y: up, height } = this.screen;
		floor.flames.forEach(({ x, y, tall, turn }, i) => {
			if (x < left - 6 || x > left + width + 6 || y > up + height + 12) return;
			if (burns) {
				const low = !tall || -m.left < 0.04 || m.burns + m.left < LASTS.dies, image = this.#flames[`${low ? 'low' : 'tall'}${(turn + (calm ? 0 : Math.floor(time * 9))) % 3 + 1}`]!;
				g.drawImage(image, x - (image.width >> 1), y - image.height);
				return;
			}
			// What's lying about glows before it catches, and for a while after it's burnt.
			const hot = warns ? this.#far(floor, x, y) > closes : (i + turn) % 4 === 0 && this.#out < LASTS.scorch * (0.3 + turn * 0.02);
			if (hot) block(g, (turn + (calm ? 0 : Math.floor(time * 7))) % 4 ? c.o : c.y, x, y - 1, 1 + turn % 2, 1);
			// It smokes, more and more, but never over the water.
			if (i % 5 || (warns && part * 9 < turn)) return;
			const t = calm ? 0.4 : (time * 0.55 + turn * 0.29) % 1, at = { x: x + Math.round(Math.sin(t * 5 + turn) * 2), y: Math.round(y - 3 - t * 20) }, size = 3 + Math.floor(t * 4);
			if (at.y > floor.top && this.#far(floor, at.x, at.y) < size) return;
			g.globalAlpha = Math.sin(t * Math.PI) * (warns ? 0.34 : 0.3 * (1 - this.#out / LASTS.scorch));
			block(g, c.G, at.x - (size >> 1), at.y - size + 1, size, size - 1);
			block(g, c.G, at.x - (size >> 1) + 1, at.y - size, size - 2, size + 1);
			g.globalAlpha = 1;
		});
		if (warns) this.#sparks(floor, time);
	}
	/** What's on screen, in the room. */
	screen = { x: 0, y: 0, width: 1, height: 1 };

	/** The cables spit sparks onto the floor. */
	#sparks(floor: Floor, time: number): void {
		const { g } = this, c = this.#c;
		this.#cables.forEach(({ x, y }, k) => {
			for (let i = 0; i < 7; i++) {
				const t = this.calm ? 0.12 * i : (time * 1.5 + i / 7 + k * 0.37) % 1, nth = this.calm ? i : i + Math.floor(time * 1.5 + i / 7 + k * 0.37) * 7, way = Math.sin(nth * 12.9) * 34, down = floor.top + 8 + (Math.sin(nth * 7.7) + 1) * 22 - y;
				block(g, i % 3 ? c.y : '#ffffff', x + way * t, y - Math.sin(t * Math.PI) * 5 + down * t * t, 1, t > 0.3 ? 3 : 2);
				if (t > 0.86 && this.#far(floor, x + way, y + down) > EDGE) block(g, c.a, x + way - 2, y + down, 5, 1);
			}
			if (!this.calm) for (let i = 0; i < 4; i++) block(g, '#ffffff', x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 6, 2, 1);
		});
	}

	#far(floor: Floor, x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y) - floor.top; return i < 0 || j < 0 || i >= floor.width || j >= floor.height ? 0 : floor.far[j * floor.width + i]!; }
	/** Every spot there is, and how far it is from the nearest one that's safe. It's only worked out again when there's more water, or less. */
	#map(fight: Fight): Floor {
		const { content } = this, wet = fight.things.filter((t) => content.things[t.kind]!.wet), key = wet.map((t) => [t.id, t.x, t.y, t.size].join()).join('/');
		if (this.#floor?.key === key) return this.#floor;
		// A tall screen shows more of the floor than there is to walk on.
		const { top, width } = fight, height = ROOM + 60 - top, far = new Float32Array(width * height), only = { content, fight: { ...fight, things: wet } }, floor: Floor = { key, top, width, height, far, flames: [] };
		for (let j = 0, i = 0; j < height; j++) for (let x = 0; x < width; x++, i++) {
			const at = { x: x + 0.5, y: top + j + 0.5 }, off = { ...at };
			// It doesn't burn under the one that lit it, where she can't go either.
			keepOff({ content, fight }, off);
			far[i] = off.y > at.y + 6 ? 0 : fromWater(only, at);
		}
		const roll = dice(`${fight.room}/fire`), dry = (x: number, y: number, wide: number, tall: number) => [-wide, wide].every((off) => [0, -tall].every((by) => y + by < top || this.#far(floor, x + off, y + by) > EDGE));
		for (let y = top + 7; y < top + height; y += GAP.y) for (let x = 3; x < width; x += GAP.x) {
			const at = { x: Math.round(x + roll() * (GAP.x - 4)), y: Math.round(y + roll() * (GAP.y - 2)), turn: Math.floor(roll() * 12) }, tall = dry(at.x, at.y, 4, 9) && roll() < 0.75;
			if (tall || dry(at.x, at.y, 3, 5)) floor.flames.push({ ...at, tall });
		}
		floor.flames.sort((a, b) => a.y - b.y);
		return (this.#floor = floor);
	}
	/** The floor in its colors. The filling closes in on the water, and gets there as it catches. */
	#tinted(floor: Floor, how: 'marked' | 'burning' | 'scorched', part: number, late: boolean): HTMLCanvasElement {
		const { width, height, far, key } = floor, step = how === 'marked' ? Math.round(part * STEPS) : 0, name = [key, how, step, late].join('/');
		if (this.#paint?.canvas.width !== width || this.#paint.canvas.height !== height) { const [canvas, g] = blank(width, height); this.#paint = { canvas, g, image: g.createImageData(width, height), was: '' }; }
		const paint = this.#paint;
		if (paint.was === name) return paint.canvas;
		paint.was = name;
		const { o, a, k } = this.#c, closes = (1 - step / STEPS) * CLOSES, all = new Uint32Array(paint.image.data.buffer);
		/** One color on top of another, with how strong each is. */
		const ink = (color: string, strong: number, under = color, less = 0) => {
			const both = strong + less * (1 - strong), [r, g, b] = [1, 3, 5].map((i) => Math.round((parseInt(color.slice(i, i + 2), 16) * strong + parseInt(under.slice(i, i + 2), 16) * less * (1 - strong)) / both)) as [number, number, number];
			return ((Math.round(both * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
		};
		const edge = how === 'scorched' ? ink(k, TINT.scorched) : ink(late && how === 'marked' ? '#ffffff' : a, 1), plain = how === 'marked' ? ink(o, TINT.marked) : how === 'burning' ? ink(o, TINT.burning) : ink(k, TINT.scorched), filled = how === 'marked' ? ink(a, TINT.filled, o, TINT.marked) : plain;
		for (let i = 0; i < all.length; i++) { const d = far[i]!; all[i] = d <= 0 ? 0 : d <= EDGE ? edge : d >= closes ? filled : plain; }
		paint.g.putImageData(paint.image, 0, 0);
		return paint.canvas;
	}

	/** How much it lights the room, from 0 to 1. It comes up slowly and goes slowly, so nothing flashes. */
	get glow(): number {
		const m = this.#mark;
		return !m ? 0 : m.left > 0 ? clamp((1 - m.left / m.of) * 1.6, 0, 1) * (1 - this.#out / LASTS.stops) : clamp(1 - this.#out / LASTS.scorch, 0, 1);
	}
}
