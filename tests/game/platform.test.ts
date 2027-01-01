import { describe, expect, test, vi } from 'vitest';
import type { Game } from '../../src/play/game.svelte.ts';
import { EVENING, goTo, hurry, live, NOON, open, peek, pretend, reads, ride, tend, until, wait } from './pretend.ts';

describe('the platform\'s time', () => {
	/** The page goes behind something else and comes back, as App.svelte tells it. */
	const away = async (game: Game, seconds: number) => { pretend.hidden = true; game.seen(); await wait(seconds); pretend.hidden = false; game.seen(); await wait(0.5); game.resume(); await wait(1.2); };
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
		if (isLive) pretend.feed = live();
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
		pretend.feed = live();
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
			vi.stubGlobal('requestAnimationFrame', (go: (t: number) => void) => { const next = () => (pretend.hidden ? setTimeout(next, 50) : go(Date.now())); return setTimeout(next, 50); });
			if (isLive) pretend.feed = live();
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
			pretend.hidden = true; game.seen(); await wait(seconds); pretend.hidden = false; game.seen(); await wait(1.2);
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
			else if (how === 'leaving') { await wait(5); pretend.hidden = true; game.seen(); await wait(8); pretend.hidden = false; game.seen(); }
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
		pretend.feed = live();
		const game = await open(EVENING);
		expect(await reads('Hud', game)).toMatch(/^\s*Live /);
		pretend.feed = null;
		await until(tend(game, () => game.feed !== 'live'), 400);
		expect(await reads('Hud', game)).toMatch(/^\s*On the timetable /);
		// After a skip they're still the real ones, but not now.
		pretend.feed = live();
		const ahead = await open(EVENING);
		hurry(ahead);
		await wait(1.5);
		expect(ahead.feed).toBe('live');
		expect(await reads('Hud', ahead)).not.toMatch(/Live|timetable/);
	});
});
