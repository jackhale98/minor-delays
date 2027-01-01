import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fightContent, home, lines } from '../src/content/index.ts';
import type { Scene } from '../src/music/conductor.ts';
import type { Game } from '../src/play/game.svelte.ts';
import { ahead, type Going, moment } from '../src/play/music.ts';
import { PlatformTrains } from '../src/play/platform.ts';
import type { BoardRow } from '../src/trains/types.ts';
import { Phone } from './phone.ts';

// What the music is told as the real game goes on, and when there's any sound at all. The band is a pretend one that writes down what it hears.

const NOON = '2026-12-29T17:00:00Z', EVENING = '2026-12-30T02:00:00Z', NIGHT = '2026-12-29T08:30:00Z', stations = lines.get(home.line)!.line.stations;
let heard: Scene[], tuned: (string | undefined)[], room: number[], left: (number | undefined)[], loaded: number, hidden: boolean, kept: Map<string, string>;

const canvas = () => ({ width: 0, height: 0, toDataURL: () => '', getContext: () => new Proxy({}, { get: (_, name) => (/Gradient/.test(String(name)) ? () => ({ addColorStop() {} }) : /ImageData/.test(String(name)) ? (...a: number[]) => ({ data: new Uint8ClampedArray((a.at(-2) || 1) * (a.at(-1) || 1) * 4) }) : () => {}), set: () => true }) });
beforeEach(() => {
	heard = []; tuned = []; room = []; left = []; Phone.made = []; Phone.breaks = null; loaded = 0; hidden = false; kept = new Map([['minor-delays.save', JSON.stringify({ version: 2, lit: [home.station] })]]);
	vi.resetModules();
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
	let random = 7919;
	vi.spyOn(Math, 'random').mockImplementation(() => (random = (random * 16807) % 2147483647) / 2147483647);
	vi.stubGlobal('AudioContext', Phone);
	vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
	vi.stubGlobal('document', { querySelector: () => null, createElement: canvas, get hidden() { return hidden; } });
	vi.stubGlobal('navigator', { getGamepads: () => [] });
	vi.stubGlobal('matchMedia', () => ({ matches: false }));
	vi.stubGlobal('devicePixelRatio', 2);
	// A page that's out of sight isn't drawn.
	const frame = (go: (t: number) => void): unknown => setTimeout(() => (hidden ? frame(go) : go(Date.now())), 50);
	vi.stubGlobal('requestAnimationFrame', frame);
	vi.stubGlobal('cancelAnimationFrame', clearTimeout);
	vi.stubGlobal('fetch', async () => { throw new Error('No network here'); });
	vi.doMock('../src/play/band.ts', () => ({ Band: class { constructor() { loaded++; } play(_: unknown, __: unknown, s: Scene, tune?: string) { heard.push(s); tuned.push(tune); } makeRoom(s: number, to?: number) { room.push(s); left.push(to); } } }));
});
afterEach(() => { close(); close = () => {}; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.doUnmock('../src/play/band.ts'); });

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3), now = () => heard.at(-1)!;
let close = () => {};
async function open(at = NOON): Promise<Game> {
	close();
	vi.setSystemTime(new Date(at));
	const game = new (await import('../src/play/game.svelte.ts')).Game();
	close = game.start(canvas() as unknown as HTMLCanvasElement, true);
	game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
	await wait(2);
	await vi.dynamicImportSettled();
	return game;
}
const heal = (game: Game) => { if (game.run) game.run.health = game.run.full; };
const until = async (game: Game, what: () => boolean, seconds = 400) => { for (let t = 0; t < seconds && !what(); t += 0.25) { heal(game); if (game.screen === 'choose') { game.settled = true; game.choose(game.offers[0]!); } await wait(0.25); } expect(what()).toBe(true); };
/** The key that walks her onto the train whose cars are on the sign. */
const onto = (game: Game) => (game.trains.board.find((r) => r.trip === game.trains.beside)?.right ? 'KeyS' : 'KeyW');
async function board(game: Game): Promise<void> {
	await until(game, () => game.message.endsWith(' train'));
	const { player, room } = game.run!.fight!;
	player.x = game.content.rooms[room]!.doors![0]!;
	const key = onto(game);
	game.controls.key(key, true);
	await until(game, () => game.title.startsWith('Next stop'), 15);
	game.controls.key(key, false);
}

describe('when there\'s sound', () => {
	test('it\'s silent until the first touch, and the band comes after the page', async () => {
		vi.setSystemTime(new Date(NOON));
		const game = new (await import('../src/play/game.svelte.ts')).Game();
		game.start(canvas() as unknown as HTMLCanvasElement, true);
		await wait(1);
		expect([loaded, Phone.made.length]).toEqual([0, 0]);
		await wait(1);
		await vi.dynamicImportSettled();
		await wait(5);
		expect([loaded, Phone.made.length, heard.length]).toEqual([1, 0, 0]);
		game.touched();
		await wait(0.5);
		expect([Phone.made.length, Phone.made[0]!.state, now().where]).toEqual([1, 'running', 'home']);
	});
	test('with the sound off nothing is fetched or started, until it\'s switched on', async () => {
		const first = await open();
		first.hush();
		loaded = 0;
		const game = await open();
		expect(game.save.quiet).toBe(true);
		game.touched();
		await wait(5);
		expect([loaded, Phone.made.length, heard.length]).toEqual([0, 0, 0]);
		game.pause(); game.touched(); game.hush();
		await vi.dynamicImportSettled();
		expect([loaded, Phone.made.length]).toEqual([1, 0]);
		game.touched(); game.resume();
		await wait(0.5);
		expect([Phone.made[0]!.state, heard.length > 0]).toEqual(['running', true]);
	});
	test('a pause, switching it off or hiding the page puts it to sleep, and it goes on from where it was', async () => {
		const game = await open(), rest = async (stop: () => void, go: () => void) => {
			stop();
			await wait(0.2);
			const phone = Phone.made[0]!, at = phone.currentTime, was = heard.length;
			expect(phone.state).toBe('suspended');
			await wait(30);
			expect([phone.currentTime, heard.length]).toEqual([at, was]);
			go();
			await wait(0.3);
			expect([phone.state, heard.length > was]).toEqual(['running', true]);
		};
		game.touched();
		await wait(0.5);
		await rest(() => game.pause(), () => game.resume());
		await rest(() => { game.pause(); game.hush(); }, () => { game.hush(); game.resume(); });
		await rest(() => { hidden = true; game.seen(); }, () => { hidden = false; game.seen(); game.resume(); });
		// With a menu up there's no pause to come back from, so it's the page being seen again that does it.
		game.near = 'Map';
		await rest(() => { game.screen = 'map'; hidden = true; game.seen(); }, () => { hidden = false; game.seen(); game.touched(); game.resume(); });
	});
	test('any touch gets it going again after a call, even if the phone says it never stopped', async () => {
		const game = await open();
		game.touched();
		await wait(1);
		const phone = Phone.made[0]!;
		phone.call();
		await wait(5);
		game.touched();
		expect(phone.state).toBe('running');
		await wait(1);
		phone.stuck = true;
		const at = phone.currentTime;
		await wait(1);
		game.touched();
		await wait(1);
		game.touched();
		await wait(1);
		expect([Phone.made.length, phone.currentTime > at]).toEqual([1, true]);
	});
	test('a device with no sound still plays the game', async () => {
		vi.stubGlobal('AudioContext', undefined);
		const game = await open();
		game.touched();
		await wait(2);
		expect([game.screen, heard.length]).toEqual(['play', 0]);
	});
});

describe('when the sound goes wrong', () => {
	/** With the real band, and something that breaks. */
	async function broken(what: string): Promise<Game> {
		vi.doUnmock('../src/play/band.ts');
		Phone.breaks = what;
		const game = await open();
		game.touched();
		await wait(4);
		return game;
	}
	/** Whether the game's clock is keeping up with the real one. */
	const goes = async (game: Game) => { const { time } = game.run!.fight!; await wait(3); expect(game.run!.fight!.time - time).toBeCloseTo(3, 0); };
	test('without anything wrong, the real band plays to the real game', async () => {
		const game = await broken('nothing'), [phone] = Phone.made;
		await goes(game);
		expect(phone!.notes.length).toBeGreaterThan(10);
		expect(phone!.notes.every((n) => n.heard && n.loudest > 0.05)).toBe(true);
	});
	test('in the band, it\'s the end of the music, and everything else goes on', async () => {
		for (const what of ['createConvolver', 'createBufferSource']) {
			const game = await broken(what), phone = Phone.made.at(-1)!;
			await goes(game);
			await board(game);
			await goes(game);
			expect([phone.broke, phone.notes.length, phone.beeps > 0], what).toEqual([1, 0, true]);
		}
	});
	test('in the way out to the speaker, there\'s no sound, and it isn\'t tried over and over', async () => {
		const game = await broken('createDynamicsCompressor');
		for (let i = 0; i < 5; i++) game.touched();
		await board(game);
		await goes(game);
		expect(Phone.made.map((p) => [p.broke, p.beeps, p.state])).toEqual([[1, 0, 'closed']]);
	});
	test('in every note, the game\'s own as well, it still goes on', async () => {
		const game = await broken('start');
		expect(Phone.made[0]!.broke).toBe(1);
		await board(game);
		await goes(game);
		expect(Phone.made[0]!.broke).toBeGreaterThan(1);
	});
	test('a band that got lost on the way is sent for again at the next screen or stop, and not in between', async () => {
		let sent = 0, signal = false;
		vi.doMock('../src/play/band.ts', () => { sent++; if (!signal) throw new Error('Failed to fetch'); return { Band: class { play(_: unknown, __: unknown, s: Scene, tune?: string) { heard.push(s); tuned.push(tune); } makeRoom() {} } }; });
		const game = await open(), arrives = async () => { await vi.dynamicImportSettled(); await wait(1); };
		game.touched();
		await wait(20);
		for (let i = 0; i < 5; i++) game.touched();
		await arrives();
		expect(sent).toBe(1);
		game.hush(); game.house.browse(); await arrives();
		expect(sent).toBe(1);
		game.hush(); await arrives();
		expect([sent, heard.length]).toEqual([2, 0]);
		game.resume(); game.house.browse(); await arrives();
		expect([sent, heard.length]).toEqual([3, 0]);
		game.resume(); await arrives();
		signal = true;
		await board(game); await arrives();
		expect([sent, now().where]).toEqual([4, 'ride']);
		game.pause(); await arrives();
		expect(sent).toBe(4);
	});
});

describe('what the music follows', () => {
	test('home, the real train, the ride, and home again after going down', async () => {
		const game = await open();
		game.touched();
		await wait(1);
		expect(now()).toMatchObject({ where: 'home', level: 0, stations: stations.length });
		expect(now().trains.length).toBeGreaterThan(2);
		// The platform's tune comes up in time for the doors, and they open when it was told they would.
		await until(game, () => now().where === 'platform');
		const lands = now().lands!, phone = Phone.made[0]!;
		expect(lands - phone.currentTime).toBeGreaterThan(8);
		await until(game, () => game.message.endsWith(' train'), 30);
		expect(Math.abs(phone.currentTime - lands)).toBeLessThan(0.6);
		await board(game);
		await wait(0.3);
		const { fight } = game.run!;
		expect(now()).toMatchObject({ where: 'ride', homeward: false });
		expect(now().lands! - phone.currentTime).toBeCloseTo(fight!.left, 0);
		expect(now().late).toBe(['quiet', 'busy', 'packed'].indexOf(game.run!.train!.load));
		game.run!.health = 0.01; fight!.over = 'down'; fight!.ending = 0.5;
		await wait(0.2);
		expect(now().where).toBe('down');
		await wait(1);
		expect([game.screen, now().where]).toEqual(['end', 'down']);
		game.begin();
		await wait(0.3);
		expect(now().where).toBe('home');
	});
	test('it makes room for every warning of the brakes', async () => {
		const game = await open();
		game.touched();
		await wait(0.5);
		await board(game);
		for (let i = 1; i < 4; i++) {
			game.run!.fight!.braking = 0;
			game.run!.fight!.jolt = game.run!.fight!.time;
			await until(game, () => room.length >= i, 60);
		}
		expect(room.every((s) => s > 1.6)).toBe(true);
		expect(left.every((to) => to === undefined)).toBe(true);
	});
	describe('past stations that are lit', () => {
		const at = stations.findIndex((s) => s.id === home.station), quiet = fightContent.shifts.loads.quiet!.name;
		/** Three lit stations ahead, and a quiet car to walk onto. */
		async function sit(): Promise<Game> {
			kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: stations.slice(at, at + 4).map((s) => s.id), weapon: '', seen: [], quiet: false, skips: 0 }));
			const game = await open(EVENING);
			game.touched();
			const { player, room, bottom } = game.run!.fight!, says = [`${stations.at(-1)!.name} train`, 'Trains both ways'];
			// On the side they come in at, or the cars she's shown could be the other train's.
			player.y = bottom - 8;
			await until(game, () => says.includes(game.message) && game.trains.board.some((r) => r.right && r.trip === game.trains.beside) && game.trains.cars.some((c) => c.load === quiet), 1800);
			player.x = game.content.rooms[room]!.doors![game.trains.cars.findIndex((c) => c.load === quiet)]!;
			const key = onto(game);
			game.controls.key(key, true);
			await until(game, () => game.run!.fight!.kind === 'car', 30);
			game.controls.key(key, false);
			await wait(0.2);
			expect(game.run!.fight!.calm).toBe(true);
			return game;
		}
		const clock = () => Phone.made.at(-1)!.currentTime;
		test('it rests, and starts on the dark when the lights stop', async () => {
			const game = await sit(), { fight } = game.run!, lands = now().lands!, levels = new Set<number>();
			expect(now()).toMatchObject({ where: 'sit', level: 0, late: 0, stops: false, every: fight!.length / 3 });
			while (game.screen === 'play') { levels.add(now().level); expect(now().where).toBe('sit'); await wait(0.05); }
			expect(Math.abs(clock() - lands)).toBeLessThan(0.15);
			expect([...levels].slice(0, 3)).toEqual([0, 20, 40]);
			// She can take as long as she likes to choose.
			await wait(20);
			expect(now()).toMatchObject({ where: 'sit', level: 60 });
			expect(now().lands).toBeUndefined();
			while (game.screen === 'choose') { game.settled = true; game.choose(game.offers[0]!); }
			await wait(0.2);
			expect(game.safe).toBe(false);
			expect(now().where).toBe('ride');
			expect(now().lands! - clock()).toBeCloseTo(game.run!.fight!.left, 0);
		});
		test('asked to stop, it\'s told right away where that is', async () => {
			for (const after of [0.1, 3, 6.6, 9.4]) {
				const game = await sit(), was = now().lands!, { every } = now();
				await wait(after);
				expect(game.near).toBe('Request stop');
				const { beeps } = Phone.made.at(-1)!;
				game.use();
				expect(Phone.made.at(-1)!.beeps).toBeGreaterThan(beeps);
				await wait(0.15);
				const { lands, stops } = now();
				expect(stops).toBe(true);
				expect(((was - lands!) / every! + 0.01) % 1, `${after}`).toBeLessThan(0.03);
				await until(game, () => game.run!.fight!.kind === 'stop' || game.screen !== 'play', 10);
				expect(Math.abs(clock() - lands!), `${after}`).toBeLessThan(0.3);
				await until(game, () => game.run!.fight!.kind === 'stop', 10);
				await wait(0.2);
				expect(now().where).toBe('lit');
			}
		});
	});
	test('whatever she opens at home, it plays on without the train, and is back with it after', async () => {
		const game = await open(), id = home.station;
		game.touched();
		await wait(1);
		const opens: [string, () => void, () => void][] = [
			['read', () => game.house.open(id), () => game.house.putBack()],
			['books', () => game.house.browse(), () => game.resume()],
			['read', () => { game.house.browse(); game.house.open(id); }, () => { game.house.putBack(); game.resume(); }],
			['map', () => { game.near = 'Map'; game.screen = 'map'; }, () => { game.settled = true; game.stepBack(); }],
			['version', () => { game.screen = 'version'; }, () => game.downloads.later()]
		];
		for (const [screen, up, back] of opens) {
			await until(game, () => now().where === 'platform' && now().lands! - Phone.made[0]!.currentTime > 12);
			up();
			expect(game.screen).toBe(screen);
			const was = heard.length;
			await wait(2);
			expect([Phone.made[0]!.state, heard.length > was + 10, now().where, now().lands]).toEqual(['running', true, 'home', undefined]);
			// Out of sight, or held upright, there's nothing to play to.
			for (const [away, here] of [[() => { hidden = true; game.seen(); }, () => { hidden = false; game.seen(); }], [() => game.hold(true), () => game.hold(false)]] as const) {
				away();
				await wait(0.5);
				expect([game.screen, Phone.made[0]!.state]).toEqual([screen, 'suspended']);
				here();
				await wait(0.5);
				expect([game.screen, Phone.made[0]!.state]).toEqual([screen, 'running']);
			}
			back();
			await wait(0.3);
			expect([game.screen, Phone.made[0]!.state]).toEqual(['play', 'running']);
		}
		await until(game, () => now().where === 'platform');
	});
	test('a menu on the platform leaves the train out of it, and after the last train there isn\'t one', async () => {
		const game = await open();
		game.touched();
		await wait(0.5);
		await until(game, () => now().where === 'platform');
		game.pause(); game.resume(); game.screen = 'skip';
		await wait(0.5);
		expect(now().lands).toBeUndefined();
		game.resume();
		const late = await open(NIGHT);
		late.touched();
		await wait(3);
		expect([late.closed, now().where, now().lands]).toEqual([true, 'home', undefined]);
	});
	test('it never asks the MBTA for anything', async () => {
		const fetched = vi.fn(async () => { throw new Error('No'); });
		vi.stubGlobal('fetch', fetched);
		const quiet = await open();
		quiet.hush();
		fetched.mockClear();
		await wait(60);
		const without = fetched.mock.calls.length;
		quiet.hush(); await vi.dynamicImportSettled(); quiet.touched();
		fetched.mockClear();
		await wait(60);
		expect(heard.length).toBeGreaterThan(100);
		expect(fetched.mock.calls.length).toBeLessThanOrEqual(without + 1);
	});
});

describe('a boss with a tune of its own', () => {
	const [place, { boss }] = Object.entries(fightContent.beyond).find(([, b]) => b.boss && fightContent.enemies[b.boss]!.tune)!, { tune, behavior } = fightContent.enemies[boss!]!;
	test('it\'s known of on the way there, and followed all the way through the fight and out the other side', async () => {
		const game = await open();
		game.touched();
		await wait(1);
		expect(tuned.at(-1)).toBeUndefined();
		game.test.visit(place, game.test.gifts, true);
		await wait(1);
		expect([now().where, now().boss, now().lands, tuned.at(-1)]).toEqual(['boss', { kind: boss, stage: 0, dead: false, waits: false }, undefined, tune]);
		const fight = () => game.run!.fight!, it = () => fight().growth.find((e) => e.id === fight().boss?.id);
		fight().growth = fight().growth.filter((e) => e.nest);
		for (const e of fight().growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		await until(game, () => fight().boss!.wakes !== null, 20);
		await wait(0.2);
		const up = now().lands!;
		expect([now().boss!.stage, up > Phone.made[0]!.currentTime]).toEqual([0, true]);
		await until(game, () => fight().boss!.id !== null, 8);
		await wait(0.1);
		expect(Math.abs(Phone.made[0]!.currentTime - up)).toBeLessThan(0.5);
		const stages = behavior.do === 'boss' ? behavior.stages : [];
		for (const [i, { from }] of stages.entries()) {
			it()!.health = it()!.full * from;
			await until(game, () => now().boss!.stage === i + 1, 5);
			expect(now()).toMatchObject({ where: 'boss', level: 100 });
		}
		Object.assign(it()!, { health: 0.01, rust: 1, rusting: 1 });
		await until(game, () => !!now().boss?.dead, 5);
		await until(game, () => now().where !== 'boss', 10);
		expect([now().where, now().level, now().boss]).toEqual(['lit', 0, undefined]);
		expect(heard.slice(-20).map((s) => s.where)).not.toContain('nests');
	});
	test('pausing while it gets up holds it where it is, and it\'s up when it\'s due after that', async () => {
		const game = await open();
		game.touched();
		await wait(1);
		game.test.visit(place, game.test.gifts, true);
		await wait(1);
		const fight = () => game.run!.fight!;
		fight().growth = fight().growth.filter((e) => e.nest);
		for (const e of fight().growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		await until(game, () => fight().boss!.wakes !== null, 20);
		await wait(2);
		game.pause();
		const left = fight().boss!.wakes!;
		expect(left).toBeGreaterThan(2);
		await wait(20);
		expect([game.screen, fight().boss!.wakes, fight().boss!.id]).toEqual(['paused', left, null]);
		game.resume();
		await wait(0.3);
		const due = now().lands!;
		await until(game, () => fight().boss!.id !== null, 8);
		await wait(0.1);
		expect(Math.abs(Phone.made[0]!.currentTime - due)).toBeLessThan(0.5);
	});
	test.each(Object.entries(fightContent.enemies).filter(([, e]) => e.tune).map(([kind]) => kind))('%s: its tune hardly dips for a warning, because there can be one every few seconds', async (kind) => {
		const { NUDGE, Soundtrack } = await import('../src/play/music.ts'), band = new Soundtrack({ awake: true, context: { currentTime: 0 }, mix: {} } as unknown as ConstructorParameters<typeof Soundtrack>[0]);
		band.load();
		await vi.dynamicImportSettled();
		await wait(0.2);
		band.follow(() => ({ run: { phase: 'fight', opened: [], beyond: null, fight: { kind: 'beyond', over: null, growth: [{ id: 5 }], boss: { kind, id: 5, wakes: 0, stage: 1 } }, train: null }, content: fightContent, doors: null, ended: false }) as unknown as Going, () => [], 12);
		expect(now().where).toBe('boss');
		band.makeRoom(1.7);
		expect([room, left]).toEqual([[NUDGE.lasts], [NUDGE.to]]);
		expect(NUDGE.lasts).toBeLessThan(0.5);
		expect(20 * Math.log10(NUDGE.to)).toBeGreaterThan(-3);
	});
	test('it\'s got ready from the first room of its place, until it\'s dead or she\'s gone down', () => {
		const at = (run: object, ended = false) => ahead({ run: { fight: {}, opened: [], won: [], beyond: { place }, ...run }, content: fightContent, ended } as unknown as Going);
		expect([at({}), at({ beyond: null }), at({ opened: [place] }), at({ opened: [place, `${place}/${boss}`] }), at({}, true), at({ fight: null })]).toEqual([tune, undefined, tune, undefined, undefined, undefined]);
		const other = Object.keys(fightContent.beyond).find((id) => !fightContent.beyond[id]!.boss)!;
		expect([at({ beyond: { place: other } }), at({ beyond: null, fight: { boss: { kind: boss } } })]).toEqual([undefined, tune]);
	});
	test('it\'s got ready in the passage to a room at home that has one, until that\'s hers', () => {
		const { rooms } = fightContent, [passage, to] = Object.entries(rooms).flatMap(([id, r]) => Object.values(r.leads ?? {}).flatMap((l) => (rooms[rooms[l.room]!.before!]?.boss ? [[id, l.room] as const] : [])))[0]!, its = fightContent.enemies[rooms[rooms[to]!.before!]!.boss!]!.tune;
		const at = (room: string, won: string[] = []) => ahead({ run: { fight: { room }, opened: [], beyond: null, won }, content: fightContent, ended: false } as unknown as Going);
		expect(its).toBeDefined();
		expect([at(passage), at(passage, [to]), at(to), at(rooms[to]!.before!)]).toEqual([its, undefined, undefined, undefined]);
	});
	test('it waits while she\'s choosing something', () => {
		const at = (phase: string) => moment({ run: { phase, fight: { kind: 'beyond', over: null, growth: [{ id: 5 }], boss: { kind: boss, id: 5, wakes: 0, stage: 1 } }, train: null }, content: fightContent, doors: null, ended: false } as unknown as Going, null)!.boss;
		expect([at('fight'), at('choose')]).toMatchObject([{ stage: 2, waits: false }, { stage: 2, waits: true }]);
	});
	test('one without gets the music any fight does', () => {
		const plain = { ...fightContent, enemies: { ...fightContent.enemies, [boss!]: { ...fightContent.enemies[boss!]!, tune: undefined } } }, run = { fight: { kind: 'beyond', over: null, growth: [{ id: 5 }], boss: { kind: boss, id: 5, wakes: 0, stage: 1 } }, train: null };
		const at = (content: object) => moment({ run, content, doors: null, ended: false } as unknown as Going, null);
		expect([at(plain)!.where, at(plain)!.level, at(fightContent)!.where]).toEqual(['nests', 100, 'boss']);
	});
});

describe('the moment', () => {
	const growth = (n: number, asleep = 0, nests = 0) => Array.from({ length: n + asleep + nests }, (_, i) => ({ dead: false, asleep: i >= n && i < n + asleep, nest: i >= n + asleep }));
	const going = (fight: object, more: object = {}, run: object = {}): Going => ({ run: { fight: { time: 60, over: null, growth: [], left: 0, length: 20, calm: false, ...fight }, lines: { Made: { stations: ['a', 'b', 'c', 'd', 'e'] } }, lit: ['b'], at: { line: 'Made', station: 'b' }, home: 'b', homes: ['b'], going: ['c'], phase: 'fight', end: null, train: null, ...run }, content: fightContent, next: 'c', stops: false, doors: null, load: undefined, ended: false, ...more }) as unknown as Going;
	test('each place has its music', () => {
		for (const [kind, where] of [['home', 'home'], ['passage', 'home'], ['platform', 'platform'], ['stop', 'lit'], ['station', 'nests'], ['tunnel', 'tunnel'], ['car', 'ride']]) expect(moment(going({ kind }), null)!.where, kind).toBe(where);
		expect(moment(going({ kind: 'car', over: 'down' }), 'ride')!.where).toBe('down');
		expect(moment(going({ kind: 'car' }, { ended: true }, { end: 'gave-up' }), 'ride')!.where).toBe('down');
		expect(moment(going({ kind: 'car' }, { ended: true }, { end: 'home' }), 'ride')!.where).toBe('home');
	});
	test('a train with its lights on isn\'t a fight, and every station adds something', () => {
		const calm = (left: number, more: object = {}, over: string | null = null) => moment(going({ kind: 'car', calm: true, left, over }, more, { going: ['c', 'd', 'e', 'f'], train: { load: 'quiet' } }), 'sit')!;
		expect(calm(20)).toEqual({ where: 'sit', level: 0, late: 0, left: 20, every: 5, stops: false });
		expect([calm(15.1), calm(15), calm(4.9), calm(-0.01, {}, 'arrived')].map((m) => m.level)).toEqual([0, 20, 60, 80]);
		expect(calm(4, { stops: true }).stops).toBe(true);
		expect(calm(0, {}, 'arrived')).not.toHaveProperty('left');
		expect(calm(4, { ended: true }).where).toBe('down');
	});
	test('more growth is more music, and at home more lights are', () => {
		const at = (n: number, kind = 'car') => moment(going({ kind, growth: growth(n) }), null)!.level;
		expect([at(0) < at(1), at(1) < at(3), at(9), at(2, 'station') === at(2)]).toEqual([true, true, 100, true]);
		expect(moment(going({ kind: 'car', over: 'arrived', growth: growth(2) }), null)!.level).toBe(0);
		expect(moment(going({ kind: 'tunnel', growth: growth(1, 3) }), null)!.level).toBe(25);
		expect(moment(going({ kind: 'station', growth: growth(1, 0, 4) }), null)!.level).toBe(at(1));
		expect(['b', 'bc', 'abcde'].map((l) => moment(going({ kind: 'home' }, {}, { lit: [...l] }), null)!.level)).toEqual([0, 25, 100]);
	});
	test('a fuller train is a later one, and the way home is known', () => {
		expect(['quiet', 'busy', 'packed', 'nonsense'].map((load) => moment(going({ kind: 'car' }, {}, { train: { load } }), null)!.late)).toEqual([0, 1, 2, 0]);
		expect(moment(going({ kind: 'platform' }, { load: 'packed', doors: 40 }), null)).toMatchObject({ late: 2, left: 40 });
		expect(moment(going({ kind: 'car' }, { next: 'b' }, { at: { line: 'Made', station: 'c' } }), null)!.homeward).toBe(true);
		expect(moment(going({ kind: 'car' }, { next: 'a' }, { phase: 'fork' }), null)!.homeward).toBe(true);
		expect(moment(going({ kind: 'car' }, { next: 'd' }, { at: { line: 'Made', station: 'c' } }), null)!.homeward).toBe(false);
	});
	test('at home it\'s home until a train is nearly here, and it doesn\'t change its mind', () => {
		const at = (doors: number | null, was: Scene['where'] | null = 'home', time = 60) => moment(going({ kind: 'home', time }, { doors }), was)!.where;
		expect([at(null), at(300), at(18), at(9), at(5), at(0)]).toEqual(['home', 'home', 'platform', 'platform', 'home', 'home']);
		expect([at(5, 'platform'), at(0, 'platform'), at(200, 'platform')]).toEqual(['platform', 'platform', 'home']);
		// She's only just back. The tune has something to finish first.
		expect(at(15, 'down', 2)).toBe('home');
	});
	test('it\'s told when the doors open to the moment, whatever else is at the platform', () => {
		const row = (trip: string, at: number, direction: 0 | 1 = 1) => ({ trip, at: at * 1e3, direction, live: true, stops: new Map() }) as unknown as BoardRow, rows = [row('one', 10), row('two', 12, 0), row('three', 60)], trains = new PlatformTrains(), opened: number[] = [], said: [number, number][] = [];
		for (let i = 0; i < 60 * 100; i++) {
			const t = i / 60, what = trains.step(1 / 60, t * 1e3, rows), opens = trains.opens(t * 1e3, rows);
			if (what === 'open') opened.push(t);
			if (opens) said.push([t, t + opens]);
		}
		expect(opened.length).toBe(3);
		for (const [t, when] of said) expect(Math.abs(opened.find((o) => o > t)! - when), `${t}`).toBeLessThan(0.06);
		expect(trains.opens(1e5, rows)).toBeNull();
	});
});
