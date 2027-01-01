import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { fightContent, lines, map } from '../../src/content/index.ts';
import { beyondAt } from '../../src/rules/beyond.ts';
import { pieces } from '../../src/rules/builds.ts';
import { stationLamps } from '../../src/rules/lamps.ts';
import { gatesOf, homeRooms, offOf } from '../../src/rules/home.ts';
import { money } from '../../src/play/words.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import type { Upgrade, Weapon } from '../../src/rules/content.ts';
import alerts from '../recorded/alerts-blue.json' with { type: 'json' };
import shuttles from '../recorded/alerts-blue-shuttles.json' with { type: 'json' };
import orangeShuttles from '../recorded/alerts-orange-shuttles.json' with { type: 'json' };
import vehicles from '../recorded/vehicles.json' with { type: 'json' };
import { approach, beat } from '../rules.ts';
import { together } from '../whole.ts';
import { type Answer, at, EVENING, finish, goIn, goTo, heal, heard, HOME, LINE, live, NIGHT, NOON, onto, open, page, peek, pretend, reads, ride, stand, stations, takeBack, tend, until, UP, UPSTAIRS, wait } from './pretend.ts';

describe('home', () => {
	test('it opens there, and it\'s safe', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		expect(game).toMatchObject({ screen: 'play', safe: true, near: '', feed: 'live' });
		expect(game.trains.board.length).toBe(3);
		await until(() => { expect(peek(game).fight!.growth).toEqual([]); return peek(game).fight!.time > 50; }, 60);
		expect(peek(game)).toMatchObject({ health: peek(game).full, phase: 'fight' });
	});
	test('the map holds the train, and closes again', async () => {
		pretend.feed = (url) => (url.includes('/vehicles') ? vehicles : live()(url));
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
		expect(JSON.parse(pretend.kept.get('minor-delays.save')!).weapon).toBe(other);
	});
	const saved = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as Save, keeps = (more: Partial<Save>) => pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, ...more }));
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
				pretend.kept = new Map(old ? [['minor-delays.save', JSON.stringify(old)]] : []);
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
			const out = Object.values(stations).find((s) => s.id !== HOME && (beyondAt(fightContent, s.id)?.by ?? !beyondAt(fightContent, s.id)))!.id;
			vi.stubGlobal('location', { ...location, search: '?test' });
			const there = await open(NOON);
			there.test.visit(out, []);
			const { built: _, ...before } = JSON.parse(pretend.kept.get('minor-delays.save.try')!) as Save;
			vi.stubGlobal('location', { ...location, search: '' });
			pretend.kept = new Map([['minor-delays.save', JSON.stringify(before)]]);
			const game = await open(NOON);
			expect([peek(game).at.station, peek(game).built, game.save.built]).toEqual([out, UP, UP]);
		});
		test('a new game wins back an empty platform, and it\'s still empty when it\'s opened again', async () => {
			pretend.kept = new Map();
			let game = await open(NOON);
			await takeBack(game);
			expect([saved().lit, saved().built, peek(game).built]).toEqual([[HOME], [], []]);
			game = await open(NOON);
			expect([game.save.built, peek(game).fight!.kind]).toEqual([[], 'home']);
		});
		test('the test page can go to any night at home, and leaves the real one alone', async () => {
			vi.stubGlobal('location', { ...location, search: '?test' });
			const game = await open(NOON), was = pretend.kept.get('minor-delays.save');
			for (const [so, up] of [['first', 0], ['trip', 0], ['some', 3], ['all', UP.length]] as const) {
				game.test.settle(so);
				await wait(0.6);
				expect([peek(game).built.length, peek(game).fight!.kind, game.screen]).toEqual([up, 'home', 'play']);
			}
			expect(pretend.kept.get('minor-delays.save')).toBe(was);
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
		pretend.feed = live();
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
		pretend.feed = live();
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
		pretend.feed = live();
		const game = await open(EVENING);
		await ride(game);
		expect(game.safe).toBe(false);
		game.pause(); game.quit();
		expect(game).toMatchObject({ screen: 'play', safe: true, title: '' });
		expect(peek(game)).toMatchObject({ stops: 0, powers: {}, train: null });
	});
});

describe('the map at home', () => {
	/** Everything the MBTA had to say that morning. */
	const morning = (url: string) => (url.includes('/vehicles') ? vehicles : url.includes('/alerts') ? alerts : live()(url));
	/** She's heard what was posted that morning already. */
	beforeEach(() => void pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], alerts: { told: alerts.data.map((a) => a.id), fixed: [] } })));
	const atMap = async (when = EVENING) => { const game = await open(when); await goTo(game, 'map'); game.use(); await wait(0.5); return game; };
	const closeUp = (game: Game) => game.look(() => game.map.choose(HOME)), open1 = map.runs.flatMap((r, i) => (r.open ? [i] : []));
	/** What it asks for over a while, by the name of the request. */
	const asks = async (seconds: number) => { pretend.asked = []; await wait(seconds); return Object.fromEntries(['predictions', 'vehicles', 'alerts'].map((k) => [k, pretend.asked.filter((a) => a === k).length])); };

	test('the whole of it is one request for every line, in place of the line\'s own', async () => {
		pretend.feed = morning;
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
		pretend.feed = morning;
		const game = await atMap();
		pretend.asked = [];
		for (let i = 0; i < 60; i++) { await wait(3); if (game.map.up) game.look(() => game.map.back()); else closeUp(game); }
		expect(pretend.asked.length).toBeLessThanOrEqual(3 * 6);
		pretend.hidden = true;
		expect(await asks(60)).toEqual({ predictions: 0, vehicles: 0, alerts: 0 });
		pretend.hidden = false;
		game.resume();
		await wait(100);
		expect((await asks(60)).vehicles).toBe(0);
	});
	test('after a long look at all of it, the platform is still on the live feed', async () => {
		pretend.feed = morning;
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
		pretend.feed = morning;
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
		pretend.feed = (url) => (url.includes(`/${late}`) && answered < 1 ? new Promise((done) => setTimeout(() => { answered++; done(morning(url)); }, 5000)) : morning(url));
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
		pretend.feed = (url) => (url.includes('/alerts') ? wide : morning(url));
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
		pretend.feed = morning;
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

describe('station pages', () => {
	// One stop away, with nowhere to explore from it.
	const [side] = [1, -1].filter((d) => stations[at + d] && (beyondAt(fightContent, stations[at + d]!.id) ?? { lights: true }).lights) as [1 | -1], next = stations[at + side]!, { [next.id]: page } = lines.get(LINE)!.stations, toward = side > 0 ? stations.at(-1)! : stations[0]!;
	const saved = () => JSON.parse(pretend.kept.get('minor-delays.save') ?? '{}').read as string[] | undefined;
	/** Stands her by something she can use. */
	const by = async (game: Game, does: string) => { const { player, room } = peek(game).fight!, use = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x: use.x, y: use.y }); await wait(0.2); };
	test('are found on a lit platform and read there, never handed over', async () => {
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: '', seen: [], quiet: false, skips: 3 }));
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
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, next.id], built: UP, weapon: '', seen: [], quiet: false, read: [next.id, 'place-gone', 7] }));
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

describe('a room off home, up some stairs', () => {
	const [id] = Object.keys(fightContent.rooms).filter((r) => offOf(fightContent, r)) as [string], lead = Object.values(fightContent.rooms[id]!.leads!)[0]!, hers = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as Save;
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
		pretend.kept.set('minor-delays.save', JSON.stringify(save));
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
	const hers = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as Save;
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
		pretend.feed = (url) => { urls.push(url); if (!url.includes('/alerts')) throw new Error('No trains'); return { data: asks.flat() }; };
		pretend.kept.set('minor-delays.save', JSON.stringify(save));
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
		pretend.kept.set('minor-delays.save', JSON.stringify(save));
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
			pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built, tools }));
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
		const { report } = JSON.parse(pretend.kept.get('minor-delays.reports')!).at(-1);
		expect(report).toMatchObject({ line: line.id, from: HOME, to: HOME, end: 'home' });
		// The next day starts where she left off.
		const again = await open(NOON);
		expect([again.line.id, again.run!.fight!.room, again.run!.won]).toEqual([line.id, room, expect.arrayContaining([room])]);
	});
	const { boss: big } = fightContent.rooms[fightContent.rooms[next]!.before!]!, does = fightContent.enemies[big!]!.behavior, { gone } = (does as Extract<typeof does, { do: 'boss' }>).leaves!;
	test.each([0.1, 1, 3, gone - 1, gone + 1])('close the page %s seconds after it\'s dead, or start over, and the room\'s still hers', async (after) => {
		for (const how of ['closed', 'over'] as const) {
			pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] }));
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
		const go = async () => { pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] })); const game = await open(NOON); game.test.goThrough(game.test.passages[0]!.id); await across(game, { powers: had, paid: 1 }); expect([game.run!.powers, game.safe]).toEqual([{}, false]); return game; }, has = ({ run }: Game) => [run!.fight!.kind, run!.powers, run!.paid, run!.health === run!.full];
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
	const hersNow = (more: object = {}) => void pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, won: [next], opened: gatesOf(fightContent, next), ...more }));
	const routes = () => { const urls: URL[] = [], was = pretend.feed!; pretend.feed = (url) => { urls.push(new URL(url)); return was(url); }; return () => urls.splice(0).filter((u) => /predictions|alerts/.test(u.pathname)).map((u) => u.searchParams.get('filter[route]')); };
	test('on the test page the map still has it open at another hour', async () => {
		hersNow();
		const game = await open(NOON), open_ = () => game.map.system.runs.filter((r) => r.open).map((r) => r.line.id).toSorted();
		for (const hour of ['late', 'rush', null] as const) { game.test.pretend(hour); expect([game.screen, open_()], `${hour}`).toEqual(['map', [LINE, other].toSorted()]); }
	});
	test('the MBTA is only asked about lines that are hers', async () => {
		pretend.feed = live();
		const all = routes();
		await open(EVENING);
		expect(new Set(all())).toEqual(new Set([LINE]));
	});
	test('a line there\'s no way onto yet is nowhere in the game, even if she\'s been to every station and read about it', async () => {
		pretend.feed = live((a) => together(a, LINE, [lines.get(other)!.line], Date.parse(EVENING)) as unknown as Answer);
		const all = routes(), mine = [LINE, other], every = [...new Set(mine.flatMap((id) => lines.get(id)!.line.stations.map((s) => s.id)))], shut = [...lines.values()].filter(({ line }) => !mine.includes(line.id));
		// There's one that stops where hers do, or this says nothing.
		expect(shut.some(({ line }) => line.stations.some((s) => every.includes(s.id)))).toBe(true);
		hersNow({ lit: every, read: every });
		const game = await open(EVENING), names = (shown: { id: string }[]) => shown.map((l) => l.id).toSorted();
		await goTo(game, 'map'); game.use(); await wait(0.5);
		const open_ = names(game.map.system.runs.filter((r) => r.open).map((r) => r.line));
		game.resume(); game.house.readLamps(); game.house.browse();
		expect([game.hers, names(game.house.boards), names(game.house.shelf), open_].map((l) => [...new Set(l)].toSorted())).toEqual(Array(4).fill(mine.toSorted()));
		await wait(60);
		expect(new Set(all())).toEqual(new Set([mine.join()]));
	});
	test('two lines are asked about at once, no more often than one', async () => {
		pretend.feed = live((a) => together(a, LINE, [lines.get(other)!.line], Date.parse(EVENING)) as unknown as Answer);
		const all = routes();
		hersNow();
		const game = await open(EVENING);
		expect(new Set(all())).toEqual(new Set([`${LINE},${other}`]));
		pretend.asked = [];
		await wait(60);
		expect(pretend.asked.filter((a) => a === 'predictions').length).toBeLessThanOrEqual(3);
		// Through to the other room and its trains are there already, live, without another request.
		all(); await across(game); await wait(0.5);
		expect([game.line.id, game.feed, game.trains.board.length > 0]).toEqual([other, 'live', true]);
		expect(all().length).toBeLessThanOrEqual(2);
	});
	test('a new game started in there is her first night at home, with the way shut and only home\'s line asked about', async () => {
		pretend.feed = live((a) => together(a, LINE, [lines.get(other)!.line], Date.parse(EVENING)) as unknown as Answer);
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
	const posting = (on: Record<string, object[]>) => { pretend.feed = (url) => { if (url.includes('/alerts')) return { data: new URL(url).searchParams.get('filter[route]')!.split(',').flatMap((id) => on[id] ?? []) }; throw new Error('No trains'); }; };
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
		const game = await open(NOON), times: number[] = [], was = pretend.feed!;
		await wait(75); heard(game);
		await ride(game, 0, 'Sullivan Square');
		const all = routes(), read = pretend.feed!;
		pretend.feed = (url) => { if (url.includes('/alerts')) times.push(Date.now()); return read(url); };
		const seen: string[] = [];
		for (let i = 0; i < 3 && !game.trains.cars.some((c) => c.name === 'Shuttle bus'); i++) {
			for (let t = 0; t < 70; t++) { Object.assign(game.run!.fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null, left: Math.max(4, game.run!.fight!.left) }); heal(game); await wait(1); }
			await finish(game); await wait(1.5);
			seen.push(called(game.run!.at.station));
			game.settled = true;
			if (!game.trains.cars.some((c) => c.name === 'Shuttle bus')) game.onward(0);
			await wait(1);
		}
		pretend.feed = was;
		expect(seen.length).toBeGreaterThan(1);
		expect(times.length).toBeGreaterThan(1);
		// Hers first, whichever that is.
		expect(new Set(all())).toEqual(new Set([`${other},${LINE}`]));
		expect(Math.min(...times.slice(1).map((t, i) => t - times[i]!))).toBeGreaterThanOrEqual(6e4);
	});
	test('the test page has a bus for each line, and on hers that room\'s already won', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		pretend.feed = null;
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
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit, built: UP, ...more }));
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
		vi.doMock('../../src/rules/lamps.ts', async (actual) => { const real = await actual<typeof import('../../src/rules/lamps.ts')>(); return { stationLamps: (...args: Parameters<typeof real.stationLamps>) => { const out = real.stationLamps(...args); seen.push(out); return out; } }; });
		onTestFinished(() => void vi.doUnmock('../../src/rules/lamps.ts'));
		const game = await at([HOME, blue[0]!, 'place-aqucl']), outside = seen.at(-1);
		expect(outside).toBeDefined();
		await read(game);
		expect(game.house.boards[0]!.lamps.map(({ name: _, ...lamp }) => lamp)).toEqual(outside);
	});
});
