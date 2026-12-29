import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { Plugin } from 'vite';
import type { Art } from '../src/art/check.ts';
import { type Frame, note, type Palette, readPalette, readSheet, type Sheet } from '../src/art/grids.ts';
import { calls, deal, type Kit, type Layout, readShades, together } from '../src/art/places.ts';
import type { Riders } from '../src/art/ride.ts';
import { worn } from '../src/art/wear.ts';
import type { Place } from '../src/rules/content.ts';

// The front page is the first thing anyone loads, so it gets only the drawings it shows. They still come from art/.

/** There are no quiet rides here. */
const NOBODY: Riders = { her: '', seated: [], gives: { who: '', draw: '', reach: 0 }, growth: ['', ''], far: [], near: [] };
/** The three cars she walks through, by number, and who's in them. */
const CARS = ['0767', '0766', '0745'], HERE = { people: ['track-walker'], weapons: ['rivet-gun'], tools: ['lantern', 'cell'], enemies: ['crawler', 'lamp-eater', 'nest'], things: ['pole', 'coming'] };
/** She never does these there. */
const NEVER = /^(dash|down\d|thrown|braced)$/;

/** A picture file, from a drawing. `faded` is how much of its color the sun has had. */
export function picture({ rows }: Pick<Frame, 'rows'>, palette: Palette, faded = 0): Buffer {
	const letters = [...new Set(rows.join(''))], rgb = (c: string) => [1, 3, 5].map((i) => parseInt(palette[c]!.slice(i, i + 2), 16)), sun = rgb('w');
	// Whatever has moved in since hasn't been in the sun.
	const ink = letters.map((c) => (c === '.' ? [0, 0, 0] : rgb(c).map((v, i) => ('pPdhk'.includes(c) ? v : Math.round(v + (sun[i]! - v) * faded)))));
	const crcs = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
	const chunk = (name: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4);
		size.writeUInt32BE(data.length);
		sum.writeUInt32BE((body.reduce((c, b) => crcs[(c ^ b) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0);
		return Buffer.concat([size, body, sum]);
	};
	const head = Buffer.alloc(13);
	head.writeUInt32BE(rows[0]!.length, 0);
	head.writeUInt32BE(rows.length, 4);
	head.set([8, 3, 0, 0, 0], 8);
	return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('PLTE', Buffer.from(ink.flat())), chunk('tRNS', Buffer.from(letters.map((c) => (c === '.' ? 0 : 255)))), chunk('IDAT', deflateSync(Buffer.concat(rows.map((row) => Buffer.from([0, ...[...row].map((c) => letters.indexOf(c))]))), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** The same, written out where a page would have the picture's address. */
export const png = (...of: Parameters<typeof picture>) => `data:image/png;base64,${picture(...of).toString('base64')}`;

/** Everything the ride is drawn with. `layout` is all three cars in a row, and `bites` is the end of the notice as it goes, side by side. */
export interface Drawings { art: Art; layout: Layout; bites: string }
export function drawings(root: string): Drawings {
	const text = (file: string) => readFileSync(join(root, 'art', file), 'utf8'), json = (file: string) => JSON.parse(text(file)), sheet = (file: string) => readSheet(text(file)), palette = readPalette(text('palette.txt'));
	const folder = (name: keyof typeof HERE) => Object.fromEntries(HERE[name].map((id): [string, Sheet] => { const { notes, frames } = sheet(`${name}/${id}.txt`); return [id, { notes, frames: Object.fromEntries(Object.entries(frames).filter(([f]) => name !== 'people' || !NEVER.test(f))) }]; }));
	// What they have on is up to the line, as it is in the game.
	const { wears }: Place = JSON.parse(readFileSync(join(root, 'content/lines/blue/places.json'), 'utf8'))[0], shells = Object.fromEntries(HERE.enemies.flatMap((id): [string, Sheet][] => { const on = wears?.[id]; return on ? [[worn(on).shell, sheet(`shells/${worn(on).shell}.txt`)]] : []; }));
	const all = together(readdirSync(join(root, 'art/places/blue-car')).filter((f) => f.endsWith('.txt')).map((f) => sheet(`places/blue-car/${f}`))), kit: Kit = json('places/blue-car/kit.json').car;
	// The growth stays out of the walls here. It's all on the floor, where she can get at it.
	const cars = CARS.map((number) => deal(kit, number, '', 0)).map((l) => ({ ...l, bays: l.bays.map((bay) => bay.filter((name) => !name.startsWith('in-'))) }));
	const layout: Layout = {
		width: kit.width * cars.length, floor: kit.floor, bays: cars.flatMap((l) => l.bays),
		working: cars.flatMap((l, k) => (l.working ?? []).map((i) => i + cars.slice(0, k).reduce((n, c) => n + c.bays.length, 0))),
		also: cars.flatMap((l, k) => (l.also ?? []).map((a) => ({ ...a, x: a.x + k * kit.width })))
	};
	const { frames } = sheet('front/notice.txt'), bites = [0, 1, 2, 3].map((n) => frames[`bite${n}`]!.rows);
	return {
		art: {
			palette, shades: readShades(text('shades.txt')), places: { 'blue-car': Object.fromEntries([...new Set(calls(layout))].map((name) => [name, all[name]!])) }, rooms: {}, trains: {}, home: { sheet: {}, camp: { pieces: [], looks: [], stands: [], lights: [], pools: [], riders: NOBODY } }, pages: {}, map: {}, notes: {}, views: {}, rides: {},
			people: folder('people'), weapons: folder('weapons'), tools: folder('tools'), enemies: folder('enemies'), shells, twists: {}, things: folder('things')
		},
		layout, bites: png({ rows: bites[0]!.map((_, y) => bites.map((b) => b[y]).join('')) }, palette)
	};
}

/** Long runs of one letter, written as the letter and how many. */
const pack = (key: string, value: unknown) => (key === 'rows' ? (value as string[]).join('\n').replace(/([^\n])\1{4,}/g, (run, c) => `${c}{${run.length}}`) : value);
const ID = 'virtual:front', UNPACK = '(k, v) => (k === "rows" ? v.replace(/(.)\\{(\\d+)\\}/g, (_, c, n) => c.repeat(n)).split("\\n") : v)';

/** Puts the drawings into the front page and its script. In index.html, `art/front/storage.txt` is the picture that file makes. */
export const front: Plugin = {
	name: 'front',
	resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
	load(id) {
		if (id !== `\0${ID}`) return;
		for (const file of readdirSync(join(import.meta.dirname, '../art'), { recursive: true, encoding: 'utf8' })) if (/^(front|places\/blue-car|people|weapons|tools|enemies|shells|things)\/.*\.|^\w+\.txt$/.test(file)) this.addWatchFile(join(import.meta.dirname, '../art', file));
		return `export const { art, layout, bites } = JSON.parse(${JSON.stringify(JSON.stringify(drawings(join(import.meta.dirname, '..')), pack))}, ${UNPACK});`;
	},
	transformIndexHtml: {
		order: 'pre',
		handler: (page) => page.replace(/"art\/front\/(\w+)\.txt"/g, (_, name) => {
			const read = (file: string) => readFileSync(join(import.meta.dirname, '../art', file), 'utf8'), { notes, frames } = readSheet(read(`front/${name}.txt`));
			return `"${png(frames.whole!, readPalette(read('palette.txt')), note(notes, 'faded', 0))}"`;
		})
	}
};
