import type { Worn } from '../rules/content.ts';
import { note, type Notes, type Sheet, stack } from './grids.ts';

// A creature and what it's wearing are two drawings, in art/enemies/ and art/shells/. Put together here, they're a drawing like any
// other, so whatever draws growth draws them too: every pose, white when hit, as an outline behind things, and faded when it's gone.
//
// A creature's frame says how it holds its shell, the way the track walker's frames say how she holds a weapon:
//   shell poised up 9 7      the shell's [poised] drawing if it has one, or else its [up], with the shell's pin at column 9, row 7
// A frame with + after its name goes in front of the shell: fingers round the edge of a door.
// A twist, from art/twists/, sits on the highest part of the shell, or wherever the shell's "top" note says.

const words = (v: Notes[string] = []) => v.filter((w): w is string => typeof w === 'string'), numbers = (v: Notes[string] = []) => v.filter((w): w is number => typeof w === 'number');
const paint = (rows: string[], tone: Record<string, string> = {}) => rows.map((r) => [...r].map((c) => tone[c] ?? c).join(''));

/** What a place's file says a creature wears, in full. */
export const worn = (choice: string | Worn): Worn => (typeof choice === 'string' ? { shell: choice } : choice);
/** Whether it wears anything at all. The eel is all cable, and a nest is its own cabinet. */
export const wears = (kind: Sheet): boolean => Object.values(kind.frames).some((f) => f.notes.shell);
/** The poses a creature has that a shell has no drawing for, and what it wants to do with it in each. */
export const misfits = (kind: Sheet, shell: Sheet): { pose: string; how: string[] }[] => Object.entries(kind.frames).flatMap(([pose, { notes }]) => { const how = words(notes.shell); return how.length && !how.some((h) => shell.frames[h]) ? [{ pose, how }] : []; });

/** One creature in one shell, in every pose. `tone` is what some of the shell's letters turn into, so a line can paint a shell another line has. */
export function wear(kind: Sheet, shell: Sheet, { tone, twist }: { tone?: Record<string, string>; twist?: Sheet } = {}): Sheet {
	const out: Sheet = { notes: { ...kind.notes, ...shell.notes }, frames: {} }, turns = twist ? Object.values(twist.frames) : [];
	let beat = 0;
	for (const [name, { rows, notes }] of Object.entries(kind.frames)) {
		if (name.endsWith('+')) continue;
		const front = kind.frames[`${name}+`]?.rows ?? [], layers = [{ rows, x: 0, y: 0 }], how = words(notes.shell), held = how.map((h) => shell.frames[h]).find(Boolean);
		if (how.length && !held) throw new Error(`It wants to hold its shell ${how.join(' or ')} in [${name}], and there's no such drawing`);
		if (held) {
			const [column = 0, row = 0] = numbers(notes.shell), x = column - note(held.notes, 'pin', 0), y = row - note(held.notes, 'pin', 0, 1);
			const drawn = paint(held.rows, tone), high = drawn.findIndex((r) => /[^.]/.test(r)), across = [...drawn[high]!].flatMap((c, i) => (c === '.' ? [] : [i]));
			const top = numbers(held.notes.top), extra = turns[beat++ % turns.length];
			// Under the shell, so it comes out of it and doesn't sit on it.
			if (extra && !/^(dying[23]|strike)/.test(name)) layers.push({ rows: extra.rows, x: x + (top[0] ?? across[across.length >> 1]!) - note(extra.notes, 'pin', 0), y: y + (top[1] ?? high) - note(extra.notes, 'pin', 0, 1) });
			layers.push({ rows: drawn, x, y });
		}
		layers.push({ rows: front, x: 0, y: rows.length - front.length });
		// It stands on the middle of its bottom row, so what sticks out at one side is matched at the other.
		const { at } = stack(layers), spots = [...at.keys()].map((k) => k.split(',').map(Number) as [number, number]), wide = rows[0]!.length;
		const side = Math.max(0, ...spots.map(([x]) => Math.max(-x, x - wide + 1))), up = Math.max(0, ...spots.map(([, y]) => -y));
		if (spots.some(([, y]) => y >= rows.length)) throw new Error(`Its shell goes through the floor in [${name}]`);
		const cord = numbers(notes.cord);
		out.frames[name] = {
			notes: cord.length ? { cord: [cord[0]! + side, cord[1]! + up] } : {},
			rows: Array.from({ length: rows.length + up }, (_, j) => Array.from({ length: wide + side * 2 }, (_, i) => at.get(`${i - side},${j - up}`) ?? '.').join(''))
		};
	}
	return out;
}

/** Puts creatures in what they're wearing, and takes them out of it again. Each is made once, the first time it's needed. */
export class Wardrobe {
	readonly #made = new Map<string, Sheet>();
	constructor(private art: { enemies: Record<string, Sheet>; shells: Record<string, Sheet>; twists: Record<string, Sheet> }) {}
	/** Its drawing, and a name for it that no other gets. Without anything on, it's the one in art/enemies/. */
	of(kind: string, choice?: string | Worn, twist?: string): { id: string; sheet: Sheet } {
		const bare = this.art.enemies[kind]!;
		if (!choice || !wears(bare)) return { id: kind, sheet: bare };
		const { shell, tone } = worn(choice), id = [kind, shell, ...Object.entries(tone ?? {}).flat(), twist ?? ''].join('/');
		let sheet = this.#made.get(id);
		if (!sheet) this.#made.set(id, sheet = wear(bare, this.art.shells[shell]!, { tone, twist: twist === undefined ? undefined : this.art.twists[twist] }));
		return { id, sheet };
	}
	/** A nest in something that's drawn [whole] and [grown]. Once it's dead there's only the thing, which stays. */
	into(thing: string, { notes, frames }: Sheet): { id: string; sheet: Sheet } {
		const id = `into/${thing}`, grown = frames.grown!, whole = frames.whole!;
		let sheet = this.#made.get(id);
		if (!sheet) this.#made.set(id, sheet = { notes: { see: [58], rests: [9], ...notes, foot: [0] }, frames: { move1: grown, move2: grown, dying1: whole, dying2: whole, dying3: whole } });
		return { id, sheet };
	}
	/** The creature with nothing on. */
	bare(kind: string): Sheet { return this.art.enemies[kind]!; }
	/** The shell with nobody in it. */
	shell(choice?: string | Worn): { id: string; sheet: Sheet } | null {
		if (!choice) return null;
		const { shell, tone } = worn(choice), id = ['shell', shell, ...Object.entries(tone ?? {}).flat()].join('/'), drawn = this.art.shells[shell]!;
		let sheet = this.#made.get(id);
		if (!sheet) this.#made.set(id, sheet = tone ? { ...drawn, frames: Object.fromEntries(Object.entries(drawn.frames).map(([name, f]) => [name, { ...f, rows: paint(f.rows, tone) }])) } : drawn);
		return { id, sheet };
	}
}
