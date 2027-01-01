import { describe, expect, onTestFinished, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import { at, EVENING, finish, HOME, live, onto, open, peek, pretend, reads, stand, stations, tend, until, wait } from './pretend.ts';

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
