import { type Arm, armsOf, skin } from '../art/arms.ts';
import { note, type Notes, type Palette } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { awake, body, FLAT } from '../rules/boss.ts';
import { clamp } from '../rules/hits.ts';
import type { Boss, Fight, Mark } from '../rules/state.ts';
import type { Blaze } from './fire.ts';
import { Ink, type Pose, reach, STILL, THIN, walk, type Window } from './arms.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';
import { type Dress, picture } from './rooms.ts';
import { ROOM } from './view.ts';
import { BEAT, BEATS, type Waking, waking } from './waking.ts';

// The big one at the end of a place. It's a drawing from the room's own folder, whose notes say where its eyes are and where its arms go. Its arms are
// drawn here, and each blow is one of them: it draws back, goes off the screen and comes in again. The marks on the floor are exactly what gets hit.
// The owner approved the arms and the marks on Dec 29, 2026.

/** How long each eye takes to open, how long before it lands an arm is on its way down, and how long it takes to die. */
const LASTS = { opens: 0.25, falls: 0.16, dies: 1.1, peeks: 0.9 };
/**
 * Waking, in beats: how dark it is after each of the first few, and when each eye opens. The lights come back once it's up. From when it has a name there's a
 * little light round it, more on every beat, up to this much of what it has later. It heaves itself this far up on the last beat, and its arms draw back.
 */
const WAKES = { dark: [0.3, 0.48, 0.8, 1], fades: 0.1, eyes: [4, 5, 6], shows: 4, light: [0.25, 0.8], heaves: 6, draws: 1.6 };
/** The spots a note lists, a column and a row for each. */
const eyesOf = (notes: Notes, name = 'eyes'): [number, number][] => Array.from({ length: (notes[name]?.length ?? 0) >> 1 }, (_, i) => [note(notes, name, 0, i * 2), note(notes, name, 0, i * 2 + 1)]);

type Spot = { x: number; y: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t, straight = (a: Spot, b: Spot): [Spot, Spot, Spot, Spot] => [a, a, b, b];
/** An arm and what it's hitting, and for how long that's been over with. */
export type Blow = Extract<Mark, { do: 'strike' | 'sweep' }>;
interface Job { mark: Blow; arm: number; after: number }
/** What it does with an arm. Fire's drawn in fire.ts. */
export const blows = (boss: Boss | null): Blow[] => (boss?.marks ?? []).filter((m): m is Blow => m.do === 'strike' || m.do === 'sweep');
/** How long an arm lies where it landed, and how long each takes to go back where it came from. */
export const PULLS = { lies: 0.1, strike: 0.4, sweep: 0.35 };
/** How much of an arm that's coming down is in the room, from 0 to 1. */
export function landed({ mark: { left }, after }: Pick<Job, 'mark' | 'after'>): number {
	const falls = left < LASTS.falls ? (1 - Math.max(0, left) / LASTS.falls) ** 1.6 : 0;
	return falls * (1 - clamp((after - Math.min(0, left) - PULLS.lies) / PULLS.strike, 0, 1) ** 1.4);
}

/** Which of its arms does it: one that goes off the right edge and is free, and out of those the nearest. With too few, one does two things. `x` is its left side, and `busy` is the arms that are doing something. */
export function armFor(mark: Blow, arms: Arm[], x: number, busy: number[]): number {
	const off = mark.do === 'strike' ? 'top' : mark.speed > 0 ? 'left' : 'right', cost = arms.map(({ off: edge, at }, i) => (busy.includes(i) ? 1e4 : 0) + (edge === off ? 0 : 1e5) + (mark.do === 'strike' ? Math.abs(x + at - mark.x) : 0));
	return cost.indexOf(Math.min(...cost));
}

/** How far down a sweep is marked. There's more floor on screen than she can stand on, so the lowest one is marked right off the bottom, or it'd look as if there were a way under it. */
export const under = ({ y, deep }: Extract<Mark, { do: 'sweep' }>, bottom: number): number => (y + deep / 2 >= bottom ? ROOM + 60 : y + deep / 2);

/**
 * What's about to be hit, on the floor. It fills as the moment comes, and goes white when it's too late to change your mind. `floor` is where the floor stops
 * being drawn, if it does. Where a lot goes on at once, `busy`, what's already coming across is what she's looking at, so its lane goes faint and says no more.
 */
export function marks(g: Canvas, palette: Palette, { boss, width, bottom, time }: Fight, calm: boolean, { floor = Infinity, busy = false }: { floor?: number; busy?: boolean } = {}): void {
	for (const m of blows(boss)) {
		const part = clamp(1 - m.left / m.of, 0, 1), now = m.left < 0.2, color = now ? '#ffffff' : palette.a!;
		if (m.do === 'strike') {
			if (m.left <= 0) continue;
			g.globalAlpha = 0.3;
			oval(g, palette.o!, m.x, m.y, m.reach, m.reach * FLAT);
			g.globalAlpha = 0.55;
			oval(g, palette.a!, m.x, m.y, m.reach * part, m.reach * FLAT * part);
			g.globalAlpha = 1;
			for (const more of [0, 1]) ring(g, color, m.x, m.y, m.reach - more, m.reach * FLAT - more);
			continue;
		}
		const way = Math.sign(m.speed), top = m.y - m.deep / 2, end = Math.min(floor, under(m, bottom)), faint = busy && m.left <= 0, from = m.left > 0 ? 0 : way > 0 ? m.x : 0, to = m.left > 0 ? width : way > 0 ? width : m.x;
		g.globalAlpha = faint ? 0.16 : 0.22 + part * 0.16;
		block(g, palette.o!, from, top, to - from, end - top);
		g.globalAlpha = 1;
		for (const y of [top, end - 1]) block(g, color, from, y, to - from, 1);
		if (faint) continue;
		// Which way it's coming.
		const off = calm ? 0 : Math.floor(time * 90) % 40;
		for (let x = (way > 0 ? off : 40 - off) - 40; x < width; x += 40) if (x > from && x < to) for (let i = 0; i < 5; i++) for (const up of [-1, 1]) block(g, color, x - way * i * 2, m.y + up * i * 2, 2, 2);
	}
}
/** One lying along the floor. Its end is hooked across the whole of what's marked, and that's what hits. */
export function over(m: Extract<Mark, { do: 'sweep' }>, after: number, thick: number, screen: Window, room: number): Spot[] {
	if (m.left > 0) return [];
	const way = Math.sign(m.speed), { x, width } = screen, start = way > 0 ? Math.min(0, x) - 30 : Math.max(room, x + width) + 30, r = thick / 2 + 1, back = m.y - m.deep / 2 + r, near = m.y + m.deep / 2 - r;
	// On the way back it's only the end of an arm, and it hits nothing.
	if (after) return walk([straight({ x: start, y: back }, { x: mix(m.x, start, (after / PULLS.sweep) ** 1.5), y: back })]);
	const neck = { x: m.x - way * 26, y: back }, turn = { x: m.x, y: m.y };
	return walk([straight({ x: start, y: back }, neck), [neck, { x: m.x - way * 10, y: back }, { x: m.x, y: back + 2 }, turn], [turn, { x: m.x, y: near - 2 }, { x: m.x - way * 6, y: near }, { x: m.x - way * 15, y: near }]]);
}

/** How far the lights have gone out, from 0 to 1. Some go on each beat as one wakes, and then they come back all at once. */
export function gloomOf(wakes: Waking | null): number {
	if (!wakes) return 0;
	const { beats } = wakes, { dark, fades } = WAKES, at = Math.min(dark.length - 1, Math.floor(beats));
	return mix(dark[at - 1] ?? 0, dark[at]!, clamp((beats - at) * BEAT / fades, 0, 1));
}

export class Looming {
	readonly #dim: HTMLCanvasElement; readonly #bright: HTMLCanvasElement;
	readonly #at: NonNullable<Dress['boss']>; readonly #notes: Notes; readonly #eyes: [number, number][];
	readonly #arms: Arm[]; readonly #colors: string[]; readonly #ranks: number[]; /** The ones off the sides are behind the rest. */ readonly #order: number[]; readonly #room: number; #poses: Pose[]; #jobs: Job[] = []; #ink: Ink | null = null;
	/** How far along it is, on its way up, and where that's thrown it. */
	#wakes: Waking | null = null; #off = { x: 0, y: 0 };
	/** Whether it's up, how long it's been dead, and how much longer it's peeking, which it does when a nest goes. */
	#ready = false; #dead = 0; #peeks = 0; #nests = 0;
	constructor(private g: Canvas, private palette: Palette, { sheet, shades, boss, layout }: Dress, private calm: boolean, /** What it sets on fire. */ private fire: Blaze | null = null) {
		this.#at = boss!;
		const { rows, notes } = sheet[this.#at.draw]!, paint = (bright: boolean) => picture(compose(sheet, { width: rows[0]!.length, floor: [], bays: [[this.#at.draw]], light: { bright } }, palette, shades, false, rows.length, rows.length))[0];
		this.#notes = notes;
		this.#eyes = eyesOf(notes);
		this.#colors = skin(notes).map((c) => palette[c]!);
		this.#room = layout.width;
		this.#arms = armsOf(notes);
		this.#order = this.#arms.map((_, i) => i).sort((a, b) => Number(this.#arms[a]!.off === 'top') - Number(this.#arms[b]!.off === 'top'));
		this.#poses = this.#arms.map(() => ({ ...STILL }));
		this.#ranks = this.#arms.map((a, i) => this.#arms.filter((b, k) => k !== i && b.off === a.off && Math.sign(b.at - b.x) === Math.sign(a.at - a.x) && Math.abs(b.at - b.x) < Math.abs(a.at - a.x)).length);
		this.#dim = paint(false);
		this.#bright = paint(true);
	}

	step(fight: Fight, dt: number): void {
		const nests = fight.growth.filter((e) => e.nest).length;
		this.#wakes = waking(fight.boss);
		if (fight.boss?.id != null) this.#ready = true;
		if (nests && nests < this.#nests) this.#peeks = LASTS.peeks;
		this.#nests = nests;
		this.#peeks -= dt;
		if (fight.over === 'cleared') this.#dead += dt;
		this.#reach(fight, dt);
		this.fire?.step(fight, dt);
	}
	/** Gives each new mark an arm of its own, and moves every arm toward what it's doing. */
	#reach({ boss }: Fight, dt: number): void {
		const marks = blows(boss);
		for (const j of this.#jobs) if (!marks.includes(j.mark)) j.after += dt;
		this.#jobs = this.#jobs.filter((j) => j.after < PULLS[j.mark.do]);
		for (const mark of marks) if (!this.#jobs.some((j) => j.mark === mark)) this.#jobs.push({ mark, arm: armFor(mark, this.#arms, this.#at.x, this.#jobs.map((j) => j.arm)), after: 0 });
		this.#poses.forEach((pose, i) => {
			const j = this.#jobs.findLast((o) => o.arm === i), left = j && !j.after ? j.mark.left : -1, on = !!j && (j.mark.do === 'sweep' ? left <= 0 : landed(j) > 0);
			const go = (now: number, to: number, fast: number) => now + (to - now) * Math.min(1, dt * fast);
			if (j) pose.aim = { x: j.mark.do === 'strike' ? j.mark.x : 0, y: j.mark.y };
			pose.flung = go(pose.flung, on ? 1 : 0, on ? 22 : 7);
			const thrown = this.calm ? 0 : Math.min(0.8, (this.#wakes?.push ?? 0) * WAKES.draws);
			pose.back = go(pose.back, left > 0 && !on ? 1 : thrown, left > 0 ? 6 : thrown ? 30 : 9);
			pose.hang = go(pose.hang, boss?.doing === 'slumps' || this.#dead ? 1 : 0, this.#dead ? 12 : 7);
		});
	}
	/** Still going down, so the lights aren't up yet. */
	get dying(): boolean { return this.#dead > 0 && this.#dead < LASTS.dies; }
	get glow(): number { return this.fire?.glow ?? 0; }

	/** How dark that makes it. */
	get gloom(): number { return gloomOf(this.#wakes); }
	/** How far along it is from when it has a name to when it's up. */
	get #part(): number { return this.#wakes ? clamp((this.#wakes.beats - WAKES.shows) / (BEATS - WAKES.shows), 0, 1) : 0; }

	/** Behind everything else in the room. `lit` is how far the lights have come up. `struck` is whether something has just hit it. */
	draw(fight: Fight, lit: number, struck: boolean): void {
		if (this.fire) { this.fire.screen = this.screen; this.fire.draw(fight); }
		const { boss, over, time } = fight;
		if (!boss || lit >= 1) return;
		const { g, screen } = this, { x, y } = this.#at, gone = over === 'cleared' ? clamp(this.#dead / LASTS.dies, 0, 1) : 0, thrown = this.calm ? 0 : this.#wakes?.push ?? 0, shakes = !this.calm && (gone > 0 || boss.doing === 'drinks');
		const left = x + (shakes ? Math.round(Math.random() * 2 - 1) : 0), top = y + Math.round(gone * gone * 60) + (this.calm || boss.wakes === null || boss.doing === 'slumps' ? 0 : Math.round(Math.sin(time * 1.8) * 0.8)) + (boss.doing === 'slumps' ? 2 : 0) + Math.round(Math.max(...this.#poses.map((p) => p.back * 2 - p.flung * 3))) - Math.round(thrown * WAKES.heaves);
		// Its arms are behind it. When it goes, the ones off the sides slide away, and the rest are dragged down after it.
		const still = this.calm || boss.wakes === null;
		for (const i of this.#order) {
			const arm = this.#arms[i]!, pose = this.#poses[i]!, up = arm.off === 'top', sway = still ? 0 : Math.sin(time * 1.3 + i * 1.7) * 2 * (1 - pose.back) + (pose.back > 0.85 ? Math.round(Math.random() * 2 - 1) : 0), thick = arm.thick * (1 + pose.back * 0.2);
			const all = walk([reach(arm, { x: left, y: up ? top : y }, this.#room, screen, pose, sway, this.#ranks[i])], up ? 1 - (gone / 0.85) ** 1.2 : 1);
			if (up || !gone) this.#stroke(all, thick, arm.thick * THIN, up && pose.hang > 0.1 ? 9 : 0); else this.#stroke(all.slice(Math.round(all.length * gone ** 1.5)).reverse(), arm.thick * THIN, thick, 9);
		}
		if (gone) this.#ink!.cut(x - 4 - screen.x, y + note(this.#notes, 'foot', this.#dim.height) - screen.y, this.#dim.width + 8, screen.height);
		g.globalAlpha = 1 - lit;
		this.#print();
		g.save();
		g.beginPath();
		g.rect(x - 4, -60, this.#dim.width + 8, 60 + y + note(this.#notes, 'foot', this.#dim.height));
		g.clip();
		g.globalAlpha = 1 - lit;
		g.drawImage(this.#dim, left, top);
		// It lights up as it wakes, and goes white when it's hit.
		const glows = gone ? 1 - gone : !this.#ready ? this.#part * 0.5 + thrown * 0.4 : (boss.doing === 'slumps' ? 0.35 : boss.doing === 'drinks' || boss.doing === 'feeds' ? 1 : 0.65);
		g.globalAlpha = (1 - lit) * (struck ? 1 : glows);
		if (g.globalAlpha) g.drawImage(this.#bright, left, top);
		g.globalAlpha = 1 - lit;
		g.restore();
		// What it's drinking runs down the arms that are up there.
		if (boss.doing === 'feeds' && !this.calm) this.#arms.forEach((arm, i) => { if (arm.off === 'top') this.#spark(walk([reach(arm, { x: left, y: top }, this.#room, screen, this.#poses[i])])); });
		// To light a fire, it sends current up them into whatever's left of the cables.
		const lights = !this.calm && boss.marks.some((m) => m.do === 'fire' && m.left > 0) ? this.#arms.filter((arm) => arm.off === 'top') : [], live = lights[Math.floor(time * 6) % Math.max(1, lights.length)];
		if (live && time * 6 % 1 < 0.6) this.#spark(walk([reach(live, { x: left, y: top }, this.#room, screen, this.#poses[this.#arms.indexOf(live)])]));
		this.#off = { x: left - x, y: top - y };
		this.eyes(boss, gone, time);
	}
	/** Its eyes, which are the first there is to see of it in the dark. */
	eyes(boss: Boss, gone = 0, time = 0): void {
		const { x, y } = this.#at, { x: offX, y: offY } = this.#off, eyes = this.#eyes, n = eyes.length;
		if (this.#dead >= LASTS.dies) return;
		eyes.forEach(([ex, ey], i) => {
			const wide = !awake({ boss } as Fight) ? (i === 0 ? clamp(Math.min(this.#peeks, LASTS.peeks - this.#peeks) / 0.15, 0, 0.6) : 0) : this.#wakes ? clamp((this.#wakes.beats - (WAKES.eyes[i] ?? WAKES.eyes.at(-1)!)) * BEAT / LASTS.opens, 0, 1) : 1;
			this.#eye(boss, x + offX + ex, y + offY + ey, gone > (i + 1) / (n + 1) ? 0 : wide, time);
		});
	}
	#spark(way: Spot[]): void {
		const { g, palette } = this, some = way.filter((_, i) => i % 7 === 0).map(({ x, y }) => ({ x: x + (Math.random() - 0.5) * 9, y }));
		for (const [color, wide] of [[palette.T!, 3], ['#ffffff', 1]] as const) { g.fillStyle = color; some.slice(1).forEach((to, i) => line(some[i]!.x, some[i]!.y, to.x, to.y, (px, py) => g.fillRect(px - (wide >> 1), py, wide, 1))); }
	}
	/** They stay open while an arm of its own is still crossing the room, since that still hits. */
	#eye(boss: Boss, x: number, y: number, open: number, time: number): void {
		if (!open) return;
		const { g, palette } = this, tired = boss.doing === 'slumps' && !blows(boss).length, cross = boss.doing === 'turn' || boss.doing === 'drinks', down = (tired ? 1.4 : 4) * open;
		oval(g, palette.k!, x, y, 6, down + 1);
		oval(g, palette[cross ? 'w' : 'y']!, x, y, 5, down);
		if (tired) return;
		const { at } = this, dx = clamp((at.x - x) / 40, -2, 2), dy = boss.doing === 'feeds' ? -2 : clamp((at.y - y) / 50, -1, 2);
		oval(g, palette[cross && !this.calm && Math.floor(time * 10) % 2 ? 'o' : 'k']!, x + dx, y + dy, 2, Math.min(2, down));
	}
	/** Where she is, for its eyes, and what's on screen. */
	at = { x: 0, y: 0 }; screen: Window = { x: 0, y: 0, width: 1, height: 1 };

	marks(fight: Fight): void { marks(this.g, this.palette, fight, this.calm); }
	/** The arms that have come back into the room to hit something, each with how far down the floor it lies. She's always in front of them, so she's never lost behind one. */
	arms({ player }: Fight): [number, () => void][] {
		return this.#jobs.flatMap((j): [number, () => void][] => {
			const { thick } = this.#arms[j.arm]!, spots = j.mark.do === 'strike' ? this.#down(j, j.mark) : over(j.mark, j.after, thick, this.screen, this.#room);
			return spots.length ? [[Math.min(j.mark.y, player.y - 0.01), () => { this.#stroke(spots, thick * THIN, thick); this.#print(); }]] : [];
		});
	}
	/** One coming down: from where it left the screen, over the top and onto the mark, where the end of it lies on the floor. */
	#down(j: Job, { x, y }: Mark): Spot[] {
		const arm = this.#arms[j.arm]!, exit = this.#at.x + arm.at, from = { x: arm.off === 'top' ? mix(exit, x, 0.6) : x - 40, y: Math.min(0, this.screen.y) - 20 }, way = Math.sign(x - from.x) || 1, down = (t: number) => mix(from.y, y, t);
		return walk([[from, { x: mix(from.x, x, 0.5), y: down(0.35) }, { x: x - way * 10, y: down(0.7) }, { x: x - way * 6, y: y - 9 }], [{ x: x - way * 6, y: y - 9 }, { x: x - way * 4, y: y + 3 }, { x: x + way * 2, y: y + 1 }, { x: x + way * 15, y: y - 1 }]], landed(j));
	}
	/** Draws an arm where it is in the room. */
	#stroke(spots: Spot[], thick: number, thin: number, tip = 0): void {
		const { x, y, width, height } = this.screen;
		if (this.#ink?.width !== width || this.#ink.height !== height) this.#ink = new Ink(width, height);
		this.#ink.arm(spots.map((s) => ({ x: s.x - x, y: s.y - y })), thick, thin, tip);
	}
	#print(): void { this.#ink?.onto(this.g, this.screen.x, this.screen.y, this.#colors); }

	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const { boss, width } = fight;
		const [far, x, y] = [0, 1, 2].map((i) => note(this.#notes, 'see', 0, i)) as [number, number, number], { light: [least, most] } = WAKES;
		if (boss && this.#wakes && this.#part) return [[this.#at.x + x, this.#at.y + y, Math.round(far * (mix(least!, most!, this.#part) + (this.calm ? 0 : this.#wakes.push * 0.2)))]];
		if (!boss || !this.#ready) return [];
		const holes: [number, number, number][] = [];
		if (body(fight)) holes.push([this.#at.x + x, this.#at.y + y, boss.doing === 'slumps' ? Math.round(far * 5 / 7) : far]);
		for (const m of blows(boss)) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]); else for (let i = 0; i < width; i += 34) holes.push([i, m.y, m.deep]);
		for (const j of this.#jobs) if (j.mark.do === 'strike') this.#down(j, j.mark).forEach(({ x, y }, i) => { if (i % 10 === 0) holes.push([x, y, 15]); });
		return holes;
	}
}
