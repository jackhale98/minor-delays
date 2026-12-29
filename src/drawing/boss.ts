import { note, type Notes, type Palette } from '../art/grids.ts';
import { compose } from '../art/places.ts';
import { awake, body, FLAT, FRONT, LIES } from '../rules/boss.ts';
import { clamp } from '../rules/hits.ts';
import type { Boss, Fight } from '../rules/state.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';
import { type Dress, picture } from './rooms.ts';

// The big one at the end of a place. It's a drawing from the room's own folder, whose notes say where its eyes and hands are. What's done
// to it here is a stand-in, for finding out whether the fight is any good: eyes that open, an arm for each blow, and marks on the floor. The marks are exactly what gets hit.

/** How long each eye takes to open, how long before it lands an arm is on its way down, and how long it takes to die. */
const LASTS = { opens: 0.25, falls: 0.16, dies: 1.1, peeks: 0.9 };
/** Waking, in seconds from when it stirs: when the lights go, and when each eye opens. They come back once it's up. */
const WAKES = { dark: 0.35, eyes: [0.95, 1.3, 1.5] };
/** The spots a note lists, a column and a row for each. */
const spots = (notes: Notes, name: string): [number, number][] => Array.from({ length: (notes[name]?.length ?? 0) >> 1 }, (_, i) => [note(notes, name, 0, i * 2), note(notes, name, 0, i * 2 + 1)]);

export class Looming {
	readonly #dim: HTMLCanvasElement; readonly #bright: HTMLCanvasElement;
	readonly #at: NonNullable<Dress['boss']>; readonly #notes: Notes; readonly #eyes: [number, number][]; readonly #hands: [number, number][];
	/** Whether it's up, how long it's been waking or awake, how long it's been dead, and how much longer it's peeking, which it does when a nest goes. */
	#ready = false; #up = 0; #dead = 0; #peeks = 0; #nests = 0;
	constructor(private g: Canvas, private palette: Palette, { sheet, shades, boss }: Dress, private calm: boolean) {
		this.#at = boss!;
		const { rows, notes } = sheet[this.#at.draw]!, paint = (bright: boolean) => picture(compose(sheet, { width: rows[0]!.length, floor: [], bays: [[this.#at.draw]], light: { bright } }, palette, shades, false, rows.length, rows.length))[0];
		this.#notes = notes;
		this.#eyes = spots(notes, 'eyes');
		this.#hands = spots(notes, 'hands');
		this.#dim = paint(false);
		this.#bright = paint(true);
	}

	step(fight: Fight, dt: number): void {
		const nests = fight.growth.filter((e) => e.nest).length;
		if (awake(fight)) this.#up += dt;
		if (fight.boss?.id != null) this.#ready = true;
		if (nests && nests < this.#nests) this.#peeks = LASTS.peeks;
		this.#nests = nests;
		this.#peeks -= dt;
		if (fight.over === 'cleared') this.#dead += dt;
	}
	/** Still going down, so the lights aren't up yet. */
	get dying(): boolean { return this.#dead > 0 && this.#dead < LASTS.dies; }

	/** How far the lights have gone out, from 0 to 1. They do as it wakes, and then come back all at once. */
	get gloom(): number { return this.#ready ? 0 : clamp((this.#up - WAKES.dark) / 0.12, 0, 1) * (this.#up < 0.7 && !this.calm && Math.floor(this.#up * 25) % 3 === 0 ? 0.3 : 1); }

	/** Behind everything else in the room. `lit` is how far the lights have come up. `struck` is whether something has just hit it. */
	draw({ boss, over, time }: Fight, lit: number, struck: boolean): void {
		if (!boss || lit >= 1) return;
		const { g } = this, { x, y } = this.#at, gone = over === 'cleared' ? clamp(this.#dead / LASTS.dies, 0, 1) : 0, waking = boss.wakes !== null && boss.id === null, shakes = !this.calm && (waking || gone > 0 || boss.doing === 'drinks');
		const left = x + (shakes ? Math.round(Math.random() * 2 - 1) : 0), top = y + Math.round(gone * gone * 60) + (this.calm || boss.wakes === null || boss.doing === 'slumps' ? 0 : Math.round(Math.sin(time * 1.8) * 0.8)) + (boss.doing === 'slumps' ? 2 : 0);
		g.save();
		g.beginPath();
		g.rect(x - 4, -60, this.#dim.width + 8, 60 + y + note(this.#notes, 'foot', this.#dim.height));
		g.clip();
		g.globalAlpha = 1 - lit;
		g.drawImage(this.#dim, left, top);
		// It lights up as it wakes, and goes white when it's hit.
		const glows = gone ? 1 - gone : !this.#ready ? 0 : (boss.doing === 'slumps' ? 0.35 : boss.doing === 'drinks' || boss.doing === 'feeds' ? 1 : 0.65);
		g.globalAlpha = (1 - lit) * (struck ? 1 : glows);
		if (g.globalAlpha) g.drawImage(this.#bright, left, top);
		g.globalAlpha = 1 - lit;
		if (boss.doing === 'feeds' && !this.calm) for (const [hx, hy] of this.#hands) this.#spark(left + hx, -8, left + hx, top + hy + 4);
		g.restore();
		this.eyes(boss, left - x, top - y, gone, time);
	}
	/** Its eyes, which are also the only thing to see of it in the dark. */
	eyes(boss: Boss, offX = 0, offY = 0, gone = 0, time = 0): void {
		const { x, y } = this.#at, eyes = this.#eyes, n = eyes.length;
		if (this.#dead >= LASTS.dies) return;
		eyes.forEach(([ex, ey], i) => {
			const wide = !awake({ boss } as Fight) ? (i === 0 ? clamp(Math.min(this.#peeks, LASTS.peeks - this.#peeks) / 0.15, 0, 0.6) : 0) : clamp((this.#up - (WAKES.eyes[i] ?? WAKES.eyes.at(-1)!)) / LASTS.opens, 0, 1);
			this.#eye(boss, x + offX + ex, y + offY + ey, gone > (i + 1) / (n + 1) ? 0 : wide, time);
		});
	}
	#spark(x: number, y: number, toX: number, toY: number): void {
		const { g, palette } = this, midX = (x + toX) / 2 + (Math.random() - 0.5) * 12, midY = (y + toY) / 2;
		for (const [color, wide] of [[palette.T!, 3], ['#ffffff', 1]] as const) { g.fillStyle = color; for (const [a, b, c, d] of [[x, y, midX, midY], [midX, midY, toX, toY]] as const) line(a, b, c, d, (px, py) => g.fillRect(px - (wide >> 1), py, wide, 1)); }
	}
	#eye(boss: Boss, x: number, y: number, open: number, time: number): void {
		if (!open) return;
		const { g, palette } = this, tired = boss.doing === 'slumps', cross = boss.doing === 'turn' || boss.doing === 'drinks', down = (tired ? 1.4 : 4) * open;
		oval(g, palette.k!, x, y, 6, down + 1);
		oval(g, palette[cross ? 'w' : 'y']!, x, y, 5, down);
		if (tired) return;
		const { at } = this, dx = clamp((at.x - x) / 40, -2, 2), dy = boss.doing === 'feeds' ? -2 : clamp((at.y - y) / 50, -1, 2);
		oval(g, palette[cross && !this.calm && Math.floor(time * 10) % 2 ? 'o' : 'k']!, x + dx, y + dy, 2, Math.min(2, down));
	}
	/** Where she is, for its eyes. */
	at = { x: 0, y: 0 };

	/** What's about to be hit, on the floor. It fills as the moment comes, and goes white when it's too late to change your mind. */
	marks({ boss, width, time }: Fight): void {
		const { g, palette } = this;
		for (const m of boss?.marks ?? []) {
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
			const way = Math.sign(m.speed), top = m.y - m.deep / 2, from = m.left > 0 ? 0 : way > 0 ? m.x : 0, to = m.left > 0 ? width : way > 0 ? width : m.x;
			g.globalAlpha = 0.22 + part * 0.16;
			block(g, palette.o!, from, top, to - from, m.deep);
			g.globalAlpha = 1;
			for (const y of [top, top + m.deep - 1]) block(g, color, from, y, to - from, 1);
			// Which way it's coming.
			const off = this.calm ? 0 : Math.floor(time * 90) % 40;
			for (let x = (way > 0 ? off : 40 - off) - 40; x < width; x += 40) if (x > from && x < to) for (let i = 0; i < 5; i++) for (const up of [-1, 1]) block(g, color, x - way * i * 2, m.y + up * i * 2, 2, 2);
			if (m.left > 0) continue;
			// The front of it.
			g.globalAlpha = 0.5;
			block(g, palette.y!, m.x - FRONT, top, FRONT * 2, m.deep);
			g.globalAlpha = 1;
			for (const [color, wide] of [[palette.y!, 3], ['#ffffff', 1]] as const) { let last = m.x; g.fillStyle = color; for (let y = top; y < top + m.deep; y += 6) { const next = m.x + (this.calm ? 0 : (Math.random() - 0.5) * 10); line(last, y, next, y + 6, (a, b) => g.fillRect(a - (wide >> 1), b, wide, 1)); last = next; } }
		}
	}
	/** The arms that are coming down, or have just landed. */
	arms({ boss }: Fight): [number, () => void][] {
		return (boss?.marks ?? []).flatMap((m): [number, () => void][] => (m.do === 'strike' && m.left < LASTS.falls ? [[m.y, () => this.#arm(m.x, m.y, m.left > 0 ? 1 - m.left / LASTS.falls : 1, m.left > 0 ? 1 : 1 + m.left / LIES)]] : []));
	}
	/** Up out of the hand nearest to where it lands, over the top and straight down. `far` is how much of the way it's got, and `there` how much of it is left. */
	#arm(x: number, y: number, far: number, there: number): void {
		const { g, palette } = this, off = ([hx]: [number, number]) => Math.abs(this.#at.x + hx - x), [hx, hy] = this.#hands.reduce((best, h) => (off(h) <= off(best) ? h : best)), hand = { x: this.#at.x + hx, y: this.#at.y + hy }, n = 14, at = (t: number) => ({ x: hand.x + (x - hand.x) * (1 - (1 - t) ** 2), y: hand.y * (1 - t) ** 2 - 90 * t * (1 - t) + y * t * t });
		g.globalAlpha = there;
		for (const [color, wide] of [[palette.k!, 11], [palette.d!, 9], [palette.p!, 3]] as const) {
			g.fillStyle = color;
			for (let i = 0; i < n * far; i++) { const a = at(i / n), b = at(Math.min(far, (i + 1) / n)); line(a.x, a.y, b.x, b.y, (px, py) => g.fillRect(px - (wide >> 1) - (wide === 3 ? 2 : 0), py - (wide >> 1), wide, wide)); }
		}
		g.globalAlpha = 1;
	}

	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][] {
		const { boss, width } = fight;
		if (!boss || !this.#ready) return [];
		const holes: [number, number, number][] = [], [far, x, y] = [0, 1, 2].map((i) => note(this.#notes, 'see', 0, i)) as [number, number, number];
		if (body(fight)) holes.push([this.#at.x + x, this.#at.y + y, boss.doing === 'slumps' ? Math.round(far * 5 / 7) : far]);
		for (const m of boss.marks) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 14]); else for (let i = 0; i < width; i += 34) holes.push([i, m.y, m.deep]);
		return holes;
	}
}
