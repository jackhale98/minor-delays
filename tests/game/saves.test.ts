import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import { at, finish, HOME, LINE, NIGHT, NOON, open, peek, pretend, ride, stations, takeBack, until, wait, walkOff } from './pretend.ts';

describe('the device', () => {
	test('it still plays when the browser blocks storage', async () => {
		pretend.blocked = true;
		const game = await open(NOON);
		await wait(2);
		// It can't know she's been here before, so it's the first night.
		expect([game.run!.fight!.kind, game.screen]).toEqual(['station', 'play']);
		await takeBack(game);
		await wait(2);
		expect(game.trains.board.length).toBe(3);
	});
	test('stations stay lit when home moves somewhere else, and the new one is there to take back', async () => {
		const old = stations.map((s) => s.id).filter((id) => id !== HOME).slice(-2);
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 1, lit: { [LINE]: old }, weapon: '', seen: [], quiet: false }));
		const game = await open(NOON);
		expect([[...game.lit].sort(), game.run!.fight!.kind]).toEqual([[...old].sort(), 'station']);
		await takeBack(game);
		expect([[...game.lit].sort(), game.run!.fight!.kind]).toEqual([[...old, HOME].sort(), 'home']);
		expect(game.homeName).toBe(stations[at]!.name);
	});
	test('a full one doesn\'t stop the game', async () => {
		const game = await open(NOON);
		pretend.kept.set = () => { throw new Error('QuotaExceeded'); };
		expect(() => game.house.pick(game.house.weapons[1]![0])).not.toThrow();
	});
	test('a station counts the moment its last nest burns', async () => {
		const game = await open(NIGHT);
		game.begin();
		await wait(0.5);
		await walkOff(game, 'KeyD');
		await finish(game);
		game.getOff();
		await wait(1);
		expect(game.title).toBe('Nests');
		const { growth } = peek(game).fight!;
		for (const e of growth) if (e.nest) Object.assign(e, { health: 0.01, x: peek(game).fight!.player.x + 40, y: peek(game).fight!.player.y });
		game.controls.key('KeyD', false);
		await until(() => JSON.parse(pretend.kept.get('minor-delays.save') ?? '{}').lit?.length === 2, 25);
		expect(game.screen).toBe('play');
		game.pause(); game.quit();
		expect(game.lit).toEqual([HOME, stations[at + 1]!.id]);
	});
});

describe('the game open in two tabs', () => {
	const saved = () => JSON.parse(pretend.kept.get('minor-delays.save')!) as Save, back = (game: Game) => { pretend.hidden = false; game.seen(); };
	test('an old one never writes over what she\'s done since in the other, and goes on from there once she\'s back in it', async () => {
		const old = await open(NOON), other = await open(NOON);
		other.touched();
		other.save.purse.cents = 500;
		other.hush();
		old.hush();
		expect(saved().purse.cents).toBe(500);
		const run = old.run;
		old.touched();
		expect([old.save.purse.cents, old.save.quiet, old.message, old.run === run]).toEqual([500, true, 'Picking up where you left off', false]);
		// It's this one that writes now, and the other that has to catch up.
		old.save.purse.cents = 700;
		old.hush();
		other.hush();
		expect(saved().purse.cents).toBe(700);
		back(other);
		expect(other.save.purse.cents).toBe(700);
	});
	test('a trip she took in one is there in the other, at the last lit platform', async () => {
		const old = await open(NOON), other = await open(NOON);
		other.touched();
		other.test.visit(stations.find((s) => s.id !== HOME)!.id, []);
		await wait(1);
		old.touched();
		expect(old.run!.at.station).toBe(other.run!.at.station);
		expect(old.run!.at.station).not.toBe(HOME);
	});
	test.each([['opened and closed', () => {}], ['turned the sound off in', (other: Game) => other.hush()], ['was told about an alert in', (other: Game) => { other.save.alerts.told.push('1'); other.save.seen.push('screen'); other.tell(); }]])('one she only %s changes nothing, so a ride goes on', async (_, does) => {
		const game = await open(NOON);
		await ride(game);
		const { run } = game, other = await open(NOON);
		does(other);
		const { quiet, reports, alerts } = saved();
		back(game);
		game.touched();
		expect(game.run).toBe(run);
		// What she likes in one, she likes in both.
		game.save.purse.cents = 300;
		game.hush();
		expect(saved()).toMatchObject({ purse: { cents: 300 }, quiet: !quiet, reports, alerts });
	});
	test('a round at the switchboard that\'s long over, or a save from an older game, isn\'t something she\'s done in the other', async () => {
		const game = await open(NOON);
		await ride(game);
		const { run } = game;
		game.save.rows = { blue: { now: 0, best: 0 } };
		game.save.wait = { numbers: {}, board: { trains: {}, turned: 0, heat: 0, jobs: 0, met: [], offers: [], picks: [] }, paid: 0, when: Date.now() - 40 * 6e4, line: 'blue', at: HOME };
		game.hush();
		expect(saved().wait).toBeDefined();
		pretend.hidden = true;
		await open(NOON);
		pretend.hidden = false;
		expect(saved().wait).toBeUndefined();
		game.touched();
		expect(game.run).toBe(run);
		const { won: _, ...older } = saved();
		pretend.kept.set('minor-delays.save', JSON.stringify(older));
		(await open(NOON)).hush();
		back(game);
		expect(game.run).toBe(run);
	});
	test('turning the reports off in one turns them off in both, and lets go of any that are waiting', async () => {
		const game = await open(NOON);
		await ride(game);
		pretend.kept.set('minor-delays.reports', JSON.stringify([{ id: '1', report: {} }]));
		const other = await open(NOON);
		if (!other.save.reports) other.tell();
		other.tell();
		// Even if the first one saves something before she's back in it.
		game.save.seen.push('screen');
		game.hush();
		expect(saved().reports).toBe(false);
		back(game);
		expect([game.save.reports, pretend.kept.get('minor-delays.reports')]).toEqual([false, '[]']);
	});
	test('one that opens behind the other hasn\'t been looked at, so it doesn\'t matter that nobody touches the first, as with a controller', async () => {
		const game = await open(NOON);
		pretend.hidden = true;
		const behind = await open(NOON);
		pretend.hidden = false;
		game.save.purse.cents = 400;
		game.hush();
		back(behind);
		expect(behind.save.purse.cents).toBe(400);
		behind.hush();
		expect(saved().purse.cents).toBe(400);
	});
	test('it still works after the browser\'s been told to forget everything', async () => {
		const one = await open(NOON), two = await open(NOON);
		pretend.kept.clear();
		one.touched();
		one.save.purse.cents = 600;
		one.hush();
		two.hush();
		expect(saved().purse.cents).toBe(600);
		two.touched();
		expect(two.save.purse.cents).toBe(600);
		two.save.purse.cents = 800;
		two.hush();
		back(one);
		expect(one.save.purse.cents).toBe(800);
	});
	test('what a controller presses on an old menu isn\'t done to the newer game', async () => {
		const old = await open(NOON), pressed: string[] = [], press = async () => { pretend.pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 })) }; await wait(0.2); pretend.pad = null; await wait(0.2); };
		old.onmenu = (choice) => void pressed.push(choice);
		old.pause();
		await wait(1);
		await press();
		expect(pressed).toEqual(['choose']);
		const other = await open(NOON);
		other.save.purse.cents = 500;
		other.hush();
		await press();
		expect([pressed.length, old.screen, old.save.purse.cents]).toEqual([1, 'play', 500]);
	});
});
