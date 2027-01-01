import { afterEach, beforeEach, expect, vi } from 'vitest';
import { fightContent, home, lines } from '../../src/content/index.ts';
import { pieces, stands } from '../../src/rules/builds.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { FightContent } from '../../src/rules/content.ts';
import { MEANS } from '../../src/rules/shift.ts';
import late from '../recorded/predictions-blue-late.json' with { type: 'json' };

// The whole game with a pretend clock, feed, screen and device: what's on screen after a player does things in some order.

/** Whatever shows the way up to the buses, wherever there's one. */
export const UPSTAIRS = Object.values(fightContent.rooms).flatMap((r) => (r.uses ?? []).flatMap((u) => u.way?.thing ?? []));
/** Home with everything up, for the tests that are about something else. */
export const UP = pieces(fightContent).map((b) => b.id);
export const NOON = '2026-12-29T17:00:00Z', NIGHT = '2026-12-29T08:30:00Z', EVENING = late.recorded, { line: LINE, station: HOME } = home;
export type Answer = { data: { id: string; relationships: { trip: { data: { id: string } }; stop: { data: { id: string } } }; attributes: object }[] };
/** What the page finds when it asks. A test changes these as it goes, and each one starts with them as `beforeEach` has them. */
export interface Pretend {
	/** What the MBTA answers, and what it's been asked for. */
	feed: ((url: string) => unknown) | null; asked: string[];
	/** What the device remembers, and whether it won't. */
	kept: Map<string, string>; blocked: boolean;
	/** How many times it's drawn. */
	drawn: number;
	pad: { connected: boolean; axes: number[]; buttons: { pressed: boolean }[] } | null; hidden: boolean;
	/** The version of the page that's open, the page the site has now, what the tab remembers, and what's been asked of the site. */
	running: string; site: (() => string) | null; tab: Map<string, string>; pages: { url: string; cache: string }[]; reloads: number;
	/** What the page is made of: how the site answers for each file, and which have been asked for. */
	file: (name: string) => Response | Promise<Response>; files: string[];
}
export const pretend = {} as Pretend;
export const PAGE = 'https://example.test/minor-delays/play/', ASSETS = 'https://example.test/minor-delays/assets/', built = (version: string) => () => `<!DOCTYPE html><title>Minor Delays</title>\n<meta name="version" content="${version}">\n<script type="module" crossorigin src="../assets/play-${version}.js"></script>\n<link rel="stylesheet" crossorigin href="../assets/play-${version}.css">`;

/** A canvas that only counts what's drawn on it. */
export const canvas = () => {
	const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' || name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : name === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : name === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : () => { if (name === 'drawImage' || name === 'fillRect') pretend.drawn++; }), set: () => true });
	return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' };
};
beforeEach(() => {
	pretend.feed = null; pretend.asked = []; pretend.kept = new Map([['minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP })]]); pretend.blocked = false; pretend.drawn = 0; pretend.pad = null; pretend.hidden = false;
	pretend.running = 'dev'; pretend.site = null; pretend.tab = new Map(); pretend.pages = []; pretend.reloads = 0; pretend.file = () => new Response('all of it'); pretend.files = [];
	vi.resetModules();
	vi.useFakeTimers();
	// The same shifts every time. Set SEED to try others.
	let random = Number(process.env.SEED ?? 1) * 7919;
	vi.spyOn(Math, 'random').mockImplementation(() => (random = (random * 16807) % 2147483647) / 2147483647);
	const store = { getItem: (k: string) => pretend.kept.get(k) ?? null, setItem: (k: string, v: string) => void pretend.kept.set(k, v) };
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { if (pretend.blocked) throw new Error('SecurityError'); return store; } });
	vi.stubGlobal('document', { createElement: canvas, get hidden() { return pretend.hidden; }, querySelector: () => ({ content: pretend.running }) });
	vi.stubGlobal('location', { href: PAGE, pathname: new URL(PAGE).pathname, search: '', replace: (to: string) => { expect(to).toBe(new URL(PAGE).pathname); pretend.reloads++; } });
	vi.stubGlobal('sessionStorage', { getItem: (k: string) => pretend.tab.get(k) ?? null, setItem: (k: string, v: string) => void pretend.tab.set(k, v) });
	vi.stubGlobal('navigator', { getGamepads: () => [pretend.pad] });
	vi.stubGlobal('matchMedia', () => ({ matches: false }));
	vi.stubGlobal('devicePixelRatio', 2);
	vi.stubGlobal('requestAnimationFrame', (go: (t: number) => void) => setTimeout(() => go(Date.now()), 50));
	vi.stubGlobal('cancelAnimationFrame', clearTimeout);
	vi.stubGlobal('fetch', async (url: string, how?: RequestInit) => {
		if (url === PAGE) { pretend.pages.push({ url, cache: how!.cache! }); if (!pretend.site) throw new Error('No connection'); return new Response(pretend.site()); }
		if (url.startsWith(ASSETS)) { pretend.files.push(url.slice(ASSETS.length)); return pretend.file(pretend.files.at(-1)!); }
		if (!url.includes('api-v3')) throw new Error('No site here');
		pretend.asked.push(/\/(\w+)\?/.exec(url)![1]!);
		if (!pretend.feed) throw new Error('The feed is down');
		return new Response(JSON.stringify(await pretend.feed(url)));
	});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

export type View = 'Lamps' | 'NoticeBooth' | 'Between' | 'Hud' | 'Reading' | 'WallMap' | 'Got';
export async function page(screen: View, game: Game): Promise<string> {
	const [{ render }, { default: view }] = await Promise.all([import('svelte/server'), screen === 'Hud' ? import('../../src/play/Hud.svelte') : screen === 'WallMap' ? import('../../src/play/WallMap.svelte') : screen === 'Reading' ? import('../../src/play/Reading.svelte') : screen === 'Got' ? import('../../src/play/Got.svelte') : screen === 'Lamps' ? import('../../src/play/Lamps.svelte') : screen === 'NoticeBooth' ? import('../../src/play/NoticeBooth.svelte') : import('../../src/play/Between.svelte')]);
	return render(view, { props: { game, page: game.house.page! } }).body.replace(/<!--[\s\S]*?-->/g, '');
}
/** What a screen says, as a player would read it. */
export async function reads(screen: View, game: Game): Promise<string> {
	return (await page(screen, game)).replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ');
}
/** Home, and its platforms, as the feed names them. */
export const { stations } = lines.get(LINE)!.line, at = stations.findIndex((s) => s.id === HOME), here = [HOME, ...stations[at]!.platforms];
export const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3);
export async function open(at: string, change?: Partial<FightContent>): Promise<Game> {
	vi.setSystemTime(new Date(at));
	const { published } = await import('../../src/content/index.ts'), game = new (await import('../../src/play/game.svelte.ts')).Game(change && { ...published, content: { ...published.content, ...change } });
	game.start(canvas() as unknown as HTMLCanvasElement, true);
	game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
	await wait(1.5);
	return game;
}
export const until = async (what: () => boolean, seconds = 90) => { for (let t = 0; t < seconds && !what(); t += 0.25) await wait(0.25); expect(what()).toBe(true); };
/** Keeps you alive on the platform and answers what comes up, so a test can be about the trains. */
export const tend = (game: Game, what: () => boolean) => () => { heal(game); if (game.screen === 'choose') game.choose(game.offers[0]!); return what(); };
/** Skips to the next train, with a skip to spare. */
export const hurry = (game: Game, to?: string) => { const next = game.trains.skippable.find((r) => !to || r.to === to); if (!next) return; peek(game).skips = 3; game.trains.skip(); game.settled = true; game.trains.skipTo(next.trip); };
/** Puts her below one of the two doorways. */
export const stand = (game: Game, door = 0) => { const { player, room } = game.run!.fight!; player.x = game.content.rooms[room]!.doors![door]!; };
/** The key that walks her onto a train to there, or onto the one whose cars are on the sign. */
export const onto = (game: Game, to?: string) => (game.trains.board.find((r) => r.here && (to ? r.to === to : r.trip === game.trains.beside))?.right ? 'KeyS' : 'KeyW');
/** Waits for a train and walks onto it. */
export async function ride(game: Game, door = 0, to?: string): Promise<void> {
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
export async function walkOff(game: Game, key: 'KeyA' | 'KeyD'): Promise<void> {
	front(game);
	game.controls.key(key, true);
	await until(() => game.screen === 'walk', 20);
	await wait(0.5);
	game.setOff();
	await until(() => game.title.startsWith('Walking to'), 2);
}
/** She's heard what's been posted, if it's been read out. */
export const heard = (game: Game) => { if (game.screen !== 'notice') return; game.settled = true; game.resume(); };
export const heal = (game: Game) => { if (game.run) game.run.health = game.run.full; };
/** Burns out the nests at home and throws the switch. */
export async function takeBack(game: Game): Promise<void> {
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
export const peek = (game: Game) => game.run!;
/** She's been there a moment with nothing else to press. The way out isn't offered until then. */
export const settle = (game: Game) => { peek(game).fight!.time += MEANS; };
/** Through the way off a platform or back out to it, if she's by one that has it. */
export async function pass(game: Game, does: 'up' | 'down'): Promise<void> {
	const { fight } = peek(game), way = game.content.rooms[fight!.room]!.uses?.find((u) => u.does === does);
	if (!way) return;
	Object.assign(fight!.player, { x: way.x, y: way.y + (does === 'down' ? 16 : -10) });
	if (does === 'up') settle(game);
	await wait(0.2);
	game.use();
	await wait(0.2);
}
/** Goes in to where a dark station's nests are, if they're in a room off its platform. */
export const goIn = async (game: Game) => { const fight = peek(game).fight!; if (!fight.nests) { Object.assign(fight, { growth: [], coming: [] }); await pass(game, 'down'); } };
/** Where she is along the line, counted from its start. */
export const along = (game: Game) => stations.findIndex((s) => s.id === peek(game).at.station);
/** Gets to the end of the ride or the tunnel at once, and takes the first power each time. */
export async function finish(game: Game): Promise<void> {
	const fight = peek(game).fight!;
	heal(game);
	Object.assign(fight, { growth: [], nextWave: 1e6, jolt: null, left: Math.min(fight.left, 0.1) });
	if (fight.kind === 'tunnel') fight.player.x = peek(game).direction ? fight.width - 2 : 2;
	await until(() => game.screen === 'choose', 15);
	for (let i = 0; i < 6 && game.screen === 'choose'; i++) { await wait(0.5); game.choose(game.offers[0]!); }
	expect(game.screen).toBe('fork');
}
/** The recorded morning's answer. `change` can edit it first. */
export const live = (change: (a: Answer) => Answer = (a) => a) => (url: string) => (url.includes('/predictions') ? change(structuredClone(late) as unknown as Answer) : { data: [] });
/** The same with these trains in it, which have the numbers of their cars. */
export const withCars = (trains: object[], trips: (url: string) => object = live()) => (url: string) => { const all = trips(url) as { included?: object[] }; return url.includes('/predictions') ? { ...all, included: [...(all.included ?? []), ...trains.map((v) => ({ ...v, type: 'vehicle' }))] } : all; };
export const without = (trip: string) => (a: Answer): Answer => ({ ...a, data: a.data.filter((d) => d.relationships.trip.data.id !== trip) });
/** Puts her at the front of the platform, where she can walk past any stairs to the tunnel. */
export const front = (game: Game): void => { const { player, bottom } = peek(game).fight!; player.y = bottom - 8; };
/** Puts her in front of something at home. */
export const goTo = async (game: Game, does: string) => { const u = Object.values(game.content.rooms).find((r) => r.kind === 'home')!.uses!.find((u) => u.does === does && stands(u, game.save.built!))!; Object.assign(peek(game).fight!.player, { x: u.x, y: u.y }); await wait(0.2); };
