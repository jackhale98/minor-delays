import type { Art } from '../art/check.ts';
import { type Frame, note } from '../art/grids.ts';
import { awake } from '../rules/boss.ts';
import type { Behavior, FightContent, Rides } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import { brakes, drumOf, LANE, pushable, ramp } from '../rules/runaway.ts';
import type { Fight, Mark } from '../rules/state.ts';
import { WALL } from '../rules/surroundings.ts';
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
/**
 * The diesel, from the front end of the deck: where its drawing starts and how far its far end is, the first of its two doors and how wide each is, the rows they're between, the
 * middle of what's behind them, the hatch its arms come out of, its headlight and the one at the far end, its brake lamps, the top of its
 * stack, and the hitch.
 */
const ENGINE = { from: -14, long: 215, doors: [2, 31], open: [31, 138], body: [28, 84], hatch: [73, 8], lamp: [33, 22], ahead: [192, 36], brakes: [[-15, 12], [-15, 144]], stack: [84, 26], hitch: [-22, 156] } as const;
/** How long the doors take to fly open, and to shut. */
const DOORS = { opens: 0.09, shuts: 0.22 };
/** A puff out of the stack: how often there's one standing and at full speed, how long it lasts, how high it gets, and how fast it's left behind. */
const SMOKE = { every: [BEAT * 2, BEAT], lasts: 2.1, rises: 38, falls: 50 } as const;
/** The posts that have a lamp, and how far it reaches. */
const LAMPS = { first: 14, apart: 84, many: 4, row: 60, reach: 46 };
/** How far out over the deck it leans. */
const LEANS = 40;
/** How long before it lands an arm is on its way down, how thick it is, and how long the boss takes to die. */
const ARM = { falls: 0.16, thick: 15, thin: 11 }, DIES = 0.9;
/** The arm it shoves the drum with: how long it takes to get hold of that, how far it goes along with it, how long that and letting go take, in seconds, and how thick it is. */
const SHOVES = { grips: 0.18, far: 46, takes: 0.09, back: 0.3, thick: 14, thin: 10 };
/** How far to each side of where the drum rests the wedges are that keep it there. */
const WEDGES = 10;
/** How far her end of the ramp is from the end of the deck. */
const RAMP = 10;
/**
 * Waking, in beats: how dark it gets while it stands by, and when its eyes open. The lamps along the deck come on before that, one on each beat. Then something
 * starts banging on the doors. They move this far each way on the last beat, and in the last bar they come this far apart as well.
 */
const WAKES = { dark: 0.42, fades: 0.3, eyes: 4, bangs: 3, parts: 5 };
/** The picture leans over to show her the whole engine while it wakes: when it starts, how long it takes each way and when it starts back, in beats, and the least there is behind her. */
const LEAN = { from: 0.5, takes: 2, back: 6, behind: 24 };
/** The wheels: how far along they are, which row they're in the middle of, and how big. The engine's go on from the end of the deck. */
const WHEELS = { deck: [33, 71, 219, 257], engine: [22, 58, 156, 182], row: 168, reach: 5 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/**
 * Where the left of the screen is while a train she's on wakes, that many beats in. It leans over to show the far end of the engine, `ends`, and it's back for the last bar. It's only ever
 * between where it'd be anyway and a bit behind her, so it can't lose her. `left` is how many columns a notch covers.
 */
export function leans(camera: number, x: number, columns: number, beats: number, ends: number, left = 0): number {
	const part = ease((beats - LEAN.from) / LEAN.takes) * (1 - ease((beats - LEAN.back) / LEAN.takes));
	return Math.round(camera + Math.max(0, Math.min(x - LEAN.behind - left, ends - columns) - camera) * part);
}

export class Runaway {
	/** Where she is, for its eyes, and what's on screen. */
	at: Spot = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };
	/** How far along it is, on its way up. */
	#wakes: Waking | null = null;
	/** How dark it is while it wakes, so the lamps are something to see. It's the middle of the day again once it's up. */
	get gloom(): number { return this.#wakes ? WAKES.dark * clamp(this.#wakes.beats * BEAT / WAKES.fades, 0, 1) : 0; }
	readonly #sheet: Record<string, Frame>; readonly #kept = new Map<string, HTMLCanvasElement>(); readonly #rides: Rides | null;
	#jobs: Job[] = []; #signals: (Stands & { way: number })[] = []; #rows: (Stands & Pick<Crowds, 'side' | 'long'>)[] = []; readonly #seen = new WeakSet<Mark>();
	/** How far the doors are open, from 0 to 1, and how long it's been dead. */
	#open = 0; #dead = 0;
	/** How long ago it let go of the drum. */
	#shoved = 9; #ink: Ink | null = null; #smoke: { x: number; age: number }[] = []; #puffs = 0;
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

	/** Where the left of the screen is, given where it'd be if nothing was waking. */
	leans(camera: number, x: number, columns: number, left: number): number { return this.#wakes && !this.calm ? leans(camera, x, columns, this.#wakes.beats, this.#width + ENGINE.long + 4, left) : camera; }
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
		this.#open = clamp(this.#open + (open ? dt / DOORS.opens : -dt / DOORS.shuts), 0, 1);
		this.#wakes = waking(boss);
		if (boss?.gone !== undefined || (!boss && !this.#dead)) this.#dead += boss ? dt : DIES;
		this.#puff(boss, dt);
		this.#shoved = fight.happened.some((h) => h.type === 'shoves') ? 0 : this.#shoved + dt;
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

	/** The engine's going for as long as there's something in it. Then its lamps go out. */
	#runs(boss: Fight['boss']): boolean { return !!boss && boss.gone === undefined; }
	/** One comes out of the stack every so often. */
	#puff(boss: Fight['boss'], dt: number): void {
		if (this.calm) return;
		const speed = boss?.riding?.speed ?? 0;
		for (const s of this.#smoke) { s.age += dt; s.x -= speed * SMOKE.falls * dt; }
		this.#smoke = this.#smoke.filter((s) => s.age < SMOKE.lasts);
		if (!this.#runs(boss)) return;
		this.#puffs += dt / mix(SMOKE.every[0], SMOKE.every[1], speed);
		if (this.#puffs >= 1) { this.#puffs -= 1; this.#smoke.unshift({ x: this.#width + ENGINE.stack[0], age: 0 }); }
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
		this.#engine(fight);
		if (this.#rides) for (const way of [-1, 1]) this.#put(way < 0 ? 'wedge-left' : 'wedge-right', this.#rides.rests + way * WEDGES - 3, fight.top + this.#rides.lanes[fight.boss?.riding?.lane ?? this.#rides.lanes.length >> 1]!);
		for (let i = 0; i < LAMPS.many; i++) this.#put(i < this.#lamps(fight) ? 'post-lamp-on' : 'post-lamp', LAMPS.first + i * LAMPS.apart - 5, LAMPS.row - 7);
		this.#wheels(fight, gone);
		// Down to the yard, for as long as it's there.
		const by = ramp(fight) * (this.#rides?.pace ?? 0);
		if (by > -120 && by < screen.x + screen.width) this.#put('yard-ramp', RAMP + by, ROW.ramp);
		for (const r of this.#rows) if (r.side > 0) for (let i = 0; i < Math.round(r.long / CARS.apart); i++) this.#put(CARS.order[i % 2]!, r.at - gone + i * CARS.apart, ROW.near);
	}
	/** The engine, hitched on to the deck, and what's coming out of its stack. */
	#engine({ boss }: Fight): void {
		const { g, art: { palette } } = this, edge = this.#width;
		this.#put('engine', edge + ENGINE.from, 0);
		this.#put('hitch', edge + ENGINE.hitch[0], ENGINE.hitch[1]);
		if (this.#runs(boss)) { this.#put('engine-lamp', edge + ENGINE.lamp[0] - 6, ENGINE.lamp[1] - 6); block(g, palette.l!, edge + ENGINE.ahead[0], ENGINE.ahead[1], 2, 5); }
		for (const { x, age } of this.#smoke) {
			const t = age / SMOKE.lasts, y = ENGINE.stack[1] - (1 - (1 - t) ** 2) * SMOKE.rises, r = 3.5 + t * 9;
			g.globalAlpha = 0.9 * (1 - t) ** 0.7;
			oval(g, palette.G!, x + 1, y + 1, r, r * 0.8); oval(g, palette.M!, x, y, r - 1, r * 0.8 - 1); oval(g, palette.m!, x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.4);
		}
		g.globalAlpha = 1;
	}
	/** The end of the cab: whatever's in there, the doors across that and the brake lamps. It's in front of what's marked on the deck. */
	#front(fight: Fight): void {
		const { g } = this, { boss, time } = fight, m = brakes(fight), edge = this.#width, struck = this.#struck, open = this.#open, [high, low] = ENGINE.open, [first, wide] = ENGINE.doors, from = edge + first;
		const hit = !this.calm && boss?.riding && boss.riding.drum === 'front' && open < 1 ? Math.round(Math.random()) : this.#bangs, apart = this.#wakes?.bar === 2 && !this.calm ? Math.round(this.#wakes.push * WAKES.parts) : this.#reaches(fight) && open < 1 ? 4 : 0;
		// They swing out at her. Each looks narrower as it comes, until all there is of it is its edge.
		const out = open > 0.6 || this.#dead > 0, across = Math.round(wide * Math.cos(open * Math.PI / 2));
		if (out) for (const x of [from - 9, from + wide * 2 - 1]) this.#put('door-open', x, high);
		if (this.#dead < DIES && boss) {
			const dead = this.#dead / DIES, slides = Math.round(clamp(dead / 0.35, 0, 1) * LEANS), [at, by] = this.#body(fight), bx = at + slides, sinks = Math.round(clamp((dead - 0.2) / 0.8, 0, 1) ** 2 * 110), leans = out ? LEANS - slides : 0, gap = out ? wide : wide - across + apart;
			g.save();
			g.beginPath();
			// It leans out over the deck once they're out of its way. When it dies it goes back in through the doorway and down, so none of it's left hanging in the air.
			g.rect(from + wide - gap - leans, high, gap * 2 + leans + (out ? 14 : 0), low - high);
			g.clip();
			this.#put('body', bx, by + sinks);
			if (struck && !this.calm) { g.globalAlpha = 0.28; this.#put('body', bx, by + sinks, 'white'); g.globalAlpha = 1; }
			if (out && !this.#dead) this.#eyes(fight, bx, by);
			g.restore();
		}
		if (!out) {
			const left = this.#image('door-left'), right = this.#image('door-right'), x = from + hit;
			g.save();
			g.beginPath();
			g.rect(from, high, wide * 2, low - high);
			g.clip();
			g.drawImage(left, x - apart, high, across, left.height);
			g.drawImage(right, x + wide * 2 - across + apart, high, across, right.height);
			if (awake(fight) && open < 0.3) { this.#peers(fight, x, high, apart); this.#put('glass', x, high); }
			g.restore();
		}
		const on = !!m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, time));
		for (const [lx, ly] of ENGINE.brakes) this.#put(on ? 'brake-lamp-on' : 'brake-lamp', edge + lx, ly);
	}
	#struck = false;
	/** How far the doors have been knocked along, as it wakes. */
	get #bangs(): number { return this.#wakes?.bar && !this.calm ? Math.round(this.#wakes.way * this.#wakes.push * WAKES.bangs) : 0; }
	/** Where the top left of what's in there goes. It leans out as the doors open. */
	#body({ boss, time }: Fight): [number, number] {
		const { notes } = this.#sheet.body!, [bx, by] = ENGINE.body, out = this.#open * 9, up = this.calm || this.#dead ? 0 : Math.round(Math.sin(time * 2.6) * 1.2), shakes = !this.calm && boss?.riding?.open && boss.riding.open > this.#rides!.opens - 0.35 ? Math.round(Math.random() * 4 - 2) : 0;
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
	/** All there is to see of it through the glass: how high it comes, and its eyes. */
	#peers({ time }: Fight, x: number, y: number, apart: number): void {
		const { g, art: { palette }, at } = this, all = this.#sheet.glass!.notes, shut = (!!this.#wakes && this.#wakes.beats < WAKES.eyes) || (!this.calm && time % 2.9 < 0.12);
		for (const i of [0, 1]) {
			const ex = Math.round(x + note(all, 'eyes', 0, i * 2) + (i ? apart : -apart)), ey = Math.round(y + note(all, 'eyes', 0, i * 2 + 1)), dx = clamp((at.x - ex) / 60, -4, 1), dy = clamp((at.y - ey) / 40, -2, 2);
			g.save();
			g.beginPath();
			g.rect(ex - 9, ey - 11, 18, 23);
			g.clip();
			oval(g, palette.d!, ex + (i ? -3 : 3), ey + 8, 13, 15);
			g.restore();
			if (shut) { block(g, palette.k!, ex - 6, ey + 1, 12, 2); continue; }
			oval(g, palette.k!, ex, ey, 8, 8);
			oval(g, palette.y!, ex, ey, 7, 7);
			block(g, palette.k!, ex + dx - 2, ey + dy - 3, 5, 6);
			block(g, '#ffffff', ex + dx - 1, ey + dy - 2, 1, 2);
		}
	}
	/** A mark on each wheel, going round, and what the brakes throw off them. */
	#wheels(fight: Fight, gone: number): void {
		const { g, art: { palette } } = this, r = fight.boss?.riding, m = brakes(fight), turn = gone / 8, { row, reach } = WHEELS, all = [...WHEELS.deck, ...WHEELS.engine.map((x) => x + this.#width)];
		for (const [i, x] of all.entries()) block(g, palette.m!, x + Math.cos(turn + i) * reach, row + Math.sin(turn + i) * reach, 2, 2);
		if (!this.calm && r && m && m.left <= 0 && r.speed > 0.04) for (const x of all) for (let i = 0; i < 4; i++) block(g, i % 2 ? palette.y! : '#ffffff', x - Math.random() * 16, row + 7 - Math.random() * 7, 1 + Math.random() * 3, 1);
	}

	/** Everything that's about to happen, on the deck. It fills as the moment comes, and goes white when it's too late to change your mind. */
	marks(fight: Fight): void {
		const { g, art: { palette }, calm } = this, { boss, time, top, bottom } = fight, edge = this.#width, t = drumOf({ content: this.#content, fight });
		if (!boss?.riding || boss.gone !== undefined) return;
		if (t) this.#drum(fight, boss.riding, t);
		for (const m of boss.marks) {
			const part = clamp(1 - m.left / m.of, 0, 1), color = m.left < 0.2 ? '#ffffff' : palette.a!, wash = (x: number, y: number, w: number, h: number) => { g.globalAlpha = 0.2 + part * 0.2; block(g, palette.o!, x, y, w, h); g.globalAlpha = 1; };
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
	/** Where the drum's going, if it's on its way or about to be: over to the doors if she's there to push it or just has, and back down the deck once something's got hold of it. */
	#way(fight: Fight): { to: number; y: number; deep: number; part: number; late: boolean } | null {
		const r = fight.boss?.riding, t = drumOf({ content: this.#content, fight }), m = fight.boss?.marks.find((o) => o.do === 'shoves');
		if (!r || !t) return null;
		const deep = t.size + LANE, back = this.#rides!.rests - deep;
		if (m) return { to: back, y: m.y, deep, part: clamp(1 - m.left / m.of, 0, 1), late: m.left < 0.2 };
		if (r.drum === 'back') return { to: back, y: t.y, deep, part: 1, late: true };
		return r.steps !== undefined || r.drum === 'rolls' || pushable({ content: this.#content, fight }) ? { to: this.#width, y: t.y, deep, part: r.drum === 'rolls' ? 1 : 0.3, late: !!r.hard } : null;
	}
	/** That, on the floor. While the drum's only standing there it says what it's for. */
	#drum(fight: Fight, r: NonNullable<NonNullable<Fight['boss']>['riding']>, t: { x: number; y: number; size: number }): void {
		const { g, art: { palette }, calm } = this, { time } = fight, way = this.#way(fight);
		if (way) return this.#lane(t.x, way.to, way.y, way.deep, way.part, way.late, time);
		if (r.drum !== 'rests' || r.open > 0 || fight.boss!.id === null) return;
		// Three of them, one after the other, toward the doors.
		for (let n = 0; n < 3; n++) {
			const on = calm ? 1 : clamp(1.5 - Math.abs((time * 2.6 % 4) - n - 0.5), 0.45, 1), x = Math.round(t.x) + 24 + n * 11;
			g.globalAlpha = on;
			for (const [color, down] of [[palette.k!, 1], [palette.a!, 0]] as const) for (let i = 0; i < 4; i++) for (const up of [-1, 1]) block(g, color, x - i * 2, t.y + up * i * 2 - 1 + down, 3, 2);
		}
		g.globalAlpha = 1;
	}
	/** One of its lanes, lit from the drum to where that'll stop, with which way it's going. */
	#lane(from: number, to: number, y: number, deep: number, part: number, late: boolean, time: number): void {
		const { g, art: { palette }, calm } = this, way = Math.sign(to - from) || 1, color = late ? '#ffffff' : palette.a!, left = Math.round(Math.min(from, to)), wide = Math.round(Math.abs(to - from)), off = calm ? 0 : Math.floor(time * 110) % 26;
		g.globalAlpha = 0.2 + part * 0.2;
		block(g, palette.o!, left, y - deep, wide, deep * 2);
		g.globalAlpha = 1;
		for (const at of [y - deep, y + deep - 2]) block(g, color, left, at, wide, 2);
		if (way < 0) block(g, color, left, y - deep, 2, deep * 2);
		for (let n = 12 + off; n < wide - 4; n += 26) for (let i = 0; i < 5; i++) for (const up of [-1, 1]) block(g, color, Math.round(from) + way * (n - i * 2) - 1, y + up * i * 2 - 1, 3, 2);
	}
	/** Whether its arm is out for the drum, or only just isn't. */
	#reaches({ boss }: Fight): boolean { return !this.#dead && (!!boss?.marks.some((m) => m.do === 'shoves') || this.#shoved < SHOVES.takes + SHOVES.back); }
	/** The arm that's out for the drum, from between the doors to the side of that. It goes a little way along with it, and lets go. */
	#grip(fight: Fight): Spot[] {
		const { boss } = fight, t = drumOf({ content: this.#content, fight }), m = boss?.marks.find((o) => o.do === 'shoves');
		if (!t || !this.#reaches(fight)) return [];
		const [first, wide] = ENGINE.doors, from = { x: this.#width + first + wide, y: Math.min(ENGINE.open[1] - 14, t.y - 6) }, at = this.#width - WALL + t.size;
		const gone = m ? 0 : clamp(this.#shoved / SHOVES.takes, 0, 1) * SHOVES.far, far = m ? ease((m.of - m.left) / SHOVES.grips) : 1 - ease((this.#shoved - SHOVES.takes) / SHOVES.back);
		const hand = { x: at - gone, y: (m?.y ?? t.y) - 7 };
		return walk([[from, { x: from.x - 10, y: from.y - 16 }, { x: hand.x + 26, y: hand.y - 14 }, hand]], far);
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
		const hold = this.#grip(fight);
		if (hold.length) all.push([Math.min((drumOf({ content: this.#content, fight })?.y ?? top) + 0.1, player.y - 0.01), () => this.#stroke(hold, SHOVES.thick, SHOVES.thin)]);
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
		const [hx, hy] = ENGINE.hatch, from = { x: this.#width + hx, y: hy }, up = clamp((of - left) / 0.45, 0, 1), falls = left < ARM.falls ? (1 - Math.max(0, left) / ARM.falls) ** 1.6 : 0, back = clamp((after - Math.min(0, left) - PULLS.lies) / PULLS.strike, 0, 1) ** 1.3;
		const over = clamp(x + 40, 0, from.x - 60), far = mix(0.3 * up, 1, falls) * (1 - back);
		return walk([
			[from, { x: from.x - 6, y: -26 }, { x: mix(from.x, over, 0.6), y: -40 }, { x: over, y: -14 }],
			[{ x: over, y: -14 }, { x: mix(over, x, 0.6), y: 2 }, { x: x + 9, y: y - 44 }, { x: x + 7, y: y - 9 }],
			[{ x: x + 7, y: y - 9 }, { x: x + 5, y: y + 3 }, { x: x - 2, y: y + 1 }, { x: x - 15, y: y - 1 }]
		], far);
	}
	#stroke(spots: Spot[], thick: number = ARM.thick, thin: number = ARM.thin): void {
		const { x, y, width, height } = this.screen, { palette } = this.art;
		if (this.#ink?.width !== width || this.#ink.height !== height) this.#ink = new Ink(width, height);
		this.#ink.arm(spots.map((s) => ({ x: s.x - x, y: s.y - y })), thick, thin);
		this.#ink.onto(this.g, x, y, [palette.k!, palette.p!, palette.P!]);
	}

	/** Holes in the dark: a spot, and how far. What says where to stand always has one. */
	lights(fight: Fight): [number, number, number][] {
		const { boss, top, bottom, time } = fight, edge = this.#width, holes: [number, number, number][] = [[edge + 33, 46, 44], ...(this.#open ? [[edge + 28, 80, 64] as [number, number, number]] : [])], m = brakes(fight), gone = this.gone(fight), t = drumOf({ content: this.#content, fight });
		for (let i = 0; i < this.#lamps(fight); i++) for (const [down, more] of [[4, 0], [44, 12]] as const) holes.push([LAMPS.first + i * LAMPS.apart, LAMPS.row + down, LAMPS.reach + more]);
		if (m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, time))) for (const [x, y] of ENGINE.brakes) holes.push([edge + x, y + 6, 70]);
		if (t) holes.push([t.x, t.y - 8, 26]);
		for (const { at } of this.#signals) holes.push([at - gone + 12, ROW.signal + 12, 26]);
		for (const j of this.#jobs) this.#down(j).forEach(({ x, y }, i) => { if (i % 12 === 0) holes.push([x, y, 16]); });
		if (!boss?.riding || boss.gone !== undefined) return [...holes, [RAMP + 24, bottom, 50]];
		// The whole of the lane the drum's about to go down, or is, and the arm that's got hold of it.
		const way = this.#way(fight);
		if (t && way) for (let x = Math.min(t.x, way.to); x < Math.max(t.x, way.to) + 8; x += 16) holes.push([x, way.y, 30]);
		else if (t && boss.riding.drum === 'rests' && boss.riding.open <= 0) holes.push([t.x + 34, t.y, 26]);
		if (t && this.#reaches(fight)) holes.push([edge + 14, t.y - 14, 34]);
		for (const m of boss.marks) {
			if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]);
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
		if (m && (m.left <= 0 || this.#blink(m.left < 0.5 ? 9 : 5, fight.time))) for (const [x, y] of ENGINE.brakes) { g.globalAlpha = 0.5; lamp(palette.a!, edge + x + 8, y + 7, 26); g.globalAlpha = 0.2; lamp(palette.a!, edge + x + 4, y + 7, 60); }
		if (this.#runs(fight.boss)) { g.globalAlpha = 0.45; for (const [x, y] of [ENGINE.lamp, ENGINE.ahead]) lamp(palette.w!, edge + x, y, 22); }
		g.globalAlpha = 0.3;
		if (fight.boss?.gone === undefined) for (const c of fight.boss?.marks ?? []) if (c.do === 'crowds' && c.left > 0) lamp(palette.w!, this.#beam(c), c.side < 0 ? 44 : 170, 44);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
	}
}
