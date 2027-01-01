import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from 'svelte/server';
import { read, SPARE, split } from '../scripts/by-line.ts';
import { artOf } from '../src/art/index.ts';
import { pack } from '../src/art/pack.ts';
import { home, lines, published } from '../src/content/index.ts';
import Between from '../src/play/Between.svelte';
import { Deliveries } from '../src/play/deliveries.ts';
import { LATE } from '../src/play/downloads.svelte.ts';
import { Game } from '../src/play/game.svelte.ts';
import { gatesOf, leadsOn, roomFor } from '../src/rules/home.ts';

// Each line's drawings come on their own, when she's heading there (src/play/deliveries.ts). This is the real game with only the drawings
// it starts with, a pretend site to get the rest from, and a connection that's slow, or cut, or somebody else's.

const files = read(new URL('..', import.meta.url).pathname), all = split(files), { content } = published, HOME = home.line, FIRST = roomFor(content, HOME);
const packs: Record<string, string> = Object.fromEntries(Object.entries({ ...all.lines, [SPARE]: all.spare }).map(([id, paths]) => [id, pack(Object.fromEntries(paths.map((p) => [p, files[p]!])))]));
/** A way through from home, and the line and the room at the far side of it. */
const GATE = gatesOf(content, FIRST).find((id) => leadsOn(content, id, FIRST).length)!, [ROOM] = leadsOn(content, GATE, FIRST), OTHER = content.rooms[ROOM!]!.line!;
const PAGE = 'https://example.test/play/', canvas = () => {
	const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}), set: () => true });
	return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement;
};
/** What's been asked for, and what the site says to each. `connection` is what the phone says about its own. */
let asked: { line: string; cache: string | undefined }[], answer: (line: string) => Response | Promise<Response>, kept: Map<string, string>, connection: object | undefined, site: string | null, running: string, reloads: number, fetched: string[], file: (name: string) => Response;
const comes = (line: string) => new Response(packs[line]), cut = () => { throw new TypeError('Failed to fetch'); }, gone = () => new Response('Not found', { status: 404 }), never = () => new Promise<Response>(() => {});
beforeEach(() => {
	asked = []; answer = comes; connection = undefined; site = null; running = 'dev'; reloads = 0; fetched = []; file = () => new Response('all of it'); kept = new Map();
	vi.useFakeTimers({ now: new Date('2026-06-10T16:00:00Z') });
	const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }, tab = new Map<string, string>();
	for (const [name, it] of Object.entries({
		document: { createElement: canvas, hidden: false, querySelector: () => ({ content: running }) }, location: { href: PAGE, pathname: '/play/', search: '', replace: () => void reloads++ }, history: { replaceState() {} }, navigator: { getGamepads: () => [], get connection() { return connection; } },
		localStorage: store, sessionStorage: { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v) }, matchMedia: () => ({ matches: false }), devicePixelRatio: 2,
		requestAnimationFrame: (go: (t: number) => void) => setTimeout(() => go(Date.now()), 50), cancelAnimationFrame: clearTimeout,
		fetch: async (url: string, how?: RequestInit) => {
			const line = /^drawings\/(.+)$/.exec(url)?.[1];
			if (line) { asked.push({ line, cache: how?.cache }); return new Promise<Response>((ok, no) => { how?.signal?.addEventListener('abort', () => no(new Error('Given up on'))); void (async () => answer(line))().then(ok, no); }); }
			if (url.startsWith(PAGE) && site) return new Response(site);
			if (site && url.includes('/assets/')) { fetched.push(url.split('/').pop()!); return file(fetched.at(-1)!); }
			throw new Error('No connection');
		}
	})) vi.stubGlobal(name, it);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3);
const until = async (what: () => boolean, seconds = 30) => { for (let t = 0; t < seconds && !what(); t += 0.25) await wait(0.25); expect(what()).toBe(true); };
const save = (more: object) => kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [home.station], ...more }));
const art = () => artOf(Object.fromEntries(all.first.map((p) => [`/${p}`, files[p]!])));
/** The game, with only what every game starts with. */
async function open(): Promise<Game> {
	const drawings = art(), game = new Game(published, drawings, new Deliveries(drawings, Object.fromEntries(Object.keys(packs).map((id) => [id, `drawings/${id}`]))));
	game.start(canvas(), true);
	game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
	await wait(1);
	return game;
}
const says = (game: Game) => render(Between, { props: { game } }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const run = (game: Game) => game.run!, where = (game: Game) => run(game).fight!.room;
/** Puts her at the top of the way down to the other line, and holds her toward it. */
function toGate(game: Game): void {
	const lead = Object.values(content.rooms[GATE]!.leads!).find((l) => l.room === FIRST)!, x = lead.way === 'left' ? 14 : lead.way === 'right' ? -14 : 0;
	Object.assign(run(game).fight!.player, { x: lead.x + x, y: lead.y + 4 });
	game.controls.key(lead.way === 'left' ? 'KeyA' : lead.way === 'right' ? 'KeyD' : 'KeyW', true);
}
const got = () => asked.map((a) => a.line);

describe('the first time it\'s opened', () => {
	test('only home\'s line is asked for, and it\'s what she\'d see anyway', async () => {
		const game = await open();
		expect([game.screen, got(), kept.get('minor-delays.on')]).toEqual(['play', [HOME], HOME]);
		await wait(60);
		// She can't go anywhere else yet, so nothing else is worth her data.
		expect(got()).toEqual([HOME]);
		expect(asked[0]!.cache).toBe('force-cache');
	});
	test('if it doesn\'t come she\'s told, and it goes on trying until it does', async () => {
		answer = cut;
		const game = await open();
		await until(() => game.downloads.late === 'failed', 2);
		expect([game.screen, says(game)]).toEqual(['late', `${LATE} Try again`]);
		await wait(120);
		const tries = asked.length;
		expect(tries).toBeGreaterThan(5);
		expect(tries).toBeLessThan(14);
		// Past whatever the phone had kept, in case that was what was wrong with it.
		expect(new Set(asked.slice(1).map((a) => a.cache))).toEqual(new Set(['reload']));
		answer = comes;
		game.downloads.retry();
		await wait(1);
		expect([game.screen, asked.length, where(game)]).toEqual(['play', tries + 1, where(game)]);
	});
	test('one that\'s only slow says so, without a button that wouldn\'t help', async () => {
		answer = never;
		const game = await open();
		expect([game.screen, says(game)]).toEqual(['late', '']);
		await wait(4);
		expect([game.downloads.late, says(game)]).toEqual(['slow', LATE]);
		// Nothing's come for so long that it's given up on, and asked for again.
		await wait(12);
		expect(game.downloads.late).toBe('failed');
		answer = comes;
		// It's asked again by now, and nothing's come of that either, so pressing it gives up on that one.
		await wait(5);
		game.downloads.retry();
		await wait(1);
		expect(game.screen).toBe('play');
	});
	test('a tap on "Try again" always shows, whatever\'s going on', async () => {
		const down = (game: Game) => /<button[^>]*\bdisabled\b[^>]*>Try again/.test(render(Between, { props: { game } }).body);
		answer = cut;
		const game = await open();
		expect(down(game)).toBe(false);
		// One that fails at once: it's down for long enough to see.
		game.downloads.tryAgain();
		expect(down(game)).toBe(true);
		await wait(0.5);
		expect(down(game)).toBe(true);
		await wait(0.5);
		expect(down(game)).toBe(false);
		// One that's been asked for a moment ago, and that nothing's come of: it's given its three seconds, and then asked for again.
		answer = never;
		const before = asked.length;
		await until(() => asked.length > before);
		game.downloads.tryAgain();
		expect(down(game)).toBe(true);
		await wait(2);
		expect([down(game), asked.length]).toEqual([true, before + 1]);
		answer = comes;
		await wait(2);
		expect([game.screen, asked.length]).toEqual(['play', before + 2]);
	});
	test('a file that\'s cut short, or a page from somebody\'s wifi, isn\'t one', async () => {
		const wrong = [() => new Response(packs[HOME]!.slice(0, 5000)), () => new Response('<!DOCTYPE html>Sign in'), () => new Response(new ReadableStream({ start: (c) => c.error(new Error('Cut off')) })), () => new Response('', { status: 503 })];
		answer = (line) => (wrong.shift() ?? (() => comes(line)))();
		const game = await open();
		await wait(30);
		expect([game.screen, asked.length]).toEqual(['play', 5]);
	});
});

describe('a save', () => {
	const station = lines.get(OTHER)!.line.stations.find((s) => s.id !== home.station && content.beyond[s.id] && !lines.get(HOME)!.line.stations.some((h) => h.id === s.id))!.id;
	/** She closes the game in the tent at a station on the other line, or in a room under it. */
	async function left(): Promise<void> {
		save({ won: [ROOM], opened: [GATE], room: ROOM, lit: [home.station, station] });
		const game = await open();
		const { Shift } = await import('../src/rules/shift.ts'), { rails } = await import('../src/content/index.ts'), { stand } = await import('../src/rules/track.ts');
		const s = Shift.start(content, { seed: 1, weapon: Object.keys(content.weapons)[0]!, kind: 'day', lines: Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), line: OTHER, home: home.station, lit: [home.station, station], won: [ROOM!] });
		Object.assign(s.run, { at: stand(s.run.lines, OTHER, station), phase: 'fork' });
		s.getOff();
		const { kept: _, ...now } = JSON.parse(kept.get('minor-delays.save')!) as Record<string, unknown>;
		kept.set('minor-delays.save', JSON.stringify({ ...now, camp: s.camp() }));
		expect(game.screen).toBe('play');
	}
	test('at a station on another line opens there, and takes her home to the room that\'s on the same line', async () => {
		await left();
		asked = [];
		const game = await open();
		expect([game.screen, run(game).at, new Set(got())]).toMatchObject(['play', { line: OTHER, station }, new Set([OTHER])]);
		const before = kept.get('minor-delays.save');
		// It has what it needs to take her home too, whichever room that is.
		expect(JSON.parse(before!)).toMatchObject({ room: ROOM });
		game.quit();
		expect([game.screen, where(game)]).toEqual(['play', ROOM]);
	});
	test('on one line, with her room at home on another, waits for both, and asks the page for both next time', async () => {
		await left();
		kept.set('minor-delays.save', JSON.stringify({ ...JSON.parse(kept.get('minor-delays.save')!) as object, room: FIRST }));
		asked = [];
		answer = (line) => (line === HOME ? never() : comes(line));
		const game = await open();
		await wait(3);
		expect([game.deliveries.has(OTHER), game.screen, got().includes(HOME)]).toEqual([true, 'late', true]);
		expect(kept.get('minor-delays.on')!.split(' ').sort()).toEqual([HOME, OTHER].sort());
		answer = comes;
		await until(() => game.screen === 'play');
		expect(run(game).at).toMatchObject({ line: OTHER, station });
		run(game).end = 'down';
		game.quit();
		expect([game.screen, where(game)]).toEqual(['play', FIRST]);
	});
	test('is all still there if its line can\'t be reached, and it opens there once it can', async () => {
		await left();
		const before = kept.get('minor-delays.save');
		answer = cut;
		const game = await open();
		await wait(40);
		expect([game.screen, says(game), kept.get('minor-delays.save')]).toEqual(['late', `${LATE} Try again`, before]);
		answer = comes;
		await until(() => game.screen === 'play');
		expect(run(game).at).toMatchObject({ line: OTHER, station });
	});
	test('leaves a note for the page of whose drawings to ask for first', async () => {
		save({ won: [ROOM], opened: [GATE], room: ROOM });
		const game = await open();
		game.begin(OTHER);
		game.tell();
		expect(kept.get('minor-delays.on')).toBe(OTHER);
	});
});

describe('another line', () => {
	const keyed = { won: [ROOM], opened: [GATE], room: FIRST }, off = (line: string) => (line === HOME ? comes(line) : cut()), letGo = (game: Game) => { for (const key of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) game.controls.key(key, false); };
	test('is waited for at the end of a trip, if that\'s where her room is', async () => {
		answer = off;
		save(keyed);
		const game = await open();
		// She lost a trip, and the room she'd wake in is the other line's.
		game.save.room = ROOM!;
		run(game).end = 'down';
		game.quit();
		await wait(3);
		expect([game.screen, game.downloads.late, where(game)]).toEqual(['late', 'failed', FIRST]);
		answer = comes;
		game.downloads.tryAgain();
		await wait(1);
		expect([game.screen, where(game)]).toEqual(['play', ROOM]);
	});
	test('is waited for if that\'s where she\'s got to in another tab', async () => {
		answer = off;
		save(keyed);
		const old = await open(), other = await open();
		other.touched();
		other.save.room = ROOM!;
		other.tell();
		old.touched();
		await wait(3);
		expect([old.screen, old.downloads.late, where(old)]).toEqual(['late', 'failed', FIRST]);
		answer = comes;
		old.downloads.tryAgain();
		await wait(1);
		expect([old.screen, where(old), old.message]).toEqual(['play', ROOM, 'Picking up where you left off']);
	});
	test('comes by itself once home\'s quiet, if she can go there', async () => {
		save(keyed);
		const game = await open();
		expect(got()).toEqual([HOME]);
		await until(() => asked.length > 1, 8);
		expect(got()).toEqual([HOME, OTHER]);
		await wait(2);
		expect(game.deliveries.has(OTHER)).toBe(true);
		await wait(20);
		expect(asked.length).toBe(2);
	});
	test.each([{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }])('waits until she\'s on her way if the phone says %o', async (says) => {
		connection = says;
		save(keyed);
		const game = await open();
		run(game).fight!.player.x = content.rooms[FIRST]!.width! - 100;
		await wait(30);
		expect(got()).toEqual([HOME]);
		const lead = Object.values(content.rooms[GATE]!.leads!).find((l) => l.room === FIRST)!;
		Object.assign(run(game).fight!.player, { x: lead.x + 90, y: lead.y + 30 });
		await wait(1.5);
		expect(got()).toEqual([HOME, OTHER]);
	});
	test('comes at once when it\'s open on the map, and she goes there once it\'s here', async () => {
		connection = { saveData: true };
		save(keyed);
		const game = await open();
		game.screen = 'map';
		game.map.up = OTHER;
		await wait(1.2);
		expect(got()).toEqual([HOME, OTHER]);
		game.settled = true;
		game.goTo(OTHER, home.station);
		expect([game.screen, where(game)]).toEqual(['play', ROOM]);
	});
	test('if it\'s tapped on the map before it\'s here, she can wait or go back', async () => {
		connection = { saveData: true };
		answer = (line) => (line === HOME ? comes(line) : cut());
		save(keyed);
		const game = await open();
		game.screen = 'map';
		game.map.up = OTHER;
		game.goTo(OTHER, home.station);
		await wait(1);
		expect([game.screen, says(game)]).toEqual(['late', `${LATE} Try again Back`]);
		game.map.slide = 200;
		game.downloads.back!();
		expect([game.screen, game.map.up, game.map.slide]).toEqual(['map', OTHER, 200]);
		// Changing her mind means it, even once it's here.
		answer = comes;
		game.downloads.retry();
		await wait(5);
		expect([game.screen, where(game)]).toEqual(['map', FIRST]);
		// Walking up to it again is a fresh look.
		const { slide } = game.map;
		game.map.open();
		expect([slide, game.map.slide]).toEqual([200, 0]);
		game.map.up = OTHER;
		game.settled = true;
		game.goTo(OTHER, home.station);
		expect(where(game)).toBe(ROOM);
	});
	test('the way there doesn\'t take her until it can be drawn, and nothing else stops', async () => {
		answer = (line) => (line === HOME ? comes(line) : cut());
		save(keyed);
		const game = await open();
		toGate(game);
		await wait(1.5);
		expect([game.screen, where(game), game.message]).toEqual(['play', FIRST, LATE]);
		await wait(8);
		expect([where(game), game.message, run(game).fight!.over]).toEqual([FIRST, LATE, null]);
		answer = comes;
		await until(() => where(game) === GATE, 25);
		expect(game.message).not.toBe(LATE);
	});
	test('takes her once it\'s here, if she\'s let go and is still standing there', async () => {
		answer = off;
		save(keyed);
		const game = await open();
		toGate(game);
		await wait(1.5);
		letGo(game);
		await wait(20);
		// She's still told, or she'd think nothing was coming.
		expect([game.screen, where(game), game.message]).toEqual(['play', FIRST, LATE]);
		answer = comes;
		game.downloads.retry();
		await wait(3);
		expect([where(game), game.message]).toEqual([GATE, '']);
	});
	test('takes nobody who\'s turned away, or is doing something else by then', async () => {
		const turns: ((game: Game) => Promise<void> | void)[] = [
			async (game) => { game.controls.key('KeyS', true); await wait(0.15); letGo(game); },
			(game) => { game.controls.press('dash'); },
			async (game) => { game.trains.skippable = [{}] as never; game.trains.skip(); await wait(0.5); game.resume(); }
		];
		for (const turn of turns) {
			answer = off;
			save(keyed);
			const game = await open();
			toGate(game);
			await wait(1.5);
			letGo(game);
			await wait(0.5);
			expect(game.message).toBe(LATE);
			await turn(game);
			await wait(2);
			expect([game.screen, game.message === LATE]).toEqual(['play', false]);
			answer = comes;
			game.downloads.retry();
			await wait(3);
			expect([game.deliveries.has(OTHER), where(game)]).toEqual([true, FIRST]);
			// And it's only for what she was doing then. Going back takes her.
			toGate(game);
			await until(() => where(game) === GATE, 5);
			letGo(game);
		}
	});
	test('is still hers to walk through after a pause', async () => {
		answer = off;
		save(keyed);
		const game = await open();
		toGate(game);
		await wait(1.5);
		letGo(game);
		game.pause();
		answer = comes;
		game.downloads.retry();
		await wait(3);
		expect([game.screen, where(game)]).toEqual(['paused', FIRST]);
		game.resume();
		await until(() => where(game) === GATE, 3);
	});
	test.each(['holding the stick', 'only standing'])('isn\'t asked for any more often because she\'s there, %s', async (how) => {
		answer = off;
		save(keyed);
		const game = await open();
		toGate(game);
		await wait(1);
		if (how === 'only standing') letGo(game);
		await wait(60);
		const before = asked.length;
		expect(before).toBeLessThan(10);
		// Once it's been a while, it's about twice a minute.
		await wait(180);
		expect(asked.length - before).toBeLessThan(10);
		expect(asked.length - before).toBeGreaterThan(5);
	});
	test('is asked for at once when she gets to the way there, however long it was going to wait', async () => {
		answer = off;
		save(keyed);
		const game = await open();
		run(game).fight!.player.x = content.rooms[FIRST]!.width! - 100;
		// It's just been asked for, and won't be again for 24 seconds.
		await wait(60);
		let before = asked.length;
		await until(() => asked.length > before, 30);
		await wait(5);
		before = asked.length;
		answer = comes;
		toGate(game);
		await wait(2);
		expect([asked.length, where(game)]).toEqual([before + 1, GATE]);
	});
	test('and she can walk away from it', async () => {
		answer = (line) => (line === HOME ? comes(line) : cut());
		save(keyed);
		const game = await open();
		toGate(game);
		await wait(1.5);
		for (const key of ['KeyA', 'KeyD', 'KeyW']) game.controls.key(key, false);
		game.controls.key('KeyS', true);
		await wait(1);
		game.controls.key('KeyS', false);
		await wait(2);
		expect([game.screen, where(game), game.message]).toEqual(['play', FIRST, '']);
	});
});

describe('a file that\'s gone', () => {
	const built = (version: string) => `<meta name="version" content="${version}"><meta name="lines" content="${[...lines.keys()].map((l) => `${l} ${l}-${version}.txt`).join(' ')}"><script type="module" src="../assets/play-${version}.js"></script><link rel="stylesheet" href="../assets/play-${version}.css">`;
	beforeEach(() => { running = 'old'; site = built('old'); });
	test('is a new version, so with nothing started the page goes straight to it, once', async () => {
		answer = gone;
		const game = await open();
		await wait(5);
		// The site's own page doesn't know of another yet.
		expect([game.screen, reloads]).toEqual(['late', 0]);
		site = built('new');
		await wait(70);
		expect(reloads).toBe(1);
		// Everything she needs of it came first, and that's her line's drawings too.
		expect(fetched.sort()).toEqual([`${HOME}-new.txt`, 'play-new.css', 'play-new.js'].sort());
		// The same again, if that got it nowhere.
		await open();
		await wait(70);
		expect(reloads).toBe(1);
	});
	test('is looked for at once when she presses "Try again", however lately it was', async () => {
		answer = gone;
		const game = await open();
		await wait(2);
		site = built('new');
		await wait(5);
		expect([game.downloads.late, reloads]).toEqual(['failed', 0]);
		game.downloads.tryAgain();
		await wait(1);
		expect(reloads).toBe(1);
	});
	test('isn\'t reloaded for until the new version\'s drawings can be had', async () => {
		answer = gone;
		file = (name) => (name.endsWith('.txt') ? gone() : new Response('all of it'));
		const game = await open();
		await wait(2);
		site = built('new');
		game.downloads.tryAgain();
		await wait(1);
		expect([fetched.includes(`${HOME}-new.txt`), reloads, game.screen]).toEqual([true, 0, 'late']);
		file = () => new Response('all of it');
		game.downloads.tryAgain();
		await wait(1);
		expect(reloads).toBe(1);
	});
	test('a reload she\'s asked for waits for the new drawings as well', async () => {
		save({});
		site = built('new');
		const game = await open();
		await until(() => game.screen === 'version', 5);
		file = (name) => (name.endsWith('.txt') ? gone() : new Response('all of it'));
		await game.downloads.reload();
		expect([fetched.includes(`${HOME}-new.txt`), reloads, game.screen]).toEqual([true, 0, 'play']);
		file = () => new Response('all of it');
		game.screen = 'version';
		await game.downloads.reload();
		expect(reloads).toBe(1);
	});
	test('is asked about when she\'s at home, and never in the middle of something', async () => {
		answer = (line) => (line === HOME ? comes(line) : gone());
		save({ won: [ROOM], opened: [GATE], room: FIRST });
		const game = await open();
		site = built('new');
		await until(() => asked.length > 1, 8);
		await until(() => game.screen === 'version', 70);
		expect(reloads).toBe(0);
		game.downloads.later();
		expect(game.screen).toBe('play');
		// She's said no, so it's only asked again at the gate, which can't open without it.
		await wait(30);
		expect(game.screen).toBe('play');
		toGate(game);
		await wait(1);
		expect([game.screen, where(game)]).toEqual(['version', FIRST]);
	});
	test('that\'s back a minute later is only late', async () => {
		answer = gone;
		const game = await open();
		await wait(20);
		answer = comes;
		await until(() => game.screen === 'play');
		expect(reloads).toBe(0);
	});
});

describe('the ?test page', () => {
	test('has every line\'s, and the rooms that aren\'t anywhere yet, before it shows one', async () => {
		vi.stubGlobal('location', { href: `${PAGE}?test&room=${ROOM}`, pathname: '/play/', search: `?test&room=${ROOM}` });
		answer = async (line) => { if (line === SPARE) await new Promise((go) => setTimeout(go, 2000)); return comes(line); };
		const game = await open();
		expect([game.screen, got().sort()]).toEqual(['late', Object.keys(packs).sort()]);
		await until(() => game.screen === 'play', 5);
		expect(where(game)).toBe(ROOM);
		expect(kept.has('minor-delays.on')).toBe(false);
	});
});
