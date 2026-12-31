import type { Palette } from '../art/grids.ts';
import { type Barrier, type FightContent, type Way } from '../rules/content.ts';
import { doors, finished, grown, homeward, passable, spot, THROWS, waysOut } from '../rules/beyond.ts';
import type { Fight, Run, Sim, ThingHere } from '../rules/state.ts';
import { past } from '../rules/surroundings.ts';
import { block, type Canvas, line } from './paint.ts';
import type { Dress } from './rooms.ts';
import { blank } from './sprites.ts';
import { ROOM } from './view.ts';

// What only the places off the stations have: whatever fills the end of a room, and the ways between rooms.

export interface Opening { way: Way; x: number; y: number; /** Whether she can go through as things are, with nothing grown over it. */ clear: boolean; to: boolean; barrier: Barrier | undefined }
/** Every way out of the room she's in. */
export function openings(content: FightContent, run: Run): Opening[] {
	const s: Sim = { content, run, fight: run.fight! };
	const usable = new Set(doors(s).filter(([, d]) => d.to && !d.train && passable(s, d)).map(([way]) => way));
	return s.fight.kind === 'beyond' ? waysOut(s).map(([way, d]) => ({ way, ...spot(s, way), clear: usable.has(way) && !grown(s, way), to: !!d.to, barrier: d.by ? content.barriers[d.by] : undefined })) : [];
}

/** Which of them has an arrow: every one she can use, and once she's done here, only the way home. From the first room that's back out to the platform. */
export function signs(content: FightContent, run: Run): Pick<Opening, 'way' | 'x' | 'y'>[] {
	const s: Sim = { content, run, fight: run.fight! }, all = openings(content, run).filter((o) => o.clear);
	if (s.fight.kind !== 'beyond' || !finished(s)) return all;
	const home = new Set(waysOut(s).filter(([, door]) => homeward(s, door)).map(([way]) => way)), up = content.rooms[s.fight.room]!.uses?.find((u) => u.does === 'up');
	return [...all.filter(({ way }) => home.has(way)), ...(up ? [{ way: 'back' as const, x: up.x, y: s.fight.top }] : [])];
}
/** An arrow in each of those, like the ones at the ends of a platform. A doorway with an "arrow" note has it in there, with its middle at that column and row, for one that's easy to miss behind a button. */
export function arrows(g: Canvas, ways: Pick<Opening, 'way' | 'x' | 'y'>[], color: string, dress: Dress | null): void {
	const door = dress?.layout.also?.find(({ draw }) => draw === 'doorway'), at = door && dress!.sheet.doorway!.notes.arrow;
	for (const { way, ...edge } of ways) {
		const { x, y } = way === 'back' && at ? { x: Math.round(door!.x) + Number(at[0]), y: Math.round(door!.y) + Number(at[1]) - 6 } : edge;
		for (const [i, w] of [10, 6, 2].entries()) {
			if (way === 'left' || way === 'right') block(g, color, way === 'left' ? 9 - i * 2 : x - 11 + i * 2, y - w / 2, 2, w);
			else block(g, color, x - w / 2, way === 'back' ? y + 8 - i * 2 : y - 10 + i * 2, w, 2);
		}
	}
}

/** Her line on the way up to something: out of her hand, caught, and then she's on it. */
export function climbs(g: Canvas, { climbs, ending, player: p }: Fight, palette: Palette): void {
	if (!climbs) return;
	const out = Math.min(1, (1 - Math.max(0, ending) / climbs.takes) / THROWS.flies), x = p.x + (climbs.toX - p.x) * out, y = p.y - THROWS.holds + (climbs.toY - p.y + THROWS.holds) * out;
	for (const [color, by] of [[palette.k!, 1], [palette.c!, 0]] as const) { g.fillStyle = color; line(p.x, p.y - THROWS.holds, x, y, (a, b) => g.fillRect(a - by, b - by, 1 + by * 2, 1 + by * 2)); }
	block(g, palette.w!, x - 2, y - 2, 5, 4);
}

const made = new Map<string, HTMLCanvasElement>();
/** How far past the end of the room the water carries on. The picture scrolls that far. */
const PAST = 150;
/** How far below the room it carries on. On a tall screen there's floor there too. */
const BELOW = 60;
/** Where the water's edge is on one row, in from where the rules have it. */
const bank = (y: number) => Math.round(3 * Math.sin(y / 9) + 2 * Math.sin(y / 4 + 1));
/** Water from wall to wall, up to a bank. The left end is drawn, and the right one is the same turned round. With `both`, it has a bank on either side. */
function pool(reach: number, top: number, [water, light, dark]: string[], both = false): HTMLCanvasElement {
	const name = `${reach}/${top}/${water}${light}${dark}/${both}`, was = made.get(name);
	if (was) return was;
	const [c, g] = blank(PAST + reach + 8, ROOM - top + BELOW);
	for (let y = 0; y < c.height; y++) {
		const to = PAST + reach + bank(y), from = both ? PAST - bank(y + 31) : 0, edge = both ? 1 : 0;
		block(g, '#0c2830', from - 3 * edge, y, to + 3 - from + 3 * edge, 1);
		block(g, water!, from, y, to - from, 1);
		block(g, light!, to - 2, y, 1, 1);
		if (both) block(g, light!, from + 1, y, 1, 1);
		// It drops straight off at the bank, and gets darker the further in she goes.
		block(g, dark!, from + 4 * edge, y, to - 4 + (y % 7 < 3 ? 1 : 0) - from - 4 * edge, 1);
		for (const [i, a] of [0.72, 0.38].entries()) { const near = both ? PAST + reach * (1 - a) / 2 - bank(y + 7 + i * 13) : 0; g.globalAlpha = 0.3; block(g, '#04161b', near, y, (both ? PAST + reach * (1 + a) / 2 : PAST + reach * a) + bank(y + i * 13) - near, 1); g.globalAlpha = 1; }
	}
	made.set(name, c);
	return c;
}
/** Puts what was made for the left end of a room at whichever end it's at. */
function end(g: Canvas, image: HTMLCanvasElement, left: boolean, wide: number, top: number, alpha: number, off = 0): void {
	g.save();
	if (!left) { g.translate(wide, 0); g.scale(-1, 1); }
	g.globalAlpha = alpha;
	g.drawImage(image, off - PAST, top);
	g.restore();
}
/** How far above the floor's edge something in the air starts. It's higher than anybody standing there. */
const RISE = 40;
/** Draws what isn't water: one drawing laid side by side, on the floor or in the air. The near edge is uneven, and what's in the air sways. */
export function fill(g: Canvas, t: ThingHere, wide: number, top: number, tile: HTMLCanvasElement, air: boolean, time: number, calm: boolean): void {
	const [from, to] = t.fills!, reach = to - from, start = top - (air ? RISE : 6), name = `${t.kind}/${reach}/${start}`;
	let image = made.get(name);
	if (!image) {
		const [c, h] = blank(PAST + reach + 8, ROOM - start);
		for (let y = 0; y < c.height; y++) for (let x = 0, edge = PAST + reach + bank(y); x < edge; x += tile.width) { const w = Math.min(tile.width, edge - x); h.drawImage(tile, 0, y % tile.height, w, 1, x, y, w, 1); }
		made.set(name, image = c);
	}
	end(g, image, from === 0, wide, start, air ? 0.8 : 1, air && !calm ? Math.round(3 * Math.sin(time * 0.7)) : 0);
}
/** Pictures of water that's still coming in are only made every so many pixels. */
const STEP = 8;
/** Draws water that fills an end of the room, or a stretch across the middle of one. `hums` is for water that always has current in it, even between shocks. */
export function flood(g: Canvas, t: ThingHere, wide: number, top: number, time: number, palette: Palette, letters: string[], calm: boolean, hums = false): void {
	const [from, far] = t.fills!, both = from > 0 && far < wide, left = from === 0 || both, reach = t.rises ? Math.round((far - from) / STEP) * STEP : far - from, start = both ? from : 0;
	if (reach < STEP) return;
	const colors = letters.map((l) => palette[l]!), image = pool(reach, top - 6, colors, both), x = (n: number) => Math.round(left ? start + n : wide - n);
	end(g, image, left, wide, top - 6, 0.86, start);
	// On its way in, it's white along the front, and some of it gets there first.
	if (t.rises) for (let i = 0; i < 90; i++) {
		const roll = () => (calm ? (i * 0.618) % 1 : Math.random()), y = top - 4 + (calm ? (i * 37) % (ROOM - top) : roll() * (ROOM - top + 20)), ahead = i % 5 ? -26 * roll() ** 2 : roll() * 18, w = i % 5 ? 2 + Math.round(roll() * 6) : 1 + (i % 2);
		block(g, i % 3 ? '#ffffff' : colors[1]!, x(reach + ahead) - (left ? 0 : w), i % 5 ? y : y - roll() * 14, w, i % 5 ? 1 : 1 + (i % 2));
	}
	// Light on it, drifting toward the bank.
	const drift = calm ? 0 : time * 5;
	for (let i = 0; i < reach / 5; i++) { const y = top + (i * 37) % (ROOM - top - 4), at = 4 + ((i * 53 + drift) % (reach - 14)), w = Math.min(4 + (i * 7) % 9, reach - at - 3); block(g, colors[i % 3 ? 0 : 1]!, x(at) - (left ? 0 : w), y, w, 1); }
	// Between shocks there's only a flicker here and there, and that's enough to see it isn't safe.
	for (let i = 0, n = t.live !== null ? reach / 16 : hums ? (calm ? 2 : Math.random() < 0.3 ? 2 : 0) : 0; i < n; i++) {
		const roll = () => (calm ? ((i * 0.37) % 1) : Math.random()), a = roll() * (reach - 10), y = top + roll() * (ROOM - top - 14);
		g.fillStyle = i % 3 ? '#59b8ff' : '#ffffff';
		line(x(a), y, x(a + 6 + roll() * 10), y + (roll() - 0.5) * 18, (px, py) => g.fillRect(px, py, 1, 1));
	}
}
/** What somebody's standing in that fills that end of the room, if they are. */
export const filledAt = (fight: Fight, at: { x: number; y: number }): ThingHere | undefined => fight.things.find((t) => t.fills && (t.lean !== undefined ? past(t, at) < 3 : at.x > (t.fills[0] === 0 ? -1 : t.fills[0] + 4) && at.x < (t.fills[1] === fight.width ? t.fills[1] + 1 : t.fills[1] - 4)));
/** Something under water: a dim shape, and what it breathes out. */
export function sunk(g: Canvas, x: number, y: number, high: number, light: string, time: number, calm: boolean, draw: () => void): void {
	g.save();
	g.globalAlpha *= 0.38 + (calm ? 0 : 0.08 * Math.sin(time * 2));
	draw();
	g.restore();
	for (let i = 0; i < 4; i++) { const up = calm ? i / 4 : (time * 0.5 + i / 4) % 1; block(g, light, Math.round(x - 9 + i * 6 + Math.sin(up * 9 + i) * 2), Math.round(y - high * 0.4 - up * high * 0.7), up < 0.5 ? 1 : 2, up < 0.5 ? 1 : 2); }
}
/** Draws somebody who's gone down into a floor that's soft: this many rows of them, with the edge of it round what's still showing. */
export function bogged(g: Canvas, x: number, y: number, down: number, wide: number, palette: Palette, draw: () => void): void {
	const line = Math.round(y) + 1, half = Math.round(wide / 2) + 2;
	for (const [i, inset] of [0, 2, 5].entries()) block(g, palette[i === 1 ? 'q' : 'k']!, Math.round(x) - half + inset, line - 1 + i, (half - inset) * 2, 1);
	g.save();
	g.beginPath();
	g.rect(Math.round(x) - 60, line - 120, 120, 120);
	g.clip();
	g.translate(0, Math.round(down));
	draw();
	g.restore();
	block(g, palette.k!, Math.round(x) - half + 1, line, (half - 1) * 2, 1);
}
/** Draws somebody up to their waist in it. What's under shows through a little. */
export function wading(g: Canvas, x: number, y: number, up: number, wide: number, [, light]: string[], palette: Palette, time: number, calm: boolean, draw: () => void): void {
	const line = Math.round(y - up), clip = (top: number, tall: number, alpha: number) => { g.save(); g.beginPath(); g.rect(Math.round(x) - 60, top, 120, tall); g.clip(); g.globalAlpha *= alpha; draw(); g.restore(); };
	clip(line - 120, 120, 1);
	clip(line, 60, 0.25);
	const half = Math.round(wide / 2) + (calm ? 1 : 1 + Math.round(Math.sin(time * 6 + x)));
	block(g, palette[light!]!, Math.round(x) - half, line, half * 2, 1);
}
