import { type Frame, note, type Palette } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { RIDES } from '../art/rides.ts';
import { awake, body } from '../rules/boss.ts';
import type { Powered } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import { fed, switchAt } from '../rules/powered.ts';
import type { Fight, Mark, Ride } from '../rules/state.ts';
import type { Window } from './arms.ts';
import { blows, marks } from './boss.ts';
import { block, type Canvas, line, oval } from './paint.ts';
import { type Dress, picture } from './rooms.ts';
import { glow } from './sprites.ts';
import { BEAT, BEATS, type Waking, waking } from './waking.ts';

// A boss that's behind mirrors, and the rides that feed it. A cable runs from each ride's switch to the mirrors, with bulbs along it, and there's a lamp of
// the same color at both ends: lit, with the light running toward the mirrors, it's being fed. Stopped, they're all out, and they come back on one at a time
// until it's running again. It's all still there once the boss is gone, with nothing running. The drawings are in its room's folder.

type Spot = { x: number; y: number };
type Sweep = Extract<Mark, { do: 'sweep' }>;
type Strike = Extract<Mark, { do: 'strike' }>;
type Name = (typeof RIDES)[number];

/** How long the mirrors take to swing, how long it takes to die, and how long before it lands something on its way down is in sight. */
const LASTS = { swings: 0.35, dies: 1.5, falls: 0.42 };
/** How far apart the bulbs are, how many are dark between two that are bright, and how many a second go by. */
const BULBS = { apart: 7, gap: 4, runs: 11 };
/**
 * Waking, in beats: how dark the yard gets, and when there's a pair of eyes in the first of the mirrors. After that it's one more on each. The light gets all
 * the way along the cable by the last bar, and then that ride starts. The mirrors jump this far each way on the last beat, and come this far open. How long it takes to get light again.
 */
const WAKES = { dark: 0.42, fades: 0.3, eyes: 4, fed: 8, jumps: 3, opens: 0.75, clears: 0.6 };
/** A switch: how far behind where she stands its foot is, and how high up its lamp is. */
const POST = { back: 6, lamp: 40 };
/** The swing boat where it hangs: the middle of the beam it's on, how long its rods are, and how far it goes in a wind that isn't there, when it's running, and when it's about to go. */
const BOAT = { x: 71, y: 10, rods: 34, idles: 0.03, rocks: 0.2, winds: 0.55, half: 28, floor: 15 };
/**
 * The boat goes up out of its frame before it comes across the yard, and is let back down once it's gone. This is how long before it comes it's off, how long it
 * takes each way, how high up is out of sight, and how far over it is by then, toward the side it's coming in from.
 */
const LIFTS = { before: 0.52, up: 0.42, down: 0.75, high: 92, over: 34 };
/** How far off the edge of the screen something has to be before there's none of it to see. */
const PAST = 120;
/** Where the ground stops, down the screen. Below that there's nothing. */
const GROUND = 175;
/** The big wheel: its middle, how big it is, how many cars it has, and how much of the way round it goes in a second. */
const WHEEL = { x: 364, y: 6, r: 54, cars: 8, turns: 0.055 };
/** How far along the coaster's cars are from each other, and how far down from the middle of what they hit their wheels are. */
const TRAIN = { apart: 37, wheels: 8 };

/** Where something that crosses is by now. A wide screen shows more than the yard, so it's on its way in before it gets to the edge of that. */
const comes = (m: Sweep): Sweep => ({ ...m, x: m.x - m.speed * Math.max(0, m.left) });

export class Mirrors {
	/** Where the mirrors go, and what's behind them. */
	readonly #at: Spot; readonly #in: NonNullable<Dress['boss']>; readonly #sheet: Dress['sheet']; readonly #rim: HTMLCanvasElement[];
	/** Each drawing, as it is with the lights on and off. */
	readonly #made = new Map<string, HTMLCanvasElement>();
	/** How far the mirrors are open, how long it's been dead, how fast each ride is going, and how far round the wheel and the boat have got. */
	#open = 0; #dead = 0; #going: Record<string, number> = {}; #round = 0; #rock = 0; #lit = 0;
	/** How far up out of its frame the boat is, and which side it's coming in from. */
	#up = 0; #side = 1;
	/** What's crossing the yard, where it was a moment ago, and what's on its way off the screen on the other side. */
	#crossing = new Map<Sweep, Sweep>(); #leaving: Sweep[] = [];
	/** How far along it is, on its way up, and how dark that's made it. */
	#wakes: Waking | null = null; #dusk = 0;
	/** Whether she's stopped one yet, so she knows what they're for. */
	#knows = false;
	constructor(private g: Canvas, private palette: Palette, /** The room, which has another way out once it's beaten. */ public dress: Dress, private its: Powered, private calm: boolean, fight: Fight) {
		const { x, y, draw } = this.#in = dress.boss!, sheet = this.#sheet = dress.sheet, root = (name: string, i: number) => note(sheet[name]!.notes, 'root', 0, i);
		this.#at = { x: x + root(draw, 0) - root('mirrors', 0), y: y + root(draw, 1) - root('mirrors', 1) };
		this.#rim = [0, 1, 2, 3].map((k) => this.#spokes(k / 4));
		if (!fight.boss) this.#open = 1;
	}
	#paint(name: string, lit: boolean, left = false): HTMLCanvasElement {
		const key = `${name}${lit ? '+' : '-'}${left ? '<' : ''}`, made = this.#made.get(key);
		if (made) return made;
		const { rows, notes } = this.#sheet[name]!, frame: Frame = { rows: left ? rows.map((r) => [...r].reverse().join('')) : rows, notes }, { shades, layout } = this.dress;
		const [image] = picture(compose({ [name]: frame }, { width: rows[0]!.length, floor: [], bays: [[name]], light: { bright: lit, dusk: layout.light?.dusk } }, this.palette, shades, false, rows.length, rows.length));
		this.#made.set(key, image);
		return image;
	}
	/** One of its drawings, at the light there is now. */
	#put(name: string, x: number, y: number, { left = false, bright = false }: { left?: boolean; bright?: boolean } = {}): void {
		const { g } = this, on = bright || this.dress.bright ? 1 : this.#lit;
		if (on < 1) g.drawImage(this.#paint(name, false, left), Math.round(x), Math.round(y));
		if (on <= 0) return;
		g.globalAlpha = on;
		g.drawImage(this.#paint(name, true, left), Math.round(x), Math.round(y));
		g.globalAlpha = 1;
	}
	/** The rim and the spokes, some of the way from one car to the next. */
	#spokes(part: number): HTMLCanvasElement {
		const { r, cars } = WHEEL, size = r * 2 + 9, m = r + 4, c = document.createElement('canvas'), { palette } = this;
		Object.assign(c, { width: size, height: size });
		const g = c.getContext('2d')!, dot = (color: string, x: number, y: number, s = 1) => block(g, color, Math.round(x), Math.round(y), s, s);
		for (const [q, color] of [[r + 1, 'k'], [r - 6, 'k'], [r, 'Q'], [r - 5, 'q']] as const) for (let i = 0; i < 480; i++) dot(palette[color]!, m + Math.cos(i / 240 * Math.PI) * q, m + Math.sin(i / 240 * Math.PI) * q, 1);
		for (let i = 0; i < cars; i++) { const a = (i + part) / cars * Math.PI * 2; line(m, m, m + Math.cos(a) * r, m + Math.sin(a) * r, (x, y) => dot(palette.q!, x, y)); for (const q of [16, 28, 40]) dot(palette.a!, m + Math.cos(a) * q, m + Math.sin(a) * q, 2); }
		block(g, palette.k!, m - 6, m - 6, 13, 13); block(g, palette.a!, m - 5, m - 5, 11, 11); block(g, palette.Y!, m - 5, m + 3, 11, 3); block(g, palette.w!, m - 2, m - 2, 4, 4);
		return c;
	}

	#rides({ boss }: Fight): Ride[] { return boss?.power && boss.wakes !== null && !this.#dead ? boss.power.rides : []; }
	#ride(fight: Fight, name: string): Ride | undefined { return this.#rides(fight).find((r) => r.id === name); }
	#runs(fight: Fight, name: string): boolean { const r = this.#ride(fight, name); return !!r && r.off <= 0 && fight.boss!.doing !== 'slumps' && !(this.#wakes && this.#wakes.beats < WAKES.fed); }
	/** What a ride's got coming, or in the room. */
	#its({ boss }: Fight, name: Name): Mark[] { return blows(boss).filter((m) => m.by === name); }

	step(fight: Fight, dt: number): void {
		const { boss } = fight, open = !boss || !!this.#dead || boss.doing === 'slumps' && boss.id !== null;
		this.#wakes = waking(boss);
		if (fight.over === 'cleared') this.#dead += dt;
		this.#open = clamp(this.#open + (open ? dt : -dt) / LASTS.swings, 0, 1);
		for (const name of RIDES) this.#going[name] = (this.#going[name] ?? 0) + ((this.#runs(fight, name) ? 1 : 0) - (this.#going[name] ?? 0)) * Math.min(1, dt * 2.5);
		if (this.#rides(fight).some((r) => r.off > 0)) this.#knows = true;
		this.#dusk = this.#wakes ? WAKES.dark * clamp(this.#wakes.beats * BEAT / WAKES.fades, 0, 1) : Math.max(0, this.#dusk - WAKES.dark / WAKES.clears * dt);
		this.#crosses(boss, dt);
		if (this.calm) return;
		this.#round += dt * WHEEL.turns * this.#going.wheel!;
		// It stops with a car at the foot of it.
		if (this.#dead || !boss) this.#round = Math.min(this.#round + dt * WHEEL.turns, Math.ceil(this.#round * WHEEL.cars - 0.001) / WHEEL.cars);
		this.#rock += dt;
	}
	/** The rules are done with something the moment it's across. It goes on until it's off the screen, and the boat isn't let back down before that. */
	#crosses(boss: Fight['boss'], dt: number): void {
		const sweeps = blows(boss).filter((m): m is Sweep => m.do === 'sweep'), now = new Map(sweeps.map((m) => [m, comes(m)]));
		for (const m of this.#leaving) m.x += m.speed * dt;
		// One that was called off on its way in goes back the way it came.
		for (const [m, was] of this.#crossing) if (now.get(m)?.speed !== was.speed) this.#leaving.push(was.left > 0 ? { ...was, speed: -was.speed } : was);
		this.#leaving = this.#leaving.filter((m) => this.#seen(m));
		const boats = sweeps.filter((m) => m.by === 'boats'), next = boats.find((m) => m.left > 0 && m.left <= LIFTS.before);
		// The same one comes back the other way, and it never went home in between.
		const out = !!next || boats.some((m) => m.left <= 0 || this.#back.has(m)) || this.#leaving.some((m) => m.by === 'boats');
		if (next && !this.#up) this.#side = -Math.sign(next.speed);
		for (const m of sweeps) if (m.left <= 0) this.#back.add(m);
		this.#up = clamp(this.#up + (out ? dt / LIFTS.up : -dt / LIFTS.down), 0, 1);
		this.#crossing = now;
	}
	/** Whichever have been across once. */
	readonly #back = new WeakSet<Mark>();
	/** Whether any of something that's crossing is on the screen, or still has to get there. */
	#seen({ x, speed }: Sweep): boolean { const { screen } = this; return speed > 0 ? x < screen.x + screen.width + PAST : x > screen.x - PAST; }
	readonly steady = true;
	opens(dress: Dress): void { this.dress = dress; }
	get dying(): boolean { return this.#dead > 0 && this.#dead < LASTS.dies; }
	/** It gets dark while it wakes, so the bulbs are something to see. Other than that the lights never go out in the yard. */
	get gloom(): number { return this.#dusk; }
	/** How far open the mirrors are. In the last bar before it's up they jump open a little on each beat. */
	get #wide(): number { return this.#wakes?.bar === 2 && !this.calm ? this.#wakes.push * WAKES.opens : this.#open; }
	/** Where she is, for its eyes, and what's on screen. */
	at: Spot = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };

	/** Everything along the back, and the cables on the ground. */
	draw(fight: Fight, lit: number, struck: boolean): void {
		this.#lit = lit;
		this.#turns(fight);
		this.#hangs(fight);
		this.#house(fight, struck);
		for (const name of RIDES) {
			const { x, y } = this.#switch(name), pad = this.#sheet.pad!.rows;
			for (const { x, y } of this.#cable(name)) block(this.g, this.palette.k!, x - 1, y - 1, 3, 4);
			this.#put('pad', x - (pad[0]!.length >> 1), y - (pad.length >> 1));
		}
	}
	/** The big wheel. Whatever's riding looks out, and one goes empty as it lets go. */
	#turns(fight: Fight): void {
		const { x, y, r, cars } = WHEEL, way = this.dress.layout.also?.find((a) => a.draw === 'doorway'), at = this.#round * cars + 1e-6, part = at - Math.floor(at), falls = this.#its(fight, 'wheel').filter((m) => m.left > 0 && m.left < LASTS.falls * 2).length;
		this.g.drawImage(this.#rim[Math.floor(part * 4)]!, x - r - 4, y - r - 4);
		for (let i = 0; i < cars; i++) {
			const a = (i + part) / cars * Math.PI * 2 + (cars % 4 ? Math.PI / 2 : 0), sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r;
			// Its lowest car is the way up, once there is one.
			if (way && part < 0.01 && sy > y + r - 2) continue;
			this.#put(fight.boss && !this.#dead && (i * 3 + Math.floor(at)) % cars >= 2 + falls ? 'seat-taken' : 'seat', sx - 11, sy - 2);
		}
		if (way) this.#put('doorway', way.x, way.y);
	}
	/** The swing boat, hung where it belongs. It winds up before it goes, and it's hauled up out of sight, rods and all, while it's out over the yard. */
	#hangs(fight: Fight): void {
		if (this.#up >= 1) return;
		const m = this.#its(fight, 'boats').find((o): o is Sweep => o.do === 'sweep' && !this.#back.has(o)), going = this.#going.boats ?? 0, winds = m && m.left > 0 ? clamp(1 - m.left / m.of, 0, 1) : 0, up = this.#up ** 2;
		const wide = BOAT.idles + BOAT.rocks * going + (BOAT.winds - BOAT.rocks) * winds * going, a = this.calm ? 0 : Math.sin(this.#rock * 2.9) * wide, over = up * LIFTS.over * this.#side, rise = up * (LIFTS.high - Math.min(0, this.screen.y));
		const x = BOAT.x + Math.sin(a) * (BOAT.rods + 20) + over, y = BOAT.y + Math.cos(a) * BOAT.rods - rise;
		this.#boat(x, y, a, { x: BOAT.x + over, y: BOAT.y - rise }, 24, !!fight.boss && !this.#dead);
	}
	/** One, by the top of the middle of it. */
	#boat(x: number, y: number, a: number, from: Spot, spread: number, full: boolean): void {
		const { g, palette } = this, name = a > 0.12 ? 'boat-left' : a < -0.12 ? 'boat-right' : 'boat', { rows } = this.#sheet[name]!, w = rows[0]!.length, tilt = (rows.length - this.#sheet.boat!.rows.length) / 2, slope = name === 'boat' ? 0 : name === 'boat-left' ? -tilt : tilt;
		for (const s of [-1, 1]) for (const [color, off] of [['k', -1], ['k', 1], ['g', 0]] as const) { g.fillStyle = palette[color]!; line(from.x + s * spread + off, from.y, x + s * BOAT.half + off, y + 4 + s * slope * 0.8, (px, py) => g.fillRect(px, py, 1, 1)); }
		if (full) this.#put('riders', x - (this.#sheet.riders!.rows[0]!.length >> 1), y - 3);
		this.#put(name, x - w / 2, y - tilt);
	}
	/** The mirrors, shut or open, with whatever's behind them. */
	#house(fight: Fight, struck: boolean): void {
		const { g } = this, { boss, time } = fight, { x: middle, y } = this.#at, x = middle + (this.#wakes?.bar && !this.calm ? Math.round(this.#wakes.way * this.#wakes.push * WAKES.jumps) : 0), open = this.#wide, name = open < 0.3 ? 'mirrors' : open < 0.8 ? 'ajar1' : 'ajar2', gone = clamp(this.#dead / LASTS.dies, 0, 1), alive = !!boss && gone < 1;
		this.#put(name, x, y);
		if (alive && open > 0.3) {
			// It comes up to the front once there's nothing in the way, and goes back down when it dies.
			const { notes } = this.#sheet[boss.kind]!, house = this.#sheet.mirrors!, shakes = !this.calm && (gone > 0 || struck) ? Math.round(Math.random() * 2 - 1) : 0, bx = this.#in.x + shakes, by = this.#in.y + Math.round((1 - open) * 14 + gone * gone * 60) + (this.calm ? 0 : Math.round(Math.sin(time * 5)));
			g.save();
			g.beginPath();
			g.rect(x, y, house.rows[0]!.length, note(house.notes, 'foot', house.rows.length));
			g.clip();
			if (struck) g.filter = 'brightness(1.7)';
			this.#put(boss.kind, bx, by, { bright: true });
			g.filter = 'none';
			const all = notes.eyes ?? [];
			for (let i = 0; i + 1 < all.length; i += 2) this.#eye(bx + note(notes, 'eyes', 0, i), by + note(notes, 'eyes', 0, i + 1), 5, gone > i / all.length ? 0 : 3.4);
			g.restore();
		}
		if (alive) { g.globalAlpha = 1 - gone; this.#put('grown', x, y); g.globalAlpha = 1; }
	}
	#eye(x: number, y: number, wide: number, down: number): void {
		if (down <= 0) return;
		const { g, palette, at } = this, dx = clamp((at.x - x) / 45, -2, 2), dy = clamp((at.y - y) / 50, -1, 1);
		oval(g, palette.k!, x, y, wide + 1, down + 1);
		oval(g, palette.y!, x, y, wide, down);
		oval(g, palette.k!, x + dx, y + dy, Math.max(1, wide / 2.5), Math.min(2, down));
	}
	/** Somebody's in each of the mirrors, and they all look at her. Before it wakes it's only ever one pair, and never for long. */
	#looks({ boss, time }: Fight): void {
		if (!boss || this.#dead || this.#wide >= 0.3) return;
		const panes = this.#sheet.mirrors!.notes.panes ?? [], n = panes.length / 4, up = awake({ boss } as Fight), one = Math.floor(time / 2.2) * 3 % n;
		for (let i = 0; i < n; i++) {
			const [px, wide, top, end] = [0, 1, 2, 3].map((k) => Number(panes[i * 4 + k])) as [number, number, number, number], t = time + i * 1.37, w = this.#wakes, open = w ? clamp((w.beats - WAKES.eyes - i * (BEATS - WAKES.eyes) / n) * 4, 0, 1) : up ? (t % 3.4 < 0.16 ? 0 : 1) : i === one ? clamp(Math.min(time % 2.2, 1.9 - time % 2.2) * 5, 0, 1) : 0;
			if (!open) continue;
			const mid = this.#at.x + px + wide / 2 + (this.calm ? 0 : Math.sin(t * 0.8) * wide * 0.1), y = this.#at.y + top + (end - top) * (0.4 + 0.1 * Math.sin(t * 0.55)), apart = Math.min(6, wide / 3.6), big = wide > 15 ? 4 : 3;
			for (const s of [-1, 1]) this.#eye(mid + s * apart, y, big, (big - 0.8) * open);
		}
	}
	#switch(name: Name): Spot { return switchAt(this.its, name); }
	/** Where each bulb is, from the switch to the mirrors. */
	#cable(name: Name): Spot[] {
		const at = this.#switch(name), i = RIDES.indexOf(name), { notes } = this.#sheet.mirrors!, from = { x: at.x, y: at.y - POST.back }, to = { x: this.#at.x + note(notes, 'plugs', 0, i * 2), y: this.#at.y + note(notes, 'plugs', 0, i * 2 + 1) }, n = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / BULBS.apart));
		// One that comes from straight in front goes round its own switch, or nobody would see it.
		const bends = (k: number) => Math.sin(k / n * Math.PI), aside = Math.abs(to.x - from.x) < 20 ? 22 : 0;
		return Array.from({ length: n + 1 }, (_, k) => ({ x: Math.round(from.x + (to.x - from.x) * k / n + bends(k) * aside), y: Math.round(from.y + (to.y - from.y) * k / n + bends(k) * 3) }));
	}
	/** How many of a ride's bulbs are on, out of 1. */
	#power(fight: Fight, name: Name): number { const r = this.#ride(fight, name); return !r ? 0 : this.#wakes ? Math.min(1, Math.floor(this.#wakes.beats) / WAKES.fed) : fight.boss!.doing === 'slumps' ? 0 : fed(this.its, r); }

	marks(fight: Fight): void { marks(this.g, this.palette, fight, this.calm, { floor: GROUND, busy: true }); }
	/** What stands or goes by among everybody: the switches, and whatever's out over the yard. */
	arms(fight: Fight): [number, () => void][] {
		const p = fight.player, all: [number, () => void][] = RIDES.map((name) => { const { x, y } = this.#switch(name); return [y - POST.back, () => this.#lever(fight, name, x, y - POST.back)]; });
		// She's always in front of these, so she's never lost behind one.
		const across = (m: Sweep) => all.push([Math.min(m.y, p.y - 0.01), () => (m.by === 'coaster' ? this.#train(m) : this.#flies(fight, m))]);
		for (const m of blows(fight.boss)) {
			if (m.do === 'strike') { if (m.left < LASTS.falls) all.push([Math.min(m.y, p.y - 0.01), () => this.#drops(m)]); }
			else across(comes(m));
		}
		for (const m of this.#leaving) across(m);
		return all;
	}
	#lever(fight: Fight, name: Name, x: number, y: number): void {
		const r = this.#ride(fight, name), down = !this.#runs(fight, name) || (r?.pulled ?? 0) > 0.5, { rows } = this.#sheet['lever-up']!;
		this.#put(down ? 'lever-down' : 'lever-up', x - (rows[0]!.length >> 1), y - rows.length + 1);
	}
	/** Swinging across, on rods that go up out of sight. */
	#flies({ width, boss }: Fight, m: Sweep): void {
		const { g } = this, way = Math.sign(m.speed), x = m.x - way * (m.long ?? 0) / 2, off = (x - width / 2) / (width / 2), up = 3 + 13 * off * off, { rows } = this.#sheet.boat!;
		g.globalAlpha = 0.35;
		oval(g, '#000000', x, m.y + m.deep / 2 - 7, 32 - up / 2, 6);
		g.globalAlpha = 1;
		this.#boat(x, m.y + BOAT.floor - up - rows.length, off * 0.4, { x: width / 2 + (x - width / 2) * 0.35, y: Math.min(-20, this.screen.y - 4) }, 12, !!boss);
	}
	#train(m: Sweep): void {
		const way = Math.sign(m.speed), front = this.#sheet['coaster-front']!.rows, wide = front[0]!.length;
		for (let i = 2; i >= 0; i--) this.#put(i ? 'coaster-car' : 'coaster-front', way > 0 ? m.x + 6 - wide - i * TRAIN.apart : m.x - 6 + i * TRAIN.apart, m.y + TRAIN.wheels - front.length, { left: way < 0 });
	}
	/** Letting go of the wheel, and coming down where its shadow is. */
	#drops(m: Strike): void {
		if (m.left <= 0) { if (!m.drops) { const { rows } = this.#sheet.splat!; this.#put('splat', m.x - rows[0]!.length / 2, m.y - rows.length / 2); } return; }
		const { rows } = this.#sheet.dropper!, fall = m.left / LASTS.falls;
		this.#put('dropper', m.x - rows[0]!.length / 2, m.y - rows.length + 2 - fall * (m.y - Math.min(0, this.screen.y) + 20));
	}

	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const { x, y } = this.#at, wide = this.#sheet.mirrors!.rows[0]!.length, holes: [number, number, number][] = [[x + wide / 2, y + 44, body(fight) && this.#open ? 84 : 62], [x + 18, y + 44, 44], [x + wide - 18, y + 44, 44]];
		for (const name of RIDES) { const at = this.#switch(name), on = this.#power(fight, name); holes.push([at.x, at.y - 24, on ? 46 : 30], [at.x, at.y, 26]); if (on) for (const [i, b] of this.#cable(name).entries()) if (i % 4 === 0) holes.push([b.x, b.y, 18]); }
		for (const m of blows(fight.boss)) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]); else for (let i = 0; i < fight.width; i += 34) holes.push([i, m.y, m.deep]);
		return holes;
	}
	/** What gives off light, over the dark: the bulbs and lamps, which say what's feeding it, and its eyes. */
	glowing(fight: Fight): void {
		const { g, palette, calm } = this, { time, boss, player: p } = fight, { notes } = this.#sheet.mirrors!, hers = (x: number, y: number) => Math.abs(x - p.x) < 7 && y < p.y + 1 && y > p.y - 25;
		for (const [i, name] of RIDES.entries()) {
			const on = this.#power(fight, name), cable = this.#cable(name), at = this.#switch(name), [bright, dim] = (this.#sheet[`lamp-${name}`]!.notes.bulb ?? ['w', 'g']).map((c) => palette[String(c)]!) as [string, string], full = on >= 1, r = this.#ride(fight, name);
			for (const [k, b] of cable.entries()) {
				if (hers(b.x, b.y)) continue;
				const lit = k / cable.length < on, runs = full && (calm || (k - Math.floor(time * BULBS.runs)) % BULBS.gap === 0);
				block(g, runs ? '#ffffff' : lit ? bright : palette.j!, b.x - 1, b.y - 1, 2, 2);
				if (lit) block(g, dim, b.x - 1, b.y + 1, 2, 1);
			}
			// It flickers just before it's running again.
			const lamp = full || (on > 0.85 && !calm && !this.#wakes && Math.floor(time * 12) % 2 === 0) ? `lamp-${name}` : 'lamp-off', size = this.#sheet[lamp]!.rows.length >> 1;
			for (const [lx, ly] of [[at.x, at.y - POST.back - POST.lamp], [this.#at.x + note(notes, 'lamps', 0, i * 2), this.#at.y + note(notes, 'lamps', 0, i * 2 + 1)]] as const) {
				if (hers(lx, ly)) continue;
				this.#put(lamp, lx - size, ly - size, { bright: true });
				if (lamp === 'lamp-off') continue;
				g.globalCompositeOperation = 'lighter';
				g.globalAlpha = 0.35;
				g.drawImage(glow(bright, 20), Math.round(lx - 20), Math.round(ly - 20));
				g.globalCompositeOperation = 'source-over';
				g.globalAlpha = 1;
			}
			if (r && r.pulled > 0) this.#fills(at, r.pulled);
			// The first time, something has to say where to stand.
			else if (full && !this.#knows && boss?.id != null && Math.hypot(p.x - at.x, p.y - at.y) > this.its.near) { const up = calm ? 0 : Math.round(Math.sin(time * 5) * 2); for (const [k, w] of [2, 6, 10].entries()) block(g, palette[Math.floor(time * 3) % 2 ? 'y' : 'w']!, at.x - w / 2, at.y + 5 - k * 2 + up, w, 2); }
		}
		this.#looks(fight);
	}
	/** How far over a switch is, round the edge of where she's standing. */
	#fills({ x, y }: Spot, part: number): void {
		for (let k = 0; k < 40 * part; k++) { const a = k / 40 * Math.PI * 2 - Math.PI / 2; block(this.g, '#ffffff', Math.round(x + Math.cos(a) * 16) - 1, Math.round(y + Math.sin(a) * 9.6) - 1, 2, 2); }
	}
}
