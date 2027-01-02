import { wayRound } from '../rules/cars.ts';
import { stands as holds } from '../rules/builds.ts';
import type { Standing } from '../rules/content.ts';
import { hash } from '../rules/random.ts';
import { type Frame, note, type Palette, type Sheet } from './grids.ts';
import type { Riders } from './ride.ts';

// A place is drawn once, as bays that stand side by side, with other drawings on top of them. Each letter has a color for full
// light, one for the edge of the light and one for the dark, so the same drawing does for a dark station, a lit one, and a dark car
// with one lamp still going.

/** For each letter: its color in the dark, at the edge of the light, in the light, and what it turns into when it's soaked. */
export type Shades = Record<string, [string, string, string, string]>;
/** What a piece of a room at home waits for: something she's brought home, how many stations she's lit, or how many stations' pages she's read. */
export interface Waits extends Standing { has?: string; lit?: number; read?: number }
export interface Layout {
	width: number;
	/** Side by side from the left: the bay, then whatever is on top of it. */
	bays: string[][];
	floor: string[];
	/** The bays whose strip of lights still works in the dark. */
	working?: number[];
	/** On top of all that. In a place that turns, `only` is for what's gone once it has, or what's there from then on. In the end of one, it's for what's there until the nests are gone, or once they are. */
	also?: ({ draw: string; x: number; y: number; only?: 'before' | 'after' | 'nests' | 'cleared' } & Waits)[];
	/** What's beyond each end, where nobody can go. The first of each is the nearest. */
	past?: { left?: string[]; right?: string[] };
	/** Things that look different at this station, by the drawing they use instead. */
	looks?: Record<string, string>;
	/** The growth that closes off the rest of the room, in one that's only part of it. */
	shuts?: string;
	/** What some of those turn into when the lights come on. */
	lit?: Record<string, string>;
	/** The row where the floor of the platform across the tracks starts, if there is one. */
	across?: number;
	/** The sky from its place's windows.json: through the holes in its walls, or over it when it hasn't any. */
	sky?: 'windows' | 'open';
	/** Its ends and doorways that look different in this room, by the drawing they use instead. It's an empty one for a doorway or an end that something else in the room draws. */
	ends?: Record<string, string>;
	light?: Light;
	/** At home: what the light is like by then, on top of that. The last that fits is used. */
	lights?: (Light & Waits)[];
	/** Lamps nearer the floor, for a room lit in patches. */
	pools?: (Pool & Waits)[];
	/** How far past its right end there's something to see, so the picture goes on that far. */
	shows?: number;
	/** The same past its left end, so she isn't right at the edge of the screen when she's up against the wall. */
	before?: number;
	/** All of it's there to be seen at once, so the picture never goes along with her. It's in the middle of what the notch and the buttons leave. */
	still?: boolean;
	/** What stands in the room only to be looked at, from art/things. The rules know nothing of it. */
	stands?: (Stand & Waits)[];
}
/** A long low patch of light on the floor: its middle, how wide the row of lamps over it is, and how far past them it reaches. */
export interface Pool { x: number; y: number; wide: number; reach: number }
export interface Stand { draw: string; x: number; y: number }
/** What the light is like in a room that isn't the usual gray. */
export interface Light {
	/** Everything is lit, from one end to the other. */
	bright?: boolean;
	/** Evening: nothing's darker than it is at the edge of a lamp's light. */
	dusk?: boolean;
	/** The power's on, even where it's dim, so whatever is only there with the lights on is there. */
	on?: boolean;
	/** The color each color turns into, so lamps of another color need no drawings of their own. */
	tone?: Record<string, string>;
	/** The color of the dark, as a letter. */
	night?: string;
}
/** Daylight through the windows: the rows of floor it falls on, how far it slants for each row, and the colors it turns things. */
export interface Sun { /** By day nothing in here is quite dark. */ day?: boolean; from: number; to: number; slant: number; tone?: Record<string, string> }
/** What people bring with them, whichever station is home. Each piece turns up once enough stations are lit. With `up` or `until`, it's only there with a piece she's built, or without it. */
export interface Camp {
	/** With `across`, it stands on the far platform, and `y` is counted from there. A station without one goes without the piece. */
	pieces: ({ draw: string; x: number; y: number; lit?: number; /** One of the things to bring home, which has to be there. */ has?: string; across?: boolean } & Standing)[];
	/** What the things there look like by then. The last that fits is used. With `dark`, only while the lights are out. */
	looks: ({ thing: string; draw: string; lit?: number; has?: string; /** How many stations' pages she's read. */ read?: number; /** Which of the room's `roams` it has to be. */ roam?: number; dark?: boolean } & Standing)[];
	/** The same for what stands in the room for show, in front of the trains. With `every` and `to`, it's repeated along the room. People have an "only lit" note, and hide when she throws the switch. */
	stands: (Stand & Standing & { lit?: number; has?: string; roam?: number; every?: number; to?: number })[];
	/** How much light there is by then: the bays whose strips work, or all of it. The last that fits is used. */
	lights: { lit?: number; working?: number[]; bright?: boolean }[];
	/** Where it's brighter until then. With `always`, it has its own power, so it's still there when she throws the switch. */
	pools: (Pool & Standing & { lit?: number; has?: string; always?: boolean })[];
	/** Who's in the car on a quiet ride, and who's waiting on the platforms. */
	riders: Riders;
}
/** One way for a room to have turned out. Every list is a deck. Each room shuffles it and takes what it needs from the top, so nothing turns up in it twice. */
export interface Kind {
	/** The rooms from content/rooms/ it's for. Without this, any that are left. */
	rooms?: string[];
	/** The one thing that happened here, and the kind of slot it goes in: "wide+in-window@bay". */
	events: string[];
	/** What the other bays can be: two that are the worse for wear, then plain ones. */
	worn: string[]; plain: string[]; doors: string[];
	/** Smaller growth, near the event. How many of them depends on how full the train is. */
	growth?: string[];
	/** How many of its lights work, out of ten. */
	works: number;
	/** What goes over every slot of a kind, such as the mark the tide left. */
	over?: Record<string, string>;
	/** For each way round: what's missing from each slot, and what's on the floor because of it. */
	gaps?: Record<string, string>[]; also?: Layout['also'][];
	/** Its own floor and its own light, if they aren't the usual ones. Things that look different in it, by the drawing they use instead, such as what's on its screens. */
	floor?: string[]; light?: Light; looks?: Record<string, string>;
}
/** What a kind of room can be made of. */
export interface Kit {
	width: number; floor: string[];
	/** The slots from left to right. A car with an even number takes the first and one with an odd number the second. */
	ways: string[][];
	/** The strip of lights for each kind of slot. */
	lamps: Record<string, string>;
	kinds: Record<string, Kind>;
	/** Rooms laid out by hand, by name. These are the rare ones, so how many are listed is how often they turn up. */
	finds?: Record<string, Omit<Layout, 'width' | 'floor'>>;
}
/** A folder's kit.json. */
export type Rooms = Record<string, Layout | Kit>;
export interface Lamp { x: number; y: number; reach: number }
export interface Composed { width: number; height: number; /** Where its left edge is in the room. Less than 0 if there's something past the left end. */ from: number; /** Four numbers for each pixel. See-through where there's a window. */ pixels: Uint8ClampedArray; lamps: Lamp[] }

export function readShades(text: string): Shades {
	const shades: Shades = {};
	for (const line of text.split(/\r?\n/)) {
		const [letter, ...four] = line.trim().split(/\s+/);
		if (letter?.length !== 1 || letter === '#' || four.length < 4 || !four.slice(0, 4).every((c) => c.length === 1)) continue;
		if (shades[letter]) throw new Error(`Two lines in the shades are for ${letter}`);
		shades[letter] = four.slice(0, 4) as Shades[string];
	}
	return shades;
}

/** How far each row of a pool of light is pulled in from the sides, from the bottom row up. */
const CORNER = [11, 7, 5, 3, 2, 1, 1];
/** The dim edge of a strip's light is one seat wide, so it always ends between two seats. */
const EDGE = 13;
type Level = 0 | 1 | 2;
/** Light on part of a room: how bright it is at a spot, and the box it stays inside. */
interface Reach { at: (x: number, y: number) => Level; left: number; right: number; top: number; bottom: number }
/** Light from a strip falls straight down: the same width on the wall, the track and the floor, then a rounded end. */
function strip(from: number, to: number, down: number, top: number, wall: number): Reach {
	const within = (x: number, y: number, more: number, low: number) => { const in_ = CORNER[low - 1 - y] ?? 0; return y < low && x >= from - more + in_ && x < to + more - in_; };
	return { at: (x, y) => (y < top ? 0 : within(x, y, 0, wall + down) ? 2 : y >= top + 6 && within(x, y, EDGE, wall + down + 5) ? 1 : 0), left: from - EDGE, right: to + EDGE, top, bottom: wall + down + 5 };
}
/** On a platform it spreads as it falls, and ends in a round pool, so there's no straight edge down the wall and over the tracks. */
function cone(from: number, to: number, down: number, top: number, wall: number, more: number): Reach {
	const middle = (from + to) / 2, half = (to - from) / 2, deep = wall + down, widest = wall + down * 0.3;
	const within = (x: number, y: number, by: number) => Math.abs(x + 0.5 - middle) < (y <= widest ? half + by + more * (y - top) / (widest - top) : (half + by + more) * Math.sqrt(Math.max(0, 1 - ((y - widest) / (deep + by / 2 - widest)) ** 2)));
	return { at: (x, y) => (y < top ? 0 : within(x, y, 0) ? 2 : y >= top + 4 && within(x, y, 9) ? 1 : 0), left: middle - half - more - 10, right: middle + half + more + 10, top, bottom: deep + 6 };
}
/** A bulb lights a small round patch of whatever it hangs in front of. It's below the ceiling, so it doesn't light that. */
function bulb(bx: number, by: number, r: number): Reach {
	return { at: (x, y) => { if (y < 8) return 0; const d = Math.hypot(x - bx, y - by); return d < r * 0.55 ? 2 : d < r ? 1 : 0; }, left: bx - r, right: bx + r + 1, top: Math.max(8, by - r), bottom: by + r + 1 };
}

/** A row of bulbs, close enough together to be one patch. */
function pool({ x: middle, y: down, wide, reach: r }: Pool): Reach {
	return { at: (x, y) => { if (y < 8) return 0; const d = Math.hypot(Math.max(0, Math.abs(x - middle) - wide / 2), y - down); return d < r * 0.55 ? 2 : d < r ? 1 : 0; }, left: middle - wide / 2 - r, right: middle + wide / 2 + r + 1, top: Math.max(8, down - r), bottom: down + r + 1 };
}

/** A drawing's letters as numbers. A room is a hundred thousand of them and is built while you're playing, and numbers copy many times faster than text. */
const numbers = new WeakMap<Frame, Uint16Array>();
function coded(f: Frame): Uint16Array {
	let all = numbers.get(f);
	if (!all) { const text = f.rows.join(''); all = Uint16Array.from({ length: text.length }, (_, i) => text.charCodeAt(i)); numbers.set(f, all); }
	return all;
}
const [EMPTY, HOLE, SOAK] = ['.', '~', '%'].map((c) => c.charCodeAt(0)) as [number, number, number];
/** What each letter's number turns into in a shade: 0 to 2 for how much light there is, and 3 for soaked. */
const turned = (shades: Shades, shade: number) => { const all: number[] = []; for (const [c, four] of Object.entries(shades)) all[c.charCodeAt(0)] = four[shade]!.charCodeAt(0); return all; };

export function compose(sheet: Record<string, Frame>, layout: Layout, palette: Palette, shades: Shades, lit: boolean, height: number, wall: number, sun?: Sun | null): Composed {
	const get = (name: string) => { const f = sheet[name]; if (!f) throw new Error(`There's no drawing called ${name}`); return f; };
	const wide = (names: string[] = []) => names.reduce((sum, name) => sum + get(name).rows[0]!.length, 0);
	const from = -wide(layout.past?.left), width = layout.width + wide(layout.past?.right) - from, letters = new Uint16Array(width * height).fill(EMPTY), lamps: Lamp[] = [], reaches: Reach[] = [];
	const dark = turned(shades, 0), soaked = turned(shades, 3);
	/** For what's lit all at once: which of them a pixel belongs to, and the middle of each. 0 is none. */
	const owners = new Uint8Array(width * height), middles: [number, number][] = [[0, 0]];
	const put = (f: Frame, left: number, top: number, { least = 0, most = layout.width, middle, off = false }: { least?: number; most?: number; middle?: [number, number]; off?: boolean } = {}) => {
		if (f.notes.only && f.notes.only[0] !== (lit || layout.light?.on ? 'lit' : 'dark')) return;
		const all = coded(f), w = f.rows[0]!.length, owner = middle ? middles.push(middle) - 1 : 0, first = Math.max(0, least - left), end = Math.min(w, most - left);
		for (let j = Math.max(0, -top); j < f.rows.length && top + j < height; j++) for (let i = first, at = (top + j) * width + left + i - from; i < end; i++, at++) {
			const c = all[j * w + i]!;
			if (c === EMPTY) continue;
			if (owner) owners[at] = owner;
			letters[at] = c === HOLE ? EMPTY : c === SOAK ? soaked[letters[at]!] ?? letters[at]! : off ? dark[c] ?? c : c;
		}
	};
	/** Bulbs have their own power, so they always work. A strip only works where it says so, and never where something has got into it. */
	const light = (f: Frame, left: number, top: number, works: boolean) => {
		if (f.notes.only && f.notes.only[0] === 'lit' && !layout.light?.on) return;
		const n = (name: string, i: number) => note(f.notes, name, 0, i);
		if (works && f.notes.lamp) { const a = left + n('lamp', 0), b = left + n('lamp', 1); reaches.push(n('lamp', 4) ? cone(a, b, n('lamp', 2), n('lamp', 3), wall, n('lamp', 4)) : strip(a, b, n('lamp', 2), n('lamp', 3), wall)); lamps.push({ x: (a + b) / 2, y: wall - 24, reach: (b - a) / 2 + 8 }); }
		for (let i = 0; i < (f.notes.bulb?.length ?? 0); i += 3) { const x = left + n('bulb', i), y = top + n('bulb', i + 1), r = n('bulb', i + 2); reaches.push(bulb(x, y, r)); lamps.push({ x, y, reach: r }); }
	};
	for (let x = 0, i = 0; layout.floor.length && x < layout.width; i++) { const f = get(layout.floor[i % layout.floor.length]!); put(f, x, note(f.notes, 'at', wall)); x += f.rows[0]!.length; }
	const lefts = layout.bays.map((_, i) => wide(layout.bays.slice(0, i).map((names) => names[0]!)));
	layout.bays.forEach((names, i) => put(get(names[0]!), lefts[i]!, 0));
	layout.bays.forEach((names, i) => {
		const works = !!layout.working?.includes(i) && !names.some((name) => get(name).notes.dead);
		names.forEach((name, k) => {
			const f = get(name);
			// A strip that's off stays dark, even with a bulb beside it.
			if (k) put(f, lefts[i]! + note(f.notes, 'at', 0), note(f.notes, 'at', 0, 1), { off: !!f.notes.lamp && !works && !lit });
			light(f, lefts[i]!, 0, works);
		});
	});
	// A sign or a map hangs in front of the wall, so it's lit or it isn't: the edge of the light never crosses one.
	for (const a of layout.also ?? []) { const f = get(a.draw), w = f.rows[0]!.length, h = f.rows.length; put(f, a.x, a.y, { middle: a.y + h <= wall ? [a.x + w / 2, a.y + h / 2] : undefined }); light(f, a.x, a.y, true); }
	for (const p of layout.pools ?? []) {
		reaches.push(pool(p));
		for (let i = 0, n = Math.ceil(p.wide / p.reach) || 1; i <= n; i++) lamps.push({ x: p.x - p.wide / 2 + p.wide * i / n, y: p.y, reach: p.reach });
	}
	for (const [names, way] of [[layout.past?.left, -1], [layout.past?.right, 1]] as const) for (let i = 0, x = way < 0 ? 0 : layout.width; i < (names?.length ?? 0); i++) {
		const f = get(names![i]!), w = f.rows[0]!.length;
		if (way < 0) x -= w;
		put(f, x, 0, { least: x, most: x + w });
		if (way > 0) x += w;
	}
	// How bright each pixel is. Beyond the ends it's always dark.
	const all = lit || !!layout.light?.bright, levels = new Uint8Array(width * height).fill(all || sun?.day ? 2 : layout.light?.dusk ? 1 : 0), sunny = new Uint8Array(sun ? width * height : 0);
	if (!all) {
		for (const r of reaches) for (let y = Math.max(0, Math.floor(r.top)); y < Math.min(height, r.bottom); y++) for (let x = Math.max(0, Math.floor(r.left)); x < Math.min(layout.width, r.right); x++) {
			const at = y * width + x - from;
			if (levels[at]! < 2) levels[at] = Math.max(levels[at]!, r.at(x, y));
		}
		const whole = middles.map(([x, y]) => Math.max(0, ...reaches.map((r) => r.at(x, y))));
		for (let at = 0; at < owners.length; at++) if (owners[at]) levels[at] = whole[owners[at]!]!;
	}
	// The sun comes in through the holes, so its patches on the floor are the shape of the windows, with whatever hangs in them. The first and last bays are the end walls, where it can't fall.
	if (sun) for (let y = sun.from; y < sun.to; y++) for (let x = 0, row = 21 + Math.floor((y - sun.from) * 21 / (sun.to - sun.from)), over = Math.round((y - sun.from) * sun.slant); x < (lefts.at(-1) ?? 0); x++) {
		const through = x - over;
		if (through > 0 && letters[row * width + through - from] === EMPTY) sunny[y * width + x - from] = 1;
	}
	const pixels = new Uint8ClampedArray(width * height * 4), inks: number[][] = [[], [], [], []], tone = layout.light?.tone ?? {};
	const ink = (c: number, level: number) => { const letter = String.fromCharCode(c), shade = shades[letter]?.[Math.min(2, level)] ?? letter, color = tone[shade] ?? shade; return parseInt((palette[level > 2 ? sun?.tone?.[color] ?? color : color] ?? '#ff00ff').slice(1), 16); };
	for (let at = 0; at < letters.length; at++) {
		const c = letters[at]!, level = sunny[at] ? 3 : levels[at]!;
		if (c === EMPTY) continue;
		const color = (inks[level]![c] ??= ink(c, level)), k = at * 4;
		pixels[k] = color >> 16;
		pixels[k + 1] = (color >> 8) & 255;
		pixels[k + 2] = color & 255;
		pixels[k + 3] = 255;
	}
	return { width, height, from, pixels, lamps };
}
/** Every drawing a room could call for. */
export function calls(room: Layout | Kit): string[] {
	if (!('kinds' in room)) return [...Object.values(room.ends ?? {}).filter(Boolean), ...room.floor, ...room.bays.flat(), ...(room.also ?? []).map((a) => a.draw), ...(room.past?.left ?? []), ...(room.past?.right ?? [])];
	const kinds = Object.values(room.kinds).flatMap((k) => [
		...(k.floor ?? []), ...k.events.map((e) => e.split('@')[0]!), ...k.worn, ...k.plain, ...k.doors, ...(k.growth ?? []), ...Object.values(k.over ?? {}), ...(k.gaps ?? []).flatMap((g) => Object.values(g)), ...(k.also ?? []).flatMap((all) => (all ?? []).map((a) => a.draw))
	]);
	// Every bay and door is dealt out, so those two are kinds of slot and not drawings.
	const slots = room.ways.flat().filter((s) => s !== 'bay' && s !== 'door'), finds = Object.values(room.finds ?? {}).flatMap((f) => calls({ width: room.width, floor: [], ...f }));
	return [...new Set([...room.floor, ...slots, ...Object.values(room.lamps), ...kinds.flatMap((names) => names.split('+')), ...finds])];
}
/** How far along home is: how many other stations are lit, what she's brought back, what she's put up, how many pages she's read, and where whatever won't stay put is. */
export interface Settled { lit?: number; has?: readonly string[]; read?: number; roam?: number | null; dark?: boolean; built?: readonly string[] }
/** Whether something's there yet. */
const by = (p: Partial<Camp['looks'][number]>, { lit = 0, has = [], read = 0, roam = null, built = [] }: Settled): boolean => (p.lit ?? 0) <= lit && (p.read ?? 0) <= read && (p.has === undefined || has.includes(p.has)) && (p.roam === undefined || p.roam === roam) && holds(p, built);
/** Whether somebody's moved in yet, by the drawing of them. */
export const lives = (camp: Camp, draw: string, so: Settled): boolean => camp.stands.some((p) => p.draw === draw && by(p, so));
/** A room at home with drawings of its own, as it is by now. */
export function furnish(layout: Layout, so: Settled): Layout {
	const there = (p: Waits) => by(p, so), light = layout.lights?.filter(there).at(-1);
	return { ...layout, ...(layout.also && { also: layout.also.filter(there) }), ...(layout.stands && { stands: layout.stands.filter(there) }), ...(layout.pools && { pools: layout.pools.filter(there) }), ...(light && { light: { ...layout.light, ...light } }) };
}
/** A station with people living in it. */
export function settle(layout: Layout, camp: Camp, sheet: Record<string, Frame>, so: Settled): Layout {
	const { dark = false } = so, there = (p: Partial<Camp['looks'][number]>) => by(p, so);
	const here = camp.pieces.filter((p) => there(p) && (!p.across || layout.across !== undefined)), light = camp.lights.filter(there).at(-1), bright = !dark && !!light?.bright;
	const stands = camp.stands.filter(there).flatMap(({ draw, x, y, every = 0, to = x }) => Array.from({ length: every ? Math.floor((to - x) / every) + 1 : 1 }, (_, i) => ({ draw, x: x + i * every, y })));
	return {
		...layout, stands, light: { ...layout.light, on: !dark, bright }, working: dark ? [] : light?.working ?? [], pools: bright ? [] : camp.pools.filter((p) => there(p) && (!dark || p.always)).map(({ x, y, wide, reach }) => ({ x, y, wide, reach })),
		looks: { ...layout.looks, ...Object.fromEntries(camp.looks.filter((l) => there(l) && (dark || !l.dark)).map((l) => [l.thing, l.draw])) },
		also: [...(layout.also ?? []), ...here.map(({ draw, x, y, across }) => ({ draw, x, y: across ? layout.across! - sheet[draw]!.rows.length + y : y }))]
	};
}
/** The folder with a line's cars. */
export const carOf = (line: string) => `${line.toLowerCase()}-car`;
/** The folder with a line's own plain platform, for its stations in a tunnel that don't have a folder. */
export const plainOf = (line: string) => `${line.toLowerCase()}-plain`;
/** The same for its stations out of doors. This one's layouts go by station, so each can have the same few pieces in an order of its own. */
export const openOf = (line: string) => `${line.toLowerCase()}-open`;
/** Every drawing in a folder of sheets, by name. */
export function together(sheets: Sheet[]): Record<string, Frame> {
	const all: Record<string, Frame> = {};
	for (const { frames } of sheets) for (const [name, f] of Object.entries(frames)) { if (all[name]) throw new Error(`Two drawings in the same place are called ${name}`); all[name] = f; }
	return all;
}

/**
 * Deals out a room. The same name in the same kind of room always gets the same one, and a piece added later leaves most rooms as
 * they were. `load`, from 0 to 1, is how full the train is: it only changes how much growth there is. `rider` is something from keeps/ that's in this car today.
 */
export function deal(kit: Kit, name: string, room: string, load: number, rider?: string): Layout {
	const found = kit.finds?.[name];
	if (found) return seat(kit, { width: kit.width, floor: kit.floor, ...found }, rider);
	const roll = (what: string) => hash(`${name}/${what}`), shuffled = <T extends string | number>(what: string, deck: readonly T[]) => [...deck].sort((a, b) => roll(`${what}/${b}`) - roll(`${what}/${a}`));
	const round = wayRound(name, kit.ways.length), slots = kit.ways[round]!, kind = Object.values(kit.kinds).find((k) => !k.rooms || k.rooms.includes(room))!;
	const where = (what: string) => slots.flatMap((s, i) => (s === what ? [i] : [])), bays: string[] = [...slots];
	const [event, slot] = shuffled('event', kind.events)[0]!.split('@') as [string, string], at = shuffled('at', where(slot))[0]!;
	const worn = shuffled('worn', kind.worn).slice(0, 2), doors = shuffled('doors', kind.doors), used = [event, ...worn].map((d) => d.split('+')[0]!);
	// Bays that haven't come up yet go first, so the same poster is never up twice.
	const plain = shuffled('plain', kind.plain).sort((a, b) => Number(used.includes(a)) - Number(used.includes(b)));
	for (const i of where('door')) bays[i] = doors.shift()!;
	shuffled('bays', where('bay').filter((i) => i !== at)).forEach((i) => { bays[i] = (worn.length ? worn : plain).shift()!; });
	bays[at] = event;
	// It spreads from where it got in, to the nearest bays with room for it.
	const growth = shuffled('growth', kind.growth ?? []), near = where('bay').filter((i) => i !== at && !bays[i]!.includes('+')).sort((a, b) => Math.abs(a - at) - Math.abs(b - at) || a - b);
	const spread = Object.fromEntries(near.slice(0, Math.round(load * 2)).map((i) => [i, growth.shift()]));
	const lit = slots.flatMap((s, i) => (kit.lamps[s] && roll(`lamp/${i}`) % 10 < kind.works ? [i] : []));
	return seat(kit, {
		width: kit.width, floor: kind.floor ?? kit.floor, working: lit, also: kind.also?.[round] ?? kind.also?.[0], ...(kind.light && { light: kind.light }), ...(kind.looks && { looks: kind.looks }),
		bays: bays.map((bay, i) => { const [base, ...more] = bay.split('+'); return [base!, kind.gaps?.[round]?.[i], kit.lamps[slots[i]!], kind.over?.[slots[i]!], ...more, spread[i]].filter((x) => !!x) as string[]; })
	}, rider);
}
/** Finds whatever is riding in a car somewhere to sit: the emptiest of the bays nobody's done anything to, then one under a lamp that works, then the nearest to the middle. */
function seat(kit: Kit, layout: Layout, rider?: string): Layout {
	if (!rider) return layout;
	const seats = new Set(Object.values(kit.kinds).flatMap((k) => k.plain)), { bays, working = [] } = layout, middle = (bays.length - 1) / 2;
	const at = bays.flatMap((b, i) => (seats.has(b[0]!) ? [i] : [])).sort((a, b) => bays[a]!.length - bays[b]!.length || Number(working.includes(b)) - Number(working.includes(a)) || Math.abs(a - middle) - Math.abs(b - middle))[0];
	return { ...layout, bays: bays.map((b, i) => (i === at ? [...b, `in-${rider}`] : b)) };
}
