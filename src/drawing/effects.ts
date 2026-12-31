import type { Art } from '../art/check.ts';
import type { Happened } from '../rules/state.ts';
import { block, type Canvas, line, ring } from './paint.ts';

// Sparks, arcs and shaking. They're made from what the rules say happened, and the rules never hear of them again, so nothing here
// can change how a shift goes. That's also why ordinary chance is fine here.

interface Bit { x: number; y: number; vx: number; vy: number; left: number; size: number; color: string }
interface Arc { points: [number, number][]; left: number }
/** Something bouncing off steel. */
interface Glint { x: number; y: number; way: number; left: number }
interface Ring { x: number; y: number; reach: number; left: number; lasts: number; color: string }

/** How long a nest rocks for when something comes down on it. */
const ROCKS = 0.7;
/** How long a bar shows what it's got back for, in yellow, going up. */
export const GETS = 1.1;
/** How fast what's thrown up comes down again. */
const FALLS = 160;

export class Effects {
	bits: Bit[] = []; arcs: Arc[] = []; rings: Ring[] = []; glints: Glint[] = [];
	/** Growth hit a moment ago, drawn white: its id, and for how long. */
	readonly flash = new Map<number, number>();
	/** Nests that something's come down on: for how much longer they rock, and how much of their health it's cost them since they stood still. */
	readonly rocks = new Map<number, { left: number; took: number }>();
	/** What's just been given some of its health back, how much of it all that is, and how long its bar shows it for. */
	readonly gets = new Map<number, { left: number; got: number }>();
	shake = 0;
	/** How much longer a train is going over. */
	#over = 0;
	/** How much longer one on the next track takes to get here. */
	#nears = 0;
	readonly #art: Art;
	/** `open` is whether there's no ceiling for anything to fall from. */
	constructor(art: Art, private readonly open = false) { this.#art = art; }

	#burst(x: number, y: number, color: string, n: number, speed = 70): void {
		for (let i = 0; i < n && this.bits.length < 260; i++) {
			const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
			this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 20, left: 0.25 + Math.random() * 0.3, size: Math.random() < 0.3 ? 2 : 1, color });
		}
	}
	#arc(x: number, y: number, toX: number, toY: number): void {
		const n = Math.max(2, Math.floor(Math.hypot(toX - x, toY - y) / 9)), points: [number, number][] = [[x, y]];
		for (let i = 1; i < n; i++) points.push([x + (toX - x) * i / n + (Math.random() - 0.5) * 9, y + (toY - y) * i / n + (Math.random() - 0.5) * 9]);
		this.arcs.push({ points: [...points, [toX, toY]], left: 0.13 });
	}
	/** Something's drawn into something else, a bit at a time. */
	draws(kind: string, x: number, y: number, into: { x: number; y: number }): void {
		const color = this.#color(kind);
		this.#arc(x, y - 5, into.x, into.y);
		// What's falling has to be thrown a little high to get there.
		for (let i = 0; i < 16 && this.bits.length < 260; i++) { const lasts = 0.3 + Math.random() * 0.35, from = { x: x + (Math.random() - 0.5) * 14, y: y - Math.random() * 12 }; this.bits.push({ ...from, vx: (into.x - from.x) / lasts, vy: (into.y - from.y) / lasts - FALLS / 2 * lasts, left: lasts, size: Math.random() < 0.4 ? 2 : 1, color }); }
	}
	/** Sawdust along the foot of something that's just gone up, from one side of it to the other. */
	dust(x: number, y: number, wide: number): void {
		for (let at = x - wide / 2; at <= x + wide / 2; at += 9) this.#burst(at, y - 3, this.#art.palette[at % 2 < 1 ? 's' : 'c']!, 5, 55);
		this.shake = Math.max(this.shake, 3);
	}
	#ring(x: number, y: number, reach: number, color: string, lasts = 0.35): void { this.rings.push({ x, y, reach, left: lasts, lasts, color }); }

	/** The growth's own color, from its art. */
	#color(kind: string): string { return this.#art.palette[String(this.#art.enemies[kind]?.notes.glow?.[0] ?? 'P')]!; }

	/** Growth that had closed off a room burns back. */
	clears(x: number, y: number): void { const { palette } = this.#art; this.#burst(x, y - 34, palette.p!, 12, 90); this.#burst(x, y - 10, palette.d!, 10, 60); this.shake = Math.max(this.shake, 2); }

	/** `tip` is where a tool's lightning starts, if this is a tool's. */
	happen(h: Happened, tip: { x: number; y: number } | null = null): void {
		const { palette } = this.#art, amber = palette.y!, shock = '#59b8ff';
		switch (h.type) {
			case 'hit':
				// One that counts for more looks it, once for each time it goes white.
				if (h.weak && !this.flash.has(h.id)) { this.#burst(h.x, h.y - 6, this.#color(h.kind), 8, 110); this.#burst(h.x, h.y - 6, palette.h!, 4, 80); } else if (!h.hard) this.#burst(h.x, h.y - 5, this.#color(h.kind), 2, 50);
				if (!h.hard) this.flash.set(h.id, h.weak ? 0.12 : 0.07);
				break;
			// What goes into a boss waits for its beat.
			case 'die': if (h.into) break; this.#burst(h.x, h.y - 5, this.#color(h.kind), 14); this.shake = Math.max(this.shake, 1.5); break;
			case 'spawn': this.#burst(h.x, h.y, palette.d!, 6, 40); break;
			// Nothing pink in it, and what she fired comes back at her: it's steel, and that isn't the way in.
			case 'block': {
				const way = Math.sign(h.fromX - h.x) || 1, x = h.x + way * 9, y = h.y - 11;
				this.glints.push({ x, y, way, left: 0.12 });
				this.#burst(x, y, '#ffffff', 3, 60);
				for (const up of [-120, -40]) this.bits.push({ x, y, vx: way * (90 + Math.random() * 60), vy: up - Math.random() * 40, left: 0.3, size: 2, color: '#ffe9ad' });
				break;
			}
			case 'glances': {
				const way = Math.sign(h.fromX - h.x) || 1;
				this.glints.push({ x: h.x, y: h.y - 8, way, left: 0.12 });
				for (const up of [-130, -80, -30, 10]) this.bits.push({ x: h.x, y: h.y - 8, vx: way * (60 + Math.random() * 90), vy: up - Math.random() * 40, left: 0.35, size: 2, color: Math.random() < 0.5 ? '#ffffff' : '#ffe9ad' });
				break;
			}
			case 'land': this.#burst(h.x, h.y - 3, palette.g!, 10, 90); this.#ring(h.x, h.y, h.size, '#ffffff', 0.25); this.shake = Math.max(this.shake, 3); break;
			case 'plug': this.#burst(h.toX, h.toY - 8, amber, 8, 60); break;
			case 'hook': this.#burst(h.toX, h.toY - 10, '#ffffff', 8, 80); break;
			case 'cut': this.#burst((h.x + h.toX) / 2, (h.y + h.toY) / 2 - 8, amber, 16, 110); this.#ring((h.x + h.toX) / 2, (h.y + h.toY) / 2 - 4, 16, '#ffffff', 0.25); break;
			case 'slam':
				this.#burst(h.x, h.y - 4, '#ffffff', 8, 90);
				this.shake = Math.max(this.shake, 3);
				if (h.on === undefined) break;
				this.rocks.set(h.on, { left: ROCKS, took: (this.rocks.get(h.on)?.took ?? 0) + (h.took ?? 0) });
				this.#burst(h.x, h.y - 14, palette.p!, 16, 130);
				this.#ring(h.x, h.y - 3, 34, '#ffffff', 0.3);
				this.shake = Math.max(this.shake, 5);
				break;
			case 'arc': this.#arc(tip?.x ?? h.x, tip?.y ?? h.y - 7, h.toX, h.toY - 5); break;
			// The floor jumps, dust goes up all round, and chips off whatever it was. More of all of it with a full charge.
			case 'pound': {
				this.#ring(h.x, h.y, h.reach, h.on ? '#ffffff' : palette.s!, 0.28);
				if (h.much > 0.6) this.#ring(h.x, h.y, h.reach * 0.6, palette.s!, 0.2);
				for (let i = 0, n = Math.round(10 + h.much * 16); i < n; i++) { const a = i / n * Math.PI * 2, v = 60 + Math.random() * 70; this.bits.push({ x: h.x + Math.cos(a) * 8, y: h.y + Math.sin(a) * 5, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 24, left: 0.2 + Math.random() * 0.25, size: Math.random() < 0.5 ? 2 : 1, color: palette[i % 3 ? 's' : 'S']! }); }
				if (h.on) this.#burst(h.x, h.y - 6, '#ffffff', 10, 130);
				this.shake = Math.max(this.shake, 2.5 + h.much * 3 + (h.on ? 1.5 : 0));
				break;
			}
			case 'swing': this.#burst(h.toX, h.toY - 6, '#ffffff', 4, 70); break;
			case 'ring': this.#ring(h.x, h.y - 3, h.reach, amber); break;
			case 'break': this.#burst(h.x, h.y - 5, palette.C!, 16, 90); this.shake = Math.max(this.shake, 3); break;
			case 'wither': this.#burst(h.x, h.y - 24, palette.p!, 26, 90); this.#burst(h.x, h.y - 8, palette.d!, 16, 60); this.shake = Math.max(this.shake, 5); break;
			case 'wire': this.#burst(h.x, h.y, shock, 14, 100); break;
			case 'switch': this.#burst(h.x, h.y - 26, shock, 10, 80); this.shake = Math.max(this.shake, 2); break;
			case 'splash': this.#ring(h.x, h.y, h.size, palette.T!, 0.35); break;
			case 'current': for (let i = 0; i < 5; i++) { const a = Math.random() * 6.3, b = a + 2 + Math.random() * 2; this.#arc(h.x + Math.cos(a) * h.size * 0.9, h.y + Math.sin(a) * h.size * 0.45, h.x + Math.cos(b) * h.size * 0.9, h.y + Math.sin(b) * h.size * 0.45); } break;
			case 'hurt': this.#burst(h.x, h.y - 8, palette.y!, 12, 90); this.shake = 6; break;
			case 'heal': this.#burst(h.x, h.y - 4, amber, 10, 50); break;
			case 'full': this.#ring(h.x, h.y - 3, 14, amber, 0.25); break;
			case 'special': this.#ring(h.x, h.y - 3, 60, '#ffffff'); this.shake = Math.max(this.shake, 4); break;
			case 'blast': this.#ring(h.x, h.y - 3, 44, amber); this.#burst(h.x, h.y - 5, amber, 24, 130); this.shake = Math.max(this.shake, 6); break;
			case 'brake': this.shake = 9; break;
			case 'swerve': this.shake = Math.max(this.shake, 6); break;
			case 'bangs': this.shake = Math.max(this.shake, 9); this.#burst(h.x - 6, h.y - 10, '#ffffff', 14, 150); this.#burst(h.x - 6, h.y - 10, amber, 14, 120); break;
			case 'freeze': this.#ring(h.x, h.y - 3, 260, '#ffffff', 0.7); this.shake = 9; break;
			case 'rise': this.#burst(h.x, h.y - 4, amber, 24, 110); this.shake = Math.max(this.shake, 6); break;
			case 'lit': this.#ring(h.x, h.y - 3, 300, amber, 0.9); break;
			case 'down': this.shake = 8; break;
			case 'burn': this.shake = Math.max(this.shake, 3); break;
			case 'overhead': this.#over = 3; break;
			case 'stir': this.#over = 1; this.shake = Math.max(this.shake, 7); break;
			case 'drink': this.shake = Math.max(this.shake, 8); for (const way of [-1, 1]) this.#arc(h.x + way * 125, 14, h.x + way * 30, h.y - 30); this.#ring(h.x, h.y, 260, '#ffffff', 0.7); break;
			case 'rumble': this.#over = 1.6; break;
			case 'gives': this.#over = 1.4; this.shake = Math.max(this.shake, 9); this.#ring(h.x, h.y, 200, '#ffffff', 0.6); break;
			case 'turned': this.#over = 1.2; this.shake = Math.max(this.shake, 10); break;
			case 'found': this.#burst(h.x, h.y - 4, palette.w!, 8, 50); break;
			case 'knock': this.#burst(h.x + 17, h.y - 13, palette.c!, 5, 60); break;
			case 'opens': this.shake = Math.max(this.shake, 1.5); break;
			case 'flash': this.#burst(h.x, h.y - 32, '#ffffff', 14, 110); break;
			case 'fed': if (h.gets) this.gets.set(h.id, { left: GETS, got: h.gets }); this.#ring(h.x, h.y - 3, 26, '#ffffff', 0.4); this.#burst(h.x, h.y - 8, '#ffffff', 8, 70); break;
			case 'out': this.#burst(h.x, h.y - 6, palette.g!, 8, 90); break;
			case 'nears': this.#nears = 2; break;
			case 'passes': this.#nears = 0; this.shake = 9; break;
			case 'open': this.#burst(h.x, h.y - 4, palette.m!, 18, 80); this.shake = Math.max(this.shake, 4); break;
		}
	}
	step(dt: number, at = 0): void {
		if (this.#over > 0) {
			this.#over -= dt;
			this.shake = Math.max(this.shake, 2.4 * Math.min(1, this.#over));
			if (!this.open && Math.random() < 0.5) this.bits.push({ x: at + (Math.random() - 0.5) * 420, y: 10 + Math.random() * 6, vx: 0, vy: 10, left: 0.9 + Math.random() * 0.3, size: Math.random() < 0.3 ? 2 : 1, color: this.#art.palette.m! });
		}
		if (this.#nears > 0) { this.#nears -= dt; this.shake = Math.max(this.shake, 2.6 * (1 - this.#nears / 2)); }
		for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += FALLS * dt; b.left -= dt; }
		for (const list of [this.arcs, this.rings, this.glints]) for (const o of list) o.left -= dt;
		this.bits = this.bits.filter((b) => b.left > 0);
		this.arcs = this.arcs.filter((a) => a.left > 0);
		this.rings = this.rings.filter((r) => r.left > 0);
		this.glints = this.glints.filter((o) => o.left > 0);
		for (const all of [this.rocks, this.gets]) for (const [id, r] of all) if ((r.left -= dt) <= 0) all.delete(id);
		for (const [id, left] of this.flash) if (left > dt) this.flash.set(id, left - dt); else this.flash.delete(id);
		this.shake = Math.max(0, this.shake - this.shake * 9 * dt - dt);
	}
	draw(g: Canvas): void {
		for (const b of this.bits) block(g, b.color, b.x, b.y, b.size, b.size);
		for (const o of this.glints) { block(g, '#ffffff', o.x, o.y - 7, 1, 14); block(g, '#ffffff', o.x - 3, o.y, 7, 1); block(g, this.#art.palette.y!, o.x + o.way * 2, o.y - 4, 1, 8); }
		for (const r of this.rings) { const at = r.reach * (1 - (r.left / r.lasts) ** 2 * 0.8); ring(g, r.color, r.x, r.y, at, at * 0.6); }
		for (const a of this.arcs) for (const [color, wide] of [['#59b8ff', 1], ['#ffffff', 0]] as const) for (let i = 1; i < a.points.length; i++) {
			g.fillStyle = color;
			line(...a.points[i - 1]!, ...a.points[i]!, (x, y) => g.fillRect(x - wide, y - wide, 1 + wide * 2, 1 + wide));
		}
	}
	/** Lights these give off, for the dark: a spot and how far. */
	lights(): [number, number, number][] { return this.arcs.map((a) => [...a.points[a.points.length >> 1]!, 40]); }
}
