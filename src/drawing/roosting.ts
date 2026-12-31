import { skin } from '../art/arms.ts';
import { note, type Notes, type Palette } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { body, FLAT } from '../rules/boss.ts';
import { clamp } from '../rules/hits.ts';
import { roofOf } from '../rules/parts/glazes.ts';
import type { Fight } from '../rules/state.ts';
import { Ink, walk, type Window } from './arms.ts';
import { type Blow, blows, landed, marks, over, PULLS } from './boss.ts';
import { block, type Canvas, oval } from './paint.ts';
import { type Dress, picture } from './rooms.ts';
import { BEAT, BEATS, type Waking, waking } from './waking.ts';

// A boss that lives up in a glass roof. It's grown all along it, and the rest of it hangs down under one bay. Its leaves turn as it goes on, and in the end
// they've all come off. Its arms come down out of the roof, or in from the sides. The glass in front of it is drawn in parts/glazes.ts.

type Spot = { x: number; y: number };
/** A leaf on its way down: which drawing, where it is, how fast it falls, how far it swings, and the row it lands on. */
interface Leaf { what: number; x: number; y: number; falls: number; swings: number; lands: number; age: number }

/** How long it takes to die, how long each eye takes to open, and how long the leaves take to turn. */
const LASTS = { dies: 1.9, opens: 0.22, turns: 0.5 };
/** Where the middle of it is while it's up there, and how much further down it is on the floor. */
const HANGS = 75, DROPS = 20;
/** Where the bottom edge of the roof is. */
const UNDER = 55;
/** How far over the top of the room the roof's drawing starts. */
const OVER = 12;
/** Waking, in beats: when its first eye opens, and how long until the last of them does. It heaves itself this far down on the last beat. */
const WAKES = { eyes: 4, all: 3.6, heaves: 9, dark: 0.36, fades: 0.3, clears: 0.6 };
/** How thick an arm is where it hits, and how thin it is further up. */
const THICK = [13, 10] as const;
/** The drawings of leaves for each stage, and how many come down when it changes, when it's shaken and in a second of waking. */
const LEAVES = { looks: [[1, 2, 3], [4, 5, 2], [6, 7, 8, 9]], turn: 70, shakes: 16, wakes: 7, most: 110 };
/** Where an arm ends up if she has a board over her head: on that, and not on the floor. */
const onto = ({ x, y }: Spot): Spot => ({ x, y: y - 38 });
/** How far out its eyebrows are from the middle of the eye under them, and how far up. */
const BROWS = [['brow-left', 0, 22], ['brow-right', 1, 18]] as const;

export class Roosting {
	readonly #sheet: Dress['sheet']; readonly #notes: Notes; readonly #kind: string; readonly #colors: string[]; readonly #width: number;
	readonly #eyes: { x: number; y: number; r: number }[];
	readonly #made = new Map<string, HTMLCanvasElement>();
	#wakes: Waking | null = null; #dusk = 0; #dead = 0; #stage = 0; #was = 0; #turned = LASTS.turns; #leaves: Leaf[] = []; #jobs: { mark: Blow; after: number }[] = []; #ink: Ink | null = null;
	/** Where it is, which way it's leaning as it goes, and how long it's been going. */
	#x: number; #y = 0; #leans = 0; #shook = 0; #open: number[];
	at: Spot = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };
	constructor(private g: Canvas, private palette: Palette, private dress: Dress, fight: Fight, private calm: boolean) {
		this.#kind = dress.boss!.draw;
		this.#sheet = dress.sheet;
		this.#notes = dress.sheet[this.#kind]!.notes;
		this.#width = dress.layout.width;
		this.#colors = skin(this.#notes).map((c) => palette[c]!);
		this.#eyes = (this.#notes.wide ?? []).map((r, i) => ({ x: note(this.#notes, 'eyes', 0, i * 2), y: note(this.#notes, 'eyes', 0, i * 2 + 1), r: Number(r) }));
		this.#open = this.#eyes.map(() => 0);
		this.#x = fight.boss!.x;
		this.#stage = this.#was = fight.boss!.stage;
	}
	/** One of its drawings, in the colors they're in: growth has its own light. */
	#paint(name: string): HTMLCanvasElement {
		let made = this.#made.get(name);
		if (!made) { const f = this.#sheet[name]!, h = f.rows.length; made = picture(compose({ [name]: f }, { width: f.rows[0]!.length, floor: [], bays: [[name]], light: { bright: true } }, this.palette, this.dress.shades, true, h, h))[0]; this.#made.set(name, made); }
		return made;
	}
	#name(base: string, stage = this.#stage): string { const name = `${base}-${stage + 1}`; return stage && this.#sheet[name] ? name : base; }
	#root(i: 0 | 1): number { return note(this.#notes, 'root', 0, i); }

	step(fight: Fight, dt: number): void {
		const { boss } = fight, roost = boss?.roost, go = (from: number, to: number, fast: number) => from + (to - from) * Math.min(1, dt * fast);
		this.#wakes = waking(boss);
		// It's between her and the sun when it moves, and the room gets it back once it's up.
		this.#dusk = this.#wakes ? WAKES.dark * clamp(this.#wakes.beats * BEAT / WAKES.fades, 0, 1) : Math.max(0, this.#dusk - WAKES.dark / WAKES.clears * dt);
		if (fight.over === 'cleared') { if (!this.#dead) this.#falls(LEAVES.turn); this.#dead += dt; }
		if (boss && boss.stage !== this.#stage) { this.#was = this.#stage; this.#stage = boss.stage; this.#turned = 0; this.#falls(LEAVES.turn); }
		this.#turned = Math.min(LASTS.turns, this.#turned + dt);
		if (boss && !this.#dead) { const was = this.#x; this.#x = boss.x; this.#leans = go(this.#leans, clamp((this.#x - was) / Math.max(dt, 0.001) / 60, -1, 1), 8); }
		this.#y = go(this.#y, roost?.down ? 1 : 0, roost?.down ? 14 : 5);
		// Anything it shakes off comes with leaves.
		const roof = roofOf(fight), shaking = roof?.now.drops.filter((d) => !d.whole).length ?? 0;
		if (shaking > this.#shook) this.#falls(LEAVES.shakes);
		this.#shook = shaking;
		if (this.#wakes && Math.random() < dt * LEAVES.wakes) this.#falls(1);
		for (const l of this.#leaves) { l.age += dt; l.y += l.falls * dt; }
		this.#leaves = this.#leaves.filter((l) => l.y < l.lands);
		this.#eyes.forEach((_, i) => { this.#open[i] = clamp(this.#open[i]! + (this.#wide(fight, i) - this.#open[i]!) * Math.min(1, dt / LASTS.opens * 3), 0, 1); });
		const now = blows(boss);
		for (const j of this.#jobs) if (!now.includes(j.mark)) j.after += dt;
		this.#jobs = this.#jobs.filter((j) => j.after < PULLS[j.mark.do]);
		for (const mark of now) if (!this.#jobs.some((j) => j.mark === mark)) this.#jobs.push({ mark, after: 0 });
	}
	/** Some leaves come off, from all along what's on the screen. */
	#falls(many: number): void {
		const { looks } = LEAVES, some = looks[Math.min(this.#was, looks.length - 1)]!, { x, width } = this.screen;
		for (let i = 0; i < (this.calm ? many / 4 : many) && this.#leaves.length < LEAVES.most; i++) this.#leaves.push({ what: some[Math.floor(Math.random() * some.length)]!, x: x + Math.random() * width, y: -10 - Math.random() * 30, falls: 34 + Math.random() * 34, swings: 3 + Math.random() * 7, lands: 104 + Math.random() * 66, age: Math.random() * 6 });
	}
	/** How far open an eye is on its way to be. They come open one at a time as it wakes, and go shut the same way when it dies. */
	#wide(fight: Fight, i: number): number {
		const { boss } = fight, n = this.#eyes.length;
		if (!boss || boss.wakes === null) return 0;
		if (this.#dead) return this.#dead / LASTS.dies > i / n * 0.7 ? 0 : 0.5;
		if (this.#wakes) return this.#wakes.beats >= WAKES.eyes + i * WAKES.all / n ? 1 : 0;
		// It's seeing stars. The small ones have shut.
		if (boss.doing === 'slumps') return i < 2 ? 0.55 : i % 2 ? 0.4 : 0;
		return (fight.time + i * 1.37) % 4.1 < 0.14 ? 0 : 1;
	}
	get dying(): boolean { return this.#dead > 0 && this.#dead < LASTS.dies; }
	get gloom(): number { return this.#dusk; }
	/** Its corner, on whole pixels. */
	#corner(time: number, struck: boolean): Spot {
		const gone = clamp(this.#dead / LASTS.dies, 0, 1), thrown = this.calm ? 0 : this.#wakes?.push ?? 0, down = this.#y, jolts = !this.calm && (gone > 0 || struck || (this.#shook > 0 && !down)) ? Math.round(Math.random() * 2 - 1) : 0;
		return { x: Math.round(this.#x - this.#root(0) + jolts + this.#leans * 3), y: Math.round(HANGS - this.#root(1) + down * DROPS + (this.calm || !this.#wakes && down > 0.5 ? 0 : Math.sin(time * 1.8) * 1.4) + (this.#wakes?.bar === 2 ? thrown * WAKES.heaves : thrown * 2) + gone * gone * 96) };
	}

	/** All of it, against the back wall. */
	draw(fight: Fight, _lit: number, struck: boolean): void {
		const { boss, time } = fight, { g } = this;
		if (!boss || this.#dead >= LASTS.dies) return;
		const gone = clamp(this.#dead / LASTS.dies, 0, 1), part = this.#turned / LASTS.turns, shakes = this.#shook && !this.calm ? Math.round(Math.sin(time * 46)) : 0, fades = 1 - clamp(gone * 2 - 1, 0, 1);
		const both = (each: (stage: number) => void) => { if (part < 1) { g.globalAlpha = fades; each(this.#was); } g.globalAlpha = part * fades; each(this.#stage); g.globalAlpha = 1; };
		both((stage) => g.drawImage(this.#paint(this.#name('roof', stage)), shakes, -OVER - Math.round(gone * gone * 70)));
		const at = this.#corner(time, struck);
		// A shadow on the floor, once there's something down there to have one.
		if (this.#y > 0.05) { g.globalAlpha = 0.4 * this.#y * fades; oval(g, this.palette.k!, this.#x, fight.top + 14, 50, 8); g.globalAlpha = 1; }
		// Up in the roof it's inside the walls, and only what's under that can reach out over them.
		g.save();
		g.beginPath();
		g.rect(0, -100, fight.width, 100 + UNDER);
		g.rect(-200, UNDER, fight.width + 400, 300);
		g.clip();
		if (struck) g.filter = 'brightness(1.6)';
		both((stage) => g.drawImage(this.#paint(this.#name(this.#kind, stage)), at.x, at.y));
		g.filter = 'none';
		g.restore();
		g.globalAlpha = fades;
		this.#eyes.forEach((e, i) => this.#eye(at.x + e.x, at.y + e.y, e.r, this.#open[i]!, fight, i));
		if (boss.wakes !== null || boss.id !== null) for (const [name, i, up] of BROWS) {
			const e = this.#eyes[i]!, image = this.#paint(this.#name(name)), cross = blows(boss).some((m) => m.left > 0) ? 3 : 0, high = boss.doing === 'slumps' ? 5 : this.#wakes ? Math.round(this.#wakes.push * -6) : 0;
			g.drawImage(image, at.x + e.x - (image.width >> 1), at.y + e.y - up - (image.height >> 1) + cross - high + (e.r > 12 ? 3 : 4));
		}
		g.globalAlpha = 1;
	}
	/** Round, with a lid that comes down over it, and the light on it. It looks at her, or round and round when it's been hit on the head. */
	#eye(x: number, y: number, r: number, open: number, { boss, time }: Fight, n: number): void {
		if (open < 0.12) return;
		const { g, palette, at } = this, dizzy = boss?.doing === 'slumps' && !this.#dead, a = time * 6 + n, dx = dizzy ? Math.cos(a) : clamp((at.x - x) / 60, -1, 1), dy = dizzy ? Math.sin(a) : clamp((at.y - y) / 60, -1, 1), look = { x: Math.round(dx * r * 0.34), y: Math.round(dy * r * 0.34) }, lid = (1 - open) * 2 * r, iris = Math.max(1.1, r * 0.52);
		for (let j = -r; j <= r; j++) for (let i = -r, from = i, was = ''; i <= r + 1; i++) {
			const d = Math.hypot(i, j), e = Math.hypot(i - look.x, j - look.y), c = i > r || d > r + 0.45 ? '' : j + r < lid - 1 ? (i + j < -r * 0.75 ? 'P' : 'p') : j + r < lid ? 'k' : e <= iris && r > 5 ? (e > iris * 0.62 ? 'L' : 'k') : e <= iris ? 'k' : d > r - 0.8 && i + j > 0 ? 'M' : 'w';
			if (c === was) continue;
			if (was) block(g, palette[was]!, x + from, y + j, i - from, 1);
			from = i; was = c;
		}
		const shine = Math.max(1, r >> 2), big = r > 7 ? 2 : 1;
		if (r > 3 && look.y - shine + r >= lid) block(g, palette.l!, x + look.x - shine, y + look.y - shine, big, big);
	}

	marks(fight: Fight): void { marks(this.g, this.palette, fight, this.calm); }
	/** The arms that have come into the room to hit something. She's always in front of them. */
	arms(fight: Fight): [number, () => void][] {
		return this.#jobs.flatMap((j): [number, () => void][] => {
			const { mark } = j, spots = mark.do === 'strike' ? this.#down(j, mark.stopped ? onto(mark.stopped) : fight.player.covered && mark.left > 0 && Math.hypot(fight.player.x - mark.x, (fight.player.y - mark.y) / FLAT) < mark.reach ? onto(fight.player) : mark) : over(mark, j.after, THICK[0], this.screen, this.#width);
			return spots.length ? [[Math.min(mark.y, fight.player.y - 0.01), () => this.#stroke(spots)]] : [];
		});
	}
	/** One coming down out of the roof, from somewhere between it and where it lands. */
	#down(j: { mark: Blow; after: number }, { x, y }: Spot): Spot[] {
		const from = { x: this.#x + (x - this.#x) * 0.6, y: Math.min(0, this.screen.y) - 20 }, way = Math.sign(x - from.x) || 1, down = (t: number) => from.y + (y - from.y) * t;
		return walk([[from, { x: (from.x + x) / 2, y: down(0.35) }, { x: x - way * 10, y: down(0.7) }, { x: x - way * 6, y: y - 9 }], [{ x: x - way * 6, y: y - 9 }, { x: x - way * 4, y: y + 3 }, { x: x + way * 2, y: y + 1 }, { x: x + way * 15, y: y - 1 }]], landed(j));
	}
	#stroke(spots: Spot[]): void {
		const { x, y, width, height } = this.screen;
		if (this.#ink?.width !== width || this.#ink.height !== height) this.#ink = new Ink(width, height);
		this.#ink.arm(spots.map((s) => ({ x: s.x - x, y: s.y - y })), THICK[1], THICK[0]);
		this.#ink.onto(this.g, x, y, this.#colors);
	}

	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const { boss, width } = fight;
		if (!boss || boss.wakes === null || this.#dead >= LASTS.dies) return [];
		const [far, x, y] = [0, 1, 2].map((i) => note(this.#notes, 'see', 0, i)) as [number, number, number], at = this.#corner(0, false), part = this.#wakes ? clamp(this.#wakes.beats * BEAT / (BEATS * BEAT), 0.2, 1) : 1, holes: [number, number, number][] = [[at.x + x, at.y + y, Math.round(far * part)]];
		if (body(fight)) for (const m of blows(boss)) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]); else for (let i = 0; i < width; i += 34) holes.push([i, m.y, m.deep]);
		return holes;
	}
	/** The leaves on their way down, over everything. */
	glowing(_: Fight): void {
		for (const l of this.#leaves) this.g.drawImage(this.#paint(`leaf-${l.what}`), Math.round(l.x + Math.sin(l.age * 2.4) * l.swings) - 4, Math.round(l.y) - 4);
	}
}
