import type { Art } from '../art/check.ts';
import { type Frame, note } from '../art/grids.ts';
import { awake } from '../rules/boss.ts';
import type { Behavior, FightContent, Rides } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import { brakes, drumOf, ramp } from '../rules/runaway.ts';
import type { Fight, Mark } from '../rules/state.ts';
import { Ink, walk, type Window } from './arms.ts';
import { blows, marks, PULLS } from './boss.ts';
import { block, type Canvas, oval } from './paint.ts';
import { blank, glow } from './sprites.ts';
import { BEAT, type Waking, waking } from './waking.ts';

// Being on the back of a train that's going round its yard: the ground and everything standing on it goes by, and there's a boss in the front
// or there was. The drawings are in its place's folder. What says where something's about to land goes by the rules' own marks.

type Spot = { x: number; y: number };
type Crowds = Extract<Mark, { do: 'crowds' }>;
type Swerves = Extract<Mark, { do: 'swerves' }>;
/** An arm on its way to a mark, and how long that's been over with. */
interface Job { mark: Extract<Mark, { do: 'strike' }>; after: number }
/** Something that stands by the track: where on the ground it is. */
interface Stands { at: number }

/** The rows things are drawn at: the ground, the parked cars on the far side and the near one, the ramp and the signal. */
const ROW = { ground: 39, far: 22, near: 150, ramp: 155, signal: 4 };
/** How far apart parked cars are, and which stand on the far side, with gaps to see the town through. Any that has growth on it is never missing. */
const CARS = { apart: 262, order: ['parked-one', 'parked-two', '', 'parked-two', 'parked-one', ''] };
/** From the front end of the deck: the steel, the middle of what's behind it, where its arms come out, the windows, the brake lamps, and the opening. */
const FRONT = { steel: [1, 25], body: [28, 84], hatch: [73, 8], panes: [[78, 32], [116, 32]], lamps: [[-9, 12], [-9, 144]], open: [24, 146] } as const;
/** How far each half of the steel goes when it springs open, and how long that takes and shutting does. */
const STEEL = { goes: 48, opens: 0.09, shuts: 0.22 };
/** The posts that have a lamp, and how far it reaches. */
const LAMPS = { first: 14, apart: 84, many: 4, row: 60, reach: 46 };
/** How long before it lands an arm is on its way down, how thick it is, and how long the boss takes to die. */
const ARM = { falls: 0.16, thick: 15, thin: 11 }, DIES = 0.9;
/** How far her end of the ramp is from the end of the deck. */
const RAMP = 10;
/**
 * Waking, in beats: how dark it gets while it stands by, and when its eyes open. The lamps along the deck come on before that, one on each beat. Then something
 * starts banging on the steel. It moves this far each way on the last beat, and in the last bar it comes this far apart as well.
 */
const WAKES = { dark: 0.42, fades: 0.3, eyes: 4, bangs: 3, parts: 5 };
/** The wheels: how far along they are, which row they're in the middle of, and how big. */
const WHEELS = { deck: [33, 71, 219, 257], motor: [24, 64, 100, 140], row: 168, reach: 5 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class Runaway {
	/** Where she is, for its eyes, and what's on screen. */
	at: Spot = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };
	/** How far along it is, on its way up. */
	#wakes: Waking | null = null;
	/** How dark it is while it wakes, so the lamps are something to see. It's the middle of the day again once it's up. */
	get gloom(): number { return this.#wakes ? WAKES.dark * clamp(this.#wakes.beats * BEAT / WAKES.fades, 0, 1) : 0; }
	readonly #sheet: Record<string, Frame>; readonly #kept = new Map<string, HTMLCanvasElement>(); readonly #rides: Rides | null;
	#jobs: Job[] = []; #signals: (Stands & { way: number })[] = []; #rows: (Stands & Pick<Crowds, 'side' | 'long'>)[] = []; readonly #seen = new WeakSet<Mark>();
	/** How far the steel is open, from 0 to 1, and how long it's been dead. */
	#open = 0; #dead = 0; #ink: Ink | null = null;
	constructor(private g: Canvas, private art: Art, content: FightContent, theme: string, { boss, width }: Fight, private calm: boolean) {
		this.#sheet = art.places[theme]!;
		this.#rides = boss ? (content.enemies[boss.kind]!.behavior as Extract<Behavior, { do: 'boss' }>).rides! : null;
		this.#width = width;
		this.#content = content;
	}
	readonly #width: number; readonly #content: FightContent;

	#image(name: string, look: 'plain' | 'over' | 'white' = 'plain'): HTMLCanvasElement {
		const key = `${name}/${look}`;
		let made = this.#kept.get(key);
		if (made) return made;
		const { rows } = this.#sheet[name]!, [image, g] = blank(rows[0]!.length, rows.length);
		rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') block(g, look === 'white' ? '#ffffff' : this.art.palette[c]!, i, look === 'over' ? rows.length - 1 - j : j, 1, 1); }));
		this.#kept.set(key, (made = image));
		return made;
	}
	#put(name: string, x: number, y: number, look: 'plain' | 'over' | 'white' = 'plain'): void { this.g.drawImage(this.#image(name, look), Math.round(x), Math.round(y)); }

	/** How far it's come, in pixels. */
	gone({ boss }: Fight): number { return (boss?.riding?.gone ?? 0) * (this.#rides?.pace ?? 0); }
	/** Still going down, so the lights aren't up yet. */
	get dying(): boolean { return this.#dead > 0 && this.#dead < DIES; }
	/** Whether the lamps along the deck still work. They go out for the last of it. */
	#lit({ boss }: Fight): boolean { const b = boss && (this.#content.enemies[boss.kind]!.behavior as Extract<Behavior, { do: 'boss' }>); return !b || boss.gone !== undefined || b.stages[boss.stage]!.dark === undefined; }
	/** Which of the lamps are on. They come on one at a time as it wakes. */
	#lamps(fight: Fight): number { return !this.#lit(fight) ? 0 : this.#wakes ? Math.min(LAMPS.many, 1 + Math.floor(this.#wakes.beats)) : LAMPS.many; }
	#blink(times: number, time: number): boolean { return this.calm || Math.floor(time * times) % 2 === 0; }

	step(fight: Fight, dt: number): void {
		const { boss } = fight, r = boss?.riding, open = !r || r.open > 0 || boss.gone !== undefined;
		this.#open = clamp(this.#open + (open ? dt / STEEL.opens : -dt / STEEL.shuts), 0, 1);
		this.#wakes = waking(boss);
		if (boss?.gone !== undefined || (!boss && !this.#dead)) this.#dead += boss ? dt : DIES;
		if (!boss) return;
		const gone = this.gone(fight), { pace } = this.#rides!, strikes = blows(boss).filter((m): m is Job['mark'] => m.do === 'strike');
		for (const j of this.#jobs) if (!strikes.includes(j.mark)) j.after += dt;
		this.#jobs = this.#jobs.filter((j) => j.after < PULLS.strike && !this.#dead);
		for (const mark of strikes) if (!this.#jobs.some((j) => j.mark === mark)) this.#jobs.push({ mark, after: 0 });
		// What stands by the track is put down once, and then it's the train that moves.
		for (const m of boss.marks) if (!this.#seen.has(m)) {
			this.#seen.add(m);
			if (m.do === 'swerves') this.#signals.push({ at: gone + this.#width * 0.42 + Math.max(0, m.left) * pace, way: m.way });
			if (m.do === 'crowds') this.#rows.push({ at: gone + m.x, side: m.side, long: m.long });
		}
		this.#signals = this.#signals.filter((s) => s.at - gone > -200);
		this.#rows = this.#rows.filter((s) => s.at + s.long - gone > -400);
	}

	/** What goes by, behind the train: the ground, and the cars parked on the next track. */
	under(fight: Fight): void {
		const { screen: { x, y, width, height }, g } = this, gone = this.gone(fight), ground = this.#image('ballast'), left = gone + x;
		for (let i = Math.floor(left / ground.width); i * ground.width < left + width; i++) {
			g.drawImage(ground, i * ground.width - Math.round(gone), ROW.ground);
			if (ROW.ground + ground.height < y + height) g.drawImage(ground, 0, 142, ground.width, 40, i * ground.width - Math.round(gone), ROW.ground + ground.height, ground.width, 40);
		}
		for (let i = Math.floor(left / CARS.apart) - 1; i * CARS.apart < left + width; i++) {
			const at = i * CARS.apart, on = this.#rows.some((r) => r.side < 0 && at < r.at + r.long && at + CARS.apart > r.at), { order } = CARS, name = order[((i % order.length) + order.length) % order.length]! || (on ? order[0]! : '');
			if (name) this.#put(name, at - Math.round(gone), ROW.far);
		}
		for (const s of this.#signals) this.#put(s.way < 0 ? 'signal-up' : 'signal-down', s.at - gone, ROW.signal);
	}

	/** What's on the wall side of the deck and the near side of it. `struck` is whether something has just hit the boss. */
	draw(fight: Fight, _lit: number, struck: boolean): void {
		const { screen } = this, gone = this.gone(fight);
		this.#struck = struck;
		for (let i = 0; i < LAMPS.many; i++) this.#put(i < this.#lamps(fight) ? 'post-lamp-on' : 'post-lamp', LAMPS.first + i * LAMPS.apart - 5, LAMPS.row - 7);
		this.#wheels(fight, gone);
		// Down to the yard, for as long as it's there.
		const by = ramp(fight) * (this.#rides?.pace ?? 0);
		if (by > -120 && by < screen.x + screen.width) this.#put('yard-ramp', RAMP + by, ROW.ramp);
		for (const r of this.#rows) if (r.side > 0) for (let i = 0; i < Math.round(r.long / CARS.apart); i++) this.#put(CARS.order[i % 2]!, r.at - gone + i * CARS.apart, ROW.near);
	}
	/** The front of it: whatever's in there, the steel across that and the brake lamps. It's in front of what's marked on the deck. */
	#front(fight: Fight): void {
		const { g } = this, { boss, time } = fight, m = brakes(fight), edge = this.#width, struck = this.#struck;
		// What's in the way of it goes under the steel, and the steel's in the frame.
		const [high, low] = FRONT.open, slid = this.#slid(), half = this.#image('plate-top').height, seam = FRONT.steel[1] + half + 1;
		if (this.#dead < DIES && boss) {
			const [bx, by] = this.#body(fight), sinks = Math.round((this.#dead / DIES) ** 2 * 110), body = this.#image('body');
			g.save();
			g.beginPath();
			// It's all behind the frame until the steel's nearly out of the way, and then it leans out.
			const leans = this.#dead ? 40 : Math.round(40 * clamp(this.#open * 3 - 2, 0, 1));
			g.rect(edge - leans, this.#dead ? high : seam - slid, 100 + leans, this.#dead ? low - high : slid * 2);
			g.clip();
			g.drawImage(body, bx, by + sinks);
			if (struck && !this.calm) { g.globalAlpha = 0.28; this.#put('body', bx, by + sinks, 'white'); g.globalAlpha = 1; }
			if (slid && !this.#dead) this.#eyes(fight, bx, by);
			g.restore();
		}
		g.save();
		g.beginPath();
		g.rect(edge, high, 80, low - high);
		g.clip();
		const hit = !this.calm && boss?.riding && boss.riding.drum === 'front' && this.#open < 1 ? Math.round(Math.random()) : this.#bangs, [sx, sy] = FRONT.steel;
		this.#put('plate-top', edge + sx + hit, sy - slid);
		if (boss && !this.#dead && this.#open < 0.5) this.#peers(fight, edge + sx + hit, sy - slid);
		this.#put('plate-low', edge + sx + hit, sy + half - 2 + slid);
		g.restore();
		if (boss && !this.#dead) for (const [i, [px, py]] of FRONT.panes.entries()) this.#put(i ? 'pane-two' : 'pane-one', edge + px, py);
		const on = !!m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, time));
		for (const [lx, ly] of FRONT.lamps) this.#put(on ? 'brake-lamp-on' : 'brake-lamp', edge + lx, ly);
	}
	#struck = false;
	#slid(): number { return Math.round(STEEL.goes * this.#open) + (this.#wakes?.bar === 2 && !this.calm ? Math.round(this.#wakes.push * WAKES.parts) : 0); }
	/** How far the steel's been knocked along, as it wakes. */
	get #bangs(): number { return this.#wakes?.bar && !this.calm ? Math.round(this.#wakes.way * this.#wakes.push * WAKES.bangs) : 0; }
	/** Where the top left of what's in there goes. It leans out as the steel opens. */
	#body({ boss, time }: Fight): [number, number] {
		const { notes } = this.#sheet.body!, [bx, by] = FRONT.body, out = this.#open * 9, up = this.calm || this.#dead ? 0 : Math.round(Math.sin(time * 2.6) * 1.2), shakes = !this.calm && boss?.riding?.open && boss.riding.open > this.#rides!.opens - 0.35 ? Math.round(Math.random() * 4 - 2) : 0;
		return [this.#width + bx - note(notes, 'root', 0) - Math.round(out) + shakes, by - note(notes, 'root', 0, 1) + up];
	}
	/** Two of them, wide open, on her. */
	#eyes({ time }: Fight, x: number, y: number): void {
		const { g, art: { palette }, at } = this, all = (this.#sheet.body!.notes.eyes ?? []).map(Number), shut = !this.calm && time % 3.7 < 0.12;
		for (let i = 0; i + 1 < all.length; i += 2) {
			const ex = x + all[i]!, ey = y + all[i + 1]!, dx = clamp((at.x - ex) / 30, -3, 3), dy = clamp((at.y - ey) / 30, -2, 3);
			oval(g, palette.k!, ex, ey, 8, shut ? 1 : 9);
			if (shut) continue;
			oval(g, palette.w!, ex, ey, 7, 8);
			block(g, palette.k!, ex + dx - 2, ey + dy - 3, 5, 6);
			block(g, '#ffffff', ex + dx - 1, ey + dy - 2, 1, 2);
		}
	}
	/** All there is to see of them through the slot. */
	#peers({ time, boss }: Fight, x: number, y: number): void {
		const { g, art: { palette }, at } = this, [sx, sy] = [0, 1].map((i) => note(this.#sheet['plate-top']!.notes, 'slot', 0, i)) as [number, number], up = !awake({ boss } as Fight) || (!!this.#wakes && this.#wakes.beats < WAKES.eyes), blinks = up || (!this.calm && time % 2.9 < 0.12);
		for (const way of [-1, 1]) {
			const ex = x + sx + way * 9, ey = y + sy;
			if (blinks) { block(g, palette.p!, ex - 4, ey, 8, 1); continue; }
			oval(g, palette.y!, ex, ey, 5, 3);
			block(g, palette.k!, ex + clamp((at.x - ex) / 60, -3, 1) - 1, ey + clamp((at.y - ey) / 40, -2, 1) - 1, 3, 4);
		}
	}
	/** A mark on each wheel, going round, and what the brakes throw off them. */
	#wheels(fight: Fight, gone: number): void {
		const { g, art: { palette } } = this, r = fight.boss?.riding, m = brakes(fight), turn = gone / 8, { row, reach } = WHEELS, all = [...WHEELS.deck, ...WHEELS.motor.map((x) => x + this.#width)];
		for (const [i, x] of all.entries()) block(g, palette.m!, x + Math.cos(turn + i) * reach, row - (i > 3 ? 2 : 0) + Math.sin(turn + i) * reach, 2, 2);
		if (!this.calm && r && m && m.left <= 0 && r.speed > 0.04) for (const x of all) for (let i = 0; i < 4; i++) block(g, i % 2 ? palette.y! : '#ffffff', x - Math.random() * 16, row + 7 - Math.random() * 7, 1 + Math.random() * 3, 1);
	}

	/** Everything that's about to happen, on the deck. It fills as the moment comes, and goes white when it's too late to change your mind. */
	marks(fight: Fight): void {
		const { g, art: { palette }, calm } = this, { boss, time, top, bottom } = fight, edge = this.#width, t = drumOf({ content: this.#content, fight });
		if (!boss?.riding || boss.gone !== undefined) return;
		for (const m of boss.marks) {
			const part = clamp(1 - m.left / m.of, 0, 1), color = m.left < 0.2 ? '#ffffff' : palette.a!, wash = (x: number, y: number, w: number, h: number) => { g.globalAlpha = 0.2 + part * 0.2; block(g, palette.o!, x, y, w, h); g.globalAlpha = 1; };
			if (m.do === 'brakes' && m.loose && t && (m.left > 0 || boss.riding.drum === 'rolls')) {
				const from = Math.round(t.x), off = calm ? 0 : Math.floor(time * 110) % 26;
				wash(from, m.y - m.deep, edge - from, m.deep * 2);
				for (const y of [m.y - m.deep, m.y + m.deep - 2]) block(g, color, from, y, edge - from, 2);
				for (let x = from + 12 + off; x < edge - 4; x += 26) for (let i = 0; i < 5; i++) for (const up of [-1, 1]) block(g, color, x - i * 2, m.y + up * i * 2 - 1, 3, 2);
			}
			if (m.do === 'swerves') this.#slides(m, color, top, bottom, time);
			if (m.do === 'crowds') {
				const y = m.side < 0 ? top - 2 : bottom - m.deep, high = m.deep + 2, line = m.side < 0 ? top + m.deep - 2 : bottom - m.deep;
				if (m.x + m.long > 0) {
					const to = Math.min(edge, m.x + m.long);
					wash(0, y, to, high);
					// Which way to go to be out of it.
					for (let x = 0; x < to; x += 10) block(g, m.x < this.at.x + 60 ? '#ffffff' : color, x, line, 6, 2);
					const off = calm ? 2 : Math.floor(time * 10) % 6;
					for (let x = 20; x < to; x += 44) for (let i = 0; i < 4; i++) block(g, color, x - 1 - i * 2, line - m.side * (12 + off - i * 2), 2 + i * 4, 2);
				}
			}
		}
		marks(g, palette, fight, calm);
	}
	/** The way everything's about to go. */
	#slides({ way, left, of }: Swerves, color: string, top: number, bottom: number, time: number): void {
		const { g } = this, off = this.calm ? 0 : Math.floor(time * 60) % 22, part = clamp(1 - left / of, 0, 1);
		g.globalAlpha = 0.35 + part * 0.65;
		for (let x = 28; x < this.#width; x += 46) for (let y = top + 4; y < bottom; y += 22) {
			const at = way > 0 ? y + off : y + 22 - off;
			if (at > top + 4 && at < bottom - 6) for (let i = 0; i < 5; i++) for (const side of [-1, 1]) block(g, color, x + side * i * 2 - 1, at - way * i * 2, 3, 2);
		}
		g.globalAlpha = 1;
	}

	/** Its arms, and what leans out of the parked cars, each with how far down the floor it is. She's always in front of an arm, so she's never lost behind one. */
	arms(fight: Fight): [number, () => void][] {
		const { player, top } = fight, gone = this.gone(fight), all: [number, () => void][] = [[top - 1, () => this.#front(fight)]];
		all.push(...this.#jobs.flatMap((j): [number, () => void][] => {
			const spots = this.#down(j);
			return spots.length ? [[Math.min(j.mark.y, player.y - 0.01), () => this.#stroke(spots)]] : [];
		}));
		// Once it's dead they let go, and drop back where they came from.
		if (this.#dead < DIES) for (const r of this.#rows) {
			const step = this.#image('reach-one').width, x = r.at - gone, n = Math.max(1, Math.round((r.long - 20) / step)), high = this.#image('reach-one').height;
			for (let i = 0; i < n; i++) {
				const at = x + 6 + i * (r.long - 12) / n, way = this.calm ? 0 : Math.floor(fight.time * 3.4 + i * 0.6) % 2, name = way ? 'reach-one' : 'reach-two', bob = (this.calm ? 0 : Math.round(Math.sin(fight.time * 4 + i) * 1.5)) - Math.round(this.#dead / DIES * 90) * (r.side < 0 ? 1 : -1);
				if (at < this.screen.x + this.screen.width && at + step > this.screen.x) all.push(r.side < 0 ? [top - 2, () => { const far = this.#image(name), wide = Math.min(far.width, this.#width - 2 - Math.round(at)); if (wide > 0) this.g.drawImage(far, 0, 0, wide, high, Math.round(at), top + 29 - high + bob, wide, high); }] : [fight.bottom + 40, () => this.#put(name, at, fight.bottom - 29 + bob, 'over')]);
			}
		}
		return all;
	}
	/** One of its arms. It comes up out of the roof, goes over the top of everything, and it's down on the ring just as that's full. */
	#down({ mark: { x, y, left, of }, after }: Job): Spot[] {
		const [hx, hy] = FRONT.hatch, from = { x: this.#width + hx, y: hy }, up = clamp((of - left) / 0.45, 0, 1), falls = left < ARM.falls ? (1 - Math.max(0, left) / ARM.falls) ** 1.6 : 0, back = clamp((after - Math.min(0, left) - PULLS.lies) / PULLS.strike, 0, 1) ** 1.3;
		const over = clamp(x + 40, 0, from.x - 60), far = mix(0.3 * up, 1, falls) * (1 - back);
		return walk([
			[from, { x: from.x - 6, y: -26 }, { x: mix(from.x, over, 0.6), y: -40 }, { x: over, y: -14 }],
			[{ x: over, y: -14 }, { x: mix(over, x, 0.6), y: 2 }, { x: x + 9, y: y - 44 }, { x: x + 7, y: y - 9 }],
			[{ x: x + 7, y: y - 9 }, { x: x + 5, y: y + 3 }, { x: x - 2, y: y + 1 }, { x: x - 15, y: y - 1 }]
		], far);
	}
	#stroke(spots: Spot[]): void {
		const { x, y, width, height } = this.screen, { palette } = this.art;
		if (this.#ink?.width !== width || this.#ink.height !== height) this.#ink = new Ink(width, height);
		this.#ink.arm(spots.map((s) => ({ x: s.x - x, y: s.y - y })), ARM.thick, ARM.thin);
		this.#ink.onto(this.g, x, y, [palette.k!, palette.p!, palette.P!]);
	}

	/** Holes in the dark: a spot, and how far. What says where to stand always has one. */
	lights(fight: Fight): [number, number, number][] {
		const { boss, top, bottom, time } = fight, edge = this.#width, holes: [number, number, number][] = [[edge + 28, 70, this.#open ? 62 : 30]], m = brakes(fight), gone = this.gone(fight), t = drumOf({ content: this.#content, fight });
		for (let i = 0; i < this.#lamps(fight); i++) for (const [down, more] of [[4, 0], [44, 12]] as const) holes.push([LAMPS.first + i * LAMPS.apart, LAMPS.row + down, LAMPS.reach + more]);
		if (m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, time))) for (const [x, y] of FRONT.lamps) holes.push([edge + x, y + 6, 70]);
		if (t) holes.push([t.x, t.y - 8, 26]);
		for (const { at } of this.#signals) holes.push([at - gone + 12, ROW.signal + 12, 26]);
		for (const j of this.#jobs) this.#down(j).forEach(({ x, y }, i) => { if (i % 12 === 0) holes.push([x, y, 16]); });
		if (!boss?.riding || boss.gone !== undefined) return [...holes, [RAMP + 24, bottom, 50]];
		for (const m of boss.marks) {
			if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]);
			if (m.do === 'brakes' && t && (m.left > 0 || boss.riding.drum === 'rolls')) for (let x = t.x; x < edge + 10; x += 16) holes.push([x, m.y, 26]);
			if (m.do === 'swerves') for (let x = 28; x < edge; x += 46) for (const y of [top + 14, bottom - 18]) holes.push([x, y, 26]);
			if (m.do === 'crowds') { for (let x = 0; x < Math.min(edge, m.x + m.long); x += 24) holes.push([x, m.side < 0 ? top + 12 : bottom - 12, 28]); if (m.left > 0) holes.push([this.#beam(m), m.side < 0 ? 44 : 164, 60]); }
		}
		return holes;
	}
	/** How far along the parked cars its headlights have got. They're ahead of the growth. */
	#beam({ left, of }: Crowds): number { return mix(-20, this.#width + 110, clamp(left / of, 0, 1)); }
	/** The lamps' own light, over everything. */
	glowing(fight: Fight): void {
		const { g, art: { palette } } = this, m = brakes(fight), edge = this.#width, lamp = (color: string, x: number, y: number, r: number) => g.drawImage(glow(color, r), Math.round(x - r), Math.round(y - r));
		g.globalCompositeOperation = 'lighter';
		if (this.#lit(fight)) { g.globalAlpha = 0.22; for (let i = 0; i < this.#lamps(fight); i++) lamp(palette.w!, LAMPS.first + i * LAMPS.apart, LAMPS.row - 2, 18); }
		if (m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, fight.time))) for (const [x, y] of FRONT.lamps) { g.globalAlpha = 0.5; lamp(palette.a!, edge + x + 8, y + 7, 26); g.globalAlpha = 0.2; lamp(palette.a!, edge + x + 4, y + 7, 60); }
		g.globalAlpha = 0.3;
		if (fight.boss?.gone === undefined) for (const c of fight.boss?.marks ?? []) if (c.do === 'crowds' && c.left > 0) lamp(palette.w!, this.#beam(c), c.side < 0 ? 44 : 170, 44);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
	}
}
