import type { Frame, Notes, Palette, Sheet } from '../art/grids.ts';
import { block } from './paint.ts';

// A plaque, a book or a sheet of paper up close. The drawing stretches to fit what's written on it, by repeating some of its rows and columns.

/** What a thing she can read looks like up close. Several can share a page: `reads` in a thing's drawing says whose, then the colors that are different on it, two by two. Without that it's the one with the thing's own name. */
export function upClose({ pages, things }: { pages: Record<string, Sheet>; things: Record<string, Sheet> }, thing: string): Frame | undefined {
	const [page = thing, ...tone] = (things[thing]?.notes.reads ?? []).map(String), whole = pages[page]?.frames.whole, turns = new Map(tone.flatMap((from, i): [string, string][] => (i % 2 ? [] : [[from, tone[i + 1]!]])));
	return whole && turns.size ? { ...whole, rows: whole.rows.map((row) => row.replace(/./g, (letter) => turns.get(letter) ?? letter)) } : whole;
}

/** Which of a drawing's rows or columns to use, in order, to make it `size` long: all its own, and the stretches that can repeat doing so in turn. */
export function spread(count: number, runs: readonly (readonly number[])[], size: number): number[] {
	const out: number[] = [], more = Math.max(0, size - count);
	let given = 0;
	for (let i = 0; i < count; i++) {
		out.push(i);
		runs.forEach(([from, to], k) => {
			if (i !== to) return;
			const add = k === runs.length - 1 ? more - given : Math.floor(more / runs.length);
			given += add;
			for (let j = 0; j < add; j++) out.push(from! + (j % (to - from! + 1)));
		});
	}
	return out;
}
const lots = (notes: Notes, name: string, size: number): number[][] => { const n = (notes[name] ?? []) as number[]; return Array.from({ length: Math.floor(n.length / size) }, (_, i) => n.slice(i * size, (i + 1) * size)); };

export interface Room { width: number; height: number }
export interface Box { x: number; y: number; w: number; h: number }
/**
 * How a page comes out in the room there is, in the game's own pixels. `tall` says how many rows the words in each box take up at the width they get.
 * `fits` is whether that was enough. If it wasn't, the page is as tall as it can be.
 */
export function lay({ rows, notes }: Frame, room: Room, tall: (widths: number[]) => number[]): { rows: string[]; boxes: Box[]; fits: boolean } {
	const [top, right, bottom, left] = notes.clear as [number, number, number, number], high = rows.length, wide = rows[0]!.length, most = room.height - top - bottom;
	const xs = spread(wide, lots(notes, 'across', 2), Math.min(notes.wide![0] as number, room.width - left - right)), at = (column: number) => xs.indexOf(column), pages = lots(notes, 'page', 4);
	const across = pages.map(([l, , r]) => xs.lastIndexOf(r! - 1) + 1 - at(l!)), words = tall(across), over = (i: number) => pages[i]![1]! + high - pages[i]![3]!;
	const needs = Math.max(high, ...words.map((h, i) => h + over(i)), Math.round(xs.length * (pages.length > 1 ? 0.42 : 0.5))), ys = spread(high, lots(notes, 'down', 2), Math.max(high, Math.min(most, needs)));
	return { rows: ys.map((y) => xs.map((x) => rows[y]![x]).join('')), boxes: pages.map(([l, t], i) => ({ x: at(l!), y: t!, w: across[i]!, h: ys.length - over(i) })), fits: Math.max(high, ...words.map((h, i) => h + over(i))) <= most };
}

/** What goes over a page's edges, such as her hands, and where. */
export function holding(notes: Notes, hands: Record<string, Frame>, size: Room): { rows: string[]; x: number; y: number }[] {
	return Object.entries(hands).flatMap(([name, { rows }]) => {
		const [a, b] = (notes[name] ?? []) as number[];
		if (a === undefined) return [];
		return [b === undefined ? { rows, x: Math.round((size.width - rows[0]!.length) / 2), y: a } : { rows, x: a < 0 && name === 'right' ? size.width + a : a, y: size.height + b }];
	});
}

/** Puts a drawing on a canvas of its own size. */
export function show(canvas: HTMLCanvasElement, rows: string[], palette: Palette): void {
	Object.assign(canvas, { width: rows[0]!.length, height: rows.length });
	const g = canvas.getContext('2d')!;
	rows.forEach((row, y) => [...row].forEach((letter, x) => { if (letter !== '.') block(g, palette[letter]!, x, y, 1, 1); }));
}
