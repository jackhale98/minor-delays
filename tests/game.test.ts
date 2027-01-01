import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { fightContent, home, lines, map, rails } from '../src/content/index.ts';
import { board } from '../src/trains/board.ts';
import { scheduled } from '../src/trains/timetable.ts';
import { beyondAt, goIn as comeIn, turned, waysFrom } from '../src/rules/beyond.ts';
import { pieces, stands } from '../src/rules/builds.ts';
import { stationLamps } from '../src/rules/lamps.ts';
import { worth } from '../src/rules/boss.ts';
import { cargo } from '../src/rules/finds.ts';
import { gatesOf, homeRooms, offOf, roomFor } from '../src/rules/home.ts';
import { money, nextTime } from '../src/play/words.ts';
import { aboard, dayOut } from '../src/play/rider.ts';
import type { Art } from '../src/art/check.ts';
import type { Game } from '../src/play/game.svelte.ts';
import type { Save } from '../src/play/save.ts';
import type { FightContent, Upgrade, Weapon } from '../src/rules/content.ts';
import { beats } from '../src/rules/parts.ts';
import { ends } from '../src/rules/parts/ends.ts';
import { MEANS, Shift } from '../src/rules/shift.ts';
import type { Fight } from '../src/rules/state.ts';
import type { Clack } from '../src/rules/switchboard.ts';
import alerts from './recorded/alerts-blue.json' with { type: 'json' };
import outages from './recorded/alerts-blue-new-and-old.json' with { type: 'json' };
import shuttles from './recorded/alerts-blue-shuttles.json' with { type: 'json' };
import orangeShuttles from './recorded/alerts-orange-shuttles.json' with { type: 'json' };
import late from './recorded/predictions-blue-late.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };
import { approach, beat } from './rules.ts';
import { RIDES, together, whole } from './whole.ts';

// The whole game with a pretend clock, feed, screen and device: what's on screen after a player does things in some order.

/** Whatever shows the way up to the buses, wherever there's one. */
const UPSTAIRS = Object.values(fightContent.rooms).flatMap((r) => (r.uses ?? []).flatMap((u) => u.way?.thing ?? []));
/** Home with everything up, for the tests that are about something else. */
const UP = pieces(fightContent).map((b) => b.id);
const NOON = '2026-12-29T17:00:00Z', NIGHT = '2026-12-29T08:30:00Z', EVENING = late.recorded, { line: LINE, station: HOME } = home;
type Answer = { data: { id: string; relationships: { trip: { data: { id: string } }; stop: { data: { id: string } } }; attributes: object }[] };
let feed: ((url: string) => unknown) | null, asked: string[], kept: Map<string, string>, blocked: boolean, drawn: number, pad: { connected: boolean; axes: number[]; buttons: { pressed: boolean }[] } | null, hidden: boolean;
/** The version of the page that's open, the page the site has now, what the tab remembers, and what's been asked of the site. */
let running: string, site: (() => string) | null, tab: Map<string, string>, pages: { url: string; cache: string }[], reloads: number;
/** What the page is made of: how the site answers for each file, and which have been asked for. */
let file: (name: string) => Response | Promise<Response>, files: string[];
const PAGE = 'https://example.test/minor-delays/play/', ASSETS = 'https://example.test/minor-delays/assets/', built = (version: string) => () => `<!DOCTYPE html><title>Minor Delays</title>\n<meta name="version" content="${version}">\n<script type="module" crossorigin src="../assets/play-${version}.js"></script>\n<link rel="stylesheet" crossorigin href="../assets/play-${version}.css">`;

/** A canvas that only counts what's drawn on it. */
const canvas = () => {
	const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' || name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : name === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : name === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : () => { if (name === 'drawImage' || name === 'fillRect') drawn++; }), set: () => true });
	return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' };
};
beforeEach(() => {
	feed = null; asked = []; kept = new Map([['minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP })]]); blocked = false; drawn = 0; pad = null; hidden = false;
	running = 'dev'; site = null; tab = new Map(); pages = []; reloads = 0; file = () => new Response('all of it'); files = [];
	vi.resetModules();
	vi.useFakeTimers();
	// The same shifts every time. Set SEED to try others.
	let random = Number(process.env.SEED ?? 1) * 7919;
	vi.spyOn(Math, 'random').mockImplementation(() => (random = (random * 16807) % 2147483647) / 2147483647);
	const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { if (blocked) throw new Error('SecurityError'); return store; } });
	vi.stubGlobal('document', { createElement: canvas, get hidden() { return hidden; }, querySelector: () => ({ content: running }) });
	vi.stubGlobal('location', { href: PAGE, pathname: new URL(PAGE).pathname, search: '', replace: (to: string) => { expect(to).toBe(new URL(PAGE).pathname); reloads++; } });
	vi.stubGlobal('sessionStorage', { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v) });
	vi.stubGlobal('navigator', { getGamepads: () => [pad] });
	vi.stubGlobal('matchMedia', () => ({ matches: false }));
	vi.stubGlobal('devicePixelRatio', 2);
	vi.stubGlobal('requestAnimationFrame', (go: (t: number) => void) => setTimeout(() => go(Date.now()), 50));
	vi.stubGlobal('cancelAnimationFrame', clearTimeout);
	vi.stubGlobal('fetch', async (url: string, how?: RequestInit) => {
		if (url === PAGE) { pages.push({ url, cache: how!.cache! }); if (!site) throw new Error('No connection'); return new Response(site()); }
		if (url.startsWith(ASSETS)) { files.push(url.slice(ASSETS.length)); return file(files.at(-1)!); }
		if (!url.includes('api-v3')) throw new Error('No site here');
		asked.push(/\/(\w+)\?/.exec(url)![1]!);
		if (!feed) throw new Error('The feed is down');
		return new Response(JSON.stringify(await feed(url)));
	});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type View = 'Lamps' | 'NoticeBooth' | 'Between' | 'Hud' | 'Reading' | 'WallMap' | 'Got';
async function page(screen: View, game: Game): Promise<string> {
	const [{ render }, { default: view }] = await Promise.all([import('svelte/server'), screen === 'Hud' ? import('../src/play/Hud.svelte') : screen === 'WallMap' ? import('../src/play/WallMap.svelte') : screen === 'Reading' ? import('../src/play/Reading.svelte') : screen === 'Got' ? import('../src/play/Got.svelte') : screen === 'Lamps' ? import('../src/play/Lamps.svelte') : screen === 'NoticeBooth' ? import('../src/play/NoticeBooth.svelte') : import('../src/play/Between.svelte')]);
	return render(view, { props: { game, page: game.house.page! } }).body.replace(/<!--[\s\S]*?-->/g, '');
}
/** What a screen says, as a player would read it. */
async function reads(screen: View, game: Game): Promise<string> {
	return (await page(screen, game)).replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ');
}
/** Home, and its platforms, as the feed names them. */
const { stations } = lines.get(LINE)!.line, at = stations.findIndex((s) => s.id === HOME), here = [HOME, ...stations[at]!.platforms];
const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3);
async function open(at: string, change?: Partial<FightContent>): Promise<Game> {
	vi.setSystemTime(new Date(at));
	const { published } = await import('../src/content/index.ts'), game = new (await import('../src/play/game.svelte.ts')).Game(change && { ...published, content: { ...published.content, ...change } });
	game.start(canvas() as unknown as HTMLCanvasElement, true);
	game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
	await wait(1.5);
	return game;
}
const until = async (what: () => boolean, seconds = 90) => { for (let t = 0; t < seconds && !what(); t += 0.25) await wait(0.25); expect(what()).toBe(true); };
/** Keeps you alive on the platform and answers what comes up, so a test can be about the trains. */
const tend = (game: Game, what: () => boolean) => () => { heal(game); if (game.screen === 'choose') game.choose(game.offers[0]!); return what(); };
/** Skips to the next train, with a skip to spare. */
const hurry = (game: Game, to?: string) => { const next = game.trains.skippable.find((r) => !to || r.to === to); if (!next) return; peek(game).skips = 3; game.trains.skip(); game.settled = true; game.trains.skipTo(next.trip); };
/** Puts her below one of the two doorways. */
const stand = (game: Game, door = 0) => { const { player, room } = game.run!.fight!; player.x = game.content.rooms[room]!.doors![door]!; };
/** The key that walks her onto a train to there, or onto the one whose cars are on the sign. */
const onto = (game: Game, to?: string) => (game.trains.board.find((r) => r.here && (to ? r.to === to : r.trip === game.trains.beside))?.right ? 'KeyS' : 'KeyW');
/** Waits for a train and walks onto it. */
async function ride(game: Game, door = 0, to?: string): Promise<void> {
	await wait(1.5);
	hurry(game, to);
	await until(tend(game, () => / train$| both ways$/.test(game.message)), 120);
	stand(game, door);
	const key = onto(game, to);
	game.controls.key(key, true);
	await until(tend(game, () => game.title.startsWith('Next stop')), 15);
	game.controls.key(key, false);
}
/** Walks into the tunnel at one end of the platform, and says yes when she's asked. */
async function walkOff(game: Game, key: 'KeyA' | 'KeyD'): Promise<void> {
	front(game);
	game.controls.key(key, true);
	await until(() => game.screen === 'walk', 20);
	await wait(0.5);
	game.setOff();
	await until(() => game.title.startsWith('Walking to'), 2);
}
/** She's heard what's been posted, if it's been read out. */
const heard = (game: Game) => { if (game.screen !== 'notice') return; game.settled = true; game.resume(); };
const heal = (game: Game) => { if (game.run) game.run.health = game.run.full; };
/** Burns out the nests at home and throws the switch. */
async function takeBack(game: Game): Promise<void> {
	const fight = game.run!.fight!, [spot] = game.content.rooms[fight.room]!.uses!;
	fight.growth = [];
	Object.assign(fight.player, { x: spot!.x, y: spot!.y + 6 });
	await wait(0.2);
	expect([game.title, game.near]).toEqual(['Get the lights', 'Lights on']);
	game.use();
	await until(() => game.screen === 'lit', 6);
	game.settled = true;
	game.resume();
}
const peek = (game: Game) => game.run!;
/** She's been there a moment with nothing else to press. The way out isn't offered until then. */
const settle = (game: Game) => { peek(game).fight!.time += MEANS; };
/** Through the way off a platform or back out to it, if she's by one that has it. */
async function pass(game: Game, does: 'up' | 'down'): Promise<void> {
	const { fight } = peek(game), way = game.content.rooms[fight!.room]!.uses?.find((u) => u.does === does);
	if (!way) return;
	Object.assign(fight!.player, { x: way.x, y: way.y + (does === 'down' ? 16 : -10) });
	if (does === 'up') settle(game);
	await wait(0.2);
	game.use();
	await wait(0.2);
}
/** Goes in to where a dark station's nests are, if they're in a room off its platform. */
const goIn = async (game: Game) => { const fight = peek(game).fight!; if (!fight.nests) { Object.assign(fight, { growth: [], coming: [] }); await pass(game, 'down'); } };
/** Where she is along the line, counted from its start. */
const along = (game: Game) => stations.findIndex((s) => s.id === peek(game).at.station);
/** Gets to the end of the ride or the tunnel at once, and takes the first power each time. */
async function finish(game: Game): Promise<void> {
	const fight = peek(game).fight!;
	heal(game);
	Object.assign(fight, { growth: [], nextWave: 1e6, jolt: null, left: Math.min(fight.left, 0.1) });
	if (fight.kind === 'tunnel') fight.player.x = peek(game).direction ? fight.width - 2 : 2;
	await until(() => game.screen === 'choose', 15);
	for (let i = 0; i < 6 && game.screen === 'choose'; i++) { await wait(0.5); game.choose(game.offers[0]!); }
	expect(game.screen).toBe('fork');
}
/** The recorded morning's answer. `change` can edit it first. */
const live = (change: (a: Answer) => Answer = (a) => a) => (url: string) => (url.includes('/predictions') ? change(structuredClone(late) as unknown as Answer) : { data: [] });
/** The same with these trains in it, which have the numbers of their cars. */
const withCars = (trains: object[], trips: (url: string) => object = live()) => (url: string) => { const all = trips(url) as { included?: object[] }; return url.includes('/predictions') ? { ...all, included: [...(all.included ?? []), ...trains.map((v) => ({ ...v, type: 'vehicle' }))] } : all; };
const without = (trip: string) => (a: Answer): Answer => ({ ...a, data: a.data.filter((d) => d.relationships.trip.data.id !== trip) });

describe('beyond a station', () => {
	const BELOW = Object.keys(fightContent.beyond).find((id) => !fightContent.beyond[id]!.lights)!, rooms = fightContent.rooms, REAL = 'minor-delays.save', TRY = `${REAL}.try`, trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	/** Stands her by something she can use. */
	const by = async (game: Game, does: string) => { const f = peek(game).fight!, use = rooms[f.room]!.uses!.find((u) => u.does === does)!; Object.assign(f.player, { x: use.x, y: use.y + 8 }); if (does === 'up') settle(game); await wait(0.2); };
	/** Nothing's after her. Nests stay, or the end would be cleared. */
	const still = (game: Game) => { heal(game); const f = peek(game).fight!; Object.assign(f, { growth: f.growth.filter((e) => e.nest), coming: [], nextWave: 1e6 }); };
	const place = fightContent.beyond[BELOW]!.rooms, KEYS: Record<string, string> = { left: 'KeyA', right: 'KeyD', back: 'KeyW', front: 'KeyS' };
	/** Through the doors, one after another. */
	const walk = async (game: Game, to: string) => {
		const from = new Map<string, string[]>([[peek(game).fight!.room, []]]);
		for (const [room, path] of from) for (const [way, d] of Object.entries(waysFrom({ content: fightContent, run: peek(game) }, room))) if (d.to && !d.barred && !from.has(d.to)) from.set(d.to, [...path, way]);
		for (const way of from.get(to)!) {
			const { room, width, player, top, bottom } = peek(game).fight!, { back, front } = rooms[room]!;
			still(game);
			Object.assign(player, { x: way === 'left' ? 20 : way === 'right' ? width - 20 : way === 'back' ? back : front, y: way === 'back' ? top + 8 : way === 'front' ? bottom - 8 : 120 });
			game.controls.key(KEYS[way]!, true);
			await until(() => peek(game).fight!.room !== room, 5);
			game.controls.key(KEYS[way]!, false);
			still(game);
		}
	};
	/** From the test page, on that station's platform and then down the stairs. */
	const down = async (tools: string[] | null = null, when = NOON) => { trying(); const game = await open(when); game.test.visit(BELOW, tools ?? game.test.gifts); await wait(1.5); await by(game, 'down'); game.use(); await wait(0.2); still(game); return game; };

	test('the test page starts there, with the tools or without, and leaves the real save alone', async () => {
		trying();
		const before = kept.get('minor-delays.save'), game = await open(NOON), text = await reads('WallMap', game), place = game.test.places.find((p) => p.id === BELOW);
		expect(text).toContain(`${place!.name} Fight Cleared Cleared, with ${game.test.gifts.map((t) => fightContent.tools[t]!.name.toLowerCase()).join(', ')}`);
		for (const tools of [[], game.test.gifts]) {
			game.test.visit(BELOW, tools);
			await wait(1.5);
			expect(game).toMatchObject({ screen: 'play', safe: true, away: true });
			expect(peek(game)).toMatchObject({ tools, tool: tools[0] ?? null, opened: [], fight: { kind: 'stop' } });
			expect(game.trains.board.length).toBeGreaterThan(0);
		}
		expect(kept.get('minor-delays.save')).toBe(before);
		// It goes on after a reload, and at another hour too, from home.
		const again = await open(NOON);
		expect(peek(again)).toMatchObject({ tools: game.test.gifts, fight: { kind: 'stop' } });
		again.pause(); again.quit();
		again.test.pretend(null);
		expect(again.save).toMatchObject({ lit: [HOME, BELOW], tools: game.test.gifts, camp: null });
		expect(peek(again).fight!.kind).toBe('home');
		expect(kept.get('minor-delays.save')).toBe(before);
		// Anyone else's page never sees it.
		game.test.visit(BELOW, game.test.gifts);
		vi.stubGlobal('location', { ...location, search: '' });
		expect((await open(NOON)).save.tools).toEqual([]);
	});
	test('the test page\'s rides start with a power for each stop on the way there, and no more health', async () => {
		trying();
		const game = await open(NOON), before = kept.get(REAL), { full } = peek(game);
		for (const ride of RIDES) {
			game.test.hop(ride);
			const all = lines.get(ride.line)!.line.stations.map((s) => s.id), run = peek(game), fight = run.fight!, had = Object.keys(run.powers);
			expect(run).toMatchObject({ at: { line: ride.line, station: ride.from }, health: full, full, tools: [] });
			expect(Object.values(run.powers).reduce((a, b) => a + b, 0)).toBe(Math.abs(all.indexOf(ride.from) - all.indexOf(HOME)));
			expect(had.filter((id) => { const { gives, hidden, needs } = fightContent.powers[id]!; return gives.health || hidden || needs; })).toEqual([]);
			expect([fight.kind, fight.does.length > 0]).toEqual(['car', true]);
		}
		expect(kept.get(REAL)).toBe(before);
	});
	test('and its stations start with what somebody would have by then, whatever was bought before', async () => {
		trying();
		const game = await open(NOON), all = stations.map((s) => s.id), out = all.filter((id) => id !== HOME).sort((a, b) => Math.abs(all.indexOf(a) - at) - Math.abs(all.indexOf(b) - at)), [near, far] = [out[0]!, out.at(-1)!], had = Object.keys(fightContent.upgrades);
		for (const dark of [true, false]) for (const [station, bought] of [[far, true], [near, false]] as const) {
			game.save.owns = [...had, ...Object.keys(fightContent.weapons)];
			game.test.visit(station, [], false, 0, dark);
			const run = peek(game), stops = Math.abs(all.indexOf(station) - at), mine = run.owns.filter((id) => fightContent.upgrades[id]);
			expect(Object.values(run.powers).reduce((a, b) => a + b, 0), station).toBe(Math.ceil(stops / 2));
			expect([mine.length > 0, run.health], station).toEqual([bought, run.full]);
			// None of it's for the weapon she hasn't brought, and she can still change to that one.
			expect(mine.filter((id) => { const { weapon } = fightContent.upgrades[id]!; return weapon && weapon !== run.weapon; })).toEqual([]);
			expect(run.owns).toEqual(expect.arrayContaining(Object.keys(fightContent.weapons)));
		}
	});
	test('and it lists every line\'s, and goes there on that line', async () => {
		trying();
		const game = await open(NOON), text = await reads('WallMap', game), all = [...lines].flatMap(([id, { line }]) => line.stations.filter((s) => fightContent.beyond[s.id]).map((s) => ({ ...s, line: id }))), other = all.filter((s) => !stations.some(({ id }) => id === s.id));
		expect(other.length).toBeGreaterThan(0);
		for (const { name } of all) expect(text).toContain(`${name} Fight`);
		expect(new Set(game.test.places.map((p) => p.id)).size).toBe(game.test.places.length);
		for (const { id, line } of other) for (const dark of [true, false]) {
			game.test.visit(id, [], false, 0, dark);
			await wait(0.5);
			expect(peek(game)).toMatchObject({ at: { line, station: id }, fight: { kind: dark ? 'station' : 'stop' } });
		}
	});
	test('and its places start dark, lit, at the boss, or lit with the tool still to pick up, and never touch her own save', async () => {
		trying();
		const game = await open(NOON), before = kept.get(REAL);
		expect(game.test.visits.length).toBeGreaterThan(0);
		for (const place of game.test.visits) {
			game.test.drop(place);
			const run = peek(game), fight = run.fight!, [tool] = Object.entries(fightContent.tools).find(([, { from }]) => from === place.at) ?? [''];
			expect(run).toMatchObject({ at: { station: place.at }, health: run.full });
			// Lit, it's to try something she needs a tool for.
			if (place.as === 'lit') { expect([fight.kind, run.tools]).toEqual(['stop', game.test.gifts]); continue; }
			expect(run.tools).not.toContain(tool);
			const { rooms, boss, in: first } = fightContent.beyond[place.at]!, below = place.as === 'tool' || place.as === 'swap' || place.as === 'boss';
			expect([fight.lights, fight.kind]).toEqual([below && fight.room === first ? 'on' : null, below ? 'beyond' : 'station']);
			if (place.as === 'boss') { expect([Object.keys(rooms).includes(fight.room), fight.boss!.kind]).toEqual([true, boss]); continue; }
			if (place.as === 'tool') expect(fight.things.map((t) => t.kind)).toContain(fightContent.tools[tool]!.thing);
			// What's in the cabinet isn't what she has.
			else if (place.as === 'swap') { await by(game, 'swap'); expect([game.near, fightContent.weapons[run.weapon]!.from === place.at]).toEqual([`Take ${Object.values(fightContent.weapons).find((w) => w.from === place.at)!.name.toLowerCase()}`, false]); }
			else expect(fight.growth.length).toBeGreaterThan(0);
		}
		expect(kept.get(REAL)).toBe(before);
	});
	test('taking the key, locking a door and taking the bar off are all one button, and it says which', async () => {
		trying();
		const game = await open(NOON);
		game.test.drop(game.test.visits.find((v) => v.as === 'tool')!);
		const run = peek(game), at = (does: string) => { const { x, y } = fightContent.rooms[run.fight!.room]!.uses!.find((u) => u.does === does)!; Object.assign(run.fight!.player, { x, y: y + 14 }); }, says = async () => /class="pad use[^"]*"[^>]*>.*?<span[^>]*>(.*?)<\/span>/s.exec(await page('Hud', game))?.[1];
		at('tool');
		await wait(0.2);
		game.use();
		expect([game.screen, fightContent.tools[run.tools.at(-1)!]!.gives.locks]).toEqual(['got', 1]);
		game.resume();
		at('alight');
		await wait(0.2);
		expect(await says()).toBe('Get off');
		game.use();
		await wait(0.2);
		expect(Object.keys(fightContent.beyond[run.at.station]!.rooms)).toContain(run.fight!.room);
		// Back in through the door, where the rest of them are waiting.
		comeIn(fightContent, run, fightContent.beyond[run.at.station]!.in, 'back');
		await wait(2.5);
		expect(run.fight!.rush).toBeDefined();
		expect(await page('Hud', game)).toContain('At the doors');
		// She's lost her nerve and come back for it.
		delete run.fight!.rush;
		delete run.fight!.key;
		Object.assign(run.fight!, { growth: [], coming: [] });
		at('unbar');
		await wait(0.2);
		expect(await says()).toBe('Take the bar off');
		game.use();
		await wait(2);
		expect(run.fight!.rush).toBeDefined();
	});
	test('doors she can\'t see are marked at that side, and not once she can', async () => {
		trying();
		const game = await open(NOON), mark = async () => /class="(doors[^"]*?)( s-\S+| svelte-\S+)?"/.exec(await page('Hud', game))?.[1] ?? null;
		const size = (width: number) => game.resize(width, 520, { left: 0, right: 0, top: 0, buttons: 330 });
		size(1136);
		game.test.hop(RIDES[0]);
		const fight = peek(game).fight!, { exits } = fight, doors = async (x: number, at: number, warns: number) => {
			for (const c of fight.does.filter(beats)) c.wait = 1e6;
			Object.assign(fight, { growth: [], coming: [], nextWave: 1e6 });
			Object.assign(fight.player, { x: at, safe: 1e6 });
			Object.assign(fight.does[0]!, { left: warns, now: { x, closes: 1e6, next: 1e6, came: 1, holds: 9 } });
			await wait(1.2);
			return mark();
		};
		const [first, last] = [exits[0]!, exits.at(-1)!];
		expect(await doors(last, 30, 1e6)).toBe(null);
		size(900);
		expect(await doors(last, 30, 1e6)).toBe('doors right');
		expect(await doors(last, 30, 0)).toBe('doors right open');
		expect(await doors(first, fight.width - 30, 0)).toBe('doors left open');
		expect(await doors(last, last, 0)).toBe(null);
	});
	test('so are both ends of a packed car, once something\'s about to come in at them', async () => {
		trying();
		const game = await open(NOON), marks = async () => [...(await page('Hud', game)).matchAll(/class="(doors[^"]*?)( s-\S+| svelte-\S+)?"/g)].map(([, name]) => name), ride = game.test.tries.find((t) => t.load)!;
		game.resize(700, 520, { left: 0, right: 0, top: 0, buttons: 330 });
		game.test.hop(ride);
		const run = peek(game), fight = run.fight!, here = ends(fight)!;
		const at = async (x: number, now: Partial<typeof here.now>) => { Object.assign(fight, { growth: [], coming: [], nextWave: 1e6 }); Object.assign(fight.player, { x, safe: 1e6 }); Object.assign(here.now, now); await wait(1.2); return marks(); };
		expect(run.train!.load).toBe(ride.load);
		expect(await at(fight.width / 2, { wait: 1e6, told: false })).toEqual([]);
		expect(await at(fight.width / 2, { wait: 1e6, told: true })).toEqual(['doors left', 'doors right']);
		expect(await at(30, {})).toEqual(['doors right']);
		// On a small phone it's on the screen before it's out from behind the buttons.
		const clear = { left: 0, right: 0, top: 0, buttons: 302 };
		game.resize(1136, 520, clear);
		expect(await at(300, {})).toEqual(['doors left']);
		game.resize(1136, 520, { ...clear, stack: { wide: 173, high: 276 } });
		expect(await at(300, {})).toEqual(['doors left', 'doors right']);
		expect(await at(fight.width - 20, {})).toEqual(['doors left']);
		// A locked one's nothing to look out for.
		fight.key = { on: 'end', x: fight.width };
		expect(await at(30, {})).toEqual([]);
	});
	test('while a door\'s held the train stands, and its bar and its sign say so, and the big words keep off the doors', async () => {
		trying();
		const game = await open(NOON);
		expect(game.sided).toBe(false);
		game.test.hop(RIDES[0]);
		const run = peek(game), fight = run.fight!, x = fight.exits[1]!, hud = () => page('Hud', game);
		for (const c of fight.does.filter(beats)) c.wait = 1e6;
		Object.assign(fight, { growth: [], coming: [], nextWave: 1e6, jolt: 0 });
		Object.assign(fight.player, { x: 30, safe: 1e6 });
		await wait(0.2);
		expect([game.sided, game.message.startsWith('Brakes!')]).toEqual([true, true]);
		expect(await hud()).toMatch(/class="message under/);
		// She's been told to stand still for brakes that aren't coming now.
		Object.assign(fight.does[0]!, { left: 0, now: { x, closes: 5, next: 1e6, came: 1, holds: 9 } });
		Object.assign(fight, { coming: [{ kind: 'door-holder', x, y: fight.top + 7, left: 0.01 }] });
		await until(() => !!game.stuck, 1.1);
		expect(game.message).toBe('');
		const { progress } = game, { left } = fight;
		expect(await hud()).toMatch(/class="bar stuck/);
		await wait(3);
		expect([game.progress, fight.left, fight.braking]).toEqual([progress, left, 0]);
		expect(await hud()).toContain(game.stuck);
		// The doors only put up with it for so long.
		await until(() => !fight.does[0]!.now, 12);
		await wait(0.5);
		expect([game.stuck, fight.left < left]).toEqual(['', true]);
		expect(await hud()).not.toMatch(/class="bar stuck/);
	});
	test('the test page can start at the end of it, where what\'s asleep has its name and its health on screen once it wakes', async () => {
		trying();
		const game = await open(NOON), { boss } = game.test.places.find((p) => p.id === BELOW)!, saved = () => (JSON.parse(kept.get(TRY)!) as { opened: string[] }).opened;
		expect(boss).toBe(true);
		expect(await reads('WallMap', game)).toMatch(new RegExp(`${game.test.places.find((p) => p.id === BELOW)!.name} Fight Cleared Cleared, with [a-z ,]+ Boss `));
		game.test.visit(BELOW, game.test.gifts, true);
		await wait(0.2);
		const f = () => peek(game).fight!, { name } = fightContent.enemies[f().boss!.kind]!, nests = f().growth.filter((e) => e.nest);
		expect(game).toMatchObject({ screen: 'play', title: 'Nests', progress: 0 });
		expect([nests.length > 0, nests.every((e) => e.health < 1), peek(game).tool]).toEqual([true, true, game.test.gifts[0]]);
		expect(Object.keys(peek(game).powers).length).toBeGreaterThan(2);
		still(game);
		for (const e of nests) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
		await until(() => f().boss!.wakes !== null, 3);
		// The nests are kept straight away, and it says nothing of being clear.
		expect(saved()).toEqual([BELOW]);
		expect([game.title, game.message]).toEqual(['', '']);
		const safe = () => { heal(game); f().player.safe = 1; return true; };
		await until(() => safe() && game.title === name, 4);
		expect(game.progress).toBeLessThan(0.2);
		await until(() => safe() && game.progress === 1, 4);
		const it = f().growth.find((e) => e.id === f().boss!.id)!;
		it.health = it.full / 2;
		await wait(0.1);
		expect(game.progress).toBeCloseTo(0.5, 1);
		it.health = 0; it.dead = true;
		f().growth = [];
		await wait(0.2);
		expect([f().over, game.title]).toEqual(['cleared', '']);
		expect(saved()).toHaveLength(2);
		await until(() => game.screen === 'choose', 5);
		expect(game.title).toBe('');
	});
	/** A trip under way in the real save, on that station's platform, with things to lose. */
	const trip = async () => {
		await down();
		const { camp } = JSON.parse(kept.get(TRY)!) as { camp: object };
		kept.delete(TRY);
		kept.set(REAL, JSON.stringify({ version: 2, lit: [HOME, BELOW], weapon: 'third-rail-coil', seen: ['move'], quiet: true, tools: [], opened: ['a/b+c'], purse: { cents: 700, tickets: {} }, skips: 2, camp: { ...camp, health: 2, killed: 31 } }));
	};
	const KIND = fightContent.beyond[BELOW]!.boss!, waiting = !!fightContent.enemies[KIND]!.hidden;
	test.runIf(waiting)('on the real page, a boss that isn\'t in the game yet stays a drawing: the nests are the end of it, and nothing of it is saved', async () => {
		await trip();
		vi.stubGlobal('location', { ...location, search: '' });
		kept.set(REAL, JSON.stringify({ ...(JSON.parse(kept.get(REAL)!) as object), tools: ['rubber-boots'], tool: 'rubber-boots', opened: [] }));
		const game = await open(NOON), END = Object.keys(place).find((r) => rooms[r]!.fits === 'end')!, { boss } = fightContent.beyond[BELOW]!, saved = () => JSON.parse(kept.get(REAL)!) as { opened: string[] };
		expect(game.test.places.some((p) => p.boss)).toBe(false);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		await walk(game, END);
		const f = peek(game).fight!, titles = new Set<string>();
		expect([f.room, f.boss, game.title]).toEqual([END, null, 'Nests']);
		for (const e of f.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
		await until(() => { titles.add(game.title); return heal(game) === undefined && f.over === 'cleared'; }, 3);
		await until(() => { titles.add(game.title); return game.screen === 'choose'; }, 4);
		expect([...titles].filter(Boolean)).toEqual(['Nests']);
		expect(peek(game).more).toBe(fightContent.beyond[BELOW]!.pays!.powers);
		expect(saved().opened).toEqual([BELOW]);
		expect(JSON.stringify(saved())).not.toContain(boss);
	});
	/** The real page, where a trip's under way and she has the boots. */
	const real = async (opened: string[] = []) => {
		await trip();
		vi.stubGlobal('location', { ...location, search: '' });
		kept.set(REAL, JSON.stringify({ ...(JSON.parse(kept.get(REAL)!) as object), tools: ['rubber-boots'], tool: 'rubber-boots', opened }));
	};
	const END = Object.keys(place).find((r) => rooms[r]!.fits === 'end')!, START = Object.keys(place).find((r) => rooms[r]!.uses?.some((u) => u.does === 'up'))!, saved = () => JSON.parse(kept.get(REAL)!) as Save;
	const toEnd = async (game: Game) => { await by(game, 'down'); game.use(); await wait(0.2); still(game); await walk(game, END); };
	/** Up from the end, through the door that only opens from there. */
	const climb = async (game: Game) => {
		const f = peek(game).fight!;
		Object.assign(f.player, { x: rooms[END]!.front!, y: f.bottom - 8 });
		await wait(0.2);
		if (game.near === 'Open') game.use();
		await walk(game, START); await by(game, 'up'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('stop');
	};
	/** With the nests gone, it wakes when she comes close. */
	const rouse = async (game: Game) => { const f = peek(game).fight!; Object.assign(f.player, { x: f.boss!.x, y: f.boss!.y + 30 }); await until(() => safe(game) && f.boss!.wakes !== null, 3); };
	const safe = (game: Game) => { heal(game); peek(game).fight!.player.safe = 1; return true; };
	const burnOut = async (game: Game) => { for (const e of peek(game).fight!.growth.filter((e) => e.nest)) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 }); await until(() => safe(game) && peek(game).fight!.boss!.wakes !== null, 3); };
	const beat = async (game: Game) => { const f = peek(game).fight!; await until(() => safe(game) && f.boss!.id !== null, 8); Object.assign(f.growth.find((e) => e.id === f.boss!.id)!, { health: 0, dead: true }); await until(() => safe(game) && f.over === 'cleared', 2); };
	test.skipIf(waiting)('on the real page, a boss can be left asleep or left fighting, and once it\'s beaten it\'s beaten for good', async () => {
		await real();
		const powers = fightContent.beyond[BELOW]!.pays!.powers;
		// Asleep, and she goes back up.
		let game = await open(NOON);
		await toEnd(game);
		expect([game.title, peek(game).fight!.boss!.wakes]).toEqual(['Nests', null]);
		await climb(game);
		expect(saved().opened).not.toContain(BELOW);
		// Awake, and the page is closed. The nests stay gone.
		await toEnd(game);
		await burnOut(game);
		game.hush();
		expect(saved().opened).toContain(BELOW);
		expect(saved().opened).not.toContain(`${BELOW}/${KIND}`);
		game = await open(NOON);
		expect(peek(game).fight!.kind).toBe('stop');
		await toEnd(game);
		expect(peek(game).fight!.growth.filter((e) => e.nest)).toEqual([]);
		await rouse(game);
		await until(() => safe(game) && game.title === fightContent.enemies[KIND]!.name, 6);
		await beat(game);
		expect(saved().opened).toContain(`${BELOW}/${KIND}`);
		// Closed before she's had what it pays, which is waiting for her up top.
		game.hush();
		game = await open(NOON);
		await until(() => game.screen === 'choose', 5);
		const had = Object.values(peek(game).powers).reduce((a, b) => a + b, 0);
		for (let i = 0; i < 9 && game.screen === 'choose'; i++) { await wait(0.8); game.choose(game.offers[0]!); }
		expect(Object.values(peek(game).powers).reduce((a, b) => a + b, 0) - had).toBeGreaterThanOrEqual(powers);
		// And it's not there again.
		await toEnd(game);
		await wait(6);
		expect([peek(game).fight!.boss, game.title]).toEqual([null, '']);
		expect(game.screen).toBe('play');
		await climb(game);
	});
	test.skipIf(waiting)('someone who\'d cleared the place before its boss was in the game finds it there when she goes back', async () => {
		await real([BELOW]);
		const game = await open(NOON);
		await toEnd(game);
		await rouse(game);
		await beat(game);
		expect(saved().opened).toEqual([BELOW, `${BELOW}/${KIND}`]);
		await until(() => game.screen === 'choose', 5);
	});
	test.skipIf(waiting)('what a boss pays is paid once, however often the page is closed while she\'s picking', async () => {
		await real([BELOW]);
		const { powers } = worth(fightContent, BELOW), count = (game: Game) => Object.values(peek(game).powers).reduce((a, b) => a + b, 0);
		let game = await open(NOON);
		const had = count(game);
		await toEnd(game);
		await rouse(game);
		await beat(game);
		for (let i = 1; i <= powers; i++) {
			await until(() => game.screen === 'choose', 5);
			await wait(0.8);
			game.choose(game.offers[0]!);
			await wait(0.2);
			expect(count(game)).toBe(had + i);
			game.hush();
			game = await open(NOON);
			expect([count(game), game.screen]).toEqual([had + i, i < powers ? 'choose' : 'play']);
		}
	});
	test.each([['at once', 0], ['with the train still rolling in', 3], ['as it stops', 6.5]])('closing the page %s after beating a boss that has a train keeps the win, with the tool still aboard and its power still to pick, once', async (_, after) => {
		trying();
		const tried = await open(NOON), { at } = tried.test.visits.find((v) => v.as === 'boss')!, { boss, rooms: all, in: first } = fightContent.beyond[at]!, MARK = `${at}/${boss}`, [tool, { thing }] = Object.entries(fightContent.tools).find(([, t]) => t.from === at)!, { powers } = fightContent.enemies[boss!]!.pays!;
		tried.test.drop(tried.test.visits.find((v) => v.as === 'boss')!);
		// It's her own save from here on.
		const { opened, camp, ...rest } = JSON.parse(kept.get(TRY)!) as Save;
		vi.stubGlobal('location', { ...location, search: '' });
		kept.set(REAL, JSON.stringify({ ...rest, camp, opened: opened.filter((id) => id !== MARK) }));
		const count = (game: Game) => Object.values(peek(game).powers).reduce((a, b) => a + b, 0), [yard] = Object.entries(all).find(([, ways]) => Object.values(ways).some((d) => d.train && d.by))!;
		/** From the platform to the train, with nothing but the button. */
		const aboard = async (game: Game) => {
			await by(game, 'down'); game.use(); await wait(0.2);
			expect(peek(game).fight!.room).toBe(first);
			await walk(game, yard);
			await until(() => { Object.assign(peek(game).fight!.player, (({ x, y }) => ({ x, y: y + 8 }))(rooms[yard]!.uses!.find((u) => u.does === 'board')!)); return game.near === 'Get on'; }, 20);
			game.use(); await until(() => peek(game).fight!.room !== yard, 3);
		};
		let game = await open(NOON);
		const had = count(game);
		await aboard(game);
		const f = peek(game).fight!;
		await until(() => safe(game) && f.boss!.id !== null, 8);
		expect(saved().opened).not.toContain(MARK);
		peek(game).health = 1;
		Object.assign(f.growth.find((e) => e.id === f.boss!.id)!, { health: 0, dead: true });
		await wait(0.2 + after);
		expect([f.boss?.gone !== undefined, game.screen]).toEqual([true, 'play']);
		expect(saved().opened.filter((id) => id === MARK)).toEqual([MARK]);
		for (let i = 0; i < powers; i++) {
			// Closed, and opened again.
			game = await open(NOON);
			expect([peek(game).fight!.kind, peek(game).at.station, count(game), game.screen]).toEqual(['stop', at, had + i, 'choose']);
			expect(peek(game).health).toBe(peek(game).full);
			await wait(0.8);
			game.choose(game.offers[0]!);
			await wait(0.2);
		}
		game = await open(NOON);
		expect([count(game), game.screen]).toEqual([had + powers, 'play']);
		// It's standing at the ramp, dead, with what it had in the cab.
		await aboard(game);
		await wait(8);
		expect([peek(game).fight!.boss, count(game), game.screen, saved().tools.includes(tool)]).toEqual([null, had + powers, 'play', false]);
		expect(peek(game).fight!.things.map((t) => t.kind)).toContain(thing);
		await by(game, 'tool');
		game.use();
		await wait(0.2);
		expect([saved().tools.filter((id) => id === tool), saved().opened.filter((id) => id === MARK)]).toEqual([[tool], [MARK]]);
	});
	test('she\'s told to get in the water until she is, and isn\'t told again once it\'s kept the fire off her', async () => {
		trying();
		const game = await open(NOON), f = () => peek(game).fight!, seen = () => (JSON.parse(kept.get(TRY)!) as Save).seen;
		game.test.visit(BELOW, game.test.gifts, true);
		await wait(0.2);
		still(game);
		await burnOut(game);
		// The biggest puddle's middle, and a corner of the room that's dry.
		const puddle = f().things.filter((t) => fightContent.things[t.kind]!.wet).sort((a, b) => b.size - a.size)[0]!, stand = async (wet: boolean) => { Object.assign(f().player, wet ? { x: puddle.x, y: puddle.y } : { x: 20, y: f().bottom - 4 }); await wait(0.1); safe(game); };
		const fire = (left: boolean) => !!f().boss!.marks.some((m) => m.do === 'fire' && (left ? m.left > 0 : m.left <= 0)), next = async () => { await until(() => safe(game) && !fire(true) && !fire(false), 10); await until(() => safe(game) && fire(true), 60); };
		const said: string[] = [];
		await stand(false);
		await until(() => safe(game) && fire(true), 60);
		for (const wet of [false, true, false, true]) { await stand(wet); said.push(game.hint); }
		expect(said).toEqual(['Get in the water.', '', 'Get in the water.', '']);
		expect(seen()).not.toContain('fire');
		await until(() => safe(game) && fire(false), 5);
		await wait(0.2);
		expect([game.hint, seen().includes('fire')]).toEqual(['', true]);
		await stand(false);
		await next();
		await wait(0.3);
		expect(game.hint).toBe('');
	});
	test('a button doesn\'t light up until it\'s ready, or she\'d press it for nothing', async () => {
		const game = await down(), { player } = peek(game).fight!, seen = new Set<string>();
		Object.assign(player, { specialWait: 0.3, baitWait: 0.4 });
		for (let i = 0; i < 12; i++) {
			await wait(0.05);
			still(game);
			for (const [wait, is] of [[player.specialWait, game.waits.special], [player.baitWait, game.waits.bait]] as const) { expect(is > 0).toBe(wait > 0); seen.add(`${is > 0}`); }
		}
		expect(seen.size).toBe(2);
	});
	test.each<[string, string | undefined]>([['nothing tried yet', undefined], ['a try that was left', ''], ['a try still open', 'open']])('the test page never reads, changes or loses the real trip: %s', async (_, left) => {
		await trip();
		const before = kept.get(REAL)!;
		if (left === 'open') await down(); else if (left !== undefined) kept.set(TRY, left);
		trying();
		const got = vi.spyOn(kept, 'get'), set = vi.spyOn(kept, 'set'), had = vi.spyOn(kept, 'delete');
		const game = await open(NOON), touched = () => [got, set, had].flatMap((s) => s.mock.calls.map(([key]) => key as string)).filter((key) => key === REAL);
		expect(peek(game).killed).toBe(0);
		// The way the reviewer lost it: give up, go home, open the map and press Now.
		game.pause(); game.giveUp(); game.settled = true; game.quit();
		expect(game).toMatchObject({ screen: 'play', safe: true });
		await goTo(game, 'map'); game.use();
		expect(await reads('WallMap', game)).toContain('Now');
		for (const hour of ['late', 'owl', 'rush', null] as const) game.test.pretend(hour);
		// And everything else there is to press.
		game.test.visit(BELOW, game.test.gifts); await wait(1);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		game.hush(); game.hush();
		peek(game).health = 0; peek(game).fight!.over = 'down'; peek(game).fight!.ending = 0;
		await until(() => game.screen === 'end', 5);
		game.settled = true; game.begin(); game.house.pick(game.house.weapons[0]![0]); game.house.bring(game.test.gifts[0]!);
		game.test.pretend(null);
		await open(NOON);
		expect(touched()).toEqual([]);
		vi.restoreAllMocks();
		expect(kept.get(REAL)).toBe(before);
		// Her trip's where she left it.
		vi.stubGlobal('location', { ...location, search: '' });
		const real = await open(NOON);
		expect(peek(real)).toMatchObject({ health: 2, killed: 31, opened: ['a/b+c'], fight: { kind: 'stop' } });
	});
	test('a trip from before there was anything to buy or anywhere to explore goes on, and down', async () => {
		await trip();
		const { camp, tools: _, opened: __, ...rest } = JSON.parse(kept.get(REAL)!) as Save, { risen: ___, taken: ____, owed: _____, ...old } = camp!;
		kept.set(REAL, JSON.stringify({ ...rest, camp: old }));
		vi.stubGlobal('location', { ...location, search: '' });
		const game = await open(NOON), saved = () => JSON.parse(kept.get(REAL)!) as Save, free = Object.keys(fightContent.weapons).filter((id) => fightContent.weapons[id]!.wasFree);
		expect(peek(game)).toMatchObject({ killed: 31, health: 2, risen: 0, tools: [], owns: free, fight: { kind: 'stop' } });
		await by(game, 'down'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('beyond');
		game.hush();
		expect(saved()).toMatchObject({ tools: [], tool: null, opened: [], owns: free, purse: { cents: 700 }, camp: { killed: 31 } });
	});
	test('what she\'s bought and what she\'s found are both still hers after a trip down and a reload', async () => {
		const tools = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), owns = ['health', 'dashes'].map((gives) => Object.entries<Upgrade>(fightContent.upgrades).find(([, u]) => gives in u.gives)![0]);
		await trip();
		kept.set(REAL, JSON.stringify({ ...JSON.parse(kept.get(REAL)!) as Save, tools, tool: tools[0], owns }));
		vi.stubGlobal('location', { ...location, search: '' });
		for (let i = 0; i < 2; i++) {
			const game = await open(NOON), { full } = peek(game);
			expect(peek(game)).toMatchObject({ owns, tools, tool: tools[0], fight: { kind: 'stop' } });
			expect(full).toBeGreaterThan(5);
			await by(game, 'down'); game.use(); await wait(0.2); still(game); await wait(0.2);
			expect(peek(game)).toMatchObject({ full, fight: { kind: 'beyond' } });
			expect(game.dashes).toEqual({ now: 2, most: 2 });
			await by(game, 'up'); game.use(); await wait(0.2);
			expect([peek(game).fight!.kind, peek(game).full]).toEqual(['stop', full]);
			game.hush();
			expect(JSON.parse(kept.get(REAL)!)).toMatchObject({ owns, tools, tool: tools[0] });
		}
	});
	test('a door she opens is hers from that moment, and it\'s drawn open', async () => {
		const place = fightContent.beyond[BELOW]!.rooms, [far, way] = Object.entries(place).flatMap(([room, all]) => Object.entries(all).filter(([, d]) => d.to && d.by && fightContent.barriers[d.by]!.door && !d.barred).map(([way]) => [room, way] as const))[0]!;
		const stepped = vi.spyOn((await import('../src/drawing/scene.ts')).Scene.prototype, 'step'), game = await down(), saved = () => (JSON.parse(kept.get(TRY)!) as { opened: string[] }).opened, { back, front, top, bottom } = rooms[far]!;
		await walk(game, far);
		Object.assign(peek(game).fight!.player, { x: way === 'back' ? back : front, y: way === 'back' ? top + 16 : bottom - 16 });
		await wait(0.2);
		expect([game.near, saved()]).toEqual(['Open', []]);
		const dressed = vi.spyOn(stepped.mock.contexts.at(-1) as unknown as { dress: (where: { ways?: { way: string; clear: boolean }[] }) => unknown }, 'dress');
		game.use();
		// Before another moment goes by, in case the page is closed.
		expect(saved()).toEqual(peek(game).opened);
		expect(saved()).toHaveLength(1);
		await wait(0.2);
		expect(dressed.mock.lastCall?.[0].ways?.find((w) => w.way === way)?.clear).toBe(true);
		// Going down in that same room doesn't shut it.
		peek(game).health = 0; peek(game).fight!.over = 'down'; peek(game).fight!.ending = 0;
		await until(() => game.screen === 'end', 5);
		expect(saved()).toHaveLength(1);
		expect(peek(await open(NOON)).opened).toEqual(saved());
	});
	test('what she picks up down there is kept as she picks it up, and isn\'t there again', async () => {
		const game = await down(), place = fightContent.beyond[BELOW]!.rooms, room = Object.values(place[peek(game).fight!.room]!).find((d) => d.to && !d.by && rooms[d.to]!.lying?.some((l) => !l.heals))!.to!;
		const saved = () => (JSON.parse(kept.get(TRY)!) as { camp: { found: unknown[]; taken: string[] } }).camp, lying = (g: Game) => peek(g).fight!.things.filter((t) => Object.values(fightContent.finds).some((f) => f.thing === t.kind));
		await walk(game, room);
		expect([saved().found, lying(game).length]).toEqual([[], 1]);
		Object.assign(peek(game).fight!.player, { x: lying(game)[0]!.x, y: lying(game)[0]!.y });
		await wait(0.2);
		expect(saved().found).toEqual(peek(game).found);
		expect(saved().found).toHaveLength(1);
		expect(game.news).not.toBe('');
		const again = await open(NOON);
		expect(peek(again).found).toEqual(saved().found);
		await by(again, 'down'); again.use(); await wait(0.2); still(again);
		await walk(again, room);
		expect(lying(again)).toEqual([]);
	});
	test('it asks the MBTA no more from down there than from the platform, and not at all with the page away', async () => {
		feed = live();
		const asks = async (game: Game, seconds: number) => { asked = []; for (let i = 0; i < seconds; i++) { heal(game); peek(game).fight!.nextWave = 1e6; await wait(1); } return asked.length; };
		trying();
		const game = await open(EVENING);
		game.test.visit(BELOW, game.test.gifts);
		await wait(1.5);
		const above = await asks(game, 120);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		const under = await asks(game, 120);
		expect(above).toBeGreaterThan(0);
		expect(under).toBeGreaterThan(0);
		expect(under).toBeLessThanOrEqual(above);
		// Twenty a minute is all one address gets, and people share those.
		expect(under / 2).toBeLessThanOrEqual(5);
		hidden = true;
		expect(await asks(game, 60)).toBe(0);
	});
	test('the sign down there only leaves out that it\'s the timetable when the trains are live', async () => {
		const says = async (game: Game) => { await by(game, 'up'); await wait(1.2); expect(game.trains.board.length).toBeGreaterThan(0); return [game.feed, (await reads('Hud', game)).includes('On the timetable')]; };
		expect(await says(await down())).toEqual(['timetable', true]);
		feed = live();
		const game = await down(null, EVENING);
		expect(await says(game)).toEqual(['live', false]);
		// The feed stops answering while she's down there.
		feed = null;
		await until(() => { still(game); return game.feed !== 'live'; }, 600);
		expect(await says(game)).toEqual(['timetable', true]);
	});
	test('the sign by the stairs has the platform\'s trains, and they\'re the ones she goes back up to', async () => {
		const game = await down();
		expect(peek(game).fight!.kind).toBe('beyond');
		await wait(1.2);
		expect(game.trains.board).toHaveLength(3);
		const [first] = game.trains.board, { trip } = first!;
		expect(await reads('Hud', game)).toContain(first!.to);
		// It isn't in the way anywhere else.
		peek(game).fight!.player.x = 300;
		await wait(0.2);
		expect(game.trains.board).toEqual([]);
		await by(game, 'up');
		expect(game).toMatchObject({ near: 'Go up', safe: false });
		expect(game.trains.board[0]!.trip).toBe(trip);
		const { when } = game.trains.board[0]!;
		game.use();
		await wait(1.2);
		expect(peek(game).fight!.kind).toBe('stop');
		expect(game.trains.board[0]).toMatchObject({ trip });
		expect(Math.abs(parseInt(game.trains.board[0]!.when) - parseInt(when))).toBeLessThan(3);
		expect(game.near).toBe('Go down');
	});
	test('a train going over wakes the room when it\'s really due, and a pause holds that too', async () => {
		const game = await down(), f = peek(game).fight!;
		f.growth = [{ id: 999, kind: 'crawler', nest: false, dead: false, x: 340, y: 160, vx: 0, vy: 0, health: 5, full: 5, face: 1, asleep: true, stun: 0, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 1, second: 1, phase: 0, ax: 0, ay: 0, held: 0 }];
		await wait(1.2);
		game.pause();
		await wait(20 * 60);
		game.resume();
		await wait(1);
		expect(peek(game).fight!.growth[0]!.asleep).toBe(true);
		const soon = () => /^\d sec$/.test(game.trains.board[0]?.when ?? '');
		await until(() => { heal(game); peek(game).fight!.nextWave = 1e6; return soon(); }, 900);
		expect(peek(game).fight!.growth[0]!.asleep).toBe(true);
		await until(() => { heal(game); return !peek(game).fight!.growth[0]?.asleep; }, 12);
	});
	test('leaving the game from down there doesn\'t hold the trains, and a menu only holds one that was due', async () => {
		const seconds = (game: Game) => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : Infinity), game = await down();
		await by(game, 'up');
		const soon = async (s: number) => { await until(() => { still(game); return seconds(game) <= s && seconds(game) > s - 3; }, 1500); return game.trains.board[0]!.trip; };
		const gone = await soon(50);
		hidden = true; game.seen(); await wait(80); hidden = false; game.seen(); game.resume(); await wait(1.2);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(gone);
		const held = await soon(40);
		game.pause(); await wait(60); game.resume(); await wait(1.2);
		expect(game.trains.board[0]!.trip).toBe(held);
		// As far off as it was, so there's still time to climb up.
		expect(seconds(game)).toBeGreaterThan(30);
		// Once that one's gone, the rest aren't held as well.
		await until(() => { still(game); return !game.trains.adrift; }, 90);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(held);
	});
	test('two trains due while a menu is up down there both stay as far off as they were', async () => {
		// Two of the real timetable's trains, a minute apart.
		const { line, timetable } = lines.get(LINE)!, due = board(line, timetable, stations.findIndex((x) => x.id === BELOW), Date.parse(NOON), null, 6).map((r) => r.at), pair = due.findIndex((t, i) => due[i + 1]! - t === 6e4 && t !== due[i - 1]);
		expect(pair).toBeGreaterThan(-1);
		const game = await down(null, new Date(due[pair]! - 3e4).toISOString()), off = () => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : NaN);
		await by(game, 'up');
		await until(() => { still(game); return off() <= 20 && off() > 12; }, 30);
		const [first, second] = game.trains.board.map((r) => r.trip);
		game.pause(); await wait(90); game.resume(); await wait(1.2);
		expect(game.trains.board.slice(0, 2).map((r) => r.trip)).toEqual([first, second]);
		await until(() => { still(game); return game.trains.board[0]!.trip !== first; }, 30);
		// Under 55 seconds it counts them.
		await until(() => { still(game); return off() > 0; }, 10);
		expect(game.trains.board[0]!.trip).toBe(second);
		expect(off()).toBeGreaterThan(50);
	});
	test('closing the page down there opens it on the platform, with the door she opened still open', async () => {
		const game = await down(), door = `${BELOW}/a+b`, { room } = peek(game).fight!, [way] = Object.entries(fightContent.beyond[BELOW]!.rooms[room]!).find(([, d]) => d.to && !d.by)!, key = way === 'left' ? 'KeyA' : 'KeyD';
		peek(game).opened.push(door);
		peek(game).health = 3;
		// Going through to the next room keeps the trip as it stands.
		peek(game).fight!.player.x = way === 'left' ? 20 : peek(game).fight!.width - 20;
		game.controls.key(key, true);
		await until(() => peek(game).fight!.room !== room, 5);
		game.controls.key(key, false);
		const { health } = peek(game), saved = JSON.parse(kept.get(TRY)!);
		expect(saved).toMatchObject({ tools: game.test.gifts, opened: [door], camp: { at: { station: BELOW } } });
		const again = await open(NOON);
		expect(peek(again)).toMatchObject({ health, opened: [door], tools: game.test.gifts, fight: { kind: 'stop' } });
	});
	test('what\'s in the way says so once, in a few words', async () => {
		const game = await down([]), said = Object.values(fightContent.barriers).map((b) => b.says);
		const [way] = Object.entries(fightContent.beyond[BELOW]!.rooms[peek(game).fight!.room]!).find(([, d]) => d.by && fightContent.barriers[d.by]!.fills)!;
		peek(game).fight!.player.x = way === 'left' ? 90 : peek(game).fight!.width - 90;
		game.controls.key(way === 'left' ? 'KeyA' : 'KeyD', true);
		await until(() => { still(game); return said.includes(game.message); }, 5);
		game.controls.key(way === 'left' ? 'KeyA' : 'KeyD', false);
		await until(() => game.message === '', 4);
	});
	test('the page and the thing for home are down there, and the way down catches the light until there\'s nothing left', async () => {
		const drawn = vi.spyOn((await import('../src/drawing/scene.ts')).Scene.prototype, 'draw'), glints = () => (drawn.mock.lastCall as unknown as [unknown, unknown, { unread?: boolean }])[2].unread, spots = (does: string) => Object.keys(fightContent.beyond[BELOW]!.rooms).find((r) => rooms[r]!.uses?.some((u) => u.does === does))!;
		const [keep] = Object.entries(fightContent.keeps).find(([, k]) => k.at === BELOW)!, saved = () => JSON.parse(kept.get(TRY)!) as { read: string[]; camp: { carrying: string[] } };
		trying();
		let game = await open(NOON);
		game.test.visit(BELOW, game.test.gifts);
		await wait(1.5);
		expect(glints()).toBe(true);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		await walk(game, spots('read'));
		await by(game, 'read');
		expect([game.near, glints()]).toEqual(['Read', true]);
		game.use();
		expect(game.house.page).toMatchObject({ name: game.test.places.find((p) => p.id === BELOW)!.name, shelved: false });
		expect(saved().read).toEqual([BELOW]);
		game.house.putBack();
		await wait(0.2);
		expect(glints()).toBe(false);
		// Closed there, and opened on the platform: read, but there's still something to find.
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, glints()]).toEqual(['stop', true]);
		await by(game, 'down'); game.use(); await wait(0.2);
		await walk(game, spots('take'));
		await by(game, 'take');
		expect(game.near).toBe('Take home');
		game.use();
		await wait(0.2);
		// A small message, and the game goes on.
		expect(game).toMatchObject({ screen: 'play', got: null, near: '', message: `Got ${fightContent.keeps[keep]!.name}` });
		expect(saved().camp.carrying).toEqual([keep]);
		game = await open(NOON);
		await wait(0.5);
		// All that's left is the weapon in the cabinet.
		expect([peek(game).fight!.kind, peek(game).carrying, glints()]).toEqual(['stop', [keep], true]);
		kept.set(TRY, JSON.stringify({ ...saved(), owns: Object.keys(fightContent.weapons).filter((id) => fightContent.weapons[id]!.from === BELOW) }));
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).carrying, glints()]).toEqual([[keep], false]);
		// It isn't there twice.
		await by(game, 'down'); game.use(); await wait(0.2);
		await walk(game, spots('take'));
		expect(peek(game).fight!.things.map((t) => t.kind)).not.toContain(fightContent.keeps[keep]!.thing);
		await by(game, 'take');
		expect(game.near).toBe('');
	});
	/** The room beyond a station with a tool in it. */
	const tooled = (id: string) => Object.keys(fightContent.beyond[id]!.rooms).find((r) => rooms[r]!.uses?.some((u) => u.does === 'tool'))!;
	test('the boots are in another station\'s place, then on the workbench at home with the weapons', async () => {
		trying();
		const [boots] = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.gives.boots), { name, from } = fightContent.tools[boots!]!;
		const game = await open(NOON);
		const get = async () => {
			game.test.visit(from!, []);
			await wait(1.5);
			await by(game, 'down'); game.use(); await wait(0.2);
			await walk(game, tooled(from!));
			await by(game, 'tool');
			expect(game.near).toBe('Pick up');
			game.use();
			await wait(0.3);
			expect(game).toMatchObject({ screen: 'got', got: { name }, near: '' });
			game.resume();
		};
		await get();
		// They're on her feet, and not hers till the nests on the way back are gone. Giving up before that leaves them there, and it says so.
		expect([peek(game).tools, game.lent?.tool, JSON.parse(kept.get(TRY)!).tools]).toEqual([[boots], boots, []]);
		game.pause(); game.giveUp();
		expect(JSON.parse(kept.get(TRY)!)).toMatchObject({ tools: [], tool: null, camp: null });
		const still = `The ${name.toLowerCase()} are still at ${stations.find((s) => s.id === from)!.name}.`;
		expect(game.ended).toMatchObject({ still, kept: [] });
		expect(await reads('Between', game)).toContain(still);
		game.settled = true; game.quit();
		await wait(0.6);
		await get();
		peek(game).opened.push(from!);
		await wait(0.2);
		expect([game.message, game.lent]).toEqual([`The ${name.toLowerCase()} are yours`, null]);
		expect(JSON.parse(kept.get(TRY)!)).toMatchObject({ tools: [boots], tool: boots });
		// Giving up straight after doesn't cost them.
		game.pause(); game.giveUp();
		expect(JSON.parse(kept.get(TRY)!)).toMatchObject({ tools: [boots], tool: boots, camp: null });
		expect(game.ended).toMatchObject({ still: '', kept: [`the ${name.toLowerCase()}`] });
		game.settled = true; game.quit();
		await wait(0.6);
		// Nothing's been put up at home yet, and with a tool to choose she can put the bench up right away.
		const bench = pieces(fightContent).find((b) => b.id === rooms[peek(game).fight!.room]!.uses!.find((u) => u.does === 'weapons')!.up)!;
		Object.assign(peek(game).fight!.player, { x: bench.x, y: bench.y });
		await wait(0.2);
		expect([game.near, game.plan]).toEqual(['Build', { id: bench.id, name: bench.name, cost: '', wants: '', ready: true }]);
		game.use();
		// It's written down before the first blow.
		expect(JSON.parse(kept.get(TRY)!).built).toEqual([bench.id]);
		expect(peek(game).built).toEqual([]);
		await wait(1.6);
		expect([peek(game).built, game.near, game.plan]).toEqual([[bench.id], 'Workbench', null]);
		await by(game, 'weapons');
		game.use();
		expect(await page('Between', game)).toMatch(new RegExp(`aria-pressed="true"(?:(?!</button>)[\\s\\S])*?<h3[^>]*>${name}`));
	});

	test('closing the page in the middle of the flood leaves her at that station with the boots back in the shed, and once they\'re hers there\'s a way through', async () => {
		await trip();
		const [boots, { from }] = Object.entries(fightContent.tools).find(([, t]) => t.gives.boots)!, kind = fightContent.tools[boots]!.thing!;
		vi.stubGlobal('location', { ...location, search: '' });
		const had = saved(), room = tooled(from!), inside = fightContent.beyond[from!]!.in;
		kept.set(REAL, JSON.stringify({ ...had, tools: [], tool: null, camp: { ...had.camp!, at: { ...had.camp!.at, station: from! }, been: [...new Set([...had.camp!.been, from!])] }, lit: [...new Set([...had.lit, from!])] }));
		const kinds = (game: Game) => peek(game).fight!.things.map((t) => t.kind);
		let game = await open(NOON);
		await wait(0.5);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect([peek(game).fight!.room, turned({ content: fightContent, run: peek(game) })]).toEqual([inside, false]);
		await walk(game, room);
		expect(kinds(game)).toContain(kind);
		const wears = async () => { await by(game, 'tool'); game.use(); await wait(0.3); game.resume(); await until(() => safe(game) && turned({ content: fightContent, run: peek(game) }), 4); await wait(0.5); };
		await wears();
		expect(saved().tools).toEqual([]);
		// Closed, and opened again.
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, peek(game).at.station, peek(game).tools]).toEqual(['stop', from, []]);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect(turned({ content: fightContent, run: peek(game) })).toBe(false);
		await walk(game, room);
		expect(kinds(game)).toContain(kind);
		await wears();
		// This time she's won them first.
		peek(game).opened.push(from!);
		await wait(0.2);
		expect(saved().tools).toEqual([boots]);
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, peek(game).at.station, peek(game).tools]).toEqual(['stop', from, [boots]]);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect([peek(game).fight!.room, turned({ content: fightContent, run: peek(game) })]).toEqual([inside, true]);
		await walk(game, room);
		expect(kinds(game)).not.toContain(kind);
		await by(game, 'tool');
		expect(game.near).toBe('');
		await walk(game, inside);
		await by(game, 'up'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('stop');
	});

	/** Every tool there is, on a platform and in a place below one, and the way in to that place. */
	const TOOLS = Object.keys(fightContent.tools).flatMap((id) => [[id, 'on a platform'], [id, 'below one']] as const), LOOK = Object.values(fightContent.tools).find((t) => t.thing)!.thing!, IN = fightContent.beyond[BELOW]!.in;
	/** A station with something for home still on its platform. */
	const { at: ABOVE, thing: SPARE } = Object.values(fightContent.keeps).find((k) => k.at !== HOME && !k.hidden && !beyondAt(fightContent, k.at!) && stations.some((s) => s.id === k.at))! as { at: string; thing: string };
	/** Leaves one tool at a station, and no others anywhere. One that hasn't been drawn yet gets a copy of another's drawing. */
	const leave = (c: FightContent, art: Art, id: string, from: string) => {
		const thing = c.tools[id]!.thing ?? `any-${id}`;
		for (const t of Object.values(c.tools)) delete t.from;
		Object.assign(c.tools[id]!, { from, thing });
		c.things[thing] ??= c.things[LOOK]!;
		art.things[thing] ??= art.things[LOOK]!;
		if (!c.beyond[from]) return;
		for (const r of Object.keys(c.beyond[from].rooms)) c.rooms[r]!.uses = c.rooms[r]!.uses?.filter((u) => u.does !== 'tool');
		c.rooms[IN]!.uses!.push({ does: 'tool', x: 200, y: 120, reach: 24 });
	};
	const near = ({ player, room }: Fight, c: FightContent) => { const { x, y } = c.rooms[room]!.uses!.find((u) => u.does === 'tool')!; Object.assign(player, { x, y: y + 8 }); };
	/** Right by a tool. */
	const beside = async (id = TOOLS[0]![0], where: (typeof TOOLS)[number][1] = 'on a platform', when = NOON) => {
		trying();
		const from = where === 'below one' ? BELOW : ABOVE;
		leave((await import('../src/content/index.ts')).fightContent, (await import('../src/art/index.ts')).art, id, from);
		const game = await open(when);
		game.test.visit(from, []);
		await wait(3);
		if (from === BELOW) { await by(game, 'down'); game.use(); await wait(0.2); still(game); }
		near(peek(game).fight!, game.content);
		await wait(0.2);
		expect(game.near).toBe('Pick up');
		return game;
	};
	/** What the picture was last asked for. */
	type Shown = { holds?: string | null; still?: boolean; train: { open: boolean } | null };
	const watching = async () => { const draw = vi.spyOn((await import('../src/drawing/scene.ts')).Scene.prototype, 'draw'); return () => draw.mock.lastCall![2] as unknown as Shown; };
	test.each(TOOLS)('picking up the %s %s stops the game while she holds them up, with their name, their line and one button', async (id, where) => {
		const shown = await watching(), game = await beside(id, where), { name, text, thing } = game.content.tools[id]!;
		expect(shown().holds).toBeNull();
		game.use();
		const before = peek(game).fight!.time;
		await wait(0.1);
		// A tap that was meant for the fight does nothing.
		expect([game.settled, shown().holds]).toEqual([false, thing]);
		await wait(5);
		expect([game.screen, game.settled, peek(game).fight!.time, shown().still]).toEqual(['got', true, before, true]);
		expect((await reads('Got', game)).trim()).toBe(`${name} ${text} Carry on`);
		expect((await page('Got', game)).match(/<button/g)).toHaveLength(1);
		game.resume();
		await wait(0.5);
		expect([game.screen, shown().holds, game.message]).toEqual(['play', null, '']);
		expect(peek(game).fight!.time).toBeGreaterThan(before);
		expect(peek(game)).toMatchObject({ tools: [id], tool: id });
	});
	test('its words go on the side of her with more room', async () => {
		for (const left of [false, true]) {
			const game = await beside(), f = peek(game).fight!, x = left ? f.width - 40 : 40;
			game.content.rooms[f.room]!.uses!.find((u) => u.does === 'tool')!.x = x;
			f.player.x = x;
			await wait(0.2);
			game.use();
			expect(game.got).toMatchObject({ left });
		}
	});
	test('in a fight, nothing hits her while she holds it up or for half a second after', async () => {
		const game = await beside(undefined, 'below one'), f = peek(game).fight!, full = peek(game).health, crawler = { kind: 'crawler', nest: false, dead: false, vx: 0, vy: 0, health: 99, full: 99, face: 1, asleep: true, stun: 0, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 0, phase: 0, ax: 0, ay: 0 };
		f.player.safe = 0;
		f.growth = [-4, 4].map((x, i) => ({ ...crawler, id: 900 + i, x: f.player.x + x, y: f.player.y + 1 })) as unknown as typeof f.growth;
		game.use();
		expect([game.screen, f.growth.map((e) => e.asleep)]).toEqual(['got', [false, false]]);
		await wait(30);
		expect(peek(game).health).toBe(full);
		game.resume();
		await wait(0.55);
		expect(peek(game).health).toBe(full);
		await wait(2);
		expect(peek(game).health).toBeLessThan(full);
	});
	test('a train that was due while she held it up comes in after', async () => {
		const shown = await watching(), game = await beside();
		await until(() => { near(peek(game).fight!, game.content); return /^[12]\d sec$/.test(game.trains.board[0]!.when); }, 900);
		const { trip } = game.trains.board[0]!;
		expect(shown().train).toBeNull();
		game.use();
		await wait(100);
		expect([game.screen, shown().train, game.trains.board[0]!.trip]).toEqual(['got', null, trip]);
		game.resume();
		// There can be one in the other way before it.
		await until(() => !!game.trains.board.find((r) => r.trip === trip)?.here, 40);
	});
	test('below a station, it\'s as far off after she\'s held it up as it was before', async () => {
		const game = await beside(undefined, 'below one'), seconds = () => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : NaN);
		await by(game, 'up');
		await until(() => { still(game); return seconds() <= 40 && seconds() > 37; }, 1500);
		const { trip } = game.trains.board[0]!;
		near(peek(game).fight!, game.content);
		await wait(0.1);
		game.use();
		await wait(100);
		expect(game.screen).toBe('got');
		game.resume();
		await by(game, 'up');
		await wait(1.2);
		expect(game.trains.board[0]!.trip).toBe(trip);
		expect(seconds()).toBeGreaterThan(30);
	});
	test('any tool, on any line, lies in the same case and is held up the same way', async () => {
		const { Scene } = await import('../src/drawing/scene.ts'), { Sprites } = await import('../src/drawing/sprites.ts'), { art } = await import('../src/art/index.ts'), cased = vi.spyOn(Sprites.prototype, 'cased'), drawn = vi.spyOn(Sprites.prototype, 'still'), of = (thing: string) => drawn.mock.calls.filter(([, id]) => id === thing).length;
		for (const folder of lines.values()) for (const [id, where] of TOOLS) {
			const c = structuredClone(fightContent), { line } = folder, ids = line.stations.map((s) => s.id), here = ids.find((s) => s !== HOME && !beyondAt(c, s))!, on = `${id} ${where}, ${line.id}`;
			if (where === 'below one') c.beyond[here] = c.beyond[BELOW]!;
			leave(c, art, id, here);
			const camp = { version: 2, seed: 3, ids: 1, weapon: 'rivet-gun', powers: {}, health: 5, full: 5, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: 1, log: {}, at: { line: line.id, station: here, platform: 'both' }, home: ids.find((s) => s !== here), been: [here], cleared: [] };
			const s = Shift.wake(c, camp as never, { kind: 'day', lines: { [line.id]: rails(folder) }, lit: [here], tools: [], tool: null })!, f = () => s.run.fight!, scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, c), { thing } = c.tools[id]!;
			const draw = (holds: string | null = null) => { cased.mockClear(); drawn.mockClear(); scene.draw(s.run, { name: '', color: '#000' }, { train: null, exits: { down: false, up: false }, name: () => '', stick: null, holds }); return [cased.mock.calls.length, of(thing!)]; };
			scene.resize(1136, 520);
			if (where === 'below one') { const stairs = c.rooms[f().room]!.uses!.find((u) => u.does === 'down')!; Object.assign(f().player, { x: stairs.x, y: stairs.y + 8 }); s.goDown(); }
			near(f(), c);
			expect([f().kind, s.near?.does, draw()], on).toEqual([where === 'below one' ? 'beyond' : 'stop', 'tool', [1, 0]]);
			expect(cased.mock.calls[0]![0], on).toBe(thing);
			expect([s.takeTool(), draw(thing), draw()], on).toEqual([id, [0, 1], [0, 0]]);
		}
	});
	test('a tool lies in its case, with the lamp steady for anybody who\'s asked for less movement', async () => {
		const { Scene } = await import('../src/drawing/scene.ts'), { art } = await import('../src/art/index.ts'), cased = vi.spyOn((await import('../src/drawing/sprites.ts')).Sprites.prototype, 'cased'), drawn = vi.spyOn((await import('../src/drawing/sprites.ts')).Sprites.prototype, 'still'), game = await beside(), run = peek(game), { thing } = game.content.tools[TOOLS[0]![0]]!;
		expect(new Set(cased.mock.calls.map(String))).toEqual(new Set([`${thing},true,plain`]));
		cased.mockClear();
		const scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, game.content), here = { name: '', color: '#000' };
		scene.resize(1136, 520);
		drawn.mockClear();
		for (let t = 0; t < 1.4; t += 0.1) { run.fight!.time = t; scene.draw(run, here, { train: null, exits: { down: false, up: false }, name: () => '', stick: null }); }
		expect(cased.mock.calls.map(([, lit]) => lit).filter((lit, i, all) => lit !== all[i - 1])).toEqual([true, false, true, false]);
		// It's never out of it, and what's for home is never in one.
		expect(drawn.mock.calls.map(([, id]) => id)).not.toContain(thing);
		expect(drawn.mock.calls.map(([, id]) => id)).toContain(SPARE);
	});
});

describe('from one shift to the next', () => {
	test('nothing is left on screen from the last one', async () => {
		const game = await open(NIGHT);
		game.begin();
		await wait(1);
		expect(game).toMatchObject({ closed: true, hint: 'Walk off the end into the tunnel.', trains: { board: [] } });
		expect(game.first).toMatch(/^5:\d\d AM$/);
		game.pause(); game.quit();
		vi.setSystemTime(new Date(NOON));
		await wait(1.5);
		game.begin();
		expect(game).toMatchObject({ closed: false, first: '' });
		await wait(1.5);
		expect(game.trains.board.length).toBe(3);
		expect(game.hint).toBe('Left thumb to move.');
		game.pause(); game.quit();
		vi.setSystemTime(new Date(Date.parse(NIGHT) + 864e5));
		await wait(1.5);
		game.begin();
		expect(game).toMatchObject({ trains: { skippable: [], board: [] } });
	});
	test('a hint that\'s done its job never comes back', async () => {
		const game = await open(NIGHT);
		game.begin();
		await wait(1);
		await walkOff(game, 'KeyD');
		expect(game.hint).toBe('Dashing wakes the growth.');
		game.pause(); game.quit(); game.controls.letGo(); game.begin();
		await wait(1);
		expect(game.hint).not.toMatch(/tunnel/);
	});
});

describe('real trains', () => {
	test.each([['she\'s told about the screens for a few seconds', false], ['she isn\'t told to put one out in front of an audience', true]])('%s', async (_, audience) => {
		const game = await open(NOON);
		game.save.seen.push('move', 'stop', 'brake', 'doors');
		await ride(game);
		const fight = peek(game).fight!;
		await until(() => { heal(game); return fight.growth.some((e) => !fightContent.enemies[e.kind]!.rooted && !e.asleep); }, 20);
		const first = structuredClone(fight.growth.find((e) => !fightContent.enemies[e.kind]!.rooted && !e.asleep)!), kind = Object.keys(fightContent.enemies).find((id) => { const { behavior, rooted, harmless, counts = 1 } = fightContent.enemies[id]!; return behavior.do === 'chase' && !rooted && !harmless && counts >= 1; })!, fed = async () => {
			const at = fight.width / 2 + 90, one = { ...structuredClone(first), kind, id: 990 + fight.things.length, x: at, y: fight.top + 8, stun: 0, stage: 0, asleep: 0, health: 900, full: 900 };
			Object.assign(fight, { growth: [one] });
			fight.things.push({ id: 900 + fight.things.length, kind: 'screen', x: at, y: fight.top + 2, size: 11, health: null, left: null, live: null, spent: 0 });
			// On the move, or she'd shoot it off there.
			Object.assign(fight.player, { x: 200, y: fight.bottom - 10 });
			game.controls.key('KeyA', true);
			await until(() => { heal(game); Object.assign(fight.player, { x: 200 }); return !!one.fed; }, 6);
			game.controls.key('KeyA', false);
		};
		if (audience) fight.does.push({ part: { do: 'sits', thing: 'movie-row', each: 14, watches: [7, 12], turns: 0.8 }, now: { seats: [], been: [], blocks: 0 } });
		await fed();
		expect(game.hint).toBe(audience ? '' : 'Dash into the screens.');
		for (let i = 0; i < 7; i++) { heal(game); await wait(1); }
		expect([game.hint, game.save.seen.includes('screen')]).toEqual(['', false]);
	});
	test('two due together, one each way, are both in at once, and both on the sign', async () => {
		const { line, timetable } = lines.get(LINE)!, at = stations.findIndex((x) => x.id === 'place-aqucl'), due = board(line, timetable, at, Date.parse(NOON), null, 6), pair = due.findIndex((r, i) => due[i + 1]!.at === r.at && due[i + 1]!.direction !== r.direction);
		expect(pair).toBeGreaterThan(-1);
		const game = await open(new Date(due[pair]!.at - 4e4).toISOString());
		game.test.visit('place-aqucl', []);
		await until(() => game.message === 'Trains both ways', 60);
		await wait(1.2);
		const [first, second] = game.trains.board;
		expect([first, second]).toMatchObject([{ here: true, when: 'Boarding' }, { here: true, when: 'Boarding' }]);
		expect([first, second].map((r) => r!.right).sort()).toEqual([false, true]);
		expect(second!.to).not.toBe(first!.to);
		// She isn't down by the bottom one, and what the screen says is still kept off its doors.
		const { player, top, bottom } = peek(game).fight!;
		expect(player.y).toBeLessThanOrEqual((top + bottom) / 2);
		expect(game.low).toBe(true);
		// They go together too, and neither is on the sign again.
		await until(() => !game.trains.board.some((r) => r.here), 40);
		await until(() => !game.low, 10);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(first!.trip);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(second!.trip);
	});
	test('skipping the wait brings the same live train, only sooner', async () => {
		feed = live();
		const game = await open(EVENING);
		expect(game.feed).toBe('live');
		game.begin();
		await wait(1.5);
		const [next] = game.trains.board;
		expect(game.trains.skippable[0]).toMatchObject({ trip: next!.trip });
		hurry(game);
		await wait(1.2);
		expect(game.trains.board[0]).toMatchObject({ trip: next!.trip, to: next!.to, load: next!.load });
		expect(game.trains.board[0]!.when).toMatch(/ sec$|^Arriving$/);
		expect(game.feed).toBe('live');
	});
	test('the car you walk into is the one you saw, even if the cars\' numbers turn up while its doors are open', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, data = [...new Set(late.data.map((d) => d.relationships.trip.data.id))].map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; return v; });
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		hurry(game);
		await until(() => game.message.endsWith(' train'), 120);
		feed = withCars(data);
		asked = [];
		await until(() => asked.includes('predictions'), 19);
		await wait(0.5);
		stand(game);
		game.controls.key(onto(game), true);
		await until(tend(game, () => game.title.startsWith('Next stop')), 15);
		expect(peek(game).train!.cars).toEqual([]);
	});
	test('a train that has gone is forgotten', async () => {
		await open(EVENING);
		const { Trains } = await import('../src/drawing/trains.ts'), { art } = await import('../src/art/index.ts'), { width, doors } = fightContent.rooms.platform!;
		const trains = new Trains(art, fightContent, LINE, '#0000ff', width, doors!), who = (first: number) => ({ trip: `${first}`, direction: 1 as const, cars: [`${first}`, `${first + 1}`], loads: ['busy', 'quiet'], station: 2 });
		const paint = (first: number) => { let steps = 0; while (trains.prepare(who(first))) steps++; return steps; };
		expect(paint(700)).toBeGreaterThan(2);
		expect(paint(700)).toBe(0);
		paint(710);
		// Its pieces are kept, so it only has to be put together again: one step a car.
		expect(paint(700)).toBe(2);
	});
	test('the board names the two cars at the doorways, and each stop offers two more', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, real = some.attributes.carriages.map((c) => c.label), data = [...new Set(late.data.map((d) => d.relationships.trip.data.id))].map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; return v; });
		// Once each way: the same cars stand the other way round.
		for (const [door, to] of [[0, stations[0]!.name], [1, stations.at(-1)!.name]] as const) {
			feed = withCars(data);
			const game = await open(EVENING);
			game.begin();
			await wait(1.5);
			expect(game.trains.cars).toEqual([]);
			hurry(game, to);
			await until(() => game.message === `${to} train`, 120);
			const cars = [...game.trains.cars];
			expect(cars).toHaveLength(2);
			expect(cars[0]!.load).not.toBe(cars[1]!.load);
			// They're side by side in the real train, and it goes right toward the end of the line, so the front one is on the right.
			const [left, right] = cars.map((c) => real.indexOf(c.name.replace('Car ', '')));
			expect(left! - right!).toBe(door ? 1 : -1);
			stand(game, door);
			const key = onto(game);
			game.controls.key(key, true);
			await until(tend(game, () => game.title.startsWith('Next stop')), 15);
			game.controls.key(key, false);
			expect(fightContent.shifts.loads[peek(game).train!.load]!.name).toBe(cars[door]!.load);
			expect(game.title).toContain(cars[door]!.name);
			expect(real).toContain(cars[door]!.name.replace('Car ', ''));
			expect(game.trains.cars).toEqual([]);
			await finish(game);
			expect(game.trains.cars).toHaveLength(2);
			const next = game.trains.cars[door]!;
			expect(next.name).not.toBe(cars[door]!.name);
			game.onward(next.at);
			expect(game.title).toContain(next.name);
			expect(fightContent.shifts.loads[peek(game).train!.load]!.name).toBe(next.load);
		}
	});
	test('the cars leave the board with the train', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => game.message.endsWith(' train')), 900);
		expect(game.trains.cars).toHaveLength(2);
		await until(tend(game, () => !game.trains.board.some((row) => row.here)), 60);
		expect(game.trains.cars).toEqual([]);
	});
	test('when the feed says how full each car is, that\'s how full they are', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, data = [...new Set(late.data.map((d) => d.relationships.trip.data.id))].map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; return { ...v, attributes: { ...v.attributes, carriages: v.attributes.carriages.map((c) => ({ ...c, occupancy_status: 'FULL' })) } }; });
		feed = withCars(data);
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		hurry(game);
		await until(tend(game, () => game.message.endsWith(' train')), 120);
		expect(game.trains.cars.map((c) => c.load)).toEqual(Array(2).fill(fightContent.shifts.loads.packed!.name));
		await ride(game);
		const { loads } = peek(game).train!;
		expect(loads).toEqual(Array(loads.length).fill('packed'));
	});
	test('between stops it says how long the next ride is, and that\'s how long it takes, though its train is canceled on the way', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		await ride(game);
		// It's canceled on the way.
		feed = live(without(trip));
		vi.setSystemTime(Date.now() + 25e3);
		await finish(game);
		expect(game.screen).toBe('fork');
		await wait(1);
		const { ride: said } = game;
		expect(said).toMatch(/^(1 min|\d\d sec)$/);
		game.onward(game.trains.cars[0]!.at);
		expect(nextTime(peek(game).fight!.length * 1e3)).toBe(said);
	});
	test('it keeps looking while you think, until the real train would have been at the next stop', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		await ride(game);
		await finish(game);
		await wait(0.5);
		asked = [];
		await wait(60);
		expect(asked.length).toBeGreaterThanOrEqual(2);
		expect(asked.length).toBeLessThanOrEqual(4);
		await wait(15 * 60);
		asked = [];
		await wait(60);
		// Buses could still take over from here.
		expect(asked).toEqual(['alerts']);
	});
	test('a train running late is still followed after a long pause on the way', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		await ride(game);
		game.pause();
		await wait(5 * 60);
		// It's now ten minutes behind.
		feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' ? new Date(Date.parse(v) + 600e3).toISOString() : v])) } : d)) }));
		game.resume();
		await wait(0.5);
		await finish(game);
		await wait(1.5);
		asked = [];
		await wait(60);
		expect(asked.length).toBeGreaterThanOrEqual(2);
	});
	test('a timetable train is never called real, even if the feed comes back', async () => {
		const game = await open(EVENING);
		expect(game.feed).toBe('timetable');
		game.begin();
		await ride(game);
		feed = live();
		await finish(game);
		asked = [];
		await wait(60);
		// It still asks where the buses are, and never where the trains are.
		expect(asked).toEqual(['alerts']);
	});
	test('the platform says so when it goes back to the timetable', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		expect(game.feed).toBe('live');
		feed = null;
		await until(tend(game, () => game.feed === 'timetable'), 100);
		expect(game.screen).toBe('play');
	});
	test('the first train of the day comes in', async () => {
		const first = Math.min(...lines.get(LINE)!.timetable.days.weekday.flatMap((p) => (p.stops.includes(at) ? p.starts.map((s) => s + p.minutes[p.stops.indexOf(at)]!) : [])));
		// Five minutes before it, on a Tuesday.
		const game = await open(new Date(Date.parse('2026-12-29T05:00:00Z') + (first - 5) * 6e4).toISOString());
		game.begin();
		await wait(1.5);
		expect(game).toMatchObject({ closed: true, first: `${Math.floor(first / 60)}:${String(first % 60).padStart(2, '0')} AM` });
		await until(tend(game, () => !game.closed), 200);
		expect(game.trains.board[0]!.when).toMatch(/min$/);
		await ride(game);
		expect(game.title).toMatch(/^Next stop/);
	});
	test('a train that\'s left isn\'t listed again when the feed moves it', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		hurry(game);
		await until(tend(game, () => game.trains.board[0]?.when === 'Boarding'), 30);
		// The real one is running late.
		feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' ? new Date(Date.parse(v) + 90e3).toISOString() : v])) } : d)) }));
		await until(tend(game, () => game.trains.board.every((r) => r.trip !== trip)), 40);
		for (let i = 0; i < 8; i++) { expect(game.trains.board.map((r) => r.trip)).not.toContain(trip); await wait(5); heal(game); }
	});
	test('a train that\'s being held for you is still there when you come back, though the real one has gone', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		// Half a minute before it's due.
		await until(tend(game, () => /^[23]\d sec$/.test(game.trains.board[0]!.when)), 400);
		expect(game.trains.board[0]!.trip).toBe(trip);
		game.pause();
		// The feed drops a stop once the train has left it.
		feed = live((a) => ({ ...a, data: a.data.filter((d) => d.relationships.trip.data.id !== trip || !here.includes(d.relationships.stop.data.id)) }));
		await wait(100);
		game.resume();
		await wait(1.5);
		expect(game.trains.board[0]).toMatchObject({ trip });
	});
	test('a new menu ignores a tap that was meant for the fight', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await ride(game);
		await until(tend(game, () => game.screen === 'choose'), 200);
		const { offers } = game, held = JSON.stringify(peek(game).powers);
		expect(game.settled).toBe(false);
		game.choose(offers[0]!);
		expect(game).toMatchObject({ screen: 'choose', offers });
		expect(JSON.stringify(peek(game).powers)).toBe(held);
		await wait(0.5);
		expect(game.settled).toBe(true);
		game.choose(offers[0]!);
		expect(JSON.stringify(peek(game).powers)).not.toBe(held);
	});
	test('skip far enough and it\'s the timetable again, and says so', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => { hurry(game); return game.feed === 'timetable'; }), 900);
		expect(game.trains.board[0]!.when).not.toBe('');
	});
	test('when the last train goes, the tunnels open', async () => {
		// 12:40 on a weekday night.
		const game = await open('2026-12-29T05:40:00Z');
		game.begin();
		await wait(1.5);
		expect(game.closed).toBe(false);
		await until(tend(game, () => { hurry(game); return game.closed; }), 240);
		expect(game).toMatchObject({ closed: true, hint: 'Walk off the end into the tunnel.', trains: { board: [] } });
		game.controls.key('KeyA', true);
		await until(() => game.screen === 'walk', 20);
		const to = game.line.stations[along(game) - 1]!.name;
		expect(game.walk).toMatchObject({ way: 0, to, when: '' });
		await wait(0.5);
		game.setOff();
		await until(() => game.title.startsWith('Walking to'), 2);
		expect(peek(game)).toMatchObject({ direction: 0, fight: { kind: 'tunnel' } });
	});
	test('the lights go back on when the last train\'s gone, and then she can walk', async () => {
		const game = await open('2026-12-29T05:40:00Z');
		await wait(1.5);
		await goTo(game, 'lights');
		game.use();
		await until(tend(game, () => { hurry(game); return game.closed; }), 240);
		expect(game.safe).toBe(false);
		await goTo(game, 'lights');
		expect(game.near).toBe('Lights on');
		game.use();
		await wait(1.5);
		expect(game).toMatchObject({ safe: true, near: '', hint: 'Walk off the end into the tunnel.' });
	});
	test('saying no keeps her on the platform, and she\'s asked again when she next heads that way', async () => {
		const game = await open(NIGHT);
		const { fight } = peek(game), walk = async (key: string) => { game.controls.key(key, true); await until(() => game.screen === 'walk', 20); };
		await wait(1.5);
		front(game);
		await walk('KeyD');
		// Too soon to have been read.
		game.setOff();
		expect([game.screen, game.walk!.way]).toEqual(['walk', 1]);
		await wait(0.5);
		game.resume();
		await wait(2);
		expect([game.screen, peek(game).fight]).toEqual(['play', fight]);
		await walk('KeyD');
		game.resume();
		await wait(0.2);
		// Dashing at it asks once as well, however long the dash has left.
		Object.assign(peek(game).fight!.player, { dashing: 0.3, dx: 1 });
		await until(() => game.screen === 'walk', 2);
		game.resume();
		await wait(1);
		expect([game.screen, peek(game).fight!.over]).toEqual(['play', null]);
	});
});

/** Puts her at the front of the platform, where she can walk past any stairs to the tunnel. */
const front = (game: Game): void => { const { player, bottom } = peek(game).fight!; player.y = bottom - 8; };
/** Puts her in front of something at home. */
const goTo = async (game: Game, does: string) => { const u = Object.values(game.content.rooms).find((r) => r.kind === 'home')!.uses!.find((u) => u.does === does && stands(u, game.save.built!))!; Object.assign(peek(game).fight!.player, { x: u.x, y: u.y }); await wait(0.2); };
describe('home', () => {
	test('it opens there, and it\'s safe', async () => {
		feed = live();
		const game = await open(EVENING);
		expect(game).toMatchObject({ screen: 'play', safe: true, near: '', feed: 'live' });
		expect(game.trains.board.length).toBe(3);
		await until(() => { expect(peek(game).fight!.growth).toEqual([]); return peek(game).fight!.time > 50; }, 60);
		expect(peek(game)).toMatchObject({ health: peek(game).full, phase: 'fight' });
	});
	test('the map holds the train, and closes again', async () => {
		feed = (url) => (url.includes('/vehicles') ? vehicles : live()(url));
		const game = await open(EVENING);
		await goTo(game, 'map');
		expect(game.near).toBe('Map');
		await until(() => /^5\d sec$/.test(game.trains.board[0]!.when), 400);
		const { trip } = game.trains.board[0]!;
		game.use();
		expect(game.screen).toBe('map');
		// Long enough that it would have gone.
		await wait(65);
		expect(game.dots.length).toBeGreaterThan(0);
		game.resume();
		await wait(1.2);
		expect(game.trains.board[0]).toMatchObject({ trip, when: expect.stringMatching(/^\d sec$|Arriving/) });
	});
	test('the button does it too, and not from across the room', async () => {
		const game = await open(NOON);
		game.controls.press('special');
		await wait(0.2);
		expect(game.screen).toBe('play');
		await goTo(game, 'weapons');
		game.controls.press('special');
		await wait(0.2);
		expect(game.screen).toBe('weapons');
		const other = game.house.weapons.find(([id]) => id !== peek(game).weapon)![0];
		game.house.pick(other);
		// There may be something to buy for it, so the bench stays up.
		expect(game.screen).toBe('weapons');
		expect(peek(game).weapon).toBe(other);
		expect(JSON.parse(kept.get('minor-delays.save')!).weapon).toBe(other);
	});
	const saved = () => JSON.parse(kept.get('minor-delays.save')!) as Save, keeps = (more: Partial<Save>) => kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, ...more }));
	/** Opens a screen at home, and waits until it can be pressed. */
	const openUp = async (does: 'weapons' | 'machine') => { const game = await open(NOON); await goTo(game, does); game.use(); await wait(0.5); expect(game).toMatchObject({ screen: does, settled: true }); return game; };
	const sale = (ok: (u: Upgrade) => boolean) => Object.entries<Upgrade>(fightContent.upgrades).filter(([, u]) => ok(u)).sort(([, a], [, b]) => (a.price.cents ?? 0) - (b.price.cents ?? 0))[0]!;
	describe('spending', () => {
		const [COIL, coil] = Object.entries<Weapon>(fightContent.weapons).find(([, w]) => w.price)!, price = coil.price!.cents!;
		test('whoever was playing before anything was sold keeps what was free, once', async () => {
			keeps({ weapon: COIL });
			const game = await open(NOON);
			expect([game.house.hers(COIL), game.save.weapon, peek(game).weapon]).toEqual([true, COIL, COIL]);
			game.hush();
			expect(saved().owns).toEqual([COIL]);
		});
		test('a new game, or one that\'s sold it already, has to pay', async () => {
			for (const more of [{ lit: [] }, { owns: [] }, { lit: [], weapon: COIL }, { owns: [], weapon: COIL }]) {
				keeps(more);
				const game = await open(NOON);
				expect(game.house.hers(COIL), JSON.stringify(more)).toBe(false);
				expect(game.house.hers(game.save.weapon)).toBe(true);
				const was = game.save.weapon;
				game.house.pick(COIL);
				expect([game.save.weapon, peek(game).weapon]).toEqual([was, was]);
			}
		});
		test('a piece of home shows what it costs when she stands on it, and is paid for once', async () => {
			const piece = pieces(fightContent).filter((b) => b.price && !b.after)[0]!, cost = piece.price!.cents!, on = async (game: Game) => { Object.assign(peek(game).fight!.player, { x: piece.x, y: piece.y }); await wait(0.2); };
			keeps({ built: [], owns: [], purse: { cents: cost - 1, tickets: {} } });
			const short = await open(NOON);
			expect(short.plan).toBeNull();
			await on(short);
			expect([short.plan, short.near]).toEqual([{ id: piece.id, name: piece.name, cost: money(cost), wants: '', ready: false }, '']);
			short.use();
			expect(saved()).toMatchObject({ built: [], purse: { cents: cost - 1 } });
			short.hush();
			keeps({ built: [], owns: [], purse: { cents: cost + 45, tickets: {} } });
			let game = await open(NOON);
			await on(game);
			expect([game.plan!.ready, game.near]).toEqual([true, 'Build']);
			expect(await reads('Hud', game)).toContain(`${piece.name} ${money(cost)}`);
			game.use(); game.use();
			// Closed in the middle of the hammering, it's up when she's back.
			expect(saved()).toMatchObject({ built: [piece.id], purse: { cents: 45, tickets: {} } });
			game.hush();
			game = await open(NOON);
			expect(peek(game).built).toEqual([piece.id]);
			await on(game);
			expect(game.plan).toBeNull();
		});
		test('whoever lit home when all of it was there from the start keeps all of it, and only them', async () => {
			const was = { version: 2, weapon: '', seen: [], quiet: false, read: [HOME], has: ['kettle'], purse: { cents: 700, tickets: { 3: 1 } }, owns: [] }, far = stations.at(-1)!.id;
			for (const [old, up] of [[{ ...was, lit: [HOME, far] }, UP], [{ ...was, lit: { [LINE]: [HOME] } }, UP], [{ ...was, lit: [HOME], built: 'all of it' }, UP], [{ ...was, lit: [HOME], built: [] }, []], [{ ...was, lit: [HOME], built: UP.slice(1, 3) }, UP.slice(1, 3)], [{ ...was, lit: [far] }, []], [{ ...was, lit: [] }, []], [null, []]] as const) {
				kept = new Map(old ? [['minor-delays.save', JSON.stringify(old)]] : []);
				let game = await open(NOON);
				const what = JSON.stringify(old);
				expect([game.save.built, peek(game).built], what).toEqual([up, up]);
				if (old) expect([game.save.purse, game.save.has], what).toEqual([was.purse, was.has]);
				// Nothing to put up, nothing to pay, and it's written down for good.
				if (up === UP) for (const b of pieces(fightContent)) { Object.assign(peek(game).fight!.player, { x: b.x, y: b.y }); await wait(0.2); expect(game.plan, what).toBeNull(); }
				game.hush();
				expect(saved().built, what).toEqual(up);
				game = await open(NOON);
				expect(game.save.built, what).toEqual(up);
			}
		});
		test('and so does somebody who was camping out on the line at the time', async () => {
			const out = Object.values(stations).find((s) => s.id !== HOME && !beyondAt(fightContent, s.id))!.id;
			vi.stubGlobal('location', { ...location, search: '?test' });
			const there = await open(NOON);
			there.test.visit(out, []);
			const { built: _, ...before } = JSON.parse(kept.get('minor-delays.save.try')!) as Save;
			vi.stubGlobal('location', { ...location, search: '' });
			kept = new Map([['minor-delays.save', JSON.stringify(before)]]);
			const game = await open(NOON);
			expect([peek(game).at.station, peek(game).built, game.save.built]).toEqual([out, UP, UP]);
		});
		test('a new game wins back an empty platform, and it\'s still empty when it\'s opened again', async () => {
			kept = new Map();
			let game = await open(NOON);
			await takeBack(game);
			expect([saved().lit, saved().built, peek(game).built]).toEqual([[HOME], [], []]);
			game = await open(NOON);
			expect([game.save.built, peek(game).fight!.kind]).toEqual([[], 'home']);
		});
		test('the test page can go to any night at home, and leaves the real one alone', async () => {
			vi.stubGlobal('location', { ...location, search: '?test' });
			const game = await open(NOON), was = kept.get('minor-delays.save');
			for (const [so, up] of [['first', 0], ['trip', 0], ['some', 3], ['all', UP.length]] as const) {
				game.test.settle(so);
				await wait(0.6);
				expect([peek(game).built.length, peek(game).fight!.kind, game.screen]).toEqual([up, 'home', 'play']);
			}
			expect(kept.get('minor-delays.save')).toBe(was);
			game.map.open();
			expect(await reads('WallMap', game)).toContain('All of home');
			vi.stubGlobal('location', { ...location, search: '' });
			const real = await open(NOON);
			real.map.open();
			expect(await reads('WallMap', real)).not.toMatch(/First night|All of home|Monsters/);
		});
		test('a weapon is paid for, kept at once and in hand', async () => {
			keeps({ owns: [], purse: { cents: price + 45, tickets: { 3: 1 } } });
			const game = await openUp('weapons');
			game.house.buy(COIL);
			expect(saved()).toMatchObject({ owns: [COIL], weapon: COIL, purse: { cents: 45, tickets: { 3: 1 } } });
			expect(peek(game)).toMatchObject({ weapon: COIL, owns: [COIL] });
			expect(game.house.cash).toBe('45 cents');
		});
		test('the money and what it bought are written down in one go', async () => {
			keeps({ owns: [], purse: { cents: price, tickets: {} } });
			const game = await openUp('weapons'), wrote: Save[] = [], set = localStorage.setItem.bind(localStorage);
			localStorage.setItem = (k: string, v: string) => { if (k === 'minor-delays.save') wrote.push(JSON.parse(v) as Save); set(k, v); };
			game.house.buy(COIL);
			expect(wrote.length).toBeGreaterThan(0);
			for (const w of wrote) expect([w.purse.cents, w.owns]).toEqual([0, [COIL]]);
		});
		test('a double tap buys one thing, and pays for it once', async () => {
			const [id, { price: { tickets, zone } }] = sale((u) => u.price.tickets === 1), [other] = sale((u) => !!u.price.tickets && u.price.zone === '3');
			keeps({ purse: { cents: 0, tickets: { [zone!]: 5, 5: 5 } } });
			const game = await openUp('machine');
			game.house.buy(id); game.house.buy(id); game.house.buy(other);
			expect(saved().purse.tickets).toEqual({ [zone!]: 5 - tickets!, 5: 5 });
			expect(saved().owns).toEqual([COIL, id]);
			await wait(0.5);
			game.house.buy(id);
			expect(saved().owns).toEqual([COIL, id]);
			game.house.buy(other);
			expect(saved().owns).toEqual([COIL, id, other]);
		});
		test('nothing\'s bought from the platform, or before the screen has settled', async () => {
			const [id] = sale((u) => u.price.tickets === 1);
			keeps({ purse: { cents: 9999, tickets: { 9: 9 } } });
			const game = await open(NOON);
			game.house.buy(id);
			await goTo(game, 'machine');
			game.use();
			game.house.buy(id);
			expect(game.save.owns).toEqual([COIL]);
		});
		test('the screens say what there is to spend, what\'s hers, and which tickets it would take', async () => {
			const [id, mine] = sale((u) => u.price.tickets === 1), [dear, best] = sale((u) => u.price.zone === '6');
			keeps({ owns: [id], purse: { cents: 85, tickets: { '1A': 2, 6: 1, 4: 1 } } });
			const game = await openUp('machine'), says = Object.fromEntries(game.house.wares.map((w) => [w.id, w]));
			expect(says[id]).toMatchObject({ hers: true, says: `${mine.name}. ${mine.text} Yours.` });
			expect(says[dear]).toMatchObject({ hers: false, enough: false, stubs: ['6', null], says: `${best.name}. ${best.text} 2 tickets, zone 6 or higher.` });
			const [, two] = sale((u) => u.price.zone === '3' && u.price.tickets === 2);
			expect(game.house.wares.find((w) => w.name === two.name)).toMatchObject({ enough: true, stubs: ['4', '6'], says: `${two.name}. ${two.text} 2 tickets, zone 3 or higher. Takes zone 4 and zone 6.` });
			const machine = await reads('Between', game), bench = ((game.screen = 'weapons'), await reads('Between', game));
			for (const u of Object.values<Upgrade>(fightContent.upgrades)) expect([machine, bench].map((s) => s.includes(u.name)), u.name).toEqual([!u.weapon, u.weapon === game.save.weapon]);
			expect(bench).toContain('Workbench 85 cents');
			game.house.eye(COIL);
			expect(await reads('Between', game)).toContain(`Buy ${money(price)}`);
		});
		test('what can\'t be pressed can still be reached, so nobody\'s left nowhere after buying', async () => {
			keeps({ owns: [], purse: { cents: 0, tickets: {} } });
			const game = await openUp('machine'), html = await page('Between', game);
			expect(html.match(/aria-disabled="true"/g)).toHaveLength(game.house.wares.filter((w) => w.price.tickets).length);
			expect(html).not.toMatch(/ disabled/);
		});
		test('a new trip has it, and so does one that was camping', async () => {
			const [id, { gives }] = sale((u) => !!u.gives.health);
			keeps({ purse: { cents: 0, tickets: { 9: 9 } } });
			const game = await openUp('machine'), { full } = peek(game);
			game.house.buy(id);
			expect(peek(game)).toMatchObject({ full: full + gives.health!, health: full + gives.health! });
			game.resume();
			game.begin();
			expect(peek(game)).toMatchObject({ full: full + gives.health!, owns: [COIL, id] });
		});
		test('two dashes show as two', async () => {
			const [id] = sale((u) => !!u.gives.dashes);
			keeps({ owns: [id] });
			const game = await open(NOON);
			await wait(0.2);
			expect([game.dashes, game.waits.dash]).toEqual([{ now: 2, most: 2 }, 0]);
			peek(game).fight!.player.dashWait = 1;
			await wait(0.1);
			expect([game.dashes.now, game.waits.dash]).toEqual([1, 0]);
			peek(game).fight!.player.dashWait = 2;
			await wait(0.1);
			expect(game.dashes.now).toBe(0);
			expect(game.waits.dash).toBeGreaterThan(0.5);
		});
	});
	test('nobody asks while the lights are off, or for brushing the end', async () => {
		feed = live();
		const game = await open(EVENING), at = () => peek(game).fight!.player;
		await wait(1.5);
		// Letting go just as she gets there.
		at().x = 18;
		game.controls.key('KeyA', true);
		await wait(0.15);
		game.controls.key('KeyA', false);
		await wait(1);
		expect([game.screen, at().x < 18]).toEqual(['play', true]);
		await goTo(game, 'lights');
		expect(game.near).toBe('Lights off');
		game.use();
		await wait(1.5);
		expect([game.safe, peek(game).fight!.kind]).toEqual([false, 'platform']);
		for (const key of ['KeyA', 'KeyD'] as const) {
			game.controls.key(key, true);
			await until(() => { heal(game); return key === 'KeyA' ? at().x < 18 : at().x > peek(game).fight!.width - 18; }, 20);
			for (let i = 0; i < 4; i++) { heal(game); await wait(0.5); }
			expect(game.screen).toBe('play');
			game.controls.key(key, false);
		}
	});
	test('the switch puts the lights out and back on, and the trains keep coming', async () => {
		feed = live();
		const game = await open(EVENING);
		await goTo(game, 'lights');
		expect(game.near).toBe('Lights off');
		const { trip } = game.trains.board[0]!;
		game.use();
		expect(game).toMatchObject({ safe: false, near: 'Lights on', hint: 'Stop to attack.' });
		await until(() => { heal(game); return peek(game).fight!.growth.length > 0; }, 20);
		expect(game.trains.board[0]!.trip).toBe(trip);
		await goTo(game, 'lights');
		game.controls.press('use');
		await wait(0.2);
		expect(game).toMatchObject({ safe: true, near: 'Lights off' });
		expect(peek(game).fight!.growth).toEqual([]);
	});
	test('nothing about fighting is left up once the lights are back on', async () => {
		const game = await open(NOON);
		await goTo(game, 'lights');
		game.controls.press('special');
		await wait(0.2);
		expect(game).toMatchObject({ safe: false, hint: 'Stop to attack.' });
		expect(peek(game).log.specials + peek(game).fight!.shots.length).toBe(0);
		game.use();
		expect(game).toMatchObject({ safe: true, hint: '' });
	});
	test('what the dark cost her can be started over, and there\'s nothing to start over before that', async () => {
		const game = await open(NOON);
		expect(game.begun).toBe(false);
		await goTo(game, 'lights');
		game.use();
		peek(game).health = 1;
		await wait(0.2);
		await goTo(game, 'lights');
		game.use();
		await wait(0.2);
		expect(game).toMatchObject({ safe: true, begun: true });
		expect(peek(game).health).toBe(1);
		game.pause(); game.quit();
		await wait(0.2);
		expect(game.begun).toBe(false);
		expect(peek(game).health).toBe(peek(game).full);
	});
	test('it\'s whatever shift the clock says, however long you stand there', async () => {
		// Five to nine on a Tuesday, then noon.
		const game = await open('2026-12-29T13:55:00Z');
		expect(peek(game).kind).toBe('rush');
		game.pause();
		vi.setSystemTime(new Date(NOON));
		game.resume();
		await wait(1.5);
		await until(() => peek(game).kind === 'day', 40);
		expect(game.kind).toBe('day');
	});
	test('with nothing running the switch does nothing, because nobody could board', async () => {
		const game = await open(NIGHT);
		await wait(1);
		await goTo(game, 'lights');
		expect(game).toMatchObject({ closed: true, near: '' });
		game.use();
		expect(game.safe).toBe(true);
	});
	test('giving up a shift brings you back with nothing started', async () => {
		feed = live();
		const game = await open(EVENING);
		await ride(game);
		expect(game.safe).toBe(false);
		game.pause(); game.quit();
		expect(game).toMatchObject({ screen: 'play', safe: true, title: '' });
		expect(peek(game)).toMatchObject({ stops: 0, powers: {}, train: null });
	});
});

describe('which way is home', () => {
	test('the sign marks the trains going toward home, from every station there is', async () => {
		const start = [...kept];
		for (const [i, { id, name }] of stations.entries()) {
			kept = new Map(start);
			const game = await open(NOON);
			if (id !== HOME) { game.test.visit(id, []); await wait(1.5); }
			const ways = new Set<string>();
			await until(tend(game, () => { for (const r of game.trains.board) { ways.add(r.to); expect(r).toMatchObject({ right: r.to === stations.at(-1)!.name, homeward: id !== HOME && (r.to === stations[0]!.name) === (i > at) }); } return ways.size === (i && i < stations.length - 1 ? 2 : 1); }), 1500);
			const sign = await page('Hud', game), off = Math.abs(i - at);
			expect(sign).toContain(`aria-label="${name}${off ? `, ${off} from home` : ''}"`);
			expect(sign.split('Toward home').length - 1).toBe(game.trains.board.filter((r) => r.homeward).length);
		}
	});
	test('and so does the menu for skipping the wait', async () => {
		const game = await open(NOON), last = stations.at(-1)!;
		game.test.visit(stations[at + 2]!.id, []);
		await wait(1.5);
		peek(game).skips = 2;
		await until(tend(game, () => game.trains.skippable.length === 2), 300);
		game.trains.skip();
		const text = await page('Between', game);
		expect(text.split('Toward home')).toHaveLength(2);
		expect(text.indexOf('Toward home')).toBeGreaterThan(text.indexOf(`${stations[0]!.name}, `));
		expect(text).toContain(`${last.name}, `);
	});
});

describe('the platform\'s time', () => {
	/** The page goes behind something else and comes back, as App.svelte tells it. */
	const away = async (game: Game, seconds: number) => { hidden = true; game.seen(); await wait(seconds); hidden = false; game.seen(); await wait(0.5); game.resume(); await wait(1.2); };
	const menu = async (game: Game, seconds: number) => { game.pause(); await wait(seconds); game.resume(); await wait(1.2); };
	/** What the sign says at this moment to somebody who's only just opened the game. */
	const fresh = async () => { const now = Date.now(), game = await open(new Date(now - 1500).toISOString()); vi.setSystemTime(now); return game.trains.board; };
	const next = async (game: Game, when: RegExp) => { await until(tend(game, () => !!game.trains.board[0] && !game.trains.board[0].here && when.test(game.trains.board[0].when)), 1500); return game.trains.board[0]!.trip; };
	/** The next train is the real one, and it's coming when that one is. In seconds, because a minute behind can look the same in minutes. */
	const right = async (game: Game) => {
		const trip = await next(game, /^[2-4]\d sec$/), [real] = await fresh();
		expect(real!.trip).toBe(trip);
		expect(Math.abs(parseInt(real!.when) - parseInt(game.trains.board[0]!.when))).toBeLessThanOrEqual(2);
	};

	test.each([[50, false], [110, false], [600, false], [50, true], [110, true]])('leaving the game for %i seconds doesn\'t hold the trains (live: %s)', async (seconds, isLive) => {
		if (isLive) feed = live();
		const game = await open(isLive ? EVENING : NOON), trip = await next(game, /^40 sec$/);
		await away(game, seconds);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(trip);
		await right(game);
	});
	test('a menu that no train was due in costs nothing', async () => {
		const game = await open(NOON);
		await next(game, /^[3-9] min$/);
		await menu(game, 60);
		await right(game);
	});
	test('a menu holds a train that was due, and once that\'s gone the sign is right again', async () => {
		const game = await open(NOON), trip = await next(game, /^40 sec$/);
		await menu(game, 60);
		// It comes in now, and not as long after as the menu was open.
		expect(game.trains.board[0]).toMatchObject({ trip, when: expect.stringMatching(/^\d sec$|Arriving/) });
		await until(tend(game, () => game.message.endsWith(' train')), 60);
		expect(game.trains.board[0]).toMatchObject({ trip, here: true });
		await until(tend(game, () => !game.trains.board[0]?.here), 60);
		await right(game);
	});
	test.each([[60, true], [600, false]])('a train that\'s in when you\'re called away for %i seconds is still there: %s', async (seconds, waits) => {
		const game = await open(NOON);
		await until(tend(game, () => game.message.endsWith(' train')), 1500);
		const { trip } = game.trains.board[0]!;
		await away(game, seconds);
		if (waits) { expect(game.trains.board[0]).toMatchObject({ trip, here: true }); expect(game.trains.cars).toHaveLength(2); }
		else { expect(game.trains.board.map((r) => r.trip)).not.toContain(trip); expect(game).toMatchObject({ message: '', trains: { cars: [] } }); }
		await right(game);
	});
	test.each(['2026-12-29T12:43:00Z', '2026-12-29T13:10:00Z', '2026-12-29T22:20:00Z', NOON])('one long menu doesn\'t leave the platform behind for long, however close the trains are (%s)', async (when) => {
		const game = await open(when);
		await next(game, /^[34]\d sec$/);
		await menu(game, 90);
		// It may hold two that were due, and each stands here for 20 seconds.
		await until(tend(game, () => !game.trains.adrift), 90);
		await right(game);
	});
	test('it isn\'t called live while a menu has it behind', async () => {
		feed = live();
		const game = await open(EVENING);
		await next(game, /^[34]\d sec$/);
		await menu(game, 100);
		expect(game).toMatchObject({ feed: 'live', trains: { adrift: true } });
		expect(await reads('Hud', game)).not.toMatch(/Live|timetable/);
		await until(tend(game, () => !game.trains.adrift && !game.trains.board[0]?.here), 120);
		expect(await reads('Hud', game)).toMatch(/^\s*Live /);
	});
	test('the map\'s times and the skip menu\'s don\'t stand still when nothing was due', async () => {
		for (const [screen, times] of [['map', (g: Game) => g.ways.map((w) => w.when)], ['skip', (g: Game) => g.trains.skippable.map((t) => t.when)]] as const) {
			const game = await open(NOON);
			await until(tend(game, () => game.trains.skippable.length === 2 && game.trains.skippable.every((t) => parseInt(t.when) >= 4 && t.when.endsWith('min'))), 1500);
			if (screen === 'skip') game.trains.skip(); else { await goTo(game, 'map'); game.use(); }
			expect(game.screen).toBe(screen);
			await wait(1.2);
			const before = times(game).map((t) => parseInt(t));
			await wait(60);
			for (const [i, t] of times(game).entries()) expect(before[i]! - parseInt(t), `${screen} ${t}`).toBe(1);
		}
	});
	test('after a skip, leaving puts it back on the real trains, the one she skipped to among them', async () => {
		const game = await open(NOON);
		await until(tend(game, () => game.trains.skippable.length > 0 && parseInt(game.trains.skippable[0]!.when) >= 5 && game.trains.skippable[0]!.when.endsWith('min')), 1500);
		const { trip } = game.trains.skippable[0]!;
		hurry(game);
		await until(tend(game, () => game.message.endsWith(' train')), 60);
		await until(tend(game, () => !game.trains.board[0]?.here), 60);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(trip);
		await away(game, 10);
		expect(game.trains.board.map((r) => r.trip)).toContain(trip);
		await until(tend(game, () => game.message.endsWith(' train') && game.trains.board[0]?.trip === trip), 900);
	});
	test('after a skip, leaving puts the clock right as well', async () => {
		const game = await open(NOON);
		hurry(game);
		await until(tend(game, () => game.message.endsWith(' train')), 60);
		await until(tend(game, () => !game.trains.board[0]?.here), 60);
		await away(game, 30);
		await right(game);
	});
	test('leaving with a menu up doesn\'t hold them either', async () => {
		const game = await open(NOON);
		await next(game, /^40 sec$/);
		game.pause();
		await wait(20);
		await away(game, 60);
		await right(game);
	});
	describe('with the switchboard out', () => {
		/** Takes it out with her train a good way off. A hidden page draws nothing, so nothing in it moves. */
		const out = async (isLive: boolean) => {
			vi.stubGlobal('location', { ...location, search: '?test' });
			vi.stubGlobal('requestAnimationFrame', (go: (t: number) => void) => { const next = () => (hidden ? setTimeout(next, 50) : go(Date.now())); return setTimeout(next, 50); });
			if (isLive) feed = live();
			const game = await open(isLive ? EVENING : NOON);
			await next(game, /^[2-4] min$/);
			game.switchboard.takeOut(); game.switchboard.awaits(game.switchboard.awaited[0]!.service);
			expect(game.screen).toBe('switchboard');
			return game;
		};
		/** The moment her train's due, by the switchboard. If anything's held the trains, it's later than it was. */
		const due = (game: Game) => Date.now() + game.switchboard.awaited.find((a) => a.mine)!.left * 1e3, same = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(700);

		test.each([false, true])('playing it holds nothing, and her train comes in when it was always going to (live: %s)', async (isLive) => {
			const game = await out(isLive), at = due(game), { to } = game.switchboard.awaited.find((a) => a.mine)!;
			for (let i = 0; i < 20; i++) { game.switchboard.switches!.cut(i % 11); await wait(3); same(due(game), at); }
			await until(() => game.screen === 'play', 300);
			await until(() => game.message === `${to} train`, 15);
			expect(Math.abs(Date.now() - at)).toBeLessThan(4e3);
		});
		test.each([false, true])('closing it holds nothing, however often (live: %s)', async (isLive) => {
			const game = await out(isLive), at = due(game);
			for (let i = 0; i < 6; i++) { await wait(7); game.switchboard.putDown(); expect(game.screen).toBe('play'); await wait(2); game.switchboard.takeOut(); same(due(game), at); }
			game.switchboard.putDown();
			await right(game);
		});
		test.each([[20, false], [90, false], [600, false], [20, true], [90, true]])('leaving the page for %i seconds holds nothing, and there\'s no menu to come back to (live: %s)', async (seconds, isLive) => {
			const game = await out(isLive);
			hidden = true; game.seen(); await wait(seconds); hidden = false; game.seen(); await wait(1.2);
			expect(game.screen).toBe('play');
			const [real] = await fresh();
			expect(game.trains.board[0]!.trip).toBe(real!.trip);
			await right(game);
		});
		// Right up to the doors opening, whichever way she leaves it.
		test.each(['playing', 'closing', 'leaving'])('with her train nearly in, %s doesn\'t make it late', async (how) => {
			const game = await out(false);
			await until(() => game.switchboard.awaited.find((a) => a.mine)!.left < 32, 300);
			const at = due(game), { to } = game.switchboard.awaited.find((a) => a.mine)!;
			if (how === 'closing') for (let i = 0; i < 3; i++) { game.switchboard.putDown(); await wait(0.2); game.switchboard.takeOut(); expect(game.screen).toBe('switchboard'); await wait(3); }
			else if (how === 'leaving') { await wait(5); hidden = true; game.seen(); await wait(8); hidden = false; game.seen(); }
			else await wait(8);
			if (how !== 'playing') game.switchboard.putDown();
			await until(() => game.message === `${to} train`, 30);
			expect(Math.abs(Date.now() - at)).toBeLessThan(1500);
		});
		test('nor does clicking somewhere else', async () => {
			const game = await out(false), at = due(game);
			await wait(5); game.pause(); await wait(20);
			expect(game.screen).toBe('play');
			game.switchboard.takeOut();
			same(due(game), at);
		});
	});
	test('leaving on the ride changes nothing', async () => {
		const game = await open(NOON);
		await ride(game);
		const { screen, title, message, trains: { cars } } = game;
		await away(game, 600);
		expect(game).toMatchObject({ screen, title, message, trains: { cars } });
		expect(peek(game).train).not.toBeNull();
	});
	test('the sign says when it\'s live', async () => {
		feed = live();
		const game = await open(EVENING);
		expect(await reads('Hud', game)).toMatch(/^\s*Live /);
		feed = null;
		await until(tend(game, () => game.feed !== 'live'), 400);
		expect(await reads('Hud', game)).toMatch(/^\s*On the timetable /);
		// After a skip they're still the real ones, but not now.
		feed = live();
		const ahead = await open(EVENING);
		hurry(ahead);
		await wait(1.5);
		expect(ahead.feed).toBe('live');
		expect(await reads('Hud', ahead)).not.toMatch(/Live|timetable/);
	});
});

describe('asking the MBTA', () => {
	const inAMinute = async (seconds = 60) => { asked = []; await wait(seconds); return asked.length / seconds * 60; };
	test('it stays well under the limit, and stops when nothing depends on it', async () => {
		feed = live();
		const game = await open(EVENING);
		expect(await inAMinute()).toBeLessThanOrEqual(5);
		game.begin();
		expect(await inAMinute(20)).toBeLessThanOrEqual(9);
		game.pause();
		// A menu holds the trains for two minutes, so they still matter. After that they don't.
		await wait(121);
		expect(await inAMinute()).toBe(0);
		// Leaving the page pauses it, as App.svelte does.
		game.quit(); game.pause(); hidden = true;
		await wait(1);
		expect(await inAMinute()).toBe(0);
	});
	test('it doesn\'t ask once the shift is over', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		Object.assign(peek(game), { health: 0 }); peek(game).fight!.over = 'down';
		await until(() => game.screen === 'end', 10);
		expect(await inAMinute()).toBe(0);
	});
	test('it doesn\'t ask during a ride', async () => {
		feed = live();
		const game = await open(EVENING);
		game.begin();
		await ride(game);
		asked = [];
		await wait(10);
		expect(asked).toEqual([]);
	});
});

describe('the map at home', () => {
	/** Everything the MBTA had to say that morning. */
	const morning = (url: string) => (url.includes('/vehicles') ? vehicles : url.includes('/alerts') ? alerts : live()(url));
	/** She's heard what was posted that morning already. */
	beforeEach(() => void kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], alerts: { told: alerts.data.map((a) => a.id), fixed: [] } })));
	const atMap = async (when = EVENING) => { const game = await open(when); await goTo(game, 'map'); game.use(); await wait(0.5); return game; };
	const closeUp = (game: Game) => game.look(() => game.map.choose(HOME)), open1 = map.runs.flatMap((r, i) => (r.open ? [i] : []));
	/** What it asks for over a while, by the name of the request. */
	const asks = async (seconds: number) => { asked = []; await wait(seconds); return Object.fromEntries(['predictions', 'vehicles', 'alerts'].map((k) => [k, asked.filter((a) => a === k).length])); };

	test('the whole of it is one request for every line, in place of the line\'s own', async () => {
		feed = morning;
		const game = await atMap(), runs = new Set(game.dots.map((d) => map.runs[d.run]!.line.id));
		expect(game).toMatchObject({ screen: 'map', feed: 'live', map: { up: null } });
		expect(runs.size).toBeGreaterThan(3);
		expect(await asks(60)).toEqual({ predictions: 0, vehicles: 3, alerts: 1 });
		closeUp(game);
		await wait(30);
		expect(await asks(60)).toEqual({ predictions: 3, vehicles: 0, alerts: 1 });
		expect(game.dots.length).toBeGreaterThan(0);
		for (const d of game.dots) expect(open1).toContain(d.run);
	});
	test('going back and forth doesn\'t ask much more, and leaving the page stops it', async () => {
		feed = morning;
		const game = await atMap();
		asked = [];
		for (let i = 0; i < 60; i++) { await wait(3); if (game.map.up) game.look(() => game.map.back()); else closeUp(game); }
		expect(asked.length).toBeLessThanOrEqual(3 * 6);
		hidden = true;
		expect(await asks(60)).toEqual({ predictions: 0, vehicles: 0, alerts: 0 });
		hidden = false;
		game.resume();
		await wait(100);
		expect((await asks(60)).vehicles).toBe(0);
	});
	test('after a long look at all of it, the platform is still on the live feed', async () => {
		feed = morning;
		const game = await atMap(), feeds = new Set<string>();
		await wait(100);
		expect(game).toMatchObject({ feed: 'live', alerts: { list: [{ kind: 'held', stations: [] }] } });
		game.resume();
		for (let i = 0; i < 40; i++) { await wait(0.1); feeds.add(game.feed); }
		expect([...feeds]).toEqual(['live']);
	});
	test('with no answer the line runs by the timetable and says so, and nobody guesses at the others', async () => {
		const game = await atMap(NOON);
		expect(game.feed).toBe('timetable');
		expect(game.dots.length).toBeGreaterThan(0);
		for (const d of game.dots) expect(open1).toContain(d.run);
		expect(game.alerts.list).toEqual([]);
		closeUp(game);
		expect(game.feed).toBe('timetable');
		expect(game.ways).toHaveLength(2);
	});
	test('its board has the next train each way, the same as on the platform she goes back to', async () => {
		feed = morning;
		const game = await open(EVENING);
		await goTo(game, 'map');
		await wait(1);
		game.use(); closeUp(game);
		await wait(50);
		const { ways } = game;
		game.resume();
		await wait(0.1);
		const platform = game.trains.board.map(({ to, when }) => ({ to, when }));
		for (const way of ways) expect(platform).toContainEqual(way);
		expect(ways).toHaveLength(2);
		expect(new Set(ways.map((w) => w.to)).size).toBe(ways.length);
	});
	test('after the last train it says when the first one is', async () => {
		const game = await atMap(NIGHT);
		closeUp(game);
		expect(game).toMatchObject({ closed: true, ways: [], dots: [] });
		expect(game.first).toMatch(/^5:\d\d AM$/);
	});
	test('it always opens on all of it, and there\'s never a camp while it\'s open', async () => {
		const game = await atMap(NOON);
		closeUp(game); game.look(() => game.map.choose(stations[at + 1]!.id));
		expect(game.map).toMatchObject({ up: LINE, reading: true });
		game.resume(); game.use();
		expect(game.map).toMatchObject({ up: null, reading: false, picked: HOME });
		expect(game.save.camp).toBeNull();
	});
	test('one button steps back and then closes it, and a double tap only steps back', async () => {
		const game = await atMap(NOON);
		closeUp(game);
		await wait(0.5);
		game.stepBack();
		expect(game).toMatchObject({ screen: 'map', settled: false, map: { up: null } });
		await wait(0.2);
		game.stepBack();
		expect(game.screen).toBe('map');
		await wait(0.3);
		expect(game.settled).toBe(true);
		game.stepBack();
		expect(game.screen).toBe('play');
	});
	test('stepping up to a line has to settle too, but moving along it doesn\'t', async () => {
		const game = await atMap(NOON);
		closeUp(game);
		expect(game.settled).toBe(false);
		game.stepBack();
		expect(game.map.up).toBe(LINE);
		await wait(0.5);
		game.look(() => game.map.choose(stations[at + 1]!.id));
		expect(game.settled).toBe(true);
	});
	test.each(['vehicles', 'predictions'])('an answer about %s that comes after it\'s shut changes nothing', async (late) => {
		let answered = 0;
		feed = (url) => (url.includes(`/${late}`) && answered < 1 ? new Promise((done) => setTimeout(() => { answered++; done(morning(url)); }, 5000)) : morning(url));
		const game = await open(NOON);
		if (late === 'vehicles') { await wait(25); await goTo(game, 'map'); game.use(); await wait(0.5); } else { await goTo(game, 'map'); game.use(); closeUp(game); await wait(0.5); }
		game.resume();
		const said = () => JSON.stringify([game.dots, game.ways, game.map.up]), before = said();
		expect(answered).toBe(0);
		await wait(6);
		expect(answered).toBe(1);
		expect(game.screen).toBe('play');
		expect(said()).toBe(before);
	});
	test('trouble along the whole line is on it in one place, in both views, until a card\'s out', async () => {
		const wide = { data: alerts.data.filter((a) => a.attributes.cause === 'SIGNAL_PROBLEM') }, says = 'Service alerts';
		feed = (url) => (url.includes('/alerts') ? wide : morning(url));
		const game = await atMap(), times = async () => (await reads('WallMap', game)).split(says).length - 1;
		await wait(2);
		expect(game.alerts.list).toMatchObject([{ kind: 'held', stations: [] }]);
		expect(await times()).toBe(1);
		closeUp(game);
		await wait(2);
		expect(await times()).toBe(1);
		game.look(() => game.map.choose(stations[at + 1]!.id));
		expect(await times()).toBe(0);
	});
	test('the sign over a stop is somewhere a screen reader listens, before there\'s anything on it', async () => {
		const game = await atMap(NOON), tags = async () => /<div class="tags[^"]*" aria-live="polite">([\s\S]*?)<\/div>/.exec(await page('WallMap', game))?.[1]?.replace(/<[^>]+>/g, '');
		expect(await tags()).toBe('');
		game.look(() => game.map.choose('place-pktrm'));
		expect(await tags()).toBe('Park Street');
	});
	test('someone who\'s asked for less movement gets it here too', async () => {
		expect((await atMap(NOON)).map.calm).toBe(true);
	});
	test('trying another hour asks nobody, and stays on the map', async () => {
		feed = morning;
		const game = await atMap();
		closeUp(game);
		game.test.pretend('late');
		expect(await asks(60)).toEqual({ predictions: 0, vehicles: 0, alerts: 0 });
		expect(game).toMatchObject({ screen: 'map', feed: 'timetable', kind: 'late', map: { up: LINE } });
		game.test.pretend(null);
		await wait(1);
		expect(game.feed).toBe('live');
	});
});

describe('the first night', () => {
	const hers = () => JSON.parse(kept.get('minor-delays.save') ?? '{}').lit as string[] | undefined;
	beforeEach(() => { kept.clear(); });
	test('is dark, only asks for trains as the game opens, and teaches moving and then stopping', async () => {
		const game = await open(NOON);
		expect([game.screen, game.safe, game.away, game.begun, game.title, game.near]).toEqual(['play', false, false, true, 'Nests', '']);
		expect(game.message).toBe('Burn out the nests');
		expect(game.trains.board).toEqual([]);
		expect(game.hint).toBe('Left thumb to move.');
		game.controls.key('KeyD', true);
		await wait(1);
		game.controls.key('KeyD', false);
		await until(() => { heal(game); return game.hint === 'Stop to attack.'; }, 8);
		const before = asked.length;
		for (let i = 0; i < 40; i++) { heal(game); await wait(1); }
		expect([game.run!.fight!.kind, asked.length - before]).toEqual(['station', 0]);
	});
	test('each hint stays up until she\'s done what it says', async () => {
		const game = await open(NOON), seen = () => (JSON.parse(kept.get('minor-delays.save') ?? '{}').seen ?? []) as string[];
		const stand = async (seconds: number) => { for (let i = 0; i < seconds; i++) { heal(game); await wait(1); } }, walk = async (key: string) => { game.controls.key(key, true); await wait(0.7); game.controls.key(key, false); };
		let hits = 0;
		const count = async (seconds: number) => { for (let i = 0; i < seconds * 20; i++) { heal(game); await wait(0.05); hits += peek(game).fight!.happened.filter((h) => h.type === 'hit').length; } };
		// Her shots go off by themselves, and she hasn't touched a thing.
		await stand(12);
		expect([game.hint, seen()]).toEqual(['Left thumb to move.', []]);
		// Try again, and move this time. She's standing by the time she's told to stop, so hitting something from there proves nothing.
		game.pause(); game.quit();
		await wait(0.5);
		await walk('KeyD');
		await until(() => { heal(game); return game.hint === 'Stop to attack.'; }, 8);
		await count(12);
		expect(hits).toBeGreaterThan(0);
		expect([game.hint, seen()]).toEqual(['Stop to attack.', ['move']]);
		await walk('KeyA');
		await until(() => { heal(game); return game.hint === ''; }, 20);
		expect(seen()).toEqual(['move', 'stop']);
	});
	test('turning the phone the right way up costs nobody a fight they haven\'t started', async () => {
		const game = await open(NOON);
		game.pause(); game.quit();
		expect([game.safe, game.easy]).toEqual([false, true]);
		await wait(1.5);
		expect(game.easy).toBe(false);
	});
	test('it says to get the lights only while they\'re off', async () => {
		const game = await open(NOON), fight = game.run!.fight!, [spot] = game.content.rooms[fight.room]!.uses!;
		fight.growth = [];
		await wait(0.2);
		expect(game.title).toBe('Get the lights');
		Object.assign(fight.player, { x: spot!.x, y: spot!.y + 6 });
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect([fight.over, game.title]).toEqual(['lit', '']);
		// Nothing's left to attack.
		expect(game.hint).not.toBe('Stop to attack.');
	});
	test('counts as soon as she throws the switch, says so, and leaves her at home', async () => {
		const game = await open(NOON);
		await takeBack(game);
		expect([hers(), game.lit]).toEqual([[HOME], [HOME]]);
		await wait(1);
		expect([game.screen, game.safe, game.away, game.begun, game.run!.fight!.kind]).toEqual(['play', true, false, false, 'home']);
		expect(await reads('Between', Object.assign(game, { screen: 'lit' }))).toContain(`${stations[at]!.name} is running again`);
		const again = await open(NOON);
		expect(again.run!.fight!.kind).toBe('home');
	});
	test('closing the game while the lights come on loses nothing, and closing it before then loses only that', async () => {
		await open(NOON);
		expect((await open(NOON)).run!.fight!.kind).toBe('station');
		const game = await open(NOON), fight = game.run!.fight!, [spot] = game.content.rooms[fight.room]!.uses!;
		fight.growth = [];
		Object.assign(fight.player, { x: spot!.x, y: spot!.y + 6 });
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect([fight.over, hers()]).toEqual(['lit', [HOME]]);
		expect((await open(NOON)).run!.fight!.kind).toBe('home');
	});
	test('going down says it\'s still dark, and she tries again', async () => {
		const game = await open(NOON);
		game.run!.health = 0.01;
		Object.assign(game.run!.fight!, { over: 'down', ending: 0.2 });
		await until(() => game.screen === 'end', 3);
		const says = await reads('Between', game);
		expect(says).toContain(`${stations[at]!.name} is still dark`);
		expect(says).toContain('Try again');
		expect(says).not.toMatch(/train|stop/);
		game.settled = true;
		game.quit();
		expect([game.screen, game.run!.fight!.kind, game.run!.health]).toEqual(['play', 'station', game.run!.full]);
	});
	test('a new game starts from the first night, once she\'s said she means it, and only the sound and the reports stay as they were', async () => {
		const KEY = 'minor-delays.save', saved = () => JSON.parse(kept.get(KEY)!) as Record<string, unknown>;
		kept.set(KEY, JSON.stringify({ version: 2, lit: [HOME, stations[at + 1]!.id], built: ['bench'], has: ['clock'], tools: ['rubber-boots'], tool: 'rubber-boots', quiet: true, reports: false, seen: ['move'], purse: { cents: 940, tickets: { 2: 1 } } }));
		const game = await open(NOON), before = kept.get(KEY);
		game.pause();
		expect(await reads('Between', game)).toContain('New game');
		game.askAnew();
		// A second tap on the way in doesn't count.
		game.startAnew();
		expect(game.screen).toBe('anew');
		expect(await reads('Between', game)).toContain('Your 2 stations go dark');
		game.settled = true;
		game.askAnew(false);
		expect([game.screen, kept.get(KEY)]).toEqual(['paused', before]);
		game.askAnew();
		game.settled = true;
		game.startAnew();
		const night = { screen: 'play', safe: false, away: false, homeName: game.homeName }, blank = { lit: [], has: [], tools: [], tool: null, built: [], camp: null, quiet: true, reports: false, purse: { cents: 0, tickets: {} } };
		expect(game).toMatchObject(night);
		expect(game.run!.fight!.kind).toBe('station');
		expect(game.save).toMatchObject(blank);
		await wait(2);
		expect(saved()).toMatchObject({ lit: [], tools: [], camp: null, quiet: true, reports: false });
		// It's the same when the page is opened again, and there's nothing to start over yet.
		const again = await open(NOON);
		expect(again).toMatchObject(night);
		expect(again.save).toMatchObject(blank);
		again.pause();
		expect(await reads('Between', again)).not.toContain('New game');
	});
	test('going down once home\'s lit says something else, whether she was there or out on the line', async () => {
		const down = async (game: Game) => { game.run!.health = 0.01; Object.assign(game.run!.fight!, { over: 'down', ending: 0.2 }); await until(() => game.screen === 'end', 3); return reads('Between', game); };
		const game = await open(NOON);
		await takeBack(game);
		await wait(1);
		await goTo(game, 'lights');
		game.use();
		await wait(0.2);
		expect(game.run!.fight!.kind).toBe('platform');
		const there = await down(game), back = `Back to ${stations[at]!.name}`;
		expect(there).toContain('Somebody gets the lights');
		expect(there).toContain(back);
		expect(there).not.toMatch(/still dark|Try again|train/);
		const out = await open(NOON);
		out.run!.stops = 1;
		const away = await down(out);
		expect(away).toContain('The last train brings you home');
		expect(away).toContain(back);
	});
	test('in the middle of the night it\'s the same, and the tunnel waits', async () => {
		const game = await open(NIGHT);
		expect([game.run!.fight!.kind, game.hint]).toEqual(['station', 'Left thumb to move.']);
	});
});
describe('the device', () => {
	test('it still plays when the browser blocks storage', async () => {
		blocked = true;
		const game = await open(NOON);
		await wait(2);
		// It can't know she's been here before, so it's the first night.
		expect([game.run!.fight!.kind, game.screen]).toEqual(['station', 'play']);
		await takeBack(game);
		await wait(2);
		expect(game.trains.board.length).toBe(3);
	});
	test('stations stay lit when home moves somewhere else, and the new one is there to take back', async () => {
		const old = stations.map((s) => s.id).filter((id) => id !== HOME).slice(-2);
		kept.set('minor-delays.save', JSON.stringify({ version: 1, lit: { [LINE]: old }, weapon: '', seen: [], quiet: false }));
		const game = await open(NOON);
		expect([[...game.lit].sort(), game.run!.fight!.kind]).toEqual([[...old].sort(), 'station']);
		await takeBack(game);
		expect([[...game.lit].sort(), game.run!.fight!.kind]).toEqual([[...old, HOME].sort(), 'home']);
		expect(game.homeName).toBe(stations[at]!.name);
	});
	test('a full one doesn\'t stop the game', async () => {
		const game = await open(NOON);
		kept.set = () => { throw new Error('QuotaExceeded'); };
		expect(() => game.house.pick(game.house.weapons[1]![0])).not.toThrow();
	});
	test('a station counts the moment its last nest burns', async () => {
		const game = await open(NIGHT);
		game.begin();
		await wait(0.5);
		await walkOff(game, 'KeyD');
		await finish(game);
		game.getOff();
		await wait(1);
		expect(game.title).toBe('Nests');
		const { growth } = peek(game).fight!;
		for (const e of growth) if (e.nest) Object.assign(e, { health: 0.01, x: peek(game).fight!.player.x + 40, y: peek(game).fight!.player.y });
		game.controls.key('KeyD', false);
		await until(() => JSON.parse(kept.get('minor-delays.save') ?? '{}').lit?.length === 2, 25);
		expect(game.screen).toBe('play');
		game.pause(); game.quit();
		expect(game.lit).toEqual([HOME, stations[at + 1]!.id]);
	});
});

describe('menus', () => {
	test('the pause screen has what she\'s found, what\'s safe at home, her powers and her gear', async () => {
		const [upgrade] = Object.entries(fightContent.upgrades).filter(([, u]) => !u.weapon).map(([id]) => id), other = Object.entries(fightContent.upgrades).find(([, u]) => u.weapon && u.weapon !== 'rivet-gun')![0];
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: 'rivet-gun', seen: [], quiet: false, purse: { cents: 340, tickets: { 4: 2 } }, owns: [upgrade, other] }));
		const game = await open(NOON);
		game.pause();
		let says = await reads('Between', game);
		expect(says).toContain('Yours to spend $3.40 4 ×2');
		expect(says).toContain(`Gear Rivet gun ${fightContent.weapons['rivet-gun']!.text} ${fightContent.upgrades[upgrade!]!.name}`);
		expect(says).not.toMatch(new RegExp(`Found this trip|Powers|${fightContent.upgrades[other]!.name}`));
		game.resume();
		await ride(game);
		game.pause();
		expect(await reads('Between', game)).toContain('Found this trip Nothing yet Safe at home $3.40');
		expect(await reads('Between', game)).toContain('Powers None yet');
		const { run } = game, [find] = Object.entries(fightContent.finds).find(([, f]) => f.worth.do === 'cents')!;
		run!.found.push({ find, worth: 120 });
		Object.assign(run!.powers, { corrode: 2, 'arc-weld': 1 });
		game.resume();
		game.pause();
		says = await reads('Between', game);
		const { corrode, 'arc-weld': weld } = fightContent.powers;
		expect(says).toContain('Found this trip $1.20 Safe at home $3.40');
		// The second one says what the two come to.
		expect(says).toContain(`Corrode II ${corrode!.again![0]}`);
		expect(says).toContain(`Arc weld ${weld!.text}`);
	});
	test('a power about the weapon\'s own button calls it what the button says', async () => {
		const game = await open(NOON), [id, { text }] = Object.entries(game.content.powers).find(([, p]) => p.text.includes('{special}'))!;
		for (const [weapon, w] of game.house.weapons) {
			// It goes by what's in her hands.
			game.screen = 'play';
			game.run!.weapon = weapon;
			await wait(0.1);
			Object.assign(game, { screen: 'choose', offers: [id] });
			const said = await reads('Between', game);
			expect(said).toContain(text.replace('{special}', w.special.name));
			expect(said).not.toContain('{');
		}
	});
	test('with more than one power to take, it says how many, and then what she got and how many are left', async () => {
		const game = await open(NOON);
		await ride(game);
		const run = peek(game);
		run.train!.load = 'packed';
		run.alerts = [];
		Object.assign(run.fight!, { growth: [], nextWave: 1e6, jolt: null, left: 0.1 });
		await until(() => game.screen === 'choose', 15);
		expect(await reads('Between', game)).toMatch(/ Take 2 powers\. /);
		const [first] = game.offers, { name } = game.content.powers[first!]!;
		await wait(0.5);
		game.choose(first!);
		expect(game).toMatchObject({ screen: 'choose', more: 1, took: name });
		const said = await reads('Between', game);
		expect(said).toContain(`Got ${name}. Take one more. `);
		expect(said).not.toMatch(/Take (a|2) power/);
		await wait(0.5);
		game.choose(game.offers[0]!);
		expect(game.screen).toBe('fork');
		expect(Object.values(peek(game).powers).reduce((a, b) => a + b, 0)).toBe(2);
	});
	test('a controller\'s menu button pauses and the page hears the rest', async () => {
		const game = await open(NOON), heard: string[] = [], press = async (...on: number[]) => { pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }; await wait(0.2); pad.buttons.forEach((b) => (b.pressed = false)); await wait(0.2); };
		game.onmenu = (choice) => heard.push(choice);
		game.begin();
		await wait(0.5);
		await press(9);
		expect(game.screen).toBe('paused');
		await press(9); await press(1); await press(0); await press(15); await press(14); await press(12); await press(13);
		expect(heard).toEqual(['back', 'back', 'choose', 'right', 'left', 'up', 'down']);
		// The stick does what the arrows do, once for each push.
		pad!.axes = [0.9, 0]; await wait(0.5); pad!.axes = [0, 0]; await wait(0.2); pad!.axes = [0, -0.9]; await wait(0.2);
		expect(heard.slice(7)).toEqual(['right', 'up']);
	});
	test('nothing held down carries on through a menu', async () => {
		const game = await open(NOON);
		game.begin();
		game.controls.key('KeyD', true);
		game.controls.down(1, 10, 10, 600); game.controls.move(1, 90, 10, 40);
		await wait(0.5);
		game.pause(); game.resume();
		const { x } = peek(game).fight!.player;
		await wait(0.5);
		expect(Math.abs(peek(game).fight!.player.x - x)).toBeLessThan(1);
	});
	test('something is drawn while you play, and nothing while a menu is up', async () => {
		const game = await open(NOON);
		game.begin();
		await wait(0.3);
		drawn = 0;
		await wait(0.5);
		expect(drawn).toBeGreaterThan(100);
		game.pause();
		drawn = 0;
		await wait(0.5);
		expect(drawn).toBe(0);
	});
});

describe('skipping the wait', () => {
	const saved = () => JSON.parse(kept.get('minor-delays.save')!).skips;
	test('you start with two, pick which train, and it\'s gone even if the page is closed', async () => {
		feed = live();
		const game = await open(EVENING);
		await wait(1.5);
		expect(game.trains.skips).toBe(2);
		const both = game.trains.skippable.map((r) => r.to);
		expect(new Set(both).size).toBe(2);
		const second = game.trains.skippable[1]!;
		game.trains.skip();
		expect(game.screen).toBe('skip');
		// Still settling, so a thumb on its way down doesn't cost anything.
		game.trains.skipTo(second.trip);
		expect(game.trains.skips).toBe(2);
		await wait(0.5);
		game.trains.skipTo(second.trip);
		expect(game).toMatchObject({ screen: 'play', trains: { skips: 1 } });
		await wait(1.2);
		expect(game.trains.board[0]).toMatchObject({ trip: second.trip });
		expect(game.trains.board[0]!.when).toMatch(/ sec$|^Arriving$/);
		expect(saved()).toBe(1);
		expect((await open(EVENING)).trains.skips).toBe(1);
	});
	test('backing out costs nothing, and neither does a train that\'s been and gone', async () => {
		const game = await open(NOON);
		await wait(1.5);
		game.trains.skip();
		await wait(0.5);
		game.resume();
		expect(game.trains.skips).toBe(2);
		await wait(1.2);
		game.trains.skip();
		const { trip } = game.trains.skippable[0]!;
		// The menu holds the trains for two minutes and no longer.
		await wait(25 * 60);
		game.trains.skipTo(trip);
		expect(game).toMatchObject({ screen: 'play', trains: { skips: 2 } });
		expect(peek(game)).toMatchObject({ skips: 2, log: { skipped: 0 } });
	});
	test('a train that\'s seconds away isn\'t offered, so a skip\'s never spent on one', async () => {
		const game = await open(EVENING), seen: string[] = [];
		await until(tend(game, () => { seen.push(...game.trains.skippable.map((t) => t.when)); return seen.length > 0 && !game.trains.skippable.length; }), 900);
		const close = seen.filter((when) => when.endsWith('sec')).map((when) => parseInt(when));
		expect(close.length).toBeGreaterThan(0);
		expect(Math.min(...close)).toBeGreaterThanOrEqual(20);
	});
	/** The recorded morning with one train's times moved, in minutes. */
	const moved = (trip: string, by: number) => (a: Answer): Answer => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' ? new Date(Date.parse(v) + by * 6e4).toISOString() : v])) } : d)) });
	/** Opens the menu on the second train, and has the feed say something new while it's up. */
	const during = async (change: (trip: string) => (a: Answer) => Answer) => {
		feed = live();
		const game = await open(EVENING);
		await wait(1.5);
		const { trip } = game.trains.skippable[1]!;
		game.trains.skip();
		feed = live(change(trip));
		await wait(45);
		game.trains.skipTo(trip);
		return { game, trip };
	};
	test('a skip lands with the train already on its way in, so nothing the feed says next can lose it', async () => {
		feed = live();
		const game = await open(EVENING);
		await wait(1.5);
		const { trip } = game.trains.skippable[1]!;
		game.trains.skip();
		await wait(0.5);
		game.trains.skipTo(trip);
		await wait(0.3);
		feed = live(without(trip));
		await wait(1);
		expect(game.trains.board[0]).toMatchObject({ trip, when: 'Arriving' });
		await until(tend(game, () => game.message.endsWith(' train')), 6);
	});
	test('a train that\'s running later by the time you choose still comes straight away', async () => {
		const { game, trip } = await during((t) => moved(t, 4));
		expect(peek(game).skips).toBe(1);
		await wait(1.2);
		expect(game.trains.board[0]).toMatchObject({ trip, when: expect.stringMatching(/^\d sec$|Arriving/) });
		await until(tend(game, () => game.message.endsWith(' train')), 12);
		expect(game.trains.board[0]).toMatchObject({ trip, when: 'Boarding' });
	});
	test('one that\'s been canceled while you were choosing costs nothing', async () => {
		const { game, trip } = await during((t) => (a) => ({ ...a, data: a.data.filter((d) => d.relationships.trip.data.id !== t) }));
		expect(peek(game)).toMatchObject({ skips: 2, log: { skipped: 0 } });
		await wait(1.2);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(trip);
	});
	test('only the menu can use one', async () => {
		const game = await open(NOON);
		await wait(1.5);
		const { trip } = game.trains.skippable[0]!;
		game.trains.skipTo(trip);
		expect(peek(game).skips).toBe(2);
		game.trains.skip(); await wait(0.5); game.trains.skipTo(trip); game.trains.skipTo(trip);
		expect(peek(game).skips).toBe(1);
	});
	test('one you find is mentioned, and it\'s yours when the trip ends', async () => {
		// Whichever trip turns one up.
		let game = await open(NOON);
		for (let i = 0; i < 30; i++) {
			game = await open(NOON);
			await ride(game);
			heal(game);
			peek(game).skips = 0;
			game.trains.skips = 0;
			Object.assign(peek(game).fight!, { growth: [], nextWave: 1e6, jolt: null, left: 0.1 });
			await until(() => game.screen === 'choose', 15);
			if (peek(game).skips) break;
			expect(await reads('Between', game)).not.toMatch(/skip/i);
		}
		expect(peek(game).skips).toBe(1);
		expect(await reads('Between', game)).toMatch(/, and a skip\. Take a power\./);
		game.pause(); game.giveUp();
		expect(saved()).toBe(1);
		game.quit();
		expect(game.trains.skips).toBe(1);
	});
	test('one used at a camp is gone, even if the camp is', async () => {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, stations[at + 1]!.id, stations[at - 1]!.id], weapon: '', seen: [], quiet: false, skips: 2 }));
		const game = await open(NOON);
		await ride(game); await finish(game); await wait(0.5); game.getOff(); await wait(1.5);
		peek(game).skips = 2;
		await wait(1.2);
		game.trains.skip(); await wait(0.5); game.trains.skipTo(game.trains.skippable[0]!.trip);
		expect(saved()).toBe(1);
		const save = JSON.parse(kept.get('minor-delays.save')!);
		kept.set('minor-delays.save', JSON.stringify({ ...save, camp: { ...save.camp, weapon: 'gone' } }));
		expect((await open(NOON)).trains.skips).toBe(1);
	});
	test('nobody skips the night', async () => {
		// The last Bowdoin train has gone, and the next is in the morning.
		const game = await open('2026-12-29T05:40:00Z');
		await wait(1.5);
		expect(game.trains.board.some((r) => r.to === stations[0]!.name)).toBe(true);
		expect(game.trains.skippable.map((r) => r.to)).toEqual([stations.at(-1)!.name]);
	});
	test('with none left there\'s nothing to press', async () => {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: '', seen: [], quiet: false, skips: 0 }));
		const game = await open(NOON);
		await wait(1.5);
		expect(game).toMatchObject({ trains: { skips: 0, skippable: [] } });
		game.trains.skip();
		expect(game.screen).toBe('play');
	});
});

describe('station pages', () => {
	// One stop away, with nowhere to explore from it.
	const [side] = [1, -1].filter((d) => stations[at + d] && (beyondAt(fightContent, stations[at + d]!.id) ?? { lights: true }).lights) as [1 | -1], next = stations[at + side]!, { [next.id]: page } = lines.get(LINE)!.stations, toward = side > 0 ? stations.at(-1)! : stations[0]!;
	const saved = () => JSON.parse(kept.get('minor-delays.save') ?? '{}').read as string[] | undefined;
	/** Stands her by something she can use. */
	const by = async (game: Game, does: string) => { const { player, room } = peek(game).fight!, use = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x: use.x, y: use.y }); await wait(0.2); };
	test('are found on a lit platform and read there, never handed over', async () => {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: '', seen: [], quiet: false, skips: 3 }));
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => game.message === `${toward.name} train`), 900);
		stand(game);
		const key = onto(game);
		game.controls.key(key, true);
		await until(() => peek(game).fight!.kind === 'car', 30);
		game.controls.key(key, false);
		await finish(game);
		await wait(0.5);
		game.getOff();
		await goIn(game);
		peek(game).fight!.growth = [];
		await until(() => game.screen === 'lit', 15);
		const says = await reads('Between', game);
		for (const line of [page!.opened!, page!.note, ...page!.facts]) expect(says).not.toContain(line.replace(/’/g, '\''));
		await wait(0.5);
		game.resume();
		await wait(0.5);
		expect(game.near).toBe('');
		expect(saved() ?? []).toEqual([]);
		await by(game, 'read');
		expect(game.near).toBe('Read');
		game.use();
		expect(game.screen).toBe('read');
		const read = await reads('Reading', game);
		for (const line of [next.name, page!.opened!, page!.note, ...page!.facts]) expect(read).toContain(line);
		expect(saved()).toEqual([next.id]);
		game.house.putBack();
		expect(game.screen).toBe('play');
		game.use();
		expect(saved()).toEqual([next.id]);
	});
	test('stay on the shelf at home once they\'ve been read', async () => {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, next.id], built: UP, weapon: '', seen: [], quiet: false, read: [next.id, 'place-gone', 7] }));
		const game = await open(EVENING);
		game.begin();
		await by(game, 'books');
		expect(game.near).toBe('Books');
		game.use();
		expect(game.house.shelf.flatMap((l) => l.books.map((s) => s.id))).toEqual(stations.map((s) => s.id).filter((id) => id === HOME || id === next.id));
		game.house.open(next.id);
		expect(game.house.page).toMatchObject({ name: next.name, shelved: true });
		game.house.putBack();
		expect(game.screen).toBe('books');
		// Home's own is there too, before she's read it.
		game.house.open(HOME);
		expect(game.house.page).toMatchObject({ name: stations[at]!.name, shelved: true });
		game.house.browse();
		expect(game.house.shelf.flatMap((l) => l.books.map((s) => s.id))).toEqual(stations.map((s) => s.id).filter((id) => id === HOME || id === next.id));
	});
	test('the shelf at home has home\'s own book on it from the first night', async () => {
		const game = await open(EVENING);
		game.begin();
		game.house.browse();
		expect(game.house.shelf.flatMap((l) => l.books.map((s) => s.id))).toEqual([HOME]);
		expect(saved() ?? []).toEqual([]);
		game.house.open(HOME);
		expect(saved()).toEqual([HOME]);
		game.house.putBack();
		expect(game.screen).toBe('books');
	});

});

describe('what\'s in each tab', () => {
	const other = lines.get('Orange')!.line, shared = stations[at]!, ORANGE = roomFor(fightContent, other.id);
	const [hammer, hose, coil, gun] = ['track-hammer', 'fire-hose', 'third-rail-coil', 'rivet-gun'];
	const by = async (game: Game, does: string) => { const { player, room } = peek(game).fight!, use = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x: use.x, y: use.y }); await wait(0.2); };
	const have = (more: Partial<Save>) => kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, weapon: gun, owns: [], ...more }));
	/** What's under each tab, by the tab, and the tabs there are to press. */
	async function tabs(game: Game): Promise<{ row: string[]; under: Record<string, string> }> {
		const html = await page('Between', game), [, ...parts] = html.split(/<div class="panel[^"]*" id="[^"-]*-([^"]*)"/);
		const words = (s: string) => s.replace(/^[^>]*>/, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ').trim();
		return { row: [...html.matchAll(/role="tab" id="[^"-]*-tab-([^"]*)"/g)].map((m) => m[1]!), under: Object.fromEntries(Array.from({ length: parts.length / 2 }, (_, i) => [parts[i * 2]!, words(parts[i * 2 + 1]!)])) };
	}
	const atBench = async (more: Partial<Save>) => {
		have(more);
		const game = await open(EVENING);
		game.begin();
		await by(game, 'weapons');
		game.use();
		return game;
	};
	const bench = async (more: Partial<Save>) => tabs(await atBench(more));
	const names = (ids: string[], of: Record<string, { name: string }>, text: string) => ids.filter((id) => text.includes(of[id]!.name));
	const weapons = Object.keys(fightContent.weapons), tools = Object.keys(fightContent.tools), upgrades = Object.keys(fightContent.upgrades);
	const sold = (weapon: string) => upgrades.filter((id) => fightContent.upgrades[id]!.weapon === weapon);
	/** The row of weapons, and what's under it. */
	async function under(game: Game): Promise<{ tiles: string; arm: string; html: string }> {
		const html = await page('Between', game), words = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ').trim();
		const [tiles = '', arm = ''] = html.slice(html.indexOf('<div class="tiles'), html.indexOf('role="tabpanel"', html.indexOf('<div class="tiles'))).split(/<div class="chosen[^>]*>/);
		return { tiles: words(tiles), arm: words(arm), html: arm };
	}

	test('with only the rivet gun there are no tools, and no tabs', async () => {
		const game = await atBench({}), { row, under: { weapons: text, ...rest } } = await tabs(game);
		expect([row, rest]).toEqual([[], {}]);
		expect(names(weapons, fightContent.weapons, (await under(game)).tiles)).toEqual([coil, gun].sort());
		expect(text).toContain(fightContent.weapons[gun!]!.text);
	});
	test('weapons and tools are each under their own', async () => {
		const { row, under: panels } = await bench({ weapon: coil, tools: ['pry-bar', 'crew-key'], tool: 'crew-key', owns: [coil!, hammer!, hose!] });
		expect(row).toEqual(['weapons', 'tools']);
		expect(names(weapons, fightContent.weapons, panels.weapons!)).toEqual([...weapons].sort());
		expect(names(tools, fightContent.tools, panels.weapons!)).toEqual([]);
		expect(names(tools, fightContent.tools, panels.tools!)).toEqual(['crew-key', 'pry-bar']);
		expect(names(weapons, fightContent.weapons, panels.tools!)).toEqual([]);
	});
	test('under each weapon are what it does and its own upgrades, and the one she\'s carrying is up first', async () => {
		const game = await atBench({ weapon: coil, owns: [coil!, hammer!, hose!] });
		expect((await under(game)).arm).toContain(fightContent.weapons[coil!]!.text);
		for (const id of weapons) {
			game.house.eye(id);
			const { arm } = await under(game);
			expect(arm.startsWith(`${fightContent.weapons[id]!.name} ${fightContent.weapons[id]!.text}`), id).toBe(true);
			expect(names(upgrades, fightContent.upgrades, arm), id).toEqual(sold(id));
			expect(game.save.weapon).toBe(id);
		}
	});
	test('one she hasn\'t bought can be looked at, and that neither buys it nor takes it in hand', async () => {
		const game = await atBench({ purse: { cents: 2000, tickets: {} } }), kept0 = kept.get('minor-delays.save');
		game.settled = true;
		game.house.eye(coil!);
		const { arm, html } = await under(game);
		expect(arm).toContain(`${fightContent.weapons[coil!]!.name} ${fightContent.weapons[coil!]!.text} Buy $3.00`);
		expect(names(upgrades, fightContent.upgrades, arm)).toEqual(sold(coil!));
		// Its upgrades are there to look at, and pressing one buys nothing.
		expect(html.match(/aria-disabled="true"/g)).toHaveLength(sold(coil!).length);
		for (const id of sold(coil!)) game.house.buy(id);
		expect([game.save.weapon, game.house.hers(coil!), game.save.purse.cents, kept.get('minor-delays.save')]).toEqual([gun, false, 2000, kept0]);
		game.resume();
		game.use();
		expect((await under(game)).arm.startsWith(fightContent.weapons[gun!]!.name)).toBe(true);
		game.settled = true;
		game.house.eye(coil!);
		game.house.buy(coil!);
		expect([game.save.weapon, game.house.hers(coil!), game.save.purse.cents]).toEqual([coil, true, 1700]);
		expect((await under(game)).arm).not.toContain('Buy');
	});
	const shelf = async (more: Partial<Save>) => {
		have(more);
		const game = await open(EVENING);
		game.begin();
		await by(game, 'books');
		game.use();
		return game;
	};
	const books = (of: { id: string; name: string }[], read: string[]) => of.filter((s) => read.includes(s.id)).map((s) => s.name).join(' ');

	test('a line has a tab once it has pages, and there are none with one line', async () => {
		const game = await shelf({ read: [stations.at(-1)!.id] }), { row, under } = await tabs(game);
		expect(row).toEqual([]);
		expect(under).toEqual({ [LINE]: books(stations, [HOME, stations.at(-1)!.id]) });
	});
	test('the books are a line at a time, in the order the stations come, and home\'s is on both', async () => {
		const read = [other.stations.at(-1)!.id, stations.at(-1)!.id, other.stations[0]!.id, stations[0]!.id];
		const game = await shelf({ read, won: [ORANGE] }), { row, under } = await tabs(game);
		expect(row).toEqual([LINE, other.id]);
		expect(under).toEqual({ [LINE]: books(stations, [...read, shared.id]), [other.id]: books(other.stations, [...read, shared.id]) });
	});
	test('reading a page and putting it back leaves the same tab up', async () => {
		const game = await shelf({ read: [other.stations[0]!.id], won: [ORANGE] });
		expect(game.house.shelfOn).toBe(LINE);
		game.house.shelfOn = other.id;
		game.house.open(other.stations[0]!.id);
		game.house.putBack();
		expect([game.screen, game.house.shelfOn]).toEqual(['books', other.id]);
	});
});

describe('past stations that are lit', () => {
	const out = `${stations.at(-1)!.name} train`;
	/** Everything lit but the ends of the line, and a quiet car to walk onto. */
	async function sit(): Promise<Game> {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: stations.slice(1, -1).map((s) => s.id), weapon: '', seen: [], quiet: false, skips: 2 }));
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => game.message === out && game.trains.cars.some((c) => c.load === fightContent.shifts.loads.quiet!.name)), 1800);
		stand(game, game.trains.cars.findIndex((c) => c.load === fightContent.shifts.loads.quiet!.name));
		const key = onto(game);
		game.controls.key(key, true);
		await until(() => peek(game).fight!.kind === 'car', 30);
		game.controls.key(key, false);
		return game;
	}
	test('a quiet car goes by them, gives her a few powers, and carries on into the dark', async () => {
		feed = live();
		const game = await sit(), seen = new Set<string>();
		expect(game.safe).toBe(true);
		expect(game.near).toBe('Request stop');
		expect(game.hint).toBe('');
		await until(() => { if (game.title) seen.add(game.title.replace(/\. Car.*/, '')); return game.screen === 'choose'; }, 45);
		expect([...seen]).toEqual(stations.slice(at + 1, -1).map((s) => `Passing ${s.name}`));
		expect(await reads('Between', game)).toContain('On board');
		expect(game.found).not.toBe('');
		const powers = peek(game).more;
		expect(powers).toBe(Math.ceil((stations.length - 2 - at) / fightContent.shifts.passing));
		for (let i = 0; i < powers; i++) { await wait(0.5); expect(game.screen).toBe('choose'); game.choose(game.offers[0]!); }
		expect(game.screen).toBe('play');
		expect(game.safe).toBe(false);
		expect(game.near).toBe('');
		expect(game.title).toMatch(new RegExp(`^Next stop ${stations.at(-1)!.name}`));
	});
	test('asked to, it stops at the next one, where she can camp', async () => {
		feed = live();
		const game = await sit();
		await until(() => game.title.startsWith(`Passing ${stations[at + 2]!.name}`), 20);
		expect(await reads('Hud', game)).toContain('Request stop');
		game.use();
		expect(game.title).toContain(`Next stop ${stations[at + 2]!.name}`);
		expect(game.message).toBe('Stop requested');
		expect(game.near).toBe('');
		game.use();
		await until(() => game.screen === 'choose', 10);
		await wait(0.5);
		game.choose(game.offers[0]!);
		expect(game.screen).toBe('play');
		expect(peek(game)).toMatchObject({ train: null, fight: { kind: 'stop' }, at: { station: stations[at + 2]!.id } });
		expect(JSON.parse(kept.get('minor-delays.save')!).camp).toMatchObject({ at: { station: stations[at + 2]!.id } });
		expect(game.trains.onPlatform).toBe(true);
	});
	test.each([['with a skip', true], ['without one', false]])('what she finds is said on the platform when there\'s no power to go with it, %s', async (_, skip) => {
		feed = live();
		const game = await sit(), { skips } = game.content.shifts, { found } = skips;
		onTestFinished(() => { skips.found = found; });
		skips.found = skip ? 1 : 0;
		peek(game).skips = game.trains.skips = 0;
		game.use();
		await until(() => peek(game).fight!.kind === 'stop', 20);
		expect(peek(game).skips).toBe(skip ? 1 : 0);
		expect(game.screen).toBe('play');
		expect(peek(game).found.length).toBeGreaterThan(0);
		expect(game.news).toMatch(skip ? /, and a skip\.$/ : /[^p]\.$/);
		expect(await reads('Hud', game)).toContain(game.news);
		expect(game.trains.skips).toBe(peek(game).skips);
		await wait(5.5);
		expect(game.news).toBe('');
	});
	test('each car at a stop says how far it goes, if that isn\'t the next one', async () => {
		feed = live();
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, ...stations.slice(at + 2, at + 5).map((s) => s.id)], weapon: '', seen: [], quiet: false, skips: 3 }));
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => game.message === out), 900);
		stand(game);
		const key = onto(game);
		game.controls.key(key, true);
		await until(() => peek(game).fight!.kind === 'car', 30);
		game.controls.key(key, false);
		await finish(game);
		const packed = fightContent.shifts.loads.packed!.name;
		// A quiet one goes on past the last of the lights.
		const quiet = fightContent.shifts.loads.quiet!.name, to = (load: string) => (load === packed ? undefined : stations[at + (load === quiet ? 5 : 4)]!.name);
		for (const car of game.trains.cars) expect(car.to).toBe(to(car.load));
		const says = await reads('Between', game);
		for (const car of game.trains.cars) if (car.to) expect(says).toContain(`To ${car.to}`);
		// The next stop is only named if one of them makes it.
		game.trains.cars = game.trains.cars.map((car) => ({ ...car, to: stations[at + 5]!.name }));
		expect(await reads('Between', game)).not.toContain('Next stop');
		game.trains.cars = game.trains.cars.map(({ to: _, ...car }) => car);
		expect(await reads('Between', game)).toContain(`Next stop ${stations[at + 2]!.name}`);
	});
});

describe('out and back', () => {
	/** Out to the next station by train, and its nests burned out. */
	const goLight = async (game: Game, to?: string) => {
		await ride(game, 0, to); await finish(game); await wait(0.5); game.getOff(); await wait(0.5); await goIn(game);
		for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, x: peek(game).fight!.player.x + 40, y: peek(game).fight!.player.y });
		await until(() => { heal(game); return game.screen === 'lit'; }, 30);
	};
	const camp = () => JSON.parse(kept.get('minor-delays.save')!).camp;
	/** The timetable at a station, as the board there would list it. */
	const due = (station: number, hours = 3) => scheduled(lines.get(LINE)!.line, lines.get(LINE)!.timetable, station, Date.now(), Date.now() + hours * 36e5);
	/** The timetable as the feed would tell it, with names of its own. */
	const twin = (station: number) => () => ({ data: due(station, 1).flatMap((d) => [...d.stops].map(([to, when]) => ({ id: `${d.trip}-${to}`, attributes: { arrival_time: new Date(when).toISOString(), departure_time: new Date(when).toISOString(), direction_id: d.direction }, relationships: { trip: { data: { id: `live-${d.trip}` } }, stop: { data: { id: stations[to]!.id } } } }))) });
	/** Already lit next door, so getting off there is a rest straight away. */
	const near = (more = {}) => { const next = [at - 1, at + 1].filter((i) => stations[i]); kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, ...next.map((i) => stations[i]!.id)], weapon: '', seen: [], quiet: false, camp: null, ...more })); };
	const rest = async (game: Game, to?: string) => { await ride(game, 0, to); await finish(game); await wait(0.5); game.getOff(); await wait(1.5); expect(peek(game).fight!.kind).toBe('stop'); };
	test('the board there is that station\'s, at the real time, however long you were held on the way', async () => {
		near();
		const game = await open(NOON);
		await ride(game);
		game.pause();
		await wait(7 * 60);
		game.resume();
		await finish(game); await wait(0.5); game.getOff(); await wait(1.5);
		const where = along(game), left = game.trains.board.map((r) => r.trip), want = due(where).filter((d) => left.includes(d.trip));
		expect(where).not.toBe(at);
		expect(want).toHaveLength(3);
		game.trains.board.forEach((r, i) => { const away = (want[i]!.at - Date.now()) / 6e4; if (r.when.endsWith('min')) expect(Math.abs(parseInt(r.when) - away)).toBeLessThan(0.6); else expect(away).toBeLessThan(1); });
	});
	test('the train you got off doesn\'t pull in again under its other name', async () => {
		for (const [first, then] of [[twin(at), null], [null, twin(at)]]) {
			near();
			feed = first ?? null;
			const game = await open(NOON);
			await ride(game);
			const { direction, train } = peek(game), was = due(at).find((d) => d.trip === train!.trip.replace('live-', ''))!, there = was.stops.get(along(game) + (direction ? 1 : -1))!;
			expect(train!.trip.startsWith('live-')).toBe(!!first);
			feed = then ?? null;
			await finish(game);
			// Half a minute before it gets there itself, and with the feed's last answer long out of date.
			vi.setSystemTime(there - 3e4);
			await wait(1); game.getOff(); await wait(2);
			expect(game.feed).toBe(then ? 'live' : 'timetable');
			expect(game.trains.board.length).toBeGreaterThan(0);
			for (const r of game.trains.board) expect(r.trip.replace('live-', '')).not.toBe(was.trip);
		}
	});
	test('she can walk whenever she likes, and she\'s only told so when nothing\'s due that way for ten minutes', async () => {
		// Whenever the timetable has a hole that long, one way and not the other.
		let hole = 0;
		for (let t = Date.parse(NOON); t < Date.parse(NOON) + 13 * 36e5 && !hole; t += 1e4) {
			vi.setSystemTime(t);
			const [a, b] = ([0, 1] as const).map((way) => (due(at, 1).find((d) => d.direction === way)?.at ?? Infinity) - t).sort((a, b) => a - b) as [number, number];
			if (a > 210e3 && a < 9.5 * 6e4 && b > 10.2 * 6e4 && b < 12 * 6e4) hole = t;
		}
		expect(hole).toBeGreaterThan(0);
		const game = await open(new Date(hole).toISOString());
		await wait(1.5);
		expect(game.hint).toMatch(/tunnel/);
		expect(game.closed).toBe(false);
		const open_ = due(at).find((d) => d.direction === 1)!.at - Date.now() > 10 * 6e4 ? 'KeyD' : 'KeyA';
		await wait(3 * 60);
		expect(game.hint).not.toMatch(/tunnel/);
		const again = await open(new Date(hole).toISOString());
		await wait(1.5);
		front(again);
		again.controls.key(open_, true);
		await until(() => again.screen === 'walk', 15);
		// It says how long the train there would be.
		expect(again.walk!.when).toMatch(/^1[01] min$/);
		await wait(0.5);
		again.setOff();
		await until(() => again.title.startsWith('Walking to'), 2);
		again.controls.key(open_, false);
		// In the middle of the day there's a train every few minutes, and she can still go either way.
		for (const key of ['KeyA', 'KeyD']) {
			const noon = await open(NOON);
			await wait(1.5);
			expect(noon.hint).not.toMatch(/tunnel/);
			front(noon);
			noon.controls.key(key, true);
			await until(() => noon.screen === 'walk', 15);
			expect(noon.walk!.when).toMatch(/^([1-9] min|Arriving)$/);
			noon.controls.key(key, false);
			vi.clearAllTimers();
		}
	});
	const [NEAR, MID, FAR] = ['place-aqucl', 'place-mvbcl', 'place-aport'], POSTED = 'An escalator is occupied.';
	test.each<[string, string[], string, string?]>([
		[HOME, [HOME], ''], [HOME, [FAR], ''], [HOME, [NEAR], NEAR], [HOME, [], LINE], [MID, [FAR], FAR], [FAR, [], LINE],
		// It's back at a lit station, even with somewhere below.
		[FAR, [FAR], FAR, POSTED], [NEAR, [NEAR], NEAR, POSTED],
		// The nearest, whichever the MBTA lists first.
		[MID, ['place-wondl', FAR], FAR], [FAR, ['place-wondl', HOME], '']
	])('the sign warns about trouble on the whole line or a stop away: at %s, about %j', async (at, about, says, words = `${fightContent.shifts.alerts.live!.name}.`) => {
		const data = (about.length ? about : ['']).map((stop, i) => ({ id: `${i}`, attributes: { cause: 'MAINTENANCE', effect: 'ESCALATOR_CLOSURE', header: 'An escalator is unavailable.', lifecycle: 'NEW', description: null, informed_entity: [{ route: LINE, ...(stop && { stop }) }] } }));
		feed = (url) => (url.includes('/alerts') ? { data } : live()(url));
		const game = await open(EVENING);
		if (at !== HOME) game.test.visit(at, []);
		await wait(3);
		expect(game.alerts.warning).toBe(says && `${says === LINE ? lines.get(LINE)!.line.name : stations.find((x) => x.id === says)!.name}. ${words}`);
	});
	test('alerts are looked up there too, and go when the MBTA takes them down', async () => {
		near();
		const alert = { id: '1', attributes: { cause: 'POWER_PROBLEM', effect: 'DELAY', header: 'Delays of about 10 minutes due to a power problem.', description: null, informed_entity: [{ route: LINE, stop: 'place-aport' }] } };
		let posted: object[] = [];
		feed = (url) => (url.includes('/alerts') ? { data: posted } : twin(at)());
		const game = await open(NOON);
		await rest(game);
		posted = [alert];
		await wait(70);
		expect([game.alerts.list, peek(game).alerts]).toMatchObject([[{}], [{}]]);
		posted = [];
		await wait(70);
		expect([game.alerts.list, peek(game).alerts]).toEqual([[], []]);
	});
	test('closing the game while the lights are coming on loses nothing', async () => {
		const game = await open(EVENING);
		await ride(game); await finish(game); await wait(0.5); game.getOff(); await wait(0.5); await goIn(game);
		for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, x: peek(game).fight!.player.x + 40, y: peek(game).fight!.player.y });
		await until(() => { heal(game); return game.lit.length > 1; }, 30);
		expect(game.screen).toBe('play');
		const again = await open(EVENING);
		expect(peek(again)).toMatchObject({ at: peek(game).at, cleared: [peek(game).at.station] });
	});
	test('it only promises the tent if the tent will be there', async () => {
		expect((await open(NOON)).kept).toBe(true);
		blocked = true;
		const game = await open(NOON);
		game.hush();
		expect(game.kept).toBe(false);
	});
	test('a train hours off is given by the clock', async () => {
		const game = await open('2026-12-29T05:40:00Z');
		await wait(1.5);
		for (const r of game.trains.board) expect(r.when).toMatch(/^([1-5]?\d (min|sec)|60 min|\d+:\d\d AM|Arriving|Boarding)$/);
		expect(game.trains.board.some((r) => r.when.endsWith('AM'))).toBe(true);
	});
	test('lighting a station leaves you on its platform, with a board of its own', async () => {
		feed = live();
		const game = await open(EVENING);
		await goLight(game);
		const { here } = game;
		expect(game.lit).toHaveLength(2);
		game.resume();
		await wait(1.5);
		await pass(game, 'up');
		expect(game).toMatchObject({ screen: 'play', safe: true, away: true });
		expect(peek(game).fight!.kind).toBe('stop');
		expect(game.trains.board.length).toBeGreaterThan(0);
		expect(here).not.toBe(game.homeName);
		// A skip works out here too, and the camp knows it's gone.
		peek(game).skips = 2;
		await wait(1.2);
		game.trains.skip(); await wait(0.5); game.trains.skipTo(game.trains.skippable[0]!.trip);
		expect(game.trains.skips).toBe(1);
		expect(camp().skips).toBe(1);
	});
	test('closing the game there and opening it again puts you back', async () => {
		const game = await open(EVENING);
		await goLight(game);
		const { at: where, powers, health } = structuredClone(peek(game));
		expect(camp()).toMatchObject({ at: where, health });
		const again = await open('2026-12-31T17:00:00Z');
		expect(again).toMatchObject({ screen: 'play', safe: true, away: true });
		expect(peek(again)).toMatchObject({ at: where, powers, health });
		again.pause(); again.giveUp();
		expect(again).toMatchObject({ screen: 'end', ended: { home: false } });
		expect(camp()).toBeNull();
		again.quit();
		expect(again).toMatchObject({ away: false, safe: true });
		expect(camp()).toBeNull();
	});
	test('getting off at home ends it, and the camp with it', async () => {
		const game = await open(EVENING);
		await goLight(game);
		const run = peek(game), home = at, out = along(game) > home;
		game.resume();
		await wait(1.5);
		await pass(game, 'up');
		await until(() => game.message === `${stations.at(out ? 0 : -1)!.name} train`, 1500);
		stand(game);
		const key = onto(game);
		game.controls.key(key, true);
		await until(() => game.title.startsWith('Next stop'), 20);
		game.controls.key(key, false);
		Object.assign(run.fight!, { growth: [], nextWave: 1e6, jolt: null, left: 0.1 });
		// It's been here before, so there's nothing to choose.
		await until(() => game.screen === 'fork', 15);
		expect(game.hereHome).toBe(true);
		// It says it's home, and what getting off is worth.
		const [first] = game.pockets;
		expect(first).toBeTruthy();
		expect(await reads('Between', game)).toMatch(new RegExp(`^ ?${stations[home]!.name} Home `));
		expect(await reads('Between', game)).toContain(`you keep it all: ${first}`);
		expect(await reads('Between', game)).toContain('Get off, home');
		// She hasn't found the kettle yet.
		expect(await reads('Between', game)).toContain('The lights are on.');
		run.has.push('kettle'); game.save.has.push('kettle');
		await wait(1.2);
		expect(await reads('Between', game)).toContain('The kettle\'s on.');
		await wait(0.5);
		game.getOff();
		expect(game).toMatchObject({ screen: 'end', ended: { home: true, cleared: [stations[home + (out ? 1 : -1)]!.name] } });
		expect(camp()).toBeNull();
		// One stop, so one thing to bring home.
		expect(game.ended).toMatchObject({ kept: { length: 1 }, lost: false });
		const { purse } = JSON.parse(kept.get('minor-delays.save')!);
		expect(purse).not.toEqual({ cents: 0, tickets: {} });
		expect(game.ended.kept[0]).toContain(purse.cents ? game.house.cash : `Zone ${game.house.tickets[0]![0]} ticket`);
	}, 20e3);
	test('what a train carries is on the board, and it\'s the same train to the feed and to the timetable', async () => {
		const carries = async (live: typeof feed) => {
			feed = live;
			const game = await open(NOON);
			await wait(1.5);
			expect(game.feed).toBe(live ? 'live' : 'timetable');
			return Object.fromEntries(game.trains.board.map((r) => [r.trip.replace('live-', ''), r.cargo]));
		};
		vi.setSystemTime(new Date(NOON));
		const want = Object.fromEntries(due(at, 1).map((d) => [d.trip, fightContent.finds[cargo(fightContent, d.service)]!.board]));
		// The feed gives them other names, and says when each was due.
		const planned = () => {
			const answer = twin(at)();
			return { data: answer.data.map((d) => ({ ...d, relationships: { ...d.relationships, schedule: { data: { id: d.id } } } })), included: answer.data.map(({ id, attributes }) => ({ id, attributes })) };
		};
		const [a, b] = [await carries(null), await carries(planned)];
		expect(new Set(Object.values(a)).size).toBe(2);
		expect(want).toMatchObject(a);
		expect(b).toEqual(a);
		expect(await reads('Hud', await open(NOON))).toContain(Object.values(a)[0]);
	});
	test.each(['zone', 'cents'])('you\'re told what you found, what\'s on you and what you have, and home adds it all up once: %s', async (kind) => {
		near({ purse: { cents: 100, tickets: { 3: 2 } } });
		const game = await open(NOON), services = new Map(due(at).map((d) => [d.trip, d.service]));
		await ride(game);
		// It has what the board said it had.
		expect(peek(game).train!.service).toBe(services.get(peek(game).train!.trip));
		// Whatever it was, now it's a full one with tickets, or with cards.
		const all = Array.from({ length: 200 }, (_, i) => `t${i}`);
		Object.assign(peek(game).train!, { load: 'packed', service: all.find((s) => fightContent.finds[cargo(fightContent, s)]!.worth.do === kind)! });
		const fight = peek(game).fight!;
		heal(game);
		Object.assign(fight, { growth: [], nextWave: 1e6, jolt: null, left: 0.1 });
		await until(() => game.screen === 'choose', 15);
		const got = [...peek(game).found], cards = got.filter((g) => fightContent.finds[g.find]!.worth.do === 'cents'), sum = cards.reduce((n, g) => n + g.worth, 0), zones = got.flatMap((g) => { const { worth } = fightContent.finds[g.find]!; return worth.do === 'zone' ? [worth.zones[g.worth]!] : []; });
		expect([zones.length, cards.length]).toEqual(kind === 'zone' ? [1, 2] : [0, 3]);
		expect(got).toHaveLength(fightContent.shifts.loads[peek(game).train!.load]!.finds);
		const said = await reads('Between', game);
		expect(said).toContain(`${zones.map((z) => `A Zone ${z} ticket and `).join('')}${cards.length} fare cards with ${money(sum)} on them`);
		for (let i = 0; i < 6 && game.screen === 'choose'; i++) { await wait(0.5); game.choose(game.offers[0]!); }
		// The next cars say what's in them, and it's what she'd get.
		const name = (load: string) => Object.values(fightContent.shifts.loads).find((l) => l.name === load)!.finds, says = kind === 'zone' ? ['1 ticket', '1 ticket and 1 card', '1 ticket and 2 cards'] : ['1 card', '2 cards', '3 cards'];
		expect(game.trains.cars.length).toBeGreaterThan(0);
		for (const car of game.trains.cars) expect(car.finds).toBe(says[name(car.load) - 1]);
		expect(await reads('Between', game)).toMatch(new RegExp(`On you: .*${zones.length ? `Zone ${zones[0]} ticket` : money(sum).replace('$', '\\$')}`));
		await wait(0.5);
		game.getOff();
		await wait(1);
		// Home the short way.
		Object.assign(peek(game), { at: { ...peek(game).at, station: HOME }, phase: 'fork' });
		game.getOff();
		const purse = () => JSON.parse(kept.get('minor-delays.save')!).purse, after = purse();
		expect(after).toEqual({ cents: 100 + sum, tickets: zones.reduce<Record<string, number>>((t, z) => ({ ...t, [z]: (t[z] ?? 0) + 1 }), { 3: 2 }) });
		// A second tap, or anything else that ends it again, isn't paid.
		game.getOff(); game.giveUp();
		expect(purse()).toEqual(after);
		game.quit();
		await wait(1);
		const { cents, tickets } = after;
		game.screen = 'weapons';
		expect(await reads('Between', game)).toContain(`Workbench ${money(cents)} Back`);
		game.screen = 'machine';
		for (const [zone, n] of Object.entries<number>(tickets)) expect(await page('Between', game)).toContain(`aria-label="${n} ticket${n > 1 ? 's' : ''}, zone ${zone}"`);
	});
	test('what she picks up is kept, with what she had before, once she gets home', async () => {
		const had = Object.keys(fightContent.keeps).find((k) => fightContent.keeps[k]!.at && !stations.some((s, i) => Math.abs(i - at) === 1 && s.id === fightContent.keeps[k]!.at))!, saved = () => JSON.parse(kept.get('minor-delays.save')!) as { has: string[]; camp: { carrying: string[] } | null };
		near({ has: [had] });
		let game = await open(NOON);
		// The way with nowhere to explore, so it's right there, or in the room its nests were in.
		await rest(game, beyondAt(fightContent, stations[at + 1]!.id) ? stations[0]!.name : stations.at(-1)!.name);
		await pass(game, 'down');
		const [id, keep] = Object.entries(fightContent.keeps).find(([, k]) => k.at === peek(game).at.station)!;
		const spot = game.content.rooms[peek(game).fight!.room]!.uses!.find((u) => u.does === 'take')!;
		Object.assign(peek(game).fight!.player, { x: spot.x, y: spot.y });
		await wait(0.2);
		game.use();
		expect(peek(game).carrying).toEqual([id]);
		// The game's closed on the platform, before anything else happens.
		expect(saved()).toMatchObject({ has: [had], camp: { carrying: [id] } });
		game = await open(NOON);
		expect(peek(game).carrying).toEqual([id]);
		Object.assign(peek(game), { at: { ...peek(game).at, station: HOME }, phase: 'fork' });
		game.getOff();
		expect(game.ended.kept).toContain(keep.name);
		expect(saved()).toMatchObject({ has: [had, id], camp: null });
		game.quit();
		expect([...game.run!.has]).toEqual([had, id]);
	});
	describe('the card says there are things left lying about', () => {
		const LEFT = 'Somebody left things here.', [back, on] = [stations[0]!.name, stations.at(-1)!.name], known = () => (JSON.parse(kept.get('minor-delays.save')!) as Save).seen.includes('left');
		const says = async (game: Game) => (await reads('Between', game)).includes(LEFT), again = async (game: Game) => { game.settled = true; game.resume(); await wait(0.5); game.giveUp(); game.settled = true; game.quit(); await wait(1.5); };
		test('the first time she lights a station that has some, and never again', async () => {
			kept.clear();
			let game = await open(NOON);
			// There's nothing to find at home, so that one doesn't say it and doesn't count.
			const spot = game.content.rooms[game.run!.fight!.room]!.uses![0]!;
			game.run!.fight!.growth = [];
			Object.assign(game.run!.fight!.player, { x: spot.x, y: spot.y + 6 });
			await wait(0.2);
			game.use();
			await until(() => game.screen === 'lit', 6);
			expect([await says(game), known()]).toEqual([false, false]);
			game.settled = true; game.resume();
			await goLight(game, on);
			expect([await says(game), known()]).toEqual([true, true]);
			await again(game);
			game = await open(NOON);
			await goLight(game, back);
			expect([game.here, await says(game)]).toEqual([stations[at - 1]!.name, false]);
		});
		test('not where there\'s nothing left, and then where there is', async () => {
			const game = await open(NOON, { keeps: Object.fromEntries(Object.entries(fightContent.keeps).filter(([, k]) => k.at !== stations[at + 1]!.id)) });
			await goLight(game, on);
			expect([await says(game), known()]).toEqual([false, false]);
			await again(game);
			await goLight(game, back);
			expect([await says(game), known()]).toEqual([true, true]);
		});
		test('not to somebody who\'s found something already, but the cat doesn\'t count', async () => {
			const [cat] = Object.entries(fightContent.keeps).find(([, k]) => k.rides)!, [found] = Object.entries(fightContent.keeps).find(([, k]) => k.at === stations.at(-1)!.id)!;
			for (const [has, told] of [[[found], false], [[cat], true]] as const) {
				kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, has }));
				const game = await open(NOON);
				await goLight(game, on);
				expect(await says(game), has[0]).toBe(told);
			}
		});
	});
	test('the cat comes home with her after three different days in its car', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, saved = () => JSON.parse(kept.get('minor-delays.save')!) as { met: Record<string, string[]>; has: string[] };
		// Every train is the same two cars, so it's in one of the two at the platform.
		const trains = () => { const names = [...new Set(due(at, 1).map((d) => `live-${d.trip}`))]; return names.map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; v.attributes.carriages.length = 2; return v; }); };
		const days = ['2026-12-21', '2026-12-22'];
		for (const [met, home] of [[[], false], [days, true]] as const) {
			near({ met: { cat: met } });
			feed = (url) => withCars(trains(), twin(at))(url);
			const game = await open(NOON), seen: number[] = [];
			await wait(1.5);
			hurry(game);
			await until(tend(game, () => game.message.endsWith(' train')), 120);
			const cars = some.attributes.carriages.slice(0, 2).map((c) => c.label), its = aboard('cat', dayOut(Date.now(), lines.get(LINE)!.line.timezone), { service: 'x', cars }, cars)!;
			stand(game, game.trains.cars.findIndex((c) => c.name === `Car ${cars[its]}`));
			const key = onto(game);
			game.controls.key(key, true);
			await until(tend(game, () => game.title.startsWith('Next stop')), 15);
			game.controls.key(key, false);
			seen.push(saved().met.cat!.length);
			const portrait = vi.spyOn((await import('../src/drawing/scene.ts')).Scene.prototype, 'portrait');
			await finish(game);
			await wait(0.5);
			// It's still at its window on the button for its car.
			expect(portrait.mock.calls.map(([who]) => who.riders)).toContainEqual([{ id: 'cat', at: its }]);
			game.getOff();
			await wait(1);
			Object.assign(peek(game), { at: { ...peek(game).at, station: HOME }, phase: 'fork' });
			game.getOff();
			expect(seen).toEqual([met.length + 1]);
			expect(game.ended.home).toBe(true);
			expect([saved().has.includes('cat'), game.ended.kept.includes('the cat')]).toEqual([home, home]);
			game.quit();
		}
	});
	test('getting off where the lights are already on is a camp too', async () => {
		near();
		const game = await open(NOON);
		await rest(game);
		const { at: where, powers } = structuredClone(peek(game));
		expect(camp()).toMatchObject({ at: where, powers, cleared: [] });
		expect(peek(await open(NOON))).toMatchObject({ at: where, powers });
	});
	test('a damaged camp opens the game at home, and so does one from before there were platforms', async () => {
		const there = stations[at + 1]!.id, old = { version: 1, seed: 3, ids: 1, weapon: 'rivet-gun', powers: {}, health: 5, full: 5, line: LINE, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: 1, log: {}, cleared: [], at: there, home: HOME, been: [HOME, there] };
		for (const camp of [{}, { version: 2, at: 'nowhere' }, 7, old, { version: 2, at: { line: LINE, station: there, platform: 'both' }, home: HOME, been: null }]) {
			kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, there], weapon: '', seen: [], quiet: false, camp }));
			const game = await open(NOON);
			expect(game).toMatchObject({ screen: 'play', safe: true, away: false });
			expect(game.lit).toHaveLength(2);
		}
	});
});

describe('real alerts', () => {
	type Raw = (typeof outages.data)[number];
	/** A real morning: two new outages at the far end, one beside two old ones at home, and an old one at a station that's dark. And a delay from the day before. */
	const delay = { ...alerts.data.find((a) => a.attributes.effect === 'DELAY')! } as unknown as Raw, all = [...(outages.data as Raw[]), delay], one = (id: string) => all.find((a) => a.id === id)!;
	const FAR = 'place-wondl', LIFT = '1053243', OTHER = '1053215', OLD = '1001820', WHOLE = delay.id, ids = stations.map((s) => s.id), end = ids.indexOf(FAR), way = end > at ? -1 : 0;
	/** What the MBTA has posted. */
	let posted: Raw[];
	beforeEach(() => { posted = all; feed = (url) => (url.includes('/alerts') ? { data: posted } : live()(url)); saved(); });
	/** Lit from home as far as the elevators that are out. */
	const lit = ids.slice(Math.min(at, end), Math.max(at, end) + 1), saved = (more: object = {}) => kept.set('minor-delays.save', JSON.stringify({ version: 2, lit, quiet: true, ...more }));
	const save = (): Save => JSON.parse(kept.get('minor-delays.save')!);
	/** Another alert like one of the recorded ones. */
	const like = (id: string, { id: other, stop, ...more }: { id: string; stop?: string; header?: string; lifecycle?: string }): Raw => { const a = one(id); return { id: other, attributes: { ...a.attributes, ...more, ...(stop && { informed_entity: [{ route: LINE, stop }] }) } } as Raw; };
	/** On the platform at a lit station, as if she'd ridden there. */
	const there = async (station = FAR) => { const game = await open(EVENING); game.test.visit(station, []); game.save.lit = [...lit]; await wait(5); heard(game); await wait(0.5); return game; };
	const win = async (game: Game) => { const fight = peek(game).fight!; for (const e of fight.growth) Object.assign(e, { health: 0.01, x: fight.player.x + 40, y: fight.player.y }); await until(() => { heal(game); return peek(game).fight!.kind === 'stop'; }, 30); };
	/** Goes for it, and wins. */
	const clear = async (game: Game) => {
		const { back, player } = peek(game).fight!;
		Object.assign(player, { x: back!.x + 30, y: back!.y + 8 });
		await wait(0.2);
		expect(game.near).toBe('Clear it');
		game.use();
		await wait(0.3);
		expect([peek(game).fight!.kind, game.title]).toEqual(['station', 'Nest']);
		await win(game);
	};
	const booth = (game: Game) => reads('NoticeBooth', game);
	/** Walks up and down. */
	const pace = async (game: Game, times = 50) => { for (let i = 0; i < times; i++) { const key = i % 2 ? 'KeyA' : 'KeyD'; game.controls.key(key, true); await wait(1.5); game.controls.key(key, false); } };
	/** Opens the game and waits a while. Says whether there was a notice. */
	const opens = async () => { const game = await open(EVENING); await wait(20); const was = game.screen; heard(game); return { game, was }; };

	test('she hears what\'s new once she\'s standing still on a lit platform', async () => {
		posted = [];
		const game = await open(EVENING);
		posted = all;
		await pace(game);
		expect([game.screen, game.alerts.posted.length]).toEqual(['play', 3]);
		await until(() => game.screen === 'notice', 5);
		// The station and the line, and one visit does for the other one there.
		const said = await booth(game);
		expect(said).toContain('Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to nesting.');
		expect(said).not.toContain('703');
		expect(said).toContain('Delays of about 10 minutes due to a growth between Airport and Aquarium.');
		expect(said).toContain('1 more on the map.');
		expect(said).toMatch(/\$\d+\.\d\d/);
		// The game's held while she listens.
		const before = peek(game).fight!.time;
		await wait(5);
		expect(peek(game).fight!.time).toBe(before);
		heard(game);
		await wait(20);
		expect(game.screen).toBe('play');
	});
	test('there\'s somebody reading it out only once the booth\'s up at home, and until then it\'s the loudspeaker', async () => {
		const needs = pieces(fightContent).map((b) => b.id), seen = async (built: string[], where?: string) => {
			saved({ built });
			const game = await open(EVENING);
			if (where) game.test.visit(where, []);
			await until(() => game.screen === 'notice', 10);
			const html = await page('NoticeBooth', game);
			expect(/class="speaker/.test(html)).toBe(!/class="window/.test(html));
			heard(game);
			game.hush();
			return html.includes('class="window');
		};
		expect(needs).toContain('booth');
		expect(await seen([])).toBe(false);
		expect(await seen(needs.filter((id) => id !== 'booth'))).toBe(false);
		expect(await seen(['booth'])).toBe(true);
		// She hears the same voice out on the line.
		expect(await seen([], FAR)).toBe(false);
		expect(await seen(['booth'], FAR)).toBe(true);
	});
	test('on her first night nobody says a thing in the dark, or until she\'s had a look round with the lights on', async () => {
		saved({ lit: [], built: [] });
		const game = await open(EVENING);
		for (let i = 0; i < 10; i++) { heal(game); await wait(1); expect(game.screen).toBe('play'); }
		await takeBack(game);
		await wait(30);
		expect([game.screen, game.alerts.posted.map((p) => [p.station, p.pays])]).toEqual(['play', [[null, null]]]);
		// Away from the switch, and not off the end into the tunnel.
		game.controls.key('KeyA', true);
		await wait(1);
		game.controls.key('KeyA', false);
		await until(() => game.screen === 'notice', 60);
		expect(game.alerts.fresh).toMatchObject({ rows: [{ station: null }], more: 0, kept: false });
	});
	test('one that comes while she\'s hammering waits until it\'s up and she\'s seen it', async () => {
		const piece = pieces(fightContent).find((b) => b.id === 'booth')!;
		posted = [];
		saved({ built: [], owns: [], purse: { cents: piece.price!.cents!, tickets: {} } });
		const game = await open(EVENING);
		posted = all;
		await pace(game);
		expect([game.screen, game.alerts.posted.length]).toEqual(['play', 3]);
		Object.assign(peek(game).fight!.player, { x: piece.x, y: piece.y, still: 0 });
		await wait(0.2);
		expect(game.near).toBe('Build');
		game.use();
		for (let up = 0; up < 0.75;) { expect(game.screen).toBe('play'); await wait(0.05); if (!peek(game).fight!.raising) up += 0.05; }
		expect(peek(game).built).toEqual([piece.id]);
		// It's the booth that's just gone up, so whoever moves in is the one to say it.
		await until(() => game.screen === 'notice', 60);
		expect(game.alerts.fresh.kept).toBe(true);
	});
	test('one that comes while the switchboard\'s out waits until it\'s put away and her train\'s been', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		kept.set('minor-delays.save.try', kept.get('minor-delays.save')!);
		posted = [];
		const game = await open(EVENING);
		await until(() => game.switchboard.switchable, 300);
		game.switchboard.takeOut(); game.switchboard.awaits(game.switchboard.awaited[0]!.service);
		posted = all;
		let heardIt = false;
		await until(() => { if (game.alerts.posted.length) heardIt = true; return game.screen !== 'switchboard'; }, 600);
		expect([heardIt, game.screen]).toEqual([true, 'play']);
		// Her train's nearly in. It isn't held up, or talked over.
		await until(() => { expect(game.screen).toBe('play'); return game.message.endsWith(' train'); }, 15);
		await until(() => game.screen === 'notice', 60);
		heard(game);
	});
	test.each([['top', false], ['bottom', true]])('one that comes with a train in along the %s waits until it\'s gone', async (_, right) => {
		posted = [];
		const game = await open(EVENING), here = () => game.trains.board.filter((r) => r.here);
		posted = all;
		await pace(game);
		// She only stands still once there's one in, at that edge and not the other.
		for (let i = 0; i < 4000 && !(here().length === 1 && here()[0]!.right === right && here()[0]!.when === 'Boarding'); i++) { const key = i % 2 ? 'KeyA' : 'KeyD'; game.controls.key(key, true); await wait(0.25); game.controls.key(key, false); }
		expect([game.alerts.posted.length, here().map((r) => r.right)]).toEqual([3, [right]]);
		for (let i = 0; i < 400 && here()[0]?.when === 'Boarding'; i++) { expect(game.screen).toBe('play'); await wait(0.25); }
		// It's still on its way out.
		await wait(1.5);
		expect(game.screen).toBe('play');
		await until(() => game.screen === 'notice', 60);
	});
	test('before the map room\'s up, the sheet\'s on the paper map', async () => {
		saved({ built: [] });
		const game = await open(EVENING);
		await until(() => game.screen === 'notice', 10);
		heard(game);
		await goTo(game, 'map');
		expect(game.near).toBe('Map');
		game.use();
		expect([game.screen, game.alerts.posted.length]).toEqual(['map', 3]);
	});
	test('opening the game three times with the same alerts up is one notice', async () => {
		const first = await open(EVENING);
		await until(() => first.screen === 'notice', 5);
		// Even if she shuts the game before she's closed it.
		for (let i = 0; i < 2; i++) { const { game, was } = await opens(); expect([was, game.alerts.posted.length]).toEqual(['play', 3]); }
	});
	test('only what\'s new since she last opened it is read out', async () => {
		saved({ alerts: { told: [LIFT, OTHER, WHOLE], fixed: [] } });
		posted = [...all, like(LIFT, { id: '2000000', stop: 'place-aport' })];
		const { game, was } = await opens();
		expect(was).toBe('notice');
		expect(game.alerts.fresh).toMatchObject({ rows: [{ station: 'Airport' }], more: 0 });
		expect(game.alerts.posted).toHaveLength(4);
	});
	test('an old outage does nothing, anywhere', async () => {
		posted = all.filter((a) => a.attributes.lifecycle === 'ONGOING');
		expect(posted.length).toBeGreaterThan(2);
		posted.push(like(OLD, { id: 'old', stop: FAR }), like(OLD, { id: 'dark', stop: 'place-aqucl' }));
		saved({ lit: [HOME, FAR] });
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		expect([FAR, 'place-aqucl', 'place-bomnl'].map((id) => game.alerts.card(id))).toEqual([null, null, null]);
		expect(peek(game).alerts).toEqual([]);
		game.test.visit(FAR, []);
		await wait(5);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('one that\'s new when she sets off is still there after it\'s old, and isn\'t when the game\'s next opened', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = posted.map((a) => ({ ...a, attributes: { ...a.attributes, lifecycle: 'ONGOING' } }) as Raw);
		await finish(game);
		const { station } = peek(game).at;
		expect([station !== FAR, game.lit.includes(station)]).toEqual([true, true]);
		game.getOff();
		asked = [];
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect(asked).toContain('alerts');
		expect(game.alerts.list.map((a) => a.id)).toEqual([WHOLE, LIFT, OTHER]);
		expect((await open(EVENING)).alerts.list.map((a) => a.id)).toEqual([WHOLE]);
	});
	test('only stations that are lit, and never home', async () => {
		const about = (game: Game) => game.alerts.posted.map((p) => p.station);
		expect(about(await open(EVENING))).toEqual(['Wonderland', 'Wonderland', null]);
		saved({ lit: [HOME] });
		const alone = await open(EVENING);
		expect(about(alone)).toEqual([null]);
		expect(alone.alerts.list.flatMap((a) => a.stations)).not.toContain(at);
		posted = all.filter((a) => a.id !== WHOLE);
		const { game, was } = await opens();
		expect([was, game.alerts.posted]).toEqual(['play', []]);
	});
	test('with nothing posted, the game just opens', async () => {
		posted = [];
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		game.test.visit(FAR, []);
		await wait(3);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('clearing it out pays once for all of it, keeps the station, and never says the elevator\'s mended', async () => {
		const game = await there(), { pays } = game.alerts.posted[0]!;
		expect(game.alerts.posted.map((p) => [p.station, p.pays])).toEqual([['Wonderland', pays], ['Wonderland', null], [null, null]]);
		expect(peek(game).fight!.back).toMatchObject({ thing: 'elevator' });
		expect(game.alerts.warning).toBe('Wonderland. Elevator 711 is unavailable due to nesting.');
		await clear(game);
		const { found } = peek(game);
		expect(found.map((x) => money(x.worth))).toEqual([pays]);
		expect(game.message).toBe('The lights are steady');
		expect(peek(game)).toMatchObject({ cleared: [], log: { fixed: [FAR] }, fight: { back: null } });
		expect(save()).toMatchObject({ lit, alerts: { fixed: [`${LIFT} ${FAR}`, `${OTHER} ${FAR}`] }, camp: { found } });
		expect(game.alerts.posted.map((p) => p.id)).toEqual([WHOLE]);
		await wait(70);
		expect(peek(game).fight!.back).toBeNull();
		// Closed and opened again, it's still sorted out, and she still has the pay.
		const again = await open(EVENING);
		await wait(3);
		expect(peek(again)).toMatchObject({ found, fight: { back: null } });
	});
	test('one that comes back with the same id stays sorted out, and a new one doesn\'t', async () => {
		const game = await there();
		await clear(game);
		posted = all.filter((a) => a.id !== LIFT && a.id !== OTHER);
		await wait(130);
		posted = all;
		await wait(130);
		expect(game.alerts.list.map((a) => a.id)).toEqual([WHOLE]);
		expect(peek(game).fight!.back).toBeNull();
		posted = [...all, like(LIFT, { id: '2000000' })];
		await wait(130);
		expect(peek(game).fight!.back).toMatchObject({ thing: 'elevator' });
		await until(() => game.screen === 'notice', 5);
		expect(game.alerts.fresh.rows).toMatchObject([{ id: `2000000 ${FAR}`, pays: expect.stringMatching(/^\$/) }]);
	});
	test('if it\'s taken down after she sets off, it\'s still there when she arrives, and pays', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = [];
		await finish(game);
		game.getOff();
		asked = [];
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect(asked).toContain('alerts');
		expect(game.alerts.list.map((a) => a.id)).toEqual([LIFT, OTHER]);
		feed = null;
		await ride(game, 0, stations.at(way)!.name);
		for (let i = 0; i < 14; i++) { await finish(game); if (along(game) === end) break; game.onward(); await wait(0.5); }
		expect([along(game), game.hereAlert]).toEqual([end, 'Elevator 711 is unavailable due to nesting.']);
		// It's the last stop, so she has to get off. She doesn't have to fight.
		const buttons = await reads('Between', game);
		expect(buttons).toContain('Last stop. ');
		expect(buttons).not.toContain('fight');
		game.getOff();
		await wait(1);
		expect(peek(game).fight).toMatchObject({ kind: 'stop', back: { thing: 'elevator' } });
		const before = peek(game).found.length;
		await clear(game);
		expect(peek(game).found.length).toBe(before + 1);
		expect(save().alerts.fixed.toSorted()).toEqual([`${OTHER} ${FAR}`, `${LIFT} ${FAR}`]);
	});
	test('if it turns out to be about somebody while she\'s on her way, it\'s gone, and there was never anything to clear', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = [like(LIFT, { id: LIFT, header: 'Wonderland Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to a medical emergency.' }), { ...like(OTHER, { id: OTHER }), attributes: { ...like(OTHER, { id: OTHER }).attributes, cause: 'POLICE_ACTIVITY' } } as Raw];
		await finish(game);
		game.getOff();
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect([game.alerts.list, game.alerts.posted, game.alerts.card(FAR)]).toEqual([[], [], null]);
	});
	test('one taken down before she sets off is gone', async () => {
		const { game } = await opens();
		posted = [];
		await wait(130);
		expect([game.alerts.list, game.alerts.posted]).toEqual([[], []]);
	});
	test('nothing about a person ever gets as far as her', async () => {
		posted = [like(LIFT, { id: 'p', header: 'Wonderland Elevator 703 is unavailable due to a medical emergency.' }), like(WHOLE, { id: 'q', header: 'Blue Line: Delays of about 10 minutes due to police activity at Airport.' })];
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		game.test.visit(FAR, []);
		await wait(3);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('it asks the MBTA no more than it did', async () => {
		const urls: string[] = [], was = feed!;
		feed = (url) => { urls.push(url); return was(url); };
		const count = async (what: Raw[]) => { posted = what; saved(); const game = await open(EVENING); asked = []; for (let i = 0; i < 15; i++) { await wait(10); heard(game); } return asked.toSorted(); };
		expect(await count(all)).toEqual(await count([]));
		// How old it is comes in the same answer.
		for (const url of urls.filter((u) => u.includes('/alerts'))) expect(new URL(url).searchParams.get('fields[alert]')!.split(',')).toContain('lifecycle');
	}, 15e3);
	test('the map has what\'s wrong there and what it pays, until it\'s sorted out', async () => {
		posted = [...all, like(LIFT, { id: 'dark', stop: 'place-bomnl' })];
		const game = await there();
		expect(game.alerts.card(FAR)).toEqual({ text: 'Elevator 711 is unavailable due to nesting. And 1 more.', pays: game.alerts.posted[0]!.pays });
		expect(game.alerts.posted.map((p) => p.at)).toEqual([FAR, FAR, null]);
		// On the sheet, one that's at a station is a button to go and see it there. The whole line isn't anywhere.
		const [{ render }, { default: view }] = await Promise.all([import('svelte/server'), import('../src/play/NoticeSheet.svelte')]), rows = render(view, { props: { art: game.art, dot: 2, line: { ...game.line, colors: ['#000', '#000'] }, posted: game.alerts.posted, recorded: '', find: () => {}, close: () => {} } }).body.match(/<li[\s\S]*?<\/li>/g)!;
		expect(rows.map((r) => r.includes('<button'))).toEqual([true, true, false]);
		// A dark station's is what it'll do to her, as it always was.
		expect(game.alerts.card('place-bomnl')).toEqual({ text: `${fightContent.shifts.alerts.live!.name}. ${fightContent.shifts.alerts.live!.text}`, pays: null });
		expect(game.alerts.card(HOME)).toBeNull();
		await clear(game);
		expect(game.alerts.card(FAR)).toBeNull();
	});
	test('the buttons behind ?test play a recording, and say so, on the save that\'s only for testing', async () => {
		const real = kept.get('minor-delays.save');
		vi.stubGlobal('location', { href: `${PAGE}?test`, pathname: new URL(PAGE).pathname, search: '?test' });
		feed = null;
		const game = await open(EVENING);
		if (!game.lit.includes(HOME)) await takeBack(game);
		asked = [];
		await game.test.replay();
		await until(() => game.screen === 'notice', 5);
		expect(game.alerts.fresh.rows.map((r) => r.station)).toEqual(['Wonderland', 'Wonderland']);
		expect(await booth(game)).toContain('Recorded Dec 29');
		heard(game);
		await game.test.replay(true);
		await wait(3);
		expect([peek(game).at.station, peek(game).fight!.back?.thing]).toEqual([FAR, 'elevator']);
		expect(asked.filter((a) => a === 'alerts').length).toBeLessThanOrEqual(1);
		expect(kept.get('minor-delays.save')).toBe(real);
		game.test.pretend(null);
		await wait(2);
		expect([game.alerts.list, game.alerts.recorded]).toEqual([[], '']);
	});
});
describe('a new version', () => {
	const MINUTES = 60;
	/** The page goes behind something else for a while and comes back, as App.svelte tells it. */
	const leave = async (game: Game, seconds: number) => { hidden = true; game.pause(); await wait(seconds); hidden = false; game.downloads.returned(); await wait(0.5); };
	beforeEach(() => { running = 'old'; site = built('new'); });

	test('is asked about at home, in a few words', async () => {
		const game = await open(NOON);
		expect(game.screen).toBe('version');
		expect((await reads('Between', game)).trim()).toBe('New version Reload Later');
		expect(pages).toEqual([{ url: PAGE, cache: 'reload' }]);
		expect(files).toEqual([]);
		await game.downloads.reload();
		expect(files).toEqual(['play-new.js', 'play-new.css']);
		// The page itself was asked for again, past whatever the phone had kept.
		expect(pages).toEqual([{ url: PAGE, cache: 'reload' }, { url: PAGE, cache: 'reload' }]);
		expect(reloads).toBe(1);
	});
	test('isn\'t reloaded for unless all of it came', async () => {
		const missing = [() => new Response('Not found', { status: 404 }), () => { throw new Error('Refused'); }, () => new Response(new ReadableStream({ start: (c) => c.error(new Error('Cut off')) }))];
		for (const kind of ['.js', '.css']) for (const answer of missing) {
			const game = await open(NOON);
			file = (name) => (name.endsWith(kind) ? answer() : new Response('all of it'));
			await game.downloads.reload();
			expect(reloads).toBe(0);
			expect(game).toMatchObject({ screen: 'play', message: 'No connection' });
		}
		// A page with nothing to run is no use either.
		const game = await open(NOON);
		site = () => '<meta name="version" content="new">';
		await game.downloads.reload();
		expect(reloads).toBe(0);
	});
	test('can be put off while it\'s on its way, for good', async () => {
		let come = () => {};
		file = () => new Promise((ok) => { const last = come; come = () => { last(); ok(new Response('all of it')); }; });
		const game = await open(NOON);
		const going = game.downloads.reload();
		await wait(5);
		const now = await page('Between', game);
		expect(now).not.toMatch(/\binert\b/);
		expect(now).toMatch(/<button[^>]*\bdisabled\b[^>]*>Reload/);
		expect(now).not.toMatch(/<button[^>]*\bdisabled\b[^>]*>Later/);
		game.downloads.later();
		// It's asked again before the first try is done, and that isn't pressing it.
		await leave(game, 5);
		game.resume();
		expect(game).toMatchObject({ screen: 'version', downloads: { reloading: false } });
		come();
		await going;
		expect(reloads).toBe(0);
		expect(game.screen).toBe('version');
	});
	test('goes by the last press, whatever comes of the ones before', async () => {
		const waiting: ((answer: Response) => void)[] = [];
		file = () => new Promise((ok) => waiting.push(ok));
		const game = await open(NOON), first = game.downloads.reload();
		await wait(1);
		const old = waiting.splice(0);
		game.downloads.later();
		await leave(game, 5);
		game.resume();
		const second = game.downloads.reload();
		await wait(1);
		old.forEach((ok) => ok(new Response('Not found', { status: 404 })));
		await first;
		expect(game).toMatchObject({ screen: 'version', message: '', downloads: { reloading: true } });
		waiting.forEach((ok) => ok(new Response('all of it')));
		await second;
		expect(reloads).toBe(1);
	});
	test('isn\'t asked about again each time she comes back, once it couldn\'t be had', async () => {
		const game = await open(NOON);
		site = null;
		await game.downloads.reload();
		for (let i = 0; i < 4; i++) { await leave(game, 1 * MINUTES); game.resume(); expect(game.screen).toBe('play'); }
		site = built('new');
		await leave(game, 11 * MINUTES);
		game.resume();
		expect(game.screen).toBe('version');
	});
	test('leaves alone what another tab has saved since', async () => {
		site = built('old');
		const one = await open(NOON);
		const further = JSON.stringify({ ...structuredClone(JSON.parse(kept.get('minor-delays.save') ?? '{}')), version: 2, lit: stations.slice(0, 5).map((s) => s.id), purse: { cents: 4200, tickets: {} }, skips: 1 });
		kept.set('minor-delays.save', further);
		site = built('new');
		await leave(one, 11 * MINUTES);
		one.resume();
		expect(one.screen).toBe('version');
		expect(kept.get('minor-delays.save')).toBe(further);
		await one.downloads.reload();
		expect(kept.get('minor-delays.save')).toBe(further);
	});
	test('is only reloaded for while there\'s a connection', async () => {
		const game = await open(NOON);
		site = null;
		await game.downloads.reload();
		expect(reloads).toBe(0);
		expect(game).toMatchObject({ screen: 'play', message: 'No connection' });
		// Backing out while it's still asking the site is backing out.
		site = built('new');
		const quick = await open(NOON), going = quick.downloads.reload();
		quick.downloads.later();
		await going;
		expect(reloads).toBe(0);
		expect(quick).toMatchObject({ screen: 'play', message: '' });
		// Found on the way out, and the signal's gone by the time she's home: there's no use asking.
		const away = await open(NOON);
		away.downloads.later();
		await ride(away);
		away.pause();
		site = null;
		await leave(away, 11 * MINUTES);
		away.giveUp(); away.quit();
		await wait(1);
		expect(away.screen).toBe('play');
	});
	test('isn\'t there when it\'s the same one, there\'s no connection, or some other page answers', async () => {
		for (const answer of [built('old'), null, () => '<title>Hotel Wi-Fi</title>', () => { throw new Error('Cut off'); }]) {
			site = answer;
			expect((await open(NOON)).screen).toBe('play');
		}
		expect(pages).toHaveLength(4);
	});
	test('is never looked for while the game is being worked on', async () => {
		running = 'dev';
		expect((await open(NOON)).screen).toBe('play');
		expect(pages).toEqual([]);
	});
	test('waits for the end of a trip, and for her to be back on the platform', async () => {
		site = built('old');
		const game = await open(NOON);
		await ride(game);
		site = built('new');
		// Coming back to the front looks, but it isn't the time to ask.
		await leave(game, 11 * MINUTES);
		expect(pages).toHaveLength(2);
		expect(game.screen).toBe('paused');
		game.resume();
		await wait(1);
		expect(game.screen).toBe('play');
		game.pause(); game.giveUp();
		await wait(1);
		expect(game.screen).toBe('end');
		game.quit();
		expect(game.screen).toBe('version');
	});
	test('that comes out during a trip is found on getting home', async () => {
		site = built('old');
		const game = await open(NOON);
		await ride(game);
		site = built('new');
		game.pause();
		await wait(11 * MINUTES);
		game.giveUp();
		await wait(0.5);
		game.quit();
		expect(game.screen).toBe('version');
	});
	test('isn\'t asked about with the lights off, over another menu, with a wait just skipped, or at a pretend hour', async () => {
		const later = async (before: (game: Game) => unknown) => {
			site = built('old');
			const game = await open(NOON);
			await before(game);
			site = built('new');
			await leave(game, 11 * MINUTES);
			return game;
		};
		const map = await later((g) => { g.screen = 'map'; });
		expect(map.screen).toBe('map');
		// Closing the menu is soon enough.
		map.resume();
		expect(map.screen).toBe('version');
		const dark = await later(async (g) => { await goTo(g, 'lights'); g.use(); });
		dark.resume();
		await wait(1);
		expect(dark).toMatchObject({ screen: 'play', safe: false });
		// She's held the platform and been paid for it, and that's worth keeping too.
		const paid = await later(async (g) => { await goTo(g, 'lights'); g.use(); peek(g).paid = 1; await wait(1); await goTo(g, 'lights'); g.use(); });
		paid.resume();
		await wait(1);
		expect(paid).toMatchObject({ screen: 'play', safe: true, begun: true });
		const skipped = await later(async (g) => { await wait(1.5); hurry(g); expect(g.trains.skips).toBe(2); });
		skipped.resume();
		expect(skipped.screen).toBe('play');
		const moved = await later((g) => g.test.pretend('late'));
		moved.resume();
		expect(moved.screen).toBe('play');
	});
	test('found while she\'s choosing a train to skip to doesn\'t waste the skip', async () => {
		site = built('old');
		const game = await open(NOON);
		await wait(1.5);
		const [first] = game.trains.skippable;
		await leave(game, 11 * MINUTES);
		game.resume();
		await wait(1.5);
		site = built('new');
		// It's found with the menu open.
		await wait(10 * MINUTES);
		game.trains.skip();
		const { trip } = game.trains.skippable[0]!;
		game.downloads.returned();
		await wait(0.5);
		expect([game.screen, trip === first!.trip]).toEqual(['skip', false]);
		game.trains.skipTo(trip);
		expect(game).toMatchObject({ screen: 'play', trains: { skips: 1 } });
		await wait(1.5);
		expect(game.trains.board[0]).toMatchObject({ trip });
	});
	test('put off, doesn\'t come up again until the game\'s been away', async () => {
		const game = await open(NOON);
		game.downloads.later();
		expect(game.screen).toBe('play');
		await wait(11 * MINUTES);
		game.pause(); game.resume(); game.quit();
		await wait(1);
		expect(game.screen).toBe('play');
		await leave(game, 5);
		expect(game.screen).toBe('paused');
		game.resume();
		expect(game.screen).toBe('version');
	});
	test('is looked for at most once in ten minutes', async () => {
		site = built('old');
		const game = await open(NOON);
		for (let i = 0; i < 9; i++) { await leave(game, 60); game.resume(); }
		expect(pages).toHaveLength(1);
		await leave(game, 60);
		expect(pages).toHaveLength(2);
	});
	test('that a reload didn\'t get isn\'t asked about again straight away', async () => {
		await (await open(NOON)).downloads.reload();
		const again = await open(NOON);
		expect(again.screen).toBe('play');
		// It's a different one now, so that's worth asking.
		site = built('newer');
		expect((await open(NOON)).screen).toBe('version');
		site = built('new');
		const game = await open(NOON);
		await leave(game, 5);
		game.resume();
		expect(game.screen).toBe('play');
		// By the next look, it's worth another try.
		await leave(game, 11 * MINUTES);
		game.resume();
		expect(game.screen).toBe('version');
		// The reload worked.
		running = 'new';
		expect((await open(NOON)).screen).toBe('play');
	});
	test('leaves everything saved as it was', async () => {
		const camp = { purse: { cents: 610, tickets: { '1A': 2 } }, lit: [HOME, stations[at + 1]!.id], weapon: Object.keys(fightContent.weapons).at(-1)!, owns: [Object.keys(fightContent.weapons).at(-1)!], seen: ['move'], quiet: true };
		kept.set('minor-delays.save', JSON.stringify({ version: 2, camp: null, ...camp }));
		await (await open(NOON)).downloads.reload();
		running = 'new';
		const game = await open(NOON);
		expect(game.save).toMatchObject(camp);
		expect(game.screen).toBe('play');
	});
	test('isn\'t asked about at a camp, and the camp is there whichever version opens it', async () => {
		site = built('old');
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: stations.map((s) => s.id), weapon: '', seen: [], quiet: false, camp: null }));
		const game = await open(NOON);
		await ride(game); await finish(game); await wait(0.5); game.getOff(); await wait(1.5);
		const { at: where, powers, found } = structuredClone(peek(game));
		expect(where).not.toBe(at);
		site = built('new');
		const old = await open(NOON);
		expect(old).toMatchObject({ screen: 'play', away: true });
		running = 'new';
		expect(peek(await open(NOON))).toMatchObject({ at: where, powers, found });
	});
	test('isn\'t asked about when a reload would lose what the browser won\'t save', async () => {
		blocked = true;
		expect((await open(NOON)).screen).toBe('play');
		blocked = false;
		// Or when the last thing it tried to save didn't fit.
		site = built('old');
		const full = await open(NOON);
		full.kept = false;
		site = built('new');
		await leave(full, 11 * MINUTES);
		full.resume();
		expect(full.screen).toBe('play');
	});
});

describe('trying out a monster, behind ?test', () => {
	test('any kind, shell and twist goes in a car, and nothing about it is kept', async () => {
		const game = await open(NOON), was = kept.get('minor-delays.save');
		game.test.tryOut();
		expect([game.screen, game.test.trying?.count]).toEqual(['trial', 1]);
		for (const { id } of game.test.kinds) for (const [wears] of (game.test.shellsFor(id).length ? game.test.shellsFor(id) : [null]).entries()) for (const twist of [null, ...game.test.twistsFor(id).map((t) => t.id)]) {
			game.test.tryOut({ kind: id, wears, twist, crowd: false });
			game.settled = true;
			game.resume();
			await until(() => game.run!.fight!.growth.length > 0, 5);
			const [e] = game.run!.fight!.growth;
			expect([e!.kind, e!.twist ?? null, game.run!.fight!.kind]).toEqual([id, twist, 'car']);
			expect(game.run!.fight!.wears[id]).toEqual(game.test.shellsFor(id)[wears]?.wears);
			game.pause();
			expect(game.screen).toBe('trial');
		}
		game.quit();
		expect([game.screen, game.safe]).toEqual(['play', true]);
		expect(kept.get('minor-delays.save')).toBe(was);
	}, 60000);
	test('it has the save for trying things, never the real one, and what she\'s bought there works', async () => {
		const REAL = 'minor-delays.save', TRY = `${REAL}.try`, owns = ['third-rail-coil', ...Object.keys(fightContent.upgrades)], real = kept.get(REAL)!;
		kept.set(TRY, JSON.stringify({ version: 2, lit: [HOME], owns, weapon: 'third-rail-coil' }));
		vi.stubGlobal('location', { ...location, search: '?test' });
		const game = await open(NOON), was = kept.get(TRY);
		game.test.tryOut({ kind: 'door-holder', count: 2 });
		game.settled = true;
		game.resume();
		await wait(6);
		expect([game.screen, game.run!.weapon, game.run!.owns, game.run!.fight!.kind]).toEqual(['play', 'third-rail-coil', owns, 'car']);
		game.pause();
		game.quit();
		expect([kept.get(REAL), kept.get(TRY)]).toEqual([real, was]);
	});
	test('she never goes down, and there are always more', async () => {
		const game = await open(NOON);
		game.test.tryOut({ kind: 'crawler', count: 4, crowd: true });
		game.settled = true;
		game.resume();
		await until(() => game.run!.fight!.growth.length >= 6, 5);
		game.run!.health = 1;
		await wait(1);
		expect(game.run!.health).toBeGreaterThan(1);
		game.run!.fight!.growth = [];
		await until(() => game.run!.fight!.growth.length >= 4, 5);
		await wait(120);
		expect([game.screen, game.run!.fight!.kind]).toEqual(['play', 'car']);
	});
});
describe('the game open in two tabs', () => {
	const saved = () => JSON.parse(kept.get('minor-delays.save')!) as Save, back = (game: Game) => { hidden = false; game.seen(); };
	test('an old one never writes over what she\'s done since in the other, and goes on from there once she\'s back in it', async () => {
		const old = await open(NOON), other = await open(NOON);
		other.touched();
		other.save.purse.cents = 500;
		other.hush();
		old.hush();
		expect(saved().purse.cents).toBe(500);
		const run = old.run;
		old.touched();
		expect([old.save.purse.cents, old.save.quiet, old.message, old.run === run]).toEqual([500, true, 'Picking up where you left off', false]);
		// It's this one that writes now, and the other that has to catch up.
		old.save.purse.cents = 700;
		old.hush();
		other.hush();
		expect(saved().purse.cents).toBe(700);
		back(other);
		expect(other.save.purse.cents).toBe(700);
	});
	test('a trip she took in one is there in the other, at the last lit platform', async () => {
		const old = await open(NOON), other = await open(NOON);
		other.touched();
		other.test.visit(stations.find((s) => s.id !== HOME)!.id, []);
		await wait(1);
		old.touched();
		expect(old.run!.at.station).toBe(other.run!.at.station);
		expect(old.run!.at.station).not.toBe(HOME);
	});
	test.each([['opened and closed', () => {}], ['turned the sound off in', (other: Game) => other.hush()], ['was told about an alert in', (other: Game) => { other.save.alerts.told.push('1'); other.save.seen.push('screen'); other.tell(); }]])('one she only %s changes nothing, so a ride goes on', async (_, does) => {
		const game = await open(NOON);
		await ride(game);
		const { run } = game, other = await open(NOON);
		does(other);
		const { quiet, reports, alerts } = saved();
		back(game);
		game.touched();
		expect(game.run).toBe(run);
		// What she likes in one, she likes in both.
		game.save.purse.cents = 300;
		game.hush();
		expect(saved()).toMatchObject({ purse: { cents: 300 }, quiet: !quiet, reports, alerts });
	});
	test('a round at the switchboard that\'s long over, or a save from an older game, isn\'t something she\'s done in the other', async () => {
		const game = await open(NOON);
		await ride(game);
		const { run } = game;
		game.save.rows = { blue: { now: 0, best: 0 } };
		game.save.wait = { numbers: {}, board: { trains: {}, turned: 0, heat: 0, jobs: 0, met: [], offers: [], picks: [] }, paid: 0, when: Date.now() - 40 * 6e4, line: 'blue', at: HOME };
		game.hush();
		expect(saved().wait).toBeDefined();
		hidden = true;
		await open(NOON);
		hidden = false;
		expect(saved().wait).toBeUndefined();
		game.touched();
		expect(game.run).toBe(run);
		const { won: _, ...older } = saved();
		kept.set('minor-delays.save', JSON.stringify(older));
		(await open(NOON)).hush();
		back(game);
		expect(game.run).toBe(run);
	});
	test('turning the reports off in one turns them off in both, and lets go of any that are waiting', async () => {
		const game = await open(NOON);
		await ride(game);
		kept.set('minor-delays.reports', JSON.stringify([{ id: '1', report: {} }]));
		const other = await open(NOON);
		if (!other.save.reports) other.tell();
		other.tell();
		// Even if the first one saves something before she's back in it.
		game.save.seen.push('screen');
		game.hush();
		expect(saved().reports).toBe(false);
		back(game);
		expect([game.save.reports, kept.get('minor-delays.reports')]).toEqual([false, '[]']);
	});
	test('one that opens behind the other hasn\'t been looked at, so it doesn\'t matter that nobody touches the first, as with a controller', async () => {
		const game = await open(NOON);
		hidden = true;
		const behind = await open(NOON);
		hidden = false;
		game.save.purse.cents = 400;
		game.hush();
		back(behind);
		expect(behind.save.purse.cents).toBe(400);
		behind.hush();
		expect(saved().purse.cents).toBe(400);
	});
	test('it still works after the browser\'s been told to forget everything', async () => {
		const one = await open(NOON), two = await open(NOON);
		kept.clear();
		one.touched();
		one.save.purse.cents = 600;
		one.hush();
		two.hush();
		expect(saved().purse.cents).toBe(600);
		two.touched();
		expect(two.save.purse.cents).toBe(600);
		two.save.purse.cents = 800;
		two.hush();
		back(one);
		expect(one.save.purse.cents).toBe(800);
	});
	test('what a controller presses on an old menu isn\'t done to the newer game', async () => {
		const old = await open(NOON), pressed: string[] = [], press = async () => { pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 })) }; await wait(0.2); pad = null; await wait(0.2); };
		old.onmenu = (choice) => void pressed.push(choice);
		old.pause();
		await wait(1);
		await press();
		expect(pressed).toEqual(['choose']);
		const other = await open(NOON);
		other.save.purse.cents = 500;
		other.hush();
		await press();
		expect([pressed.length, old.screen, old.save.purse.cents]).toEqual([1, 'play', 500]);
	});
});
describe('looking at a room, by its address', () => {
	test('it opens on that room, the address follows what\'s chosen, and no save is so much as read', async () => {
		const before = new Map(kept), gone: string[] = [];
		vi.stubGlobal('location', { ...location, search: '?test&room=flooded-tank&hour=night&growth=none' });
		vi.stubGlobal('history', { replaceState: (_: unknown, __: string, to: string) => void gone.push(to) });
		const game = await open(NOON), there = () => game.run!.fight!.room;
		expect([game.screen, there(), game.test.looking!.hour]).toEqual(['play', 'flooded-tank', 'night']);
		game.pause();
		expect(game.screen).toBe('rooms');
		game.test.lookAt({ room: 'car-beach' });
		// It changes behind the sheet, and a station that suits one room needn't suit the next.
		expect([game.screen, there()]).toEqual(['rooms', 'car-beach']);
		expect(gone.at(-1)).toMatch(/^\?test&room=car-beach&at=place-\w+&hour=night&growth=none$/);
		game.settled = true;
		game.resume();
		await wait(30);
		expect([game.screen, there()]).toEqual(['play', 'car-beach']);
		expect(kept).toEqual(before);
	});
	test('her button and the cards go by what\'s in her hands, and not by the weapon in the address, before it\'s hers and after', async () => {
		const [id, { from, name, special }] = Object.entries(fightContent.weapons).find(([, w]) => w.lands)!, room = Object.keys(fightContent.beyond[from!]!.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === 'swap'))!;
		vi.stubGlobal('location', { ...location, search: `?test&room=${room}&at=${from}&weapon=rivet-gun` });
		vi.stubGlobal('history', { replaceState: () => {} });
		const game = await open(NOON), run = game.run!, says = async () => /class="pad special[^"]*"[^>]*>.*?<span[^>]*>(.*?)<\/span>/s.exec(await page('Hud', game))?.[1];
		await wait(0.5);
		expect([game.arm, await says()]).toEqual(['rivet-gun', fightContent.weapons['rivet-gun']!.special.name]);
		const { x, y } = fightContent.rooms[room]!.uses!.find((u) => u.does === 'swap')!;
		Object.assign(run.fight!.player, { x, y });
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect(game).toMatchObject({ screen: 'got', got: { name } });
		game.resume();
		await wait(0.2);
		expect([game.arm, await says()]).toEqual([id, special.name]);
		delete run.loan;
		game.lent = null;
		await wait(0.2);
		expect([game.arm, await says()]).toEqual([id, special.name]);
	});
	test('only the test page does it', async () => {
		vi.stubGlobal('location', { ...location, search: '?room=flooded-tank' });
		const game = await open(NOON);
		expect([game.test.looking, game.run!.fight!.room]).not.toContain('flooded-tank');
	});
});
test('what pressing something in a room does is said once each time she\'s there, until she\'s had the good of it', async () => {
	const [room, { does }] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'station' && r.does?.some((p) => p.do === 'starves'))!, part = does!.find((p) => p.do === 'starves')!, seen = () => game.save.seen.includes('room starves');
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	game.save.seen.push('move', 'stop');
	/** Only the nests are left, out of the way, and she's by it. */
	const pull = async () => { const fight = peek(game).fight!; heal(game); Object.assign(fight, { growth: fight.growth.filter((e) => e.nest), coming: [], nextWave: 1e6 }); for (const e of fight.growth) Object.assign(e, { timer: 1e6, health: 1e6 }); Object.assign(fight.player, { x: part.plug.x + 10, y: part.plug.y + 10 }); await wait(0.2); expect(game.near).toBe(part.button); game.use(); await wait(0.2); };
	const burn = async () => { const { growth, player } = peek(game).fight!; Object.assign(growth[0]!, { x: player.x + 40, y: player.y, health: 0.1 }); await wait(1.5); };
	const again = async () => { game.test.lookAt({ room }); await wait(1); };
	// The half that's always dark has one in it, and burning that out before she's been told isn't the good of it.
	Object.assign(peek(game).fight!.player, { x: 100, y: 150 });
	peek(game).fight!.growth.forEach((e) => { if (e.nest) e.health = e.x < 200 ? 0.1 : 1e6; });
	await wait(2);
	expect(seen()).toBe(false);
	await pull();
	expect(game.hint).toBe(part.hint);
	await wait(7);
	expect([game.hint, seen()]).toEqual(['', false]);
	await wait(part.most + part.cools);
	await pull();
	expect(game.hint).toBe('');
	await again();
	await pull();
	expect(game.hint).toBe(part.hint);
	await burn();
	// It stays up for long enough to read all the same.
	expect([game.hint, seen()]).toEqual([part.hint, true]);
	await wait(6);
	expect(game.hint).toBe('');
	await again();
	await pull();
	expect(game.hint).toBe('');
	// Where there's no more to it than being told, once is enough.
	await again();
	peek(game).fight!.since.push({ type: 'hint', of: 'made-up', says: 'It rings.', once: true, x: 0, y: 0 });
	await wait(0.5);
	expect([game.hint, game.save.seen.includes('room made-up')]).toEqual(['It rings.', false]);
	await wait(7);
	expect([game.hint, game.save.seen.includes('room made-up')]).toEqual(['', true]);
});
test('what a room says to do goes as soon as she\'s done it, and is up again if she\'s stuck without it, even if she\'s been told before', async () => {
	const [room, { does }] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'forks'))!, part = does!.find((p) => p.do === 'forks')!, seen = () => game.save.seen.includes('room forks');
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	// The brook doesn't say this now, since the button shows it, but a part still can.
	const own = game.content.rooms[room]!.does!.find((p) => p.do === 'forks')!;
	Object.assign(own, { hint: 'Kick it.' });
	onTestFinished(() => { delete (own as { hint?: string }).hint; });
	game.save.seen.push('move', 'stop');
	const still = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.2) { heal(game); await wait(0.2); } };
	await still(3);
	expect([game.hint, seen()]).toEqual(['Kick it.', false]);
	Object.assign(peek(game).fight!.player, { x: part.board.x, y: part.board.y + 27 });
	await still(0.2);
	expect(game.near).toBe(part.button);
	game.use();
	await still(0.2);
	expect([game.hint, seen()]).toEqual(['', true]);
	// She's been told, and only what's under the water is left.
	game.test.lookAt({ room });
	await still(3);
	expect(game.hint).toBe('');
	const fight = peek(game).fight!, under = fight.growth.find((e) => e.nest && e.x > part.board.x)!;
	Object.assign(fight, { growth: [under], coming: [], nextWave: 1e6 });
	await still(8);
	expect(game.hint).toBe('Kick it.');
});
test('what a room says goes along the top when she\'s at the bottom of the screen herself', async () => {
	const room = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'beyond' && r.does?.some((p) => p.do === 'splits'))![0];
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	game.save.seen.push('move', 'stop');
	for (const low of [false, true]) {
		game.test.lookAt({ room });
		await wait(0.5);
		const { player, top, bottom } = peek(game).fight!;
		heal(game);
		Object.assign(player, { x: 60, y: low ? bottom - 4 : top + 10, safe: 9 });
		await wait(0.2);
		peek(game).fight!.since.push({ type: 'hint', of: `made-up ${low}`, says: 'It rings.', once: true, x: 0, y: 0 });
		await wait(0.2);
		expect([game.hint, game.above]).toEqual(['It rings.', low]);
		// It gets out of her way if she walks down there while it's up, and then it stays put.
		for (const y of [bottom - 4, top + 10]) { Object.assign(player, { y, safe: 9 }); await wait(0.2); expect([game.hint, game.above]).toEqual(['It rings.', true]); }
	}
});
describe('a station whose nests are in a room of their own', () => {
	/** Puts her by the way in or out. */
	const stand = async (game: Game, does: 'up' | 'down') => { const { room, player } = peek(game).fight!, { x, y } = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x, y: does === 'down' ? y + 16 : y - 10, safe: 9 }); if (does === 'up') settle(game); await wait(0.1); };
	const REAL = 'minor-delays.save', trying = (search = '?test') => vi.stubGlobal('location', { ...location, search }), OWN = stations.filter((s) => fightContent.beyond[s.id]?.lights && !fightContent.beyond[s.id]!.hidden);
	test('a station with a fight of its own on the platform is on the test page too', async () => {
		trying();
		const game = await open(NOON), own = stations.filter(({ id }) => Object.values(fightContent.rooms).some((r) => r.kind === 'station' && r.at === id)), text = await reads('WallMap', game);
		expect(own.length).toBeGreaterThan(0);
		for (const { id, name } of own) {
			expect(text).toContain(`${name} Fight`);
			game.test.visit(id, [], false, 0, true);
			await wait(0.5);
			const { at, fight } = peek(game);
			expect([at.station, fight!.kind, fightContent.rooms[fight!.room]!.at, fight!.nests > 0]).toEqual([id, 'station', id, true]);
			game.test.visit(id, []);
			await wait(0.5);
			expect([game.screen, peek(game).at.station, peek(game).fight!.kind, fightContent.rooms[peek(game).fight!.room]!.at]).toEqual(['play', id, 'stop', id]);
		}
	});
	test('she gets off in the dark, burns them out in there, and the lights come on all over, without leaving the room', async () => {
		trying('');
		await open(NOON);
		const before = kept.get(REAL);
		trying();
		const game = await open(NOON), text = await reads('WallMap', game);
		expect(OWN.length).toBeGreaterThan(0);
		for (const { id, name } of OWN) {
			expect(text).toContain(`${name} Fight`);
			game.test.visit(id, [], false, 0, true);
			await wait(0.5);
			expect(game.screen).toBe('play');
			const { at, fight } = peek(game), down = 'down', up = 'up';
			expect([at.station, fight!.kind, fight!.nests, game.title, game.near]).toEqual([id, 'station', 0, '', '']);
			const { goes, in: room } = game.content.beyond[id]!;
			// Not while there's anything on the platform, and it says so.
			await until(() => { heal(game); const { player } = peek(game).fight!; Object.assign(player, { safe: 9 }); return !game.message; }, 5);
			await stand(game, down);
			expect([game.near, game.message]).toEqual(['', 'Clear the platform']);
			for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
			await until(() => { heal(game); return !peek(game).fight!.growth.length && !peek(game).fight!.coming.length; }, 5);
			// In by the only way on, and the nests are there.
			await stand(game, down);
			expect(game.near).toBe(goes!.in);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.room, peek(game).fight!.does.length > 0, game.title, game.trains.board]).toEqual([room, true, 'Nests', []]);
			// Out again in the middle of it, and back. One nest's gone by then, and it still says so.
			const { nests } = peek(game).fight!;
			Object.assign(peek(game).fight!.growth.find((e) => e.nest)!, { health: 0.01, rust: 1, rusting: 1 });
			await until(() => { heal(game); return game.progress > 0; }, 3);
			await stand(game, up);
			expect(game.near).toBe(goes!.out);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.kind, peek(game).fight!.nests, game.title]).toEqual(['station', 0, '']);
			await stand(game, down);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.nests, game.progress]).toEqual([nests, Math.round(200 / nests) / 200]);
			for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
			// The lights, the card that says so, and the board for the trains, all without leaving the room.
			await until(() => { heal(game); return game.screen === 'lit'; }, 8);
			expect(game.here).toBe(name);
			game.resume();
			await until(() => game.trains.board.length > 0, 5);
			expect([peek(game).fight!.room, peek(game).lit.includes(id), game.title]).toEqual([room, true, '']);
			await stand(game, up);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.kind, game.screen]).toEqual(['stop', 'play']);
			expect(game.trains.board.length).toBeGreaterThan(0);
		}
		expect(kept.get(REAL)).toBe(before);
	});
});

describe('the switchboard', () => {
	const OUT = stations[(stations.length - 1) >> 1]!.id, trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	// The trains and the trips were recorded an hour apart, so each train's on a trip going its way. Any at Wonderland have only just turned around.
	const RUNNING = whole().included.filter((r) => r.type === 'vehicle') as unknown as typeof vehicles.data, fronts = new Map(RUNNING.filter((v) => v.relationships.stop.data!.id !== '70059').map((v) => [v.relationships.trip.data!.id, v.attributes.carriages[0]!.label]));
	type Running = (typeof RUNNING)[number];
	const real = (change: (v: Running) => Running = (v) => v, trips = live()) => (url: string) => withCars(structuredClone(RUNNING).map(change), trips)(url);
	const mine = (game: Game) => game.switchboard.awaited.find((a) => a.mine)!;
	/** Says which way she's going, or whichever has the first train. */
	const goes_ = async (game: Game, way = game.switchboard.awaited[0]!.direction) => { await until(() => game.settled, 2); game.switchboard.goes(way); };
	/** Opens it when her train's far enough off to be worth it. */
	const take = async (game: Game, station = HOME) => { for (let i = 0; i < 40; i++) { game.test.switchAt(station); if (game.switchboard.asking.length) await goes_(game); if (game.screen === 'switchboard' && mine(game).left > 45) return; await wait(15); } throw new Error('No train to wait for'); };

	test.each([['now', null, HOME], ['now, out on the line', null, OUT], ['rush', 'rush', HOME], ['late, out on the line', 'late', OUT]] as const)('it warns her, puts itself away, and she gets her train: %s', async (_, hour, station) => {
		trying();
		const game = await open(NOON);
		game.test.pretend(hour);
		await take(game, station);
		const { to } = mine(game);
		// It has the same trains as the sign, going the same ways.
		for (const row of game.trains.board) { const same = game.switchboard.awaited.find((a) => a.to === row.to); expect(same).toMatchObject({ homeward: row.homeward, direction: row.right ? 1 : 0 }); }
		expect(game.switchboard.awaited.some((a) => a.homeward)).toBe(station !== HOME);
		// It's hers until just before the train pulls in.
		let warned = 0;
		while (!game.switchboard.result) { if (game.switchboard.warned) warned++; if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); still(game); expect([game.screen, mine(game).left > 5, game.trains.cars]).toEqual(['switchboard', true, []]); await wait(0.25); }
		expect(warned).toBeGreaterThan(60);
		const over = Date.now(), { direction } = mine(game);
		expect(game.switchboard.result).toEqual({ to, clean: true, says: expect.stringMatching(new RegExp(`^${to} train: (25% less growth|1 more \\w+)\\.$`)) });
		await until(() => game.screen === 'play', 2.5);
		// She's back on the platform before there's any sign of it, and sees it pull in from the start.
		expect([Date.now() - over > 1e3, game.trains.cars]).toEqual([true, []]);
		await until(() => game.trains.cars.length > 0, 1.5);
		expect(game.trains.board[0]).toMatchObject({ to, when: 'Arriving', here: true });
		const seen = Date.now();
		await until(() => game.message === `${to} train`, 8);
		const opened = Date.now();
		expect(opened - seen).toBeGreaterThan(2.5e3);
		// And she still walks on with time to spare, from the far corner of the platform.
		const { fight } = peek(game), { player, room } = fight!, doors = game.content.rooms[room]!.doors!;
		Object.assign(player, { x: fight!.width - 8, y: direction ? fight!.top + 14 : fight!.bottom - 14 });
		const way = () => { const far = doors.at(-1)! - player.x; for (const k of ['KeyA', 'KeyD']) game.controls.key(k, k === 'KeyA' ? far < -10.5 : far > 10.5); game.controls.key(direction ? 'KeyS' : 'KeyW', Math.abs(far) <= 10.5); };
		await until(tend(game, () => { way(); return game.title.startsWith('Next stop'); }), 15);
		expect(Date.now() - opened).toBeLessThan(9e3);
	});
	/** Nothing's on any train, and nothing's coming. */
	const still = (game: Game) => { const { state } = game.switchboard.switches!; state.growth = []; state.next = 9; for (const t of Object.values(state.trains)) t.now = 0; };
	/** Her own train is the one she's asked to see in. */
	const last = async (game: Game, tidy = true) => { await until(() => { if (tidy) still(game); if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); return !!game.switchboard.switches!.state.job?.last; }, 600); };
	test('with growth still on it, it says so, and what she did get off it still counts', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		await last(game);
		const { to, service } = mine(game), { state } = game.switchboard.switches!;
		state.row = 2;
		await until(() => { state.growth = []; state.next = 9; Object.assign(state.trains[service]!, { was: 2, now: 1 }); return !!game.switchboard.result; }, 200);
		expect(game.switchboard.result).toEqual({ to, clean: false, says: `${to} train: 15% less growth.` });
		expect([state.row, game.save.rows![game.line.id]!.now]).toEqual([0, 0]);
	});
	/** Her train a few seconds from the end of its round, with this much on it out of 2. */
	const nearly = async (now: number) => {
		trying();
		const game = await open(NOON);
		await take(game);
		await last(game);
		const { to, service } = mine(game), { state } = game.switchboard.switches!, has = (now: number) => { state.growth = []; state.next = 9; Object.assign(state.trains[service]!, { was: 2, now }); };
		await until(() => { has(now); return game.switchboard.switches!.left < 3; }, 200);
		expect([game.screen, state.job?.last]).toEqual(['switchboard', true]);
		return { game, to, has };
	};
	/** The cars on the sign, without what she's got for them, and that. */
	const signed = (game: Game) => ({ cars: [game.trains.beside, ...game.trains.cars.map(({ at, name, load }) => ({ at, name, load }))], marks: new Set(game.trains.cars.map((c) => c.prize?.mark)) });
	test.each([['the last of it goes at the end', 1, 0], ['some gets on at the end', 0, 1]] as const)('the sign says what the ending said, and that\'s what she gets, when %s', async (_, first, then) => {
		const { game, to, has } = await nearly(first), less = (now: number) => (now ? 15 : 25);
		await until(() => { has(then); return !!game.switchboard.result; }, 10);
		expect(game.switchboard.result).toEqual({ to, clean: !then, says: `${to} train: ${less(then)}% less growth.` });
		await until(() => game.screen === 'play', 3);
		// It's right from the first moment she can see it, and nothing on it moves.
		await until(() => game.trains.cars.length > 0, 3);
		const was = signed(game);
		expect(was.marks).toEqual(new Set([`-${less(then)}%`]));
		await wait(1);
		expect(signed(game)).toEqual(was);
		const said = await reads('Hud', game);
		expect([said.includes(`-${less(then)}%`), said.includes(`-${less(first)}%`)]).toEqual([true, false]);
		await onTo(game, to);
		const { fight, train } = peek(game);
		expect(fight!.load / fightContent.shifts.loads[train!.load]!.growth).toBeCloseTo(1 - less(then) / 100);
	});
	test('leaving the page just before her train pulls in puts back what the round took off, on the sign too', async () => {
		const { game } = await nearly(0);
		game.switchboard.switches!.state.job!.trains[0]!.had = 2;
		game.pause();
		expect(game.screen).toBe('play');
		await until(() => game.trains.cars.length > 0, 8);
		expect(signed(game).marks).toEqual(new Set([undefined]));
	});
	test.each([[0.4, false], [1, true], [3, false], [7, true]])('if her train\'s suddenly here, she goes at once, and how it went is said on the platform: %s s off, clean: %s', async (off, clean) => {
		trying();
		feed = live();
		const game = await open(EVENING);
		await take(game);
		await until(() => { still(game); return mine(game).left < 60; }, 400);
		await last(game);
		const { to, service } = mine(game), { state } = game.switchboard.switches!, tidy = () => { still(game); if (!clean) state.trains[service]!.now = 1; }, first = game.trains.board[0]!.trip, due = Date.now() + mine(game).left * 1e3;
		state.row = 4;
		// The next time anyone asks, it's here.
		feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === first ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) - due + Date.now() + off * 1e3).toISOString() : v])) } : d)) }));
		await until(() => { tidy(); return mine(game).left < 9 || game.screen === 'play'; }, 40);
		await wait(0.1);
		expect([game.screen, game.switchboard.result, game.message]).toEqual(['play', null, `${to} train is arriving`]);
		expect(game.news.startsWith(`Clean. ${to} train: 25% less growth.`)).toBe(clean);
		// It's nobody's fault that there was no time.
		expect(state.row).toBe(clean ? 5 : 4);
		await until(() => game.message === `${to} train`, 12);
	});
	test('after the last train there\'s nothing to wait for on it, only what\'s still on its way in, and then nothing', async () => {
		trying();
		const game = await open(NOON);
		game.test.pretend('owl');
		game.test.switchAt(HOME);
		await wait(3);
		expect([game.screen, game.closed, game.switchboard.awaited, game.switchboard.switches!.mine]).toEqual(['switchboard', true, [], null]);
		const { state } = game.switchboard.switches!, out = game.switchboard.switches!.lamps.filter((l) => !l.parked);
		expect(!!state.job).toBe(out.some((l) => l.next.some((n) => n.left > 12)));
		await until(() => { if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !game.switchboard.switches!.lamps.length; }, 3600);
		await wait(2);
		expect([game.screen, state.job, state.growth]).toEqual(['switchboard', null, []]);
		game.switchboard.putDown();
		expect(game.screen).toBe('play');
	});
	test('how many she\'s seen in clean is kept. A look costs her none of them, and closing the board halfway costs the lot', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		await until(() => !!game.switchboard.switches!.state.job, 5);
		const { state } = game.switchboard.switches!;
		state.row = 4;
		for (const t of Object.values(state.trains)) t.now = 3;
		game.switchboard.putDown();
		expect([state.row, state.job, game.message, game.save.rows]).toEqual([4, null, '', undefined]);
		const again = async () => { game.switchboard.switchable = true; game.switchboard.takeOut(); await until(() => { if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!state.job; }, 10); };
		await again();
		await until(() => { still(game); return !state.job; }, 400);
		expect([state.row, game.switchboard.clean, game.save.rows]).toEqual([5, { now: 5, best: 5 }, { [game.line.id]: { now: 5, best: 5 } }]);
		await again();
		await wait(4);
		expect(state.job).not.toBeNull();
		game.switchboard.putDown();
		expect([game.screen, state.row, state.job, game.message, game.save.rows]).toEqual(['play', 0, null, 'Not clean', { [game.line.id]: { now: 0, best: 5 } }]);
	});
	/** The page goes, however it goes, and she opens the game again a while later. */
	const reopen = async (seconds = 5) => { const then = Date.now() + seconds * 1e3; vi.clearAllTimers(); return open(new Date(then).toISOString()); };
	/** The page is out of sight, and comes back. Some say so twice. A locked phone runs nothing at all meanwhile, and one held upright asks for a menu again and again. */
	const goes: Record<string, (game: Game) => Promise<void>> = {
		'leaving the page': async (game) => { game.pause(); hidden = true; game.seen(); await wait(20); hidden = false; game.seen(); },
		'locking the phone': async (game) => { hidden = true; game.seen(); vi.setSystemTime(Date.now() + 100e3); hidden = false; game.seen(); },
		'turning it upright': async (game) => { game.hold(true); for (let i = 0; i < 3; i++) { await wait(0.3); game.hold(true); } game.hold(false); }
	};
	test.each(Object.keys(goes).flatMap((how) => [[how, 'at home', HOME], [how, 'out on the line', OUT]] as const))('%s in the middle of a round ends it, and it never counts: %s', async (how, _, station) => {
		trying();
		let game = await open(NOON);
		await take(game, station);
		game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
		const { state } = game.switchboard.switches!, row = () => [game.switchboard.clean, game.save.rows, state.row], has = () => [game.save.purse, peek(game).found], load = (now: number) => { for (const t of Object.values(state.trains)) Object.assign(t, { was: 3, now }); };
		// Four, and then a fifth. The sixth would have paid.
		await until(() => !!state.job, 5);
		state.row = 4; game.switchboard.clean.now = 4;
		await until(() => { still(game); return !state.job; }, 400);
		const five = [{ now: 5, best: 5 }, { [game.line.id]: { now: 5, best: 5 } }, 5], had = JSON.parse(JSON.stringify(has()));
		expect(row()).toEqual(five);
		await until(() => { load(2); state.growth = []; state.next = 9; if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!state.job; }, 20);
		// She's nearly done it.
		const { train } = state.job!.trains[0]!, { picks } = state;
		await wait(5);
		state.trains[train]!.now = 0;
		await goes[how]!(game);
		if (game.screen === 'paused') game.resume();
		await wait(0.2);
		// The platform's there, nothing's said about it, and it's worth what it was before.
		expect([game.screen, game.news, game.switchboard.result, state.job]).toEqual(['play', '', null, null]);
		expect(game.message).not.toMatch(/clean/i);
		expect([row(), has(), state.trains[train]!.now]).toEqual([five, had, 2]);
		// She can go on from the same number, whether or not the phone dropped the page as well.
		await until(() => game.switchboard.switchable, 60);
		game.switchboard.takeOut();
		await until(() => { if (state.roads.length) game.switchboard.take(0); return !!state.job; }, 5);
		expect([row(), state.picks]).toEqual([five, picks]);
		game = await reopen(1);
		await until(() => game.switchboard.switchable, 60);
		game.switchboard.takeOut();
		await wait(0.1);
		expect([game.switchboard.clean, game.switchboard.switches!.state.row, game.switchboard.switches!.state.picks]).toEqual([{ now: 5, best: 5 }, 5, [...picks]]);
	});
	test('every single thing that happens is drawn once, at 30 frames a second or at 12', async () => {
		const kinds = new Set<string>();
		for (const rate of [30, 12]) {
			const happened: Clack[] = [], drawn: Clack[] = [];
			let game: Game | null = null, latest = 0;
			// The game takes its steps in a frame, and then the page draws what there is. A phone gives the time of each in whole milliseconds, so there are one, two or three steps to one at 30.
			vi.stubGlobal('requestAnimationFrame', (go: (t: number) => void) => setTimeout(() => { go(Math.round(Date.now())); const board = game?.switchboard.switches; if (board) { drawn.push(...board.news()); latest += board.state.happened.length; } }, 1000 / rate));
			trying();
			game = await open(NOON);
			await take(game);
			const board = game.switchboard.switches!, went = board.step.bind(board), away = board.putAway.bind(board);
			board.step = (dt) => { const all = went(dt); happened.push(...all); return all; };
			board.putAway = (why) => { const all = away(why); happened.push(...all); return all; };
			await until(() => { if (game!.switchboard.choices.length || board.state.roads.length) game!.switchboard.take(0); for (const [i] of board.line.entries()) if (board.state.growth.some((g) => g.on === i)) board.cut(i); return !!game!.switchboard.result; }, 900);
			await wait(0.2);
			for (const h of happened) kinds.add(h.type);
			expect(drawn).toEqual(happened);
			// Looking only at the latest step would have lost a good few of them.
			expect([rate, latest < happened.length * 0.8]).toEqual([rate, true]);
			vi.clearAllTimers();
		}
		expect([...kinds]).toEqual(expect.arrayContaining(['cut', 'waits', 'gone', 'marked', 'kept', 'missed']));
	});
	/** The board out, with the question answered: the way whose next train comes second, or first. */
	const goes2 = async (game: Game, second = true, station = HOME) => {
		for (let i = 0; i < 60; i++) {
			game.test.switchAt(station);
			const [a, b] = game.switchboard.asking.map(({ way }) => game.switchboard.awaited.find((x) => x.direction === way)!).sort((a, b) => a.left - b.left);
			// The first one's in and out again with time to spare before the second.
			if (a && b && a.left > 40 && b.left - a.left > 50) { await goes_(game, (second ? b : a).direction); return { other: second ? a : b, hers: second ? b : a }; }
			await wait(15);
		}
		throw new Error('Nothing both ways');
	};
	test('it asks which way she\'s going, and nothing starts until she\'s said', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		game.test.switchAt(HOME);
		const { state } = game.switchboard.switches!;
		expect(game.switchboard.asking.map((a) => [a.way, a.to])).toEqual([[0, 'Bowdoin'], [1, 'Wonderland']]);
		// The trains go on coming, and none of them's hers.
		const where = game.switchboard.switches!.lamps.map((l) => l.on + l.at);
		await wait(30);
		expect([game.screen, state.time, state.job, state.growth, mine(game)]).toEqual(['switchboard', 0, null, [], undefined]);
		expect(game.switchboard.switches!.lamps.map((l) => l.on + l.at)).not.toEqual(where);
		// A row on the sign says as much as either of the two.
		const row = game.switchboard.awaited.find((a) => a.direction === 1)!;
		game.switchboard.awaits(row.service);
		expect([game.switchboard.asking, mine(game).service, game.switchboard.switches!.way]).toEqual([[], row.service, 1]);
		await until(() => !!state.job, 5);
	});
	test('the other way\'s train comes, opens and goes, and she plays on. Hers puts it away', async () => {
		trying();
		const game = await open(NOON), { other, hers } = await goes2(game), { state } = game.switchboard.switches!;
		let opened = false, round: unknown = null;
		await until(() => { still(game); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); expect([game.screen, mine(game).service]).toEqual(['switchboard', hers.service]); if (game.message === `${other.to} train`) { opened = true; round ??= state.job; } return opened && !game.switchboard.awaited.some((a) => a.service === other.service); }, 300);
		// The round that was on as it opened went on to its end.
		await until(() => { still(game); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return state.job !== round && !!state.job; }, 200);
		expect(game.switchboard.clean.now).toBeGreaterThan(0);
		await until(() => { still(game); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!game.switchboard.result; }, 400);
		expect(game.switchboard.result!.to).toBe(hers.to);
		await until(() => game.screen === 'play', 3);
		await until(() => game.trains.board[0]!.here === true, 3);
		expect(game.trains.board[0]!.to).toBe(hers.to);
	});
	test('it stays that way: taken out again, after one she let go, and after the page has gone', async () => {
		trying();
		let game = await open(NOON);
		const { hers } = await goes2(game);
		game.switchboard.putDown();
		game.switchboard.switchable = true;
		game.switchboard.takeOut();
		expect([game.switchboard.asking, mine(game).service]).toEqual([[], hers.service]);
		await until(() => { still(game); if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); return game.screen === 'play'; }, 600);
		await until(() => game.message === `${hers.to} train`, 12);
		await until(() => game.switchboard.switchable, 90);
		game.switchboard.takeOut();
		expect([game.switchboard.asking, mine(game).direction, mine(game).service === hers.service]).toEqual([[], hers.direction, false]);
		game = await reopen();
		await until(() => game.switchboard.switchable, 90);
		game.switchboard.takeOut();
		expect([game.switchboard.asking, mine(game).direction]).toEqual([[], hers.direction]);
	});
	test('a wait saved before it ever asked still opens, and it asks', async () => {
		trying();
		let game = await open(NOON);
		await goes2(game);
		await until(() => { still(game); return game.switchboard.choices.length > 0; }, 400);
		game.switchboard.take(0);
		await wait(0.1);
		const { picks } = game.switchboard.switches!.state, old = JSON.parse(kept.get('minor-delays.save.try')!);
		expect(old.wait.way).toEqual(game.switchboard.switches!.way);
		delete old.wait.way;
		kept.set('minor-delays.save.try', JSON.stringify(old));
		game = await reopen(1);
		await until(() => game.switchboard.switchable, 90);
		game.switchboard.takeOut();
		expect([game.switchboard.switches!.state.picks, game.switchboard.asking.length]).toEqual([picks, 2]);
	});
	test.each([[stations[0]!.id, 1], [stations.at(-1)!.id, 0]] as const)('at the end of the line there\'s only one way to go, so it doesn\'t ask: %s', async (station, way) => {
		trying();
		const game = await open(NOON);
		for (let i = 0; i < 40; i++) { game.test.switchAt(station); if (game.screen === 'switchboard' && mine(game).left > 100) break; await wait(15); }
		expect([game.screen, game.switchboard.asking, mine(game).direction]).toEqual(['switchboard', [], way]);
		await until(() => { const { job, roads } = game.switchboard.switches!.state; return !!job || roads.length > 0; }, 90);
	});
	test('with the last one gone one way, and one still to come the other, it doesn\'t ask', async () => {
		trying();
		for (let late = Date.parse('2026-07-15T04:00:00Z'), i = 0; i < 40; i++, late += 3 * 6e4) {
			const game = await open(new Date(late).toISOString());
			game.test.switchAt(HOME);
			if (game.screen === 'switchboard' && !game.closed && !game.switchboard.asking.length) {
				// There may be one in the morning the other way, but that isn't hers.
				expect([mine(game), mine(game).left < 3600]).toEqual([game.switchboard.awaited[0], true]);
				expect(game.switchboard.awaited.filter((a) => a.direction !== mine(game).direction && a.left < 3 * 3600)).toEqual([]);
				return;
			}
			vi.clearAllTimers();
		}
		throw new Error('Never only one way');
	});
	test('skipping to a train says which way she\'s going', async () => {
		trying();
		let game = await open(NOON);
		const { other } = await goes2(game);
		game.switchboard.putDown();
		game.trains.skips = peek(game).skips = 2;
		await until(() => game.trains.skippable.length > 0, 60);
		const to = game.trains.skippable.find((t) => t.to === other.to)!;
		game.trains.skip();
		await until(() => game.settled, 2);
		game.trains.skipTo(to.trip);
		expect(game.switchboard.switches!.way).toBe(other.direction);
	});
	test('trying it out opens on the question, with trains both ways, and the first in is either way', async () => {
		const first = new Set<number>();
		trying();
		const game = await open(NOON);
		for (let i = 0; i < 12; i++) { game.test.switchFor(HOME, 5); expect([game.screen, game.switchboard.asking.length]).toEqual(['switchboard', 2]); const [a, ...rest] = game.switchboard.awaited; first.add(a!.direction); expect(Math.min(...[a!, ...rest].map((x) => Math.abs(x.left - 300)))).toBeLessThan(10); }
		expect(first.size).toBe(2);
	});
	test('two taps between two frames both count', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		const { state } = game.switchboard.switches!;
		await until(() => !!state.job, 5);
		still(game);
		game.switchboard.switches!.cut(1); game.switchboard.switches!.cut(3);
		await wait(0.1);
		expect(state.dark.map((d) => d > 0).flatMap((d, i) => (d ? [i] : []))).toEqual([1, 3]);
	});
	const away_ = [['at home', HOME], ['out on the line', OUT]] as const;
	test.each(away_)('what turns up is hers the moment it does: %s', async (_, station) => {
		trying();
		let game = await open(NOON);
		await take(game, station);
		const has = () => game.save.purse.cents + peek(game).found.reduce((sum, f) => sum + f.worth, 0), { cents } = game.save.purse;
		expect(game.switchboard.marks).toEqual({ on: 0, of: 3, won: false });
		game.switchboard.switches!.state.row = 2; game.switchboard.clean.now = 2;
		await until(() => !!game.switchboard.switches!.state.job, 5);
		await until(() => { still(game); return game.switchboard.clean.now === 3; }, 400);
		const got = has() - cents;
		expect([got > 0, game.news.startsWith('A fare card'), game.switchboard.marks]).toEqual([true, true, { on: 3, of: 3, won: true }]);
		// Once is enough, and no more than twice on one wait however often the page goes.
		game = await reopen();
		expect(has() - cents).toBe(got);
		await until(() => game.switchboard.switchable, 60);
		game.switchboard.takeOut();
		expect(game.switchboard.marks).toEqual({ on: 0, of: 3, won: false });
		for (const [row, marks] of [[5, { on: 3, of: 3, won: true }], [8, null]] as const) {
			const was = has();
			await until(() => { if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); return !!game.switchboard.switches!.state.job; }, 10);
			game.switchboard.switches!.state.row = row; game.switchboard.clean.now = row;
			await until(() => { still(game); return game.switchboard.clean.now > row; }, 400);
			expect([has() > was, game.switchboard.marks]).toEqual([row === 5, marks]);
		}
	});
	test.each(away_)('what she\'s picked, and a train she\'s cleaned, are still there after the page has gone: %s', async (_, station) => {
		trying();
		let game = await open(NOON);
		await take(game, station);
		// There's time for a few before the farthest one.
		game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
		await until(() => { still(game); return game.switchboard.choices.length > 0; }, 400);
		const [one, two] = game.switchboard.choices.map((c) => c.name);
		// Before she's picked, she still can.
		game = await reopen();
		await until(() => game.switchboard.switchable, 60);
		game.switchboard.takeOut();
		await wait(0.6);
		expect(game.switchboard.choices.map((c) => c.name)).toEqual([one, two]);
		game.switchboard.take(1);
		await wait(0.1);
		const { picks } = game.switchboard.switches!.state;
		expect(picks.map((id) => game.world.switchboards.picks[id]!.name)).toEqual([two]);
		// Another round, and by the end of it there's nothing left on the next few trains.
		const { switchboard: { clean } } = game;
		await until(() => { still(game); for (const { service } of game.switchboard.awaited) game.switchboard.switches!.state.trains[service]!.was = 1; if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); return game.switchboard.clean !== clean; }, 400);
		const { jobs } = game.switchboard.switches!.state;
		game = await reopen(1);
		expect([game.screen, game.switchboard.switches?.state.picks, game.switchboard.switches?.state.jobs]).toEqual(['play', picks, jobs]);
		// She needn't take the board out again to have it.
		await until(() => / train$| both ways$/.test(game.message), 400);
		const { to } = game.trains.board.find((r) => r.here)!;
		expect(game.trains.cars.every((c) => c.prize)).toBe(true);
		await onTo(game, to);
		const { fight, train, found } = peek(game), { lit, growth } = fightContent.shifts.loads[train!.load]!;
		if (lit === 'sit' && fight!.calm) expect(found.length).toBe(1); else expect(fight!.load / growth).toBeCloseTo(0.75);
	});
	test('much later, or somewhere else, it\'s another wait. Going under the station and back isn\'t', async () => {
		trying();
		const BELOW = Object.keys(fightContent.beyond).find((id) => !fightContent.beyond[id]!.lights)!, picked = async (game: Game) => { await until(() => { still(game); if (game.switchboard.choices.length) game.switchboard.take(0); return game.switchboard.switches!.state.picks.length > 0; }, 400); return [...game.switchboard.switches!.state.picks]; };
		let game = await open(NOON);
		await take(game, BELOW);
		const picks = await picked(game);
		game.switchboard.putDown();
		const { uses } = game.content.rooms[peek(game).fight!.room]!, stairs = uses!.find((u) => u.does === 'down')!;
		Object.assign(peek(game).fight!.player, { x: stairs.x, y: stairs.y + 8 });
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect([peek(game).fight!.kind, game.switchboard.switches]).toEqual(['beyond', null]);
		const up = game.content.rooms[peek(game).fight!.room]!.uses!.find((u) => u.does === 'up')!;
		peek(game).fight!.growth = [];
		Object.assign(peek(game).fight!.player, { x: up.x, y: up.y + 8 });
		settle(game);
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect([peek(game).fight!.kind, game.switchboard.switches!.state.picks]).toEqual(['stop', picks]);
		game = await reopen(60 * 60);
		expect([peek(game).fight!.kind, game.switchboard.switches, game.save.wait]).toEqual(['stop', null, undefined]);
		// A trip that's over takes it along.
		await take(game);
		await picked(game);
		expect(game.save.wait).toBeDefined();
		game.giveUp();
		game.quit();
		expect([game.switchboard.switches, game.save.wait]).toEqual([null, undefined]);
	});

	test('each train says what it\'s worth before anything\'s been done to it', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		for (const a of game.switchboard.awaited) expect([a.aboard > 0, a.prize, a.worth?.says]).toEqual([true, null, expect.stringMatching(/^(25% less growth|1 more \w+)$/)]);
	});
	/** Walks onto the train to there. */
	const onTo = async (game: Game, to: string) => { stand(game); const key = onto(game, to); game.controls.key(key, true); await until(tend(game, () => game.title.startsWith('Next stop')), 15); game.controls.key(key, false); };
	test.each([[0, 'second', 'hers'], [1500, 'first', 'other'], [0, 'neither', 'hers'], [1500, 'neither', 'other']] as const)('with two in at once, what she\'s earned goes with the train she earned it on: %i ms apart, she says the %s is hers, and boards %s', async (apart, says, boards) => {
		trying();
		feed = real();
		const game = await open(EVENING);
		await take(game);
		const [a, b] = game.trains.board.filter((r, i, all) => all.findIndex((o) => o.right === r.right) === i), shift = game.switchboard.awaited.find((x) => x.to === a!.to)!.left - game.switchboard.awaited.find((x) => x.to === b!.to)!.left;
		// The second one's moved up until it's right behind the first.
		feed = real(undefined, live((all) => ({ ...all, data: all.data.map((d) => (d.relationships.trip.data.id === b!.trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) + shift * 1e3 + apart).toISOString() : v])) } : d)) })));
		const { state } = game.switchboard.switches!, calm = () => { state.growth = []; state.next = 9; };
		await until(() => { calm(); const [x, y] = game.switchboard.awaited; return !!y && y.left - x!.left < 2; }, 40);
		if (says !== 'neither') game.switchboard.awaits(game.switchboard.awaited[says === 'first' ? 0 : 1]!.service);
		await until(() => { calm(); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!state.job?.last; }, 400);
		const hers = game.switchboard.awaited.find((x) => x.service === state.job!.trains[0]!.train)!, other = game.switchboard.awaited.find((x) => x.direction !== hers.direction)!;
		await until(() => { calm(); for (const [id, t] of Object.entries(state.trains)) t.now = id === hers.service ? 0 : t.was; return !!game.switchboard.result; }, 400);
		expect(game.switchboard.result).toEqual({ to: hers.to, clean: true, says: `${hers.to} train: 25% less growth.` });
		await until(() => game.screen === 'play', 2);
		// Both of them are standing there, and only one has less on it.
		await until(() => /^Trains both ways$| train$/.test(game.message), 12);
		expect(game.trains.board.filter((r) => r.here).map((r) => r.to).sort()).toEqual([hers.to, other.to].sort());
		// The sign has the number of any she's looked after, on its own line.
		await until(() => game.trains.board.filter((r) => r.here).every((r) => r.when === 'Boarding'), 6);
		const { numbers } = game.switchboard.switches!;
		expect(new Map(game.trains.board.filter((r) => r.here).map((r) => [r.to, r.number]))).toEqual(new Map([hers, other].map((x) => [x.to, numbers[x.service]])));
		// The recording has the first one's cars, and none for the second.
		expect([a, b].map((r) => fronts.has(r!.trip))).toEqual([true, false]);
		expect(fronts.get(game.trains.board.find((r) => r.to === hers.to)!.trip)).toBe(numbers[hers.service]);
		expect((await reads('Hud', game)).match(/Boarding( Train \d+)?/g)).toEqual(game.trains.board.filter((r) => r.here).map((r) => `Boarding${r.number ? ` Train ${r.number}` : ''}`));
		const to = boards === 'hers' ? hers.to : other.to;
		await onTo(game, to);
		const { fight, train } = peek(game);
		expect(game.line.stations.find((st) => st.id === train!.to)!.name).toBe(to);
		expect(fight!.load / fightContent.shifts.loads[train!.load]!.growth).toBeCloseTo(boards === 'hers' ? 0.75 : 1);
	});
	test('one the other way that turns out to be sooner than hers comes and goes behind the board', async () => {
		trying();
		feed = live();
		const game = await open(EVENING);
		await take(game);
		await last(game);
		const { state } = game.switchboard.switches!, hers = mine(game), other = game.trains.board.find((r) => r.right !== !!hers.direction)!, off = game.switchboard.awaited.find((a) => a.to === other.to)!.left;
		state.row = 4; state.trains[hers.service]!.now = 1;
		// The other's half a minute before hers now.
		feed = live((all) => ({ ...all, data: all.data.map((d) => (d.relationships.trip.data.id === other.trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) - (off - hers.left + 25) * 1e3).toISOString() : v])) } : d)) }));
		let opened = false;
		await until(() => { state.growth = []; state.next = 9; opened ||= game.message === `${other.to} train`; return game.screen === 'play'; }, 200);
		expect([opened, state.job]).toEqual([true, null]);
		await until(() => game.message === `${hers.to} train`, 12);
	});
	test('when it\'s another train she\'s seeing in as hers comes, she\'s told what she\'s got for hers, and it costs her nothing', async () => {
		const { game, to, has } = await nearly(1), { state, lamps } = game.switchboard.switches!, other = lamps.find((l) => l.id !== state.job!.trains[0]!.train && l.next.some((n) => n.left > 15))!, { to: there, left } = other.next.find((n) => n.left > 15)!;
		state.row = 4;
		Object.assign(state.job!, { trains: [{ train: other.id, to: there, left, had: 0 }], left, last: false });
		await until(() => { has(1); return game.screen === 'play'; }, 10);
		expect([game.switchboard.result, game.news, state.row]).toEqual([null, `${to} train: 15% less growth.`, 4]);
	});
	test('it asks the MBTA for no more than the platform does, and never for the cars on their own', async () => {
		trying();
		feed = real();
		const asks = async (out: boolean) => {
			const game = await open(EVENING);
			game.begin();
			asked = [];
			for (let i = 0; i < 200; i++) { if (out && game.switchboard.switchable) game.switchboard.takeOut(); if (game.screen === 'switchboard') still(game); await wait(1); }
			vi.clearAllTimers();
			return ['predictions', 'vehicles', 'alerts'].map((k) => asked.filter((a) => a === k).length);
		}, without = await asks(false);
		// Three a minute for where the trains are.
		expect(without[0]).toBeGreaterThan(8);
		expect(without[0]).toBeLessThanOrEqual(11);
		expect(without[1]).toBe(0);
		expect(await asks(true)).toEqual(without);
	});
	describe('real train numbers', () => {
		const turned = (v: Running) => ({ ...v, attributes: { ...v.attributes, carriages: v.attributes.carriages.toReversed() } });
		const known = async () => { trying(); feed = real(); const game = await open(EVENING); await take(game); return game; };
		const trip = (game: Game, service: string) => game.switchboard.switches!.lamps.find((l) => l.id === service)?.trip ?? '';
		/** Goes on for some seconds, clean all the way, and has every round she's had: its train, the number it started with, and any it had after that. */
		const rounds = async (game: Game, seconds: number, then: () => void = () => {}) => {
			const all: { train: string; trip: string; names: Set<string | undefined> }[] = [], { state, numbers } = game.switchboard.switches!;
			let job: typeof state.job = null;
			for (let i = 0; i < seconds * 10 && game.screen === 'switchboard' && !game.switchboard.result; i++) {
				if (state.job && state.job !== job) all.push({ train: state.job.trains[0]!.train, trip: trip(game, state.job.trains[0]!.train), names: new Set() });
				job = state.job;
				if (job) all.at(-1)!.names.add(numbers[job.trains[0]!.train]);
				still(game);
				if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0);
				then();
				await wait(0.1);
			}
			return all;
		};
		test('it\'s there from the first round of a first wait', async () => {
			trying();
			feed = real();
			const game = await open(EVENING);
			game.begin();
			await wait(1);
			game.switchboard.takeOut();
			expect(game.screen).toBe('switchboard');
			game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
			const all = await rounds(game, 220);
			expect(all.length).toBeGreaterThan(2);
			// Each has the number on the train's front to the end, or none if it's only just turned around.
			for (const { trip, names } of all) expect([...names]).toEqual([fronts.get(trip)]);
			expect(all.filter((r) => r.names.has(undefined)).length).toBeLessThan(all.length / 2);
			expect(asked).not.toContain('vehicles');
		});
		test('one that turns up halfway through a round waits for the next, and then it\'s the same whatever the feed says', async () => {
			trying();
			feed = live();
			const game = await open(EVENING);
			await take(game);
			game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
			const { state, numbers } = game.switchboard.switches!;
			// A round with a train that would have a number, and long enough for the feed to say so before it's over.
			await until(() => { still(game); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!state.job && state.job.left > 30 && fronts.has(trip(game, state.job.trains[0]!.train)); }, 400);
			// As soon as one's known they're all the other way round.
			feed = real();
			const all = await rounds(game, 200, () => { if (Object.keys(numbers).length) feed = real(turned); }), was = { ...numbers }, named = all.filter((r) => !r.names.has(undefined));
			expect(all.map((r) => r.names.size)).toEqual(all.map(() => 1));
			expect([...all[0]!.names]).toEqual([undefined]);
			expect([...named[0]!.names]).toEqual([fronts.get(named[0]!.trip)]);
			for (const { train, names } of named.slice(1)) expect([...names]).toEqual([was[train]]);
			feed = null;
			await wait(120);
			expect(numbers).toMatchObject(was);
			expect(game.trains.source).toBe('On the timetable');
		});
		test('one that turns up during her own train\'s round is on the sign when that\'s in', async () => {
			trying();
			feed = live();
			const game = await open(EVENING);
			await take(game);
			await last(game);
			const { state, numbers } = game.switchboard.switches!, { train } = state.job!.trains[0]!, front = fronts.get(trip(game, train));
			expect([front, numbers[train]]).toEqual([expect.any(String), undefined]);
			feed = real();
			await until(() => { still(game); expect(game.switchboard.result ? front : undefined).toBe(numbers[train]); return !!game.switchboard.result; }, 200);
			await until(() => game.trains.board.some((r) => r.here), 6);
			expect(game.trains.board.find((r) => r.here)!.number).toBe(front);
			expect(game.save.wait!.numbers[train]).toBe(front);
		});
		test('it\'s kept with what she\'s won', async () => {
			let game = await known();
			game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
			await until(() => { still(game); if (game.switchboard.choices.length || game.switchboard.switches!.state.roads.length) game.switchboard.take(0); return Object.keys(game.save.wait?.numbers ?? {}).length > 0; }, 400);
			const numbers = { ...game.save.wait!.numbers };
			game = await reopen(1);
			expect(game.switchboard.switches!.numbers).toEqual(numbers);
		});
		const none: Record<string, typeof feed> = {
			'on the timetable': null,
			'with no cars from the feed': real((v) => ({ ...v, attributes: { ...v.attributes, carriages: [] } })),
			'with only other trains\' cars': real((v) => { v.relationships.trip.data!.id = `not-${v.relationships.trip.data!.id}`; return v; })
		};
		test.each(Object.keys(none))('%s, nothing has a number', async (how) => {
			trying();
			feed = none[how]!;
			const game = await open(EVENING);
			await take(game);
			const all = await rounds(game, 90);
			expect(all.length).toBeGreaterThan(0);
			expect(game.switchboard.switches!.numbers).toEqual({});
		});
	});
	test('what she did to a train is still done if she stops early, and it says what she\'d get before she boards', async () => {
		trying();
		const game = await open(NOON);
		await take(game);
		const { service, to } = mine(game), board = game.switchboard.switches!;
		await wait(1);
		Object.assign(board.state.trains[service]!, { now: 0 });
		board.state.growth = [];
		await wait(0.6);
		expect(mine(game).prize).not.toBeNull();
		game.switchboard.putDown();
		game.switchboard.switchable = true;
		game.switchboard.takeOut();
		expect(board).toBe(game.switchboard.switches);
		game.switchboard.putDown();
		await until(() => game.trains.cars.length === 2, 400);
		expect(game.trains.cars.every((c) => c.prize)).toBe(true);
		expect(await reads('Hud', game)).toContain(game.trains.cars[0]!.prize!.mark);
		await until(() => game.message === `${to} train`, 10);
	});
	test.each(['', '?test'])('there\'s one on any lit platform: "%s"', async (search) => {
		vi.stubGlobal('location', { ...location, search });
		const game = await open(NOON);
		await until(() => game.trains.board.some((r) => !r.here) && !game.trains.board[0]!.here, 60);
		await wait(1.2);
		expect([game.switchboard.switchable, (await reads('Hud', game)).includes('Switchboard')]).toEqual([true, true]);
		game.switchboard.takeOut();
		expect([game.screen, !!game.switchboard.switches]).toEqual(['switchboard', true]);
		game.switchboard.putDown();
	});
	test('leave it alone and a ride\'s just as it was', async () => {
		vi.stubGlobal('location', { ...location, search: '' });
		const game = await open(NOON);
		await until(() => game.trains.cars.length === 2, 900);
		const sign = await reads('Hud', game), { trains: { cars } } = game;
		expect(cars.map((c) => c.prize)).toEqual([null, null]);
		expect(sign).not.toMatch(/less|more|%|\+1/);
		await until(() => game.message.endsWith(' train'), 10);
		await ride(game);
		// Exactly as much growth as a car that full has always had, and nothing in her pocket.
		const { fight, train, found } = peek(game), loads = Object.values(fightContent.shifts.loads);
		expect(train).not.toBeNull();
		expect(loads.map((l) => l.growth)).toContain(fight!.load);
		expect(fight!.load).toBe(fightContent.shifts.loads[train!.load]!.growth);
		expect(found).toEqual([]);
	});

});

describe('shuttle buses', () => {
	const [HERE, OUT, WHOLE, LATER] = shuttles.data as unknown as [Raw, Raw, Raw, Raw], ids = stations.map((s) => s.id), from = 'place-mvbcl', name = (i: number) => stations[i]!.name, start = ids.indexOf(from);
	type Raw = (typeof shuttles.data)[number];
	const REAL = 'minor-delays.save', SAID = /shuttle|buses|\bbus\b/i;
	let posted: Raw[];
	const trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	beforeEach(() => { posted = []; trying(); feed = (url) => (url.includes('/alerts') ? { data: posted } : live()(url)); kept.set(REAL, JSON.stringify({ version: 2, lit: ids, quiet: true, built: UP })); });
	/** The MBTA posts these and nothing else, and the game's heard. */
	const post = async (game: Game, ...now: Raw[]) => { posted = now; await wait(75); heard(game); await wait(1.5); };
	/** Walks her to the way up and uses it. If the stairs go somewhere else too, she says it's the bus she wants. */
	const up = async (game: Game) => { if (game.content.rooms[peek(game).fight!.room]!.uses?.some((u) => u.shares)) { const screen = await onto(game); if (screen !== 'stairs') return ''; game.goUp(true); game.settled = true; return 'Shuttle bus'; } const f = peek(game).fight!, u = game.content.rooms[f.kind === 'stop' ? f.room : 'home']!.uses!.find((u) => u.does === 'bus')!; Object.assign(f.player, { x: u.x, y: u.y }); await wait(0.3); const { near } = game; if (near) { game.use(); await wait(0.5); game.settled = true; } return near; };
	const at = async (station: string, ...now: Raw[]) => { posted = now; const game = await open(NOON); heard(game); if (station !== HOME) { game.test.visit(station, []); game.save.lit = [...ids]; peek(game).lit = [...ids]; await wait(1); heard(game); } await wait(75); heard(game); await wait(1.5); return game; };
	/** The lights are out at one, so a bus stops there. */
	const darken = (game: Game, id: string) => { game.save.lit = ids.filter((i) => i !== id); peek(game).lit = [...game.save.lit]; };
	/** The first one, listing only these stations. */
	const listing = (...some: number[]): Raw => ({ ...OUT, attributes: { ...OUT.attributes, informed_entity: some.map((i) => ({ ...OUT.attributes.informed_entity[0]!, stop: ids[i]! })) } });
	/** Everybody's off and it's there. */
	const arrive = async (game: Game) => { heal(game); await finish(game); game.settled = true; };

	test('she walks up the stairs before she\'s on it, and only once', async () => {
		const game = await at(HOME, HERE);
		await up(game);
		game.catch(1);
		await wait(0.5);
		expect([peek(game).fight!.kind, game.near]).toEqual(['home', '']);
		// Whatever's pressed on the way up.
		game.use(); game.use();
		expect(game.screen).toBe('play');
		await wait(1);
		expect([peek(game).fight!.kind, peek(game).phase]).toEqual(['bus', 'fight']);
	});
	/** The stairs at home that go to a room too, and the key that walks her onto them. */
	const [ROOM, FOOT] = Object.entries(fightContent.rooms).flatMap(([id, r]) => (r.open ? Object.values(r.leads!).map((l) => [id, l] as const) : []))[0]!, ONTO = FOOT.way === 'right' ? 'KeyD' : 'KeyA';
	const onto = async (game: Game, down = 0) => { Object.assign(peek(game).fight!.player, { x: FOOT.x + (FOOT.way === 'right' ? -24 : 24), y: FOOT.y + down }); game.controls.key(ONTO, true); await until(() => game.screen !== 'play' || peek(game).fight!.room === ROOM, 5); game.controls.key(ONTO, false); game.settled = true; return game.screen; };
	test('at home they go to the break room as well, so she\'s asked which, and there\'s no button', async () => {
		const game = await at(HOME, HERE), f = () => peek(game).fight!, { width } = f(), use = game.content.rooms.home!.uses!.find((u) => u.does === 'bus')!;
		Object.assign(f().player, { x: use.x, y: use.y });
		await wait(0.3);
		expect(game.near).toBe('');
		// From anywhere up to where the way round the front starts.
		expect([await onto(game), await reads('Between', game)]).toEqual(['stairs', expect.stringMatching(/Up the stairs Stay Shuttle bus Break room/)]);
		game.resume();
		expect(await onto(game, 28)).toBe('stairs');
		// She stays, and she's not asked again till she's let go.
		game.resume();
		await wait(0.1);
		expect([game.screen, f().room]).toEqual(['play', 'home']);
		game.controls.key(ONTO, true);
		await until(() => game.screen === 'stairs', 2);
		game.settled = true;
		game.resume();
		await wait(0.5);
		expect([game.screen, f().room]).toEqual(['play', 'home']);
		await onto(game);
		game.goUp(false);
		await until(() => f().room === ROOM, 5);
		expect([game.screen, f().room, peek(game).phase]).toEqual(['play', ROOM, 'fight']);
		// Round the front is the tunnel.
		Object.assign(f().player, { x: FOOT.at!.x + (FOOT.way === 'right' ? 14 : -14), y: FOOT.at!.y });
		game.controls.key(ONTO === 'KeyD' ? 'KeyA' : 'KeyD', true);
		await until(() => f().room === 'home', 5);
		game.controls.key(ONTO === 'KeyD' ? 'KeyA' : 'KeyD', false);
		for (const y of [f().bottom - 4, f().bottom - 16]) {
			Object.assign(f().player, { x: FOOT.x + (FOOT.way === 'right' ? -30 : 30), y });
			game.controls.key(ONTO, true);
			await until(() => game.screen !== 'play', 8);
			game.controls.key(ONTO, false);
			expect([game.screen, FOOT.way === 'right' ? f().player.x > width - 30 : f().player.x < 30]).toEqual(['walk', true]);
			game.settled = true;
			game.resume();
			await wait(0.2);
		}
	});
	test('she says the bus, and then which way', async () => {
		const game = await at(HOME, HERE);
		await onto(game);
		game.goUp(true);
		expect([game.screen, game.alerts.buses.length]).toEqual(['bus', 2]);
		game.settled = true;
		game.catch(1);
		await wait(1.5);
		expect([peek(game).fight!.kind, game.title]).toEqual(['bus', 'Next stop Aquarium']);
	});
	test('on any other day nobody asks', async () => {
		const game = await at(HOME);
		expect(await onto(game)).toBe('play');
		expect(peek(game).fight!.room).toBe(ROOM);
	});
	test('it can be called off while she\'s being asked', async () => {
		const end = Date.parse(NOON) + 3e5, game = await at(HOME, { ...HERE, attributes: { ...HERE.attributes, active_period: [{ ...HERE.attributes.active_period[0]!, end: new Date(end).toISOString() }] } });
		expect(await onto(game)).toBe('stairs');
		await wait((end - Date.now()) / 1e3 + 5);
		expect([game.screen, peek(game).fight!.room]).toEqual(['play', 'home']);
	});
	test('the alert can end while she\'s on the stairs, and she\'s still on the platform', async () => {
		const end = Date.parse(NOON) + 3e5, game = await at(HOME, { ...HERE, attributes: { ...HERE.attributes, active_period: [{ ...HERE.attributes.active_period[0]!, end: new Date(end).toISOString() }] } });
		await wait((end - Date.now()) / 1e3 - 0.8);
		await up(game);
		game.catch(1);
		const stairs = () => peek(game).fight!.things.some((t) => UPSTAIRS.includes(t.kind));
		await wait(0.9);
		expect([Date.now() > end, stairs()]).toEqual([true, true]);
		await wait(1.5);
		expect([peek(game).fight!.kind, game.screen, stairs(), game.near === 'Shuttle bus']).toEqual(['home', 'play', false, false]);
	});
	test('the sign says so, there are no trains that way, and she can go up and get on', async () => {
		const real = kept.get(REAL), game = await at(HOME, HERE);
		expect(game.trains.board.filter((r) => !r.here)).toEqual([]);
		expect(game.alerts.shuttle).toBe('Shuttle buses replace trains and some riders between Government Center and Airport.');
		expect(await reads('Hud', game)).toContain(game.alerts.shuttle);
		// No minutes for it anywhere, because the feed has none.
		expect(game.alerts.shuttle).not.toMatch(/\d/);
		expect(await up(game)).toBe('Shuttle bus');
		expect(game.screen).toBe('bus');
		expect(await reads('Between', game)).toMatch(/Shuttle bus Stay Aquarium.* Government Center/);
		game.resume();
		expect(game.screen).toBe('play');
		await up(game);
		game.catch(1);
		await wait(1.5);
		expect([peek(game).fight!.kind, game.title]).toEqual(['bus', 'Next stop Aquarium']);
		await arrive(game);
		expect([peek(game).at.station, game.trains.cars.map((c) => [c.name, c.to])]).toEqual(['place-aqucl', [['Shuttle bus', 'Maverick']]]);
		expect(await reads('Between', game)).toContain('Shuttle bus');
		game.getOff();
		await wait(1);
		expect(peek(game).fight!.kind).not.toBe('bus');
		expect(kept.get(REAL)).toBe(real);
	});
	test('it\'s read out in the words on the sign', async () => {
		posted = [HERE];
		const game = await open(NOON);
		await until(() => game.screen === 'notice', 90);
		expect(await reads('NoticeBooth', game)).toContain(`${lines.get(LINE)!.line.name}: Shuttle buses replace trains and some riders between Government Center and Airport.`);
		expect(game.alerts.fresh.rows).toHaveLength(1);
		heard(game);
		await wait(75);
		expect(game.screen).toBe('play');
	});
	test('it ends where the stretch does, and the trains are back', async () => {
		const game = await at(ids[start + 2]!, OUT);
		expect([game.alerts.buses.map((b) => b.to), peek(game).at.station]).toEqual([[name(start + 3), name(start)], ids[start + 2]]);
		await up(game);
		game.catch(1);
		await wait(1.5);
		await arrive(game);
		expect([peek(game).at.station, game.trains.cars]).toEqual([ids[start + 3], []]);
		game.getOff();
		await wait(75);
		expect(game.alerts.buses.map((b) => b.to)).toEqual([name(start)]);
		expect(game.trains.board.every((r) => r.right || r.here)).toBe(true);
	});
	test.each([['it answers every time', false], ['it stops answering once she\'s on', true]])('however long she\'s been riding, the train ends where the board said it would, when %s', async (_, down) => {
		const first = start + 3, game = await at('place-state', listing(first, ids.length - 1)), from = Date.now();
		game.save.lit = [HOME, 'place-state']; peek(game).lit = [...game.save.lit];
		const [to] = [...new Set(game.trains.board.filter((r) => r.right).map((r) => r.to))];
		expect(to).toBe(name(first));
		await ride(game, 0, to);
		if (down) { const was = feed!; feed = (url) => { if (url.includes('/alerts')) throw new Error('Too many requests'); return was(url); }; }
		const seen: number[] = [], all: number[] = [];
		for (let i = 0; i < 8 && game.screen !== 'end'; i++) {
			asked = [];
			for (let t = 0; t < 70; t++) { Object.assign(peek(game).fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null, left: Math.max(5, peek(game).fight!.left) }); heal(game); await wait(1); }
			await finish(game);
			await wait(1.5);
			all.push(asked.length / ((70 + 5) / 60));
			seen.push(ids.indexOf(peek(game).at.station));
			if (!game.trains.cars.length || game.trains.cars.some((c) => c.name === 'Shuttle bus')) break;
			game.settled = true;
			game.onward(0);
			await wait(1);
		}
		expect(Date.now() - from).toBeGreaterThan(4 * 6e4);
		expect(seen).toEqual(Array.from({ length: first - ids.indexOf('place-state') }, (_, i) => ids.indexOf('place-state') + 1 + i));
		expect(game.trains.cars.map((c) => c.name)).toEqual(['Shuttle bus']);
		// It's 20 a minute at most, and other things ask too.
		expect(Math.max(...all)).toBeLessThan(6);
		peek(game).lit.push(ids[first]!);
		game.settled = true;
		game.getOff();
		await wait(3);
		expect([game.alerts.buses.map((b) => b.way), game.alerts.shuttle]).toEqual([[1], `Shuttle buses replace trains and some riders between ${name(first)} and ${name(ids.length - 1)}.`]);
	});
	test('buses that start while she\'s riding are there at the next stop', async () => {
		const game = await at('place-state'), next = start - 1;
		game.save.lit = [HOME, 'place-state']; peek(game).lit = [...game.save.lit];
		await ride(game, 0, name(ids.length - 1));
		posted = [listing(next, start + 1)];
		for (let t = 0; t < 70; t++) { Object.assign(peek(game).fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null, left: Math.max(4, peek(game).fight!.left) }); heal(game); await wait(1); }
		await finish(game);
		// It's there from the first moment, so there's nothing to press before it changes.
		expect([ids.indexOf(peek(game).at.station), game.trains.cars.map((c) => c.name)]).toEqual([next, ['Shuttle bus']]);
	});
	test.each([['only its ends', [0, 3]], ['all but one', [0, 1, 3]], ['its ends, the wrong way round', [3, 0]]].flatMap(([what, some]) => [0, 1, 2, 3].map((i) => [what as string, i, some as number[]] as const)))('with %s listed it\'s the same stretch everywhere, and here is %i along it', async (_, i, some) => {
		const game = await at(ids[start + i]!, listing(...some.map((n) => start + n)));
		expect([game.alerts.shuttle, game.alerts.buses.map((b) => b.to)]).toEqual([`Shuttle buses replace trains and some riders between ${name(start)} and ${name(start + 3)}.`, [...(i < 3 ? [name(start + 3)] : []), ...(i ? [name(start)] : [])]]);
		expect(game.trains.board.length > 0).toBe(i === 0 || i === 3);
		expect(peek(game).fight!.things.some((t) => UPSTAIRS.includes(t.kind))).toBe(true);
	});
	test('one that lists a single station is nothing at all', async () => {
		const game = await at(ids[start + 1]!, listing(start + 1));
		expect([game.alerts.shuttle, game.alerts.buses, game.trains.board.length > 0, await up(game)]).toEqual(['', [], true, '']);
	});
	test.each(['Boarding', 'Arriving'])('one that\'s %s when the buses start is out of service, and leaves', async (says) => {
		const first = start + 3, there = (game: Game) => game.trains.board.find((r) => r.right && r.here), when = (game: Game) => until(() => { heard(game); return there(game)?.when === says; }, 900);
		// By the timetable, which has one every few minutes.
		feed = (url) => { if (url.includes('/alerts')) return { data: posted }; throw new Error('No trains'); };
		const before = await at(ids[first]!);
		await when(before);
		const { trip } = there(before)!, starts = Date.now() + 1500, one = listing(first, ids.length - 1);
		// The same again, with buses that start a moment after that.
		vi.resetModules();
		const game = await at(ids[first]!, { ...one, attributes: { ...one.attributes, active_period: [{ start: new Date(starts).toISOString(), end: '2027-01-02T03:00:00-05:00' }] } });
		await when(game);
		expect([there(game)!.trip, game.alerts.buses]).toEqual([trip, []]);
		await until(() => game.alerts.buses.length > 0, 4);
		await wait(0.2);
		expect([game.alerts.buses.map((b) => b.way), there(game)?.to, there(game)?.when]).toEqual([[1], 'Not in service', says === 'Boarding' ? 'Leaving' : 'Arriving']);
		for (let i = 0; i < 40; i++) { expect(there(game)?.when).not.toBe('Boarding'); expect(game.trains.board.filter((r) => r.right && !r.here)).toEqual([]); await wait(0.25); }
		expect([there(game), peek(game).fight!.kind]).toEqual([undefined, 'stop']);
	});
	test('trains that reach the stretch say they go no farther than that', async () => {
		const game = await at(ids[start - 2]!, OUT);
		expect(game.alerts.shuttle).toBe('');
		for (const r of game.trains.board.filter((r) => r.right)) expect(r.to).toBe(name(start));
		expect(game.trains.board.some((r) => r.right)).toBe(true);
	});
	test('over the whole line there are no trains at all, and every platform has a way up', async () => {
		for (const station of [HOME, ids[0]!, ids.at(-1)!]) {
			const game = await at(station, WHOLE);
			expect([station, game.trains.board, game.alerts.shuttle]).toEqual([station, [], 'Shuttle buses replace trains and some riders between Bowdoin and Wonderland.']);
			expect(await up(game)).toBe('Shuttle bus');
			expect(game.alerts.buses.length).toBe(station === HOME ? 2 : 1);
		}
	});
	test('one that\'s for next month changes nothing until then', async () => {
		const game = await at(from, LATER);
		expect([game.alerts.shuttle, game.alerts.buses, game.trains.board.length > 0, await up(game)]).toEqual(['', [], true, '']);
	});
	test('it can start and stop while she waits', async () => {
		const game = await at(from);
		expect([game.alerts.buses, game.trains.board.length > 0]).toEqual([[], true]);
		await post(game, OUT);
		expect(game.alerts.buses.map((b) => b.to)).toEqual([name(start + 3)]);
		darken(game, ids[start + 2]!);
		await wait(1.5);
		expect(game.alerts.buses.map((b) => b.to)).toEqual([name(start + 2)]);
		await post(game);
		expect([game.alerts.buses, game.alerts.shuttle, await up(game)]).toEqual([[], '', '']);
	});
	test('it can be called off while she\'s upstairs, and then she\'s back on the platform', async () => {
		const game = await at(from, OUT);
		await up(game);
		expect(game.screen).toBe('bus');
		// Its time runs out without anybody saying so.
		vi.setSystemTime(new Date('2027-01-02T08:01:00Z'));
		await wait(2.5);
		expect(game.screen).not.toBe('bus');
		game.catch(1);
		await wait(1.5);
		expect(peek(game).fight!.kind).not.toBe('bus');
	});
	test('it can be called off, or moved, while she\'s on the bus, and the ride still ends at a platform', async () => {
		for (const next of [[], [HERE], [LATER]] as Raw[][]) {
			const game = await at(from, OUT);
			darken(game, ids[start + 1]!);
			await up(game);
			game.catch(1);
			await wait(1.5);
			heal(game);
			posted = next;
			for (let i = 0; i < 65; i++) { await wait(1); heal(game); Object.assign(peek(game).fight!, { growth: [], coming: [], nextWave: 1e6, left: Math.max(5, peek(game).fight!.left) }); }
			expect([game.screen, peek(game).fight!.kind]).toEqual(['play', 'bus']);
			await arrive(game);
			// It says so once it's heard, while she's choosing.
			await wait(5);
			expect(game.trains.cars).toEqual([]);
			game.getOff();
			await wait(1);
			expect([game.screen, peek(game).at.station]).toEqual([expect.not.stringMatching('fork'), ids[start + 1]]);
		}
	});
	/** On a bus from there, past two lit stations to a dark one. */
	const riding = async () => { const game = await at(from, OUT); await up(game); game.catch(1); await wait(1.5); heal(game); return game; };
	test.each([['a key', (game: Game) => { game.controls.key('KeyF', true); game.controls.key('KeyF', false); }], ['a controller', () => { pad = { connected: true, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 3 })), axes: [0, 0] }; }], ['the button', (game: Game) => game.controls.press('use')]])('she can pull the cord with %s where the lights are on, and that\'s where she gets off', async (_, pull) => {
		onTestFinished(() => { pad = null; });
		const game = await riding(), [one, two, last] = [1, 2, 3].map((i) => name(start + i)) as [string, string, string];
		expect([game.near, game.pulls, game.title]).toEqual(['Pull the cord', one, `Passing ${one}`]);
		expect(await reads('Hud', game)).toMatch(new RegExp(`Pull the cord ?${one}`));
		// It's past that one, and the next is lit as well.
		await until(() => { heal(game); return game.pulls !== one; }, 40);
		expect([game.near, game.pulls, game.title]).toEqual(['Pull the cord', two, `Passing ${two}`]);
		pull(game);
		await wait(0.1);
		expect([game.near, game.pulls, game.title, game.voice, peek(game).fight!.asked]).toEqual(['', '', `Next stop ${two}`, 'Stop requested.', true]);
		heal(game);
		await until(() => { heal(game); if (peek(game).fight!.stopping) Object.assign(peek(game).fight!, { growth: [], coming: [] }); return peek(game).fight!.kind !== 'bus'; }, 60);
		await wait(1.5);
		expect([game.screen, peek(game).at.station, peek(game).fight!.kind, game.found === '' && game.news === '']).toEqual(['play', ids[start + 2], 'stop', false]);
		// It's a lit platform like any other, and the bus goes on from it.
		expect([game.save.camp?.at.station, game.alerts.buses.map((b) => b.to), await up(game)]).toEqual([ids[start + 2], [last, name(start)], 'Shuttle bus']);
	});
	test('there\'s no cord to pull for the last stop, and its sign says nothing of one', async () => {
		const game = await at(from, OUT);
		darken(game, ids[start + 1]!);
		await up(game);
		game.catch(1);
		await wait(1.5);
		expect([game.near, game.pulls, game.title]).toEqual(['', '', `Next stop ${name(start + 1)}`]);
		game.use();
		expect(peek(game).fight!.asked).toBe(false);
	});
	test('the buses can end once she\'s pulled it, and she still gets off there', async () => {
		const game = await riding();
		game.use();
		posted = [];
		await until(() => { heal(game); if (peek(game).fight!.stopping) Object.assign(peek(game).fight!, { growth: [], coming: [] }); return peek(game).fight!.kind !== 'bus'; }, 60);
		await wait(75);
		heard(game);
		await wait(1.5);
		expect([game.screen, peek(game).at.station, game.alerts.buses, game.alerts.shuttle, game.trains.board.length > 0]).toEqual(['play', ids[start + 1], [], '', true]);
	});
	test('it can end while she\'s choosing whether to stay on', async () => {
		const game = await at(from, OUT);
		darken(game, ids[start + 1]!);
		await up(game);
		game.catch(1);
		await wait(1.5);
		await arrive(game);
		expect(game.trains.cars.map((c) => c.name)).toEqual(['Shuttle bus']);
		await post(game);
		expect(game.trains.cars).toEqual([]);
		game.getOff();
		await wait(1);
		expect(peek(game).fight!.kind).not.toBe('bus');
	});
	test.each(['platform', 'upstairs', 'bus'])('she can put the game away and come back after it\'s over: %s', async (how) => {
		for (const after of [[OUT], []] as Raw[][]) {
			const game = await at(from, OUT);
			if (how !== 'platform') await up(game);
			if (how === 'bus') { game.catch(1); await wait(1.5); }
			posted = after;
			hidden = true; game.pause(); await wait(400); hidden = false; game.downloads.returned(); game.resume(); await wait(2);
			heal(game);
			expect(game.screen).not.toBe('bus');
			// The page was closed instead.
			const again = await open(NOON);
			await wait(2);
			heard(again);
			await wait(75);
			expect([how, ['play', 'notice'].includes(again.screen), peek(again).phase]).toEqual([how, true, 'fight']);
			expect(peek(again).fight!.kind).not.toBe('bus');
		}
	});
	test('the map has a bus on each stretch they run, and no trains between those stations', async () => {
		const quiet = feed;
		feed = (url) => (url.includes('/vehicles') ? vehicles : quiet!(url));
		const game = await at(HOME, OUT), i = map.runs.findIndex((r) => r.line.id === game.line.id), shut = [0, 1, 2].map((k) => start + k);
		await goTo(game, 'map');
		game.use();
		await wait(0.5);
		const seen = (bus: boolean) => game.dots.filter((d) => d.run === i && !!d.bus === bus).map((d) => d.at);
		expect(game.screen).toBe('map');
		expect(seen(true)).toEqual(shut.map((k) => k + 0.5));
		expect(seen(false).length).toBeGreaterThan(0);
		expect(seen(false).filter((k) => k > start && k < start + 3)).toEqual([]);
		await post(game);
		expect(seen(true)).toEqual([]);
		expect(seen(false).some((k) => k > start && k < start + 3)).toBe(true);
	});
	test('the switchboard has only what\'s running, and where nothing runs there isn\'t one', async () => {
		const middle = await at(ids[start + 1]!, OUT);
		expect([middle.switchboard.switchable, middle.trains.board]).toEqual([false, []]);
		const game = await at(from, OUT);
		await until(() => { heard(game); return game.switchboard.switchable; }, 900);
		game.switchboard.takeOut();
		await wait(2);
		expect([game.screen, game.switchboard.switches!.lamps.every((l) => l.on < start || l.on >= start + 3)]).toEqual(['switchboard', true]);
		expect(game.switchboard.awaited.length).toBeGreaterThan(0);
		for (const a of game.switchboard.awaited) expect([a.direction, game.trains.board.some((r) => r.to === a.to)]).toEqual([0, true]);
		// With trains only one way it doesn't ask.
		expect([game.switchboard.asking, game.switchboard.switches!.way]).toEqual([[], 0]);
		// Now they've taken over here as well, so it's put away, and that costs her nothing.
		const { row } = game.switchboard.switches!.state;
		await post(game, WHOLE);
		expect([game.screen, game.switchboard.switchable, game.switchboard.clean.now]).toEqual(['play', false, row]);
	});
	test('a train that turns back says so on the switchboard, as it does on the sign', async () => {
		const game = await at(ids[start - 1]!, OUT);
		await until(() => { heard(game); return game.switchboard.switchable; }, 900);
		game.switchboard.takeOut();
		await wait(1);
		expect(game.screen).toBe('switchboard');
		expect(game.switchboard.awaited.filter((a) => a.direction).map((a) => a.to)).toEqual(game.switchboard.awaited.filter((a) => a.direction).map(() => name(start)));
		expect(game.switchboard.awaited.some((a) => a.direction)).toBe(true);
		expect(game.switchboard.asking.find((a) => a.way)!.to).toBe(name(start));
	});
	test('the way up is the first thing she\'s told, until she\'s been that way', async () => {
		const STAIRS = 'Take the stairs up to the bus.', game = await at(from, OUT);
		expect(game.hint).toBe(STAIRS);
		// It's off the platform once there are no buses.
		await post(game);
		expect(game.hint).not.toBe(STAIRS);
		await post(game, OUT);
		expect(game.hint).toBe(STAIRS);
		await up(game);
		game.catch(1);
		await wait(1.5);
		expect([peek(game).fight!.kind, game.hint === STAIRS, game.save.seen.includes('stairs')]).toEqual(['bus', false, true]);
		game.test.visit(from, []);
		await wait(2);
		heard(game);
		await wait(75);
		// The buses are the way on, so nobody sends her into the tunnel.
		expect([game.alerts.buses.length > 0, game.hint]).toEqual([true, expect.not.stringContaining('tunnel')]);
	});
	test('what points the way points to the stairs, and not into the tunnel the buses go past', async () => {
		const { Scene } = await import('../src/drawing/scene.ts'), draws = vi.spyOn(Scene.prototype, 'draw'), points = () => { const { exits, stairs } = draws.mock.calls.at(-1)![2]; return [exits.up, stairs?.does ?? null]; };
		// With no trains it's a long wait, so the tunnel's open.
		feed = (url) => (url.includes('/alerts') ? { data: posted } : live((a) => ({ ...a, data: [] }))(url));
		const game = await at(from);
		expect(points()).toEqual([true, null]);
		await post(game, OUT);
		expect(points()).toEqual([false, 'bus']);
		expect([game.alerts.buses.length, game.hint]).toEqual([1, 'Take the stairs up to the bus.']);
		// She can still walk.
		await walkOff(game, 'KeyD');
		expect(points()).toEqual([false, null]);
	});
	test('nobody runs them once the trains have stopped', async () => {
		posted = [WHOLE];
		const game = await open(NIGHT);
		await wait(5);
		expect([game.kind, game.alerts.buses, game.alerts.shuttle]).toEqual(['owl', [], '']);
	});
	test('the button puts her on a platform where there\'s one, and the other goes through the recorded ones', async () => {
		const real = kept.get(REAL), game = await open(NOON), said: string[] = [], text = await reads('WallMap', game);
		feed = null;
		expect(text).toContain('Shuttle bus past lit stations');
		expect(text).toContain('Alert: shuttle');
		await game.test.shuttles(true);
		await wait(3);
		expect([peek(game).at.station, game.alerts.buses.map((b) => b.to), game.alerts.shuttle]).toEqual([from, [name(start + 1)], 'Shuttle buses replace trains and some riders between Maverick and Orient Heights.']);
		expect(await up(game)).toBe('Shuttle bus');
		for (let i = 0; i < 4; i++) { await game.test.shuttles(); await wait(3); heard(game); await wait(1.5); said.push(game.alerts.shuttle); }
		expect(said.map((s) => !!s)).toEqual([true, false, true, false]);
		expect(kept.get(REAL)).toBe(real);
	});
	test('it\'s the same without ?test, where there are no buttons for it', async () => {
		vi.stubGlobal('location', { ...location, search: '' });
		posted = [WHOLE];
		const game = await open(NOON);
		await wait(75);
		heard(game);
		await wait(2);
		expect([game.alerts.buses.length, game.trains.board, game.alerts.list]).toEqual([2, [], []]);
		expect(await reads('Hud', game)).toContain(game.alerts.shuttle);
		expect(await reads('WallMap', game)).not.toMatch(/Shuttle bus|Alert: |To try/);
		expect(await up(game)).toBe('Shuttle bus');
		game.catch(1);
		await wait(1.5);
		expect(peek(game).fight!.kind).toBe('bus');
		// And gone again.
		posted = [];
		await arrive(game);
		game.getOff();
		await post(game);
		expect([game.alerts.buses, game.alerts.shuttle, game.trains.board.length > 0, peek(game).fight!.things.some((t) => UPSTAIRS.includes(t.kind))]).toEqual([[], '', true, false]);
	});
	test('one that\'s for next month changes nothing', async () => {
		vi.stubGlobal('location', { ...location, search: '' });
		posted = [LATER];
		const game = await open(NOON);
		await wait(75);
		heard(game);
		expect([game.alerts.buses, game.alerts.shuttle, game.trains.board.length > 0]).toEqual([[], '', true]);
		expect(await reads('Hud', game)).not.toMatch(SAID);
	});
});

describe('a room off home, up some stairs', () => {
	const [id] = Object.keys(fightContent.rooms).filter((r) => offOf(fightContent, r)) as [string], lead = Object.values(fightContent.rooms[id]!.leads!)[0]!, hers = () => JSON.parse(kept.get('minor-delays.save')!) as Save;
	const UP_IS = lead.way === 'right' ? 'KeyD' : 'KeyA', DOWN_IS = lead.way === 'right' ? 'KeyA' : 'KeyD', off = lead.way === 'right' ? -14 : 14;
	const climb = async (game: Game) => { Object.assign(peek(game).fight!.player, { x: lead.x + off, y: lead.y }); game.controls.key(UP_IS, true); await until(() => peek(game).fight!.room === id, 5); game.controls.key(UP_IS, false); await wait(0.3); };
	const down = async (game: Game) => { Object.assign(peek(game).fight!.player, { x: lead.at!.x - off, y: lead.at!.y }); game.controls.key(DOWN_IS, true); await until(() => peek(game).fight!.room !== id, 5); game.controls.key(DOWN_IS, false); await wait(0.3); };
	test('the same trains come and go while she\'s up there, she\'s told, and she can get down to one that\'s waiting', async () => {
		const game = await open(NOON);
		await wait(0.5);
		const board = game.trains.board.map((r) => r.trip);
		await climb(game);
		expect(game.trains.board.map((r) => r.trip)).toEqual(board);
		expect([game.switchboard.switchable, game.trains.skippable]).toEqual([false, []]);
		const said: string[] = [];
		await until(() => { if (game.message && said.at(-1) !== game.message) said.push(game.message); return /^\S.* train$/.test(game.message); }, 1500);
		expect(said.at(-2)).toBe(`${said.at(-1)} is arriving`);
		expect(peek(game).fight!.room).toBe(id);
		await down(game);
		expect(peek(game).fight!.room).toBe(lead.room);
		stand(game);
		const key = onto(game);
		game.controls.key(key, true);
		await until(() => game.title.startsWith('Next stop'), 12);
		game.controls.key(key, false);
	});
	test('nobody\'s asked about a train or a tunnel from up there', async () => {
		const game = await open(NOON);
		await climb(game);
		for (const [x, y] of [[8, 146], [fightContent.rooms[id]!.width - 8, 146]] as const) for (const key of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) { Object.assign(peek(game).fight!.player, { x, y }); game.controls.key(key, true); await wait(0.6); game.controls.key(key, false); expect([game.screen, peek(game).fight!.room]).toEqual(['play', id]); }
	});
	test.each([['a brand new save', { version: 2, lit: [HOME] }], ['everything', { version: 2, lit: stations.map((s) => s.id), built: UP, has: Object.keys(fightContent.keeps), read: stations.map((s) => s.id) }]])('closed up there with %s, it opens at home with nothing lost', async (_, save) => {
		kept.set('minor-delays.save', JSON.stringify(save));
		const game = await open(NOON);
		await climb(game);
		await wait(2);
		const was = hers();
		expect([was.opened ?? [], was.won ?? []]).toEqual([[], []]);
		const again = await open(NOON);
		expect(peek(again).fight!.room).toBe(lead.room);
		const { has, built: up, lit, purse } = hers();
		expect({ has, built: up, lit, purse }).toEqual({ has: was.has, built: was.built, lit: was.lit, purse: was.purse });
	});
});

describe('a room for another line', () => {
	/** The room at home on another line, and that line. */
	const next = homeRooms(fightContent).find((id) => fightContent.rooms[id]!.line !== LINE)!, other = fightContent.rooms[next]!.line!;
	const hers = () => JSON.parse(kept.get('minor-delays.save')!) as Save;
	/** Holds up at the foot of an arch until she's somewhere else. */
	const into = async (game: Game, to: Parameters<typeof approach>[1]) => {
		const { fight } = game.run!, { room } = fight!, { x } = approach(fight!, to), key = x < 0 ? 'KeyA' : x > 0 ? 'KeyD' : 'KeyW';
		game.controls.key(key, true);
		await until(() => game.run!.fight!.room !== room, 3);
		game.controls.key(key, false);
		await wait(0.2);
	};
	/** Through the first passage there is, to the room at the other end. `more` is what she has with her by then. */
	const across = async (game: Game, more: Partial<NonNullable<Game['run']>> = {}) => {
		const { id } = game.test.passages[0]!, { back, leads } = game.content.rooms[id]!, first = game.run!.fight!.room;
		await into(game, Object.values(leads!).find((l) => l.room === first)!);
		expect([game.run!.fight!.room, game.safe, game.away, game.begun, game.trains.board, game.switchboard.switchable]).toEqual([id, true, false, false, [], false]);
		Object.assign(game.run!, more);
		// Out at the far end: through the back wall, or along to the end of it.
		const { right } = leads!, { player, top, width } = game.run!.fight!;
		await into(game, back !== undefined ? { x: back, y: top } : right && right.room !== first ? { x: width - 8, y: player.y, way: 'right' } : { x: 8, y: player.y, way: 'left' });
	};
	/** Everything there is to have on home's own line. */
	const all = () => ({ version: 2, lit: stations.map((s) => s.id), read: stations.map((s) => s.id), built: UP, has: Object.keys(fightContent.keeps), owns: [...Object.keys(fightContent.upgrades), ...Object.keys(fightContent.weapons)], tools: Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), purse: { cents: 9e4, tickets: { 2: 30 } }, skips: 3 });
	const [GATE] = gatesOf(fightContent, homeRooms(fightContent).find((r) => fightContent.rooms[r]!.line === LINE)!), KEYS = fightContent.rooms[GATE!]!.needs!;
	test.each([['with the home line lit and everything found but that', { ...all(), tools: all().tools.filter((id) => !KEYS.includes(id)) }], ['on the first day', { version: 2, lit: [HOME] }]])('without the key to it there\'s no way through, %s, and nothing says there might be', async (_, save) => {
		// The MBTA has buses and alerts on the other line, for whoever asks.
		const asks = [orangeShuttles.data, orangeShuttles.data], urls: string[] = [];
		feed = (url) => { urls.push(url); if (!url.includes('/alerts')) throw new Error('No trains'); return { data: asks.flat() }; };
		kept.set('minor-delays.save', JSON.stringify(save));
		const game = await open(NOON), { id } = game.test.passages[0]!, { leads } = fightContent.rooms[id]!, first = game.run!.fight!.room, gate = Object.values(leads!).find((l) => l.room === first)!, sees = async () => `${await reads('Hud', game)} ${await reads('WallMap', game)} ${await reads('Between', game)}`;
		await wait(75); heard(game); await wait(1.5);
		// However she goes at it.
		for (const [dx, keys] of [[0, ['KeyW']], [18, ['KeyW']], [-14, ['KeyW', 'KeyD']], [30, ['KeyW', 'KeyA']]] as const) {
			Object.assign(game.run!.fight!.player, { x: gate.x + dx, y: gate.y + 12 });
			for (const k of keys) game.controls.key(k, true);
			await wait(2);
			expect([game.run!.fight!.room, game.near === 'Open']).toEqual([first, false]);
			for (const k of keys) game.controls.key(k, false);
			// The end of the platform is right beside it, so she may be asked about walking.
			if (game.screen === 'walk') game.resume();
		}
		expect([game.run!.opened.filter((o) => o === id), game.run!.homes, game.line.id, game.alerts.buses, game.alerts.shuttle, game.run!.fight!.things.some((t) => UPSTAIRS.includes(t.kind))]).toEqual([[], [HOME], LINE, [], '', false]);
		await goTo(game, 'map'); game.use(); await wait(1.5);
		expect(game.screen).toBe('map');
		game.settled = true;
		const { map: wall } = game, { runs } = wall.system, its = runs.find((r) => r.line.id === other)!, far = runs.find((r) => !r.open && !lines.has(r.line.id) && !stations.some((s) => s.id === r.stations.at(-1)!.id))!;
		expect([wall.system.runs.filter((r) => r.open).map((r) => r.line.id), game.alerts.troubles.map((t) => [t.line.id, t.posted])]).toEqual([[LINE], [[LINE, []]]]);
		expect(game.goTo(other, HOME)).toBe(false);
		// Tapping one of its stops gives its name and nothing else, the same as on a line nobody's started on.
		const said = async ({ stations: all }: typeof its) => { const { id, name } = all.at(-1)!; wall.choose(id); await wait(0.5); expect(wall.up).toBeNull(); const text = await sees(); expect(text).toContain(name); return text.replaceAll(name, ''); };
		const text = await said(its);
		expect(text).toBe(await said(far));
		expect(text).not.toContain(lines.get(other)!.line.name);
		expect(urls.filter((u) => /predictions|alerts/.test(u)).map((u) => new URL(u).searchParams.get('filter[route]')).filter((r) => r !== LINE)).toEqual([]);
	});
	test('with it, she\'s told once, the gate opens, and she walks through to the first fight there', async () => {
		const told = 'Your key opens the gate.', save = { version: 2, lit: [HOME], read: [HOME], seen: ['move', 'keys', 'stop', 'doors', 'brake', 'tunnel'], built: UP, tools: KEYS };
		kept.set('minor-delays.save', JSON.stringify(save));
		const game = await open(NOON), { leads } = fightContent.rooms[GATE!]!, gate = Object.values(leads!).find((l) => l.room === game.run!.fight!.room)!;
		await wait(1.5);
		expect([game.hint, game.near, game.run!.opened]).toEqual([told, '', []]);
		// The hint's out of the way once she's beside it, and back if she walks off.
		const { player } = game.run!.fight!;
		Object.assign(player, { x: gate.x + 6, y: gate.y + 9 }); await wait(0.3);
		expect([game.hint, game.near]).toEqual(['', 'Open']);
		Object.assign(player, { x: gate.x + 200, y: gate.y + 40 }); await wait(1.5);
		expect(game.hint).toBe(told);
		Object.assign(player, { x: gate.x + 6, y: gate.y + 9 }); await wait(0.3);
		game.use(); await wait(1.5);
		expect([game.near, game.hint, hers().opened, hers().seen.includes('gate'), hers().tools]).toEqual(['', '', [GATE], true, KEYS]);
		await across(game);
		expect([game.run!.fight!.kind, game.run!.fight!.boss?.kind]).toEqual(['station', fightContent.rooms[game.run!.fight!.room]!.boss]);
		// It's hers for good, so she isn't told again.
		const again = await open(NOON); await wait(1.5);
		expect([again.hint, again.run!.opened]).toEqual(['', [GATE]]);
	});
	test('a tool in a file of its own and a line in the passage\'s are all it takes to open one', async () => {
		const [id] = gatesOf(fightContent, homeRooms(fightContent).find((r) => fightContent.rooms[r]!.line === LINE)!), at = Object.keys(fightContent.tools).find((t) => fightContent.tools[t]!.from)!;
		const content = { tools: { ...fightContent.tools, 'some-key': { ...fightContent.tools[at]!, name: 'Some key' } }, rooms: { ...fightContent.rooms, [id!]: { ...fightContent.rooms[id!]!, needs: ['some-key'] } } };
		const by = async (tools: string[], built = UP) => {
			kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built, tools }));
			const game = await open(NOON, content), { room, player } = game.run!.fight!, gate = Object.values(content.rooms[id!]!.leads!).find((l) => l.room === room)!;
			Object.assign(player, { x: gate.x + 6, y: gate.y + 9 }); await wait(0.3);
			return game;
		};
		expect((await by([at])).near).toBe('');
		expect((await by([at], [])).near).toBe('');
		expect((await by(['some-key'], [])).near).toBe('Open');
		const game = await by([at, 'some-key']);
		expect([game.near, game.run!.opened]).toEqual(['Open', []]);
		game.use(); await wait(0.3);
		expect([game.screen, game.near, game.run!.opened, hers().opened, hers().tools]).toEqual(['play', '', [id], [id], [at, 'some-key']]);
		// It's still open the next day, and she walks through.
		const again = await open(NOON, content);
		await across(again);
		expect([again.run!.fight!.kind, again.run!.fight!.boss?.kind]).toEqual(['station', fightContent.rooms[again.run!.fight!.room]!.boss]);
	});
	test('going down in there costs nothing, and she comes to by her tent', async () => {
		const game = await open(NOON), owns = () => { const { lit, purse, has, tools, owns: bought, read } = hers(); return structuredClone({ lit, purse, has, tools, bought, read, skips: game.trains.skips }); };
		Object.assign(game.save, { purse: { cents: 275, tickets: { 2: 1 } }, has: Object.keys(game.content.keeps).slice(0, 2), tools: Object.keys(game.content.tools).slice(0, 1) });
		game.test.goThrough(game.test.passages[0]!.id);
		const was = owns();
		expect(was).toMatchObject({ purse: { cents: 275 }, tools: [expect.any(String)] });
		await across(game);
		expect([game.title, game.trains.board, game.away, game.line.id === LINE]).toEqual(['', [], false, false]);
		Object.assign(game.run!.fight!, { over: 'down', ending: 0 });
		await until(() => game.screen === 'end', 5);
		expect(await reads('Between', game)).toMatch(new RegExp(`The ${game.line.name} is still dark.*Back home`));
		game.settled = true; game.quit();
		const { player, room } = game.run!.fight!, { wakes } = game.content.rooms[room]!;
		expect([game.line.id, game.safe, game.run!.health, { x: player.x, y: player.y }]).toEqual([LINE, true, game.run!.full, wakes]);
		expect(owns()).toEqual(was);
	});
	test('it\'s hers as soon as the lights are on, its trains come there, and coming home on one brings her back to it', async () => {
		const game = await open(NOON);
		game.test.goThrough(game.test.passages[0]!.id);
		await across(game);
		beat(game.run!.fight!);
		// Its train goes first, and nothing's said over that.
		for (let i = 0; i < 40 && !game.safe; i++) { expect([game.screen, game.trains.board]).toEqual(['play', []]); await wait(0.5); }
		expect([hers().won, game.run!.fight!.room, game.trains.board.length > 0]).toEqual([[next], next, true]);
		await until(() => game.screen === 'lit', 6);
		// State's been running all along. It's the line that's back.
		expect(await reads('Between', game)).toMatch(`${game.content.rooms[game.run!.fight!.room]!.says} ${game.line.stations.length - 1} still dark.`);
		game.settled = true; game.resume();
		await wait(1);
		const { room } = game.run!.fight!, line = lines.get(game.line.id)!.line, ends = [line.stations[0]!.name, line.stations.at(-1)!.name];
		expect([game.safe, line.id === LINE, hers().won]).toEqual([true, false, [room]]);
		expect(game.trains.board.length).toBeGreaterThan(0);
		for (const { to } of game.trains.board) expect(ends).toContain(to);
		await ride(game);
		await finish(game);
		Object.assign(game.run!, { phase: 'over', end: 'home', at: { ...game.run!.at, station: HOME } });
		game.resume();
		await until(() => game.screen === 'end', 3);
		game.settled = true; game.quit();
		expect([game.run!.fight!.room, game.line.id]).toEqual([room, line.id]);
		// The trip's sent in as one on her line.
		const { report } = JSON.parse(kept.get('minor-delays.reports')!).at(-1);
		expect(report).toMatchObject({ line: line.id, from: HOME, to: HOME, end: 'home' });
		// The next day starts where she left off.
		const again = await open(NOON);
		expect([again.line.id, again.run!.fight!.room, again.run!.won]).toEqual([line.id, room, expect.arrayContaining([room])]);
	});
	const { boss: big } = fightContent.rooms[fightContent.rooms[next]!.before!]!, does = fightContent.enemies[big!]!.behavior, { gone } = (does as Extract<typeof does, { do: 'boss' }>).leaves!;
	test.each([0.1, 1, 3, gone - 1, gone + 1])('close the page %s seconds after it\'s dead, or start over, and the room\'s still hers', async (after) => {
		for (const how of ['closed', 'over'] as const) {
			kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] }));
			const game = await open(NOON);
			game.test.goThrough(game.test.passages[0]!.id);
			await across(game);
			expect(hers().won).toEqual([]);
			beat(game.run!.fight!);
			await wait(after);
			expect([game.run!.fight!.kind, game.run!.fight!.boss?.gone]).toEqual(['station', expect.any(Number)]);
			let now = game;
			if (how === 'closed') now = await open(NOON); else { game.pause(); game.quit(); }
			await wait(0.5);
			expect([now.line.id, now.run!.fight!.room, now.safe, now.run!.fight!.kind, hers().won, now.trains.board.length > 0], how).toEqual([other, next, true, 'home', [next], true]);
		}
	});
	test('she fights in there without the powers she got waiting, and however it goes she has them after, and no more for the same wait', async () => {
		const [some, more] = Object.keys(fightContent.powers).filter((id) => { const p = fightContent.powers[id]!; return !p.hidden && !p.needs && !p.gives.health; }) as [string, string], had = { [some]: 1 };
		const go = async () => { kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] })); const game = await open(NOON); game.test.goThrough(game.test.passages[0]!.id); await across(game, { powers: had, paid: 1 }); expect([game.run!.powers, game.safe]).toEqual([{}, false]); return game; }, has = ({ run }: Game) => [run!.fight!.kind, run!.powers, run!.paid, run!.health === run!.full];
		const down = await go();
		Object.assign(down.run!.fight!, { over: 'down', ending: 0 });
		await until(() => down.screen === 'end', 5);
		down.settled = true; down.quit();
		expect(has(down)).toEqual(['home', had, 1, true]);
		const over = await go();
		over.run!.powers = { [more]: 1 };
		over.pause(); over.quit();
		expect(has(over)).toEqual(['home', had, 1, true]);
		// Out of there it's like anywhere at home: she loses them by starting over, and in a new game.
		over.pause(); over.quit();
		expect(has(over)).toEqual(['home', {}, 0, true]);
		const anew = await go();
		anew.pause(); anew.askAnew(); anew.settled = true; anew.startAnew();
		expect([anew.run!.powers, anew.run!.paid]).toEqual([{}, 0]);
		const won = await go();
		won.run!.powers = { [more]: 1 };
		beat(won.run!.fight!);
		await until(() => won.safe, 25);
		expect(has(won)).toEqual(['home', { ...had, [more]: 1 }, 1, true]);
	});
	/** It's hers, and the way there's open. She was in `room` when the game was closed. */
	const hersNow = (more: object = {}) => void kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, won: [next], opened: gatesOf(fightContent, next), ...more }));
	const routes = () => { const urls: URL[] = [], was = feed!; feed = (url) => { urls.push(new URL(url)); return was(url); }; return () => urls.splice(0).filter((u) => /predictions|alerts/.test(u.pathname)).map((u) => u.searchParams.get('filter[route]')); };
	test('on the test page the map still has it open at another hour', async () => {
		hersNow();
		const game = await open(NOON), open_ = () => game.map.system.runs.filter((r) => r.open).map((r) => r.line.id).toSorted();
		for (const hour of ['late', 'rush', null] as const) { game.test.pretend(hour); expect([game.screen, open_()], `${hour}`).toEqual(['map', [LINE, other].toSorted()]); }
	});
	test('the MBTA is only asked about lines that are hers', async () => {
		feed = live();
		const all = routes();
		await open(EVENING);
		expect(new Set(all())).toEqual(new Set([LINE]));
	});
	test('two lines are asked about at once, no more often than one', async () => {
		feed = live((a) => together(a, LINE, [lines.get(other)!.line], Date.parse(EVENING)) as unknown as Answer);
		const all = routes();
		hersNow();
		const game = await open(EVENING);
		expect(new Set(all())).toEqual(new Set([`${LINE},${other}`]));
		asked = [];
		await wait(60);
		expect(asked.filter((a) => a === 'predictions').length).toBeLessThanOrEqual(3);
		// Through to the other room and its trains are there already, live, without another request.
		all(); await across(game); await wait(0.5);
		expect([game.line.id, game.feed, game.trains.board.length > 0]).toEqual([other, 'live', true]);
		expect(all().length).toBeLessThanOrEqual(2);
	});
	test('a new game started in there is her first night at home, with the way shut and only home\'s line asked about', async () => {
		feed = live((a) => together(a, LINE, [lines.get(other)!.line], Date.parse(EVENING)) as unknown as Answer);
		const all = routes();
		hersNow({ room: next });
		const game = await open(EVENING);
		expect(game.run!.fight!.room).toBe(next);
		game.pause(); game.askAnew(); game.settled = true; game.startAnew();
		const night = () => expect([game.line.id, game.safe, game.run!.fight!.kind, game.run!.won, game.run!.opened]).toEqual([LINE, false, 'station', [], []]);
		night();
		await wait(1);
		night();
		expect(hers()).toMatchObject({ lit: [], won: [], opened: [] });
		expect(hers().room).toBeUndefined();
		// Nothing's asked until home's lit again, and then it's only about home.
		all();
		await takeBack(game);
		await wait(40);
		expect([game.line.id, game.safe, game.run!.opened]).toEqual([LINE, true, []]);
		expect(new Set(all())).toEqual(new Set([LINE]));
	});
	test('she comes back to the room she left, and never to one that isn\'t hers', async () => {
		const room = async (more: object) => { hersNow(more); const game = await open(NOON); return [game.run!.fight!.room, game.line.id, game.safe]; }, [first] = homeRooms(fightContent);
		expect(await room({ room: next })).toEqual([next, other, true]);
		expect(await room({})).toEqual([first, LINE, true]);
		expect(await room({ room: 'nowhere' })).toEqual([first, LINE, true]);
		expect(await room({ room: next, won: [] })).toEqual([first, LINE, true]);
		// A passage isn't somewhere she stays, so it's the last room she was in.
		hersNow();
		const game = await open(NOON);
		await into(game, Object.values(fightContent.rooms[gatesOf(fightContent, next)[0]!]!.leads!).find((l) => l.room === first)!);
		expect(game.run!.fight!.kind).toBe('passage');
		expect((await open(NOON)).run!.fight!.room).toBe(first);
	});
	test('home on another line is a tap away on the map, but only from home', async () => {
		hersNow();
		const game = await open(NOON);
		await goTo(game, 'map'); game.use(); await wait(0.5);
		expect(game.map.system.runs.filter((r) => r.open).map((r) => r.line.id).sort()).toEqual([LINE, other].sort());
		game.settled = true;
		expect([game.goTo(LINE, HOME), game.goTo(other, stations.find((s) => s.id !== HOME)!.id)]).toEqual([false, false]);
		expect(game.goTo(other, HOME)).toBe(true);
		await wait(0.5);
		expect([game.screen, game.line.id, game.run!.fight!.room]).toEqual(['play', other, next]);
		await ride(game);
		expect(game.goTo(LINE, HOME)).toBe(false);
	});
	/** What's been posted for each line. The MBTA only says so if it's asked about that one, and nobody's trains are live. */
	const posting = (on: Record<string, object[]>) => { feed = (url) => { if (url.includes('/alerts')) return { data: new URL(url).searchParams.get('filter[route]')!.split(',').flatMap((id) => on[id] ?? []) }; throw new Error('No trains'); }; };
	const [NEAR, FAR] = orangeShuttles.data, [ITS] = shuttles.data, between = (from: string, to: string) => `Shuttle buses replace trains and some riders between ${from} and ${to}.`, theirs = lines.get(other)!.line.stations, called = (id: string) => theirs.find((s) => s.id === id)!.name;
	/** The stations either side of home on the other line, going down it and up it. */
	const [below, above] = [-1, 1].map((by) => theirs[theirs.findIndex((s) => s.id === HOME) + by]!.name) as [string, string];
	const stairs = (game: Game) => game.run!.fight!.things.some((t) => UPSTAIRS.includes(t.kind));
	test('buses are only on the line they\'re for, and she can ride one from that line\'s room', async () => {
		posting({ [other]: [NEAR!] });
		hersNow();
		const game = await open(NOON);
		await wait(75); heard(game); await wait(1.5);
		expect([game.line.id, game.alerts.buses, game.alerts.shuttle, game.trains.board.length > 0, stairs(game)]).toEqual([LINE, [], '', true, false]);
		await across(game);
		await wait(1.5); heard(game);
		expect([game.line.id, game.alerts.buses.map((b) => [b.way, b.to]), game.alerts.shuttle, game.trains.board.filter((r) => !r.here), stairs(game)]).toEqual([other, [[1, above], [0, below]], between('Back Bay', 'North Station'), [], true]);
		const u = game.content.rooms[next]!.uses!.find((u) => u.does === 'bus')!;
		Object.assign(game.run!.fight!.player, { x: u.x, y: u.y }); await wait(0.3);
		expect(game.near).toBe('Shuttle bus');
		game.use(); await wait(0.5); game.settled = true;
		game.catch(1); await wait(1.5);
		expect([game.run!.fight!.kind, game.title, game.line.id]).toEqual(['bus', `Next stop ${above}`, other]);
		heal(game); await finish(game); game.settled = true;
		expect([game.run!.at.line, called(game.run!.at.station), game.trains.cars.map((c) => [c.name, c.to])]).toEqual([other, above, [['Shuttle bus', 'North Station']]]);
	});
	test('walking away from the buses leaves them behind', async () => {
		posting({ [LINE]: [ITS!] });
		hersNow();
		const game = await open(NOON);
		await wait(75); heard(game); await wait(1.5);
		expect([game.line.id, game.alerts.shuttle, stairs(game)]).toEqual([LINE, between('Government Center', 'Airport'), true]);
		await across(game);
		await wait(1.5);
		expect([game.line.id, game.alerts.buses, game.alerts.shuttle, game.trains.board.length > 0, stairs(game), game.run!.buses]).toEqual([other, [], '', true, false, []]);
	});
	test('on the map each line has its own buses, and says so when it\'s up', async () => {
		posting({ [LINE]: [ITS!], [other]: [FAR!] });
		hersNow();
		const game = await open(NOON);
		await wait(75); heard(game); await wait(1.5);
		await goTo(game, 'map'); game.use(); await wait(1.5);
		const { runs } = game.map.system, on = (id: string) => { const n = runs.findIndex((r) => r.line.id === id); return game.dots.filter((d) => d.run === n && d.bus).map((d) => runs[n]!.stations[Math.floor(d.at)]!.id); };
		const stretch = (id: string, from: string, to: string) => { const all = lines.get(id)!.line.stations.map((s) => s.name); return lines.get(id)!.line.stations.slice(all.indexOf(from), all.indexOf(to)).map((s) => s.id); };
		expect([on(LINE), on(other)]).toEqual([stretch(LINE, 'Government Center', 'Airport'), stretch(other, 'Sullivan Square', 'Malden Center')]);
		expect(game.alerts.troubles.map((t) => [t.line.id, t.posted.map((p) => p.text)])).toEqual([[LINE, [between('Government Center', 'Airport')]], [other, [between('Sullivan Square', 'Malden Center')]]]);
		// Up close there's only that line's, and its trains go no farther than they really do.
		game.map.show(other, HOME); await wait(1.5);
		expect([on(LINE), on(other).length]).toEqual([[], 3]);
		expect(game.ways.map((w) => w.to).sort()).toEqual(['Forest Hills', 'Sullivan Square']);
	});
	test('on a ride what\'s posted is asked for once, for both lines, at most once a minute', async () => {
		posting({ [other]: [FAR!] });
		hersNow({ room: next });
		const game = await open(NOON), times: number[] = [], was = feed!;
		await wait(75); heard(game);
		await ride(game, 0, 'Sullivan Square');
		const all = routes(), read = feed!;
		feed = (url) => { if (url.includes('/alerts')) times.push(Date.now()); return read(url); };
		const seen: string[] = [];
		for (let i = 0; i < 3 && !game.trains.cars.some((c) => c.name === 'Shuttle bus'); i++) {
			for (let t = 0; t < 70; t++) { Object.assign(game.run!.fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null, left: Math.max(4, game.run!.fight!.left) }); heal(game); await wait(1); }
			await finish(game); await wait(1.5);
			seen.push(called(game.run!.at.station));
			game.settled = true;
			if (!game.trains.cars.some((c) => c.name === 'Shuttle bus')) game.onward(0);
			await wait(1);
		}
		feed = was;
		expect(seen.length).toBeGreaterThan(1);
		expect(times.length).toBeGreaterThan(1);
		// Hers first, whichever that is.
		expect(new Set(all())).toEqual(new Set([`${other},${LINE}`]));
		expect(Math.min(...times.slice(1).map((t, i) => t - times[i]!))).toBeGreaterThanOrEqual(6e4);
	});
	test('the test page has a bus for each line, and on hers that room\'s already won', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		feed = null;
		const game = await open(NOON);
		expect(game.test.shuttled.map((s) => s.id)).toEqual([LINE, other]);
		// The way to the other line is in the row that's always out, before anything's unfolded.
		const text = await reads('WallMap', game);
		for (const { name } of game.test.shuttled) for (const does of ['Alert: shuttle', 'Shuttle bus', 'Shuttle bus past lit stations']) expect(text).toContain(`${does}${name}`);
		expect(text).toContain(`To try ${game.test.passages.map((p) => p.name).join(' ')}`);
		await game.test.shuttles(true, false, other); await wait(3);
		expect([game.line.id, called(game.run!.at.station), game.alerts.buses.map((b) => b.to), game.alerts.shuttle, game.run!.homes.includes(HOME), game.run!.won.includes(next)]).toEqual([other, 'Sullivan Square', ['Assembly'], between('Sullivan Square', 'Malden Center'), true, true]);
		await game.test.shuttles(false, false, other); await wait(3); heard(game); await wait(1.5);
		expect([game.line.id, game.run!.fight!.room, game.alerts.shuttle]).toEqual([other, next, between('Back Bay', 'North Station')]);
	});
});

describe('the lamp board in the booth', () => {
	const BOOTH = pieces(fightContent).find((b) => b.id === 'booth')!;
	const blue = lines.get('Blue')!.line.stations.map((s) => s.id), orange = lines.get('Orange')!.line.stations.map((s) => s.id);
	const nothing = { lit: [] as string[], home: HOME, has: [] as string[], tools: [] as string[], owns: [] as string[] };
	const tagged = (lamps: { id: string; tool: boolean; keep: boolean }[], kind: 'tool' | 'keep') => lamps.filter((l) => l[kind]).map((l) => l.id);
	const waiting = (all: Record<string, { from?: string; at?: string; hidden?: boolean }>, on: string[]) => on.filter((id) => Object.values(all).some((t) => !t.hidden && (t.from ?? t.at) === id));

	test('nothing\'s said about a station that isn\'t lit', () => {
		for (const stations of [blue, orange]) expect(stationLamps(fightContent, nothing, stations, true)).toEqual(stations.map((id) => ({ id, lit: false, tool: false, keep: false })));
	});
	test('a lit one has a tag for a tool or a weapon, and one for something for home, until she has it', () => {
		for (const stations of [blue, orange]) {
			const half = stations.filter((_, i) => i % 2 === 0), all = stationLamps(fightContent, { ...nothing, lit: stations }, stations, true), some = stationLamps(fightContent, { ...nothing, lit: half }, stations, true);
			expect(tagged(all, 'tool')).toEqual(waiting({ ...fightContent.tools, ...fightContent.weapons }, stations));
			expect(tagged(all, 'keep')).toEqual(waiting(fightContent.keeps, stations));
			expect(tagged(some, 'keep')).toEqual(waiting(fightContent.keeps, stations).filter((id) => half.includes(id)));
			const done = stationLamps(fightContent, { ...nothing, lit: stations, has: Object.keys(fightContent.keeps), tools: Object.keys(fightContent.tools), owns: Object.keys(fightContent.weapons) }, stations, true);
			expect([tagged(done, 'tool'), tagged(done, 'keep')]).toEqual([[], []]);
		}
		// A weapon is a tool as far as the board goes.
		const from = Object.values(fightContent.weapons).flatMap((w) => w.from ?? [])[0]!;
		expect(tagged(stationLamps(fightContent, { ...nothing, lit: [from] }, [...blue, ...orange], true), 'tool')).toContain(from);
	});
	test('home\'s own is out when she\'s thrown the switch', () => {
		expect(stationLamps(fightContent, { ...nothing, lit: [HOME] }, [HOME], false)[0]!.lit).toBe(false);
	});

	/** Home with the booth up or not, and her standing by it. */
	const at = async (lit: string[], more: Partial<Save> = {}) => {
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit, built: UP, ...more }));
		const game = await open(NOON);
		heard(game);
		Object.assign(peek(game).fight!.player, { x: BOOTH.x, y: BOOTH.y });
		await wait(0.2);
		return game;
	};
	const read = async (game: Game) => { game.use(); await wait(0.5); return reads('Lamps', game); };

	test('she walks up once it\'s built, and until then the button builds it', async () => {
		const before = await at([HOME], { built: UP.filter((id) => id !== 'booth'), purse: { cents: BOOTH.price!.cents!, tickets: {} } });
		expect(before.near).toBe('Build');
		const game = await at([HOME]);
		expect(game.near).toBe('Lamps');
		const run = peek(game).fight!.time;
		await read(game);
		expect(game.screen).toBe('lamps');
		await wait(3);
		expect(peek(game).fight!.time).toBe(run);
		game.resume();
		expect(game.screen).toBe('play');
	});
	test('it has the line\'s stations by name and in order, and what\'s left at the lit ones', async () => {
		const lit = [HOME, blue[0]!, 'place-aqucl'], game = await at(lit), said = await read(game);
		expect(game.house.boards.map((b) => b.id)).toEqual(['Blue']);
		expect(game.house.boards[0]!.lamps.map((l) => l.id)).toEqual(blue);
		expect(game.house.boards[0]!.lamps.filter((l) => l.lit).map((l) => l.id)).toEqual(blue.filter((id) => lit.includes(id)));
		const places = lines.get('Blue')!.line.stations.map((s) => said.indexOf(s.name));
		expect(places).toEqual([...places].sort((a, b) => a - b));
		expect(said).toContain('Tool');
		expect(said).toContain('For home');
		// Never what it is.
		for (const { name } of [...Object.values(fightContent.keeps), ...Object.values(fightContent.tools), ...Object.values(fightContent.weapons)]) expect(said.toLowerCase()).not.toContain(name.toLowerCase());
	});
	test('she can turn to every line that\'s open', async () => {
		const game = await at([HOME, orange[0]!], { won: ['home-orange'] }), said = await read(game);
		expect(game.house.boards.map((b) => [b.id, b.lamps.length])).toEqual([['Blue', blue.length], ['Orange', orange.length]]);
		expect([game.house.boardOn, said.includes('Orange Line'), said.includes('Oak Grove')]).toEqual(['Blue', true, false]);
		game.house.boardOn = 'Orange';
		expect(await reads('Lamps', game)).toContain('Oak Grove');
		expect(game.house.boards[1]!.lamps.filter((l) => l.lit).map((l) => l.id).sort()).toEqual([HOME, orange[0]!].sort());
	});
	test('the little lamps outside go by the same rule', async () => {
		const seen: unknown[] = [];
		vi.doMock('../src/rules/lamps.ts', async (actual) => { const real = await actual<typeof import('../src/rules/lamps.ts')>(); return { stationLamps: (...args: Parameters<typeof real.stationLamps>) => { const out = real.stationLamps(...args); seen.push(out); return out; } }; });
		onTestFinished(() => void vi.doUnmock('../src/rules/lamps.ts'));
		const game = await at([HOME, blue[0]!, 'place-aqucl']), outside = seen.at(-1);
		expect(outside).toBeDefined();
		await read(game);
		expect(game.house.boards[0]!.lamps.map(({ name: _, ...lamp }) => lamp)).toEqual(outside);
	});
});
