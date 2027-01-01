import { beforeEach, describe, expect, test, vi } from 'vitest';
import { lines } from '../../src/content/index.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import shuttles from '../recorded/alerts-blue-shuttles.json' with { type: 'json' };
import { heard, HOME, NOON, open, pretend, until, wait } from './pretend.ts';

// The switchboard at a station where the line forks, or will: where she's going, which train's hers, and what's kept.
describe.each([...lines.values()].filter(({ line }) => line.runs).map((l) => [l.line.name, l.line] as const))('the switchboard where the %s forks', (_, line) => {
	const ids = line.stations.map((s) => s.id), runs = line.runs!, all = ids.filter((id) => runs.every((run) => run.includes(id))), start = new Set(runs.map((run) => run[0])).size > 1, fork = start ? all[0]! : all.at(-1)!, far = start ? all.at(-1)! : all[0]!, out: 0 | 1 = start ? 0 : 1, back: 0 | 1 = start ? 1 : 0, ends = runs.map((run) => (start ? run[0]! : run.at(-1)!)), name = (id: string) => line.stations.find((s) => s.id === id)!.name;
	/** Somewhere on the trunk, and on each branch. */
	const trunk = all[all.length >> 1]!, on = runs.map((run) => { const own = run.filter((id) => !all.includes(id)); return own[own.length >> 1]!; }), SAVED = 'minor-delays.save.try';
	beforeEach(() => { vi.stubGlobal('location', { ...location, search: '?test' }); });
	type To = [to: string, minutes: number];
	/** The MBTA has these trains coming in here, and nothing else. */
	const coming = (from: string, trains: To[], alerts: object[] = []) => {
		const t0 = Date.parse(NOON), row = (trip: string, stop: string, direction_id: number, minutes: number) => { const time = new Date(t0 + minutes * 6e4).toISOString(); return { id: `${trip} ${stop}`, attributes: { direction_id, arrival_time: time, departure_time: time }, relationships: { route: { data: { id: line.id } }, trip: { data: { id: trip } }, stop: { data: { id: line.stations.find((s) => s.id === stop)!.platforms[0]! } } } }; };
		const way = (to: string) => (ids.indexOf(to) > ids.indexOf(from) ? 1 : 0);
		pretend.feed = (url) => (url.includes('/alerts') ? { data: alerts } : url.includes('/predictions') ? { data: trains.flatMap(([to, minutes], i) => [row(`ADDED-${i}`, from, way(to), minutes), row(`ADDED-${i}`, to, way(to), minutes + 30)]) } : { data: [] });
	};
	/** On the platform there with the board out. */
	const there = async (from: string, trains?: To[], alerts: object[] = []) => {
		if (trains) coming(from, trains, alerts); else if (alerts.length) pretend.feed = (url) => { if (url.includes('/alerts')) return { data: alerts }; throw new Error('No trains'); };
		const game = await open(NOON);
		game.test.visit(from, [], false, 0, false, line.id);
		await wait(70);
		heard(game);
		await wait(2);
		await until(() => { heard(game); return game.switchboard.switchable; }, 900);
		game.switchboard.takeOut();
		await until(() => game.settled, 2);
		expect(game.screen).toBe('switchboard');
		return game;
	};
	const asks = (game: Game) => game.switchboard.asking.map((a) => a.to), mine = (game: Game) => game.switchboard.awaited.find((a) => a.mine);
	const goes = (game: Game, to: string) => game.switchboard.goes(game.switchboard.asking.find((a) => a.by === to)!), said = (game: Game) => { const { way, by } = game.switchboard.switches!; return [way, by]; };
	/** Keeps her board going, whatever it asks for between rounds. */
	const still = (game: Game) => { if (game.switchboard.choices.length || game.switchboard.switches?.state.roads.length) game.switchboard.take(0); };
	/** From left to right, as the board has them. */
	const three = start ? [...ends].sort((a, b) => ids.indexOf(a) - ids.indexOf(b)).concat(far) : [far, ...[...ends].sort((a, b) => ids.indexOf(a) - ids.indexOf(b))];

	test('before it forks she can be going three ways, and on a branch two', async () => {
		for (const from of [trunk, fork]) expect(asks(await there(from)), from).toEqual(three.map(name));
		for (const [r, from] of on.entries()) expect(asks(await there(from)), from).toEqual((start ? [ends[r]!, far] : [far, ends[r]!]).map(name));
	});
	test('a train to the other branch comes and goes, and only one to hers puts it away', async () => {
		const [one, two] = ends as [string, string], game = await there(trunk, [[one, 3], [far, 4], [two, 6], [one, 8], [two, 12]]);
		goes(game, two);
		expect([said(game), mine(game)?.to]).toEqual([[out, two], name(two)]);
		let passed = false;
		await until(() => { still(game); if (game.message === `${name(one)} train`) passed = true; if (game.screen === 'switchboard') expect(mine(game)?.to).toBe(name(two)); return !!game.switchboard.result; }, 420);
		expect([passed, game.switchboard.result!.to]).toEqual([true, name(two)]);
	});
	test('a tap on the sign says which branch, and the next one she waits for goes there too', async () => {
		const [one, two] = ends as [string, string], game = await there(trunk, [[one, 4], [far, 5], [two, 6], [one, 9], [two, 11]]);
		expect(game.switchboard.awaited.map((a) => a.to)).toEqual([one, far, two].map(name));
		game.switchboard.awaits(game.switchboard.awaited.find((a) => a.to === name(two))!.service);
		expect([asks(game), said(game), mine(game)?.to]).toEqual([[], [out, two], name(two)]);
		game.switchboard.awaits(game.switchboard.awaited.find((a) => a.to === name(far))!.service);
		expect([said(game), mine(game)?.to]).toEqual([[back, far], name(far)]);
	});
	test('one that only goes as far as the fork is hers for either branch, and doesn\'t say which', async () => {
		const [one, two] = ends as [string, string], game = await there(trunk, [[fork, 4], [far, 5], [two, 7], [one, 9]]);
		expect(asks(game)).toEqual(three.map(name));
		const short = game.switchboard.awaited.find((a) => a.to === name(fork))!;
		game.switchboard.awaits(short.service);
		expect([asks(game), said(game), mine(game)?.service]).toEqual([[], [out, null], short.service]);
		const other = await there(trunk, [[fork, 4], [far, 5], [two, 7], [one, 9]]);
		goes(other, one);
		expect(mine(other)?.to).toBe(name(fork));
	});
	test('with buses on one branch, its trains stop where it forks, and the other\'s go on', async () => {
		for (const [r, end] of ends.entries()) {
			const [one] = shuttles.data, entity = one!.attributes.informed_entity[0]!, branch = runs[r]!.filter((id) => id === fork || !all.includes(id)), posted = { ...one, attributes: { ...one!.attributes, active_period: [], informed_entity: branch.map((stop) => ({ ...entity, route: line.id, stop })) } };
			const game = await there(trunk, undefined, [posted]), other = ends[1 - r]!, { lamps, line: stretches } = game.switchboard.switches!;
			expect(asks(game), end).toEqual(three.filter((id) => id !== end).map(name));
			goes(game, other);
			expect(said(game)).toEqual([out, other]);
			// Whatever's on the branch with buses, it isn't a train.
			for (const l of lamps) { const [a, b] = stretches[l.on]!; expect(branch.includes(ids[a]!) && branch.includes(ids[b]!), `${end} ${l.id}`).toBe(false); for (const n of l.next) expect(branch.slice(...(start ? [0, -1] : [1]))).not.toContain(ids[n.to]); }
			let rounds = 0;
			await until(() => { still(game); if (game.switchboard.switches!.state.job) rounds++; return game.screen !== 'switchboard' || rounds > 200; }, 120);
			expect(rounds).toBeGreaterThan(0);
		}
	});
	test('buses that start after she\'s said leave her going as far that way as there is', async () => {
		const [one] = shuttles.data, entity = one!.attributes.informed_entity[0]!, game = await there(trunk), branches = ids.filter((id) => id === fork || !all.includes(id));
		goes(game, ends[0]!);
		const was = pretend.feed;
		pretend.feed = (url) => { if (url.includes('/alerts')) return { data: [{ ...one, attributes: { ...one!.attributes, active_period: [], informed_entity: branches.map((stop) => ({ ...entity, route: line.id, stop })) } }] }; if (was) return was(url); throw new Error('No trains'); };
		await until(() => { heard(game); still(game); return game.alerts.closed.some(Boolean); }, 120);
		await until(() => { still(game); return mine(game)?.to === name(fork); }, 30);
		expect([game.screen, asks(game), mine(game)!.direction]).toEqual(['switchboard', [], out]);
	});
	test('which branch is kept with the wait. One that was kept before there was any asking opens, and asks', async () => {
		let game = await there(trunk);
		goes(game, ends[1]!);
		const now = JSON.parse(pretend.kept.get(SAVED)!);
		expect(now.wait).toMatchObject({ at: trunk, line: line.id, way: out, by: ends[1] });
		const again = async (wait_: object) => {
			pretend.kept.set(SAVED, JSON.stringify({ ...now, wait: wait_ }));
			const then = new Date(Date.now()).toISOString();
			vi.clearAllTimers();
			game = await open(then);
			await wait(2);
			heard(game);
			await until(() => { heard(game); return game.switchboard.switchable; }, 300);
			game.switchboard.takeOut();
			await until(() => game.settled, 2);
			return game;
		};
		game = await again(now.wait);
		expect([asks(game), said(game), mine(game)!.direction]).toEqual([[], [out, ends[1]], out]);
		// Only which way, from when that was all there was. It's no answer where that's two places.
		const { by: _, ...older } = now.wait;
		expect(asks(await again(older))).toEqual(three.map(name));
		// And one from before that, as it was written: everything she'd won and picked is still hers.
		const { way: __, ...oldest } = older, board = { picks: ['handle-tie', 'snowplow'], offers: [], jobs: 4, heat: 3, met: ['drifter'], turned: 2, trains: { 'ADDED-9': { now: 0, was: 2 } } };
		game = await again({ ...oldest, paid: 1, board, numbers: { 'ADDED-9': '1800' } });
		expect(asks(game)).toEqual(three.map(name));
		expect([game.switchboard.switches!.state.picks, game.switchboard.switches!.state.jobs, game.switchboard.switches!.numbers]).toEqual([board.picks, 4, { 'ADDED-9': '1800' }]);
		goes(game, far);
		expect([asks(game), said(game), mine(game)!.to]).toEqual([[], [back, far], name(far)]);
	});
});

test('a wait the game kept before it asked which way opens at home with everything she\'d won, and no more picks than it holds now', async () => {
	vi.stubGlobal('location', { ...location, search: '?test' });
	let game = await open(NOON);
	game.test.switchAt(HOME);
	await until(() => game.switchboard.asking.length > 0, 2);
	await until(() => game.settled, 2);
	game.switchboard.goes(game.switchboard.asking[0]!);
	const { wait: now, ...save } = JSON.parse(pretend.kept.get('minor-delays.save.try')!), picks = Object.keys(game.world.switchboards.picks);
	// Exactly what it wrote then, with more picked than she can hold now.
	pretend.kept.set('minor-delays.save.try', JSON.stringify({ ...save, wait: { at: HOME, line: now.line, when: Date.now(), paid: 2, board: { picks: picks.slice(0, 4), offers: [], jobs: 6, heat: 5, met: [], turned: 0, trains: {} }, numbers: {} } }));
	const then = new Date(Date.now()).toISOString();
	vi.clearAllTimers();
	game = await open(then);
	await wait(2);
	heard(game);
	await until(() => { heard(game); return game.switchboard.switchable; }, 120);
	game.switchboard.takeOut();
	await until(() => game.settled, 2);
	const { state } = game.switchboard.switches!;
	expect([game.switchboard.asking.length, state.picks.length, state.jobs, game.switchboard.marks]).toEqual([2, 3, 6, null]);
	game.switchboard.goes(game.switchboard.asking[1]!);
	await until(() => !!state.job || state.roads.length > 0, 10);
});
