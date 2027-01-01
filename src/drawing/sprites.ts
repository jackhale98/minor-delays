import type { Art } from '../art/check.ts';
import { atHour, type Frame, type Layer, note, type Palette, type Picture, type Sheet, stack } from '../art/grids.ts';
import type { Shades } from '../art/places.ts';
import type { Light, Pose } from './pose.ts';
import { washer } from './washer.ts';

/** A drawing ready to put on screen. `x` and `y` are where its top left goes, from the spot it stands on. */
export interface Sprite { image: HTMLCanvasElement; x: number; y: number }
/** `struck` is white all over but keeps its ink, so an outline and a dark inside stay dark. `edge` is only the outline, for whoever is behind something, `rim` is that in white, for whoever's been hit and doesn't know it yet, and `ink` is that for when it's something pale. `fed` is the same in the color of a feeder's cord, and `lit` in white. `soft` is only the growth in it, none of it bright, for one that's asleep. `back` is one with its back turned and a light beyond it. */
export type Look = 'plain' | 'white' | 'struck' | 'dim' | 'edge' | 'rim' | 'ink' | 'fed' | 'lit' | 'soft' | 'back' | 'paper' | 'cloth';
/** Something made over in other colors, from its lightest to its darkest. The outline and the eyes stay as they are. */
const MADE: Partial<Record<Look, string>> = { paper: 'wmMq', cloth: 'wwcC' };

const LIGHTS: readonly Light[] = ['low', 'some', 'more', 'full'];

export function blank(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
	const c = document.createElement('canvas');
	Object.assign(c, { width: Math.max(1, width), height: Math.max(1, height) });
	const g = c.getContext('2d')!;
	g.imageSmoothingEnabled = false;
	return [c, g];
}
const glows = new Map<string, HTMLCanvasElement>();
/** A round light that fades to nothing at its edge. Each is made once. */
export function glow(color: string, r: number): HTMLCanvasElement {
	const made = glows.get(color + r);
	if (made) return made;
	const [c, g] = blank(r * 2, r * 2), fade = g.createRadialGradient(r, r, 0, r, r, r);
	fade.addColorStop(0, color);
	fade.addColorStop(1, 'transparent');
	g.fillStyle = fade;
	g.fillRect(0, 0, r * 2, r * 2);
	glows.set(color + r, c);
	return c;
}
const inks = new Map<string, readonly number[]>();
/** A color as three numbers. */
function ink(color: string): readonly number[] {
	let made = inks.get(color);
	if (!made) { const all = color.length < 7 ? color.replace(/\w/g, '$&$&') : color; inks.set(color, made = [1, 3, 5].map((i) => parseInt(all.slice(i, i + 2), 16))); }
	return made;
}
/** Colors in a picture. Everything is drawn facing right and mirrored for left, around the spot it stands on. Its pixels go in all at once, because one at a time holds a phone up in the middle of a fight. */
function paint(p: Picture, palette: Palette, shades: Shades, left: boolean, look: Look): Sprite {
	const [image, g] = blank(p.width, p.height), all = g.createImageData(image.width, image.height);
	const inside = (i: number, j: number) => i >= 0 && i < p.width && !!p.at[j * p.width + i];
	const made = MADE[look], over = (letter: string) => { const [r, g, b] = ink(palette[letter] ?? '#f0f'), light = (r! * 3 + g! * 6 + b!) / 2550; return palette[made![light > 0.68 ? 0 : light > 0.45 ? 1 : light > 0.25 ? 2 : 3]!]!; };
	p.at.forEach((letter, k) => {
		if (!letter) return;
		const i = k % p.width, j = (k - i) / p.width;
		if ((look === 'edge' || look === 'rim' || look === 'ink' || look === 'fed' || look === 'lit') && inside(i, j + 1) && inside(i, j - 1) && inside(i + 1, j) && inside(i - 1, j)) return;
		if (look === 'soft' && !'pPh'.includes(letter)) return;
		const color = made ? (letter === 'k' ? palette.k! : over(letter)) : look === 'back' ? palette[letter === 'k' ? 'k' : !inside(i, j - 2) ? 'g' : !inside(i, j - 3) ? 'n' : 'pPdh'.includes(letter) ? 'd' : 'K']! : look === 'soft' ? palette.p! : look === 'white' || look === 'rim' || (look === 'struck' && letter !== 'k') ? '#fff' : look === 'edge' ? '#cfe0d8' : look === 'ink' ? palette.k! : look === 'fed' ? palette.o! : look === 'lit' ? palette.l! : palette[look === 'dim' ? shades[letter]?.[1] ?? letter : letter] ?? '#f0f', [red, green, blue] = ink(color), to = (j * image.width + (left ? p.width - 1 - i : i)) * 4;
		all.data[to] = red!; all.data[to + 1] = green!; all.data[to + 2] = blue!; all.data[to + 3] = 255;
	});
	g.putImageData(all, 0, 0);
	return { image, x: left ? -(p.x + p.width) : p.x, y: p.y };
}

/** Makes each drawing once, the first time it's needed. */
export class Sprites {
	readonly #made = new Map<string, Sprite>();
	/** The last one worked out. It's often wanted again straight away, facing the other way or in another color. */
	#last: { key: string; picture: Picture } | null = null;
	constructor(readonly art: Art) {}

	/** The line's three colors on the map, for anything with `lined` in its notes: those are painted in them, wherever they stand. */
	line: readonly string[] | undefined;

	#make(key: string, picture: () => Picture, left: boolean, look: Look, palette = this.art.palette): Sprite {
		const name = `${key}/${left}/${look}`;
		let made = this.#made.get(name);
		if (!made) {
			if (this.#last?.key !== key) this.#last = { key, picture: picture() };
			this.#made.set(name, made = paint(this.#last.picture, palette, this.art.shades, left, look));
		}
		return made;
	}
	/** Things and tools. The hour only matters to a thing with a view through it. */
	still(kind: 'things' | 'tools', id: string, frame: string, left = false, look: Look = 'plain', hour = 'day'): Sprite { const sheet = this.art[kind][id]!; return this.#stands(`${kind}/${id}`, sheet, frame, left, look, sheet.notes.out && sheet.notes[hour] ? hour : ''); }
	/** The pressure washer. */
	washer(way: 'side' | 'front' | 'back', has: number, turn: 1 | 2, shudders: boolean, left: boolean): Sprite {
		const sheet = this.art.tools.washer!, level = Math.round(has * 12);
		return this.#make(`washer/${way}/${level}/${turn}/${shudders}`, () => { const rows = washer(sheet, way, level / 12, turn, shudders); return stack([{ rows, x: -Math.floor(rows[0]!.length / 2), y: -rows.length }], 'k'); }, left, 'plain');
	}
	/** Growth, in whatever it's wearing. */
	growth({ id, sheet }: { id: string; sheet: Sheet }, frame: string, left = false, look: Look = 'plain'): Sprite { return this.#stands(`enemies/${id}`, sheet, frame, left, look); }
	/** A tool in the case they all lie in, with its lamp on or off. */
	cased(tool: string, lit: boolean, look: Look = 'plain'): Sprite {
		return this.#make(`case/${tool}/${lit}`, () => {
			const { notes, frames } = this.art.tools.case!, { back, front } = frames as Record<string, Frame>, foot = note(notes, 'foot', 0), floor = foot - front!.rows.length;
			const on = (rows: string[], y: number): Layer => ({ rows, x: -Math.floor(rows[0]!.length / 2), y: y - rows.length });
			return stack([on(back!.rows, floor), ...(lit ? [on(frames.lit!.rows, floor - back!.rows.length + frames.lit!.rows.length)] : []), on(this.art.things[tool]!.frames.whole!.rows, floor + note(notes, 'sunk', 0)), on(front!.rows, foot)]);
		}, false, look);
	}
	/** They stand on the middle of their bottom row. */
	#stands(key: string, sheet: Sheet, frame: string, left: boolean, look: Look, hour = ''): Sprite {
		const [u, U, i] = (sheet.notes.lined && this.line) || [];
		return this.#make(`${key}/${frame}${hour && `/${hour}`}${u ?? ''}`, () => {
			const f = sheet.frames[frame] ?? Object.values(sheet.frames)[0]!, rise = note(sheet.notes, 'rise', 0), foot = note(sheet.notes, 'foot', 0), drawn = hour ? atHour(f.rows, sheet.notes, hour) : f.rows;
			const rows = [...Array<string>(rise).fill(drawn[0]!), ...drawn];
			return stack([{ rows, x: -Math.floor(rows[0]!.length / 2), y: foot - rows.length }], sheet.notes.outline ? String(sheet.notes.outline[0]) : undefined);
		}, left, look, u ? { ...this.art.palette, u, U: U!, i: i! } : undefined);
	}
	/** Every drawing someone and some growth could need, facing both ways, so none has to be made in the middle of things. `feeds` is whatever's in there for growth to feed on, which leaves some of its light in it. It stops for breath after each one. */
	*all(id: string, weapon: string, growth: readonly { id: string; sheet: Sheet }[], feeds: readonly string[] = []): Generator<void> {
		const { frames } = this.art.people[id]!;
		for (const g of growth) for (const name of Object.keys(g.sheet.frames)) for (const left of [false, true]) for (const look of ['plain', 'struck', ...(feeds.length ? ['lit'] as const : [])] as const) { this.growth(g, name, left, look); yield; }
		for (const t of feeds) for (const name of Object.keys(this.art.things[t]!.frames)) { this.still('things', t, name); yield; }
		for (const [name, { notes }] of Object.entries(frames)) if (!notes.weapon || this.art.weapons[weapon]!.frames[notes.weapon[0]!]) for (const light of notes.lantern ? LIGHTS : LIGHTS.slice(0, 1)) for (const left of [false, true]) {
			// She's only ever in the middle of a shot with the flash showing, and goes white for a moment when she's hit.
			const pose = { frames: [name], left, light, flash: name === 'fire2' };
			this.person(id, weapon, pose);
			yield;
			if (name === 'hurt' || name === 'thrown') { this.person(id, weapon, pose, 'white'); yield; }
		}
	}
	/** The first of them there's a drawing for, along with one of what she's holding if she's holding it in that. Otherwise she just stands there. */
	#frame(id: string, pose: Pose, weapon?: string): string {
		const { frames } = this.art.people[id]!, tool = weapon ? this.art.weapons[weapon]?.frames : undefined;
		const has = (f: string) => { const held = frames[f]?.notes.weapon; return !!frames[f] && (!held || !tool || !!tool[held[0]!]); };
		return pose.frames.find(has) ?? Object.keys(frames).find(has)!;
	}
	/** Where the middle of the bottom of something she holds up goes, from the spot she stands on. */
	holds(id: string, pose: Pose): { x: number; y: number } {
		const sheet = this.art.people[id]!, frame = sheet.frames[this.#frame(id, pose)]!, x = note(frame.notes, 'holds', 0) - note(sheet.notes, 'feet', 0);
		return { x: pose.left ? -1 - x : x, y: note(frame.notes, 'holds', 0, 1) - frame.rows.length };
	}
	/** Where the hand that has someone's tool is, from the spot they stand on. Null when they've put it away. */
	grip(id: string, pose: Pose): { x: number; y: number } | null {
		const sheet = this.art.people[id]!, frame = sheet.frames[this.#frame(id, pose)]!, held = frame.notes.weapon, x = Number(held?.[1]) - note(sheet.notes, 'feet', 0);
		return held ? { x: pose.left ? -1 - x : x, y: Number(held[2]) - frame.rows.length } : null;
	}
	/** Where the tip of someone's tool is, from the spot they stand on. Null when their hands are empty. */
	tip(id: string, weapon: string, pose: Pose): { x: number; y: number } | null {
		const sheet = this.art.people[id]!, frame = sheet.frames[this.#frame(id, pose, weapon)]!, held = frame.notes.weapon, drawing = held && this.art.weapons[weapon]!.frames[held[0]!];
		if (!drawing?.notes.muzzle) return null;
		const x = Number(held![1]) - note(drawing.notes, 'pin', 0) + note(drawing.notes, 'muzzle', 0) - note(sheet.notes, 'feet', 0);
		return { x: pose.left ? -1 - x : x, y: Number(held![2]) - note(drawing.notes, 'pin', 0, 1) + note(drawing.notes, 'muzzle', 0, 1) - frame.rows.length };
	}
	/** Someone, with whatever is in their hands: the weapon behind them, if they have one, the lantern in front, and one dark outline round it all. */
	person(id: string, weapon: string, pose: Pose, look: Look = 'plain'): Sprite {
		const sheet = this.art.people[id]!, name = this.#frame(id, pose, weapon), frame = sheet.frames[name]!;
		return this.#make(`people/${id}/${name}/${weapon}/${pose.light}/${pose.flash}`, () => {
			const feet = note(sheet.notes, 'feet', 0), floor = frame.rows.length, layers: Layer[] = [], held = frame.notes.weapon, lantern = frame.notes.lantern;
			const pin = (f: Frame, x: number, y: number, name = 'pin'): Layer => ({ rows: f.rows, x: x - note(f.notes, name, 0), y: y - note(f.notes, name, 0, 1) });
			if (held && weapon) {
				const drawings = this.art.weapons[weapon]!.frames, f = drawings[held[0]!]!, hand = pin(f, Number(held[1]), Number(held[2]));
				layers.push(hand);
				if (pose.flash && drawings.flash && f.notes.muzzle) layers.push(pin(drawings.flash, hand.x + note(f.notes, 'muzzle', 0), hand.y + note(f.notes, 'muzzle', 0, 1)));
			}
			layers.push({ rows: frame.rows, x: 0, y: 0 });
			if (lantern) {
				const { frames, notes } = this.art.tools.lantern!;
				// A frame can ask for its own drawing of the lantern, such as one that's flying. Otherwise it shows the charge.
				const own = typeof lantern[0] === 'string' ? frames[lantern[0]] : undefined, [x, y] = own ? lantern.slice(1) : lantern, f = own ?? frames[pose.light]!, at = f.notes.pin ? f.notes : notes;
				layers.push({ rows: f.rows, x: Number(x) - note(at, 'pin', 0), y: Number(y) - note(at, 'pin', 0, 1) });
			}
			return stack(layers.map((l) => ({ ...l, x: l.x - feet, y: l.y - floor })), 'k');
		}, pose.left, look);
	}
}
