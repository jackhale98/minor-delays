import { describe, expect, test, vi } from 'vitest';
import { fightContent, lines, rails } from '../../src/content/index.ts';
import { board } from '../../src/trains/board.ts';
import { nextTime } from '../../src/play/words.ts';
import shuttles from '../recorded/alerts-blue-shuttles.json' with { type: 'json' };
import late from '../recorded/predictions-blue-late.json' with { type: 'json' };
import vehicles from '../recorded/vehicles.json' with { type: 'json' };
import { along, type Answer, at, EVENING, finish, front, goTo, heal, heard, here, HOME, hurry, LINE, live, NIGHT, NOON, onto, open, peek, pretend, reads, ride, stand, stations, tend, until, wait, withCars, without } from './pretend.ts';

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
		pretend.feed = live();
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
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		hurry(game);
		await until(() => game.message.endsWith(' train'), 120);
		pretend.feed = withCars(data);
		pretend.asked = [];
		await until(() => pretend.asked.includes('predictions'), 19);
		await wait(0.5);
		stand(game);
		game.controls.key(onto(game), true);
		await until(tend(game, () => game.title.startsWith('Next stop')), 15);
		expect(peek(game).train!.cars).toEqual([]);
	});
	test('a train that has gone is forgotten', async () => {
		await open(EVENING);
		const { Trains } = await import('../../src/drawing/trains.ts'), { art } = await import('../../src/art/index.ts'), { width, doors } = fightContent.rooms.platform!;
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
			pretend.feed = withCars(data);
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
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await until(tend(game, () => game.message.endsWith(' train')), 900);
		expect(game.trains.cars).toHaveLength(2);
		await until(tend(game, () => !game.trains.board.some((row) => row.here)), 60);
		expect(game.trains.cars).toEqual([]);
	});
	test('when the feed says how full each car is, that\'s how full they are', async () => {
		const some = vehicles.data.find((v) => v.relationships.route.data.id === LINE)!, data = [...new Set(late.data.map((d) => d.relationships.trip.data.id))].map((id) => { const v = structuredClone(some); v.relationships.trip.data.id = id; return { ...v, attributes: { ...v.attributes, carriages: v.attributes.carriages.map((c) => ({ ...c, occupancy_status: 'FULL' })) } }; });
		pretend.feed = withCars(data);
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
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		await ride(game);
		// It's canceled on the way.
		pretend.feed = live(without(trip));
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
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		await ride(game);
		await finish(game);
		await wait(0.5);
		pretend.asked = [];
		await wait(60);
		expect(pretend.asked.length).toBeGreaterThanOrEqual(2);
		expect(pretend.asked.length).toBeLessThanOrEqual(4);
		await wait(15 * 60);
		pretend.asked = [];
		await wait(60);
		// Buses could still take over from here.
		expect(pretend.asked).toEqual(['alerts']);
	});
	test('a train running late is still followed after a long pause on the way', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		await ride(game);
		game.pause();
		await wait(5 * 60);
		// It's now ten minutes behind.
		pretend.feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' ? new Date(Date.parse(v) + 600e3).toISOString() : v])) } : d)) }));
		game.resume();
		await wait(0.5);
		await finish(game);
		await wait(1.5);
		pretend.asked = [];
		await wait(60);
		expect(pretend.asked.length).toBeGreaterThanOrEqual(2);
	});
	test('a timetable train is never called real, even if the feed comes back', async () => {
		const game = await open(EVENING);
		expect(game.feed).toBe('timetable');
		game.begin();
		await ride(game);
		pretend.feed = live();
		await finish(game);
		pretend.asked = [];
		await wait(60);
		// It still asks where the buses are, and never where the trains are.
		expect(pretend.asked).toEqual(['alerts']);
	});
	test('the platform says so when it goes back to the timetable', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		expect(game.feed).toBe('live');
		pretend.feed = null;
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
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		hurry(game);
		await until(tend(game, () => game.trains.board[0]?.when === 'Boarding'), 30);
		// The real one is running late.
		pretend.feed = live((a) => ({ ...a, data: a.data.map((d) => (d.relationships.trip.data.id === trip ? { ...d, attributes: Object.fromEntries(Object.entries(d.attributes).map(([k, v]) => [k, typeof v === 'string' ? new Date(Date.parse(v) + 90e3).toISOString() : v])) } : d)) }));
		await until(tend(game, () => game.trains.board.every((r) => r.trip !== trip)), 40);
		for (let i = 0; i < 8; i++) { expect(game.trains.board.map((r) => r.trip)).not.toContain(trip); await wait(5); heal(game); }
	});
	test('a train that\'s being held for you is still there when you come back, though the real one has gone', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		const { trip } = game.trains.board[0]!;
		// Half a minute before it's due.
		await until(tend(game, () => /^[23]\d sec$/.test(game.trains.board[0]!.when)), 400);
		expect(game.trains.board[0]!.trip).toBe(trip);
		game.pause();
		// The feed drops a stop once the train has left it.
		pretend.feed = live((a) => ({ ...a, data: a.data.filter((d) => d.relationships.trip.data.id !== trip || !here.includes(d.relationships.stop.data.id)) }));
		await wait(100);
		game.resume();
		await wait(1.5);
		expect(game.trains.board[0]).toMatchObject({ trip });
	});
	test('a new menu ignores a tap that was meant for the fight', async () => {
		pretend.feed = live();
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
		pretend.feed = live();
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
		expect(game).toMatchObject({ closed: true, hint: 'Walk off the end of the platform.', trains: { board: [] } });
		game.controls.key('KeyA', true);
		await until(() => game.screen === 'walk', 20);
		const to = game.line.stations[along(game) - 1]!.name;
		expect(game.walk).toMatchObject({ way: 0, all: [{ to, when: '' }] });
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
		expect(game).toMatchObject({ safe: true, near: '', hint: 'Walk off the end of the platform.' });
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

describe.each([...lines.values()].filter(({ line }) => line.runs).map((l) => [l.line.name, l.line] as const))('where the %s forks', (_, line) => {
	const ids = line.stations.map((s) => s.id), runs = line.runs!, all = ids.filter((id) => runs.every((run) => run.includes(id))), start = new Set(runs.map((run) => run[0])).size > 1, fork = start ? all[0]! : all.at(-1)!, far = start ? all.at(-1)! : all[0]!, out: 0 | 1 = start ? 0 : 1, back: 0 | 1 = start ? 1 : 0, ends = runs.map((run) => (start ? run[0]! : run.at(-1)!)), name = (id: string) => line.stations.find((s) => s.id === id)!.name;
	/** On the platform there, with trains to these places in so many minutes. */
	const there = async (trains: [to: string, minutes: number][], alerts: object[] = []) => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		const t0 = Date.parse(NOON), row = (trip: string, stop: string, direction_id: number, minutes: number) => { const time = new Date(t0 + minutes * 6e4).toISOString(); return { id: `${trip} ${stop}`, attributes: { direction_id, arrival_time: time, departure_time: time }, relationships: { route: { data: { id: line.id } }, trip: { data: { id: trip } }, stop: { data: { id: line.stations.find((s) => s.id === stop)!.platforms[0]! } } } }; };
		pretend.feed = (url) => (url.includes('/alerts') ? { data: alerts } : url.includes('/predictions') ? { data: trains.flatMap(([to, minutes], i) => [row(`ADDED-${i}`, fork, to === far ? back : out, minutes), row(`ADDED-${i}`, to, to === far ? back : out, minutes + 30)]) } : { data: [] });
		const game = await open(NOON);
		game.test.visit(fork, [], false, 0, false, line.id);
		await wait(70);
		heard(game);
		await wait(2);
		return game;
	};
	test('every way on that has a train coming is on the sign, however many come the other way first', async () => {
		const game = await there([[far, 4], [far, 5], [far, 6], [far, 7], [ends[0]!, 9], [ends[1]!, 11]]);
		expect(game.trains.board.map((r) => r.to)).toEqual([far, ends[0]!, ends[1]!].map(name));
		expect((await there([[ends[0]!, 4], [ends[0]!, 5], [far, 6], [ends[0]!, 7], [ends[1]!, 11]])).trains.board.map((r) => r.to)).toEqual([ends[0]!, far, ends[1]!].map(name));
	});
	test('buses on both branches are said to go to the end of each', async () => {
		const posted = (from: string) => { const [one] = shuttles.data, entity = one!.attributes.informed_entity[0]!; return { ...one, attributes: { ...one!.attributes, active_period: [], informed_entity: [from, ...ends].map((stop) => ({ ...entity, route: line.id, stop })) } }; }, other = all.at(start ? 2 : -3)!;
		for (const from of [fork, other]) {
			const game = await there([[far, 4]], [posted(from)]);
			expect(game.alerts.shuttle, from).toBe(`Shuttle buses replace trains and some riders between ${name(from)} and both ${name(ends[0]!)} and ${name(ends[1]!)}.`);
		}
	});
	test('the test page has it up close on the map at home, and nobody else can open it', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		const game = await open(NOON);
		await goTo(game, 'map');
		game.use();
		expect(game.screen).toBe('map');
		if (!game.hers.includes(line.id)) { game.map.choose(ends[0]!); expect(game.map.up).toBeNull(); }
		game.test.chart(line.id);
		await wait(2);
		expect([game.map.up, game.map.reading]).toEqual([line.id, false]);
		expect(new Set(game.dots.map((d) => game.map.system.runs[d.run]!.line.id))).toEqual(new Set([line.id]));
		const up = await reads('WallMap', game);
		expect(up).toContain(name(ends[0]!));
		expect(up).not.toContain('Any station or room');
		game.stepBack();
		expect(await reads('WallMap', game)).toContain('Any station or room');
		expect(game.hers.includes(line.id)).toBe((await open(NOON)).hers.includes(line.id));
	});
	test('on the test page she has its platform at home wherever she is on it, and that\'s what it\'s far from', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		const own = Object.values(fightContent.rooms).find((r) => r.kind === 'home' && r.line === line.id)!.at!, { stations, minutes } = rails(lines.get(line.id)!), far = (id: string) => Math.abs(minutes[stations.indexOf(id)]! - minutes[stations.indexOf(own)]!), to = ends[0]!;
		const game = await open(NOON), hers = game.hers, right = (at: string) => { expect([at, peek(game).at.station, peek(game).homes]).toEqual([at, at, [HOME, own]]); expect(peek(game).out[to]).toBeCloseTo(far(to)); expect(game.hers).toEqual(hers); };
		for (const at of [to, own]) { game.test.visit(at, [], false, 0, false, line.id); right(at); }
		game.test.visit(to, [], false, 0, true, line.id);
		right(to);
		game.test.hop({ name: '', line: line.id, from: own, way: 1 });
		right(own);
		// A camp on the way still has it, and getting off there is coming home.
		game.test.visit(to, [], false, 0, false, line.id);
		expect(game.wake()).toBe(true);
		right(to);
		Object.assign(peek(game), { at: { ...peek(game).at, station: own }, phase: 'fork' });
		await until(() => game.screen === 'fork', 5);
		// Nothing's been built there yet, and it's still home.
		const card = await reads('Between', game);
		expect(card).toContain(' Home ');
		expect(card).toContain(', home');
		expect(card).not.toMatch(/dark|fight/);
		game.getOff();
		expect(peek(game).end).toBe('home');
		await until(() => game.screen === 'end', 10);
		game.quit();
		await wait(1);
		expect([peek(game).at.station, peek(game).fight!.kind]).toEqual([HOME, 'home']);
	});
});

describe('asking the MBTA', () => {
	const inAMinute = async (seconds = 60) => { pretend.asked = []; await wait(seconds); return pretend.asked.length / seconds * 60; };
	test('it stays well under the limit, and stops when nothing depends on it', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		expect(await inAMinute()).toBeLessThanOrEqual(5);
		game.begin();
		expect(await inAMinute(20)).toBeLessThanOrEqual(9);
		game.pause();
		// A menu holds the trains for two minutes, so they still matter. After that they don't.
		await wait(121);
		expect(await inAMinute()).toBe(0);
		// Leaving the page pauses it, as App.svelte does.
		game.quit(); game.pause(); pretend.hidden = true;
		await wait(1);
		expect(await inAMinute()).toBe(0);
	});
	test('it doesn\'t ask once the shift is over', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await wait(1.5);
		Object.assign(peek(game), { health: 0 }); peek(game).fight!.over = 'down';
		await until(() => game.screen === 'end', 10);
		expect(await inAMinute()).toBe(0);
	});
	test('it doesn\'t ask during a ride', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		game.begin();
		await ride(game);
		pretend.asked = [];
		await wait(10);
		expect(pretend.asked).toEqual([]);
	});
});

describe('skipping the wait', () => {
	const saved = () => JSON.parse(pretend.kept.get('minor-delays.save')!).skips;
	test('you start with two, pick which train, and it\'s gone even if the page is closed', async () => {
		pretend.feed = live();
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
		pretend.feed = live();
		const game = await open(EVENING);
		await wait(1.5);
		const { trip } = game.trains.skippable[1]!;
		game.trains.skip();
		pretend.feed = live(change(trip));
		await wait(45);
		game.trains.skipTo(trip);
		return { game, trip };
	};
	test('a skip lands with the train already on its way in, so nothing the feed says next can lose it', async () => {
		pretend.feed = live();
		const game = await open(EVENING);
		await wait(1.5);
		const { trip } = game.trains.skippable[1]!;
		game.trains.skip();
		await wait(0.5);
		game.trains.skipTo(trip);
		await wait(0.3);
		pretend.feed = live(without(trip));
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
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, stations[at + 1]!.id, stations[at - 1]!.id], weapon: '', seen: [], quiet: false, skips: 2 }));
		const game = await open(NOON);
		await ride(game); await finish(game); await wait(0.5); game.getOff(); await wait(1.5);
		peek(game).skips = 2;
		await wait(1.2);
		game.trains.skip(); await wait(0.5); game.trains.skipTo(game.trains.skippable[0]!.trip);
		expect(saved()).toBe(1);
		const save = JSON.parse(pretend.kept.get('minor-delays.save')!);
		pretend.kept.set('minor-delays.save', JSON.stringify({ ...save, camp: { ...save.camp, weapon: 'gone' } }));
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
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: '', seen: [], quiet: false, skips: 0 }));
		const game = await open(NOON);
		await wait(1.5);
		expect(game).toMatchObject({ trains: { skips: 0, skippable: [] } });
		game.trains.skip();
		expect(game.screen).toBe('play');
	});
});
