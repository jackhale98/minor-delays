import { beforeEach, describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import { at, built, finish, goTo, HOME, hurry, NOON, open, PAGE, page, peek, pretend, reads, ride, stations, wait } from './pretend.ts';

describe('a new version', () => {
	const MINUTES = 60;
	/** The page goes behind something else for a while and comes back, as App.svelte tells it. */
	const leave = async (game: Game, seconds: number) => { pretend.hidden = true; game.pause(); await wait(seconds); pretend.hidden = false; game.downloads.returned(); await wait(0.5); };
	beforeEach(() => { pretend.running = 'old'; pretend.site = built('new'); });

	test('is asked about at home, in a few words', async () => {
		const game = await open(NOON);
		expect(game.screen).toBe('version');
		expect((await reads('Between', game)).trim()).toBe('New version Reload Later');
		expect(pretend.pages).toEqual([{ url: PAGE, cache: 'reload' }]);
		expect(pretend.files).toEqual([]);
		await game.downloads.reload();
		expect(pretend.files).toEqual(['play-new.js', 'play-new.css']);
		// The page itself was asked for again, past whatever the phone had kept.
		expect(pretend.pages).toEqual([{ url: PAGE, cache: 'reload' }, { url: PAGE, cache: 'reload' }]);
		expect(pretend.reloads).toBe(1);
	});
	test('isn\'t reloaded for unless all of it came', async () => {
		const missing = [() => new Response('Not found', { status: 404 }), () => { throw new Error('Refused'); }, () => new Response(new ReadableStream({ start: (c) => c.error(new Error('Cut off')) }))];
		for (const kind of ['.js', '.css']) for (const answer of missing) {
			const game = await open(NOON);
			pretend.file = (name) => (name.endsWith(kind) ? answer() : new Response('all of it'));
			await game.downloads.reload();
			expect(pretend.reloads).toBe(0);
			expect(game).toMatchObject({ screen: 'play', message: 'No connection' });
		}
		// A page with nothing to run is no use either.
		const game = await open(NOON);
		pretend.site = () => '<meta name="version" content="new">';
		await game.downloads.reload();
		expect(pretend.reloads).toBe(0);
	});
	test('can be put off while it\'s on its way, for good', async () => {
		let come = () => {};
		pretend.file = () => new Promise((ok) => { const last = come; come = () => { last(); ok(new Response('all of it')); }; });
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
		expect(pretend.reloads).toBe(0);
		expect(game.screen).toBe('version');
	});
	test('goes by the last press, whatever comes of the ones before', async () => {
		const waiting: ((answer: Response) => void)[] = [];
		pretend.file = () => new Promise((ok) => waiting.push(ok));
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
		expect(pretend.reloads).toBe(1);
	});
	test('isn\'t asked about again each time she comes back, once it couldn\'t be had', async () => {
		const game = await open(NOON);
		pretend.site = null;
		await game.downloads.reload();
		for (let i = 0; i < 4; i++) { await leave(game, 1 * MINUTES); game.resume(); expect(game.screen).toBe('play'); }
		pretend.site = built('new');
		await leave(game, 11 * MINUTES);
		game.resume();
		expect(game.screen).toBe('version');
	});
	test('leaves alone what another tab has saved since', async () => {
		pretend.site = built('old');
		const one = await open(NOON);
		const further = JSON.stringify({ ...structuredClone(JSON.parse(pretend.kept.get('minor-delays.save') ?? '{}')), version: 2, lit: stations.slice(0, 5).map((s) => s.id), purse: { cents: 4200, tickets: {} }, skips: 1 });
		pretend.kept.set('minor-delays.save', further);
		pretend.site = built('new');
		await leave(one, 11 * MINUTES);
		one.resume();
		expect(one.screen).toBe('version');
		expect(pretend.kept.get('minor-delays.save')).toBe(further);
		await one.downloads.reload();
		expect(pretend.kept.get('minor-delays.save')).toBe(further);
	});
	test('is only reloaded for while there\'s a connection', async () => {
		const game = await open(NOON);
		pretend.site = null;
		await game.downloads.reload();
		expect(pretend.reloads).toBe(0);
		expect(game).toMatchObject({ screen: 'play', message: 'No connection' });
		// Backing out while it's still asking the site is backing out.
		pretend.site = built('new');
		const quick = await open(NOON), going = quick.downloads.reload();
		quick.downloads.later();
		await going;
		expect(pretend.reloads).toBe(0);
		expect(quick).toMatchObject({ screen: 'play', message: '' });
		// Found on the way out, and the signal's gone by the time she's home: there's no use asking.
		const away = await open(NOON);
		away.downloads.later();
		await ride(away);
		away.pause();
		pretend.site = null;
		await leave(away, 11 * MINUTES);
		away.giveUp(); away.quit();
		await wait(1);
		expect(away.screen).toBe('play');
	});
	test('isn\'t there when it\'s the same one, there\'s no connection, or some other page answers', async () => {
		for (const answer of [built('old'), null, () => '<title>Hotel Wi-Fi</title>', () => { throw new Error('Cut off'); }]) {
			pretend.site = answer;
			expect((await open(NOON)).screen).toBe('play');
		}
		expect(pretend.pages).toHaveLength(4);
	});
	test('is never looked for while the game is being worked on', async () => {
		pretend.running = 'dev';
		expect((await open(NOON)).screen).toBe('play');
		expect(pretend.pages).toEqual([]);
	});
	test('waits for the end of a trip, and for her to be back on the platform', async () => {
		pretend.site = built('old');
		const game = await open(NOON);
		await ride(game);
		pretend.site = built('new');
		// Coming back to the front looks, but it isn't the time to ask.
		await leave(game, 11 * MINUTES);
		expect(pretend.pages).toHaveLength(2);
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
		pretend.site = built('old');
		const game = await open(NOON);
		await ride(game);
		pretend.site = built('new');
		game.pause();
		await wait(11 * MINUTES);
		game.giveUp();
		await wait(0.5);
		game.quit();
		expect(game.screen).toBe('version');
	});
	describe('isn\'t asked about', () => {
		const later = async (before: (game: Game) => unknown) => {
			pretend.site = built('old');
			const game = await open(NOON);
			await before(game);
			pretend.site = built('new');
			await leave(game, 11 * MINUTES);
			return game;
		};
		test('over another menu, until it\'s closed', async () => {
			const map = await later((g) => { g.screen = 'map'; });
			expect(map.screen).toBe('map');
			map.resume();
			expect(map.screen).toBe('version');
		});
		test('with the lights off', async () => {
			const dark = await later(async (g) => { await goTo(g, 'lights'); g.use(); });
			dark.resume();
			await wait(1);
			expect(dark).toMatchObject({ screen: 'play', safe: false });
		});
		test('once she\'s held the platform and been paid for it, which is worth keeping too', async () => {
			const paid = await later(async (g) => { await goTo(g, 'lights'); g.use(); peek(g).paid = 1; await wait(1); await goTo(g, 'lights'); g.use(); });
			paid.resume();
			await wait(1);
			expect(paid).toMatchObject({ screen: 'play', safe: true, begun: true });
		});
		test('with a wait just skipped', async () => {
			const skipped = await later(async (g) => { await wait(1.5); hurry(g); expect(g.trains.skips).toBe(2); });
			skipped.resume();
			expect(skipped.screen).toBe('play');
		});
		test('at a pretend hour', async () => {
			const moved = await later((g) => g.test.pretend('late'));
			moved.resume();
			expect(moved.screen).toBe('play');
		});
	});
	test('found while she\'s choosing a train to skip to doesn\'t waste the skip', async () => {
		pretend.site = built('old');
		const game = await open(NOON);
		await wait(1.5);
		const [first] = game.trains.skippable;
		await leave(game, 11 * MINUTES);
		game.resume();
		await wait(1.5);
		pretend.site = built('new');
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
	}, 120_000);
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
		pretend.site = built('old');
		const game = await open(NOON);
		for (let i = 0; i < 9; i++) { await leave(game, 60); game.resume(); }
		expect(pretend.pages).toHaveLength(1);
		await leave(game, 60);
		expect(pretend.pages).toHaveLength(2);
	});
	test('that a reload didn\'t get isn\'t asked about again straight away', async () => {
		await (await open(NOON)).downloads.reload();
		const again = await open(NOON);
		expect(again.screen).toBe('play');
		// It's a different one now, so that's worth asking.
		pretend.site = built('newer');
		expect((await open(NOON)).screen).toBe('version');
		pretend.site = built('new');
		const game = await open(NOON);
		await leave(game, 5);
		game.resume();
		expect(game.screen).toBe('play');
		// By the next look, it's worth another try.
		await leave(game, 11 * MINUTES);
		game.resume();
		expect(game.screen).toBe('version');
		// The reload worked.
		pretend.running = 'new';
		expect((await open(NOON)).screen).toBe('play');
	});
	test('leaves everything saved as it was', async () => {
		const camp = { purse: { cents: 610, tickets: { '1A': 2 } }, lit: [HOME, stations[at + 1]!.id], weapon: Object.keys(fightContent.weapons).at(-1)!, owns: [Object.keys(fightContent.weapons).at(-1)!], seen: ['move'], quiet: true };
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, camp: null, ...camp }));
		await (await open(NOON)).downloads.reload();
		pretend.running = 'new';
		const game = await open(NOON);
		expect(game.save).toMatchObject(camp);
		expect(game.screen).toBe('play');
	});
	test('isn\'t asked about at a camp, and the camp is there whichever version opens it', async () => {
		pretend.site = built('old');
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: stations.map((s) => s.id), weapon: '', seen: [], quiet: false, camp: null }));
		const game = await open(NOON);
		await ride(game); await finish(game); await wait(0.5); game.getOff(); await wait(1.5);
		const { at: where, powers, found } = structuredClone(peek(game));
		expect(where).not.toBe(at);
		pretend.site = built('new');
		const old = await open(NOON);
		expect(old).toMatchObject({ screen: 'play', away: true });
		pretend.running = 'new';
		expect(peek(await open(NOON))).toMatchObject({ at: where, powers, found });
	});
	test('isn\'t asked about when a reload would lose what the browser won\'t save', async () => {
		pretend.blocked = true;
		expect((await open(NOON)).screen).toBe('play');
		pretend.blocked = false;
		// Or when the last thing it tried to save didn't fit.
		pretend.site = built('old');
		const full = await open(NOON);
		full.kept = false;
		pretend.site = built('new');
		await leave(full, 11 * MINUTES);
		full.resume();
		expect(full.screen).toBe('play');
	});
});
