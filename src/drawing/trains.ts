import type { Art } from '../art/check.ts';
import { carOf, compose, type Kit } from '../art/places.ts';
import { bare, busiest, type Outfit, outfits, type Rider } from '../art/trains.ts';
import { across, atGap, carsOf, roomOf } from '../rules/cars.ts';
import type { FightContent } from '../rules/content.ts';
import { LOAD } from './dress.ts';
import { block, type Canvas } from './paint.ts';
import { picture } from './rooms.ts';
import { blank } from './sprites.ts';

/** A train as the picture needs to know it. */
export interface TrainId { trip: string; direction: 0 | 1; /** The numbers of its cars, front to back, or an empty list if the feed doesn't say. */ cars: string[]; /** How full each of them is, or `DEAD` or `EMPTY`. */ loads: string[]; /** Which station it's at, as the gap between two cars stops in the same place for everyone there. */ station: number; /** What's riding in which of its cars. */ riders?: { id: string; at: number }[] }
/** A train that's not in service: one with no power, and one with its lights on and nobody in it. */
export const DEAD = 'dead', EMPTY = 'empty';
/** A block of light, in the room. */
type Pane = [x: number, y: number, w: number, h: number];
interface Car { image: HTMLCanvasElement; fit: Outfit | null }

/** Rows from the air over the roof down to the platform's edge. */
const TALL = 58;
/** The two leaves of a door, inside its frame. */
const LEAF = { in: 2, top: 17, wide: 15, tall: 39 };
/** The gap in the roof over a doorway, in a train she boards from behind. */
const WAY = { top: 3, tall: 14 };
const GLASS = { w: 17, h: 15 };
/** On a line nobody has drawn yet: how far a car's end doors are from its ends, and one car from the next. */
const END = 90, BETWEEN = 6;
/** How much of a car shows on a button. */
const PART = { y: 7, w: 80, h: 50 };
/** How many new pieces to paint in one go. A line's first train needs about a hundred. */
const AT_ONCE = 4;

/**
 * A line's trains, seen from the platform. The gap between two cars stops in front of her, with a doorway into each and the rest of
 * the real train ahead and behind. Every piece is painted once and kept, so a car is only pieces laid side by side.
 */
export class Trains {
	readonly #pieces = new Map<string, HTMLCanvasElement>();
	readonly #cars = new Map<string, Car>();
	#coming = '';
	/** Whole trains, by their cars and how full they are. */
	readonly #fits = new Map<string, Map<string, Outfit>>();
	/** The middle of each of a car's doors, from its left edge. */
	readonly doors: number[];
	readonly #out; readonly #sheet; readonly #kit;
	/** From one car to the next. */
	readonly #pitch: number;
	constructor(readonly art: Art, readonly content: FightContent, readonly line: string, readonly color: string, readonly width: number, readonly platform: number[]) {
		const here = carOf(line);
		this.#out = art.trains[here] ?? null;
		this.#sheet = art.places[here] ?? {};
		this.#kit = art.rooms[here]?.car as Kit | undefined;
		const wide = (draw: string) => this.#sheet[draw]!.rows[0]!.length, out = this.#out;
		this.doors = out ? out.bays.flatMap((b, i) => (b === out.door ? [out.bays.slice(0, i).reduce((sum, d) => sum + wide(d), 0) + wide(b) / 2] : [])) : [END, width / 2, width - END];
		this.#pitch = this.#wide + (out ? wide(out.between) : BETWEEN);
	}

	/** A car's own width. */
	get #wide(): number { return this.#out?.width ?? this.width; }
	/** How much of the train is ahead of her car and how much behind it, in game pixels. */
	reach(who: TrainId): { ahead: number; behind: number } {
		const { at, left } = this.stop(who), last = who.loads.length - 1, more = Math.abs(left);
		return { ahead: at * this.#pitch + more, behind: (last - at) * this.#pitch + more };
	}
	/** The whole of it, in game pixels. */
	long({ loads }: TrainId): number { return loads.length * this.#pitch; }
	/** Draws one that's going by without stopping, with its front at a column. */
	pass(g: Canvas, who: TrainId, front: number, from: number, to: number): void { const { at, left } = this.stop(who), way = who.direction ? 1 : -1; this.draw(g, who, front - left - way * at * this.#pitch - (way > 0 ? this.#wide : 0), 0, from, to); }
	/** From one car to the next, in game pixels. */
	get pitch(): number { return this.#pitch; }
	/** Which car stops with a door at the left doorway, and where its left edge comes to rest. */
	stop({ trip, loads, station, direction }: TrainId): { at: number; left: number } {
		const gap = across(atGap(trip, loads.length, station), direction);
		return { at: gap[0]!, left: this.platform[0]! - this.doors.at(-1)! };
	}

	/** A piece of the body with whatever covers it, or one drawing. */
	#piece(...names: string[]): HTMLCanvasElement {
		const name = names.join('+'), made = this.#pieces.get(name);
		if (made) return made;
		const rows = this.#sheet[names[0]!]!.rows, [image] = picture(compose(this.#sheet, { width: rows[0]!.length, floor: [], bays: [names] }, this.art.palette, this.art.shades, true, rows.length, rows.length));
		this.#pieces.set(name, image);
		return image;
	}
	/** What a train's cars are made of, or nothing if nobody has drawn the line's trains yet. */
	#fit(who: TrainId): Map<string, Outfit> | null {
		if (!this.#out || !this.#kit) return null;
		const names = carsOf(who), key = this.#train(who), idle = who.loads[0] === DEAD || who.loads[0] === EMPTY, out = idle ? bare(this.#out, who.loads[0] === EMPTY) : this.#out;
		if (!this.#fits.has(key)) this.#fits.set(key, outfits(this.#kit, out, this.#sheet, names, (name) => roomOf(this.content, this.line, name), (name) => idle ? 0 : LOAD[who.loads[names.indexOf(name)]!] ?? 0.6, (name) => this.#rider(who, names.indexOf(name))));
		return this.#fits.get(key)!;
	}
	#train(who: TrainId): string { return `${carsOf(who)}/${who.loads}/${(who.riders ?? []).map((r) => `${r.id}/${r.at}@${this.#rider(who, r.at)!.x}`)}`; }
	/** Whatever's riding in a car looks out where she can see it: on the side that stops nearest to her. */
	#rider(who: TrainId, i: number): Rider | undefined {
		const it = who.riders?.find((r) => r.at === i), { at, left } = this.stop(who), edge = left + (who.direction ? 1 : -1) * (at - i) * this.#pitch;
		return it && { id: it.id, x: this.#wide * (edge + this.#wide / 2 < this.width / 2 ? 0.73 : 0.27) };
	}
	#key(who: TrainId, name: string): string { return `${name}/${this.#train(who)}`; }
	#look(who: TrainId, name: string): Car {
		const key = this.#key(who, name), made = this.#cars.get(key);
		if (made) return made;
		const [image, g] = blank(this.#wide, TALL), fit = this.#fit(who)?.get(name) ?? null, car: Car = { image, fit };
		if (fit) {
			let x = 0;
			for (const bay of fit.layout.bays) { const piece = this.#piece(...bay); g.drawImage(piece, x, 0); x += piece.width; }
			for (const a of fit.layout.also!) g.drawImage(this.#piece(a.draw), a.x, a.y);
		} else this.#plain(g);
		this.#cars.set(key, car);
		return car;
	}
	/** A line nobody has drawn yet. */
	#plain(g: Canvas): void {
		const { width } = this, { palette } = this.art;
		block(g, '#e8f2ea', 0, 8, width, 44);
		block(g, '#b9cbc7', 0, 6, width, 3);
		block(g, this.color, 0, 36, width, 9);
		block(g, palette.k!, 0, 52, width, 6);
		block(g, '#7d9694', 0, 49, width, 3);
		for (let x = 12; x < width - 30; x += 40) { block(g, '#10333d', x, 15, 28, 17); block(g, '#ffe9ad', x + 1, 16, 26, 15); block(g, '#c9b27a', x + 1, 27, 26, 4); }
		for (const d of this.doors) { block(g, '#8ea6a4', d - 17, 11, 34, 47); block(g, '#10333d', d - 14, 13, 28, 45); }
		for (const x of [0, width - 3]) block(g, palette.k!, x, 6, 3, 46);
	}

	/** Gets a little more of a train ready: a few new pieces, or one car out of pieces it has. So it's all there before it's seen, and never painted in one go. The one before it is forgotten. Returns whether there was anything left to do. */
	prepare(who: TrainId): boolean {
		const coming = `${who.trip}/${this.#train(who)}`;
		if (coming !== this.#coming) { this.#coming = coming; this.clear(); }
		const next = carsOf(who).find((name) => !this.#cars.has(this.#key(who, name)));
		if (!next) return false;
		const fit = this.#fit(who)?.get(next), needs = fit ? [...fit.layout.bays, ...fit.layout.also!.map((a) => [a.draw]), [fit.open], ...[...fit.ends.front, ...fit.ends.back, this.#out!.between].map((d) => [d])].filter((names) => !this.#pieces.has(names.join('+'))) : [];
		if (needs.length) for (const names of needs.slice(0, AT_ONCE)) this.#piece(...names);
		else this.#look(who, next);
		return true;
	}
	/** Where whatever's riding in a car looks out, from its left edge. */
	lookout(who: TrainId, i: number): number | null { return this.#fit(who)?.get(carsOf(who)[i]!)?.rider ?? null; }
	/** Part of one car, where the most is looking out. */
	portrait(who: TrainId, i: number): HTMLCanvasElement {
		const { image: car, fit } = this.#look(who, carsOf(who)[i]!), [image, g] = blank(PART.w, PART.h), its = fit?.rider ?? null;
		const x = its !== null ? Math.round(Math.min(Math.max(0, its + GLASS.w / 2 - PART.w / 2), this.#wide - PART.w)) : busiest((this.#out?.spots.window ?? []).map(([at]) => at), fit?.watched ?? [], GLASS.w + 2, PART.w, this.#wide, this.doors.map((d) => [d, LEAF.wide + LEAF.in]));
		g.drawImage(car, x, PART.y, PART.w, PART.h, 0, 0, PART.w, PART.h);
		return image;
	}
	/** Forgets the cars that have been. The pieces they're made of are kept. */
	clear(): void { this.#cars.clear(); this.#fits.clear(); }

	/** The cars that can be seen between two columns of the room, and where each one's left edge is. `x` is how far the train has to go. */
	#seen(who: TrainId, x: number, from: number, to: number): { car: Car; left: number; i: number; last: number }[] {
		const names = carsOf(who), way = who.direction ? 1 : -1, stop = this.stop(who);
		return names.flatMap((name, i) => { const left = stop.left + x + way * (stop.at - i) * this.#pitch; return left - 40 < to && left + this.#pitch + 40 > from ? [{ car: this.#look(who, name), left, i, last: names.length - 1 }] : []; });
	}
	/** `open` is how far the doors are, from 0 to 1, or how far each one is. One that's `below` stands between her and us, so the two doorways she can use are cut through the roof to where she is. */
	draw(g: Canvas, who: TrainId, x: number, open: number | ((car: number, door: number) => number), from: number, to: number, below = false): void {
		const right = who.direction === 1;
		for (const { car, left, i, last } of this.#seen(who, x, from, to)) {
			g.drawImage(car.image, left, 0);
			if (below) this.#under(g, left);
			if (car.fit) {
				if (i !== (right ? 0 : last)) g.drawImage(this.#piece(this.#out!.between), left + this.#wide, 0);
				if (i === 0) this.#end(g, car.fit.ends.front, left, right);
				if (i === last) this.#end(g, car.fit.ends.back, left, !right);
			}
			this.doors.forEach((d, k) => { const wide = typeof open === 'number' ? open : open(i, k); if (wide <= 0) return; this.#open(g, car, left, d - 17, wide); if (below && this.platform.some((x) => Math.abs(x - left - d) < 4)) this.#way(g, left + d, wide); });
		}
	}
	#end(g: Canvas, ends: [string, string], left: number, right: boolean): void {
		const image = this.#piece(ends[right ? 1 : 0]);
		g.drawImage(image, right ? left + this.#wide : left - image.width, 0);
	}
	/** The way in from the platform behind it: a gap in the roof, as wide as the doors are open. */
	#way(g: Canvas, x: number, open: number): void {
		const half = Math.round(LEAF.wide * open), { k, w, y } = this.art.palette;
		block(g, k!, x - half - 2, WAY.top, half * 2 + 4, WAY.tall);
		block(g, w!, x - half, WAY.top, half * 2, WAY.tall);
		block(g, y!, x - half, WAY.top, half * 2, 2);
	}
	/** Its wheels, and the shade it stands in. */
	#under(g: Canvas, left: number): void {
		const { k, G, M } = this.art.palette;
		g.globalAlpha = 0.6;
		block(g, k!, left - 3, TALL, this.#pitch + 3, 8);
		g.globalAlpha = 1;
		if (this.#out?.under) for (const [draw, x] of this.#out.under) g.drawImage(this.#piece(draw), left + x, TALL);
		else for (const truck of [28, this.#wide - 74]) { block(g, k!, left + truck, TALL, 46, 4); for (const wheel of [5, 30]) { block(g, k!, left + truck + wheel - 1, TALL, 13, 9); block(g, G!, left + truck + wheel, TALL, 11, 8); block(g, M!, left + truck + wheel + 3, TALL + 8, 5, 1); } }
	}
	/** The inside, and what's left of the two leaves as they slide into the walls. */
	#open(g: Canvas, { image, fit }: Car, left: number, d: number, open: number): void {
		if (fit) g.drawImage(this.#piece(fit.open), left + d, 0);
		else { block(g, '#ffe9ad', left + d + 3, 13, 28, 45); block(g, '#17414c', left + d + 3, 18, 28, 28); }
		const gone = Math.round(LEAF.wide * open), shows = LEAF.wide - gone, a = d + LEAF.in, b = a + LEAF.wide;
		if (!shows) return;
		g.drawImage(image, a + gone, LEAF.top, shows, LEAF.tall, left + a, LEAF.top, shows, LEAF.tall);
		g.drawImage(image, b, LEAF.top, shows, LEAF.tall, left + b + gone, LEAF.top, shows, LEAF.tall);
	}
	/** What shines out of it on a dark platform: its windows, its doorways once they're open, and where its headlights are. */
	lights(who: TrainId, x: number, open: number, from: number, to: number): { panes: Pane[]; lamp: number | null } {
		const panes: Pane[] = [], way = who.direction ? 1 : -1;
		let lamp: number | null = null;
		for (const { left, i } of this.#seen(who, x, from, to)) {
			for (const [wx, wy] of this.#out?.spots.window ?? []) panes.push([left + wx + 1, wy + 1, GLASS.w, GLASS.h]);
			if (open > 0) for (const d of this.doors) { const half = Math.round(13 * open); panes.push([left + d - half, 16, half * 2, 42]); }
			if (i === 0) lamp = way > 0 ? left + this.#wide + 12 : left - 12;
		}
		return { panes, lamp };
	}
}
