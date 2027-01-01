import { describe, expect, test, vi } from 'vitest';
import { fightContent, lines, rails } from '../../src/content/index.ts';
import { board } from '../../src/trains/board.ts';
import { goIn as comeIn, turned, waysFrom } from '../../src/rules/beyond.ts';
import { pieces } from '../../src/rules/builds.ts';
import { worth } from '../../src/rules/boss.ts';
import type { Art } from '../../src/art/check.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import type { Beyond, FightContent, Upgrade } from '../../src/rules/content.ts';
import { beats } from '../../src/rules/parts.ts';
import { ends } from '../../src/rules/parts/ends.ts';
import { spawn } from '../../src/rules/growth.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Fight } from '../../src/rules/state.ts';
import { RIDES } from '../whole.ts';
import { at, canvas, EVENING, goTo, heal, HOME, LINE, live, NOON, open, page, peek, pretend, reads, settle, stations, until, wait } from './pretend.ts';

describe('beyond a station', () => {
	const BELOW = Object.keys(fightContent.beyond).find((id) => !fightContent.beyond[id]!.lights)!, rooms = fightContent.rooms, REAL = 'minor-delays.save', TRY = `${REAL}.try`, trying = () => vi.stubGlobal('location', { ...location, search: '?test' });
	/** Stands her by something she can use. */
	const by = async (game: Game, does: string) => { const f = peek(game).fight!, use = rooms[f.room]!.uses!.find((u) => u.does === does)!; Object.assign(f.player, { x: use.x, y: use.y + 8 }); if (does === 'up') settle(game); await wait(0.2); };
	/** Nothing's after her. Nests stay, or the end would be cleared. */
	const still = (game: Game) => { heal(game); const f = peek(game).fight!; Object.assign(f, { growth: f.growth.filter((e) => e.nest), coming: [], nextWave: 1e6 }); };
	const place = fightContent.beyond[BELOW]!.rooms, KEYS: Record<string, string> = { left: 'KeyA', right: 'KeyD', back: 'KeyW', front: 'KeyS' };
	/** Through the doors, one after another. */
	const walk = async (game: Game, to: string) => {
		const from = new Map<string, string[]>([[peek(game).fight!.room, []]]);
		for (const [room, path] of from) for (const [way, d] of Object.entries(waysFrom({ content: fightContent, run: peek(game) }, room))) if (d.to && !d.barred && !from.has(d.to)) from.set(d.to, [...path, way]);
		for (const way of from.get(to)!) {
			const { room, width, player, top, bottom } = peek(game).fight!, { back, front } = rooms[room]!;
			still(game);
			Object.assign(player, { x: way === 'left' ? 20 : way === 'right' ? width - 20 : way === 'back' ? back : front, y: way === 'back' ? top + 8 : way === 'front' ? bottom - 8 : 120 });
			game.controls.key(KEYS[way]!, true);
			await until(() => peek(game).fight!.room !== room, 5);
			game.controls.key(KEYS[way]!, false);
			still(game);
		}
	};
	/** From the test page, on that station's platform and then down the stairs. */
	const down = async (tools: string[] | null = null, when = NOON) => { trying(); const game = await open(when); game.test.visit(BELOW, tools ?? game.test.gifts); await wait(1.5); await by(game, 'down'); game.use(); await wait(0.2); still(game); return game; };

	test('the test page starts there, with the tools or without, and leaves the real save alone', async () => {
		trying();
		const before = pretend.kept.get('minor-delays.save'), game = await open(NOON), text = await reads('WallMap', game), place = game.test.places.find((p) => p.id === BELOW);
		expect(text).toContain(`${place!.name} Fight Cleared Cleared, with ${game.test.gifts.map((t) => fightContent.tools[t]!.name.toLowerCase()).join(', ')}`);
		for (const tools of [[], game.test.gifts]) {
			game.test.visit(BELOW, tools);
			await wait(1.5);
			expect(game).toMatchObject({ screen: 'play', safe: true, away: true });
			expect(peek(game)).toMatchObject({ tools, tool: tools[0] ?? null, opened: [], fight: { kind: 'stop' } });
			expect(game.trains.board.length).toBeGreaterThan(0);
		}
		expect(pretend.kept.get('minor-delays.save')).toBe(before);
		// It goes on after a reload, and at another hour too, from home.
		const again = await open(NOON);
		expect(peek(again)).toMatchObject({ tools: game.test.gifts, fight: { kind: 'stop' } });
		again.pause(); again.quit();
		again.test.pretend(null);
		expect(again.save).toMatchObject({ lit: [HOME, BELOW], tools: game.test.gifts, camp: null });
		expect(peek(again).fight!.kind).toBe('home');
		expect(pretend.kept.get('minor-delays.save')).toBe(before);
		// Anyone else's page never sees it.
		game.test.visit(BELOW, game.test.gifts);
		vi.stubGlobal('location', { ...location, search: '' });
		expect((await open(NOON)).save.tools).toEqual([]);
	});
	test('the test page\'s rides start with a power for each stop on the way there, and no more health', async () => {
		trying();
		const game = await open(NOON), before = pretend.kept.get(REAL), { full } = peek(game);
		for (const ride of RIDES) {
			game.test.hop(ride);
			const all = lines.get(ride.line)!.line.stations.map((s) => s.id), run = peek(game), fight = run.fight!, had = Object.keys(run.powers);
			expect(run).toMatchObject({ at: { line: ride.line, station: ride.from }, health: full, full, tools: [] });
			expect(Object.values(run.powers).reduce((a, b) => a + b, 0)).toBe(Math.abs(all.indexOf(ride.from) - all.indexOf(HOME)));
			expect(had.filter((id) => { const { gives, hidden, needs } = fightContent.powers[id]!; return gives.health || hidden || needs; })).toEqual([]);
			expect([fight.kind, fight.does.length > 0]).toEqual(['car', true]);
		}
		expect(pretend.kept.get(REAL)).toBe(before);
	});
	test('and its stations start with what somebody would have by then, whatever was bought before', async () => {
		trying();
		const game = await open(NOON), all = stations.map((s) => s.id), out = all.filter((id) => id !== HOME).sort((a, b) => Math.abs(all.indexOf(a) - at) - Math.abs(all.indexOf(b) - at)), [near, far] = [out[0]!, out.at(-1)!], had = Object.keys(fightContent.upgrades);
		for (const dark of [true, false]) for (const [station, bought] of [[far, true], [near, false]] as const) {
			game.save.owns = [...had, ...Object.keys(fightContent.weapons)];
			game.test.visit(station, [], false, 0, dark);
			const run = peek(game), stops = Math.abs(all.indexOf(station) - at), mine = run.owns.filter((id) => fightContent.upgrades[id]);
			expect(Object.values(run.powers).reduce((a, b) => a + b, 0), station).toBe(Math.ceil(stops / 2));
			expect([mine.length > 0, run.health], station).toEqual([bought, run.full]);
			// None of it's for the weapon she hasn't brought, and she can still change to that one.
			expect(mine.filter((id) => { const { weapon } = fightContent.upgrades[id]!; return weapon && weapon !== run.weapon; })).toEqual([]);
			expect(run.owns).toEqual(expect.arrayContaining(Object.keys(fightContent.weapons)));
		}
	});
	test('and it lists every line\'s, and goes there on that line', async () => {
		trying();
		const game = await open(NOON), text = await reads('WallMap', game), all = [...lines].flatMap(([id, { line }]) => line.stations.filter((s) => fightContent.beyond[s.id] && !fightContent.beyond[s.id]!.hidden).map((s) => ({ ...s, line: id }))), other = all.filter((s) => !stations.some(({ id }) => id === s.id));
		expect(other.length).toBeGreaterThan(0);
		for (const { name } of all) expect(text).toContain(`${name} Fight`);
		expect(new Set(game.test.places.map((p) => p.id)).size).toBe(game.test.places.length);
		for (const { id, line } of other) for (const dark of [true, false]) {
			game.test.visit(id, [], false, 0, dark);
			await wait(0.5);
			expect(peek(game)).toMatchObject({ at: { line, station: id }, fight: { kind: dark ? 'station' : 'stop' } });
		}
	});
	test('and its places start dark, lit, at the boss, or lit with the tool still to pick up, and never touch her own save', async () => {
		trying();
		const game = await open(NOON), before = pretend.kept.get(REAL);
		expect(game.test.visits.length).toBeGreaterThan(0);
		for (const place of game.test.visits) {
			game.test.drop(place);
			const run = peek(game), fight = run.fight!, [tool] = Object.entries(fightContent.tools).find(([, { from }]) => from === place.at) ?? [''];
			expect(run).toMatchObject({ at: { station: place.at, ...(place.line && { line: place.line }) }, health: run.full });
			// Lit, it's to try something she needs a tool for.
			if (place.as === 'lit') { expect([fight.kind, run.tools]).toEqual(['stop', game.test.gifts]); continue; }
			expect(run.tools).not.toContain(tool);
			const { rooms = {}, boss, in: first }: Partial<Beyond> = fightContent.beyond[place.at] ?? {}, below = place.as === 'tool' || place.as === 'swap' || place.as === 'boss';
			expect([fight.lights, fight.kind]).toEqual([below && fight.room === first ? 'on' : null, below ? 'beyond' : 'station']);
			if (place.as === 'boss') { expect([Object.keys(rooms).includes(fight.room), fight.boss!.kind]).toEqual([true, boss]); continue; }
			if (place.as === 'tool') expect(fight.things.map((t) => t.kind)).toContain(fightContent.tools[tool]!.thing);
			// What's in the cabinet isn't what she has.
			else if (place.as === 'swap') { await by(game, 'swap'); expect([game.near, fightContent.weapons[run.weapon]!.from === place.at]).toEqual([`Take ${Object.values(fightContent.weapons).find((w) => w.from === place.at)!.name.toLowerCase()}`, false]); }
			else expect(fight.growth.length).toBeGreaterThan(0);
		}
		expect(pretend.kept.get(REAL)).toBe(before);
	});
	test('taking the key, locking a door and taking the bar off are all one button, and it says which', async () => {
		trying();
		const game = await open(NOON);
		game.test.drop(game.test.visits.find((v) => v.as === 'tool')!);
		const run = peek(game), at = (does: string) => { const { x, y } = fightContent.rooms[run.fight!.room]!.uses!.find((u) => u.does === does)!; Object.assign(run.fight!.player, { x, y: y + 14 }); }, says = async () => /class="pad use[^"]*"[^>]*>.*?<span[^>]*>(.*?)<\/span>/s.exec(await page('Hud', game))?.[1];
		at('tool');
		await wait(0.2);
		game.use();
		expect([game.screen, fightContent.tools[run.tools.at(-1)!]!.gives.locks]).toEqual(['got', 1]);
		game.resume();
		at('alight');
		await wait(0.2);
		expect(await says()).toBe('Get off');
		game.use();
		await wait(0.2);
		expect(Object.keys(fightContent.beyond[run.at.station]!.rooms)).toContain(run.fight!.room);
		// Back in through the door, where the rest of them are waiting.
		comeIn(fightContent, run, fightContent.beyond[run.at.station]!.in, 'back');
		await wait(2.5);
		expect(run.fight!.rush).toBeDefined();
		expect(await page('Hud', game)).toContain('At the doors');
		// She's lost her nerve and come back for it.
		delete run.fight!.rush;
		delete run.fight!.key;
		Object.assign(run.fight!, { growth: [], coming: [] });
		at('unbar');
		await wait(0.2);
		expect(await says()).toBe('Take the bar off');
		game.use();
		await wait(2);
		expect(run.fight!.rush).toBeDefined();
	});
	test('doors she can\'t see are marked at that side, and not once she can', async () => {
		trying();
		const game = await open(NOON), mark = async () => /class="(doors[^"]*?)( s-\S+| svelte-\S+)?"/.exec(await page('Hud', game))?.[1] ?? null;
		const size = (width: number) => game.resize(width, 520, { left: 0, right: 0, top: 0, buttons: 330 });
		size(1136);
		game.test.hop(RIDES[0]);
		const fight = peek(game).fight!, { exits } = fight, doors = async (x: number, at: number, warns: number) => {
			for (const c of fight.does.filter(beats)) c.wait = 1e6;
			Object.assign(fight, { growth: [], coming: [], nextWave: 1e6 });
			Object.assign(fight.player, { x: at, safe: 1e6 });
			Object.assign(fight.does[0]!, { left: warns, now: { x, closes: 1e6, next: 1e6, came: 1, holds: 9 } });
			await wait(1.2);
			return mark();
		};
		const [first, last] = [exits[0]!, exits.at(-1)!];
		expect(await doors(last, 30, 1e6)).toBe(null);
		size(900);
		expect(await doors(last, 30, 1e6)).toBe('doors right');
		expect(await doors(last, 30, 0)).toBe('doors right open');
		expect(await doors(first, fight.width - 30, 0)).toBe('doors left open');
		expect(await doors(last, last, 0)).toBe(null);
	});
	test('so are both ends of a packed car, once something\'s about to come in at them', async () => {
		trying();
		const game = await open(NOON), marks = async () => [...(await page('Hud', game)).matchAll(/class="(doors[^"]*?)( s-\S+| svelte-\S+)?"/g)].map(([, name]) => name), ride = game.test.tries.find((t) => t.load)!;
		game.resize(700, 520, { left: 0, right: 0, top: 0, buttons: 330 });
		game.test.hop(ride);
		const run = peek(game), fight = run.fight!, here = ends(fight)!;
		const at = async (x: number, now: Partial<typeof here.now>) => { Object.assign(fight, { growth: [], coming: [], nextWave: 1e6 }); Object.assign(fight.player, { x, safe: 1e6 }); Object.assign(here.now, now); await wait(1.2); return marks(); };
		expect(run.train!.load).toBe(ride.load);
		expect(await at(fight.width / 2, { wait: 1e6, told: false })).toEqual([]);
		expect(await at(fight.width / 2, { wait: 1e6, told: true })).toEqual(['doors left', 'doors right']);
		expect(await at(30, {})).toEqual(['doors right']);
		// On a small phone it's on the screen before it's out from behind the buttons.
		const clear = { left: 0, right: 0, top: 0, buttons: 302 };
		game.resize(1136, 520, clear);
		expect(await at(300, {})).toEqual(['doors left']);
		game.resize(1136, 520, { ...clear, stack: { wide: 173, high: 276 } });
		expect(await at(300, {})).toEqual(['doors left', 'doors right']);
		expect(await at(fight.width - 20, {})).toEqual(['doors left']);
		// A locked one's nothing to look out for.
		fight.key = { on: 'end', x: fight.width };
		expect(await at(30, {})).toEqual([]);
	});
	test('while a door\'s held the train stands, and its bar and its sign say so, and the big words keep off the doors', async () => {
		trying();
		const game = await open(NOON);
		expect(game.sided).toBe(false);
		game.test.hop(RIDES[0]);
		const run = peek(game), fight = run.fight!, x = fight.exits[1]!, hud = () => page('Hud', game);
		for (const c of fight.does.filter(beats)) c.wait = 1e6;
		Object.assign(fight, { growth: [], coming: [], nextWave: 1e6, jolt: 0 });
		Object.assign(fight.player, { x: 30, safe: 1e6 });
		await wait(0.2);
		expect([game.sided, game.message.startsWith('Brakes!')]).toEqual([true, true]);
		expect(await hud()).toMatch(/class="message under/);
		// She's been told to stand still for brakes that aren't coming now.
		Object.assign(fight.does[0]!, { left: 0, now: { x, closes: 5, next: 1e6, came: 1, holds: 9 } });
		Object.assign(fight, { coming: [{ kind: 'door-holder', x, y: fight.top + 7, left: 0.01 }] });
		await until(() => !!game.stuck, 1.1);
		expect(game.message).toBe('');
		const { progress } = game, { left } = fight;
		expect(await hud()).toMatch(/class="bar stuck/);
		await wait(3);
		expect([game.progress, fight.left, fight.braking]).toEqual([progress, left, 0]);
		expect(await hud()).toContain(game.stuck);
		// The doors only put up with it for so long.
		await until(() => !fight.does[0]!.now, 12);
		await wait(0.5);
		expect([game.stuck, fight.left < left]).toEqual(['', true]);
		expect(await hud()).not.toMatch(/class="bar stuck/);
	});
	test('the test page can start at the end of it, where what\'s asleep has its name and its health on screen once it wakes', async () => {
		trying();
		const game = await open(NOON), { boss } = game.test.places.find((p) => p.id === BELOW)!, saved = () => (JSON.parse(pretend.kept.get(TRY)!) as { opened: string[] }).opened;
		expect(boss).toBe(true);
		expect(await reads('WallMap', game)).toMatch(new RegExp(`${game.test.places.find((p) => p.id === BELOW)!.name} Fight Cleared Cleared, with [a-z ,]+ Boss `));
		game.test.visit(BELOW, game.test.gifts, true);
		await wait(0.2);
		const f = () => peek(game).fight!, { name } = fightContent.enemies[f().boss!.kind]!, nests = f().growth.filter((e) => e.nest);
		expect(game).toMatchObject({ screen: 'play', title: 'Nests', progress: 1 });
		expect([nests.length > 0, nests.every((e) => e.health < 1), peek(game).tool]).toEqual([true, true, game.test.gifts[0]]);
		expect(Object.keys(peek(game).powers).length).toBeGreaterThan(2);
		still(game);
		for (const e of nests) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
		await until(() => f().boss!.wakes !== null, 3);
		// The nests are kept straight away, and it says nothing of being clear.
		expect(saved()).toEqual([BELOW]);
		expect([game.title, game.message]).toEqual(['', '']);
		const safe = () => { heal(game); f().player.safe = 1; return true; };
		await until(() => safe() && game.title === name, 4);
		expect(game.progress).toBeLessThan(0.2);
		await until(() => safe() && game.progress === 1, 4);
		const it = f().growth.find((e) => e.id === f().boss!.id)!;
		it.health = it.full / 2;
		await wait(0.1);
		expect(game.progress).toBeCloseTo(0.5, 1);
		it.health = 0; it.dead = true;
		f().growth = [];
		await wait(0.2);
		expect([f().over, game.title]).toEqual(['cleared', '']);
		expect(saved()).toHaveLength(2);
		await until(() => game.screen === 'choose', 5);
		expect(game.title).toBe('');
	});
	/** A trip under way in the real save, on that station's platform, with things to lose. */
	const trip = async () => {
		await down();
		const { camp } = JSON.parse(pretend.kept.get(TRY)!) as { camp: object };
		pretend.kept.delete(TRY);
		pretend.kept.set(REAL, JSON.stringify({ version: 2, lit: [HOME, BELOW], weapon: 'third-rail-coil', seen: ['move'], quiet: true, tools: [], opened: ['a/b+c'], purse: { cents: 700, tickets: {} }, skips: 2, camp: { ...camp, health: 2, killed: 31 } }));
	};
	const KIND = fightContent.beyond[BELOW]!.boss!, waiting = !!fightContent.enemies[KIND]!.hidden;
	test.runIf(waiting)('on the real page, a boss that isn\'t in the game yet stays a drawing: the nests are the end of it, and nothing of it is saved', async () => {
		await trip();
		vi.stubGlobal('location', { ...location, search: '' });
		pretend.kept.set(REAL, JSON.stringify({ ...(JSON.parse(pretend.kept.get(REAL)!) as object), tools: ['rubber-boots'], tool: 'rubber-boots', opened: [] }));
		const game = await open(NOON), END = Object.keys(place).find((r) => rooms[r]!.fits === 'end')!, { boss } = fightContent.beyond[BELOW]!, saved = () => JSON.parse(pretend.kept.get(REAL)!) as { opened: string[] };
		expect(game.test.places.some((p) => p.boss)).toBe(false);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		await walk(game, END);
		const f = peek(game).fight!, titles = new Set<string>();
		expect([f.room, f.boss, game.title]).toEqual([END, null, 'Nests']);
		for (const e of f.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
		await until(() => { titles.add(game.title); return heal(game) === undefined && f.over === 'cleared'; }, 3);
		await until(() => { titles.add(game.title); return game.screen === 'choose'; }, 4);
		expect([...titles].filter(Boolean)).toEqual(['Nests']);
		expect(peek(game).more).toBe(fightContent.beyond[BELOW]!.pays!.powers);
		expect(saved().opened).toEqual([BELOW]);
		expect(JSON.stringify(saved())).not.toContain(boss);
	});
	/** The real page, where a trip's under way and she has the boots. */
	const real = async (opened: string[] = []) => {
		await trip();
		vi.stubGlobal('location', { ...location, search: '' });
		pretend.kept.set(REAL, JSON.stringify({ ...(JSON.parse(pretend.kept.get(REAL)!) as object), tools: ['rubber-boots'], tool: 'rubber-boots', opened }));
	};
	const END = Object.keys(place).find((r) => rooms[r]!.fits === 'end')!, START = Object.keys(place).find((r) => rooms[r]!.uses?.some((u) => u.does === 'up'))!, saved = () => JSON.parse(pretend.kept.get(REAL)!) as Save;
	const toEnd = async (game: Game) => { await by(game, 'down'); game.use(); await wait(0.2); still(game); await walk(game, END); };
	/** Up from the end, through the door that only opens from there. */
	const climb = async (game: Game) => {
		const f = peek(game).fight!;
		Object.assign(f.player, { x: rooms[END]!.front!, y: f.bottom - 8 });
		await wait(0.2);
		if (game.near === 'Open') game.use();
		await walk(game, START); await by(game, 'up'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('stop');
	};
	/** With the nests gone, it wakes when she comes close. */
	const rouse = async (game: Game) => { const f = peek(game).fight!; Object.assign(f.player, { x: f.boss!.x, y: f.boss!.y + 30 }); await until(() => safe(game) && f.boss!.wakes !== null, 3); };
	const safe = (game: Game) => { heal(game); peek(game).fight!.player.safe = 1; return true; };
	const burnOut = async (game: Game) => { for (const e of peek(game).fight!.growth.filter((e) => e.nest)) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 }); await until(() => safe(game) && peek(game).fight!.boss!.wakes !== null, 3); };
	const beat = async (game: Game) => { const f = peek(game).fight!; await until(() => safe(game) && f.boss!.id !== null, 8); Object.assign(f.growth.find((e) => e.id === f.boss!.id)!, { health: 0, dead: true }); await until(() => safe(game) && f.over === 'cleared', 2); };
	test.skipIf(waiting)('on the real page, a boss can be left asleep or left fighting, and once it\'s beaten it\'s beaten for good', async () => {
		await real();
		const powers = fightContent.beyond[BELOW]!.pays!.powers;
		// Asleep, and she goes back up.
		let game = await open(NOON);
		await toEnd(game);
		expect([game.title, peek(game).fight!.boss!.wakes]).toEqual(['Nests', null]);
		await climb(game);
		expect(saved().opened).not.toContain(BELOW);
		// Awake, and the page is closed. The nests stay gone.
		await toEnd(game);
		await burnOut(game);
		game.hush();
		expect(saved().opened).toContain(BELOW);
		expect(saved().opened).not.toContain(`${BELOW}/${KIND}`);
		game = await open(NOON);
		expect(peek(game).fight!.kind).toBe('stop');
		await toEnd(game);
		expect(peek(game).fight!.growth.filter((e) => e.nest)).toEqual([]);
		await rouse(game);
		await until(() => safe(game) && game.title === fightContent.enemies[KIND]!.name, 6);
		await beat(game);
		expect(saved().opened).toContain(`${BELOW}/${KIND}`);
		// Closed before she's had what it pays, which is waiting for her up top.
		game.hush();
		game = await open(NOON);
		await until(() => game.screen === 'choose', 5);
		const had = Object.values(peek(game).powers).reduce((a, b) => a + b, 0);
		for (let i = 0; i < 9 && game.screen === 'choose'; i++) { await wait(0.8); game.choose(game.offers[0]!); }
		expect(Object.values(peek(game).powers).reduce((a, b) => a + b, 0) - had).toBeGreaterThanOrEqual(powers);
		// And it's not there again.
		await toEnd(game);
		await wait(6);
		expect([peek(game).fight!.boss, game.title]).toEqual([null, '']);
		expect(game.screen).toBe('play');
		await climb(game);
	});
	test.skipIf(waiting)('someone who\'d cleared the place before its boss was in the game finds it there when she goes back', async () => {
		await real([BELOW]);
		const game = await open(NOON);
		await toEnd(game);
		await rouse(game);
		await beat(game);
		expect(saved().opened).toEqual([BELOW, `${BELOW}/${KIND}`]);
		await until(() => game.screen === 'choose', 5);
	});
	test.skipIf(waiting)('what a boss pays is paid once, however often the page is closed while she\'s picking', async () => {
		await real([BELOW]);
		const { powers } = worth(fightContent, BELOW), count = (game: Game) => Object.values(peek(game).powers).reduce((a, b) => a + b, 0);
		let game = await open(NOON);
		const had = count(game);
		await toEnd(game);
		await rouse(game);
		await beat(game);
		for (let i = 1; i <= powers; i++) {
			await until(() => game.screen === 'choose', 5);
			await wait(0.8);
			game.choose(game.offers[0]!);
			await wait(0.2);
			expect(count(game)).toBe(had + i);
			game.hush();
			game = await open(NOON);
			expect([count(game), game.screen]).toEqual([had + i, i < powers ? 'choose' : 'play']);
		}
	});
	test.each([['at once', 0], ['with the train still rolling in', 3], ['as it stops', 6.5]])('closing the page %s after beating a boss that has a train keeps the win, with the tool still aboard and its power still to pick, once', async (_, after) => {
		trying();
		const tried = await open(NOON), { at } = tried.test.visits.find((v) => v.as === 'boss')!, { boss, rooms: all, in: first } = fightContent.beyond[at]!, MARK = `${at}/${boss}`, [tool, { thing }] = Object.entries(fightContent.tools).find(([, t]) => t.from === at)!, { powers } = fightContent.enemies[boss!]!.pays!;
		tried.test.drop(tried.test.visits.find((v) => v.as === 'boss')!);
		// It's her own save from here on.
		const { opened, camp, ...rest } = JSON.parse(pretend.kept.get(TRY)!) as Save;
		vi.stubGlobal('location', { ...location, search: '' });
		pretend.kept.set(REAL, JSON.stringify({ ...rest, camp, opened: opened.filter((id) => id !== MARK) }));
		const count = (game: Game) => Object.values(peek(game).powers).reduce((a, b) => a + b, 0), [yard] = Object.entries(all).find(([, ways]) => Object.values(ways).some((d) => d.train && d.by))!;
		/** From the platform to the train, with nothing but the button. */
		const aboard = async (game: Game) => {
			await by(game, 'down'); game.use(); await wait(0.2);
			expect(peek(game).fight!.room).toBe(first);
			await walk(game, yard);
			await until(() => { Object.assign(peek(game).fight!.player, (({ x, y }) => ({ x, y: y + 8 }))(rooms[yard]!.uses!.find((u) => u.does === 'board')!)); return game.near === 'Get on'; }, 20);
			game.use(); await until(() => peek(game).fight!.room !== yard, 3);
		};
		let game = await open(NOON);
		const had = count(game);
		await aboard(game);
		const f = peek(game).fight!;
		await until(() => safe(game) && f.boss!.id !== null, 8);
		expect(saved().opened).not.toContain(MARK);
		peek(game).health = 1;
		Object.assign(f.growth.find((e) => e.id === f.boss!.id)!, { health: 0, dead: true });
		await wait(0.2 + after);
		expect([f.boss?.gone !== undefined, game.screen]).toEqual([true, 'play']);
		expect(saved().opened.filter((id) => id === MARK)).toEqual([MARK]);
		for (let i = 0; i < powers; i++) {
			// Closed, and opened again.
			game = await open(NOON);
			expect([peek(game).fight!.kind, peek(game).at.station, count(game), game.screen]).toEqual(['stop', at, had + i, 'choose']);
			expect(peek(game).health).toBe(peek(game).full);
			await wait(0.8);
			game.choose(game.offers[0]!);
			await wait(0.2);
		}
		game = await open(NOON);
		expect([count(game), game.screen]).toEqual([had + powers, 'play']);
		// It's standing at the ramp, dead, with what it had in the cab.
		await aboard(game);
		await wait(8);
		expect([peek(game).fight!.boss, count(game), game.screen, saved().tools.includes(tool)]).toEqual([null, had + powers, 'play', false]);
		expect(peek(game).fight!.things.map((t) => t.kind)).toContain(thing);
		await by(game, 'tool');
		game.use();
		await wait(0.2);
		expect([saved().tools.filter((id) => id === tool), saved().opened.filter((id) => id === MARK)]).toEqual([[tool], [MARK]]);
	});
	test('she\'s told to get in the water until she is, and isn\'t told again once it\'s kept the fire off her', async () => {
		trying();
		const game = await open(NOON), f = () => peek(game).fight!, seen = () => (JSON.parse(pretend.kept.get(TRY)!) as Save).seen;
		game.test.visit(BELOW, game.test.gifts, true);
		await wait(0.2);
		still(game);
		await burnOut(game);
		// The biggest puddle's middle, and a corner of the room that's dry.
		const puddle = f().things.filter((t) => fightContent.things[t.kind]!.wet).sort((a, b) => b.size - a.size)[0]!, stand = async (wet: boolean) => { Object.assign(f().player, wet ? { x: puddle.x, y: puddle.y } : { x: 20, y: f().bottom - 4 }); await wait(0.1); safe(game); };
		const fire = (left: boolean) => !!f().boss!.marks.some((m) => m.do === 'fire' && (left ? m.left > 0 : m.left <= 0)), next = async () => { await until(() => safe(game) && !fire(true) && !fire(false), 10); await until(() => safe(game) && fire(true), 60); };
		const said: string[] = [];
		await stand(false);
		await until(() => safe(game) && fire(true), 60);
		for (const wet of [false, true, false, true]) { await stand(wet); said.push(game.hint); }
		expect(said).toEqual(['Get in the water.', '', 'Get in the water.', '']);
		expect(seen()).not.toContain('fire');
		await until(() => safe(game) && fire(false), 5);
		await wait(0.2);
		expect([game.hint, seen().includes('fire')]).toEqual(['', true]);
		await stand(false);
		await next();
		await wait(0.3);
		expect(game.hint).toBe('');
	});
	test('a button doesn\'t light up until it\'s ready, or she\'d press it for nothing', async () => {
		const game = await down(), { player } = peek(game).fight!, seen = new Set<string>();
		Object.assign(player, { specialWait: 0.3, baitWait: 0.4 });
		for (let i = 0; i < 12; i++) {
			await wait(0.05);
			still(game);
			for (const [wait, is] of [[player.specialWait, game.waits.special], [player.baitWait, game.waits.bait]] as const) { expect(is > 0).toBe(wait > 0); seen.add(`${is > 0}`); }
		}
		expect(seen.size).toBe(2);
	});
	test.each<[string, string | undefined]>([['nothing tried yet', undefined], ['a try that was left', ''], ['a try still open', 'open']])('the test page never reads, changes or loses the real trip: %s', async (_, left) => {
		await trip();
		const before = pretend.kept.get(REAL)!;
		if (left === 'open') await down(); else if (left !== undefined) pretend.kept.set(TRY, left);
		trying();
		const got = vi.spyOn(pretend.kept, 'get'), set = vi.spyOn(pretend.kept, 'set'), had = vi.spyOn(pretend.kept, 'delete');
		const game = await open(NOON), touched = () => [got, set, had].flatMap((s) => s.mock.calls.map(([key]) => key as string)).filter((key) => key === REAL);
		expect(peek(game).killed).toBe(0);
		// The way the reviewer lost it: give up, go home, open the map and press Now.
		game.pause(); game.giveUp(); game.settled = true; game.quit();
		expect(game).toMatchObject({ screen: 'play', safe: true });
		await goTo(game, 'map'); game.use();
		expect(await reads('WallMap', game)).toContain('Now');
		for (const hour of ['late', 'owl', 'rush', null] as const) game.test.pretend(hour);
		// And everything else there is to press.
		game.test.visit(BELOW, game.test.gifts); await wait(1);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		game.hush(); game.hush();
		peek(game).health = 0; peek(game).fight!.over = 'down'; peek(game).fight!.ending = 0;
		await until(() => game.screen === 'end', 5);
		game.settled = true; game.begin(); game.house.pick(game.house.weapons[0]![0]); game.house.bring(game.test.gifts[0]!);
		game.test.pretend(null);
		await open(NOON);
		expect(touched()).toEqual([]);
		vi.restoreAllMocks();
		expect(pretend.kept.get(REAL)).toBe(before);
		// Her trip's where she left it.
		vi.stubGlobal('location', { ...location, search: '' });
		const real = await open(NOON);
		expect(peek(real)).toMatchObject({ health: 2, killed: 31, opened: ['a/b+c'], fight: { kind: 'stop' } });
	});
	test('a trip from before there was anything to buy or anywhere to explore goes on, and down', async () => {
		await trip();
		const { camp, tools: _, opened: __, ...rest } = JSON.parse(pretend.kept.get(REAL)!) as Save, { risen: ___, taken: ____, owed: _____, ...old } = camp!;
		pretend.kept.set(REAL, JSON.stringify({ ...rest, camp: old }));
		vi.stubGlobal('location', { ...location, search: '' });
		const game = await open(NOON), saved = () => JSON.parse(pretend.kept.get(REAL)!) as Save, free = Object.keys(fightContent.weapons).filter((id) => fightContent.weapons[id]!.wasFree);
		expect(peek(game)).toMatchObject({ killed: 31, health: 2, risen: 0, tools: [], owns: free, fight: { kind: 'stop' } });
		await by(game, 'down'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('beyond');
		game.hush();
		expect(saved()).toMatchObject({ tools: [], tool: null, opened: [], owns: free, purse: { cents: 700 }, camp: { killed: 31 } });
	});
	test('what she\'s bought and what she\'s found are both still hers after a trip down and a reload', async () => {
		const tools = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), owns = ['health', 'dashes'].map((gives) => Object.entries<Upgrade>(fightContent.upgrades).find(([, u]) => gives in u.gives)![0]);
		await trip();
		pretend.kept.set(REAL, JSON.stringify({ ...JSON.parse(pretend.kept.get(REAL)!) as Save, tools, tool: tools[0], owns }));
		vi.stubGlobal('location', { ...location, search: '' });
		for (let i = 0; i < 2; i++) {
			const game = await open(NOON), { full } = peek(game);
			expect(peek(game)).toMatchObject({ owns, tools, tool: tools[0], fight: { kind: 'stop' } });
			expect(full).toBeGreaterThan(5);
			await by(game, 'down'); game.use(); await wait(0.2); still(game); await wait(0.2);
			expect(peek(game)).toMatchObject({ full, fight: { kind: 'beyond' } });
			expect(game.dashes).toEqual({ now: 2, most: 2 });
			await by(game, 'up'); game.use(); await wait(0.2);
			expect([peek(game).fight!.kind, peek(game).full]).toEqual(['stop', full]);
			game.hush();
			expect(JSON.parse(pretend.kept.get(REAL)!)).toMatchObject({ owns, tools, tool: tools[0] });
		}
	});
	test('a door she opens is hers from that moment, and it\'s drawn open', async () => {
		const place = fightContent.beyond[BELOW]!.rooms, [far, way] = Object.entries(place).flatMap(([room, all]) => Object.entries(all).filter(([, d]) => d.to && d.by && fightContent.barriers[d.by]!.door && !d.barred).map(([way]) => [room, way] as const))[0]!;
		const stepped = vi.spyOn((await import('../../src/drawing/scene.ts')).Scene.prototype, 'step'), game = await down(), saved = () => (JSON.parse(pretend.kept.get(TRY)!) as { opened: string[] }).opened, { back, front, top, bottom } = rooms[far]!;
		await walk(game, far);
		Object.assign(peek(game).fight!.player, { x: way === 'back' ? back : front, y: way === 'back' ? top + 16 : bottom - 16 });
		await wait(0.2);
		expect([game.near, saved()]).toEqual(['Open', []]);
		const dressed = vi.spyOn(stepped.mock.contexts.at(-1) as unknown as { dress: (where: { ways?: { way: string; clear: boolean }[] }) => unknown }, 'dress');
		game.use();
		// Before another moment goes by, in case the page is closed.
		expect(saved()).toEqual(peek(game).opened);
		expect(saved()).toHaveLength(1);
		await wait(0.2);
		expect(dressed.mock.lastCall?.[0].ways?.find((w) => w.way === way)?.clear).toBe(true);
		// Going down in that same room doesn't shut it.
		peek(game).health = 0; peek(game).fight!.over = 'down'; peek(game).fight!.ending = 0;
		await until(() => game.screen === 'end', 5);
		expect(saved()).toHaveLength(1);
		expect(peek(await open(NOON)).opened).toEqual(saved());
	});
	test('what she picks up down there is kept as she picks it up, and isn\'t there again', async () => {
		const game = await down(), place = fightContent.beyond[BELOW]!.rooms, room = Object.values(place[peek(game).fight!.room]!).find((d) => d.to && !d.by && rooms[d.to]!.lying?.some((l) => !l.heals))!.to!;
		const saved = () => (JSON.parse(pretend.kept.get(TRY)!) as { camp: { found: unknown[]; taken: string[] } }).camp, lying = (g: Game) => peek(g).fight!.things.filter((t) => Object.values(fightContent.finds).some((f) => f.thing === t.kind));
		await walk(game, room);
		expect([saved().found, lying(game).length]).toEqual([[], 1]);
		Object.assign(peek(game).fight!.player, { x: lying(game)[0]!.x, y: lying(game)[0]!.y });
		await wait(0.2);
		expect(saved().found).toEqual(peek(game).found);
		expect(saved().found).toHaveLength(1);
		expect(game.news).not.toBe('');
		const again = await open(NOON);
		expect(peek(again).found).toEqual(saved().found);
		await by(again, 'down'); again.use(); await wait(0.2); still(again);
		await walk(again, room);
		expect(lying(again)).toEqual([]);
	});
	test('it asks the MBTA no more from down there than from the platform, and not at all with the page away', async () => {
		pretend.feed = live();
		const asks = async (game: Game, seconds: number) => { pretend.asked = []; for (let i = 0; i < seconds; i++) { heal(game); peek(game).fight!.nextWave = 1e6; await wait(1); } return pretend.asked.length; };
		trying();
		const game = await open(EVENING);
		game.test.visit(BELOW, game.test.gifts);
		await wait(1.5);
		const above = await asks(game, 120);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		const under = await asks(game, 120);
		expect(above).toBeGreaterThan(0);
		expect(under).toBeGreaterThan(0);
		expect(under).toBeLessThanOrEqual(above);
		// Twenty a minute is all one address gets, and people share those.
		expect(under / 2).toBeLessThanOrEqual(5);
		pretend.hidden = true;
		expect(await asks(game, 60)).toBe(0);
	});
	test('the sign down there only leaves out that it\'s the timetable when the trains are live', async () => {
		const says = async (game: Game) => { await by(game, 'up'); await wait(1.2); expect(game.trains.board.length).toBeGreaterThan(0); return [game.feed, (await reads('Hud', game)).includes('On the timetable')]; };
		expect(await says(await down())).toEqual(['timetable', true]);
		pretend.feed = live();
		const game = await down(null, EVENING);
		expect(await says(game)).toEqual(['live', false]);
		// The feed stops answering while she's down there.
		pretend.feed = null;
		await until(() => { still(game); return game.feed !== 'live'; }, 600);
		expect(await says(game)).toEqual(['timetable', true]);
	});
	test('the sign stays off in a room that says so, until there\'s nothing left to burn in it', async () => {
		const game = await down(), f = peek(game).fight!, room = game.content.rooms[f.room]!, was = room.unlisted;
		await by(game, 'up');
		await wait(1.2);
		expect(game.trains.board).toHaveLength(3);
		try {
			room.unlisted = true;
			f.nests = 1;
			const nest = spawn({ content: game.content, run: peek(game), fight: f }, Object.values(game.content.rooms).find((r) => r.nests)!.nests!.enemy, 20, f.bottom - 10, { nest: true });
			await wait(1.2);
			expect(game.trains.board).toEqual([]);
			// With it gone there's nothing the sign could be in the way of.
			f.growth = f.growth.filter((e) => e !== nest);
			f.nests = 0;
			await wait(1.2);
			expect(game.trains.board).toHaveLength(3);
		} finally { if (was === undefined) delete room.unlisted; else room.unlisted = was; }
	});
	test('the sign by the stairs has the platform\'s trains, and they\'re the ones she goes back up to', async () => {
		const game = await down();
		expect(peek(game).fight!.kind).toBe('beyond');
		await wait(1.2);
		expect(game.trains.board).toHaveLength(3);
		const [first] = game.trains.board, { trip } = first!;
		expect(await reads('Hud', game)).toContain(first!.to);
		// It isn't in the way anywhere else.
		peek(game).fight!.player.x = 300;
		await wait(0.2);
		expect(game.trains.board).toEqual([]);
		await by(game, 'up');
		expect(game).toMatchObject({ near: 'Go up', safe: false });
		expect(game.trains.board[0]!.trip).toBe(trip);
		const { when } = game.trains.board[0]!;
		game.use();
		await wait(1.2);
		expect(peek(game).fight!.kind).toBe('stop');
		expect(game.trains.board[0]).toMatchObject({ trip });
		expect(Math.abs(parseInt(game.trains.board[0]!.when) - parseInt(when))).toBeLessThan(3);
		expect(game.near).toBe('Go down');
	});
	test('a train going over wakes the room when it\'s really due, and a pause holds that too', async () => {
		const game = await down(), f = peek(game).fight!;
		f.growth = [{ id: 999, kind: 'crawler', nest: false, dead: false, x: 340, y: 160, vx: 0, vy: 0, health: 5, full: 5, face: 1, asleep: true, stun: 0, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 1, second: 1, phase: 0, ax: 0, ay: 0, held: 0 }];
		await wait(1.2);
		game.pause();
		await wait(20 * 60);
		game.resume();
		await wait(1);
		expect(peek(game).fight!.growth[0]!.asleep).toBe(true);
		const soon = () => /^\d sec$/.test(game.trains.board[0]?.when ?? '');
		await until(() => { heal(game); peek(game).fight!.nextWave = 1e6; return soon(); }, 900);
		expect(peek(game).fight!.growth[0]!.asleep).toBe(true);
		await until(() => { heal(game); return !peek(game).fight!.growth[0]?.asleep; }, 12);
	});
	test('leaving the game from down there doesn\'t hold the trains, and a menu only holds one that was due', async () => {
		const seconds = (game: Game) => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : Infinity), game = await down();
		await by(game, 'up');
		const soon = async (s: number) => { await until(() => { still(game); return seconds(game) <= s && seconds(game) > s - 3; }, 1500); return game.trains.board[0]!.trip; };
		const gone = await soon(50);
		pretend.hidden = true; game.seen(); await wait(80); pretend.hidden = false; game.seen(); game.resume(); await wait(1.2);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(gone);
		const held = await soon(40);
		game.pause(); await wait(60); game.resume(); await wait(1.2);
		expect(game.trains.board[0]!.trip).toBe(held);
		// As far off as it was, so there's still time to climb up.
		expect(seconds(game)).toBeGreaterThan(30);
		// Once that one's gone, the rest aren't held as well.
		await until(() => { still(game); return !game.trains.adrift; }, 90);
		expect(game.trains.board.map((r) => r.trip)).not.toContain(held);
	});
	test('two trains due while a menu is up down there both stay as far off as they were', async () => {
		// Two of the real timetable's trains, a minute apart.
		const { line, timetable } = lines.get(LINE)!, due = board(line, timetable, stations.findIndex((x) => x.id === BELOW), Date.parse(NOON), null, 6).map((r) => r.at), pair = due.findIndex((t, i) => due[i + 1]! - t === 6e4 && t !== due[i - 1]);
		expect(pair).toBeGreaterThan(-1);
		const game = await down(null, new Date(due[pair]! - 3e4).toISOString()), off = () => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : NaN);
		await by(game, 'up');
		await until(() => { still(game); return off() <= 20 && off() > 12; }, 30);
		const [first, second] = game.trains.board.map((r) => r.trip);
		game.pause(); await wait(90); game.resume(); await wait(1.2);
		expect(game.trains.board.slice(0, 2).map((r) => r.trip)).toEqual([first, second]);
		await until(() => { still(game); return game.trains.board[0]!.trip !== first; }, 30);
		// Under 55 seconds it counts them.
		await until(() => { still(game); return off() > 0; }, 10);
		expect(game.trains.board[0]!.trip).toBe(second);
		expect(off()).toBeGreaterThan(50);
	});
	test('closing the page down there opens it on the platform, with the door she opened still open', async () => {
		const game = await down(), door = `${BELOW}/a+b`, { room } = peek(game).fight!, [way] = Object.entries(fightContent.beyond[BELOW]!.rooms[room]!).find(([, d]) => d.to && !d.by)!, key = way === 'left' ? 'KeyA' : 'KeyD';
		peek(game).opened.push(door);
		peek(game).health = 3;
		// Going through to the next room keeps the trip as it stands.
		peek(game).fight!.player.x = way === 'left' ? 20 : peek(game).fight!.width - 20;
		game.controls.key(key, true);
		await until(() => peek(game).fight!.room !== room, 5);
		game.controls.key(key, false);
		const { health } = peek(game), saved = JSON.parse(pretend.kept.get(TRY)!);
		expect(saved).toMatchObject({ tools: game.test.gifts, opened: [door], camp: { at: { station: BELOW } } });
		const again = await open(NOON);
		expect(peek(again)).toMatchObject({ health, opened: [door], tools: game.test.gifts, fight: { kind: 'stop' } });
	});
	test('a room that was boarded up: closed in the middle of it, it opens on the platform with its door open, and once it\'s clear it stays clear and its recording has the sign to itself', async () => {
		const [at, place] = Object.entries(fightContent.beyond).find(([, b]) => b.by)!, door = `${at}/in`, { needs } = fightContent.barriers[place.by!]!, part = fightContent.rooms[place.in]!.does!.find((d) => d.do === 'recites')!;
		trying();
		const first = await open(NOON);
		first.test.visit(at, needs);
		await wait(1.5);
		const goIn = async (game: Game) => { await by(game, 'down'); game.use(); await wait(0.3); };
		await goIn(first);
		if (peek(first).fight!.room !== place.in) { await wait(0.5); first.use(); await wait(0.3); }
		expect(peek(first).fight!).toMatchObject({ room: place.in, nests: 3 });
		const game = await open(NOON);
		expect(peek(game)).toMatchObject({ opened: [door], fight: { kind: 'stop' } });
		await goIn(game);
		expect(peek(game).fight!).toMatchObject({ room: place.in, nests: 3 });
		// The way out's an outline in a place of its own while there are nests, and as it always was once there aren't.
		const way = async (game: Game) => { await by(game, 'up'); return [game.near, game.early, / early\b/.test(await page('Hud', game))]; }, up = place.goes?.in ?? 'Go up';
		expect(await way(game)).toEqual([up, true, true]);
		peek(game).fight!.growth = [];
		await until(() => game.screen === 'choose', 6);
		while (game.screen === 'choose') { game.choose(game.offers[0]!); await wait(0.5); }
		const after = await open(NOON);
		await goIn(after);
		expect(peek(after).fight!).toMatchObject({ room: place.in, nests: 0, growth: [] });
		await until(() => after.trains.board.length > 0, 3);
		Object.assign(peek(after).fight!.player, { x: part.at[0], y: part.at[1] });
		await wait(0.2);
		expect(after.near).toBe(part.button);
		after.use();
		await wait(0.3);
		expect(after.aloud).toBe(part.says);
		const hud = await page('Hud', after);
		expect([hud.includes(part.says), hud.includes('On the timetable')]).toEqual([true, false]);
		await until(() => !after.aloud, part.lasts + 1);
		after.use();
		await wait(0.3);
		expect(after.aloud).toBe(part.says);
		// It's stopped by going out.
		expect(await way(after)).toEqual([up, false, false]);
		after.use();
		await wait(0.5);
		expect([peek(after).fight!.kind, after.aloud]).toEqual(['stop', '']);
	});
	test('what\'s in the way says so once, in a few words', async () => {
		const game = await down([]), said = Object.values(fightContent.barriers).map((b) => b.says);
		const [way] = Object.entries(fightContent.beyond[BELOW]!.rooms[peek(game).fight!.room]!).find(([, d]) => d.by && fightContent.barriers[d.by]!.fills)!;
		peek(game).fight!.player.x = way === 'left' ? 90 : peek(game).fight!.width - 90;
		game.controls.key(way === 'left' ? 'KeyA' : 'KeyD', true);
		await until(() => { still(game); return said.includes(game.message); }, 5);
		game.controls.key(way === 'left' ? 'KeyA' : 'KeyD', false);
		await until(() => game.message === '', 4);
	});
	test('the page and the thing for home are down there, and the way down catches the light until there\'s nothing left', async () => {
		const drawn = vi.spyOn((await import('../../src/drawing/scene.ts')).Scene.prototype, 'draw'), glints = () => (drawn.mock.lastCall as unknown as [unknown, unknown, { unread?: boolean }])[2].unread, spots = (does: string) => Object.keys(fightContent.beyond[BELOW]!.rooms).find((r) => rooms[r]!.uses?.some((u) => u.does === does))!;
		const [keep] = Object.entries(fightContent.keeps).find(([, k]) => k.at === BELOW)!, saved = () => JSON.parse(pretend.kept.get(TRY)!) as { read: string[]; camp: { carrying: string[] } };
		trying();
		let game = await open(NOON);
		game.test.visit(BELOW, game.test.gifts);
		await wait(1.5);
		expect(glints()).toBe(true);
		await by(game, 'down'); game.use(); await wait(0.2); still(game);
		await walk(game, spots('read'));
		await by(game, 'read');
		expect([game.near, glints()]).toEqual(['Read', true]);
		game.use();
		expect(game.house.page).toMatchObject({ name: game.test.places.find((p) => p.id === BELOW)!.name, shelved: false });
		expect(saved().read).toEqual([BELOW]);
		game.house.putBack();
		await wait(0.2);
		expect(glints()).toBe(false);
		// Closed there, and opened on the platform: read, but there's still something to find.
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, glints()]).toEqual(['stop', true]);
		await by(game, 'down'); game.use(); await wait(0.2);
		await walk(game, spots('take'));
		await by(game, 'take');
		expect(game.near).toBe('Take home');
		game.use();
		await wait(0.2);
		// A small message, and the game goes on.
		expect(game).toMatchObject({ screen: 'play', got: null, near: '', message: `Got ${fightContent.keeps[keep]!.name}` });
		expect(saved().camp.carrying).toEqual([keep]);
		game = await open(NOON);
		await wait(0.5);
		// All that's left is the weapon in the cabinet.
		expect([peek(game).fight!.kind, peek(game).carrying, glints()]).toEqual(['stop', [keep], true]);
		pretend.kept.set(TRY, JSON.stringify({ ...saved(), owns: Object.keys(fightContent.weapons).filter((id) => fightContent.weapons[id]!.from === BELOW) }));
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).carrying, glints()]).toEqual([[keep], false]);
		// It isn't there twice.
		await by(game, 'down'); game.use(); await wait(0.2);
		await walk(game, spots('take'));
		expect(peek(game).fight!.things.map((t) => t.kind)).not.toContain(fightContent.keeps[keep]!.thing);
		await by(game, 'take');
		expect(game.near).toBe('');
	});
	/** The room beyond a station with a tool in it. */
	const tooled = (id: string) => Object.keys(fightContent.beyond[id]!.rooms).find((r) => rooms[r]!.uses?.some((u) => u.does === 'tool'))!;
	test('the boots are in another station\'s place, then on the workbench at home with the weapons', async () => {
		trying();
		const [boots] = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.gives.boots), { name, from } = fightContent.tools[boots!]!;
		const game = await open(NOON);
		const get = async () => {
			game.test.visit(from!, []);
			await wait(1.5);
			await by(game, 'down'); game.use(); await wait(0.2);
			await walk(game, tooled(from!));
			await by(game, 'tool');
			expect(game.near).toBe('Pick up');
			game.use();
			await wait(0.3);
			expect(game).toMatchObject({ screen: 'got', got: { name }, near: '' });
			game.resume();
		};
		await get();
		// They're on her feet, and not hers till the nests on the way back are gone. Giving up before that leaves them there, and it says so.
		expect([peek(game).tools, game.lent?.tool, JSON.parse(pretend.kept.get(TRY)!).tools]).toEqual([[boots], boots, []]);
		game.pause(); game.giveUp();
		expect(JSON.parse(pretend.kept.get(TRY)!)).toMatchObject({ tools: [], tool: null, camp: null });
		const still = `The ${name.toLowerCase()} are still at ${stations.find((s) => s.id === from)!.name}.`;
		expect(game.ended).toMatchObject({ still, kept: [] });
		expect(await reads('Between', game)).toContain(still);
		game.settled = true; game.quit();
		await wait(0.6);
		await get();
		peek(game).opened.push(from!);
		await wait(0.2);
		expect([game.message, game.lent]).toEqual([`The ${name.toLowerCase()} are yours`, null]);
		expect(JSON.parse(pretend.kept.get(TRY)!)).toMatchObject({ tools: [boots], tool: boots });
		// Giving up straight after doesn't cost them.
		game.pause(); game.giveUp();
		expect(JSON.parse(pretend.kept.get(TRY)!)).toMatchObject({ tools: [boots], tool: boots, camp: null });
		expect(game.ended).toMatchObject({ still: '', kept: [`the ${name.toLowerCase()}`] });
		game.settled = true; game.quit();
		await wait(0.6);
		// Nothing's been put up at home yet, and with a tool to choose she can put the bench up right away.
		const bench = pieces(fightContent).find((b) => b.id === rooms[peek(game).fight!.room]!.uses!.find((u) => u.does === 'weapons')!.up)!;
		Object.assign(peek(game).fight!.player, { x: bench.x, y: bench.y });
		await wait(0.2);
		expect([game.near, game.plan]).toEqual(['Build', { id: bench.id, name: bench.name, cost: '', wants: '', ready: true }]);
		game.use();
		// It's written down before the first blow.
		expect(JSON.parse(pretend.kept.get(TRY)!).built).toEqual([bench.id]);
		expect(peek(game).built).toEqual([]);
		await wait(1.6);
		expect([peek(game).built, game.near, game.plan]).toEqual([[bench.id], 'Workbench', null]);
		await by(game, 'weapons');
		game.use();
		expect(await page('Between', game)).toMatch(new RegExp(`aria-pressed="true"(?:(?!</button>)[\\s\\S])*?<h3[^>]*>${name}`));
	});

	test('closing the page in the middle of the flood leaves her at that station with the boots back in the shed, and once they\'re hers there\'s a way through', async () => {
		await trip();
		const [boots, { from }] = Object.entries(fightContent.tools).find(([, t]) => t.gives.boots)!, kind = fightContent.tools[boots]!.thing!;
		vi.stubGlobal('location', { ...location, search: '' });
		const had = saved(), room = tooled(from!), inside = fightContent.beyond[from!]!.in;
		pretend.kept.set(REAL, JSON.stringify({ ...had, tools: [], tool: null, camp: { ...had.camp!, at: { ...had.camp!.at, station: from! }, been: [...new Set([...had.camp!.been, from!])] }, lit: [...new Set([...had.lit, from!])] }));
		const kinds = (game: Game) => peek(game).fight!.things.map((t) => t.kind);
		let game = await open(NOON);
		await wait(0.5);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect([peek(game).fight!.room, turned({ content: fightContent, run: peek(game) })]).toEqual([inside, false]);
		await walk(game, room);
		expect(kinds(game)).toContain(kind);
		const wears = async () => { await by(game, 'tool'); game.use(); await wait(0.3); game.resume(); await until(() => safe(game) && turned({ content: fightContent, run: peek(game) }), 4); await wait(0.5); };
		await wears();
		expect(saved().tools).toEqual([]);
		// Closed, and opened again.
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, peek(game).at.station, peek(game).tools]).toEqual(['stop', from, []]);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect(turned({ content: fightContent, run: peek(game) })).toBe(false);
		await walk(game, room);
		expect(kinds(game)).toContain(kind);
		await wears();
		// This time she's won them first.
		peek(game).opened.push(from!);
		await wait(0.2);
		expect(saved().tools).toEqual([boots]);
		game = await open(NOON);
		await wait(0.5);
		expect([peek(game).fight!.kind, peek(game).at.station, peek(game).tools]).toEqual(['stop', from, [boots]]);
		await by(game, 'down'); game.use(); await wait(0.2);
		expect([peek(game).fight!.room, turned({ content: fightContent, run: peek(game) })]).toEqual([inside, true]);
		await walk(game, room);
		expect(kinds(game)).not.toContain(kind);
		await by(game, 'tool');
		expect(game.near).toBe('');
		await walk(game, inside);
		await by(game, 'up'); game.use(); await wait(0.2);
		expect(peek(game).fight!.kind).toBe('stop');
	});

	/** Every tool there is, on a platform and in a place below one, and the way in to that place. */
	const TOOLS = Object.keys(fightContent.tools).flatMap((id) => [[id, 'on a platform'], [id, 'below one']] as const), LOOK = Object.values(fightContent.tools).find((t) => t.thing)!.thing!, IN = fightContent.beyond[BELOW]!.in;
	/** A station with something for home, and no platform of its own. What there is to explore there gets taken away, and then it's all on the platform. */
	const { at: ABOVE, thing: SPARE } = Object.values(fightContent.keeps).find((k) => k.at !== HOME && !k.hidden && !Object.values(fightContent.rooms).some((r) => r.at === k.at) && stations.some((s) => s.id === k.at))! as { at: string; thing: string };
	/** Leaves one tool at a station, and no others anywhere. One that hasn't been drawn yet gets a copy of another's drawing. */
	const leave = (c: FightContent, art: Art, id: string, from: string) => {
		const thing = c.tools[id]!.thing ?? `any-${id}`;
		for (const t of Object.values(c.tools)) delete t.from;
		Object.assign(c.tools[id]!, { from, thing });
		c.things[thing] ??= c.things[LOOK]!;
		art.things[thing] ??= art.things[LOOK]!;
		if (from === ABOVE) delete c.beyond[from];
		if (!c.beyond[from]) return;
		for (const r of Object.keys(c.beyond[from].rooms)) c.rooms[r]!.uses = c.rooms[r]!.uses?.filter((u) => u.does !== 'tool');
		c.rooms[IN]!.uses!.push({ does: 'tool', x: 200, y: 120, reach: 24 });
	};
	const near = ({ player, room }: Fight, c: FightContent) => { const { x, y } = c.rooms[room]!.uses!.find((u) => u.does === 'tool')!; Object.assign(player, { x, y: y + 8 }); };
	/** Right by a tool. */
	const beside = async (id = TOOLS[0]![0], where: (typeof TOOLS)[number][1] = 'on a platform', when = NOON) => {
		trying();
		const from = where === 'below one' ? BELOW : ABOVE;
		leave((await import('../../src/content/index.ts')).fightContent, (await import('../../src/art/index.ts')).art, id, from);
		const game = await open(when);
		game.test.visit(from, []);
		await wait(3);
		if (from === BELOW) { await by(game, 'down'); game.use(); await wait(0.2); still(game); }
		near(peek(game).fight!, game.content);
		await wait(0.2);
		expect(game.near).toBe('Pick up');
		return game;
	};
	/** What the picture was last asked for. */
	type Shown = { holds?: string | null; still?: boolean; train: { open: boolean } | null };
	const watching = async () => { const draw = vi.spyOn((await import('../../src/drawing/scene.ts')).Scene.prototype, 'draw'); return () => draw.mock.lastCall![2] as unknown as Shown; };
	test.each(TOOLS)('picking up the %s %s stops the game while she holds them up, with their name, their line and one button', async (id, where) => {
		const shown = await watching(), game = await beside(id, where), { name, text, thing } = game.content.tools[id]!;
		expect(shown().holds).toBeNull();
		game.use();
		const before = peek(game).fight!.time;
		await wait(0.1);
		// A tap that was meant for the fight does nothing.
		expect([game.settled, shown().holds]).toEqual([false, thing]);
		await wait(5);
		expect([game.screen, game.settled, peek(game).fight!.time, shown().still]).toEqual(['got', true, before, true]);
		expect((await reads('Got', game)).trim()).toBe(`${name} ${text} Carry on`);
		expect((await page('Got', game)).match(/<button/g)).toHaveLength(1);
		game.resume();
		await wait(0.5);
		expect([game.screen, shown().holds, game.message]).toEqual(['play', null, '']);
		expect(peek(game).fight!.time).toBeGreaterThan(before);
		expect(peek(game)).toMatchObject({ tools: [id], tool: id });
	});
	test('its words go on the side of her with more room', async () => {
		for (const left of [false, true]) {
			const game = await beside(), f = peek(game).fight!, x = left ? f.width - 40 : 40;
			game.content.rooms[f.room]!.uses!.find((u) => u.does === 'tool')!.x = x;
			f.player.x = x;
			await wait(0.2);
			game.use();
			expect(game.got).toMatchObject({ left });
		}
	});
	test('in a fight, nothing hits her while she holds it up or for half a second after', async () => {
		const game = await beside(undefined, 'below one'), f = peek(game).fight!, full = peek(game).health, crawler = { kind: 'crawler', nest: false, dead: false, vx: 0, vy: 0, health: 99, full: 99, face: 1, asleep: true, stun: 0, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 0, phase: 0, ax: 0, ay: 0 };
		f.player.safe = 0;
		f.growth = [-4, 4].map((x, i) => ({ ...crawler, id: 900 + i, x: f.player.x + x, y: f.player.y + 1 })) as unknown as typeof f.growth;
		game.use();
		expect([game.screen, f.growth.map((e) => e.asleep)]).toEqual(['got', [false, false]]);
		await wait(30);
		expect(peek(game).health).toBe(full);
		game.resume();
		await wait(0.55);
		expect(peek(game).health).toBe(full);
		await wait(2);
		expect(peek(game).health).toBeLessThan(full);
	});
	test('a train that was due while she held it up comes in after', async () => {
		const shown = await watching(), game = await beside();
		await until(() => { near(peek(game).fight!, game.content); return /^[12]\d sec$/.test(game.trains.board[0]!.when); }, 900);
		const { trip } = game.trains.board[0]!;
		expect(shown().train).toBeNull();
		game.use();
		await wait(100);
		expect([game.screen, shown().train, game.trains.board[0]!.trip]).toEqual(['got', null, trip]);
		game.resume();
		// There can be one in the other way before it.
		await until(() => !!game.trains.board.find((r) => r.trip === trip)?.here, 40);
	});
	test('below a station, it\'s as far off after she\'s held it up as it was before', async () => {
		const game = await beside(undefined, 'below one'), seconds = () => (/^\d+ sec$/.test(game.trains.board[0]?.when ?? '') ? parseInt(game.trains.board[0]!.when) : NaN);
		await by(game, 'up');
		await until(() => { still(game); return seconds() <= 40 && seconds() > 37; }, 1500);
		const { trip } = game.trains.board[0]!;
		near(peek(game).fight!, game.content);
		await wait(0.1);
		game.use();
		await wait(100);
		expect(game.screen).toBe('got');
		game.resume();
		await by(game, 'up');
		await wait(1.2);
		expect(game.trains.board[0]!.trip).toBe(trip);
		expect(seconds()).toBeGreaterThan(30);
	});
	test('any tool, on any line, lies in the same case and is held up the same way', async () => {
		const { Scene } = await import('../../src/drawing/scene.ts'), { Sprites } = await import('../../src/drawing/sprites.ts'), { art } = await import('../../src/art/index.ts'), cased = vi.spyOn(Sprites.prototype, 'cased'), drawn = vi.spyOn(Sprites.prototype, 'still'), of = (thing: string) => drawn.mock.calls.filter(([, id]) => id === thing).length;
		for (const folder of lines.values()) for (const [id, where] of TOOLS) {
			const c = structuredClone(fightContent), { line } = folder, ids = line.stations.map((s) => s.id), here = ids.find((s) => s !== HOME && !Object.values(c.rooms).some((r) => r.at === s))!, on = `${id} ${where}, ${line.id}`;
			delete c.beyond[here];
			if (where === 'below one') c.beyond[here] = c.beyond[BELOW]!;
			leave(c, art, id, here);
			const camp = { version: 2, seed: 3, ids: 1, weapon: 'rivet-gun', powers: {}, health: 5, full: 5, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: 1, log: {}, at: { line: line.id, station: here, platform: 'both' }, home: ids.find((s) => s !== here), been: [here], cleared: [] };
			const s = Shift.wake(c, camp as never, { kind: 'day', lines: { [line.id]: rails(folder) }, lit: [here], tools: [], tool: null })!, f = () => s.run.fight!, scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, c), { thing } = c.tools[id]!;
			const draw = (holds: string | null = null) => { cased.mockClear(); drawn.mockClear(); scene.draw(s.run, { name: '', color: '#000' }, { train: null, exits: { down: false, up: false }, name: () => '', stick: null, holds }); return [cased.mock.calls.length, of(thing!)]; };
			scene.resize(1136, 520);
			if (where === 'below one') { const stairs = c.rooms[f().room]!.uses!.find((u) => u.does === 'down')!; Object.assign(f().player, { x: stairs.x, y: stairs.y + 8 }); s.goDown(); }
			near(f(), c);
			expect([f().kind, s.near?.does, draw()], on).toEqual([where === 'below one' ? 'beyond' : 'stop', 'tool', [1, 0]]);
			expect(cased.mock.calls[0]![0], on).toBe(thing);
			expect([s.takeTool(), draw(thing), draw()], on).toEqual([id, [0, 1], [0, 0]]);
		}
	});
	test('a tool lies in its case, with the lamp steady for anybody who\'s asked for less movement', async () => {
		const { Scene } = await import('../../src/drawing/scene.ts'), { art } = await import('../../src/art/index.ts'), cased = vi.spyOn((await import('../../src/drawing/sprites.ts')).Sprites.prototype, 'cased'), drawn = vi.spyOn((await import('../../src/drawing/sprites.ts')).Sprites.prototype, 'still'), game = await beside(), run = peek(game), { thing } = game.content.tools[TOOLS[0]![0]]!;
		expect(new Set(cased.mock.calls.map(String))).toEqual(new Set([`${thing},true,plain`]));
		cased.mockClear();
		const scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, game.content), here = { name: '', color: '#000' };
		scene.resize(1136, 520);
		drawn.mockClear();
		for (let t = 0; t < 1.4; t += 0.1) { run.fight!.time = t; scene.draw(run, here, { train: null, exits: { down: false, up: false }, name: () => '', stick: null }); }
		expect(cased.mock.calls.map(([, lit]) => lit).filter((lit, i, all) => lit !== all[i - 1])).toEqual([true, false, true, false]);
		// It's never out of it, and what's for home is never in one.
		expect(drawn.mock.calls.map(([, id]) => id)).not.toContain(thing);
		expect(drawn.mock.calls.map(([, id]) => id)).toContain(SPARE);
	});
});

describe('a station whose nests are in a room of their own', () => {
	/** Puts her by the way in or out. */
	const stand = async (game: Game, does: 'up' | 'down') => { const { room, player } = peek(game).fight!, { x, y } = game.content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x, y: does === 'down' ? y + 16 : y - 10, safe: 9 }); if (does === 'up') settle(game); await wait(0.1); };
	const REAL = 'minor-delays.save', trying = (search = '?test') => vi.stubGlobal('location', { ...location, search }), OWN = stations.filter((s) => fightContent.beyond[s.id]?.lights && !fightContent.beyond[s.id]!.hidden);
	test('a station with a fight of its own on the platform is on the test page too', async () => {
		trying();
		const game = await open(NOON), own = stations.filter(({ id }) => Object.values(fightContent.rooms).some((r) => r.kind === 'station' && r.at === id)), text = await reads('WallMap', game);
		expect(own.length).toBeGreaterThan(0);
		for (const { id, name } of own) {
			expect(text).toContain(`${name} Fight`);
			game.test.visit(id, [], false, 0, true);
			await wait(0.5);
			const { at, fight } = peek(game);
			expect([at.station, fight!.kind, fightContent.rooms[fight!.room]!.at, fight!.nests > 0]).toEqual([id, 'station', id, true]);
			game.test.visit(id, []);
			await wait(0.5);
			expect([game.screen, peek(game).at.station, peek(game).fight!.kind, fightContent.rooms[peek(game).fight!.room]!.at]).toEqual(['play', id, 'stop', id]);
		}
	});
	test('she gets off in the dark, burns them out in there, and the lights come on all over, without leaving the room', async () => {
		trying('');
		await open(NOON);
		const before = pretend.kept.get(REAL);
		trying();
		const game = await open(NOON), text = await reads('WallMap', game);
		expect(OWN.length).toBeGreaterThan(0);
		for (const { id, name } of OWN) {
			expect(text).toContain(`${name} Fight`);
			game.test.visit(id, [], false, 0, true);
			await wait(0.5);
			expect(game.screen).toBe('play');
			const { at, fight } = peek(game), down = 'down', up = 'up';
			expect([at.station, fight!.kind, fight!.nests, game.title, game.near]).toEqual([id, 'station', 0, '', '']);
			const { goes, in: room } = game.content.beyond[id]!;
			// Not while there's anything on the platform, and it says so.
			await until(() => { heal(game); const { player } = peek(game).fight!; Object.assign(player, { safe: 9 }); return !game.message; }, 5);
			await stand(game, down);
			expect([game.near, game.message]).toEqual(['', 'Clear the platform']);
			for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
			await until(() => { heal(game); return !peek(game).fight!.growth.length && !peek(game).fight!.coming.length; }, 5);
			// In by the only way on, and the nests are there.
			await stand(game, down);
			expect(game.near).toBe(goes!.in);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.room, peek(game).fight!.does.length > 0, game.title, game.trains.board]).toEqual([room, true, 'Nests', []]);
			// Out again in the middle of it, and back. One nest's gone by then, and it still says so.
			const { nests } = peek(game).fight!;
			Object.assign(peek(game).fight!.growth.find((e) => e.nest)!, { health: 0.01, rust: 1, rusting: 1 });
			await until(() => { heal(game); return game.progress < 1; }, 3);
			await stand(game, up);
			expect(game.near).toBe(goes!.out);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.kind, peek(game).fight!.nests, game.title]).toEqual(['station', 0, '']);
			await stand(game, down);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.nests, game.progress]).toEqual([nests, Math.round(200 * (nests - 1) / nests) / 200]);
			for (const e of peek(game).fight!.growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
			// The lights, the card that says so, and the board for the trains, all without leaving the room.
			// The bar goes with the last of them, and doesn't wait there empty.
			await until(() => { heal(game); return game.progress === 0; }, 3);
			expect([game.screen, game.title]).toEqual(['play', '']);
			await until(() => { heal(game); return game.screen === 'lit'; }, 8);
			expect(game.here).toBe(name);
			game.resume();
			await until(() => game.trains.board.length > 0, 5);
			expect([peek(game).fight!.room, peek(game).lit.includes(id), game.title]).toEqual([room, true, '']);
			await stand(game, up);
			game.use();
			await wait(0.3);
			expect([peek(game).fight!.kind, game.screen]).toEqual(['stop', 'play']);
			expect(game.trains.board.length).toBeGreaterThan(0);
		}
		expect(pretend.kept.get(REAL)).toBe(before);
	});
});
