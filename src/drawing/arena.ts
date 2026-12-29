import type { Art } from '../art/check.ts';
import { note, type Palette, type Sheet } from '../art/grids.ts';
import { beside, Course, rider } from '../rules/arena.ts';
import type { ArenaPart } from '../rules/content.ts';
import type { ArenaHere, Fight, Growth } from '../rules/state.ts';
import { TILT } from '../rules/surroundings.ts';
import { block, type Canvas, dice } from './paint.ts';
import { blank } from './sprites.ts';
import { ROOM } from './view.ts';

// What a station does of its own accord, on screen. Stand-ins, all of it: clear before finished.

type Part<K extends ArenaPart['do']> = Extract<ArenaPart, { do: K }>;
const is = <K extends ArenaPart['do']>(here: ArenaHere, kind: K): here is ArenaHere & { part: Part<K> } => here.part.do === kind;
/** How far each rail is from the middle of the track, on the floor. */
const GAUGE = 8;
/** How far apart the ribs of a belt are, and its arrows. */
const RIB = 6, ARROW = 54;
/** How many ways round something is drawn. */
const TURNS = 64;

/** A drawing that's a stack of slices, turned to point some way. Its middle at floor level is at `x`, `y` in the picture. */
function turned({ frames }: Sheet, palette: Palette, angle: number): { image: HTMLCanvasElement; x: number; y: number } {
	const slices = Object.values(frames).flatMap((f) => Array<string[]>(note(f.notes, 'high', 1)).fill(f.rows)), wide = slices[0]![0]!.length, deep = slices[0]!.length, reach = Math.ceil(Math.hypot(wide, deep) / 2) + 2, down = Math.ceil(reach / TILT) + 1, width = reach * 2, height = down * 2 + slices.length, at = Array<string>(width * height).fill('');
	const cos = Math.cos(angle), sin = Math.sin(angle);
	slices.forEach((rows, z) => {
		for (let y = 0; y < down * 2; y++) for (let x = 0; x < width; x++) {
			const fx = x + 0.5 - reach, fy = (y + 0.5 - down) * TILT, letter = rows[Math.floor(-fx * sin + fy * cos + deep / 2)]?.[Math.floor(fx * cos + fy * sin + wide / 2)];
			if (letter && letter !== '.') at[(y + slices.length - z) * width + x] = letter;
		}
	});
	const [image, g] = blank(width, height);
	at.forEach((letter, k) => {
		const edge = !letter && [k - 1, k + 1, k - width, k + width].some((n) => at[n]);
		if (letter || edge) block(g, palette[letter || 'k']!, k % width, Math.floor(k / width), 1, 1);
	});
	return { image, x: reach, y: down + slices.length };
}

export class Arena {
	#laid = new WeakMap<ArenaPart, HTMLCanvasElement>();
	#ways = new Map<string, ReturnType<typeof turned>>();
	constructor(private g: Canvas, private art: Art, private calm: boolean) {}

	/** Rails set in the floor, and as much of it as whatever's on them takes up. */
	#rails(fight: Fight, part: Part<'circles'>): HTMLCanvasElement {
		let image = this.#laid.get(part);
		if (image) return image;
		const made = blank(fight.width, ROOM), [, g] = made, c = Course.of(part.around), { palette } = this.art;
		[image] = made;
		for (let far = 0; far < c.length; far += 0.4) for (let off = -part.wide / 2 - 1; off <= part.wide / 2 + 1; off += 0.8) { const { x, y } = beside(c, far, off); block(g, palette[Math.abs(off) > part.wide / 2 ? 'K' : 'j']!, x, y, 1, 1); }
		for (const side of [-GAUGE, GAUGE]) for (const [down, color] of [[1, 'k'], [0, 'G']] as const) for (let far = 0; far < c.length; far += 0.4) { const { x, y } = beside(c, far, side); block(g, palette[color]!, x, y + down, 1, 1); }
		this.#laid.set(part, image);
		return image;
	}
	/** A dirt track, worn into a floor that was never meant for one, with a low white rail around each side of it. */
	#track(fight: Fight, part: Part<'laps'>): HTMLCanvasElement {
		let image = this.#laid.get(part);
		if (image) return image;
		const made = blank(fight.width, ROOM), [, g] = made, c = Course.of(part.around), { palette } = this.art, roll = dice('track'), half = part.wide / 2 + 3;
		[image] = made;
		for (let far = 0; far < c.length; far += 0.4) for (let off = -half; off <= half; off += 0.8) { const { x, y } = beside(c, far, off); block(g, palette[Math.abs(off) > half - 1.5 ? 'k' : 'b']!, x, y, 1, 1); }
		// Worn along the middle, and scuffed all over.
		for (let far = 0; far < c.length; far += 1.1) { const { x, y } = beside(c, far, (roll() + roll() - 1) * (half - 4)); block(g, palette[roll() < 0.7 ? 'B' : 'k']!, x, y, roll() < 0.4 ? 2 : 1, 1); }
		const posts = Math.round(c.length / 18);
		for (const off of [-half - 2, half + 2]) for (let k = 0; k < posts; k++) { const { x, y } = beside(c, k / posts * c.length, off); block(g, palette.k!, x, y, 2, 1); block(g, palette.M!, x, y - 3, 1, 3); block(g, palette.w!, x, y - 4, 2, 1); }
		this.#laid.set(part, image);
		return image;
	}
	/** Dirt jumping on the track for as far ahead of a pack as it warns. */
	#shakes(fight: Fight, { part, told }: ArenaHere & { part: Part<'laps'> }): void {
		const { g, art: { palette } } = this, c = Course.of(part.around), ahead = part.speed * part.warns, tick = Math.floor(fight.time * 12), roll = dice(`shake${this.calm ? 0 : tick}`);
		for (const e of fight.growth) if (e.lap && e.stun <= 0) for (let n = 0; n < 7; n++) {
			const far = roll() ** 1.5 * ahead, { x, y } = beside(c, e.lap.far + (far + 8) * part.way, (roll() - 0.5) * part.wide), high = this.calm ? 0 : roll() * 4 * (1 - far / ahead);
			block(g, palette[told ? 'a' : 'c']!, x, y - high, 1, 1);
		}
	}

	/** A belt: ribs and arrows that move the way it does, as fast as it does, a rail along each side, and a comb where it goes under the floor. */
	#belt({ at, part: { box: [l, t, r, b], way } }: ArenaHere & { part: Part<'carries'> }): void {
		const { g, art: { palette } } = this, from = (every: number) => l + (((at * way) % every) + every) % every, mid = (t + b) / 2, tall = (b - t) / 2 - 7;
		block(g, palette.k!, l, t, r - l, b - t);
		for (let x = from(RIB); x < r; x += RIB) block(g, palette.K!, x, t + 2, 2, b - t - 4);
		for (let x = from(ARROW) - ARROW; x < r + ARROW; x += ARROW) for (let y = -tall; y <= tall; y++) {
			const tip = x - way * Math.abs(y) * 0.8, left = Math.max(l, tip - 2), right = Math.min(r, tip + 3);
			if (right > left) block(g, palette[Math.abs(y) > tall - 1 ? 'A' : 'Y']!, left, mid + y, right - left, 1);
		}
		for (const y of [t - 1, b - 1]) { block(g, palette.G!, l - 3, y, r - l + 6, 1); block(g, palette.q!, l - 3, y + 1, r - l + 6, 1); }
		for (const x of [l - 3, r - 1]) { block(g, palette.a!, x, t + 1, 4, b - t - 2); for (let y = t + 2; y < b - 2; y += 3) block(g, palette.k!, x === l - 3 ? x + 2 : x, y, 2, 1); }
	}

	/** Flat on the floor. */
	floor(fight: Fight): void {
		const { g, art: { palette } } = this;
		for (const here of fight.arena) { if (is(here, 'carries')) this.#belt(here); if (is(here, 'laps')) { g.drawImage(this.#track(fight, here.part), 0, 0); this.#shakes(fight, here); } }
		for (const here of fight.arena) if (is(here, 'circles')) {
			const { part } = here, c = Course.of(part.around), ahead = part.speed * part.warns;
			g.drawImage(this.#rails(fight, part), 0, 0);
			// Its lamp on the rails, as far ahead as it warns. They blink if she's on them.
			const on = !here.told || this.calm || Math.floor(fight.time * 10) % 2 === 0;
			for (let far = part.long / 2; far < ahead; far += 0.5) for (const side of [-GAUGE, GAUGE]) {
				const { x, y } = beside(c, here.at + far * part.way, side);
				g.globalAlpha = 1 - 0.65 * far / ahead;
				block(g, palette[on ? 'a' : 'w']!, x, y, 1, here.told ? 2 : 1);
			}
			g.globalAlpha = 1;
		}
	}
	/** Three sparks going round over something that's gone over. */
	#dazed(e: Growth, time: number): void {
		for (let i = 0; i < 3; i++) { const turn = (this.calm ? 0 : time * 5) + i * Math.PI * 2 / 3, x = e.x + Math.cos(turn) * 10, y = e.y - 9 + Math.sin(turn) * 3; block(this.g, this.art.palette.k!, x - 1, y - 1, 4, 4); block(this.g, this.art.palette[i ? 'w' : 'y']!, x, y, 2, 2); }
	}
	/** What stands on the floor, and how far down the room it is. */
	standing(fight: Fight): [number, () => void][] {
		return fight.arena.flatMap((here): [number, () => void][] => {
			if (is(here, 'laps')) return fight.growth.filter((e) => e.down && e.stun > 0).map((e) => [e.y + 0.5, () => this.#dazed(e, fight.time)]);
			if (!is(here, 'circles')) return [];
			const { x, y, dx, dy } = rider(here), turn = Math.round(Math.atan2(dy, dx) / Math.PI / 2 * TURNS + TURNS) % TURNS, name = `${here.part.thing}/${turn}`;
			return [[y, () => {
				let made = this.#ways.get(name);
				if (!made) this.#ways.set(name, (made = turned(this.art.things[here.part.thing]!, this.art.palette, turn / TURNS * Math.PI * 2)));
				this.g.drawImage(made.image, Math.round(x) - made.x, Math.round(y) - made.y);
			}]];
		});
	}
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		return fight.arena.flatMap((here): [number, number, number][] => {
			if (is(here, 'carries')) { const [l, t, r, b] = here.part.box, n = Math.ceil((r - l) / 34); return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [l + (r - l) * i / n, (t + b) / 2, i % n ? 27 : 34]); }
			if (is(here, 'laps')) { const c = Course.of(here.part.around), n = Math.round(c.length / 38); return Array.from({ length: n }, (_, i): [number, number, number] => { const { x, y } = c.at(i / n * c.length); return [x, y, 22]; }); }
			if (!is(here, 'circles')) return [];
			const { part, at } = here, c = Course.of(part.around), { x, y } = rider(here), ahead = part.speed * part.warns;
			return [[x, y - 14, 46], ...Array.from({ length: 9 }, (_, i) => c.at(at + (part.long / 2 + i * (ahead - part.long / 2) / 8) * part.way)).map((o, i): [number, number, number] => [o.x, o.y, 40 - i * 2])];
		});
	}
}
