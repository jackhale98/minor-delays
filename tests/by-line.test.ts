import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { read, SPARE, split } from '../scripts/by-line.ts';
import type { Art } from '../src/art/check.ts';
import { add, art, artOf } from '../src/art/index.ts';
import { carOf, plainOf } from '../src/art/places.ts';
import { pack, unpack } from '../src/art/pack.ts';
import { home, lines, published, rails } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { roomsWhere, stage, WAY } from '../src/play/look.ts';
import { beyondAt } from '../src/rules/beyond.ts';
import { pieces } from '../src/rules/builds.ts';
import { STEP } from '../src/rules/fight.ts';
import { stand } from '../src/rules/track.ts';
import { put, STILL } from './rules.ts';

// The game starts with what any line could need, and gets each line's own drawings when she's heading there. These are about which
// files go where. What she sees while she waits for some is in tests/deliveries.test.ts.

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), files = read(root), all = split(files), { content } = published;
const textOf = (paths: readonly string[]) => Object.fromEntries(paths.map((p) => [p, files[p]!])), firstArt = () => artOf(Object.fromEntries(all.first.map((p) => [`/${p}`, files[p]!])));
const into = (to: Art, paths: readonly string[]) => { for (const _ of add(to, unpack(pack(textOf(paths))))) { /* all at once */ } return to; };

test('the game has all its drawings once it has every line\'s', () => {
	expect(Object.keys(all.lines).sort()).toEqual([...lines.keys()].sort());
	expect([...new Set([...all.first, ...Object.values(all.lines).flat(), ...all.spare])].sort()).toEqual(Object.keys(files).filter((p) => p.startsWith('art/')).sort());
	const got = firstArt();
	for (const paths of [...Object.values(all.lines), all.spare]) into(got, paths);
	expect(got).toEqual(art);
});

test('nothing comes twice, and two lines that share a drawing both have it', () => {
	for (const paths of [...Object.values(all.lines), all.spare]) expect(paths.filter((p) => all.first.includes(p))).toEqual([]);
	expect(all.spare.filter((p) => Object.values(all.lines).flat().includes(p))).toEqual([]);
});

test('a place that isn\'t in the game yet is only for the test page', () => {
	const themes = Object.values(content.beyond).filter((b) => b.hidden).flatMap((b) => Object.keys(b.rooms)).flatMap((r) => content.rooms[r]!.theme ?? []), its = (paths: readonly string[]) => paths.filter((p) => themes.includes(p.split('/')[2]!));
	for (const paths of [all.first, ...Object.values(all.lines)]) expect(its(paths)).toEqual([]);
	expect(its(all.spare)).toEqual(Object.keys(files).filter((p) => p.startsWith('art/places/') && themes.includes(p.split('/')[2]!)));
});

test('a file that stops halfway isn\'t taken for a whole one', () => {
	const whole = pack({ 'art/things/a.txt': '[whole]\n..\n', 'art/things/b.txt': '' });
	expect(unpack(whole)).toEqual({ 'art/things/a.txt': '[whole]\n..\n', 'art/things/b.txt': '' });
	for (const not of ['', '<!DOCTYPE html>', whole.slice(0, -3), whole.slice(0, 30)]) expect(() => unpack(not)).toThrow('not all of them');
});

describe('another line', () => {
	// A whole line of its own, made out of one there is: its stations, rooms, places and things all have new names.
	const [id] = [...lines.keys()].filter((l) => l !== home.line), of = all.lines[id!]!, mine = new Set(Object.values(all.lines).filter((l) => l !== of).flat());
	const folder = Object.keys(files).find((p) => p.endsWith('/line.json') && (JSON.parse(files[p]!) as { id: string }).id === id)!.replace('/line.json', ''), stations = lines.get(id!)!.line.stations.map((s) => s.id);
	const own = of.filter((p) => !mine.has(p)), names = [...new Set([...own.map((p) => (p.startsWith('art/things/') ? p.slice(11, -4) : p.split('/')[2]!)), ...stations, ...Object.entries(content.rooms).filter(([, r]) => r.line === id || stations.includes(r.at ?? '') || Object.values(r.leads ?? {}).some((l) => content.rooms[l.room]!.line === id)).flatMap(([r, { before = [] }]) => [r].concat(before)), ...stations.flatMap((s) => [...Object.keys(content.beyond[s]?.rooms ?? {}), ...Object.keys(content.keeps).filter((k) => content.keeps[k]!.at === s)]), ...content.fleets[id!]!.ordinary, ...Object.keys(content.fleets[id!]!.special)])];
	const renamed = (text: string) => text.replace(/[\w-]+/g, (word) => (word === carOf(id!) ? carOf('Newline') : names.includes(word) ? `new-${word}` : word === id ? 'Newline' : word));
	// The files in a place keep their names, since those are only ours.
	const moved = (path: string) => (path.startsWith('art/places/') ? path.replace(/[^/]+(?=\/[^/]+$)/, renamed) : renamed(path)).replace(folder, 'content/lines/newline');
	const more: Record<string, string> = {};
	for (const [path, text] of Object.entries(files)) {
		const to = moved(path);
		if (to !== path && !path.startsWith('src/')) more[to] = renamed(text);
	}
	const bigger = split({ ...files, ...more });

	test('doesn\'t add anything to what the game starts with', () => {
		expect(Object.keys(more).length).toBeGreaterThan(100);
		expect(bigger.first).toEqual(all.first);
		for (const line of Object.keys(all.lines)) expect(bigger.lines[line]).toEqual(all.lines[line]);
	});
	test('has all of its own in its own file', () => {
		const its = new Set(bigger.lines.Newline);
		expect(own.map(moved).filter((p) => !its.has(p))).toEqual([]);
		// What's below its stations that isn't in the game yet is only for the test page, the same as it was for the other.
		expect([...bigger.spare].sort()).toEqual([...new Set([...all.spare, ...all.spare.map(moved)])].sort());
	});
});

test('a line\'s own plain platform comes with that line, and no other', () => {
	for (const id of lines.keys()) {
		const path = `art/places/${plainOf(id)}/platform.txt`, more = split({ ...files, [path]: '[bay]\nkk\n' });
		expect(more.first).toEqual(all.first);
		for (const line of lines.keys()) expect(more.lines[line]!.includes(path), `${path} with ${line}`).toBe(line === id);
	}
});

test('the game doesn\'t start with any line\'s places, or with more than it did with two lines', () => {
	// If this fails for a new line, something every line has is calling for one of its drawings by name. Look at what's new in `first`.
	const places = new Set([...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)).concat(Object.values(content.rooms).flatMap((r) => (r.line || r.at ? r.theme ?? [] : []))));
	expect(all.first.filter((p) => p.startsWith('art/places/') && places.has(p.split('/')[2]!))).toEqual([]);
	expect(gzipSync(all.first.map((p) => files[p]).join('\n')).length / 1e3).toBeLessThan(100);
});

test('any station\'s page can be read at home, whichever line it\'s on', () => {
	const pages = [...lines.keys()].flatMap((id) => Object.values(rails(lines.get(id)!).places)).flatMap(({ madeOf }) => madeOf.page ?? []), { things } = firstArt();
	expect(pages.length).toBeGreaterThan(0);
	expect(pages.filter((page) => !Object.hasOwn(things, page))).toEqual([]);
});

describe('the site', async () => {
	const { output } = await build({ root, logLevel: 'silent', configFile: `${root}/vite.config.ts`, build: { write: false } }) as Extract<Awaited<ReturnType<typeof build>>, { output: unknown }>;
	const named = (name: string) => output.find((f) => f.fileName === name)!, page = String((named('play/index.html') as { source: string }).source), meta = /<meta name="lines" content="([^"]+)">/.exec(page)![1]!.split(' ');

	test('has a file for each line, which the page knows the name of, home\'s first', () => {
		expect(meta.filter((_, i) => !(i % 2)).sort()).toEqual([...lines.keys()].sort());
		expect(meta[0]).toBe(home.line);
		for (const [i, line] of meta.entries()) if (!(i % 2)) expect(unpack(String((named(`assets/${meta[i + 1]}`) as { source: string }).source))).toEqual(textOf(all.lines[line]!));
	});
	test('has a page that asks for the line she\'s on before the game\'s here', () => {
		const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code!).find((code) => code.includes('meta[name=lines]'))!, other = [...lines.keys()].find((l) => l !== home.line)!;
		/** What the page asks for, going by what the game's left a note of. */
		const asks = (note: string | null | undefined) => {
			const links: Record<string, string>[] = [], store = note === null ? undefined : { 'minor-delays.on': note };
			new Function('document', 'localStorage', script)({ querySelector: (what: string) => { expect(what).toBe('meta[name=lines]'); return { content: meta.join(' ') }; }, createElement: () => ({}), head: { append: (link: Record<string, string>) => void links.push(link) } }, store);
			// Any different from how the game asks, and the phone would get it twice.
			for (const link of links) expect(link).toMatchObject({ rel: 'preload', as: 'fetch', crossOrigin: '' });
			return links.map((l) => l.href!.replace('../assets/', ''));
		};
		const of = (line: string) => meta[meta.indexOf(line) + 1]!;
		expect(asks(other)).toEqual([of(other)]);
		expect(asks(`${home.line} ${other}`)).toEqual([of(home.line), of(other)]);
		for (const nothing of [undefined, null, '', 'A line that\'s gone']) expect(asks(nothing)).toEqual([of(home.line)]);
	});
	test('has none of their drawings in the game itself', () => {
		// Everything the page needs before it can start, and whatever those need.
		const first = new Set<string>(), still = [...page.matchAll(/(?:src|href)="\.\.\/(assets\/[^"]+\.js)"/g)].map(([, f]) => f!);
		for (let f; (f = still.pop());) if (!first.has(f)) { first.add(f); const chunk = named(f); if (chunk.type === 'chunk') still.push(...chunk.imports); }
		const code = [...first].map((f) => (named(f) as { code: string }).code).join('\n'), rows = (paths: readonly string[]) => paths.filter((p) => p.endsWith('.txt')).flatMap((p) => files[p]!.split('\n').filter((row) => /^[\w.]{30,}$/.test(row) && new Set(row).size > 5));
		const shared = new Set(rows(all.first)), has = (row: string) => code.includes(row);
		expect(rows(all.first).filter((r) => !has(r)).length).toBe(0);
		for (const paths of Object.values(all.lines)) expect(rows(paths).filter((r, i) => i % 20 === 0 && !shared.has(r)).filter(has)).toEqual([]);
		// With two lines it was 490 kB. Everything another line adds to it is what its rooms do, and not how they look.
		expect(gzipSync(code).length / 1e3).toBeLessThan(600);
		for (const url of [...meta.filter((_, i) => i % 2), (output.find((f) => f.fileName.startsWith(`assets/${SPARE}-`))!.fileName.slice(7))]) expect(code).toContain(url);
	});
}, 60e3);

describe('with only one line\'s drawings', () => {
	const canvas = () => { const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}), set: () => true }); return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement; };
	beforeEach(() => void vi.stubGlobal('document', { createElement: canvas }));
	afterEach(() => void vi.unstubAllGlobals());

	test.each([...lines.keys()])('everything on the %s Line can be drawn', (id) => {
		const missing = new Set<string>();
		/** The same drawings, and a note of every one that's asked for and isn't there yet. */
		const noted = <T extends object>(what: T, whole: T, name: string): T => new Proxy(what, { get: (o, k) => { if (!Reflect.has(o, k) && Object.hasOwn(whole, k)) missing.add(`${name}/${String(k)}`); return Reflect.get(o, k) as unknown; } });
		const here = into(firstArt(), all.lines[id]!), { things, places, rooms, trains, views, rides } = here;
		for (const [place, frames] of Object.entries(places)) places[place] = noted(frames, art.places[place]!, place);
		const some = { ...here, things: noted(things, art.things, 'things'), places: noted(places, art.places, 'places'), rooms: noted(rooms, art.rooms, 'rooms'), trains: noted(trains, art.trains, 'trains'), views: noted(views, art.views, 'views'), rides: noted(rides, art.rides, 'rides') };
		const { stations } = lines.get(id)!.line, scene = new Scene(canvas(), some, content), every = Object.keys(content.keeps), passages = Object.keys(content.rooms).filter((r) => { const { kind, line, leads } = content.rooms[r]!; return (kind === 'home' && line === id) || (kind === 'passage' && Object.values(leads!).some((l) => content.rooms[l.room]!.line === id) && Object.values(leads!).every((l) => [id, home.line].includes(content.rooms[l.room]!.line!))); });
		scene.resize(1136, 520);
		const looks = [...passages.map((room) => ({ room, at: home.station })), ...stations.flatMap((s) => roomsWhere(content, lines, home.station, s.id).filter((r) => (content.rooms[r.id]!.line ?? id) === id && (content.rooms[r.id]!.kind !== 'beyond' || beyondAt(content, s.id))).map((r) => ({ room: r.id, at: s.id }))), ...roomsWhere(content, lines, home.station, WAY).filter((r) => content.rooms[r.id]!.kind !== 'car').flatMap((r) => [1, stations.length >> 1].map((i) => ({ room: r.id, at: stations[i]!.id }))),
			...[...content.fleets[id]!.ordinary, ...Object.keys(content.fleets[id]!.special)].map((room) => ({ room, at: stations[1]!.id }))];
		for (const [i, look] of looks.entries()) {
			const mine = stations.some((s) => s.id === home.station), on = Object.fromEntries([...lines].filter(([l]) => !mine || l === id || look.at === home.station).map(([l, folder]) => [l, rails(folder)]));
			const s = stage(content, { seed: i, weapon: Object.keys(content.weapons)[i % 3]!, kind: 'day', lines: on, lit: [home.station, look.at], has: every, built: pieces(content).map((b) => b.id) }, mine ? { ...home, line: id } : home, { ...look, hour: '', weapon: '', growth: '' }), { run } = s, where = { name: s.here, color: '#123456', read: 1 };
			// She's come from this line's side of it.
			if (content.rooms[look.room]!.kind === 'passage') run.at = stand(run.lines, id, home.station);
			const kinds = Object.keys(content.enemies).filter((k) => !/^boss/.test(k));
			if (run.fight && content.rooms[look.room]!.kind !== 'home' && content.rooms[look.room]!.kind !== 'passage') put(s, kinds[i % kinds.length]!, run.fight.width / 2, 130);
			for (let n = 0; n < 0.5 / STEP && run.fight; n++) { s.step(STILL); run.health = run.full; scene.step(run, where); if (n % 10 === 0) scene.draw(run, where, { train: null, stick: null, exits: { down: true, up: true }, name: (x: string) => x }); }
			expect([look, [...missing]]).toEqual([look, []]);
		}
		expect(looks.length).toBeGreaterThan(stations.length);
	}, 60e3);
});
