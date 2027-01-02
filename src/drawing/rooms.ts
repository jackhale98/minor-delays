import { type Frame, note, type Palette } from '../art/grids.ts';
import { compose, type Composed, type Lamp, type Layout, type Shades, type Sun } from '../art/places.ts';
import type { Hour, Layer, Windows } from '../art/views.ts';
import type { RoomKind } from '../rules/content.ts';
import { PASSING } from '../rules/parts/passes.ts';
import type { Opening } from './beyond.ts';
import { block, type Canvas, dice, letter, stamp } from './paint.ts';
import { blank } from './sprites.ts';
import { ROOM } from './view.ts';

// These rooms are stand-ins from the feel test. The real cars and stations come in the Look stage, from photos of the real ones.

/** What a room needs to know about where it is. */
export interface Where { kind: RoomKind; width: number; top: number; bottom: number; open: boolean; /** What's behind it, if it's in the open and there's something to say what's there. */ behind?: Passing | null; /** The station's name, for its sign. */ name: string; /** The line's color, and its three on the map: bright, dark and darker. */ color: string; colors?: readonly string[]; doors: number[]; /** How many stations' pages she's read, which are on the shelf at home. */ read?: number; /** In a car: what's riding in it, from keeps/. */ rider?: string; /** The folder its drawings are in, if that isn't its station's. */ theme?: string; /** At home, in what a room was before: the room it is once it's hers. */ then?: string; /** Beyond a station: the ways out of this one. `end` is the room at the end of it. */ ways?: Opening[]; end?: boolean; /** Whether the place has turned. */ turned?: boolean; /** Its nests keep the station dark, or it's the room that did. */ lights?: 'off' | 'on' | null; /** The boss in here. With `still` it's only part of the wall. */ boss?: { kind: string; x: number; y: number; still: boolean } }
/** Drawings from art/things/scraps.txt, by name. */
export type Scraps = Record<string, Frame>;
export interface Painted { image: HTMLCanvasElement; /** How many rows of it are the room. Any more are only for a screen with rows to spare. */ tall?: number; /** How it looks once the station runs again. */ lit: HTMLCanvasElement | null; /** The lamps there are by then, if it isn't lit all over. */ then?: Lamp[] | null; above: string; below: string; /** Lamps that still work in the dark. */ lamps: Lamp[]; /** What stands clear of the water on the floor: the track in a tunnel. */ over: HTMLCanvasElement | null; /** Where its left edge is in the room. */ from: number; /** The color of the dark, if it isn't the usual one. */ night?: string }
/** The drawings a room is made of, and the order they stand in. */
export interface Dress { sheet: Record<string, Frame>; layout: Layout; shades: Shades; /** The boss in here, which is drawn as part of the fight and only until it's dead. */ boss?: { draw: string; x: number; y: number }; /** The lights are on here already. */ bright?: boolean; /** How it'll be when the lights come on, if that isn't the same room with all of them on. */ then?: Dress; /** Daylight, if there is any. */ sun?: Sun | null }

const DARK = { ink: '#04161b', deep: '#0c2830', wall: '#17414c', edge: '#2a6674', floor: '#20404a', brass: '#d6b24a' };

/** Puts out what the squatters have left on a floor, or the ones that live in a wall, up by the lights or lower down: about one every `apart`, and never the same one twice running. */
function scatter(g: Canvas, palette: Palette, roll: () => number, scraps: Scraps, where: 'floor' | 'wall' | 'high', width: number, apart: number, high: number, low: number): void {
	const some = Object.keys(scraps).filter((name) => name.startsWith(where)), n = some.length ? Math.round(width / apart) : 0, first = Math.floor(roll() * some.length);
	for (let i = 0; i < n; i++) stamp(g, palette, scraps[some[(first + i) % some.length]!]!, (i + 0.2 + roll() * 0.6) * width / n, high + roll() * (low - high));
}

/** Inside the car. The windows are holes, so the tunnel can run past behind them. */
function car(g: Canvas, w: Where, palette: Palette, roll: () => number, scraps: Scraps): void {
	const { width, top, bottom } = w, sill = top - 2;
	block(g, DARK.wall, 0, 0, width, sill);
	block(g, '#0f303a', 0, 0, width, 9);
	block(g, DARK.brass, 0, 9, width, 1);
	for (let i = 0, x = 14; x < width - 40; x += 62, i++) {
		if (i % 3 === 1) {
			block(g, DARK.deep, x - 4, 12, 52, sill - 12);
			for (const side of [x, x + 23]) { block(g, DARK.edge, side, 14, 21, sill - 14); g.clearRect(side + 4, 19, 13, 25); }
			block(g, DARK.brass, x + 21, 14, 2, sill - 14);
			block(g, palette.a!, x + 19, 10, 6, 2);
		} else {
			block(g, DARK.deep, x - 2, 15, 48, 28);
			g.clearRect(x, 17, 44, 24);
			block(g, '#e8f2ea', x + 4, 11, 14, 3);
			block(g, palette.u!, x + 20, 11, 9, 3);
			block(g, palette.U!, x - 4, 46, 52, 12);
			block(g, palette.u!, x - 4, 46, 52, 3);
			block(g, palette.i!, x - 4, 58, 52, sill - 58);
			for (let s = 0; s < 3; s++) block(g, palette.i!, x + 12 + s * 17, 47, 1, 10);
		}
	}
	block(g, DARK.floor, 0, sill, width, bottom + 3 - sill);
	for (let i = 0; i < width * 1.4; i++) block(g, roll() < 0.5 ? '#26505b' : '#1a363f', roll() * width, sill + roll() * (bottom - sill), 1 + roll() * 2, 1);
	block(g, '#2b5b67', 0, sill, width, 1);
	block(g, DARK.brass, 0, bottom + 1, width, 2);
	block(g, DARK.deep, 0, bottom + 3, width, ROOM - bottom);
	block(g, DARK.wall, 0, bottom + 6, width, 3);
	scatter(g, palette, roll, scraps, 'high', width, 230, 11, 13);
	scatter(g, palette, roll, scraps, 'floor', width, 150, top + 14, bottom - 6);
	for (const x of [0, width - 8]) block(g, DARK.deep, x, 0, 8, ROOM);
	for (const x of [8, width - 10]) block(g, DARK.edge, x, 9, 2, bottom - 6);
}

const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), whole = (all: number[]) => `#${all.map((n) => Math.min(255, Math.round(n)).toString(16).padStart(2, '0')).join('')}`;
/** The band along a plain station's wall and the signs on it, with the lights on and off, in the line's colors. */
export function stripe(color: string, colors?: readonly string[]): { band: [lit: string, dark: string]; sign: [lit: string, dark: string]; dark: string } {
	const [bright, dark, darker] = colors ?? [color, whole(parts(color).map((n) => n * 0.65)), whole(parts(color).map((n) => n * 0.4))], add = [9, 14, 2], tint = [213, 200, 166];
	// Some lines' own color is the band's, and a sign has to stand out from what it's on.
	const apart = parts(color).reduce((sum, n, i) => sum + Math.abs(n - parts(bright!)[i]!), 0);
	return { band: [bright!, whole(parts(darker!).map((n, i) => n + add[i]!))], sign: [apart > 90 ? color : dark!, whole(parts(darker!).map((n, i) => n * tint[i]! / 255))], dark: darker! };
}

/** A platform: the track along the top, the name on the wall, the yellow edge. */
function station(g: Canvas, w: Where, palette: Palette, roll: () => number, scraps: Scraps, lit: boolean, clean = lit): void {
	const { width, open, top } = w, pick = (on: string, off: string) => (lit ? on : off), { band, sign: plate } = stripe(w.color, w.colors);
	if (w.behind) g.clearRect(0, 0, width, 43);
	else if (open) {
		block(g, pick('#2d5f86', '#0a2b3a'), 0, 0, width, 40);
		for (let i = 0; i < 60; i++) block(g, pick('#cfe6f2', '#3d7180'), roll() * width, roll() * 26, 1, 1);
		block(g, pick('#e8f2ea', '#5b8a90'), width * 0.7, 6, 7, 7);
		for (let x = 0; x < width; x += 9 + roll() * 16) block(g, pick('#1f4668', '#071f2a'), x, 22 + roll() * 8, 10 + roll() * 14, 20);
		if (lit) for (let i = 0; i < 40; i++) block(g, '#ffd98a', roll() * width, 28 + roll() * 8, 1, 1);
		block(g, pick('#3f7a86', '#0f3641'), 0, 38, width, 5);
	} else {
		block(g, pick('#d9e8df', DARK.wall), 0, 0, width, 43);
		for (let y = 0; y < 43; y += 6) for (let x = (y / 6) % 2 ? 0 : -6; x < width; x += 12) { block(g, pick('#bcd2c8', '#12343d'), x, y, 12, 1); block(g, pick('#bcd2c8', '#12343d'), x, y, 1, 6); }
	}
	if (!w.behind) block(g, pick(...band), 0, 13, width, 11);
	const sign = letter(null, w.name, 0, 0, '') + 12;
	for (let x = 80; x < width; x += Math.max(150, sign + 40)) {
		// Out in the open it's on posts, so the view isn't behind it.
		if (w.behind) for (const post of [x - sign / 2 + 4, x + sign / 2 - 7]) { block(g, '#04161b', post - 1, 11, 5, 32); block(g, pick('#8fa8a4', DARK.edge), post, 11, 3, 32); }
		if (w.behind) block(g, '#04161b', x - sign / 2 - 1, 11, sign + 2, 15);
		block(g, pick(...plate), x - sign / 2, 12, sign, 13);
		letter(g, w.name, x, 16, pick('#ffffff', '#7fa3b4'));
	}
	block(g, '#0a1c22', 0, 43, width, 15);
	for (let x = 0; x < width; x += 8) block(g, '#2a2a26', x, 47, 5, 8);
	for (const y of [48, 53]) block(g, pick('#b9c6c6', '#4d6467'), 0, y, width, 1);
	block(g, pick('#8fa8a4', DARK.deep), 0, 58, width, 2);
	block(g, pick(palette.y!, palette.V!), 0, 60, width, 5);
	for (let x = 1; x < width; x += 3) block(g, pick('#d9a91f', '#6a5a28'), x, 62, 1, 1);
	block(g, pick('#7f9c9a', '#1d3f49'), 0, top - 1, width, ROOM - top + 1);
	for (let y = top - 1, row = 0; y < ROOM; y += 14, row++) for (let x = row % 2 ? 0 : -12; x < width; x += 24) block(g, pick('#8daba7', '#234a55'), x, y, 23, 13);
	if (clean) return;
	if (!open) { scatter(g, palette, roll, scraps, 'high', width, 300, 10, 11); scatter(g, palette, roll, scraps, 'wall', width, 240, 40, 42); }
	scatter(g, palette, roll, scraps, 'floor', width, 110, 84, 168);
}

/** A plain platform's ends: a gate at each, and the track going on into the dark behind it. Nobody can go there, but the picture scrolls that far. */
const PAST = { left: 44, right: 150 };
function ends(room: HTMLCanvasElement, w: Where, lit: boolean): HTMLCanvasElement {
	const { left, right } = PAST, [image, g] = blank(left + w.width + right, ROOM), end = left + w.width;
	for (const [x, wide, post] of [[0, left, left - 8], [end, right, end]] as const) {
		if (!w.behind) block(g, w.open ? (lit ? '#2d5f86' : '#0a2b3a') : DARK.deep, x, 0, wide, 43);
		block(g, '#0a1c22', x, 43, wide, ROOM - 43);
		for (const y of [48, 53]) block(g, DARK.wall, x, y, wide, 1);
		block(g, '#04161b', post - 1, 56, 10, ROOM - 56);
		block(g, lit ? '#8fa8a4' : DARK.edge, post, 57, 8, ROOM - 57);
		for (let y = 66; y < ROOM; y += 19) block(g, '#04161b', post, y, 8, 1);
	}
	g.drawImage(room, left, 0);
	return image;
}

/** The rails and the ties under them. Water lies lower than both, so they're drawn again on top of it. */
function track(g: Canvas, width: number): void {
	for (let x = 0; x < width; x += 14) { block(g, '#3a2f26', x, 84, 7, 62); block(g, '#4c3e32', x, 84, 7, 2); }
	for (const y of [94, 134]) { block(g, '#0c1a20', 0, y + 2, width, 2); block(g, '#8ba0a2', 0, y, width, 2); }
}
/** The tunnel on foot: rails underfoot, lamps dead. */
function tunnel(g: Canvas, w: Where, palette: Palette, roll: () => number, scraps: Scraps): void {
	const { width, open, top } = w, wall = top - 8;
	if (w.behind) g.clearRect(0, 0, width, wall);
	else if (open) {
		block(g, '#0a2b3a', 0, 0, width, wall);
		for (let i = 0; i < 80; i++) block(g, '#3d7180', roll() * width, roll() * 34, 1, 1);
		block(g, '#cfe0d8', width * 0.6, 8, 8, 8);
		for (let x = 0; x < width; x += 9 + roll() * 14) block(g, '#071f2a', x, 34 + roll() * 8, 12 + roll() * 12, 26);
		for (let x = 0; x < width; x += 3) block(g, '#1b4a44', x, 54 - roll() * 6, 1, 10);
	} else {
		block(g, '#12343d', 0, 0, width, wall);
		for (let x = 0; x < width; x += 46) { block(g, DARK.deep, x, 0, 8, wall); block(g, '#1d4a55', x + 8, 0, 2, wall); block(g, '#2a3f3a', x + 22, 14, 6, 3); }
		block(g, DARK.deep, 0, 26, width, 2);
		for (const y of [34, 37]) block(g, '#5f777c', 0, y, width, 1);
	}
	block(g, '#17303a', 0, wall, width, ROOM - wall);
	for (let i = 0; i < width * 2.4; i++) block(g, ['#1e3c47', '#122830', '#26505b'][Math.floor(roll() * 3)]!, roll() * width, wall + 2 + roll() * 116, 2, 1);
	track(g, width);
	block(g, '#5a4a20', 0, 158, width, 4);
	block(g, palette.V!, 0, 158, width, 1);
	if (!open) { scatter(g, palette, roll, scraps, 'high', width, 300, 17, 23); scatter(g, palette, roll, scraps, 'wall', width, 210, 46, 57); }
	scatter(g, palette, roll, scraps, 'floor', width, 130, 156, 174);
}

/** The rooms with a track along each edge. */
const TRACKS: readonly RoomKind[] = ['platform', 'home', 'stop', 'station'];
/** How far under a floor's bottom edge the train there starts. */
export const UNDER = 3;
/** A train's rows, the rows of a platform's edge, and how much shows under a train at the bottom. The view stops there, so it's all the buttons are ever over. */
const TRAIN = 58, LIP = 8, FRONT = 20;
/** Where the two rails are, from the bottom of a train's body. Its wheels stand on the nearer one. */
const RAILS = { far: -7, near: 9 };
/** A track along the bottom: the platform's edge, the side of the platform, and the rails on their ties. Outside `from` and `to` there's no platform to have an edge. */
function second(room: HTMLCanvasElement, edge: HTMLCanvasElement, { top, bottom, open, name }: Where, lit: boolean, from = 0, to = Infinity): HTMLCanvasElement {
	const { width } = room, body = bottom + UNDER + TRAIN, [image, g] = blank(width, body + FRONT), side = bottom + LIP, bed = body - 26, roll = dice(`${name} near`), pick = (on: string, off: string) => (lit ? on : off);
	g.drawImage(room, 0, 0);
	for (let i = 0; i < LIP; i++) g.drawImage(edge, 0, top - 1 - i, width, 1, 0, bottom + i, width, 1);
	for (const [x, end] of [[0, from], [to, width]] as const) if (end > x) block(g, pick('#0c2830', '#071a20'), x, bottom, end - x, LIP);
	block(g, pick('#1d3f49', '#0c2830'), 0, side, width, bed - side);
	block(g, pick('#0c2830', '#071a20'), 0, side, width, 5);
	for (let x = 20; x < width; x += 46) { block(g, pick('#2a5561', '#12343d'), x, side + 5, 7, bed - side - 5); block(g, pick('#0c2830', '#071a20'), x + 7, side + 5, 2, bed - side - 5); }
	block(g, pick('#1b2f36', '#0a1c22'), 0, bed, width, body + FRONT - bed);
	block(g, pick('#0f2027', '#061418'), 0, bed, width, 3);
	for (let i = 0; i < width * 2; i++) block(g, pick(['#2f474e', '#14252b', '#263c43'][Math.floor(roll() * 3)]!, '#12272e'), roll() * width, bed + 3 + roll() * (body + FRONT - bed - 4), 2, 1);
	for (let x = 0; x < width; x += 13) { block(g, pick('#4a3b2f', '#1f2422'), x, body + RAILS.far - 3, 6, RAILS.near - RAILS.far + 9); block(g, pick('#5d4a3a', '#2a2d29'), x, body + RAILS.far - 3, 6, 1); block(g, pick('#2b221c', '#111615'), x, body + RAILS.near + 6, 6, 1); }
	for (const y of [RAILS.far, RAILS.near]) { block(g, pick('#d5dedb', '#5f777c'), 0, body + y, width, 1); block(g, pick('#8fa8a4', '#3a5359'), 0, body + y + 1, width, 1); block(g, pick('#0c1a20', '#050f13'), 0, body + y + 2, width, 1); }
	if (open) for (let i = 0; i < width / 30; i++) { const x = roll() * width; for (let n = 0; n < 5; n++) { const tall = 3 + roll() * 5; block(g, pick(n % 2 ? '#6a6240' : '#857a4c', '#26342f'), x + n * 2 - (n > 2 ? 1 : 0), body + FRONT - tall, 1, tall); } }
	return image;
}

/** Lays a color thinly over whatever's been drawn, and nowhere else. */
function wash(image: HTMLCanvasElement, color: string, much: number): void {
	const g = image.getContext('2d')!;
	Object.assign(g, { globalCompositeOperation: 'source-atop', globalAlpha: much });
	block(g, color, 0, 0, image.width, image.height);
	Object.assign(g, { globalCompositeOperation: 'source-over', globalAlpha: 1 });
}
/** Draws what's outside behind everything that's there already. `ground` is the row it comes down to. */
function outdoors(image: HTMLCanvasElement, behind: Passing, ground: number): void {
	const g = image.getContext('2d')!;
	g.globalCompositeOperation = 'destination-over';
	behind.still(g, image.width, ground);
	g.globalCompositeOperation = 'source-over';
}
/** By day the power's still off, so a dark platform is in the shade of its own roof. There's none over the track. */
const SHADE = { day: 0.45, dusk: 0.62 }, SUN = { day: 0.3, dusk: 0.1 }, SHADOW = '#071f2a';
/** Whether there's daylight, and what kind. */
const dayBy = (behind: Passing | null | undefined): 'day' | 'dusk' | null => (behind?.hour?.lit ? (behind.hour.day ? 'day' : 'dusk') : null);
/** The row a car's windows are cut off at, which is where the floor starts in most rooms. */
export const SILL = 66;

/** All its pixels at once. One at a time takes long enough on a phone to stop the game. */
export function picture({ pixels, width, height }: Composed): [HTMLCanvasElement, Canvas] {
	const [image, g] = blank(width, height), all = g.createImageData(width, height);
	all.data.set(pixels);
	g.putImageData(all, 0, 0);
	return [image, g];
}
/** How many rows the picture of a room off a station has. A floor that comes further down than most is a taller one, and the view follows her down it. */
export const tallest = (bottom: number): number => (bottom > ROOM ? bottom + 10 : ROOM);
/** How many rows down its floor's drawn. */
const deep = ({ sheet, layout }: Dress, wall: number): number => Math.max(0, ...layout.floor.map((name) => note(sheet[name]!.notes, 'at', wall) + sheet[name]!.rows.length));
/** A room strung together from its place's own drawings. It's painted while you're playing, so it makes only the pictures it needs. */
function dressed(w: Where, palette: Palette, dress: Dress): Painted {
	const tall = w.kind === 'beyond' ? tallest(w.bottom) : ROOM, rows = w.kind === 'beyond' ? Math.max(tall, deep(dress, w.top)) : ROOM;
	// Out of doors the sky's the one there is, and by day a dark platform is only in the shade, as it is without drawings.
	const behind = TRACKS.includes(w.kind) ? w.behind : null, day = dayBy(behind);
	const make = ({ sheet, layout, shades, sun }: Dress, on: boolean) => {
		const lit = on || !!day;
		const c = compose(sheet, layout, palette, shades, lit, rows, w.top, sun), [image, g] = picture(c), walled = (side: 'left' | 'right') => layout.past?.[side]?.some((name) => sheet[name]!.notes.wall);
		// It may have borrowed the sign from somewhere else.
		for (const s of layout.also ?? []) { const name = /(^|\/)sign$/.test(s.draw) && sheet[s.draw]!.notes.name; if (name) letter(g, w.name, s.x - c.from + Number(name[0]), s.y + Number(name[1]), palette[lit ? 'w' : 'M']!); }
		// Whatever hangs over the track at the top stays there.
		if (TRACKS.includes(w.kind)) {
			const all = second(image, picture(compose(sheet, { ...layout, also: [] }, palette, shades, lit, w.top, w.top, sun))[0], w, lit, walled('left') ? -c.from : undefined, walled('right') ? layout.width - c.from : undefined);
			if (day && !on) wash(all, SHADOW, SHADE[day]);
			if (behind) outdoors(all, behind, 43);
			return { image: all, lamps: c.lamps, from: c.from };
		}
		return { image, lamps: c.lamps, from: c.from };
	};
	const { layout, bright, then } = dress, { image, lamps, from } = make(dress, !!bright), later = w.kind === 'station' || w.end || w.lights === 'off' ? make(then ?? dress, !then || !!then.bright) : null;
	return { image, tall, lit: later?.image ?? null, then: then && !then.bright ? later?.lamps : null, lamps, over: null, from, night: palette[layout.light?.night ?? ''], above: behind ? behind.above : layout.sky === 'open' ? '' : w.kind === 'car' ? palette.j! : palette.K!, below: w.kind === 'car' ? palette.K! : palette.j! };
}

export function paintRoom(w: Where, palette: Palette, dress?: Dress | null, scraps: Scraps = {}): Painted {
	if (dress) return dressed(w, palette, dress);
	const { behind } = w, day = dayBy(behind), make = (lit: boolean) => {
		const [image, g] = blank(w.width, ROOM), roll = dice(w.name + w.kind);
		if (w.kind === 'car') { car(g, w, palette, roll, scraps); return image; }
		if (w.kind === 'tunnel') { tunnel(g, w, palette, roll, scraps); if (day) wash(image, '#a9b8a4', SUN[day]); if (behind) outdoors(image, behind, w.top - 8); return image; }
		const on = lit || w.kind === 'home' || w.kind === 'passage' || w.kind === 'stop', bright = on || !!day;
		station(g, w, palette, roll, scraps, bright, on);
		const ended = ends(image, w, bright), all = second(ended, ended, w, bright);
		if (day && !on) wash(all, SHADOW, SHADE[day]);
		if (behind) outdoors(all, behind, 43);
		return all;
	};
	let over: HTMLCanvasElement | null = null;
	if (w.kind === 'tunnel') { const [image, g] = blank(w.width, ROOM); track(g, w.width); if (day) wash(image, '#a9b8a4', SUN[day]); over = image; }
	const outside = w.open && w.kind !== 'car', from = w.kind === 'car' || w.kind === 'tunnel' ? 0 : -PAST.left;
	return { image: make(false), lit: w.kind === 'station' ? make(true) : null, above: w.kind === 'car' ? '#0f303a' : behind?.above ?? (outside ? '#0a2b3a' : '#12343d'), below: w.kind === 'car' ? DARK.deep : w.kind === 'tunnel' ? '#17303a' : '#1d3f49', lamps: [], from, over };
}

/** How many cars of the other train go by, and how long they all take. */
const OTHER = { cars: 5, lasts: PASSING };
/** What goes by a car's windows. Each piece is painted once for the hour it is, and then only moved along. */
export class Passing {
	readonly #pieces = new Map<string, HTMLCanvasElement>();
	readonly #layers: Layer[];
	constructor(readonly palette: Palette, readonly shades: Shades, readonly sheet: Record<string, Frame>, readonly windows: Windows, readonly hour: Hour | null, /** The station it's nearest to, by its id. */ readonly station: string) { this.#layers = hour ? windows.open : windows.tunnel; }
	#piece(names: string[], lit: boolean, tone?: Record<string, string>): HTMLCanvasElement {
		const key = names.join('+');
		let made = this.#pieces.get(key);
		if (!made) { const { rows } = this.sheet[names[0]!]!; made = picture(compose(this.sheet, { width: rows[0]!.length, floor: [], bays: [names], light: { tone } }, this.palette, this.shades, lit, rows.length, rows.length))[0]; this.#pieces.set(key, made); }
		return made;
	}
	/** Its top row carries on up to the ceiling. */
	#put(g: Canvas, image: HTMLCanvasElement, x: number, y: number, up: boolean): void { if (up && y > 0) g.drawImage(image, 0, 0, image.width, 1, x, 0, image.width, y); g.drawImage(image, x, y); }
	#sky(g: Canvas, columns: number, { sky, lit, tone, moon }: Hour, row: number): void {
		const image = this.#piece([sky], lit, tone);
		for (let x = 0; x < columns; x += image.width) this.#put(g, image, x, row, true);
		if (moon) g.drawImage(this.#piece([moon.draw], lit), moon.x, row + moon.y);
	}
	/** The color at the top of the sky, for whatever's above that. */
	get above(): string { const { hour } = this, [r, g, b] = compose(this.sheet, { width: 1, floor: [], bays: [[hour!.sky]], light: { tone: hour!.tone } }, this.palette, this.shades, hour!.lit, 1, 1).pixels; return `rgb(${r},${g},${b})`; }
	/** What's behind a platform, or the track between two. It's what goes by the windows, but standing still, and without what stands right beside the train. `ground` is the row it all comes down to. */
	still(g: Canvas, columns: number, ground: number): void {
		const { hour, windows } = this, up = ground - 53;
		for (const { strips, row } of this.#layers.filter((l) => typeof l.strips === 'string').reverse()) {
			const images = (windows.beside[this.station] ?? Object.values(windows.beside)[0]!)[strips as 'far' | 'near'].map((names) => this.#piece(names, hour!.day));
			for (let i = 0, x = 0; x < columns; x += images[i++ % images.length]!.width) g.drawImage(images[i % images.length]!, x, row + up);
		}
		const [sky, on] = blank(columns, ground);
		this.#sky(on, columns, hour!, hour!.row + up);
		g.drawImage(sky, 0, 0);
	}
	/** `gone` is how far the train has come. In the open there's sky all the way up, and `wall` is the row the floor starts at. `beside` is a train on the next track. */
	draw(g: Canvas, columns: number, gone: number, { wall = SILL, open = false, time = 0, beside = null as number | null } = {}): void {
		const { hour, windows } = this, high = wall - SILL, top = open ? -SILL : high > 0 ? -high : 19;
		g.save();
		g.beginPath();
		g.rect(0, top, columns, wall - top);
		g.clip();
		g.translate(0, wall - SILL);
		if (hour && top <= 0) { const sky = this.#piece([hour.sky], hour.lit, hour.tone); for (let x = 0; x < columns; x += sky.width) g.drawImage(sky, 0, 0, sky.width, 1, x, -2 * SILL, sky.width, hour.row + 2 * SILL); }
		if (hour) this.#sky(g, columns, hour, hour.row);
		for (const { strips, row, speed, apart = 0, drifts = 0, beats } of this.#layers) {
			const every = typeof strips === 'string' ? (windows.beside[this.station] ?? Object.values(windows.beside)[0]!)[strips] : strips, all = beats ? [every[Math.floor(time * beats) % every.length]!] : every, images = all.map((names) => this.#piece(names, hour ? hour.day : true)), wide = images[0]!.width + apart, off = Math.round(gone * speed + time * drifts);
			for (let i = Math.floor(off / wide); i * wide < off + columns; i++) this.#put(g, images[((i % images.length) + images.length) % images.length]!, i * wide - off, row, !hour);
		}
		if (beside !== null) this.#beside(g, columns, beside);
		g.restore();
	}
	/** A train on the next track, and `gone` is how many seconds it's been going by, less than nothing if it's going left. It has a first car and a last. */
	#beside(g: Canvas, columns: number, gone: number): void {
		const { alongside: layer } = this.windows;
		if (!layer || typeof layer.strips === 'string') return;
		// As light inside as it ever is, so it looks the same at any hour.
		const cars = layer.strips.map((names) => this.#piece(names, true)), wide = cars[0]!.width, long = OTHER.cars * wide, x = -long + Math.abs(gone) / OTHER.lasts * (columns + long);
		for (let i = 0; i < OTHER.cars; i++) { const at = Math.round(x + i * wide); if (at > -wide && at < columns) g.drawImage(cars[i % cars.length]!, gone > 0 ? at : columns - at - wide, layer.row); }
	}
}

/** What runs past the windows: lamps in the tunnel, or the marsh and the town at night. `gone` is how far the train has come. */
export function outside(g: Canvas, columns: number, open: boolean, gone: number, speed: number): void {
	const wrap = (v: number, by: number) => ((v % by) + by) % by, span = columns + 80;
	if (!open) {
		block(g, '#081d24', 0, 0, columns, 64);
		for (let i = 0; i < span / 57; i++) { const x = wrap(i * 57 - gone * 3, Math.ceil(span / 57) * 57) - 40; block(g, '#0f3641', x + 20, 0, 5, 64); block(g, speed > 60 ? '#ffb837' : '#c98f1b', x, 24, 3 + speed * 0.08, 2); }
		return;
	}
	block(g, '#0a2b3a', 0, 0, columns, 64);
	block(g, '#cfe0d8', columns * 0.7, 19, 6, 6);
	const homes = Math.ceil(span / 19);
	for (let i = 0; i < homes; i++) { const x = wrap(i * 19 - gone * 0.25, homes * 19) - 20, h = 5 + (i * 7 + 3) % 9; block(g, '#071f2a', x, 33 - h, 15, h + 4); if (h > 8) block(g, '#ffd98a', x + 4, 28, 1, 1); }
	block(g, '#17505a', 0, 36, columns, 3);
	block(g, '#0d2f33', 0, 39, columns, 25);
	for (let i = 0; i < span / 11; i++) block(g, '#1b4a44', wrap(i * 11 - gone * 1.4, Math.ceil(span / 11) * 11) - 10, 38 + (i * 5) % 7, 1, 9);
}
