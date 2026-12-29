import { type Notes, note, type Palette } from '../art/grids.ts';
import { clamp } from '../rules/hits.ts';
import type { ThingHere } from '../rules/state.ts';
import { block, type Canvas, oval } from './paint.ts';
import { glow } from './sprites.ts';

// The way up to the street, while there's a bus up there: the light that comes down it, and her on her way up.

/** Seconds from picking a bus to being on it, how much of that it takes the picture to go dark, and how far up the steps she's gone by then. */
export const CLIMB = { lasts: 1.1, dark: 0.4, up: 34 };
/** What color comes down the stairs at each hour, and how much of it. After dark it's from a streetlight. */
const STREET: Record<string, [string, number]> = { day: ['w', 0.52], dusk: ['o', 0.44], night: ['a', 0.36] };

/** How far over the steps there's light in the air. */
const AIR = 26;
/** How far up them it's as bright as it gets. */
const LONG = 64;

/** Where the steps start from, how far along and up each one is, and which way they go: -1 to the left, 1 to the right. */
const steps = (t: ThingHere, { climbs }: Notes) => { const [x, y, wide, high] = climbs!.map(Number) as [number, number, number, number]; return { x: t.x + x, y: t.y + y, wide: Math.abs(wide), high, way: wide < 0 ? 1 : -1 }; };
/** Whether they go up to the left. */
export const leftward = (notes: Notes): boolean => Number(notes.climbs![2]) > 0;

/** Where she is by now, on her way from wherever she was to the bottom step and then up. `gone` is from 0 to 1. */
export function climbing(t: ThingHere, notes: Notes, from: { x: number; y: number }, gone: number): { x: number; y: number; walked: number } {
	const { x, y, wide, high, way } = steps(t, notes), to = Math.hypot(x - from.x, y - from.y), walked = clamp(gone, 0, 1) * (to + CLIMB.up), up = Math.max(0, walked - to), part = to > 0 ? Math.min(1, walked / to) : 1;
	return { x: from.x + (x - from.x) * part + up * way, y: from.y + (y - from.y) * part - up * high / wide, walked };
}

/** What comes down from the street. `street` is how far past the bottom step it reaches, and how deep the steps are. `lamp` is a lamp of its own, for once it's dark. */
export function shines(g: Canvas, palette: Palette, t: ThingHere, notes: Notes, sky: string, left: number, columns: number): void {
	const { x, wide, high, way } = steps(t, notes);
	if (notes.street) {
		const [color, much] = STREET[sky] ?? STREET.night!, past = note(notes, 'street', 0), deep = note(notes, 'street', 0, 1), far = t.y - deep;
		// How far up the steps each column is, from past the bottom one to the edge of the screen.
		const end = way < 0 ? x - Math.floor(left) : Math.floor(left) + columns - x;
		for (let up = -past; up < end; up++) {
			// It fades in steps, the way a lamp does everywhere else.
			const at = way < 0 ? x - 1 - up : x + up, strong = Math.ceil(clamp((up + past) / (LONG + past), 0, 1) * 6) / 6, rise = Math.max(0, Math.ceil(up / wide)) * high, over = Math.max(0, -up), row = far - rise + Math.round(over * 0.2);
			g.globalAlpha = much * strong;
			block(g, palette[color]!, at, row, 1, Math.max(0, deep - Math.round(over * 0.55)));
			// And what's in the air over them.
			const air = Math.max(0, AIR - Math.round(over * AIR / past));
			g.globalAlpha = much * strong * 0.25;
			block(g, palette[color]!, at, row - air, 1, air);
		}
	}
	if (notes.lamp && sky !== 'day') {
		const lamp = { x: t.x + note(notes, 'lamp', 0), y: t.y + note(notes, 'lamp', 0, 1), reach: note(notes, 'lamp', 0, 2) }, light = glow(palette.a!, lamp.reach);
		g.globalAlpha = 0.5;
		g.drawImage(light, Math.round(lamp.x - lamp.reach), Math.round(lamp.y - lamp.reach));
		g.globalAlpha = 0.14;
		for (const r of [30, 22, 14]) oval(g, palette.a!, x + 4, t.y - 12, r, r * 0.4);
	}
	g.globalAlpha = 1;
}
