import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { fightContent, lines } from '../../src/content/index.ts';
import { scheduled } from '../../src/trains/timetable.ts';
import { beyondAt } from '../../src/rules/beyond.ts';
import { cargo } from '../../src/rules/finds.ts';
import { money } from '../../src/play/words.ts';
import { aboard, dayOut } from '../../src/play/rider.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import vehicles from '../recorded/vehicles.json' with { type: 'json' };
import { along, at, EVENING, finish, front, goIn, goTo, heal, HOME, hurry, LINE, live, NIGHT, NOON, onto, open, page, pass, peek, pretend, reads, ride, stand, stations, takeBack, tend, until, UP, wait, walkOff, withCars } from './pretend.ts';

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

describe('which way is home', () => {
	test('the sign marks the trains going toward home, from every station there is', async () => {
		const start = [...pretend.kept];
		for (const [i, { id, name }] of stations.entries()) {
			pretend.kept = new Map(start);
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

describe('the first night', () => {
	const hers = () => JSON.parse(pretend.kept.get('minor-delays.save') ?? '{}').lit as string[] | undefined;
	beforeEach(() => { pretend.kept.clear(); });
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
		const before = pretend.asked.length;
		for (let i = 0; i < 40; i++) { heal(game); await wait(1); }
		expect([game.run!.fight!.kind, pretend.asked.length - before]).toEqual(['station', 0]);
	});
	test('each hint stays up until she\'s done what it says', async () => {
		const game = await open(NOON), seen = () => (JSON.parse(pretend.kept.get('minor-delays.save') ?? '{}').seen ?? []) as string[];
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
		const KEY = 'minor-delays.save', saved = () => JSON.parse(pretend.kept.get(KEY)!) as Record<string, unknown>;
		pretend.kept.set(KEY, JSON.stringify({ version: 2, lit: [HOME, stations[at + 1]!.id], built: ['bench'], has: ['clock'], tools: ['rubber-boots'], tool: 'rubber-boots', quiet: true, reports: false, seen: ['move'], purse: { cents: 940, tickets: { 2: 1 } } }));
		const game = await open(NOON), before = pretend.kept.get(KEY);
		game.pause();
		expect(await reads('Between', game)).toContain('New game');
		game.askAnew();
		// A second tap on the way in doesn't count.
		game.startAnew();
		expect(game.screen).toBe('anew');
		expect(await reads('Between', game)).toContain('Your 2 stations go dark');
		game.settled = true;
		game.askAnew(false);
		expect([game.screen, pretend.kept.get(KEY)]).toEqual(['paused', before]);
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

describe('past stations that are lit', () => {
	const out = `${stations.at(-1)!.name} train`;
	/** Everything lit but the ends of the line, and a quiet car to walk onto. */
	async function sit(): Promise<Game> {
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: stations.slice(1, -1).map((s) => s.id), weapon: '', seen: [], quiet: false, skips: 2 }));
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
		pretend.feed = live();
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
		pretend.feed = live();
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
		expect(JSON.parse(pretend.kept.get('minor-delays.save')!).camp).toMatchObject({ at: { station: stations[at + 2]!.id } });
		expect(game.trains.onPlatform).toBe(true);
	});
	test.each([['with a skip', true], ['without one', false]])('what she finds is said on the platform when there\'s no power to go with it, %s', async (_, skip) => {
		pretend.feed = live();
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
		pretend.feed = live();
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, ...stations.slice(at + 2, at + 5).map((s) => s.id)], weapon: '', seen: [], quiet: false, skips: 3 }));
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
	const camp = () => JSON.parse(pretend.kept.get('minor-delays.save')!).camp;
	/** The timetable at a station, as the board there would list it. */
	const due = (station: number, hours = 3) => scheduled(lines.get(LINE)!.line, lines.get(LINE)!.timetable, station, Date.now(), Date.now() + hours * 36e5);
	/** The timetable as the feed would tell it, with names of its own. */
	const twin = (station: number) => () => ({ data: due(station, 1).flatMap((d) => [...d.stops].map(([to, when]) => ({ id: `${d.trip}-${to}`, attributes: { arrival_time: new Date(when).toISOString(), departure_time: new Date(when).toISOString(), direction_id: d.direction }, relationships: { trip: { data: { id: `live-${d.trip}` } }, stop: { data: { id: stations[to]!.id } } } }))) });
	/** Already lit next door, so getting off there is a rest straight away. */
	const near = (more = {}) => { const next = [at - 1, at + 1].filter((i) => stations[i]); pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, ...next.map((i) => stations[i]!.id)], weapon: '', seen: [], quiet: false, camp: null, ...more })); };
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
			pretend.feed = first ?? null;
			const game = await open(NOON);
			await ride(game);
			const { direction, train } = peek(game), was = due(at).find((d) => d.trip === train!.trip.replace('live-', ''))!, there = was.stops.get(along(game) + (direction ? 1 : -1))!;
			expect(train!.trip.startsWith('live-')).toBe(!!first);
			pretend.feed = then ?? null;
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
		pretend.feed = (url) => (url.includes('/alerts') ? { data } : live()(url));
		const game = await open(EVENING);
		if (at !== HOME) game.test.visit(at, []);
		await wait(3);
		expect(game.alerts.warning).toBe(says && `${says === LINE ? lines.get(LINE)!.line.name : stations.find((x) => x.id === says)!.name}. ${words}`);
	});
	test('alerts are looked up there too, and go when the MBTA takes them down', async () => {
		near();
		const alert = { id: '1', attributes: { cause: 'POWER_PROBLEM', effect: 'DELAY', header: 'Delays of about 10 minutes due to a power problem.', description: null, informed_entity: [{ route: LINE, stop: 'place-aport' }] } };
		let posted: object[] = [];
		pretend.feed = (url) => (url.includes('/alerts') ? { data: posted } : twin(at)());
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
		pretend.blocked = true;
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
		pretend.feed = live();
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
		const { purse } = JSON.parse(pretend.kept.get('minor-delays.save')!);
		expect(purse).not.toEqual({ cents: 0, tickets: {} });
		expect(game.ended.kept[0]).toContain(purse.cents ? game.house.cash : `Zone ${game.house.tickets[0]![0]} ticket`);
	}, 20e3);
	test('what a train carries is on the board, and it\'s the same train to the feed and to the timetable', async () => {
		const carries = async (live: typeof pretend.feed) => {
			pretend.feed = live;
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
		const purse = () => JSON.parse(pretend.kept.get('minor-delays.save')!).purse, after = purse();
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
		const had = Object.keys(fightContent.keeps).find((k) => fightContent.keeps[k]!.at && !stations.some((s, i) => Math.abs(i - at) === 1 && s.id === fightContent.keeps[k]!.at))!, saved = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as { has: string[]; camp: { carrying: string[] } | null };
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
		const LEFT = 'Somebody left things here.', [back, on] = [stations[0]!.name, stations.at(-1)!.name], known = () => (JSON.parse(pretend.kept.get('minor-delays.save')!) as Save).seen.includes('left');
		const says = async (game: Game) => (await reads('Between', game)).includes(LEFT), again = async (game: Game) => { game.settled = true; game.resume(); await wait(0.5); game.giveUp(); game.settled = true; game.quit(); await wait(1.5); };
		test('the first time she lights a station that has some, and never again', async () => {
			pretend.kept.clear();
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
				pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, has }));
				const game = await open(NOON);
				await goLight(game, on);
				expect(await says(game), has[0]).toBe(told);
			}
		});
	});
	test('the cat comes home with her after three different days in its car', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, saved = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as { met: Record<string, string[]>; has: string[] };
		// Every train is the same two cars, so it's in one of the two at the platform.
		const trains = () => { const names = [...new Set(due(at, 1).map((d) => `live-${d.trip}`))]; return names.map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; v.attributes.carriages.length = 2; return v; }); };
		const days = ['2026-12-21', '2026-12-22'];
		for (const [met, home] of [[[], false], [days, true]] as const) {
			near({ met: { cat: met } });
			pretend.feed = (url) => withCars(trains(), twin(at))(url);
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
			const portrait = vi.spyOn((await import('../../src/drawing/scene.ts')).Scene.prototype, 'portrait');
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
			pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, there], weapon: '', seen: [], quiet: false, camp }));
			const game = await open(NOON);
			expect(game).toMatchObject({ screen: 'play', safe: true, away: false });
			expect(game.lit).toHaveLength(2);
		}
	});
});
