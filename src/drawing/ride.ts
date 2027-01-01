import type { Art } from '../art/check.ts';
import { carOf, compose, type Layout, type Rooms } from '../art/places.ts';
import { type Look, lookOf, type Ride as Inside, STRETCH } from '../art/ride.ts';
import type { Beside, Hour, Windows } from '../art/views.ts';
import { carsOf } from '../rules/cars.ts';
import type { FightContent } from '../rules/content.ts';
import type { Run } from '../rules/state.ts';
import { trackOf } from '../rules/track.ts';
import { plain } from './dress.ts';
import { block, type Canvas, letter } from './paint.ts';
import { paintRoom, picture, stripe } from './rooms.ts';
import { FULL, type Platform, power, Route } from './route.ts';
import { blank, glow } from './sprites.ts';
import { type TrainId, Trains } from './trains.ts';
import type { View } from './view.ts';

/** A real train going the other way. `at` is when its front reaches her window, in seconds from the start of the ride. */
export interface Meeting { at: number; who: TrainId }

/** How fast one going the other way comes past, in game pixels a second, and the least time between two of them. They're on the same track. */
const CLOSING = 1000, APART = 0.4;
/** The rows of a platform's room that are the far track, with the train that's on it. A far platform is seen lower down, as our own track is where the near edge would be. */
const [TRACK, ACROSS, BESIDE] = [57, 7, -1];
/** Where people stand, in rows of the window: across the tracks, and right beside the train. */
const FEET = { far: 43, near: 71 };
/** How fast things go by, against the track: a long way off, and just past the fence. */
const [FAR, NEAR] = [0.12, 0.45];
/** With less movement, how far past the last platform the last still picture is. */
const BEYOND = 240;
const POLES = 260, SEAT = 64, NUMBER = /^\d{4}$/;
const wrap = (v: number, by: number) => ((v % by) + by) % by;
/** How the train leans the straps: seconds after another one hits the air in front of them, and which way they go. */
const JOLT = [[0.12, 1], [0.24, 2], [0.36, 1]] as const;

/** One of those, once it's known when the last of it has gone. */
interface Passing extends Meeting { ends: number }
interface Station { image: HTMLCanvasElement; /** The row of the window it starts at. */ y: number; /** Whether the floor beside the train belongs to it, and hides the bottom of a train. */ near: boolean }

/** A quiet ride, from the seats. Call `step` after each step of the rules, and `draw` for every frame. It never changes anything. */
export class Ride {
	readonly route: Route;
	readonly #in: Inside; readonly #out: Windows; readonly #hour: Hour; readonly #look: Look; readonly #sheet;
	readonly #pieces = new Map<string, HTMLCanvasElement>();
	readonly #stations = new Map<string, Station>();
	readonly #trains: Trains;
	readonly #name: string;
	readonly #riders: { who: string; seat: number }[];
	/** What's riding in this car, on the sill of the middle window. */
	readonly #sill: string | null;
	#wall: HTMLCanvasElement | null = null; #seats: HTMLCanvasElement | null = null; #shade = blank(1, 1); #pool = blank(1, 1); #eyes: HTMLCanvasElement | null = null;
	#time = 0; #pull = 0; #jolt = 9;
	/** With less movement, the world doesn't run past. It changes from one still picture to the next. */
	#still = { from: 0, to: 0, age: 1 };

	/** Whether anybody has drawn the inside of this line's cars. */
	static drawn(art: Art, line: string): boolean { return !!art.rides[carOf(line)] && !!art.views[carOf(line)]; }
	constructor(readonly art: Art, content: FightContent, readonly run: Run, readonly color: string, readonly calm = false, /** Whether it's day, dusk or night. */ sky = 'night', /** What's riding in her car, from keeps/. */ rider?: string, /** The line's three colors on the map. */ readonly colors?: readonly string[]) {
		const here = carOf(run.at.line), train = run.train!, lit = run.lit.filter((id) => id !== run.home).length;
		this.route = new Route(run);
		this.#in = art.rides[here]!;
		this.#out = art.views[here]!;
		this.#hour = this.#out.hours[sky] ?? this.#out.hours.night!;
		this.#sheet = art.places[here]!;
		this.#name = carsOf(train)[train.at]!;
		this.#look = lookOf(this.#in, this.#name, run.fight!.room);
		this.#sill = rider && this.#sheet[`ride-${rider}`] ? `ride-${rider}` : null;
		this.#trains = new Trains(art, content, run.at.line, color, STRETCH, [0]);
		this.#riders = [{ who: art.home.camp.riders.her, seat: 0 }, ...art.home.camp.riders.seated.filter((r) => r.lit <= lit)];
	}

	/** A drawing with others on top of it, painted once. `lit` is false for how it looks at night. */
	#piece(names: readonly string[], lit = true, sheet = this.#sheet, tone?: Record<string, string>): HTMLCanvasElement {
		const key = `${names.join('+')}/${lit}`, made = this.#pieces.get(key);
		if (made) return made;
		const { rows } = sheet[names[0]!]!, [image] = picture(compose(sheet, { width: rows[0]!.length, floor: [], bays: [[...names]], light: { tone } }, this.art.palette, this.art.shades, lit, rows.length, rows.length));
		this.#pieces.set(key, image);
		return image;
	}
	#person(name: string): HTMLCanvasElement { return this.#piece([name], true, this.art.home.sheet); }
	#at(name: string): number[] { return (this.#sheet[name]!.notes.at ?? [0, 0]).map(Number); }

	/** After each step of the rules. */
	step(run: Run, dt: number, meets: readonly Meeting[] = []): void {
		const { route } = this, before = route.speed, passing = this.#passing(meets).some((m) => Math.abs(m.at - this.#time) < dt);
		route.step(run, dt);
		this.#time += dt;
		this.#pull = (route.speed - before) / dt;
		this.#jolt = passing ? 0 : this.#jolt + dt;
		const { beside, gone } = route, { to } = this.#still;
		this.#still.age += dt;
		// Between two stations one still will do, halfway to the next.
		if (beside ? to !== beside.x : route.platforms.some((p) => p.x === to)) {
			const next = route.platforms.find((p) => p.x > gone);
			this.#still = { from: to, to: beside?.x ?? (next ? (gone + next.x - next.half) / 2 : gone + BEYOND), age: 0 };
		}
	}
	/** Too late to ask for the last lit station: it's gone by. */
	get late(): boolean { return this.route.late; }

	/** The trains it meets, in order. Two can't be in the same place, so the second waits for the first. Nothing comes out of the dark. */
	#passing(meets: readonly Meeting[]): Passing[] {
		let free = 0;
		return meets.filter((m) => m.who.direction !== this.run.direction && m.who.loads.length).sort((a, b) => a.at - b.at).map((m) => {
			const at = Math.max(m.at, free), ends = at + this.#trains.long(m.who) / CLOSING;
			free = ends + APART;
			return { who: m.who, at, ends };
		});
	}

	/** Gets one more thing ready that will be needed later on. */
	#prepare(meets: readonly Meeting[], name: (station: string) => string): void {
		const next = this.#passing(meets).find((m) => m.ends > this.#time);
		if (next && this.#trains.prepare(next.who)) return;
		const p = this.route.platforms.find((q) => !this.#stations.has(q.station) && q.x > this.route.gone - STRETCH);
		if (p) return void this.#station(p, name);
		const { tunnel } = this.#in, { riders } = this.art.home.camp, later: (() => void)[] = [];
		const want = (names: readonly string[], lit = true) => { if (!this.#pieces.has(`${names.join('+')}/${lit}`)) later.push(() => this.#piece(names, lit)); };
		if (this.route.deadFrom !== null) for (const names of tunnel.walls) want(names, false);
		for (const { station } of this.route.outdoors) { const b = this.#beside(station); for (const names of [...b.far, ...b.near]) for (const lit of new Set([this.#hour.day, this.route.deadFrom === null && this.#hour.day])) want(names, lit); }
		for (const who of [riders.gives.draw, ...riders.growth]) if (!this.#pieces.has(`${who}/true`)) later.push(() => this.#person(who));
		later[0]?.();
	}

	/** One station, as it's seen from the train. */
	#station(p: Platform, name: (station: string) => string): Station {
		const made = this.#stations.get(p.station);
		if (made) return made;
		const { art } = this, { palette, shades } = art, id = p.station, sign = name(id), from = (kinds?: Rooms) => (kinds?.stop ?? kinds?.platform) as Layout | undefined, own = from(art.rooms[id]), line = own ? null : plain(art, this.run.at.line, p.open), room = own ?? from(line?.kinds), sheet = line?.sheet ?? art.places[id];
		let view: Station;
		if (room?.bays && sheet) {
			const { past: _, ...rest } = room, far = room.across !== undefined, [image, g] = picture(compose(sheet, rest, palette, shades, p.lit, far ? TRACK + 2 : 74, 66)), at = sheet.sign?.notes.name;
			if (at) for (const s of room.also ?? []) if (s.draw === 'sign') letter(g, sign, s.x + Number(at[0]), s.y + Number(at[1]), palette[p.lit ? 'w' : 'M']!);
			view = { image, y: far ? ACROSS : BESIDE, near: !far };
		} else if (p.open) {
			const stop = this.#piece([this.#in.air.stop], p.lit), [image, g] = blank(STRETCH, stop.height), wide = letter(null, sign, 0, 0, '') + 14, { sign: plate, dark } = stripe(this.color, this.colors);
			for (let x = 0; x < STRETCH; x += stop.width) g.drawImage(stop, x, 0);
			for (const x of [STRETCH * 0.25, STRETCH * 0.75]) {
				block(g, palette.k!, x - wide / 2 - 1, 17, wide + 2, 15);
				block(g, p.lit ? plate[0] : dark, x - wide / 2, 18, wide, 9);
				block(g, palette[p.lit ? 'w' : 'M']!, x - wide / 2, 27, wide, 4);
				letter(g, sign, x, 20, palette[p.lit ? 'w' : 'M']!);
			}
			view = { image, y: 0, near: false };
		} else {
			const made = paintRoom({ kind: p.lit ? 'stop' : 'platform', width: STRETCH, top: 66, bottom: 168, open: false, name: sign, color: this.color, colors: this.colors, doors: [] }, palette), [image, g] = blank(STRETCH, 74);
			g.drawImage(made.image, made.from, 0);
			view = { image, y: BESIDE, near: true };
		}
		this.#stations.set(p.station, view);
		return view;
	}
	/** What's beside the tracks at a station that's in the air. */
	#beside(station: string): Beside { const { beside } = this.#out; return beside[station] ?? Object.values(beside)[0]!; }

	/** The whole view, with the health and everything else on screen left to the scene. */
	draw(g: Canvas, view: View, run: Run, name: (station: string) => string, meets: readonly Meeting[] = []): void {
		const { columns, rows } = view, { window: w, seat } = this.#in, top = Math.max(0, Math.floor((rows - 200) / 2)), middle = Math.floor(columns / 2), { route, calm } = this, { off, lamp, hiding, seen } = power(route.dark, route.rest, calm);
		if (this.#wall?.height !== rows || this.#shade[0].width !== columns) this.#build(columns, rows, top);
		this.#prepare(meets, name);
		const passing = this.#passing(meets).filter((m) => m.at < this.#time + 1 && this.#time < m.ends + 0.3 && (route.dark === null || m.at < this.#time - route.dark)), y = top + w.top;
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.save();
		g.beginPath();
		g.rect(0, y, columns, w.tall);
		g.clip();
		const { from, to, age } = this.#still;
		if (!calm) this.#world(g, columns, middle, y, route.gone, name);
		else {
			this.#world(g, columns, middle, y, to, name);
			if (age < 0.35) {
				const [canvas, pool] = this.#pool;
				pool.setTransform(1, 0, 0, 1, 0, 0);
				this.#world(pool, columns, middle, 0, from, name);
				g.globalAlpha = 1 - age / 0.35;
				g.drawImage(canvas, 0, y);
				g.globalAlpha = 1;
			}
		}
		for (const m of passing) this.#train(g, columns, middle, y, m, calm ? to : route.gone);
		if (off < 1) this.#faces(g, middle, top, columns, passing, hiding, seen);
		g.restore();
		const jolt = !calm && this.#jolt < 0.12 ? 1 : 0;
		g.drawImage(this.#wall!, 0, jolt);
		if (jolt) g.drawImage(this.#wall!, 0, 0, columns, 1, 0, 0, columns, 1);
		for (const [a, b] of this.#bright(columns, middle, passing)) block(g, this.art.palette.w!, a, y + w.tall + 3 + jolt, b - a, 1);
		this.#straps(g, columns, middle, top);
		this.#seated(g, run, middle, top + jolt, hiding);
		g.drawImage(this.#seats!, 0, top + seat.top + jolt);
		if (off > 0) this.#dark(g, columns, rows, middle, top, off, lamp);
	}

	/** The parts that don't move, painted once for the size of the screen: the wall with holes for its windows, and the row of seats. */
	#build(columns: number, rows: number, top: number): void {
		const { window: w, seat, number } = this.#in, { windows, seats = [seat.draw] } = this.#look, middle = Math.floor(columns / 2), wide = this.#sheet[w.draw]!.rows[0]!.length, each = Math.ceil((columns / 2 - wide / 2) / wide);
		const [image, g] = blank(columns, rows);
		for (let i = -each; i <= each; i++) {
			const bay = this.#piece([w.draw, ...windows[wrap(i, windows.length)]!, ...(i === 0 && this.#sill ? [this.#sill] : [])]), left = middle - wide / 2 + i * wide;
			g.drawImage(bay, 0, 0, wide, 1, left, 0, wide, top + 1);
			g.drawImage(bay, left, top);
		}
		if (NUMBER.test(this.#name)) {
			const [x, y] = this.#at(number.plate) as [number, number], left = middle - wide / 2 + x;
			for (const [draw, on, down] of [[number.plate, 0, 0], ...[...this.#name].map((d, i) => [number.digit + d, number.from[0] + i * number.apart, number.from[1]] as const)] as const) g.drawImage(this.#piece([draw]), left + on, top + y + down);
		}
		this.#wall = image;
		const tile = this.#sheet[seat.draw]!.rows.length, [row, s] = blank(columns, Math.max(1, rows - top - seat.top)), first = middle - seat.her - SEAT / 2;
		for (let i = Math.floor(-first / SEAT); first + i * SEAT < columns; i++) {
			const piece = this.#piece([seats[wrap(i, seats.length)]!]);
			s.drawImage(piece, first + i * SEAT, 0);
			if (row.height > tile) s.drawImage(piece, 0, tile - 1, SEAT, 1, first + i * SEAT, tile, SEAT, row.height - tile);
		}
		this.#seats = row;
		this.#shade = blank(columns, rows);
		this.#pool = blank(columns, w.tall);
	}

	/** Pieces side by side that go by at some share of the train's speed. `pick` gives the piece for a spot along the track. */
	#tiles(g: Canvas, columns: number, middle: number, y: number, gone: number, speed: number, wide: number, pick: (i: number, x: number) => HTMLCanvasElement | null): void {
		const off = gone * speed, half = Math.max(middle, columns - middle);
		for (let i = Math.floor((off - half) / wide); i * wide <= off + half; i++) {
			const image = pick(i, (i + 0.5) * wide / speed), x = this.route.way > 0 ? i * wide - off : off - (i + 1) * wide;
			if (image) g.drawImage(image, Math.round(middle + x), y);
		}
	}
	/** Everything outside, from some way along the track, with row 0 of the window at `y`. */
	#world(g: Canvas, columns: number, middle: number, y: number, gone: number, name: (station: string) => string): void {
		const { route } = this, { way } = route, on = (x: number) => Math.round(middle + way * (x - gone));
		// Each stretch of tunnel or open air that can be seen.
		const edges = [gone - columns, ...route.mouths.map((m) => m.x).filter((x) => Math.abs(x - gone) < columns), gone + columns];
		for (let i = 0; i + 1 < edges.length; i++) {
			const a = on(edges[i]!), b = on(edges[i + 1]!), open = route.openAt((edges[i]! + edges[i + 1]!) / 2), paint = () => (open ? this.#air(g, columns, middle, y, gone) : this.#tunnel(g, columns, middle, y, gone));
			if (edges.length === 2) { paint(); continue; }
			g.save();
			g.beginPath();
			g.rect(Math.min(a, b), y, Math.abs(b - a), this.#in.window.tall);
			g.clip();
			paint();
			g.restore();
		}
		for (const m of route.mouths) if (Math.abs(m.x - gone) < columns) {
			const image = this.#piece([this.#in.tunnel.mouth], this.#hour.day), right = m.open === way > 0;
			g.save();
			g.translate(on(m.x), y);
			if (!right) g.scale(-1, 1);
			g.drawImage(image, -10, 0);
			g.restore();
		}
		for (const p of route.platforms) if (Math.abs(p.x - gone) < p.half + columns) {
			const s = this.#station(p, name), left = on(p.x) - p.half;
			// Nothing but track below the end of the picture.
			if (!p.open) block(g, this.art.palette.k!, left, y, p.half * 2, this.#in.window.tall);
			if (s.y > 0) g.drawImage(s.image, STRETCH / 2 - p.half, 0, p.half * 2, 1, left, y, p.half * 2, s.y);
			g.drawImage(s.image, STRETCH / 2 - p.half, 0, p.half * 2, s.image.height, left, y + s.y, p.half * 2, s.image.height);
			if (!p.open) { const end = this.#piece([this.#in.tunnel.end], p.lit); g.drawImage(end, left - end.width, y); g.drawImage(end, left + p.half * 2, y); }
			if (p.lit) this.#waiting(g, p, left, y, s.near);
		}
	}
	/** Somebody's waiting at every station that's lit. The one she's leaving has seen her off already. */
	#waiting(g: Canvas, p: Platform, left: number, y: number, near: boolean): void {
		const { riders } = this.art.home.camp, all = near ? riders.near : riders.far, pair = all[trackOf(this.run).stations.indexOf(p.station) % all.length]!, image = this.#person(pair[!this.calm && Math.floor(this.#time * 5) % 2 ? 1 : 0]);
		g.drawImage(image, left + Math.round(p.half * 0.94), y + FEET[near ? 'near' : 'far'] - image.height);
	}
	#tunnel(g: Canvas, columns: number, middle: number, y: number, gone: number): void {
		const { walls, eyes } = this.#in.tunnel, wide = this.#sheet[walls[0]![0]!]!.rows[0]!.length, { deadFrom, dark } = this.route, dead = (x: number) => deadFrom !== null && x > deadFrom;
		this.#tiles(g, columns, middle, y, gone, 1, wide, (i, x) => this.#piece(walls[wrap(i, walls.length)]!, !dead(x)));
		if (dark !== null && dark > 0.5) this.#tiles(g, columns, middle, y, gone, 1, wide, (_, x) => (dead(x) ? this.#piece([eyes]) : null));
	}
	#air(g: Canvas, columns: number, middle: number, y: number, gone: number): void {
		const { air } = this.#in, { dark, outdoors } = this.route;
		const nearest = (x: number) => outdoors.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)), wide = (names: readonly string[]) => this.#sheet[names[0]!]!.rows[0]!.length;
		const paint = (hour: Hour) => {
			const { day } = hour, sky = this.#piece([hour.sky], hour.lit, this.#sheet, hour.tone), pick = (of: keyof Beside) => (i: number, x: number) => { const all = this.#beside(nearest(x).station)[of]; return this.#piece(all[wrap(i, all.length)]!, day); }, first = this.#beside(outdoors[0]!.station);
			for (let x = 0; x < columns; x += sky.width) g.drawImage(sky, x, y);
			if (hour.moon) g.drawImage(this.#piece([hour.moon.draw], hour.lit), hour.moon.x, y + hour.moon.y);
			this.#tiles(g, columns, middle, y - 7, gone, FAR, wide(first.far[0]!), pick('far'));
			this.#tiles(g, columns, middle, y + 30, gone, NEAR, wide(first.near[0]!), pick('near'));
			for (const [draw, row] of [[air.fence, 29], [air.rails, 43], [air.wires, 2]] as const) this.#tiles(g, columns, middle, y + row, gone, 1, wide([draw]), () => this.#piece([draw], day));
			this.#tiles(g, columns, middle, y, gone, 1, POLES, () => this.#piece([air.pole], day));
		};
		const { night } = this.#out.hours, fade = dark === null || this.#hour === night || !air.goesDark ? 0 : Math.min(1, dark / 0.8);
		if (fade < 1) paint(this.#hour);
		if (fade > 0) { g.globalAlpha = fade; paint(night!); g.globalAlpha = 1; }
	}
	/** A train on the other track. It's lit, and so is whoever is in it. */
	#train(g: Canvas, columns: number, middle: number, y: number, m: Passing, gone: number): void {
		const { way } = this.route, long = this.#trains.long(m.who);
		if (this.calm) {
			// It's just there, and then it isn't.
			const t = this.#time, shows = Math.min(1, (t - m.at) / 0.3, (m.ends - t) / 0.3);
			if (shows <= 0) return;
			g.globalAlpha = shows;
		}
		const nose = this.calm ? middle - way * long / 2 : middle - way * (this.#time - m.at) * CLOSING;
		g.save();
		g.translate(0, y + TRACK - 58);
		this.#trains.pass(g, m.who, Math.round(nose), 0, columns);
		g.restore();
		// The platform she's beside is nearer than the track it's on.
		for (const p of this.route.platforms) {
			const s = this.#stations.get(p.station);
			if (!s?.near || Math.abs(p.x - gone) > p.half + columns) continue;
			const left = Math.round(middle + way * (p.x - gone)) - p.half, cut = TRACK - s.y;
			g.drawImage(s.image, STRETCH / 2 - p.half, cut, p.half * 2, s.image.height - cut, left, y + TRACK, p.half * 2, s.image.height - cut);
			if (p.lit) this.#waiting(g, p, left, y, true);
		}
		g.globalAlpha = 1;
	}

	/** The columns with something bright right outside, from left to right. */
	#bright(columns: number, middle: number, passing: readonly Passing[]): [number, number][] {
		const { route, calm } = this, { way } = route, gone = calm ? this.#still.to : route.gone, all: (readonly [number, number])[] = [], on = (x: number) => middle + way * (x - gone), add = (a: number, b: number) => void all.push([Math.min(a, b), Math.max(a, b)]);
		for (const p of route.platforms) if (p.lit) add(on(p.x) - p.half, on(p.x) + p.half);
		for (const m of passing) {
			const since = (this.#time - m.at) * CLOSING;
			if (!calm) add(middle - way * since, middle - way * since + way * this.#trains.long(m.who));
			else if (since > 0 && this.#time < m.ends) add(0, columns);
		}
		// By day the open air is bright too.
		if (this.#hour.day && (route.dark === null || !this.#in.air.goesDark)) {
			const edges = [gone - columns, ...route.mouths.map((m) => m.x).filter((x) => Math.abs(x - gone) < columns), gone + columns];
			for (let i = 0; i + 1 < edges.length; i++) if (route.openAt((edges[i]! + edges[i + 1]!) / 2)) add(on(edges[i]!), on(edges[i + 1]!));
		}
		all.sort((a, b) => a[0] - b[0]);
		// Only where there's glass, and never the same column twice.
		const { window: w } = this.#in, wide = this.#sheet[w.draw]!.rows[0]!.length, each = Math.ceil(columns / 2 / wide), out: [number, number][] = [];
		for (let i = -each; i <= each; i++) {
			const left = middle - wide / 2 + i * wide + w.left;
			let from = left;
			for (const [a, b] of all) {
				const start = Math.max(from, Math.round(a)), end = Math.min(left + w.wide, Math.round(b));
				if (end > start) { out.push([start, end]); from = end; }
			}
		}
		return out;
	}
	/** A dark window gives back the people in front of it. A bright one doesn't, so a platform or a train wipes them away. */
	#faces(g: Canvas, middle: number, top: number, columns: number, passing: readonly Passing[], hiding: boolean, seen: boolean): void {
		const bright = this.#bright(columns, middle, passing), { riders } = this.art.home.camp, { her } = this.#in.seat;
		const put = (image: HTMLCanvasElement, x: number, y: number) => {
			let from = x;
			for (const [a, b] of [...bright, [x + image.width, x + image.width] as const]) {
				const to = Math.min(a, x + image.width);
				if (to > from) g.drawImage(image, from - x, 0, to - from, image.height, from, y, to - from, image.height);
				from = Math.max(from, b);
			}
		};
		if (seen) put(this.#person(riders.growth[0]), middle - 67, top + 29);
		g.globalCompositeOperation = 'lighten';
		for (const { who, seat } of this.#riders) if (!hiding || seat === 0) put(this.#person(`glass-${who}`), middle - her + seat * SEAT - 15, top + 54);
		g.globalCompositeOperation = 'source-over';
	}
	#straps(g: Canvas, columns: number, middle: number, top: number): void {
		const { straps, window: w } = this.#in, wide = this.#sheet[w.draw]!.rows[0]!.length, each = Math.ceil(columns / 2 / wide), { way } = this.route;
		const swing = this.calm ? 0 : JOLT.find(([until]) => this.#jolt < until)?.[1] ?? (Math.abs(this.#pull) < 60 ? 0 : this.#pull * way > 0 ? 1 : 2), image = this.#piece([straps.draw[swing]]);
		for (let i = -each; i <= each; i++) for (const at of straps.at) g.drawImage(image, middle - wide / 2 + i * wide + at - (swing ? 3 : 0), top + straps.top);
	}
	/** Everyone in the row. They nod with the joints in the rails. Whoever sits beside her has something for her, if there's a power to be had. */
	#seated(g: Canvas, run: Run, middle: number, top: number, hiding: boolean): void {
		const { riders: { gives } } = this.art.home.camp, { her } = this.#in.seat, giving = run.going.some((id) => !run.been.includes(id)) && this.#time > Math.max(2, run.fight!.length * 0.35), { gone, speed } = this.route;
		for (const { who, seat } of [...this.#riders].sort((a, b) => Number(a.who === gives.who) - Number(b.who === gives.who))) {
			const turned = who === gives.who && giving, image = this.#person(turned ? gives.draw : `behind-${who}`), nod = !this.calm && speed > 60 && wrap(gone - seat * 40, 520) < 24 ? 1 : 0;
			g.drawImage(image, middle - her + seat * SEAT - 31 - (turned ? gives.reach : 0), top + 98 + nod + (hiding && seat !== 0 && !turned ? 24 : 0));
		}
	}
	/** The lights are out. What's left is her own lamp, and whatever is looking in. */
	#dark(g: Canvas, columns: number, rows: number, middle: number, top: number, off: number, lamp: boolean): void {
		const [canvas, s] = this.#shade, light = glow('#000000', 64), x = middle - this.#in.seat.her, hole = (cx: number, cy: number, r: number) => s.drawImage(light, cx - r, cy - r, r * 2, r * 2);
		s.globalCompositeOperation = 'source-over';
		s.clearRect(0, 0, columns, rows);
		s.fillStyle = `rgba(3,17,24,${off * 0.9})`;
		s.fillRect(0, 0, columns, rows);
		if (lamp) { s.globalCompositeOperation = 'destination-out'; hole(x + 12, top + 118, 78); hole(x + 26, top + 84, 60); }
		g.drawImage(canvas, 0, 0);
		// It's still behind them.
		if (off === 1 && this.route.rest >= FULL) g.drawImage(this.#eyes ??= this.#looking(), middle - 67, top + 29);
	}
	/** All that shows of what's outside in the dark, less whatever's behind something on the sill. */
	#looking(): HTMLCanvasElement {
		const eyes = this.#person(this.art.home.camp.riders.growth[1]);
		if (!this.#sill) return eyes;
		const [image, g] = blank(eyes.width, eyes.height), [x, y] = this.#at(this.#sill) as [number, number], wide = this.#sheet[this.#in.window.draw]!.rows[0]!.length;
		g.drawImage(eyes, 0, 0);
		g.globalCompositeOperation = 'destination-out';
		g.drawImage(this.#piece([this.#sill]), x + 67 - wide / 2, y - 29);
		return image;
	}
}
