import { describe, expect, test, vi } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Clack } from '../../src/rules/switchboard.ts';
import vehicles from '../recorded/vehicles.json' with { type: 'json' };
import { whole } from '../whole.ts';
import { EVENING, HOME, live, NOON, onto, open, peek, pretend, reads, ride, settle, stand, stations, tend, until, wait, withCars } from './pretend.ts';

describe('the switchboard', () => {
	const OUT = stations[(stations.length - 1) >> 1]!.id, trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	// The trains and the trips were recorded an hour apart, so each train's on a trip going its way. Any at Wonderland have only just turned around.
	const RUNNING = whole().included.filter((r) => r.type === 'vehicle') as unknown as typeof vehicles.data, fronts = new Map(RUNNING.filter((v) => v.relationships.stop.data!.id !== '70059').map((v) => [v.relationships.trip.data!.id, v.attributes.carriages[0]!.label]));
	type Running = (typeof RUNNING)[number];
	const real = (change: (v: Running) => Running = (v) => v, trips = live()) => (url: string) => withCars(structuredClone(RUNNING).map(change), trips)(url);
	const mine = (game: Game) => game.switchboard.awaited.find((a) => a.mine)!;
	/** Says which way she's going, or whichever has the first train. */
	const goes_ = async (game: Game, way = game.switchboard.awaited[0]!.direction) => { await until(() => game.settled, 2); game.switchboard.goes(game.switchboard.asking.find((a) => a.way === way)!); };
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
		pretend.feed = live();
		const game = await open(EVENING);
		await take(game);
		await until(() => { still(game); return mine(game).left < 60; }, 400);
		await last(game);
		const { to, service } = mine(game), { state } = game.switchboard.switches!, tidy = () => { still(game); if (!clean) state.trains[service]!.now = 1; }, first = game.trains.board[0]!.trip, due = Date.now() + mine(game).left * 1e3;
		state.row = 4;
		// The next time anyone asks, it's here.
		pretend.feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === first ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) - due + Date.now() + off * 1e3).toISOString() : v])) } : d)) }));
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
		'leaving the page': async (game) => { game.pause(); pretend.hidden = true; game.seen(); await wait(20); pretend.hidden = false; game.seen(); },
		'locking the phone': async (game) => { pretend.hidden = true; game.seen(); vi.setSystemTime(Date.now() + 100e3); pretend.hidden = false; game.seen(); },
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
		const { picks } = game.switchboard.switches!.state, old = JSON.parse(pretend.kept.get('minor-delays.save.try')!);
		expect(old.wait.way).toEqual(game.switchboard.switches!.way);
		delete old.wait.way;
		delete old.wait.by;
		pretend.kept.set('minor-delays.save.try', JSON.stringify(old));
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
		pretend.feed = real();
		const game = await open(EVENING);
		await take(game);
		const [a, b] = game.trains.board.filter((r, i, all) => all.findIndex((o) => o.right === r.right) === i), shift = game.switchboard.awaited.find((x) => x.to === a!.to)!.left - game.switchboard.awaited.find((x) => x.to === b!.to)!.left;
		// The second one's moved up until it's right behind the first.
		pretend.feed = real(undefined, live((all) => ({ ...all, data: all.data.map((d) => (d.relationships.trip.data.id === b!.trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) + shift * 1e3 + apart).toISOString() : v])) } : d)) })));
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
		pretend.feed = live();
		const game = await open(EVENING);
		await take(game);
		await last(game);
		const { state } = game.switchboard.switches!, hers = mine(game), other = game.trains.board.find((r) => r.right !== !!hers.direction)!, off = game.switchboard.awaited.find((a) => a.to === other.to)!.left;
		state.row = 4; state.trains[hers.service]!.now = 1;
		// The other's half a minute before hers now.
		pretend.feed = live((all) => ({ ...all, data: all.data.map((d) => (d.relationships.trip.data.id === other.trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' && /^\d{4}-/.test(v) ? new Date(Date.parse(v) - (off - hers.left + 25) * 1e3).toISOString() : v])) } : d)) }));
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
		pretend.feed = real();
		const asks = async (out: boolean) => {
			const game = await open(EVENING);
			game.begin();
			pretend.asked = [];
			for (let i = 0; i < 200; i++) { if (out && game.switchboard.switchable) game.switchboard.takeOut(); if (game.screen === 'switchboard') still(game); await wait(1); }
			vi.clearAllTimers();
			return ['predictions', 'vehicles', 'alerts'].map((k) => pretend.asked.filter((a) => a === k).length);
		}, without = await asks(false);
		// Three a minute for where the trains are.
		expect(without[0]).toBeGreaterThan(8);
		expect(without[0]).toBeLessThanOrEqual(11);
		expect(without[1]).toBe(0);
		expect(await asks(true)).toEqual(without);
	});
	describe('real train numbers', () => {
		const turned = (v: Running) => ({ ...v, attributes: { ...v.attributes, carriages: v.attributes.carriages.toReversed() } });
		const known = async () => { trying(); pretend.feed = real(); const game = await open(EVENING); await take(game); return game; };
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
			pretend.feed = real();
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
			expect(pretend.asked).not.toContain('vehicles');
		});
		test('one that turns up halfway through a round waits for the next, and then it\'s the same whatever the feed says', async () => {
			trying();
			pretend.feed = live();
			const game = await open(EVENING);
			await take(game);
			game.switchboard.awaits(game.switchboard.awaited.toSorted((a, b) => b.left - a.left)[0]!.service);
			const { state, numbers } = game.switchboard.switches!;
			// A round with a train that would have a number, and long enough for the feed to say so before it's over.
			await until(() => { still(game); if (game.switchboard.choices.length || state.roads.length) game.switchboard.take(0); return !!state.job && state.job.left > 30 && fronts.has(trip(game, state.job.trains[0]!.train)); }, 400);
			// As soon as one's known they're all the other way round.
			pretend.feed = real();
			const all = await rounds(game, 200, () => { if (Object.keys(numbers).length) pretend.feed = real(turned); }), was = { ...numbers }, named = all.filter((r) => !r.names.has(undefined));
			expect(all.map((r) => r.names.size)).toEqual(all.map(() => 1));
			expect([...all[0]!.names]).toEqual([undefined]);
			expect([...named[0]!.names]).toEqual([fronts.get(named[0]!.trip)]);
			for (const { train, names } of named.slice(1)) expect([...names]).toEqual([was[train]]);
			pretend.feed = null;
			await wait(120);
			expect(numbers).toMatchObject(was);
			expect(game.trains.source).toBe('On the timetable');
		});
		test('one that turns up during her own train\'s round is on the sign when that\'s in', async () => {
			trying();
			pretend.feed = live();
			const game = await open(EVENING);
			await take(game);
			await last(game);
			const { state, numbers } = game.switchboard.switches!, { train } = state.job!.trains[0]!, front = fronts.get(trip(game, train));
			expect([front, numbers[train]]).toEqual([expect.any(String), undefined]);
			pretend.feed = real();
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
		const none: Record<string, typeof pretend.feed> = {
			'on the timetable': null,
			'with no cars from the feed': real((v) => ({ ...v, attributes: { ...v.attributes, carriages: [] } })),
			'with only other trains\' cars': real((v) => { v.relationships.trip.data!.id = `not-${v.relationships.trip.data!.id}`; return v; })
		};
		test.each(Object.keys(none))('%s, nothing has a number', async (how) => {
			trying();
			pretend.feed = none[how]!;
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
