import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { drawings, png } from '../scripts/front.ts';
import { logo } from '../scripts/logo.ts';
import { readPalette, readSheet } from '../src/art/grids.ts';
import { calls } from '../src/art/places.ts';
import { home, lines } from '../src/content/index.ts';
import type { Line, Timetable } from '../src/content/types.ts';
import { Asked } from '../src/front/asked.ts';
import { aboard, shows } from '../src/front/ride.ts';
import { type Heard, sign } from '../src/front/sign.ts';
import { MbtaFeed, RequestBudget } from '../src/trains/mbta.ts';
import file from '../content/lines/blue/line.json' with { type: 'json' };
import { T0, whole } from './whole.ts';

const { line, timetable } = lines.get('Blue')!, station = line.stations.findIndex((s) => s.id === home.station), MINUTE = 6e4, page = readFileSync('index.html', 'utf8');
const at = (time: string) => Date.parse(`2026-12-28T${time}-05:00`), says = (now: number, heard: Heard | null, t: Timetable = timetable) => sign(line, t, station, now, heard).says;
/** Asks for the line with `reply` for an answer, and keeps what was asked for. */
const ask = async (reply: () => Promise<Response> | Response, now = T0) => {
	const sent: string[] = [], asked = new Asked(line, new MbtaFeed(line, (async (url: string) => { sent.push(url); return reply(); }) as unknown as typeof fetch, () => now, new RequestBudget()), () => now);
	await asked.ready;
	return { asked, sent };
};
const answer = async () => (await ask(() => Response.json(whole()))).asked.heard!;

describe('the sign on the front page', () => {
	test('it has a real train, the one nearest home, with its car, its next stop and how late it is', async () => {
		const heard = await answer(), shown = sign(line, timetable, station, T0, heard);
		expect(shown.says).toEqual(['Blue Line car 0767', 'Next stop Government Center', '19 minutes late']);
		expect(Math.abs(shown.at! - station)).toBeLessThan(3);
	});
	test('it stays on the same train until the answer is too old, and then says when that was', async () => {
		const heard = await answer(), first = says(T0, heard);
		expect(says(T0 + 60e3, heard)[0]).toBe(first[0]);
		expect(says(T0 + 5 * MINUTE, heard)).toEqual([...first.slice(0, 2), `${first[2]} at 6:35 AM`]);
	});
	test('lateness comes from the MBTA\'s own timetable, and without that it isn\'t there', async () => {
		const heard = await answer(), shift = (by: number | null): Heard => ({ ...heard, trips: heard.trips.map((t) => ({ ...t, stops: t.stops.map((s) => ({ ...s, planned: by === null ? null : (s.leaves ?? s.at) - by * MINUTE })) })) });
		expect(says(T0, shift(7))[2]).toBe('7 minutes late');
		expect(says(T0, shift(1))[2]).toBe('On time');
		expect(says(T0, shift(-4))[2]).toBe('4 minutes early');
		expect(says(T0, shift(null))).toHaveLength(2);
	});
	test('it goes by where the train ends when nobody says which car it is', async () => {
		expect(says(T0, { ...await answer(), trains: [] })[0]).toMatch(/^Blue Line to (Wonderland|Bowdoin)$/);
	});
	test('with no answer, or one from long ago, it has the next train in the timetable and says so', async () => {
		const next = ['Blue Line to Bowdoin', 'Leaves State 6:36 AM', 'By the timetable'];
		expect(says(T0, null)).toEqual(next);
		expect(says(T0, { ...await answer(), at: T0 - 30 * MINUTE })).toEqual(next);
	});
	test('after the last train it has the first one of the morning, whether the MBTA answered or not', () => {
		const first = ['Blue Line, first train', 'Leaves State 5:18 AM', 'By the timetable'];
		expect(says(at('02:30:00'), null)).toEqual(first);
		expect(says(at('02:30:00'), { at: at('02:30:00'), trips: [], trains: [] })).toEqual(first);
	});
	test('when it answers and there\'s nothing out there in the daytime, that\'s what it says', () => {
		const heard = { at: at('12:00:00'), trips: [], trains: [] };
		expect(says(heard.at, heard)).toEqual(['Blue Line', 'No trains right now']);
		expect(says(heard.at + 5 * MINUTE, heard)).toEqual(['Blue Line', 'No trains at 12:00 PM']);
		expect(says(heard.at + 30 * MINUTE, heard)[2]).toBe('By the timetable');
	});
	test('with no trains all day it doesn\'t make one up', () => {
		expect(says(at('12:00:00'), null, { ...timetable, days: { weekday: [], saturday: [], sunday: [] } })).toEqual(['Blue Line', 'No trains today']);
	});
});

describe('asking the MBTA', () => {
	test('the page sends one request for the whole line, and never another', async () => {
		const { asked, sent } = await ask(() => Response.json(whole()));
		expect(asked.heard!.trips.length).toBeGreaterThan(10);
		expect(asked.heard!.trains.map((t) => t.cars.length)).toContain(6);
		for (let t = T0; t < T0 + 864e5; t += 7 * MINUTE) says(t, asked.heard);
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatch(/\/predictions\?filter\[route\]=Blue&/);
	});
	test('it doesn\'t ask again after a refusal or no answer at all', async () => {
		for (const reply of [() => new Response('', { status: 429 }), () => new Response('', { status: 400 }), () => new Response('not json'), () => Promise.reject(new Error('no connection'))]) {
			const { asked, sent } = await ask(reply);
			expect([asked.heard, sent.length]).toEqual([null, 1]);
		}
	});
	test('nothing on the page asks for alerts', () => {
		for (const name of readdirSync('src/front').filter((f) => f.endsWith('.ts'))) expect(readFileSync(`src/front/${name}`, 'utf8')).not.toMatch(/alert/i);
	});
});

describe('the page itself', () => {
	test('she sets off, and burns out the last of the growth when she gets to it', () => {
		const { run, shift, sim: { fight }, nest } = aboard(), walk = (to: number) => { for (let i = 0; i < 6000 && Math.abs(fight.player.x - to) > 2; i++) step(Math.sign(to - fight.player.x)); };
		const step = (x: number) => { run.health = run.full; fight.left = 1e6; nest.timer = 99; shift.step({ x, y: 0 }); };
		expect([fight.kind, run.phase, fight.over]).toEqual(['car', 'fight', null]);
		walk(nest.x - 60);
		for (let i = 0; i < 3000 && nest.health > 0; i++) step(0);
		expect([nest.health <= 0, run.fight === fight, run.phase]).toEqual([true, true, 'fight']);
	});
	test('the nest lets out growth there\'s a drawing for, for as long as she stands there', () => {
		const { run, shift, sim: { fight } } = aboard(), { art } = drawings('.'), seen = new Set<string>();
		for (let i = 0; i < 60 * 60; i++) {
			run.health = run.full;
			fight.left = 1e6;
			shift.step({ x: 0, y: 0 });
			for (const e of fight.growth) { seen.add(e.kind); e.health = Math.min(e.health, i % 600 ? e.health : 0.1); expect([Object.keys(art.enemies).includes(e.kind), e.twist]).toEqual([true, undefined]); }
		}
		expect(seen.size).toBeGreaterThan(1);
	});
	test('it\'s on the line home is on', () => { expect((file as Line).id).toBe(home.line); });
	test('Play is a plain link to the game, and the small print is there without a script', () => {
		expect(page).toMatch(/<a class="push" href="play\/">/);
		expect(page).toContain('>Not associated with the MBTA.<');
		expect(page).toContain(`>${line.ends[0]} to ${line.ends[1]}<`);
	});
	test('it has three ads, each a drawing that\'s there', () => {
		const named = [...page.matchAll(/"art\/front\/(\w+)\.txt"/g)].map((m) => m[1]!), palette = readPalette(readFileSync('art/palette.txt', 'utf8'));
		expect(readdirSync('art/front').sort()).toEqual(named.map((n) => `${n}.txt`).sort());
		expect(named).toHaveLength(3);
		for (const name of named) for (const [frame, { rows }] of Object.entries(readSheet(readFileSync(`art/front/${name}.txt`, 'utf8')).frames)) {
			expect([name, frame, rows.length, new Set(rows.map((r) => r.length)).size]).toEqual([name, frame, 52, 1]);
			expect([...new Set(rows.join(''))].filter((c) => c !== '.' && !palette[c])).toEqual([]);
			if (frame === 'whole') expect(page).toContain(`"art/front/${name}.txt" width="${rows[0]!.length}" height="52"`);
			expect(png({ rows }, palette)).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
		}
	});
	test('the name is its drawing, at the size it\'s drawn', () => {
		const { rows } = readSheet(readFileSync('art/logo.txt', 'utf8')).frames.name!;
		expect(page).toContain(`<h1><img src="art/logo.txt" width="${rows[0]!.length}" height="${rows.length}" alt="Minor Delays"></h1>`);
		expect(readFileSync('src/front/style.css', 'utf8')).toContain(`h1 img{width:calc(var(--px)*${rows[0]!.length});height:calc(var(--px)*${rows.length})}`);
	});
	test('its colors are the game\'s', () => {
		const palette = readPalette(readFileSync('art/palette.txt', 'utf8')), style = readFileSync('src/front/style.css', 'utf8');
		for (const [, letter, color] of style.matchAll(/--(\w):(#\w+)/g)) expect([letter, color!.length < 7 ? color!.replace(/\w/g, '$&$&') : color]).toEqual([letter, palette[letter!]!.toLowerCase()]);
	});
	/** Counts the canvases that get made, on a page with nothing to look at. */
	const blind = () => {
		const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' || name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 9 }) : /ImageData$/.test(String(name)) ? (...size: number[]) => ({ data: new Uint8ClampedArray(size.at(-1)! * size.at(-2)! * 4) }) : () => {}), set: () => true });
		const seen = { made: 0 }, canvas = () => { seen.made++; return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement; };
		vi.stubGlobal('document', { createElement: canvas });
		return { seen, canvas };
	};
	const bare = { train: null, exits: { down: false, up: false }, name: () => '', stick: null };
	test('it can be drawn all the way down with only the drawings the page has', () => {
		const { canvas } = blind();
		const { run, shift, sim: { fight } } = aboard(), here = { name: '', color: line.color }, scenes = [true, false].map((bright) => shows(canvas(), bright));
		for (const scene of scenes) scene.resize(1136, 520);
		for (let i = 0; i < 60 * 40; i++) {
			run.health = run.full;
			fight.left = 1e6;
			shift.step({ x: i < 60 * 25 ? 1 : 0, y: 0 });
			for (const scene of scenes) { scene.step(run, here); if (i % 10 === 0) scene.draw(run, here, bare); }
		}
		expect(fight.player.x).toBeGreaterThan(600);
		vi.unstubAllGlobals();
	});
	test('nothing\'s left to draw for the first time once she\'s off, going down or coming back, or when the lights come on', () => {
		const { seen, canvas } = blind(), { run, shift, sim: { fight }, nest } = aboard(), here = { name: '', color: line.color }, dark = shows(canvas(), false), bright = shows(canvas(), true, dark);
		for (const scene of [dark, bright]) { scene.ready(run, here); scene.resize(1136, 520); }
		for (const drawing of dark.everyone(run)) expect(drawing).toBeUndefined();
		const go = (scene: typeof dark, x: number, seconds: number) => {
			for (let i = 0; i < 60 * seconds; i++) {
				run.health = run.full;
				fight.left = 1e6;
				shift.step({ x, y: 0 });
				scene.step(run, here);
				if (i % 4 === 0) scene.draw(run, here, bare);
			}
		};
		for (const scene of [dark, bright]) go(scene, 0, 0.1);
		seen.made = 0;
		go(dark, 1, 12);
		go(dark, 0, 3);
		nest.health = 0;
		go(bright, 0, 1);
		go(bright, -1, 12);
		expect(seen.made).toBe(0);
		vi.unstubAllGlobals();
	});
	test('the train has a drawing for everything in it', () => {
		const { art, layout } = drawings('.');
		for (const name of calls(layout)) expect(art.places['blue-car']![name], name).toBeDefined();
	});
});

describe('the logo', () => {
	const { icons, marked, manifest } = logo('.'), feel = readFileSync('feel-test/manifest.webmanifest', 'utf8');
	test('each drawing is all one size, in the game\'s colors, and the icons have no holes', () => {
		const palette = readPalette(readFileSync('art/palette.txt', 'utf8')), { frames } = readSheet(readFileSync('art/logo.txt', 'utf8'));
		expect(Object.entries(frames).map(([name, { rows }]) => [name, rows[0]!.length, rows.length])).toEqual([['name', 141, 32], ['icon', 32, 32], ['tab', 16, 16]]);
		for (const [name, { rows }] of Object.entries(frames)) {
			expect(new Set(rows.map((r) => r.length)).size, name).toBe(1);
			expect([...new Set(rows.join(''))].filter((c) => !(palette[c] || (c === '.' && name === 'name')))).toEqual([]);
		}
	});
	test('every icon a page or an app asks for is made, and is the size it says', () => {
		const pages = [page, readFileSync('play/index.html', 'utf8'), readFileSync('feel-test/index.html', 'utf8')], asked = [...[...pages, manifest, feel].join('').matchAll(/icon-(\d+)\.png"/g)];
		expect(new Set(asked.map((m) => m[1]))).toEqual(new Set(Object.keys(icons).map((n) => /\d+/.exec(n)![0])));
		for (const [name, file] of Object.entries(icons)) expect([name, file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([name, ...Array(2).fill(Number(/\d+/.exec(name)![0]))]);
		for (const { src, sizes } of [manifest, feel].flatMap((m) => JSON.parse(m).icons as { src: string; sizes: string }[])) expect(sizes).toBe(src.replace(/.*icon-(\d+)\.png/, '$1x$1'));
	});
	test('the app has one that Android can crop, and the drawing is in every address', () => {
		const made = JSON.parse(marked(manifest)).icons as { src: string; purpose?: string }[];
		expect(made.filter((i) => i.purpose === 'maskable')).toHaveLength(1);
		for (const { src } of made) expect(src).toMatch(/^icon-\d+\.png\?[0-9a-f]{8}$/);
		expect(marked(page).match(/icon-\d+\.png\?[0-9a-f]{8}"/g)).toHaveLength(4);
	});
});
