import type { Art } from '../art/check.ts';
import type { Frame } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { body } from '../rules/boss.ts';
import type { Behavior, FightContent, Inside, Leaves } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import { isOut, LEANS, outOf } from '../rules/inside.ts';
import type { Boss, Fight, Mark } from '../rules/state.ts';
import { Ink, walk, type Window } from './arms.ts';
import { blows, type Blow, marks, over, PULLS } from './boss.ts';
import { block, type Canvas } from './paint.ts';
import { picture } from './rooms.ts';
import { glow } from './sprites.ts';
import { DEAD, EMPTY, type TrainId, Trains } from './trains.ts';
import { type Waking, waking } from './waking.ts';

// A boss that's inside a train. Until it leans out of a door there's nothing of it to see but its eyes at one window and the rest of it
// going by behind the others. Its drawings are in its room's folder, in boss.txt, by the names below. The owner approved three pictures of
// it on Dec 29, 2026, and everything stands where it does in those.

type Spot = { x: number; y: number };
/** Where its drawings go, from the middle of a door or a window, or for the whole of it from the middle of the room, and how far down the floor it is. */
const AT = { lean: { x: -88, y: 12, depth: 96 }, whole: { x: -166, y: -10, depth: 100 }, wholeEyes: -150, window: { x: -18, y: 16, w: 36, h: 17 }, door: { x: -17, w: 34, h: 58 } };
/** A leaf of a door, inside its frame, and the strip of lamp over it. */
const LEAF = { in: 2, top: 16, wide: 15, tall: 41 }, LAMP = { half: 5, top: 13, tall: 2 };
/** Its arms: how thick, how high it holds a hand it's about to bring down, how long before it lands that starts, and how long it lies there. */
const ARMS = { thick: 21, thin: 17, high: 12, falls: 0.15, lies: 0.24, pulls: 0.36 };
/** Its hand: where the wrist is, and how far below what it hits its longest claw comes. */
const HAND = { x: 35, claws: 13 };
/** Its face, from the middle: how far it goes to each side, and how far down the floor its chin is. That's where she has to shoot, so an arm that's after something under it goes down beside it, this far out, and in under its chin. */
export const FACE = { lean: { half: 36, chin: 94 }, whole: { half: 68, chin: 104 }, beside: 17 };
/** How far along the room an arm from this door goes down, if what it's after is under its face, which is here. Otherwise it's straight down. */
export function beside({ x: middle, wide }: { x: number; wide: number }, x: number, from: number): number | null {
	const { half } = wide ? FACE.whole : FACE.lean;
	return Math.abs(x - middle) < half + ARMS.thick / 2 ? middle + (Math.sign(from - middle) || Math.sign(x - middle) || 1) * (half + FACE.beside) : null;
}
/** Once it's dead: how long it only shudders for, as a share of all that, how far up it's gone by the end, and how long before each window's empty, one after another. */
const ENDS = { shudders: 0.3, up: 170, first: 0.5, each: 0.16 };
/** Seconds: a door sliding, what's left of it being dragged off once it's dead, a car's lights coming on after the one before, and how long they flicker. */
const LASTS = { slides: 0.22, sinks: 1.5, apart: 0.5, flickers: 0.35, shuts: 0.7 };
/**
 * Waking: the beat its eyes come back on, how far the train rocks on the last one, and how far along from its eyes there's any of it to see behind the glass.
 * That's one window more on each beat. Once it's up it pulls the rest of itself in, this many pixels a second, as far as `near`.
 */
const WAKES = { eyes: 4, rocks: 4, near: 110, pulls: 260 };
const COILS = ['a', 'b', 'c'];
/** What comes down off the ceiling: how much, how long each takes, and how far. */
const DUST = { many: 16, takes: 1.5, falls: 172 };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Job { mark: Blow; after: number }

export class Aboard {
	readonly #its: Extract<Behavior, { do: 'boss' }>; readonly #inside: Inside; readonly #leaves: Leaves | undefined;
	readonly #trains: Trains; readonly #dead: TrainId; readonly #lit: TrainId;
	readonly #pieces = new Map<string, HTMLCanvasElement>(); readonly #sheet: Record<string, Frame>;
	/** The doors that are in the room, how far open each one is, and how many of them there are light to see by. */
	readonly #out: number[]; readonly #open = new Map<number, number>();
	#jobs: Job[] = []; #ink: Ink | null = null; #colors: string[];
	/** Where its eyes are along the train, how far out it is, and where it last was. */
	#eyes: number; #far = 0; #last: { x: number; wide: number } | null = null;
	#hurt = 0;
	/** How far along it is, on its way up, and how far from its eyes the rest of it reaches. */
	#wakes: Waking | null = null; #reaches = 0;
	/** Where she is, for its eyes, and what's on screen. */
	at = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };
	constructor(private g: Canvas, private art: Art, content: FightContent, private boss: Boss, { theme, line, color, width }: { theme: string; line: string; color: string; width: number }, private calm: boolean) {
		this.#its = content.enemies[boss.kind]!.behavior as Extract<Behavior, { do: 'boss' }>;
		this.#inside = this.#its.inside!;
		this.#leaves = this.#its.leaves;
		this.#sheet = art.places[theme]!;
		this.#colors = ['k', 'd', 'p'].map((c) => art.palette[c]!);
		this.#out = outOf(this.#inside, { width });
		this.#trains = new Trains(art, content, line, color, width, this.#out);
		const { cars } = this.#inside, who = (load: string): TrainId => ({ trip: 't0', direction: 0, cars, loads: cars.map(() => load), station: 12 });
		this.#dead = who(DEAD);
		this.#lit = who(EMPTY);
		this.#eyes = this.#inside.panes[boss.within!.pane]!;
		this.#trains.draw(g, this.#dead, 0, 0, 0, width);
	}
	#piece(name: string): HTMLCanvasElement {
		const made = this.#pieces.get(name);
		if (made) return made;
		const { rows } = this.#sheet[name]!, [image] = picture(compose(this.#sheet, { width: rows[0]!.length, floor: [], bays: [[name]] }, this.art.palette, this.art.shades, true, rows.length, rows.length));
		this.#pieces.set(name, image);
		return image;
	}

	get dying(): boolean { return false; }
	readonly gloom = 0;
	/** How far down the room the top of the screen can be, with every window still in it. */
	readonly lowest = AT.window.y - 6;
	/** The train while it's still here, for its light. */
	get train(): { who: TrainId; x: number; doors: number } | null { return this.#gone > (this.#leaves?.lights ?? Infinity) + this.#carsOn ? { who: this.#lit, x: this.#away, doors: this.#shut } : null; }
	get trains(): Trains { return this.#trains; }
	/** Seconds since it died. */
	get #gone(): number { return this.boss.gone ?? 0; }
	/** Until all of its cars' lights are on. */
	get #carsOn(): number { return LASTS.apart * 2 + LASTS.flickers; }
	/** How far the train has gone, and how far open its doors are. */
	get #away(): number { const { goes, gone } = this.#leaves ?? { goes: 0, gone: 1 }, t = clamp((this.#gone - goes) / (gone - goes), 0, 1); return -Math.round((this.#trains.reach(this.#lit).behind + this.#trains.pitch + 60) * t * t); }
	get #shut(): number { return this.#leaves ? 1 - clamp((this.#gone - this.#leaves.shuts) / LASTS.shuts, 0, 1) : 0; }
	#stage() { return this.#its.stages[this.boss.stage]!; }

	step(fight: Fight, dt: number): void {
		const { boss } = this, { out, pane, ajar } = boss.within!, there = body(fight), wide = out && out.opens <= 0 ? out.wide : 0;
		const at = this.#inside.panes[pane]!, fast = 90 / this.#inside.paces * 0.75 * dt;
		this.#eyes = Math.abs(at - this.#eyes) < fast ? at : this.#eyes + Math.sign(at - this.#eyes) * fast;
		for (const x of this.#inside.doors) {
			const open = ajar.some((d) => d.x === x) || (!!out && out.opens <= 0 && (out.wide ? this.#out.includes(x) : out.x === x)), now = this.#open.get(x) ?? 0;
			this.#open.set(x, clamp(now + (open ? dt : -dt) / LASTS.slides, 0, 1));
		}
		const w = (this.#wakes = waking(boss)), panes = this.#inside.panes.map((p) => Math.abs(p - this.#eyes)).sort((a, b) => a - b);
		if (w) this.#reaches = w.beats < 1 ? 0 : (panes[Math.min(panes.length, Math.floor(w.beats)) - 1] ?? 0) + 1;
		else if (boss.id !== null) this.#reaches = Math.max(WAKES.near, this.#reaches - WAKES.pulls * dt);
		if (out && out.opens <= 0) this.#last = { x: out.x, wide };
		this.#far = clamp(this.#far + (isOut(fight) && there ? dt / LEANS : -dt / (there ? 0.2 : LASTS.sinks)), 0, 1);
		const all = blows(boss);
		for (const j of this.#jobs) if (!all.includes(j.mark)) j.after += dt;
		this.#jobs = this.#jobs.filter((j) => j.after < (j.mark.do === 'strike' ? ARMS.lies + ARMS.pulls : PULLS.sweep));
		for (const mark of all) if (!this.#jobs.some((j) => j.mark === mark)) this.#jobs.push({ mark, after: 0 });
		if (this.#gone > 0) this.#trains.prepare(this.#lit);
		if (this.#hurt > 0) this.#hurt -= dt;
	}

	/** How far each half of the train is off the level. */
	#rock(time: number): number {
		const { rocks = 0 } = this.#stage(), quiet = 1 - clamp(this.#gone / 1.2, 0, 1);
		if (this.#wakes) return this.calm || !this.#wakes.bar ? 0 : Math.round(this.#wakes.way * this.#wakes.push * WAKES.rocks);
		return this.calm ? 0 : Math.round(rocks * Math.sin(time * 2.4) * quiet) + (this.boss.doing === 'drinks' ? Math.round(Math.sin(time * 40)) : 0);
	}
	#clipped(x: number, y: number, w: number, h: number, draw: () => void): void { const { g } = this; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); draw(); g.restore(); }

	/** The train, and whatever of it can be seen through the glass. */
	draw(fight: Fight, _: number, struck: boolean): void {
		const { g, boss, screen } = this, { width, time } = fight, middle = width / 2, rock = this.#rock(time), { out } = boss.within!;
		if (struck) this.#hurt = 0.06;
		if (this.#leaves && this.#gone > this.#leaves.lights) this.#lights(width);
		const all = this.#leaves && this.#gone > this.#leaves.lights + this.#carsOn;
		if (!all) for (const [from, wide, y] of [[screen.x - 8, middle - screen.x + 8, -rock], [middle, screen.x + screen.width - middle + 8, rock]] as const) this.#clipped(from, -60, wide, 60 + 66, () => {
			if (this.#gone > (this.#leaves?.lights ?? Infinity)) return;
			g.translate(0, y);
			this.#trains.draw(g, this.#dead, 0, 0, from, from + wide);
			this.#windows(time);
			for (const x of this.#inside.doors) this.#door(x, this.#open.get(x) ?? 0, !!out && out.opens > 0 && (out.wide ? this.#out.includes(x) : out.x === x) ? out.opens : null, time);
		});
	}
	/** Whether a car's lights are on, or flickering on. The one at the far end's first. */
	#on(car: number): boolean { const on = this.#gone - (this.#leaves?.lights ?? Infinity) - car * LASTS.apart; return on > LASTS.flickers || (on > 0 && !this.calm && Math.floor(on * 22) % 3 === 0); }
	/** The lights come on, a car at a time, and then it's a train like any other. */
	#lights(width: number): void {
		const { g, screen } = this, since = this.#gone - this.#leaves!.lights, x = this.#away, right = screen.x + screen.width, seam = width / 2;
		if (since > this.#carsOn) return this.#trains.draw(g, this.#lit, x, this.#shut, screen.x, right);
		for (const [i, [from, to]] of ([[seam, right], [screen.x, seam]] as const).entries()) {
			const lit = this.#on(i);
			this.#clipped(from, 0, to - from, 66, () => { this.#trains.draw(g, lit ? this.#lit : this.#dead, 0, 1, from, to); if (!lit) for (const d of this.#inside.doors) if (!(this.#open.get(d) ?? 0)) this.#door(d, 0, null, 0); });
		}
	}
	/** Whether any of it's still outside. It has one face, so there's nothing at the windows until it's all back in. */
	get #outside(): boolean { return this.#far > 0 || isOut({ boss: this.boss }); }
	/** As it starts to wake, its eyes go from the window. They're back when it has a name. */
	get #hides(): boolean { return !!this.#wakes && this.#wakes.beats < WAKES.eyes; }
	/** Its eyes at one window, or on their way to the next, and the rest of it behind the others. */
	#windows(time: number): void {
		const { g, boss } = this, { panes } = this.#inside, { x, y, w, h } = AT.window, away = this.#outside || this.#hides, full = boss.wakes !== null, near = boss.stage ? Infinity : this.#reaches;
		panes.forEach((at, i) => {
			if (this.#gone > ENDS.first + i * ENDS.each) return;
			const coil = full && Math.abs(at - this.#eyes) < near && (away || Math.abs(at - this.#eyes) >= w);
			if (coil) g.drawImage(this.#piece(`window-coil-${COILS[(i * 2 + (this.calm ? 0 : Math.floor(time * 2.5 + i * 0.6))) % 3]}`), at + x, y);
			if (!away && !this.#gone && Math.abs(at - this.#eyes) < w) this.#clipped(at + x, y, w, h, () => g.drawImage(this.#piece('window-face'), Math.round(this.#eyes) + x, y));
		});
	}
	/** One pair of its doors. When they're about to open, the lamps over them are on, and there's light round the edges. */
	#door(x: number, open: number, soon: number | null, time: number): void {
		const { g } = this, { palette } = this.art, left = x + AT.door.x, image = this.#piece('door-dead'), gone = Math.round(LEAF.wide * open), shows = LEAF.wide - gone, a = left + LEAF.in, b = a + LEAF.wide;
		if (!gone) g.drawImage(image, left, 0);
		else {
			g.drawImage(image, 0, 0, AT.door.w, LEAF.top, left, 0, AT.door.w, LEAF.top);
			block(g, '#04161b', a, LEAF.top, LEAF.wide * 2, LEAF.tall);
			for (const to of [left, left + AT.door.w - LEAF.in]) block(g, palette.Y!, to, LEAF.top, LEAF.in, LEAF.tall);
			block(g, palette.Y!, left, LEAF.top + LEAF.tall, AT.door.w, 1);
			if (shows) { g.drawImage(image, LEAF.in + gone, LEAF.top, shows, LEAF.tall, a, LEAF.top, shows, LEAF.tall); g.drawImage(image, LEAF.in + LEAF.wide, LEAF.top, shows, LEAF.tall, b + gone, LEAF.top, shows, LEAF.tall); }
		}
		if (soon === null && !open) return;
		const on = soon === null || this.calm || Math.floor(time * 8) % 2 === 0;
		block(g, on ? palette.w! : palette.a!, x - LAMP.half, LAMP.top, LAMP.half * 2, LAMP.tall);
		if (soon === null) return;
		for (const at of [left, left + AT.door.w - 1]) block(g, on ? palette.y! : palette.a!, at, LEAF.top, 1, LEAF.tall);
		block(g, on ? palette.y! : palette.a!, x - 1, LEAF.top, 2, LEAF.tall);
	}

	marks(fight: Fight): void { marks(this.g, this.art.palette, fight, this.calm); }

	/** What's out on the platform: its head, and its arms. She's always in front of them, so she's never lost behind one. */
	arms(fight: Fight): [number, () => void][] {
		const { player } = fight, near = (y: number) => Math.min(y, player.y - 0.01), all: [number, () => void][] = [];
		if (this.#far > 0 && this.#last) all.push([near(this.#last.wide ? AT.whole.depth : AT.lean.depth), () => this.#leaning(fight)]);
		for (const j of this.#jobs) if (j.mark.do === 'strike') all.push([near(j.mark.y), () => this.#strikes(j, j.mark as Extract<Mark, { do: 'strike' }>)]);
			else { const m = j.mark; all.push([near(m.y), () => { this.#stroke(over(m, j.after, ARMS.thick, this.screen, fight.width), ARMS.thin, ARMS.thick); this.#print(); }]); }
		return all;
	}
	/** It leans out of a door, or in the end out of all of them. */
	#leaning(fight: Fight): void {
		const { g, boss, calm } = this, { x, wide } = this.#last!, far = 1 - (1 - this.#far) ** 2, tired = boss.doing === 'slumps', dead = this.#gone > 0, bob = calm ? 0 : dead ? (Math.floor(fight.time * 30) % 2) * 2 : Math.round(Math.sin(fight.time * (tired ? 1.6 : 2.6)) * (tired ? 1.5 : 1)) + (tired ? 3 : 0);
		const { x: dx, y } = wide ? AT.whole : AT.lean, name = wide ? 'whole-of-it' : 'lean', image = this.#piece(name), left = x + dx, pulled = dead ? clamp((1 - this.#far - ENDS.shudders) / (1 - ENDS.shudders), 0, 1) ** 2 : 0, up = Math.round(dead ? pulled * ENDS.up : (1 - far) * (wide ? 70 : 46)), top = y + bob - up, half = mix(16, image.width / 2 + 2, far);
		const draw = () => {
			g.drawImage(image, left, top);
			if (this.#hurt > 0 && !dead) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; g.drawImage(image, left, top); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
			if (dead ? this.#gone > 0.5 : tired && !calm && Math.floor(fight.time * 1.4) % 5 === 0) return;
			g.drawImage(this.#piece(wide ? 'whole-eyes' : 'lean-eyes'), wide ? x + AT.wholeEyes : left, top);
		};
		// Out of the doors first, and then over the train. Once it's dead, whatever has hold of the rest of it takes all of it at once.
		if (dead) draw(); else if (far < 1) for (const d of wide ? this.#out : [x]) this.#clipped(wide && far > 0.4 ? x - half : d - half, AT.door.x + 30, (wide && far > 0.4 ? half : half) * 2, 200, draw); else draw();
	}
	/** An arm out of a door, up, over and down. It holds its hand over the mark, brings it down, and takes it back. */
	#strikes({ after }: Job, m: Extract<Mark, { do: 'strike' }>): void {
		const from = m.from ?? m.x, rises = clamp((m.of - m.left) / 0.45, 0, 1), falls = m.left < ARMS.falls ? (1 - Math.max(0, m.left) / ARMS.falls) ** 2 : 0, back = clamp((after - ARMS.lies) / ARMS.pulls, 0, 1), out = rises * (1 - back), down = falls * (1 - back), image = this.#piece('hand-wide');
		if (out < 0.05) return;
		const past = this.#last && this.#far && !this.#gone ? beside(this.#last, m.x, from) : null, chin = this.#last?.wide ? FACE.whole.chin : FACE.lean.chin, over = past ?? m.x, held = past === null ? ARMS.high - image.height * 0.55 : chin - image.height - 8, shakes = falls || this.calm ? 0 : Math.round(Math.random() * 2 - 1) * (m.left < 0.4 ? 1 : 0);
		const hand = { x: mix(mix(from, over, Math.min(1, out * 1.3)), m.x, down), y: mix(mix(34, held, out), m.y + HAND.claws - image.height, past === null ? down : Math.sqrt(down)) + shakes }, side = mix(from, over, Math.min(1, out * 1.3)), way = Math.sign(side - from) || 1, top = -34 * out + 8;
		const start = { x: from, y: 46 }, crest = { x: mix(from, side, 0.5), y: top }, wrist = { x: hand.x, y: hand.y + 6 };
		const bends = past === null ? [] : [{ x: side, y: Math.min(chin - 20, wrist.y - 10) }], to = bends[0] ?? wrist;
		this.#stroke(walk([[start, { x: from + way * 4, y: 14 }, { x: mix(from, side, 0.12), y: top }, crest], [crest, { x: mix(from, side, 0.86), y: top }, { x: side, y: mix(top, to.y, 0.4) }, to], ...bends.map((b): [Spot, Spot, Spot, Spot] => [b, { x: b.x, y: mix(b.y, wrist.y, 0.8) }, { x: mix(b.x, wrist.x, 0.4), y: wrist.y }, wrist])]), ARMS.thick, ARMS.thin);
		this.#print();
		this.g.drawImage(image, Math.round(hand.x) - HAND.x, Math.round(hand.y));
	}
	#stroke(spots: Spot[], thick: number, thin: number): void {
		const { x, y, width, height } = this.screen;
		if (this.#ink?.width !== width || this.#ink.height !== height) this.#ink = new Ink(width, height);
		this.#ink.arm(spots.map((s) => ({ x: s.x - x, y: s.y - y })), thick, thin);
	}
	#print(): void { this.#ink?.onto(this.g, this.screen.x, this.screen.y, this.#colors); }

	/** Bits of the ceiling, while it's rocking the train. */
	#dust(time: number): void {
		const { g, screen } = this;
		if ((!this.#stage().rocks && !this.#wakes?.bar) || this.calm) return;
		g.globalAlpha = 0.55;
		for (let i = 0; i < DUST.many * (this.#wakes ? this.#wakes.bar / 2 : 1); i++) { const falls = time / (DUST.takes + (i % 5) * 0.3) + i * 0.37, at = Math.floor(falls), far = falls - at; block(g, this.art.palette[i % 3 ? 's' : 'd']!, screen.x + ((i * 97 + at * 53) % screen.width), Math.round(far * far * DUST.falls), 1, 2); }
		g.globalAlpha = 1;
	}
	/** After the dark: its eyes, wherever they are, and the lamps over the doors. */
	glowing({ time }: Fight): void {
		const { g, boss } = this, { palette } = this.art, { out } = boss.within!, { x, y, w, h } = AT.window;
		if (this.#gone) return;
		this.#dust(time);
		if (!this.#outside && !this.#hides) this.#clipped(this.screen.x, -60, this.screen.width, 126, () => { for (const at of this.#inside.panes) if (Math.abs(at - this.#eyes) < w) this.#clipped(at + x, y, w, h, () => g.drawImage(this.#piece('window-eyes'), Math.round(this.#eyes) + x, y + (this.#eyes < 230 ? -1 : 1) * this.#rock(time))); });
		if (!out || out.opens <= 0) return;
		g.globalCompositeOperation = 'lighter';
		g.globalAlpha = this.calm ? 0.5 : 0.35 + 0.25 * (Math.floor(time * 8) % 2);
		for (const d of out.wide ? this.#out : [out.x]) g.drawImage(glow(palette.a!, 44), d - 44, 30 - 44);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
	}
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const { boss } = this, { out } = boss.within!, holes: [number, number, number][] = [], far = this.#far;
		if (this.#wakes) for (const at of this.#inside.panes) if (Math.abs(at - this.#eyes) < this.#reaches) holes.push([at, 24, 26 + Math.round(this.calm ? 0 : this.#wakes.push * 14)]);
		if (far > 0 && this.#last) {
			const { x, wide } = this.#last;
			if (wide) holes.push([x, 56, 110 * far], [x - 106, 60, 56 * far], [x + 58, 116, 60 * far], [x + 93, 40, 50 * far], [x - 126, 100, 44 * far], [x + 162, 60, 54 * far], [x - 190, 50, 40 * far]);
			else holes.push([x, 60, 84 * far], [x + 49, 90, 40 * far], [x - 59, 90, 44 * far]);
		}
		if (out && out.opens > 0) for (const d of out.wide ? this.#out : [out.x]) holes.push([d, 40, 46]);
		for (const { x } of boss.within!.ajar) holes.push([x, 30, 46]);
		for (const m of blows(boss)) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 10]); else for (let i = 0; i < fight.width; i += 34) holes.push([i, m.y, m.deep]);
		for (const { mark: m, after } of this.#jobs) if (m.do === 'strike' && (m.left < ARMS.falls || after)) holes.push([m.x, m.y - 30, 44], [m.x, 50, 40]);
		// The train's own light, on the floor in front of it. It goes along with it.
		const { train, screen } = this;
		if (train) for (const [x, , w] of this.#trains.lights(train.who, train.x, 0, screen.x - 80, screen.x + screen.width + 80).panes) holes.push([x + w / 2, 60, 56], [x + w / 2, 98, 40]);
		if (!this.train) for (const at of this.#inside.panes) if (this.#on(at < fight.width / 2 ? 1 : 0)) holes.push([at, 24, 40], [at, 60, 56], [at, 100, 40]);
		return holes;
	}
}
