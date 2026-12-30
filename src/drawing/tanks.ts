import type { Palette } from '../art/grids.ts';
import type { Happened, ThingHere } from '../rules/state.ts';
import { TILT } from '../rules/surroundings.ts';
import { block, type Canvas, line, oval, ring } from './paint.ts';

// What comes out of a fish tank: the water, a pump that's still plugged in, and the fish, who are fine.

/** How fast the fish go round, in turns of a circle's radius a second, and how much of the puddle they keep to. */
const FISH = { swims: 1.1, keeps: 0.58 };
/** How long water takes to come down out of the wall, in seconds. */
const FALLS = 0.75;
const COATS = ['o', 'w', 'y', 'o'];
/** For how many seconds before it goes off everybody can see that it will. */
const FIZZES = 1.4;

export class Tanks {
	#falls: { x: number; y: number; toY: number; size: number; age: number }[] = [];
	constructor(private g: Canvas, private palette: Palette, private calm: boolean) {}
	happen(h: Happened): void { if (h.type === 'floods') this.#falls.push({ x: h.x, y: h.y, toY: h.toY, size: h.size, age: 0 }); }
	step(dt: number): void { for (const f of this.#falls) f.age += dt; this.#falls = this.#falls.filter((f) => f.age < FALLS); }

	/** In the water, and under anybody standing in it. */
	floor(things: readonly ThingHere[], time: number): void {
		const { g, palette } = this;
		for (const t of things) {
			for (let i = 0; i < (t.fish ?? 0); i++) {
				const way = i % 2 ? -1 : 1, a = (this.calm ? 0 : time * FISH.swims * way * (1 - i * 0.13)) + i * 2.4 + t.x, keeps = FISH.keeps - (i % 3) * 0.14, x = Math.round(t.x + Math.cos(a) * t.size * keeps), y = Math.round(t.y + Math.sin(a) * t.size * keeps / TILT), left = -Math.sin(a) * way < 0, coat = palette[COATS[i % COATS.length]!]!, to = left ? -1 : 1, flicks = !this.calm && Math.floor(time * 7 + i) % 2 ? 1 : 0;
				block(g, palette.D!, x - 3, y + 1, 7, 2);
				block(g, coat, x - 2, y - 1, 5, 3);
				block(g, coat, x + to * 3, y, 1, 1);
				block(g, coat, x - to * 4, y - 1 - flicks, 1, 1);
				block(g, coat, x - to * 3, y, 1, 1);
				block(g, coat, x - to * 4, y + 1 + flicks, 1, 1);
				block(g, palette.k!, x + to * 2, y - 1, 1, 1);
			}
			if (t.shorts === undefined) continue;
			// It flashes round the edge, faster as it gets nearer, and there's the pump in the middle of it, fizzing.
			const soon = 1 - Math.min(1, t.shorts / FIZZES), on = this.calm || Math.floor((soon * 3.4) ** 2 * 1.6) % 2 === 0;
			for (const by of [0, -2]) ring(g, on ? '#ffffff' : palette.y!, t.x, t.y, t.size + by, (t.size + by) / TILT);
			this.#pump(t, time, soon);
		}
	}
	#pump({ x, y, size }: ThingHere, time: number, soon: number): void {
		const { g, palette } = this;
		block(g, palette.k!, x - 5, y - 8, 11, 9);
		block(g, palette.G!, x - 4, y - 7, 9, 7);
		block(g, palette.g!, x - 4, y - 7, 9, 2);
		block(g, Math.floor(time * 12) % 2 ? palette.o! : palette.y!, x - 1, y - 4, 3, 3);
		const many = 3 + Math.round(soon * 5);
		for (let i = 0; i < many; i++) {
			const a = i / many * Math.PI * 2 + (this.calm ? 0 : Math.floor(time * 16) * 1.3), r = 8 + soon * size * 0.5, mid = { x: x + Math.cos(a + 0.3) * r * 0.6, y: y - 3 + Math.sin(a + 0.3) * r * 0.4 };
			for (const [from, to] of [[{ x, y: y - 3 }, mid], [mid, { x: x + Math.cos(a) * r, y: y - 1 + Math.sin(a) * r * 0.6 }]] as const) line(from.x, from.y, to.x, to.y, (px, py) => block(g, i % 2 ? '#ffffff' : '#59b8ff', px, py, 1, 1));
		}
	}
	/** Down the wall and across the floor, over everybody. */
	air(): void {
		const { g, palette } = this;
		for (const { x, y, toY, size, age } of this.#falls) {
			const far = age / FALLS, top = y - 42, down = toY + 22 - top, front = Math.min(1, far * 2.2), back = Math.max(0, far * 2 - 1);
			g.globalAlpha = far > 0.7 ? (1 - far) / 0.3 : 1;
			for (let k = Math.floor(down * back); k < down * front; k++) {
				const half = size * (0.55 + 0.35 * k / down) + (this.calm ? 0 : Math.sin(k * 0.4 - age * 40) * 3);
				block(g, k % 5 ? palette.t! : palette.T!, x - half, top + k, half * 2, 1);
				for (let i = 0; i < 6; i++) block(g, i % 2 ? '#ffffff' : palette.T!, x - half + ((i * 37 + k * 3 + Math.floor(age * 90) * 5) % Math.max(1, Math.floor(half * 2))), top + k, 5, 1);
			}
			const edge = top + down * front;
			for (let i = -9; i <= 9; i++) block(g, '#ffffff', x + i * size / 10 - 4, edge - 3 + Math.abs(i % 3), 8, 4);
			oval(g, palette.T!, x, edge, size * 0.8, 3);
			g.globalAlpha = 1;
		}
	}
	lights(things: readonly ThingHere[]): [number, number, number][] { return [...things.flatMap((t): [number, number, number][] => (t.shorts === undefined ? [] : [[t.x, t.y, t.size + 14]])), ...this.#falls.map((f): [number, number, number] => [f.x, f.toY - 20, f.size])]; }
}
