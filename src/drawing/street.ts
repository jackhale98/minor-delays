import type { Art } from '../art/check.ts';
import type { Frame } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { clamp } from '../rules/hits.ts';
import { type Doorway, doorways } from '../rules/parts/doors.ts';
import type { Fight, Happened } from '../rules/state.ts';
import { block, type Canvas, dice, letter, oval } from './paint.ts';
import { type Painted, picture } from './rooms.ts';

// What a bus is out on: the street going by on the far side of it, and whatever it stops for. The bus itself is a room like any other.
// Its drawings are in art/places/bus.

/** The folder with the bus and its street in it. */
export const BUS = 'bus';
/** The rows of the street: where the shops stand, the curb, and the paint in the middle of the road. */
const ROW = { foot: 47, curb: 55, line: 176 };
/** How fast it goes at best, in pixels a second, how quickly it gets there, and how far it leans when it stops. */
const PACE = { most: 150, gains: 1.1, leans: 2 };
/** The least that shows over the roof, which keeps the sign on the front out from under her health on the smallest screens. */
export const HEAD = 4;
/** Where the buttons really start, inside what's kept clear for them. */
const SPARE = 4;
/** The lamps at each end, how far the light in front reaches, and where the wheels are. */
const LAMPS = { front: { x: -13, y: 125 }, back: { x: 284, y: 91 } }, REACH = 64, WHEELS = [79, 224];
/** What's along the street, over and over. */
const SHOPS = ['shop-donuts', 'decker-cream', 'shop-roast-beef', 'decker-blue', 'shop-liquors', 'shop-donuts-too', 'lot', 'decker-green', 'shop-bank'];
/** What it stops for, by what the rules call it: each drawing, how far along the bus it ends up, and the row its foot is on. */
const STOPS: Record<string, readonly (readonly [draw: string, x: number, foot: number])[]> = {
	light: [['light', 82, 58], ['light', -33, 58], ['crossing', -51, 178]],
	stop: [['stop-shelter', 74, 53], ['stop-sign', 200, 54]],
	jam: [['car-gray', 58, 62], ['car-white', -8, 62], ['car-blue', 202, 62], ['car-blue', -70, 176], ['car-white', -140, 176], ['car-gray', -204, 176]],
	station: [['station', 79, 53]]
};
/** The street at each hour: the sky from the top down, whether it's light, and what the colors turn into. */
const HOURS: Record<string, { sky: string[]; day: boolean; tone?: Record<string, string> }> = {
	day: { sky: ['N', 'N', 'g'], day: true },
	dusk: { sky: ['n', 'O', 'a'], day: false },
	night: { sky: ['K', 'K', 'D'], day: false }
};

interface Left { kind: string; x: number; y: number; age: number }
/** Draws a kind of growth, standing somewhere. */
export type Stands = (kind: string, x: number, y: number, age: number) => void;

export class Street {
	/** How far it's come, and how fast it's going. */
	#gone = 0; #speed = 0; #lean = 0;
	/** What it's stopping for, or has stopped for since, by how far along the street that is. */
	#stops: { at: string; x: number }[] = [];
	#door: Doorway | null = null; #from = 0; #pulls = 0; #first = 0;
	/** Whatever's gone out of the back, which stays where it lands. */
	#left: Left[] = [];
	readonly #made = new Map<string, HTMLCanvasElement>();
	readonly #hour; readonly #shops: [string, number][] = []; readonly #long: number;
	constructor(readonly art: Art, sky = 'night', readonly calm = false, /** What the station it's going to is called, for the sign on it. */ public name = '') {
		this.#hour = HOURS[sky] ?? HOURS.night!;
		let x = 0;
		for (const s of SHOPS) { this.#shops.push([s, x]); x += this.#frame(s).rows[0]!.length + 3; }
		this.#long = x;
		this.#first = dice(name)() * x;
	}
	#frame(name: string): Frame { return this.art.places[BUS]![name]!; }
	#piece(name: string): HTMLCanvasElement {
		const { rows, notes } = this.#frame(name), key = notes.name ? `${name}/${this.name}` : name;
		let made = this.#made.get(key);
		if (made) return made;
		const { day } = this.#hour, [image, g] = picture(compose(this.art.places[BUS]!, { width: rows[0]!.length, floor: [], bays: [[name]] }, this.art.palette, this.art.shades, day, rows.length, rows.length));
		if (notes.name) letter(g, this.name, Number(notes.name[0]), Number(notes.name[1]), this.art.palette.w!);
		if (notes.glows) { const [x, y, w, h] = notes.glows.map(Number) as [number, number, number, number]; block(g, this.art.palette.o!, x + 1, y, w - 2, h); block(g, this.art.palette.o!, x, y + 1, w, h - 2); }
		this.#made.set(key, made = image);
		return made;
	}

	happen(h: Happened, fight: Fight): void { if (h.type === 'out') this.#left.push({ kind: h.kind, x: h.x - this.#gone, y: fight.top, age: 0 }); }
	step(fight: Fight, dt: number): void {
		const here = doorways(fight)[0], d = here?.now ?? null, warns = here?.left ?? 0;
		if (d && d !== this.#door) {
			// It slows evenly, so where it'll be by then is known, and what it's stopping for is put there.
			this.#from = this.#speed;
			this.#pulls = warns;
			this.#stops.push({ at: d.stop ?? '', x: -(this.#gone + this.#speed * warns / 2) });
		}
		this.#door = d;
		if (d) this.#speed = warns > 0 && this.#pulls > 0 ? this.#from * warns / this.#pulls : 0;
		else if (!fight.stopping) this.#speed += (PACE.most - this.#speed) * PACE.gains * dt;
		this.#gone += this.#speed * dt;
		this.#lean += ((d && warns <= 0 ? PACE.leans : 0) - this.#lean) * Math.min(1, dt * 12);
		for (const l of this.#left) l.age += dt;
		this.#left = this.#left.filter((l) => l.x + this.#gone < 420);
		this.#stops = this.#stops.filter((s) => s.x + this.#gone < 420);
	}
	/** How far down it is on the side its doors are on. */
	get lean(): number { return this.calm ? 0 : Math.round(this.#lean); }

	/** Where the left of the screen is. The whole bus is on it, nose and tail, as near the middle as the buttons leave room for. Where they don't leave enough, it shows the end she's nearer to. */
	camera(x: number, width: number, { from, image }: Painted, columns: number, clear: { left: number; right: number; buttons: number }): number {
		const tail = image.width + from - width, right = columns - clear.right - clear.buttons, most = right - width - tail + SPARE, front = Math.max(clear.left, 2 - from);
		if (most >= front) return -Math.min(Math.round((columns - width) / 2), most);
		return -Math.round(front + (Math.min(front, right - width) - front) * clamp((x / width - 0.25) * 2, 0, 1));
	}

	/** Everything outside, in the room's own places, from one side of the screen to the other. */
	draw(g: Canvas, fight: Fight, left: number, top: number, columns: number, rows: number, stands: Stands): void {
		const { palette } = this.art, { sky, day } = this.#hour, right = left + columns, pick = (on: string, off: string) => palette[day ? on : off]!, wrap = (v: number, by: number) => ((v % by) + by) % by, roll = dice('sky');
		sky.forEach((c, i) => block(g, palette[c]!, left, i ? -8 + i * 16 : top, columns, i ? 60 : 60 - top));
		if (sky[0] === 'K') for (let i = 0; i < 40; i++) block(g, palette.G!, left + roll() * columns, -20 + roll() * 50, 1, 1);
		for (const [name, x] of this.#shops) {
			const image = this.#piece(name), at = wrap(Math.round(x + this.#first + this.#gone) - left + image.width, this.#long) + left - image.width;
			for (let i = at; i < right; i += this.#long) g.drawImage(image, i, ROW.foot - image.height);
		}
		block(g, pick('s', 'q'), left, ROW.foot, columns, ROW.curb - ROW.foot);
		block(g, pick('S', 'j'), left, ROW.foot, columns, 1);
		for (let x = left + wrap(Math.round(this.#gone) - left, 22); x < right; x += 22) block(g, pick('S', 'j'), x, ROW.foot, 1, ROW.curb - ROW.foot);
		block(g, pick('m', 'G'), left, ROW.curb, columns, 1);
		block(g, pick('G', 'K'), left, ROW.curb + 1, columns, top + rows - ROW.curb);
		block(g, pick('q', 'k'), left, ROW.curb + 1, columns, 2);
		// Tar over old cracks, so it's seen to move, and the two lines down the middle.
		for (let i = 0; i < 14; i++) { const x = wrap(i * 61 + this.#gone - left, 854) + left - 40; block(g, pick('q', 'k'), x, 66 + (i * 37) % 104, 16 + (i * 7) % 20, 1); }
		for (const y of [ROW.line, ROW.line + 3]) block(g, pick('y', 'Y'), left, y, columns, 1);
		// Somebody's keeping a space.
		{ const chair = this.#piece('saver'), x = wrap(Math.round(this.#gone + 300) - left, 1140) + left - 60; g.drawImage(chair, x, 63 - chair.height); }
		for (const { at, x } of this.#stops) for (const [draw, along, foot] of STOPS[at] ?? []) { const image = this.#piece(draw); g.drawImage(image, Math.round(x + this.#gone) + along, foot - image.height); }
		// The rest of them, waiting to get on.
		const here = doorways(fight)[0], wait = this.#stops.at(-1);
		if (here && wait && !fight.stopping) { const d = here.now, n = Math.ceil(4 * (here.left > 0 ? 1 : Math.max(0, d.closes / 5))); for (let i = 0; i < n; i++) stands('', Math.round(wait.x + this.#gone) + (d.from ?? d.x) - 12 + i * 11, ROW.curb - 1 - (i % 2) * 3, i * 0.3 + fight.time); }
		for (const l of this.#left) { const up = Math.max(0, 1 - l.age / 0.35); stands(l.kind, Math.round(l.x + this.#gone), ROW.curb + 4 - Math.round(Math.sin(up * Math.PI) * 9), l.age); }
		g.globalAlpha = day ? 0.35 : 0.6;
		oval(g, palette.k!, fight.width / 2, 170, fight.width / 2 + 10, 4);
		g.globalAlpha = 1;
		if (!day) this.#beams(g, left, !!here);
	}
	/** After dark: what the headlights fall on, and the brake lights on the road behind. */
	#beams(g: Canvas, left: number, braking: boolean): void {
		const { palette } = this.art, { front, back } = LAMPS;
		g.save();
		g.beginPath();
		g.rect(left, front.y - 8, front.x - left, ROW.line - front.y + 6);
		g.clip();
		for (let far = 0; far < REACH && front.x - far >= left; far++) {
			g.globalAlpha = 0.24 * (1 - far / REACH);
			const top = front.y - 4 + Math.round(far * 0.3);
			block(g, palette.a!, front.x - far, top, 1, Math.min(ROW.line - 6, front.y + 7 + Math.round(far * 1.1)) - top);
		}
		// Where it comes down on the road.
		g.globalAlpha = 0.16;
		for (const r of [40, 30, 20]) oval(g, palette.a!, front.x - 30, 158, r, r * 0.34);
		g.restore();
		g.globalAlpha = braking ? 0.3 : 0.12;
		for (const r of [9, 15, 21]) oval(g, palette.o!, back.x + 12, 164, r, r / 3);
		g.globalAlpha = 1;
	}
	/** What goes on the bus once that's drawn: its wheels going round, its brake lights, and the sign that lights up when she's pulled the cord. */
	over(g: Canvas, fight: Fight): void {
		const { palette } = this.art, d = doorways(fight).length, { back } = LAMPS;
		if (d || !this.#hour.day) block(g, palette.o!, back.x, back.y, 5, 9);
		if (d) block(g, palette.a!, back.x + 1, back.y + 2, 3, 5);
		for (const x of WHEELS) for (let i = 0; i < 4; i++) { const a = -this.#gone / 10.5 + i * Math.PI / 2; block(g, palette.K!, x + Math.cos(a) * 5 - 1, 164 + Math.sin(a) * 5 - 1, 2, 2); }
		letter(g, 'STOP', 124, 12, palette[fight.asked ? 'o' : 'q']!);
	}
}
