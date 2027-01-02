import type { Palette } from '../art/grids.ts';
import type { WeaponPart } from '../rules/content.ts';
import { nearest, offFrom } from '../rules/hits.ts';
import { pressure, reaches, spraying } from '../rules/hose.ts';
import { mirrored } from '../rules/powered.ts';
import type { Growth, Happened, Sim } from '../rules/state.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';
import { Washer } from './washer.ts';

// A short hose from her hand to the pressure washer she pulls along, and what comes out of the nozzle. It's fat when there's plenty of water
// in it. The rules only know how much there is and which way it's pointed.

/** How many lengths the hose is in and how long each is. How much more of it is out than there has to be: the rest's wound up in the washer, or there'd be loops of it round her feet. */
const HOSE = { many: 7, each: 5, slack: 1.12 };
/** How wide it is with nothing in it, and how much wider with all it'll hold. How much it hangs down when it's slack. How high up her it starts if there's no hand on it. */
const WIDE = { flat: 1, more: 2 }, HANGS = 26, HELD = 9;
/** How wide the jet is where it leaves the nozzle, and how much wider at the end. How high above the floor it lands. */
const JET = { near: 5, far: 7, lands: 7 };
/** How long it has to be for all of its splash, and how much of that there is with something right up against the nozzle, or there'd be no seeing her for it. */
const SPLASH = { long: 60, least: 0.3 };
/** The nearest it's drawn landing, which is past the end of the nozzle, or it'd go back over her. */
const LANDS = 24;
const splash = (from: { x: number; y: number }, to: { x: number; y: number }): number => Math.max(SPLASH.least, Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) / SPLASH.long));
/** How fast the water in it goes by, and how many bits fly off the end each time it's drawn. */
const RUNS = 260, FLIES = 3;
/** How long a dribble is in the air, and how high it goes. */
const DRIB = { lasts: 0.2, high: 7 };
const BURST = 0.4;
/** When it falls short: how far it arches on the way down, and how far along it breaks up into drops. */
const SHORT = { arch: 12, breaks: 0.62 };
/** The most bits of water there are at once. */
const MOST = 220;

type At = { x: number; y: number };
interface Drop extends At { vx: number; vy: number; left: number; /** How far off the floor it is. */ up: number; big: boolean; white: boolean }
/** Whatever she's holding, if it's water that comes out of it. */
export const jetOf = ({ content, run }: Pick<Sim, 'content' | 'run'>) => content.weapons[run.weapon]?.stop?.find((part): part is Extract<WeaponPart, { do: 'jet' }> => part.do === 'jet');

/**
 * Which way she sprays when the boss is out of reach and there's nothing else to spray, or null. It's only for the look of it: the water falls short,
 * so it does nothing, and the rules know nothing about it. A boss that couldn't be hurt from any nearer isn't too far off, so it's nothing then.
 */
export function fallsShort(s: Sim): number | null {
	const { fight } = s, p = fight.player, part = jetOf(s), id = fight.boss?.id;
	// As the rules have it, she only sprays on her feet, standing still, with water in it.
	if (!part || id == null || fight.over || p.still < 0.05 || p.thrown > 0 || p.dashing > 0 || p.covered || !p.jet?.left || p.jet.on !== undefined) return null;
	const boss = nearest(s, p, Infinity, fight.growth.filter((e) => e.id !== id).map((e) => e.id));
	if (!boss || boss.asleep || mirrored(fight, boss) || offFrom(s, p, boss) - s.content.enemies[boss.kind]!.size < part.range) return null;
	return Math.atan2(boss.y - p.y, boss.x - p.x);
}

export class Hose {
	#line: At[] = [];
	#drops: Drop[] = [];
	#dribs: { from: At; to: At; age: number }[] = [];
	#bursts: { x: number; y: number; reach: number; age: number }[] = [];
	/** Where the jet came out and where it ended when it was last drawn, and whether it fell short of anything. */
	#jet: { from: At; to: At; angle: number; short: boolean } | null = null;
	/** Whether what's coming out is falling short. */
	get short(): boolean { return !!this.#jet?.short; }
	/** What's on the other end of it, if that's what she has. */
	washer: Washer | null = null;
	constructor(private g: Canvas, private palette: Palette, private calm: boolean) {}

	happen(h: Happened, s: Sim, tip: () => At | null): void {
		if (h.type === 'dribble') this.#dribs.push({ from: tip() ?? { x: h.x, y: h.y - 14 }, to: { x: h.toX, y: h.toY }, age: 0 });
		if (h.type === 'burst') { this.#bursts.push({ x: h.x, y: h.y, reach: h.reach, age: 0 }); for (let i = 0; i < 46; i++) this.#fly(h, i / 46 * Math.PI * 2, 150 + Math.random() * 90, 8 + Math.random() * 8); }
		// What was soaked comes off it when it lands.
		if (h.type === 'slam' && s.fight.growth.some((e) => e.id === h.id && e.soaked)) for (let i = 0; i < 18; i++) this.#fly(h, Math.random() * Math.PI * 2, 50 + Math.random() * 80, 4 + Math.random() * 10);
	}
	#fly({ x, y }: At, way: number, fast: number, up: number): void { if (this.#drops.length < MOST) this.#drops.push({ x, y, vx: Math.cos(way) * fast, vy: Math.sin(way) * fast * 0.6, up, left: 0.25 + Math.random() * 0.25, big: Math.random() < 0.4, white: Math.random() < 0.4 }); }

	step(s: Sim, dt: number, tip: () => At | null, /** Where her hand is on it, from the spot she stands on. */ grip: () => At | null, /** Somewhere it can't go, or null if she's off somewhere with it. */ keeps: ((at: At) => void) | null = () => {}): void {
		const { fight } = s, p = fight.player, part = jetOf(s);
		for (const d of this.#drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.94; d.vy *= 0.94; d.up = Math.max(0, d.up - 34 * dt); d.left -= dt; }
		this.#drops = this.#drops.filter((d) => d.left > 0);
		for (const b of this.#bursts) b.age += dt;
		this.#bursts = this.#bursts.filter((b) => b.age < BURST);
		for (const d of this.#dribs) { d.age += dt; if (d.age >= DRIB.lasts) for (let i = 0; i < 4; i++) this.#fly(d.to, Math.random() * Math.PI * 2, 40, 3); }
		this.#dribs = this.#dribs.filter((d) => d.age < DRIB.lasts);
		this.#jet = null;
		if (!part || !keeps) { this.#line = []; this.washer = null; return; }
		this.washer ??= new Washer();
		this.#tow(s, this.washer, { x: p.x + (grip()?.x ?? 0), y: p.y - 1 }, dt, keeps);
		const wet = spraying(fight), short = wet ? null : fallsShort(s);
		if (!wet && short === null) return;
		const angle = short ?? p.jet!.angle, far = Math.max(LANDS, reaches(s, p, angle, part.range)), from = tip() ?? { x: p.x, y: p.y - 14 }, to = { x: p.x + Math.cos(angle) * far, y: p.y + Math.sin(angle) * far };
		this.#jet = { from, to, angle, short: !wet };
		// Back off whatever it lands on, and out to the sides.
		if (Math.random() < (this.calm ? 0.3 : 1) * splash(p, to) ** 2) for (let i = 0; i < FLIES; i++) this.#fly({ x: to.x, y: to.y }, angle + Math.PI + (Math.random() - 0.5) * 3.6, 40 + Math.random() * 110, 3 + Math.random() * 12);
		if (wet) for (const e of fight.growth) if (e.soaked === part.soaks && Math.random() < 0.35) this.#fly({ x: e.x, y: e.y }, angle + (Math.random() - 0.5) * 2.6, 60 + Math.random() * 80, 4 + Math.random() * 10);
	}
	/** The washer goes where the hose pulls it, and each length of the hose goes where the ones beside it do. Both its ends are held. */
	#tow(s: Sim, washer: Washer, hand: At, dt: number, keeps: (at: At) => void): void {
		const { many, each: long, slack } = HOSE, all = this.#line, last = many - 1;
		washer.step(s, long * last, dt);
		keeps(washer.at!);
		const { nose } = washer, each = Math.max(2, Math.hypot(nose.x - hand.x, nose.y - hand.y) / last * slack);
		if (!all[0] || Math.hypot(all[0].x - hand.x, all[0].y - hand.y) > 60) { this.#line = Array.from({ length: many }, (_, i) => ({ x: hand.x + (nose.x - hand.x) * i / last, y: hand.y + (nose.y - hand.y) * i / last })); return; }
		const pulls = (a: At, b: At) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > each) { b.x = a.x + dx / d * each; b.y = a.y + dy / d * each; } };
		for (let k = 0; k < 4; k++) {
			Object.assign(all[last]!, nose);
			for (let i = last; i > 0; i--) pulls(all[i]!, all[i - 1]!);
			Object.assign(all[0], hand);
			for (let i = 1; i <= last; i++) pulls(all[i - 1]!, all[i]!);
		}
		Object.assign(all[last]!, nose);
		// It comes down with a bump, and some of what's in it comes out.
		if (washer.landed) for (let i = 0; i < 5; i++) this.#fly(washer.at!, Math.random() * Math.PI * 2, 30 + Math.random() * 30, 14 + Math.random() * 6);
	}

	/** The hose. It hangs down to the floor between her hand and the washer, and straightens out as it's pulled. */
	draw(s: Sim, grip: At | null): void {
		const { washer } = this, all = this.#line, has = pressure(s.fight.player), on = !!this.#jet || has >= 0.995;
		if (!washer?.at || all.length < 2) return;
		const a = all[0]!, b = washer.nose, tight = Math.min(1, Math.hypot(a.x - b.x, a.y - b.y) / (HOSE.each * (all.length - 1))), from = -(grip?.y ?? -HELD), hangs = 2 + (1 - tight) * HANGS;
		// With water going through it, it won't keep still.
		this.#lay(all.map(({ x, y }, i) => { const t = i / (all.length - 1); return { x, y: y - Math.max(1, from + (b.up - from) * t - Math.sin(t * Math.PI) * hangs) + (this.calm || !on ? 0 : Math.sin(s.fight.time * 38 - i * 1.4) * 0.7) }; }), has);
	}
	/** Along these, by how full it is. */
	#lay(at: At[], has: number): void {
		const { g, palette } = this, wide = WIDE.flat + Math.round(has * WIDE.more);
		for (const [color, w, down] of [[palette.k!, wide + 2, 0], [palette[has > 0.5 ? 's' : 'S']!, wide, 0], ...(wide > 2 ? [[palette.w!, 1, -1] as const] : [])] as const) for (let i = 1; i < at.length; i++) line(at[i - 1]!.x, at[i - 1]!.y, at[i]!.x, at[i]!.y, (x, y) => block(g, color, x - Math.floor(w / 2), y - Math.floor(w / 2) + down, w, w));
	}
	/** Straight from one place to another, with nothing slack in it. */
	taut(from: At, to: At, has: number): void { this.#lay([from, to], has); }

	/** Everything that's in the air. */
	air(s: Sim): void {
		const { g, palette } = this, { time } = s.fight;
		for (const { from, to, age } of this.#dribs) for (let k = 0; k < 6; k++) { const t = age / DRIB.lasts - k * 0.06; if (t > 0) block(g, palette[k ? 'T' : 'w']!, from.x + (to.x - from.x) * t, from.y + (to.y - 5 - from.y) * t - Math.sin(t * Math.PI) * DRIB.high, k > 3 ? 1 : 2, k > 3 ? 1 : 2); }
		if (this.#jet) this.#jet.short ? this.#falls(this.#jet, time) : this.#stream(this.#jet, time);
		for (const { x, y, reach, age } of this.#bursts) {
			const far = reach * (1 - (1 - age / BURST) ** 2);
			g.globalAlpha = 1 - age / BURST * 0.6;
			for (const [color, by] of [[palette.t!, -5], [palette.T!, -3], ['#ffffff', 0], [palette.T!, 1]] as const) ring(g, color, x, y - 4, Math.max(1, far + by), Math.max(1, (far + by) * 0.6));
			g.globalAlpha = 1;
		}
		for (const d of this.#drops) block(g, d.white ? '#ffffff' : palette.T!, d.x, d.y - d.up, d.big ? 2 : 1, d.big ? 2 : 1);
	}
	/** The jet: foam down both sides and a white core, wider the farther it gets, and a lot of it where it lands. Each step's 2 long, or one that's nearly straight up and down has gaps in it. */
	#stream({ from, to }: { from: At; to: At }, time: number): void {
		const { g, palette } = this, end = { x: to.x, y: to.y - JET.lands }, dx = end.x - from.x, dy = end.y - from.y, long = Math.max(1, Math.hypot(dx, dy)), nx = -dy / long, ny = dx / long, now = this.calm ? 0 : time;
		for (const [color, less] of [[palette.t!, -1], [palette.T!, 0.6], ['#ffffff', 2.2]] as const) for (let at = 0; at < long; at++) {
			const far = at / long, sag = Math.sin(far * Math.PI) * -4, sways = Math.sin(at * 0.09 - now * 34) * far * 1.6, ruffles = Math.sin(at * 0.7 - now * RUNS * 0.4) * 0.8 + Math.sin(at * 0.31 - now * 61) * 0.8, half = (JET.near + JET.far * far) / 2 - less + (less < 1 ? ruffles : 0);
			if (half <= 0.2) continue;
			const x = from.x + dx * far + nx * sways, y = from.y + dy * far + ny * sways + sag, h = Math.max(1, Math.round(half * 2));
			block(g, color, x - (Math.abs(ny) < 0.5 ? h / 2 : 0), y - (Math.abs(ny) < 0.5 ? 0 : h / 2), Math.abs(ny) < 0.5 ? h : 2, Math.abs(ny) < 0.5 ? 2 : h);
		}
		// Gaps going by in the core, or it looks like a pole.
		for (let at = (now * RUNS) % 17; at < long; at += 17) { const far = at / long; block(g, palette.T!, from.x + dx * far, from.y + dy * far - Math.sin(far * Math.PI) * 4, 3, 1); }
		const beats = this.calm ? 0 : Math.floor(time * 20) % 3, much = splash(from, end);
		g.globalAlpha = 0.55;
		oval(g, palette.T!, end.x, end.y + 5, (13 + beats * 2) * much, (5 + beats) * much);
		g.globalAlpha = 1;
		const bits = Math.round(9 * much);
		for (let i = 0; i < bits; i++) { const a = i / bits * Math.PI * 2 + now * 9, r = (5 + ((i * 7 + beats * 3) % 5)) * much; block(g, i % 3 ? '#ffffff' : palette.T!, end.x + Math.cos(a) * r - 1, end.y + Math.sin(a) * r * 0.8 - 1, 3, 3); }
		oval(g, '#ffffff', end.x, end.y, (5 + beats) * much, 4 * much);
	}

	/** The same water with nothing to reach: it arches over and comes down on the floor, breaking up as it goes, and splashes there. */
	#falls({ from, to }: { from: At; to: At }, time: number): void {
		const { g, palette } = this, dx = to.x - from.x, dy = to.y - from.y, long = Math.max(1, Math.hypot(dx, dy)), now = this.calm ? 0 : time;
		/** Where it is this far along. It leaves at the height of the nozzle and ends on the floor. */
		const at = (t: number) => ({ x: from.x + dx * t, y: from.y + dy * t + (to.y - from.y - dy) * t * t - Math.sin(t * Math.PI) * SHORT.arch });
		for (const [color, less] of [[palette.t!, -1], [palette.T!, 0.6], ['#ffffff', 2.2]] as const) for (let d = 0; d < long; d++) {
			const t = d / long, half = JET.near / 2 * (1 - t * 0.5) - less * (1 - t * 0.4);
			// Past here it's in pieces, going down.
			if (half <= 0.2 || (t > SHORT.breaks && (d - now * RUNS * 0.3 + 1e4) % 9 > 9 * (1.35 - t))) continue;
			const { x, y } = at(t), h = Math.max(1, Math.round(half * 2));
			block(g, color, x - 1, y - h / 2, 2, h);
		}
		const beats = this.calm ? 0 : (now * 3) % 1;
		g.globalAlpha = 0.5;
		oval(g, palette.T!, to.x, to.y, 11, 4);
		g.globalAlpha = 1 - beats * 0.7;
		ring(g, palette.T!, to.x, to.y, 8 + beats * 9, 3 + beats * 4);
		g.globalAlpha = 1;
		for (let i = 0; i < 7; i++) { const t = (now * 2.6 + i / 7) % 1, side = (i - 3) / 3; block(g, i % 3 ? palette.T! : '#ffffff', to.x + side * (4 + t * 9) - 1, to.y - Math.sin(t * Math.PI) * (6 + (i % 3) * 3) - 1, 2, 2); }
	}

	/** Drips off whatever's still soaked, and a wet patch under it. Shocks hurt it more, so it has to show. */
	soaked(e: Growth, x: number, y: number, size: number, tall: number, time: number): void {
		const { g, palette } = this;
		if (!e.soaked || e.asleep) return;
		for (let k = 0; k < 4; k++) { const t = this.calm ? k / 4 : (time * 1.7 + k * 0.29 + e.id * 0.13) % 1, at = ((k * 5 + e.id * 3) % 7) / 6 - 0.5; block(g, palette[k % 2 ? 'T' : 'w']!, x + at * size * 2.2, y - tall * 0.75 + t * tall * 0.75, 1, 2); }
	}
	/** The jet's bright enough to see by. */
	lights(): [number, number, number][] { const j = this.#jet; return j ? [[(j.from.x + j.to.x) / 2, (j.from.y + j.to.y) / 2, 44], [j.to.x, j.to.y - JET.lands, 40]] : []; }
}
