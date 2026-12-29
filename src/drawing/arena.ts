import type { Art } from '../art/check.ts';
import { beside, Course } from '../rules/arena.ts';
import type { ArenaPart, Gate } from '../rules/content.ts';
import type { ArenaHere, Fight, Growth, Run } from '../rules/state.ts';
import { TILT } from '../rules/surroundings.ts';
import { block, type Canvas, dice } from './paint.ts';
import { blank, type Sprites } from './sprites.ts';
import { tallest } from './rooms.ts';

// What a station does of its own accord, on screen. Stand-ins, all of it: clear before finished.

type Part<K extends ArenaPart['do']> = Extract<ArenaPart, { do: K }>;
const is = <K extends ArenaPart['do']>(here: ArenaHere, kind: K): here is ArenaHere & { part: Part<K> } => here.part.do === kind;
/** How far each rail is from the middle of the track, on the floor. */
const GAUGE = 8;
/** How far apart the ribs of a belt are, and its arrows. */
const RIB = 6, ARROW = 54;
/** How far past each end of a room the picture can scroll, and how far into the dark there something on rails still shows. */
const PAST = 150, MOUTH = 8;
export class Arena {
	/** What's been drawn once: a part in the floor, and what's past the room of it. */
	#laid = new WeakMap<ArenaPart, HTMLCanvasElement>(); #out = new WeakMap<ArenaPart, HTMLCanvasElement>();
	/** `behind` draws an outline of whoever's behind a drawing whose foot is there. */
	constructor(private g: Canvas, private art: Art, private sprites: Sprites, private calm: boolean, private behind: (run: Run, at: { x: number; y: number }, image: HTMLCanvasElement) => void) {}

	/** Rails on their bed, all the way round, and out past both ends of the room as far as the picture scrolls. */
	#rails(fight: Fight, part: Part<'circles'>, inside: boolean): HTMLCanvasElement {
		let image = (inside ? this.#laid : this.#out).get(part);
		if (image) return image;
		const made = blank(fight.width + PAST * 2, tallest(fight.bottom)), [, g] = made, c = Course.of(part.around), { palette } = this.art, [bed, edge, rail] = inside ? ['j', 'K', 'G'] as const : ['K', 'k', 'q'] as const;
		[image] = made;
		const all = (off: number, down: number, color: string) => { for (let far = 0; far < c.length; far += 0.4) { const { x, y } = beside(c, far, off); if (!inside || (y > fight.top && x >= 0 && x < fight.width)) block(g, palette[color]!, x + PAST, y + down, 1, 1); } };
		for (let off = -part.wide / 2 - 1; off <= part.wide / 2 + 1; off += 0.8) all(off, 0, Math.abs(off) > part.wide / 2 ? edge : bed);
		for (const side of [-GAUGE, GAUGE]) { all(side, 1, 'k'); all(side, 0, rail); }
		(inside ? this.#laid : this.#out).set(part, image);
		return image;
	}
	/** Whatever runs on the rails, seen from the side: how far along the room it is on the way round behind the wall, and in front of it. Null where it isn't on that side at all. */
	#runs({ part, at }: ArenaHere & { part: Part<'circles'> }, width: number): { x: number; y: number; left: boolean }[] {
		const c = Course.of(part.around), [left, top, right, bottom] = part.around, middle = (left + right) / 2, from = (far: number) => c.wrap(at - far + c.length / 2) - c.length / 2, half = c.straight / 2;
		return ([[middle + from(half), top, part.way < 0], [middle - from(c.length / 2 + half), bottom, part.way > 0]] as const).flatMap(([x, y, left]) => (x > -part.long && x < width + part.long ? [{ x, y: Math.round(y + part.wide / 2 / TILT), left }] : []));
	}
	/** Draws it as far as the ends of the room, where it goes into the dark. */
	#car(fight: Fight, here: ArenaHere & { part: Part<'circles'> }, { x, y, left }: { x: number; y: number; left: boolean }): HTMLCanvasElement {
		const { g } = this, { image } = this.sprites.still('things', here.part.thing, here.going < 1 ? 'whole' : `grown${!this.calm && Math.floor(fight.time * 3) % 2 ? 2 : 1}`, left);
		g.save();
		g.beginPath();
		g.rect(-MOUTH, 0, fight.width + MOUTH * 2, y + 1);
		g.clip();
		g.drawImage(image, Math.round(x - image.width / 2), y - image.height + 1);
		g.restore();
		return image;
	}
	/** The wire over the rails, on rods from the ceiling. The growth's all along it, for as long as there's any. */
	#wire(fight: Fight, { part, going, at }: ArenaHere & { part: Part<'circles'> }, high: number): void {
		const { g, art: { palette } } = this, y = Math.round(part.around[3] + part.wide / 2 / TILT) - high + 1;
		for (let x = 90; x < fight.width; x += 112) { block(g, palette.k!, x, 0, 1, y); block(g, palette.k!, x - 2, y - 3, 5, 3); block(g, palette.O!, x - 1, y - 2, 3, 1); }
		block(g, palette.k!, 0, y, fight.width, 1);
		block(g, palette.C!, 0, y + 1, fight.width, 1);
		if (going < 1) return;
		const roll = dice('wire');
		for (let x = 6; x < fight.width - 6; x += 9 + roll() * 34) { const tall = 1 + Math.floor(roll() * 3), pulse = !this.calm && ((x + at * 0.6) % 90 + 90) % 90 < 10; const wide = 4 + roll() * 12; block(g, palette[pulse ? 'P' : 'p']!, x, y - 1, wide, 2); block(g, palette.d!, x + 1, y + 1, wide - 2, 1); if (roll() < 0.4) block(g, palette.d!, x + 2, y + 1, 1, tall + 2); }
	}
	/** What's past the holes in the back wall and the ends of the room, which goes down before the room does. */
	past(fight: Fight): void {
		for (const here of fight.arena) if (is(here, 'circles') && here.part.around[1] < fight.top) {
			const { g, art: { palette } } = this, { part } = here;
			block(g, palette.k!, -PAST, 0, fight.width + PAST * 2, fight.bottom + 10);
			for (let y = 6; y < part.around[1] - part.wide / 2; y += 7) for (let x = -PAST + (y % 2 ? 7 : 0); x < fight.width + PAST; x += 14) block(g, palette.K!, x, y, 12, 5);
			g.drawImage(this.#rails(fight, part, false), -PAST, 0);
			for (const run of this.#runs(here, fight.width)) if (run.y < fight.top) this.#car(fight, here, run);
		}
	}
	/** A dirt track, worn into a floor that was never meant for one, with a low white rail around each side of it. */
	#track(fight: Fight, part: Part<'laps'>): HTMLCanvasElement {
		let image = this.#laid.get(part);
		if (image) return image;
		const made = blank(fight.width, tallest(fight.bottom)), [, g] = made, c = Course.of(part.around), { palette } = this.art, roll = dice('track'), half = part.wide / 2 + 3;
		[image] = made;
		for (let far = 0; far < c.length; far += 0.4) for (let off = -half; off <= half; off += 0.8) { const { x, y } = beside(c, far, off); block(g, palette[Math.abs(off) > half - 1.5 ? 'k' : 'b']!, x, y, 1, 1); }
		// Worn along the middle, and scuffed all over.
		for (let far = 0; far < c.length; far += 1.1) { const { x, y } = beside(c, far, (roll() + roll() - 1) * (half - 4)); block(g, palette[roll() < 0.7 ? 'B' : 'k']!, x, y, roll() < 0.4 ? 2 : 1, 1); }
		const posts = Math.round(c.length / 18);
		for (const off of [-half - 2, half + 2]) {
			for (let far = 0; far < c.length; far += 0.5) { const { x, y } = beside(c, far, off); block(g, palette.k!, x, y - 4, 1, 1); }
			for (let k = 0; k < posts; k++) { const { x, y } = beside(c, k / posts * c.length, off); block(g, palette.k!, x - 1, y - 4, 3, 5); block(g, palette.M!, x, y - 4, 1, 4); }
			for (let far = 0; far < c.length; far += 0.5) { const { x, y } = beside(c, far, off); block(g, palette.w!, x, y - 5, 1, 1); }
		}
		this.#laid.set(part, image);
		return image;
	}
	/** Dirt jumping on the track for as far ahead of a pack as it warns. */
	#shakes(fight: Fight, { part, told, gate, going }: ArenaHere & { part: Part<'laps'> }): void {
		const { g, art: { palette } } = this, c = Course.of(part.around), ahead = part.speed * part.warns, tick = Math.floor(fight.time * 12), roll = dice(`shake${this.calm ? 0 : tick}`), rings = !!part.gate && gate > part.gate.holds - part.warns, shut = part.gate && going && gate < part.gate.holds ? c.near(part.gate).far : null;
		for (const e of fight.growth) if (e.lap && e.stun <= 0 && (!e.lap.held || rings)) for (let n = 0; n < 7; n++) {
			const far = roll() ** 1.5 * ahead + 8, { x, y } = beside(c, e.lap.far + far * part.way, (roll() - 0.5) * part.wide), high = this.calm ? 0 : roll() * 4 * (1 - far / ahead);
			// It only goes as far as a gate that's shut, until that's about to open.
			if (shut === null || rings || c.wrap((shut - e.lap.far) * part.way) > far) block(g, palette[told ? 'a' : 'c']!, x, y - high, 1, 1);
		}
	}
	/** The gate, and a lamp at each end of it that blinks when it's about to open. */
	#gate({ gate: { thing, x, y, holds }, warns }: { gate: Gate; warns: number }, { gate, going }: ArenaHere, time: number): HTMLCanvasElement {
		const { g, art: { palette } } = this, open = going < 1 || gate >= holds, { image } = this.sprites.still('things', thing, open ? 'open' : 'whole', false), left = Math.round(x - image.width / 2), top = Math.round(y) + 3 - image.height, on = open || (gate > holds - warns && (this.calm || Math.floor(time * 6) % 2 === 0));
		g.drawImage(image, left, top);
		for (const at of [left + 2, left + image.width - 7]) { block(g, palette.k!, at, top - 6, 5, 7); block(g, palette[on ? 'l' : 'A']!, at + 1, top - 5, 3, 4); if (on) block(g, palette.a!, at + 1, top - 2, 3, 1); }
		return image;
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
	/** The end of a belt's handrail, turning under. The glass that held up the rest of it is long gone. `into` is which way the belt is from there. */
	#handrail(x: number, y: number, into: number): void {
		const { g, art: { palette } } = this, at = (from: number, up: number, wide: number, tall: number, color: string) => block(g, palette[color]!, into > 0 ? x + from : x - from - wide, y - up, wide, tall);
		// What you can see through, and what holds it up.
		for (const [from, up] of [[6, 11], [5, 9], [14, 8], [13, 6], [21, 10]] as const) at(from, up, 2, 1, 'N');
		for (const from of [2, 17, 32]) { at(from, 12, 2, 10, 'k'); at(from, 12, 1, 10, 'g'); }
		at(0, 14, 41, 3, 'k'); at(-2, 13, 3, 2, 'k'); at(-3, 11, 2, 7, 'k'); at(-2, 5, 3, 2, 'k'); at(1, 14, 38, 1, 'Q');
		// Where it's come off.
		at(41, 12, 2, 4, 'k'); at(43, 9, 2, 5, 'k'); at(44, 5, 2, 4, 'k');
		at(-1, 2, 42, 2, 'G'); at(-1, 2, 42, 1, 'g');
	}

	/** Flat on the floor. */
	floor(fight: Fight): void {
		const { g, art: { palette } } = this;
		for (const here of fight.arena) { if (is(here, 'carries')) this.#belt(here); if (is(here, 'laps')) { g.drawImage(this.#track(fight, here.part), 0, 0); this.#shakes(fight, here); } }
		for (const here of fight.arena) if (is(here, 'circles')) {
			const { part } = here, c = Course.of(part.around), ahead = part.speed * part.warns;
			g.drawImage(this.#rails(fight, part, true), -PAST, 0);
			if (here.going < 1) continue;
			// Its lamp on the rails, as far ahead as it warns. They blink if she's on them.
			const on = !here.told || this.calm || Math.floor(fight.time * 10) % 2 === 0;
			for (let far = part.long / 2; far < ahead; far += 0.5) for (const side of [-GAUGE, GAUGE]) {
				const { x, y } = beside(c, here.at + far * part.way, side);
				if (y < fight.top || x < 0 || x > fight.width) continue;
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
	standing(run: Run, fight: Fight): [number, () => void][] {
		return fight.arena.flatMap((here): [number, () => void][] => {
			if (is(here, 'laps')) {
				const { gate, warns } = here.part;
				return [...fight.growth.filter((e) => e.down && e.stun > 0).map((e): [number, () => void] => [e.y + 0.5, () => this.#dazed(e, fight.time)]), ...(gate ? [[gate.y, () => this.behind(run, gate, this.#gate({ gate, warns }, here, fight.time))] as [number, () => void]] : [])];
			}
			if (is(here, 'carries')) { const [l, t, r, b] = here.part.box; return [t, b].flatMap((y) => ([[l, 1], [r, -1]] as const).map(([x, into]): [number, () => void] => [y + 1, () => this.#handrail(x, y + 1, into)])); }
			if (!is(here, 'circles')) return [];
			const car = this.#runs(here, fight.width).find((r) => r.y > fight.top), y = Math.round(here.part.around[3] + here.part.wide / 2 / TILT), high = this.art.things[here.part.thing]!.frames.whole!.rows.length;
			return [[y - 0.5, () => this.#wire(fight, here, high)], ...(car ? [[y, () => this.behind(run, { x: car.x, y }, this.#car(fight, here, car))] as [number, () => void]] : [])];
		});
	}
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		return fight.arena.flatMap((here): [number, number, number][] => {
			if (is(here, 'carries')) { const [l, t, r, b] = here.part.box, n = Math.ceil((r - l) / 34); return Array.from({ length: n + 1 }, (_, i): [number, number, number] => [l + (r - l) * i / n, (t + b) / 2, i % n ? 27 : 34]); }
			if (is(here, 'laps')) { const c = Course.of(here.part.around), n = Math.round(c.length / 38); return Array.from({ length: n }, (_, i): [number, number, number] => { const { x, y } = c.at(i / n * c.length); return [x, y, 22]; }).concat(here.part.gate ? [[here.part.gate.x, here.part.gate.y - 24, 46]] : []); }
			if (!is(here, 'circles')) return [];
			const { part, at } = here, c = Course.of(part.around), ahead = part.speed * part.warns, on = this.#runs(here, fight.width).flatMap(({ x, y }) => [-1, -0.33, 0.33, 1].map((k): [number, number, number] => [x + k * part.long * 0.4, y - 26, 42]));
			return here.going < 1 ? on : [...on, ...Array.from({ length: 9 }, (_, i) => c.at(at + (part.long / 2 + i * (ahead - part.long / 2) / 8) * part.way)).map((o, i): [number, number, number] => [o.x, o.y, 40 - i * 2])];
		});
	}
}
