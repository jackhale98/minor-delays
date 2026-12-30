import type { Palette } from '../art/grids.ts';
import type { WeaponPart } from '../rules/content.ts';
import { pressure, reaches, spraying } from '../rules/hose.ts';
import type { Growth, Happened, Sim } from '../rules/state.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';

// A fire hose, and what comes out of it. A length of it trails behind her on the floor, joined to nothing. It's flat until there's water in
// it, fat once there's plenty, and then it leaks at the joints. The rules only know how much there is and which way it's pointed.

/** How many lengths the hose is in, how long each is, and which of them have a joint. */
const HOSE = { many: 17, each: 5, joint: 5 };
/** How wide it is with nothing in it, and how much wider with all it'll hold. How high up her it starts, and how far behind. */
const WIDE = { flat: 2, more: 3 }, HELD = { up: 9, back: 5 };
/** How wide the jet is where it leaves the nozzle, and how much wider at the end. How high above the floor it lands. */
const JET = { near: 5, far: 7, lands: 7 };
/** How fast the water in it goes by, and how many bits fly off the end each time it's drawn. */
const RUNS = 260, FLIES = 3;
/** How long a dribble is in the air, and how high it goes. */
const DRIB = { lasts: 0.2, high: 7 };
const BURST = 0.4;
/** The most bits of water there are at once. */
const MOST = 220;

type At = { x: number; y: number };
interface Drop extends At { vx: number; vy: number; left: number; /** How far off the floor it is. */ up: number; big: boolean; white: boolean }
/** Whatever she's holding, if it's water that comes out of it. */
export const jetOf = ({ content, run }: Pick<Sim, 'content' | 'run'>) => content.weapons[run.weapon]?.stop.find((part): part is Extract<WeaponPart, { do: 'jet' }> => part.do === 'jet');

export class Hose {
	#line: At[] = [];
	#drops: Drop[] = [];
	#dribs: { from: At; to: At; age: number }[] = [];
	#bursts: { x: number; y: number; reach: number; age: number }[] = [];
	/** Where the jet came out and where it ended when it was last drawn. */
	#jet: { from: At; to: At; angle: number } | null = null;
	constructor(private g: Canvas, private palette: Palette, private calm: boolean) {}

	happen(h: Happened, s: Sim, tip: () => At | null): void {
		if (h.type === 'dribble') this.#dribs.push({ from: tip() ?? { x: h.x, y: h.y - 14 }, to: { x: h.toX, y: h.toY }, age: 0 });
		if (h.type === 'burst') { this.#bursts.push({ x: h.x, y: h.y, reach: h.reach, age: 0 }); for (let i = 0; i < 46; i++) this.#fly(h, i / 46 * Math.PI * 2, 150 + Math.random() * 90, 8 + Math.random() * 8); }
		// What was soaked comes off it when it lands.
		if (h.type === 'slam' && s.fight.growth.some((e) => e.id === h.id && e.soaked)) for (let i = 0; i < 18; i++) this.#fly(h, Math.random() * Math.PI * 2, 50 + Math.random() * 80, 4 + Math.random() * 10);
	}
	#fly({ x, y }: At, way: number, fast: number, up: number): void { if (this.#drops.length < MOST) this.#drops.push({ x, y, vx: Math.cos(way) * fast, vy: Math.sin(way) * fast * 0.6, up, left: 0.25 + Math.random() * 0.25, big: Math.random() < 0.4, white: Math.random() < 0.4 }); }

	step(s: Sim, dt: number, tip: () => At | null): void {
		const { fight } = s, p = fight.player, part = jetOf(s);
		for (const d of this.#drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.94; d.vy *= 0.94; d.up = Math.max(0, d.up - 34 * dt); d.left -= dt; }
		this.#drops = this.#drops.filter((d) => d.left > 0);
		for (const b of this.#bursts) b.age += dt;
		this.#bursts = this.#bursts.filter((b) => b.age < BURST);
		for (const d of this.#dribs) { d.age += dt; if (d.age >= DRIB.lasts) for (let i = 0; i < 4; i++) this.#fly(d.to, Math.random() * Math.PI * 2, 40, 3); }
		this.#dribs = this.#dribs.filter((d) => d.age < DRIB.lasts);
		this.#jet = null;
		if (!part) { this.#line = []; return; }
		this.#drag({ x: p.x - p.face * HELD.back, y: p.y });
		if (!spraying(fight)) return;
		const { angle } = p.jet!, far = reaches(s, p, angle, part.range), from = tip() ?? { x: p.x, y: p.y - 14 }, to = { x: p.x + Math.cos(angle) * far, y: p.y + Math.sin(angle) * far };
		this.#jet = { from, to, angle };
		// Back off whatever it lands on, and out to the sides.
		if (!this.calm || Math.random() < 0.3) for (let i = 0; i < FLIES; i++) this.#fly({ x: to.x, y: to.y }, angle + Math.PI + (Math.random() - 0.5) * 3.6, 40 + Math.random() * 110, 3 + Math.random() * 12);
		for (const e of fight.growth) if (e.soaked === part.soaks && Math.random() < 0.35) this.#fly({ x: e.x, y: e.y }, angle + (Math.random() - 0.5) * 2.6, 60 + Math.random() * 80, 4 + Math.random() * 10);
	}
	/** Each length goes where the one in front pulls it. */
	#drag(to: At): void {
		const all = this.#line, first = all[0];
		if (!first || Math.hypot(first.x - to.x, first.y - to.y) > 60) { this.#line = Array.from({ length: HOSE.many }, (_, i) => ({ x: to.x + Math.sin(i * 1.3) * Math.min(i, 7), y: to.y + (i % 4) - 1 })); return; }
		Object.assign(first, to);
		for (let i = 1; i < all.length; i++) {
			const a = all[i - 1]!, b = all[i]!, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
			if (d > HOSE.each) { b.x = a.x + dx / d * HOSE.each; b.y = a.y + dy / d * HOSE.each; }
		}
	}

	/** The hose itself, flat on the floor. */
	floor(s: Sim): void {
		const { g, palette } = this, { fight } = s, p = fight.player, all = this.#line, has = pressure(p), wide = WIDE.flat + Math.round(has * WIDE.more), full = has >= 0.995, on = !!this.#jet;
		if (!all.length) return;
		// With water going through it, it won't lie still.
		const shakes = (i: number) => (this.calm || !(on || full) ? 0 : Math.sin(fight.time * (on ? 38 : 24) - i * 1.1) * (on ? 1.2 : 0.6));
		const at = all.map(({ x, y }, i) => ({ x, y: y + (i ? shakes(i) : 0) }));
		const lay = (color: string, w: number, down: number) => { for (let i = 1; i < at.length; i++) line(at[i - 1]!.x, at[i - 1]!.y, at[i]!.x, at[i]!.y, (x, y) => block(g, color, x - w / 2, y - w / 2 + down, w, w)); };
		lay(palette.k!, wide + 2, 0);
		lay(palette[has > 0.5 ? 's' : 'S']!, wide, 0);
		if (wide > 2) lay(palette[has > 0.5 ? 'w' : 's']!, Math.max(1, wide - 3), -1);
		for (let i = HOSE.joint; i < at.length; i += HOSE.joint) this.#joint(at[i]!, wide);
		this.#joint(at.at(-1)!, wide + 1);
		// It leaks where it's joined, higher the more there is in it.
		if (has > 0.6) for (let i = HOSE.joint; i <= at.length; i += HOSE.joint) {
			const { x, y } = at[Math.min(i, at.length - 1)]!, high = full ? 9 : 5;
			for (let k = 0; k < (full ? 5 : 3); k++) { const t = this.calm ? k / 5 : (fight.time * 3.1 + k / 5 + i * 0.37) % 1, way = k % 2 ? 1 : -1; block(g, palette[k % 3 ? 'T' : 'w']!, x + way * t * 6, y - 2 - Math.sin(t * Math.PI) * high, 1, 1); }
		}
	}
	#joint({ x, y }: At, wide: number): void { const { g, palette } = this, h = wide + 2; block(g, palette.k!, x - 2, y - h / 2 - 1, 5, h + 2); block(g, palette.Y!, x - 1, y - h / 2, 3, h); block(g, palette.y!, x - 1, y - h / 2, 3, 1); }

	/** From her hands down to the floor, behind her. */
	held(s: Sim): void {
		const { g, palette } = this, p = s.fight.player, wide = WIDE.flat + Math.round(pressure(p) * WIDE.more) - 1, [first] = this.#line;
		if (!first || p.dashing > 0) return;
		for (const [color, w] of [[palette.k!, wide + 2], [palette[pressure(p) > 0.5 ? 's' : 'S']!, wide]] as const) line(p.x - p.face * 2, p.y - HELD.up, first.x, first.y, (x, y) => block(g, color, x - w / 2, y - w / 2, w, w));
	}

	/** Everything that's in the air. */
	air(s: Sim): void {
		const { g, palette } = this, { time } = s.fight;
		for (const { from, to, age } of this.#dribs) for (let k = 0; k < 6; k++) { const t = age / DRIB.lasts - k * 0.06; if (t > 0) block(g, palette[k ? 'T' : 'w']!, from.x + (to.x - from.x) * t, from.y + (to.y - 5 - from.y) * t - Math.sin(t * Math.PI) * DRIB.high, k > 3 ? 1 : 2, k > 3 ? 1 : 2); }
		if (this.#jet) this.#stream(this.#jet, time);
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
		const beats = this.calm ? 0 : Math.floor(time * 20) % 3;
		g.globalAlpha = 0.55;
		oval(g, palette.T!, end.x, end.y + 5, 13 + beats * 2, 5 + beats);
		g.globalAlpha = 1;
		for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + now * 9, r = 5 + ((i * 7 + beats * 3) % 5); block(g, i % 3 ? '#ffffff' : palette.T!, end.x + Math.cos(a) * r - 1, end.y + Math.sin(a) * r * 0.8 - 1, 3, 3); }
		oval(g, '#ffffff', end.x, end.y, 5 + beats, 4);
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
