import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { fightContent, lines, map } from '../../src/content/index.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import shuttles from '../recorded/alerts-blue-shuttles.json' with { type: 'json' };
import vehicles from '../recorded/vehicles.json' with { type: 'json' };
import { finish, goTo, heal, heard, HOME, LINE, live, NIGHT, NOON, open, peek, pretend, reads, ride, stations, until, UP, UPSTAIRS, wait, walkOff } from './pretend.ts';

describe('shuttle buses', () => {
	const [HERE, OUT, WHOLE, LATER] = shuttles.data as unknown as [Raw, Raw, Raw, Raw], ids = stations.map((s) => s.id), from = 'place-mvbcl', name = (i: number) => stations[i]!.name, start = ids.indexOf(from);
	type Raw = (typeof shuttles.data)[number];
	const REAL = 'minor-delays.save', SAID = /shuttle|buses|\bbus\b/i;
	let posted: Raw[];
	const trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	beforeEach(() => { posted = []; trying(); pretend.feed = (url) => (url.includes('/alerts') ? { data: posted } : live()(url)); pretend.kept.set(REAL, JSON.stringify({ version: 2, lit: ids, quiet: true, built: UP })); });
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
		const real = pretend.kept.get(REAL), game = await at(HOME, HERE);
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
		expect(pretend.kept.get(REAL)).toBe(real);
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
		if (down) { const was = pretend.feed!; pretend.feed = (url) => { if (url.includes('/alerts')) throw new Error('Too many requests'); return was(url); }; }
		const seen: number[] = [], all: number[] = [];
		for (let i = 0; i < 8 && game.screen !== 'end'; i++) {
			pretend.asked = [];
			for (let t = 0; t < 70; t++) { Object.assign(peek(game).fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null, left: Math.max(5, peek(game).fight!.left) }); heal(game); await wait(1); }
			await finish(game);
			await wait(1.5);
			all.push(pretend.asked.length / ((70 + 5) / 60));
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
		pretend.feed = (url) => { if (url.includes('/alerts')) return { data: posted }; throw new Error('No trains'); };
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
	test.each([['a key', (game: Game) => { game.controls.key('KeyF', true); game.controls.key('KeyF', false); }], ['a controller', () => { pretend.pad = { connected: true, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 3 })), axes: [0, 0] }; }], ['the button', (game: Game) => game.controls.press('use')]])('she can pull the cord with %s where the lights are on, and that\'s where she gets off', async (_, pull) => {
		onTestFinished(() => { pretend.pad = null; });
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
			pretend.hidden = true; game.pause(); await wait(400); pretend.hidden = false; game.downloads.returned(); game.resume(); await wait(2);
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
		const quiet = pretend.feed;
		pretend.feed = (url) => (url.includes('/vehicles') ? vehicles : quiet!(url));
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
		const { Scene } = await import('../../src/drawing/scene.ts'), draws = vi.spyOn(Scene.prototype, 'draw'), points = () => { const { exits, stairs } = draws.mock.calls.at(-1)![2]; return [exits.up, stairs?.does ?? null]; };
		// With no trains it's a long wait, so the tunnel's open.
		pretend.feed = (url) => (url.includes('/alerts') ? { data: posted } : live((a) => ({ ...a, data: [] }))(url));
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
		const real = pretend.kept.get(REAL), game = await open(NOON), said: string[] = [], text = await reads('WallMap', game);
		pretend.feed = null;
		expect(text).toContain('Shuttle bus past lit stations');
		expect(text).toContain('Alert: shuttle');
		await game.test.shuttles(true);
		await wait(3);
		expect([peek(game).at.station, game.alerts.buses.map((b) => b.to), game.alerts.shuttle]).toEqual([from, [name(start + 1)], 'Shuttle buses replace trains and some riders between Maverick and Orient Heights.']);
		expect(await up(game)).toBe('Shuttle bus');
		for (let i = 0; i < 4; i++) { await game.test.shuttles(); await wait(3); heard(game); await wait(1.5); said.push(game.alerts.shuttle); }
		expect(said.map((s) => !!s)).toEqual([true, false, true, false]);
		expect(pretend.kept.get(REAL)).toBe(real);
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
