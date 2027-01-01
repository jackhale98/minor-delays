import { describe, expect, test } from 'vitest';
import { fightContent, lines } from '../../src/content/index.ts';
import { roomFor } from '../../src/rules/home.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import { at, EVENING, HOME, LINE, NOON, open, page, peek, pretend, reads, ride, stations, until, UP, wait } from './pretend.ts';

describe('menus', () => {
	test('the pause screen has what she\'s found, what\'s safe at home, her powers and her gear', async () => {
		const [upgrade] = Object.entries(fightContent.upgrades).filter(([, u]) => !u.weapon).map(([id]) => id), other = Object.entries(fightContent.upgrades).find(([, u]) => u.weapon && u.weapon !== 'rivet-gun')![0];
		pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], weapon: 'rivet-gun', seen: [], quiet: false, purse: { cents: 340, tickets: { 4: 2 } }, owns: [upgrade, other] }));
		const game = await open(NOON);
		game.pause();
		let says = await reads('Between', game);
		expect(says).toContain('Yours to spend $3.40 4 ×2');
		expect(says).toContain(`Gear Rivet gun ${fightContent.weapons['rivet-gun']!.text} ${fightContent.upgrades[upgrade!]!.name}`);
		expect(says).not.toMatch(new RegExp(`Found this trip|Powers|${fightContent.upgrades[other]!.name}`));
		game.resume();
		await ride(game);
		game.pause();
		expect(await reads('Between', game)).toContain('Found this trip Nothing yet Safe at home $3.40');
		expect(await reads('Between', game)).toContain('Powers None yet');
		const { run } = game, [find] = Object.entries(fightContent.finds).find(([, f]) => f.worth.do === 'cents')!;
		run!.found.push({ find, worth: 120 });
		Object.assign(run!.powers, { corrode: 2, 'arc-weld': 1 });
		game.resume();
		game.pause();
		says = await reads('Between', game);
		const { corrode, 'arc-weld': weld } = fightContent.powers;
		expect(says).toContain('Found this trip $1.20 Safe at home $3.40');
		// The second one says what the two come to.
		expect(says).toContain(`Corrode II ${corrode!.again![0]}`);
		expect(says).toContain(`Arc weld ${weld!.text}`);
	});
	test('a power about the weapon\'s own button calls it what the button says', async () => {
		const game = await open(NOON), [id, { text }] = Object.entries(game.content.powers).find(([, p]) => p.text.includes('{special}'))!;
		for (const [weapon, w] of game.house.weapons) {
			// It goes by what's in her hands.
			game.screen = 'play';
			game.run!.weapon = weapon;
			await wait(0.1);
			Object.assign(game, { screen: 'choose', offers: [id] });
			const said = await reads('Between', game);
			expect(said).toContain(text.replace('{special}', w.special.name));
			expect(said).not.toContain('{');
		}
	});
	test('with more than one power to take, it says how many, and then what she got and how many are left', async () => {
		const game = await open(NOON);
		await ride(game);
		const run = peek(game);
		run.train!.load = 'packed';
		run.alerts = [];
		Object.assign(run.fight!, { growth: [], nextWave: 1e6, jolt: null, left: 0.1 });
		await until(() => game.screen === 'choose', 15);
		expect(await reads('Between', game)).toMatch(/ Take 2 powers\. /);
		const [first] = game.offers, { name } = game.content.powers[first!]!;
		await wait(0.5);
		game.choose(first!);
		expect(game).toMatchObject({ screen: 'choose', more: 1, took: name });
		const said = await reads('Between', game);
		expect(said).toContain(`Got ${name}. Take one more. `);
		expect(said).not.toMatch(/Take (a|2) power/);
		await wait(0.5);
		game.choose(game.offers[0]!);
		expect(game.screen).toBe('fork');
		expect(Object.values(peek(game).powers).reduce((a, b) => a + b, 0)).toBe(2);
	});
	test('a controller\'s menu button pauses and the page hears the rest', async () => {
		const game = await open(NOON), heard: string[] = [], press = async (...on: number[]) => { pretend.pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }; await wait(0.2); pretend.pad.buttons.forEach((b) => (b.pressed = false)); await wait(0.2); };
		game.onmenu = (choice) => heard.push(choice);
		game.begin();
		await wait(0.5);
		await press(9);
		expect(game.screen).toBe('paused');
		await press(9); await press(1); await press(0); await press(15); await press(14); await press(12); await press(13);
		expect(heard).toEqual(['back', 'back', 'choose', 'right', 'left', 'up', 'down']);
		// The stick does what the arrows do, once for each push.
		pretend.pad!.axes = [0.9, 0]; await wait(0.5); pretend.pad!.axes = [0, 0]; await wait(0.2); pretend.pad!.axes = [0, -0.9]; await wait(0.2);
		expect(heard.slice(7)).toEqual(['right', 'up']);
	});
	test('nothing held down carries on through a menu', async () => {
		const game = await open(NOON);
		game.begin();
		game.controls.key('KeyD', true);
		game.controls.down(1, 10, 10, 600); game.controls.move(1, 90, 10, 40);
		await wait(0.5);
		game.pause(); game.resume();
		const { x } = peek(game).fight!.player;
		await wait(0.5);
		expect(Math.abs(peek(game).fight!.player.x - x)).toBeLessThan(1);
	});
	test('something is drawn while you play, and nothing while a menu is up', async () => {
		const game = await open(NOON);
		game.begin();
		await wait(0.3);
		pretend.drawn = 0;
		await wait(0.5);
		expect(pretend.drawn).toBeGreaterThan(100);
		game.pause();
		pretend.drawn = 0;
		await wait(0.5);
		expect(pretend.drawn).toBe(0);
	});
});

describe('what\'s in each tab', () => {
	const other = lines.get('Orange')!.line, shared = stations[at]!, ORANGE = roomFor(fightContent, other.id);
	const [hammer, hose, coil, gun] = ['track-hammer', 'fire-hose', 'third-rail-coil', 'rivet-gun'];
	const by = async (game: Game, does: string) => { const { player, room } = peek(game).fight!, use = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x: use.x, y: use.y }); await wait(0.2); };
	const have = (more: Partial<Save>) => pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: UP, weapon: gun, owns: [], ...more }));
	/** What's under each tab, by the tab, and the tabs there are to press. */
	async function tabs(game: Game): Promise<{ row: string[]; under: Record<string, string> }> {
		const html = await page('Between', game), [, ...parts] = html.split(/<div class="panel[^"]*" id="[^"-]*-([^"]*)"/);
		const words = (s: string) => s.replace(/^[^>]*>/, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ').trim();
		return { row: [...html.matchAll(/role="tab" id="[^"-]*-tab-([^"]*)"/g)].map((m) => m[1]!), under: Object.fromEntries(Array.from({ length: parts.length / 2 }, (_, i) => [parts[i * 2]!, words(parts[i * 2 + 1]!)])) };
	}
	const atBench = async (more: Partial<Save>) => {
		have(more);
		const game = await open(EVENING);
		game.begin();
		await by(game, 'weapons');
		game.use();
		return game;
	};
	const bench = async (more: Partial<Save>) => tabs(await atBench(more));
	const names = (ids: string[], of: Record<string, { name: string }>, text: string) => ids.filter((id) => text.includes(of[id]!.name));
	const weapons = Object.keys(fightContent.weapons), tools = Object.keys(fightContent.tools), upgrades = Object.keys(fightContent.upgrades);
	const sold = (weapon: string) => upgrades.filter((id) => fightContent.upgrades[id]!.weapon === weapon);
	/** The row of weapons, and what's under it. */
	async function under(game: Game): Promise<{ tiles: string; arm: string; html: string }> {
		const html = await page('Between', game), words = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, '\'').replace(/\s+/g, ' ').trim();
		const [tiles = '', arm = ''] = html.slice(html.indexOf('<div class="tiles'), html.indexOf('role="tabpanel"', html.indexOf('<div class="tiles'))).split(/<div class="chosen[^>]*>/);
		return { tiles: words(tiles), arm: words(arm), html: arm };
	}

	test('with only the rivet gun there are no tools, and no tabs', async () => {
		const game = await atBench({}), { row, under: { weapons: text, ...rest } } = await tabs(game);
		expect([row, rest]).toEqual([[], {}]);
		expect(names(weapons, fightContent.weapons, (await under(game)).tiles)).toEqual([coil, gun].sort());
		expect(text).toContain(fightContent.weapons[gun!]!.text);
	});
	test('weapons and tools are each under their own', async () => {
		const { row, under: panels } = await bench({ weapon: coil, tools: ['pry-bar', 'crew-key'], tool: 'crew-key', owns: [coil!, hammer!, hose!] });
		expect(row).toEqual(['weapons', 'tools']);
		expect(names(weapons, fightContent.weapons, panels.weapons!)).toEqual([...weapons].sort());
		expect(names(tools, fightContent.tools, panels.weapons!)).toEqual([]);
		expect(names(tools, fightContent.tools, panels.tools!)).toEqual(['crew-key', 'pry-bar']);
		expect(names(weapons, fightContent.weapons, panels.tools!)).toEqual([]);
	});
	test('under each weapon are what it does and its own upgrades, and the one she\'s carrying is up first', async () => {
		const game = await atBench({ weapon: coil, owns: [coil!, hammer!, hose!] });
		expect((await under(game)).arm).toContain(fightContent.weapons[coil!]!.text);
		for (const id of weapons) {
			game.house.eye(id);
			const { arm } = await under(game);
			expect(arm.startsWith(`${fightContent.weapons[id]!.name} ${fightContent.weapons[id]!.text}`), id).toBe(true);
			expect(names(upgrades, fightContent.upgrades, arm), id).toEqual(sold(id));
			expect(game.save.weapon).toBe(id);
		}
	});
	test('one she hasn\'t bought can be looked at, and that neither buys it nor takes it in hand', async () => {
		const game = await atBench({ purse: { cents: 2000, tickets: {} } }), kept0 = pretend.kept.get('minor-delays.save');
		game.settled = true;
		game.house.eye(coil!);
		const { arm, html } = await under(game);
		expect(arm).toContain(`${fightContent.weapons[coil!]!.name} ${fightContent.weapons[coil!]!.text} Buy $3.00`);
		expect(names(upgrades, fightContent.upgrades, arm)).toEqual(sold(coil!));
		// Its upgrades are there to look at, and pressing one buys nothing.
		expect(html.match(/aria-disabled="true"/g)).toHaveLength(sold(coil!).length);
		for (const id of sold(coil!)) game.house.buy(id);
		expect([game.save.weapon, game.house.hers(coil!), game.save.purse.cents, pretend.kept.get('minor-delays.save')]).toEqual([gun, false, 2000, kept0]);
		game.resume();
		game.use();
		expect((await under(game)).arm.startsWith(fightContent.weapons[gun!]!.name)).toBe(true);
		game.settled = true;
		game.house.eye(coil!);
		game.house.buy(coil!);
		expect([game.save.weapon, game.house.hers(coil!), game.save.purse.cents]).toEqual([coil, true, 1700]);
		expect((await under(game)).arm).not.toContain('Buy');
	});
	const shelf = async (more: Partial<Save>) => {
		have(more);
		const game = await open(EVENING);
		game.begin();
		await by(game, 'books');
		game.use();
		return game;
	};
	const books = (of: { id: string; name: string }[], read: string[]) => of.filter((s) => read.includes(s.id)).map((s) => s.name).join(' ');

	test('a line has a tab once it has pages, and there are none with one line', async () => {
		const game = await shelf({ read: [stations.at(-1)!.id] }), { row, under } = await tabs(game);
		expect(row).toEqual([]);
		expect(under).toEqual({ [LINE]: books(stations, [HOME, stations.at(-1)!.id]) });
	});
	test('the books are a line at a time, in the order the stations come, and home\'s is on both', async () => {
		const read = [other.stations.at(-1)!.id, stations.at(-1)!.id, other.stations[0]!.id, stations[0]!.id];
		const game = await shelf({ read, won: [ORANGE] }), { row, under } = await tabs(game);
		expect(row).toEqual([LINE, other.id]);
		expect(under).toEqual({ [LINE]: books(stations, [...read, shared.id]), [other.id]: books(other.stations, [...read, shared.id]) });
	});
	test('reading a page and putting it back leaves the same tab up', async () => {
		const game = await shelf({ read: [other.stations[0]!.id], won: [ORANGE] });
		expect(game.house.shelfOn).toBe(LINE);
		game.house.shelfOn = other.id;
		game.house.open(other.stations[0]!.id);
		game.house.putBack();
		expect([game.screen, game.house.shelfOn]).toEqual(['books', other.id]);
	});
});
