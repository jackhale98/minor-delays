import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { heal, HOME, NOON, open, page, peek, pretend, until, wait } from './pretend.ts';

describe('trying out a monster, behind ?test', () => {
	test('any kind, shell and twist goes in a car, and nothing about it is kept', async () => {
		const game = await open(NOON), was = pretend.kept.get('minor-delays.save');
		game.test.tryOut();
		expect([game.screen, game.test.trying?.count]).toEqual(['trial', 1]);
		for (const { id } of game.test.kinds) for (const [wears] of (game.test.shellsFor(id).length ? game.test.shellsFor(id) : [null]).entries()) for (const twist of [null, ...game.test.twistsFor(id).map((t) => t.id)]) {
			game.test.tryOut({ kind: id, wears, twist, crowd: false });
			game.settled = true;
			game.resume();
			await until(() => game.run!.fight!.growth.length > 0, 5);
			const [e] = game.run!.fight!.growth;
			expect([e!.kind, e!.twist ?? null, game.run!.fight!.kind]).toEqual([id, twist, 'car']);
			expect(game.run!.fight!.wears[id]).toEqual(game.test.shellsFor(id)[wears]?.wears);
			game.pause();
			expect(game.screen).toBe('trial');
		}
		game.quit();
		expect([game.screen, game.safe]).toEqual(['play', true]);
		expect(pretend.kept.get('minor-delays.save')).toBe(was);
	}, 60000);
	test('it has the save for trying things, never the real one, and what she\'s bought there works', async () => {
		const REAL = 'minor-delays.save', TRY = `${REAL}.try`, owns = ['third-rail-coil', ...Object.keys(fightContent.upgrades)], real = pretend.kept.get(REAL)!;
		pretend.kept.set(TRY, JSON.stringify({ version: 2, lit: [HOME], owns, weapon: 'third-rail-coil' }));
		vi.stubGlobal('location', { ...location, search: '?test' });
		const game = await open(NOON), was = pretend.kept.get(TRY);
		game.test.tryOut({ kind: 'door-holder', count: 2 });
		game.settled = true;
		game.resume();
		await wait(6);
		expect([game.screen, game.run!.weapon, game.run!.owns, game.run!.fight!.kind]).toEqual(['play', 'third-rail-coil', owns, 'car']);
		game.pause();
		game.quit();
		expect([pretend.kept.get(REAL), pretend.kept.get(TRY)]).toEqual([real, was]);
	});
	test('she never goes down, and there are always more', async () => {
		const game = await open(NOON);
		game.test.tryOut({ kind: 'crawler', count: 4, crowd: true });
		game.settled = true;
		game.resume();
		await until(() => game.run!.fight!.growth.length >= 6, 5);
		game.run!.health = 1;
		await wait(1);
		expect(game.run!.health).toBeGreaterThan(1);
		game.run!.fight!.growth = [];
		await until(() => game.run!.fight!.growth.length >= 4, 5);
		await wait(120);
		expect([game.screen, game.run!.fight!.kind]).toEqual(['play', 'car']);
	});
});

describe('looking at a room, by its address', () => {
	test('it opens on that room, the address follows what\'s chosen, and no save is so much as read', async () => {
		const before = new Map(pretend.kept), gone: string[] = [];
		vi.stubGlobal('location', { ...location, search: '?test&room=flooded-tank&hour=night&growth=none' });
		vi.stubGlobal('history', { replaceState: (_: unknown, __: string, to: string) => void gone.push(to) });
		const game = await open(NOON), there = () => game.run!.fight!.room;
		expect([game.screen, there(), game.test.looking!.hour]).toEqual(['play', 'flooded-tank', 'night']);
		game.pause();
		expect(game.screen).toBe('rooms');
		game.test.lookAt({ room: 'car-beach' });
		// It changes behind the sheet, and a station that suits one room needn't suit the next.
		expect([game.screen, there()]).toEqual(['rooms', 'car-beach']);
		expect(gone.at(-1)).toMatch(/^\?test&room=car-beach&at=place-\w+&hour=night&growth=none$/);
		game.settled = true;
		game.resume();
		await wait(30);
		expect([game.screen, there()]).toEqual(['play', 'car-beach']);
		expect(pretend.kept).toEqual(before);
	});
	test('her button and the cards go by what\'s in her hands, and not by the weapon in the address, before it\'s hers and after', async () => {
		const [id, { from, name, special }] = Object.entries(fightContent.weapons).find(([, w]) => w.lands)!, room = Object.keys(fightContent.beyond[from!]!.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === 'swap'))!;
		vi.stubGlobal('location', { ...location, search: `?test&room=${room}&at=${from}&weapon=rivet-gun` });
		vi.stubGlobal('history', { replaceState: () => {} });
		const game = await open(NOON), run = game.run!, says = async () => /class="pad special[^"]*"[^>]*>.*?<span[^>]*>(.*?)<\/span>/s.exec(await page('Hud', game))?.[1];
		await wait(0.5);
		expect([game.arm, await says()]).toEqual(['rivet-gun', fightContent.weapons['rivet-gun']!.special.name]);
		const { x, y } = fightContent.rooms[room]!.uses!.find((u) => u.does === 'swap')!;
		Object.assign(run.fight!.player, { x, y });
		await wait(0.2);
		game.use();
		await wait(0.2);
		expect(game).toMatchObject({ screen: 'got', got: { name } });
		game.resume();
		await wait(0.2);
		expect([game.arm, await says()]).toEqual([id, special.name]);
		delete run.loan;
		game.lent = null;
		await wait(0.2);
		expect([game.arm, await says()]).toEqual([id, special.name]);
	});
	test('only the test page does it', async () => {
		vi.stubGlobal('location', { ...location, search: '?room=flooded-tank' });
		const game = await open(NOON);
		expect([game.test.looking, game.run!.fight!.room]).not.toContain('flooded-tank');
	});
});

test('what pressing something in a room does is said once each time she\'s there, until she\'s had the good of it', async () => {
	const [room, { does }] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'station' && r.does?.some((p) => p.do === 'starves'))!, part = does!.find((p) => p.do === 'starves')!, seen = () => game.save.seen.includes('room starves');
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	game.save.seen.push('move', 'stop');
	/** Only the nests are left, out of the way, and she's by it. */
	const pull = async () => { const fight = peek(game).fight!; heal(game); Object.assign(fight, { growth: fight.growth.filter((e) => e.nest), coming: [], nextWave: 1e6 }); for (const e of fight.growth) Object.assign(e, { timer: 1e6, health: 1e6 }); Object.assign(fight.player, { x: part.plug.x + 10, y: part.plug.y + 10 }); await wait(0.2); expect(game.near).toBe(part.button); game.use(); await wait(0.2); };
	const burn = async () => { const { growth, player } = peek(game).fight!; Object.assign(growth[0]!, { x: player.x + 40, y: player.y, health: 0.1 }); await wait(1.5); };
	const again = async () => { game.test.lookAt({ room }); await wait(1); };
	// The half that's always dark has one in it, and burning that out before she's been told isn't the good of it.
	Object.assign(peek(game).fight!.player, { x: 100, y: 150 });
	peek(game).fight!.growth.forEach((e) => { if (e.nest) e.health = e.x < 200 ? 0.1 : 1e6; });
	await wait(2);
	expect(seen()).toBe(false);
	await pull();
	expect(game.hint).toBe(part.hint);
	await wait(7);
	expect([game.hint, seen()]).toEqual(['', false]);
	await wait(part.most + part.cools);
	await pull();
	expect(game.hint).toBe('');
	await again();
	await pull();
	expect(game.hint).toBe(part.hint);
	await burn();
	// It stays up for long enough to read all the same.
	expect([game.hint, seen()]).toEqual([part.hint, true]);
	await wait(6);
	expect(game.hint).toBe('');
	await again();
	await pull();
	expect(game.hint).toBe('');
	// Where there's no more to it than being told, once is enough.
	await again();
	peek(game).fight!.since.push({ type: 'hint', of: 'made-up', says: 'It rings.', once: true, x: 0, y: 0 });
	await wait(0.5);
	expect([game.hint, game.save.seen.includes('room made-up')]).toEqual(['It rings.', false]);
	await wait(7);
	expect([game.hint, game.save.seen.includes('room made-up')]).toEqual(['', true]);
});

test('what a room says to do goes as soon as she\'s done it, and is up again if she\'s stuck without it, even if she\'s been told before', async () => {
	const [room, { does }] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'forks'))!, part = does!.find((p) => p.do === 'forks')!, seen = () => game.save.seen.includes('room forks');
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	// The brook doesn't say this now, since the button shows it, but a part still can.
	const own = game.content.rooms[room]!.does!.find((p) => p.do === 'forks')!;
	Object.assign(own, { hint: 'Kick it.' });
	onTestFinished(() => { delete (own as { hint?: string }).hint; });
	game.save.seen.push('move', 'stop');
	const still = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.2) { heal(game); await wait(0.2); } };
	await still(3);
	expect([game.hint, seen()]).toEqual(['Kick it.', false]);
	Object.assign(peek(game).fight!.player, { x: part.board.x, y: part.board.y + 27 });
	await still(0.2);
	expect(game.near).toBe(part.button);
	game.use();
	await still(0.2);
	expect([game.hint, seen()]).toEqual(['', true]);
	// She's been told, and only what's under the water is left.
	game.test.lookAt({ room });
	await still(3);
	expect(game.hint).toBe('');
	const fight = peek(game).fight!, under = fight.growth.find((e) => e.nest && e.x > part.board.x)!;
	Object.assign(fight, { growth: [under], coming: [], nextWave: 1e6 });
	await still(8);
	expect(game.hint).toBe('Kick it.');
});

test('what a room says goes along the top when she\'s at the bottom of the screen herself', async () => {
	const room = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'beyond' && r.does?.some((p) => p.do === 'splits'))![0];
	vi.stubGlobal('location', { ...location, search: `?test&room=${room}` });
	vi.stubGlobal('history', { replaceState: () => {} });
	const game = await open(NOON);
	game.save.seen.push('move', 'stop');
	for (const low of [false, true]) {
		game.test.lookAt({ room });
		await wait(0.5);
		const { player, top, bottom } = peek(game).fight!;
		heal(game);
		Object.assign(player, { x: 60, y: low ? bottom - 4 : top + 10, safe: 9 });
		await wait(0.2);
		peek(game).fight!.since.push({ type: 'hint', of: `made-up ${low}`, says: 'It rings.', once: true, x: 0, y: 0 });
		await wait(0.2);
		expect([game.hint, game.above]).toEqual(['It rings.', low]);
		// It gets out of her way if she walks down there while it's up, and then it stays put.
		for (const y of [bottom - 4, top + 10]) { Object.assign(player, { y, safe: 9 }); await wait(0.2); expect([game.hint, game.above]).toEqual(['It rings.', true]); }
	}
});
