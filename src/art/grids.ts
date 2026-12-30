// Art is text: one character for each pixel, in grids with a name. Notes come before the pixels they belong to.
//
//   # A comment.
//   feet 24                a note for the whole file: a name, then words or numbers
//
//   [walk1]                a frame
//   weapon down 13 21      a note for this frame
//   ..kk..                 its pixels. A dot is see-through, and the letters are in art/palette.txt
//   .kyyk.

export type Notes = Record<string, (string | number)[]>;
export interface Frame { rows: string[]; notes: Notes }
export interface Sheet { notes: Notes; frames: Record<string, Frame> }
/** Letters and their colors. */
export type Palette = Record<string, string>;

const words = (line: string) => line.trim().split(/\s+/);
const value = (word: string) => (/^-?\d+(\.\d+)?$/.test(word) ? Number(word) : word);

export function readSheet(text: string): Sheet {
	const sheet: Sheet = { notes: {}, frames: {} };
	let frame: Frame | null = null;
	for (const line of text.split(/\r?\n/)) {
		if (!line.trim() || line.startsWith('#')) continue;
		const name = /^\[(.+)\]$/.exec(line.trim())?.[1];
		if (name) {
			if (sheet.frames[name]) throw new Error(`Two frames are called ${name}`);
			frame = sheet.frames[name] = { rows: [], notes: {} };
		} else if (/\s/.test(line.trim())) {
			const [key, ...rest] = words(line);
			(frame ?? sheet).notes[key!] = rest.map(value);
		} else if (frame) frame.rows.push(line.trim());
		else throw new Error(`"${line}" comes before the first frame`);
	}
	return sheet;
}

export function readPalette(text: string): Palette {
	const palette: Palette = {};
	for (const line of text.split(/\r?\n/)) {
		const [letter, color] = words(line);
		if (letter?.length !== 1 || !color || !/^#[0-9a-f]{6}$/i.test(color)) continue;
		if (palette[letter]) throw new Error(`Two colors in the palette are called ${letter}`);
		palette[letter] = color;
	}
	return palette;
}

/** A number from a note, or what to use when the file doesn't say. */
export function note(notes: Notes, name: string, or: number, place = 0): number {
	const v = notes[name]?.[place];
	return typeof v === 'number' ? v : or;
}

/** A drawing with a view through it, the way that looks at this hour. It's drawn by day, and the note for the hour says what each color turns into. */
export function atHour(rows: string[], notes: Notes, hour: string): string[] {
	const [x, y, wide, high] = notes.out as [number, number, number, number], all = notes[hour]!.map(String), turns = new Map(all.flatMap((from, i): [string, string][] => (i % 2 ? [] : [[from, all[i + 1]!]])));
	return rows.map((row, j) => (j < y || j >= y + high ? row : row.slice(0, x) + row.slice(x, x + wide).replace(/./g, (letter) => turns.get(letter) ?? letter) + row.slice(x + wide)));
}

export interface Layer { rows: string[]; x: number; y: number }
/** One flat picture, as big as what's drawn in it. `at` has its letters a row at a time, with nothing where it's empty. */
export interface Picture { x: number; y: number; width: number; height: number; at: string[] }

/** Puts grids on top of each other, later ones over earlier ones. `outline` is the letter for a one-pixel line around the lot. */
export function stack(layers: Layer[], outline?: string): Picture {
	// Room for all of it and a line round it, and then only as much as has anything in it.
	const x = Math.min(...layers.map((l) => l.x)) - 1, y = Math.min(...layers.map((l) => l.y)) - 1, wide = Math.max(...layers.map((l) => l.x + Math.max(0, ...l.rows.map((r) => r.length)))) + 1 - x, high = Math.max(...layers.map((l) => l.y + l.rows.length)) + 1 - y;
	const all = Array<string>(Math.max(0, wide * high) || 0).fill('');
	for (const l of layers) l.rows.forEach((row, j) => { for (let i = 0, k = (l.y + j - y) * wide + l.x - x; i < row.length; i++, k++) if (row[i] !== '.') all[k] = row[i]!; });
	if (outline) { const drawn = all.flatMap((letter, k) => (letter ? [k] : [])); for (const k of drawn) for (const next of [k + 1, k - 1, k + wide, k - wide]) all[next] ||= outline; }
	let left = wide, right = -1, top = high, low = -1;
	all.forEach((letter, k) => { if (letter) { const i = k % wide, j = (k - i) / wide; left = Math.min(left, i); right = Math.max(right, i); top = Math.min(top, j); low = Math.max(low, j); } });
	if (right < 0) return { x: 0, y: 0, width: 0, height: 0, at: [] };
	const width = right - left + 1, at: string[] = [];
	for (let j = top; j <= low; j++) at.push(...all.slice(j * wide + left, j * wide + left + width));
	return { x: x + left, y: y + top, width, height: low - top + 1, at };
}
