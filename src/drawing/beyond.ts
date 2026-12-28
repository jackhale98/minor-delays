import type { Palette } from '../art/grids.ts';
import { type Barrier, type FightContent, type Way } from '../rules/content.ts';
import { doors, passable, spot } from '../rules/beyond.ts';
import type { Run, Sim, ThingHere } from '../rules/state.ts';
import { block, type Canvas, line } from './paint.ts';
import { blank } from './sprites.ts';
import { ROOM } from './view.ts';

// What only the places off the stations have: water that fills the end of a room, and the ways between rooms.

export interface Opening { way: Way; x: number; y: number; /** Whether she can go through as things are. */ clear: boolean; to: boolean; barrier: Barrier | undefined }
/** Every way out of the room she's in. */
export function openings(content: FightContent, run: Run): Opening[] {
	const s: Sim = { content, run, fight: run.fight! };
	return s.fight.kind === 'beyond' ? doors(s).map(([way, d]) => ({ way, ...spot(s, way), clear: !!d.to && passable(s, d), to: !!d.to, barrier: d.by ? content.barriers[d.by] : undefined })) : [];
}

/** An arrow in each way out she can use, like the ones at the ends of a platform. */
export function arrows(g: Canvas, ways: Opening[], color: string): void {
	for (const { way, x, y, clear } of ways) if (clear) for (const [i, w] of [10, 6, 2].entries()) {
		if (way === 'left' || way === 'right') block(g, color, way === 'left' ? 9 - i * 2 : x - 11 + i * 2, y - w / 2, 2, w);
		else block(g, color, x - w / 2, way === 'back' ? y + 8 - i * 2 : y - 10 + i * 2, w, 2);
	}
}

const made = new Map<string, HTMLCanvasElement>();
/** How far past the end of the room the water carries on. The picture scrolls that far. */
const PAST = 150;
/** Where the water's edge is on one row, in from where the rules have it. */
const bank = (y: number) => Math.round(3 * Math.sin(y / 9) + 2 * Math.sin(y / 4 + 1));
/** Water from wall to wall, up to a bank. The left end is drawn, and the right one is the same turned round. */
function pool(reach: number, top: number, [water, light]: string[]): HTMLCanvasElement {
	const name = `${reach}/${top}`, was = made.get(name);
	if (was) return was;
	const [c, g] = blank(PAST + reach + 8, ROOM - top);
	for (let y = 0; y < ROOM - top; y++) {
		const to = PAST + reach + bank(y);
		block(g, '#0c2830', 0, y, to + 3, 1);
		block(g, water!, 0, y, to, 1);
		block(g, light!, to - 2, y, 1, 1);
		// It gets deeper, and darker, the further in she goes.
		for (const [i, a] of [0.75, 0.5, 0.25].entries()) { g.globalAlpha = 0.28; block(g, '#04161b', 0, y, PAST + reach * a + bank(y + i * 13), 1); g.globalAlpha = 1; }
	}
	made.set(name, c);
	return c;
}
/** Draws what fills an end of the room. */
export function flood(g: Canvas, t: ThingHere, wide: number, top: number, time: number, palette: Palette, letters: string[], calm: boolean): void {
	const [from, to] = t.fills!, left = from === 0, reach = to - from, colors = letters.map((l) => palette[l]!), image = pool(reach, top - 6, colors), x = (n: number) => Math.round(left ? n : wide - n);
	g.save();
	if (!left) { g.translate(wide, 0); g.scale(-1, 1); }
	g.globalAlpha = 0.86;
	g.drawImage(image, -PAST, top - 6);
	g.restore();
	// Light on it, drifting toward the bank.
	const drift = calm ? 0 : time * 5;
	for (let i = 0; i < reach / 5; i++) { const y = top + (i * 37) % (ROOM - top - 4), at = ((i * 53 + drift) % (reach - 6)), w = 4 + (i * 7) % 9; block(g, colors[1]!, x(at) - (left ? 0 : w), y, w, 1); }
	if (t.live !== null) for (let i = 0; i < reach / 16; i++) {
		const roll = () => (calm ? ((i * 0.37) % 1) : Math.random()), a = roll() * (reach - 10), y = top + roll() * (ROOM - top - 14);
		g.fillStyle = i % 3 ? '#59b8ff' : '#ffffff';
		line(x(a), y, x(a + 6 + roll() * 10), y + (roll() - 0.5) * 18, (px, py) => g.fillRect(px, py, 1, 1));
	}
}
/** The water around her legs, once she's standing in it. */
export function wading(g: Canvas, x: number, y: number, letters: string[], palette: Palette, time: number, calm: boolean): void {
	g.globalAlpha = 0.9;
	block(g, palette[letters[0]!]!, x - 7, y - 6, 14, 8);
	g.globalAlpha = 1;
	const wide = calm ? 9 : 8 + Math.round(Math.sin(time * 6));
	block(g, palette[letters[1]!]!, x - wide, y - 6, wide * 2, 1);
}
