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

export interface Layer { rows: string[]; x: number; y: number }
/** Pixels by place, as one flat picture. Later layers cover earlier ones. */
export interface Picture { x: number; y: number; width: number; height: number; at: Map<string, string> }

/** Puts grids on top of each other. `outline` is the letter for a one-pixel line around the lot. */
export function stack(layers: Layer[], outline?: string): Picture {
	const at = new Map<string, string>();
	for (const { rows, x, y } of layers) rows.forEach((row, j) => [...row].forEach((letter, i) => { if (letter !== '.') at.set(`${x + i},${y + j}`, letter); }));
	const drawn = [...at.keys()].map((k) => k.split(',').map(Number) as [number, number]), filled = [...drawn];
	if (outline) for (const [x, y] of drawn) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
		const k = `${x + i},${y + j}`;
		if (!at.has(k)) { at.set(k, outline); filled.push([x + i, y + j]); }
	}
	const xs = filled.map(([x]) => x), ys = filled.map(([, y]) => y), left = Math.min(...xs), top = Math.min(...ys);
	return filled.length ? { x: left, y: top, width: Math.max(...xs) - left + 1, height: Math.max(...ys) - top + 1, at } : { x: 0, y: 0, width: 0, height: 0, at };
}
