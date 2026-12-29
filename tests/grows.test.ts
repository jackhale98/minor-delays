import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Art, checkArt, checkDoors, checkGrowth } from '../src/art/check.ts';
import { contentProblems, published, ridden, type World } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { Game } from '../src/play/game.svelte.ts';
import { goIn } from '../src/rules/beyond.ts';
import { roomOf } from '../src/rules/cars.ts';
import { enter, STEP } from '../src/rules/fight.ts';
import { Shift, type Start } from '../src/rules/shift.ts';
import { ACROSS, ARENA, BELOW, bigger, BRANCH, FAR, HOME, MADE, madeUp, OTHER, PART, RIDDEN, TOOL_AT } from './made-up.ts';
import { board, put, STILL } from './rules.ts';

// Whether the pieces still to come will fit: a game with a second line and one more of everything, in made-up.ts, is checked, played and
// drawn. A test marked `fails` is something the finished game needs and this one can't do yet. Vitest says so once it can, and then the
// mark comes off. Nothing here names anything in content/, so adding to the game or changing it can't break this.

const { world, art } = madeUp(), sizes: [string, Art][] = [['as they are', art], ['half as big again', bigger(art)]], { content } = world;
const canvas = () => {
	const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}), set: () => true });
	return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement;
};
let kept: Map<string, string>;
beforeEach(() => {
	kept = new Map([['minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] })]]);
	vi.useFakeTimers({ now: new Date('2026-06-10T16:00:00Z') });
	let random = 7919;
	vi.spyOn(Math, 'random').mockImplementation(() => (random = (random * 16807) % 2147483647) / 2147483647);
	for (const [name, it] of Object.entries({
		document: { createElement: canvas, hidden: false, querySelector: () => null }, location: { href: 'https://example.test/play/', pathname: '/play/', search: '' }, navigator: { getGamepads: () => [] },
		localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }, sessionStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false }), devicePixelRatio: 2,
		requestAnimationFrame: (go: (t: number) => void) => setTimeout(() => go(Date.now()), 50), cancelAnimationFrame: clearTimeout, fetch: async () => { throw new Error('No connection'); }
	})) vi.stubGlobal(name, it);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** What a trip along one of the lines starts from, with the new weapon, tool and everything else in hand. */
const from = (id: string, w: World = world): Start => { const { line, places } = w.lines.get(id)!, stations = line.stations.map((s) => s.id); return { seed: 1, weapon: MADE, kind: 'day', line: id, stations, minutes: line.minutes, places, home: HOME, lit: stations, has: [MADE], owns: [MADE, PART], tools: [MADE], tool: MADE }; };
const set = (id: string, more: Partial<Start> = {}, w = world) => Shift.start(w.content, { ...from(id, w), ...more });

describe('one more of everything', () => {
	test('the checks find nothing wrong with it', () => {
		expect(contentProblems(world)).toEqual([]);
		expect(checkGrowth(art, content, Object.fromEntries([...world.lines].map(([id, l]) => [id, l.places])))).toEqual([]);
		expect(checkDoors(art, content)).toEqual([]);
	});
	test.each(sizes)('nor with its drawings, %s', (_, drawings) => expect(checkArt(drawings, content)).toEqual([]));
	test('a station with a room of its own is the only one that gets it', () => {
		const rooms = from(RIDDEN).stations.filter((id) => id !== HOME).map((id) => { const s = set(RIDDEN, { lit: [HOME] }); Object.assign(s.run, { at: s.run.stations.indexOf(id), phase: 'fork' }); s.getOff(); return [id, s.run.fight!.room]; });
		expect(rooms.filter(([, room]) => content.rooms[room!]!.at)).toEqual([[ARENA, 'made-arena']]);
	});

	describe.each(sizes)('with its drawings %s', (_, drawings) => {
		/** Draws a second of whatever's going on, with one of the new monster in it. */
		function watch(scene: Scene, s: Shift, name: string): void {
			const here = { name, color: '#123456', read: 1 }, extras = { train: null, stick: null, exits: { down: true, up: true }, name: (id: string) => id }, { fight } = s.run;
			put(s, MADE, fight!.width / 2 + 40, 130, { stun: 0, twist: MADE });
			for (let i = 0; i < 1 / STEP && s.run.fight === fight; i++) { s.step(i % 20 < 10 ? STILL : { x: 1, y: 0, dash: i === 15 }); s.run.health = s.run.full; scene.step(s.run, here); if (i % 15 === 0) scene.draw(s.run, here, extras); }
		}
		test.each([RIDDEN, OTHER])('every room on the %s Line can be drawn', (id) => {
			const scene = new Scene(canvas(), drawings, content), drawn = new Set<string>(), { stations } = from(id), fleet = content.fleets[id]!;
			scene.resize(1136, 520);
			const see = (s: Shift) => { drawn.add(s.run.fight!.room); watch(scene, s, s.here); };
			for (const [room, r] of Object.entries(content.rooms)) for (const at of r.kind === 'tunnel' ? [0] : r.kind === 'home' ? [stations.indexOf(HOME)] : r.kind === 'car' || r.kind === 'beyond' ? [] : stations.keys()) {
				if (r.at && r.at !== stations[at]) continue;
				const s = set(id);
				Object.assign(s.run, { at });
				enter(content, s.run, room, at);
				see(s);
			}
			const [[first, last]] = fleet.numbers as [[string, string]], cars = Array.from({ length: +last - +first + 1 }, (_, i) => String(+first + i).padStart(first.length, '0'));
			for (const room of [...fleet.ordinary, ...Object.keys(fleet.special)]) { const s = set(id, { lit: [HOME] }), car = cars.find((n) => roomOf(content, id, n) === room)!; board(s, { cars: Array<string>(6).fill(car), to: stations.at(-1)! }); expect(s.run.fight!.room).toBe(room); see(s); }
			for (const [place, { rooms }] of Object.entries(content.beyond)) if (stations.includes(place)) for (const room of Object.keys(rooms)) {
				const s = set(id);
				Object.assign(s.run, { at: stations.indexOf(place), beyond: { place, seconds: 0, taken: [], rooms: {} } });
				goIn(content, s.run, room, null);
				see(s);
			}
			expect(new Set([...drawn].map((room) => content.rooms[room]!.kind))).toEqual(new Set(Object.values(content.rooms).map((r) => r.kind)));
		});

		test.each([[RIDDEN, BELOW], [OTHER, ACROSS]])('on the %s Line, the boss under %s is its own', (id, place) => {
			const s = set(id), scene = new Scene(canvas(), drawings, content), end = Object.keys(content.beyond[place]!.rooms).find((r) => content.rooms[r]!.fits === 'end')!;
			scene.resize(1136, 520);
			Object.assign(s.run, { at: s.run.stations.indexOf(place), beyond: { place, seconds: 0, taken: [], rooms: {} } });
			const { fight } = goIn(content, s.run, end, null);
			for (const e of fight.growth) if (e.nest) e.health = 0.1, e.rust = 1, e.rusting = 1;
			for (let i = 0; i < 20 && fight.boss?.id == null; i++) watch(scene, s, place);
			expect(fight.growth.find((e) => e.id === fight.boss!.id)?.kind).toBe(`boss-${place}`);
			watch(scene, s, place);
		});

		test('a trip in the real game: a ride, the lights, a night in the tent and the way down', async () => {
			const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3), until = async (what: () => boolean, seconds = 60) => { for (let t = 0; t < seconds && !what(); t += 0.25) await wait(0.25); expect(what()).toBe(true); };
			const open = async () => { const game = new Game(world, drawings); game.start(canvas(), true); game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 }); await wait(1.5); return game; };
			const calm = (game: Game) => { game.run!.health = game.run!.full; Object.assign(game.run!.fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null }); };
			const by = async (game: Game, does: string) => { const { player, room } = game.run!.fight!, use = content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(player, { x: use.x, y: use.y + 6 }); await wait(0.2); };
			let game = await open();
			expect([game.homeName, game.run!.fight!.kind]).toEqual(['Cross', 'home']);
			game.run!.skips = 3;
			await until(() => game.skippable.some((t) => t.to === 'Quay'), 5);
			game.skip(); await wait(1); game.skipTo(game.skippable.find((t) => t.to === 'Quay')!.trip);
			await until(() => game.message === 'Quay train');
			game.run!.fight!.player.x = content.rooms[game.run!.fight!.room]!.doors![0]!;
			game.controls.key('KeyW', true);
			await until(() => game.title.startsWith('Next stop'), 15);
			game.controls.key('KeyW', false);
			calm(game);
			game.run!.fight!.left = 0.1;
			await until(() => game.screen === 'choose', 15);
			await wait(0.5); game.choose(game.offers[0]!);
			await until(() => game.screen === 'fork', 5);
			await wait(0.5); game.getOff();
			expect([game.here, game.run!.fight!.kind]).toEqual(['Mill', 'station']);
			calm(game);
			await until(() => game.screen === 'lit', 15);
			expect(game.save.lit).toContain(BELOW);
			// She closes the page there, and opens it again.
			game = await open();
			expect([game.run!.stations[game.run!.at], game.run!.fight!.kind]).toEqual([BELOW, 'stop']);
			await by(game, 'down'); game.use(); await wait(0.5);
			expect(game.run!.fight!.kind).toBe('beyond');
		});
	});
});

describe('what the finished game needs and this one can\'t do yet', () => {
	const forked = madeUp({ forks: true }).world, { drawn } = published;
	/** Off a train at a lit station. */
	const at = (s: Shift, id: string) => { Object.assign(s.run, { at: s.run.stations.indexOf(id), phase: 'fork' }); s.getOff(); return s; };
	/** The game, opened on a trip that was left at a station on the other line. */
	const woken = (home: string) => {
		const camp = { ...at(set(OTHER), ACROSS).camp()!, home, been: [home, ACROSS] };
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, home, ACROSS], camp }));
		const game = new Game({ ...world, home: { line: RIDDEN, station: home } }, art);
		game.start(canvas(), true);
		return game.run!;
	};

	test.fails('she can ride every line that meets hers', () => expect([...ridden(world.lines, world.home).keys()]).toEqual([RIDDEN, OTHER]));
	test.fails('home can move to another line, and the map still knows the stations on the old one', () => expect(contentProblems({ ...world, drawn: { ...world.drawn, ...drawn } })).toEqual([]));
	test.fails('a trip left on another line goes on', () => { const run = woken(HOME); expect(run.stations[run.at]).toBe(ACROSS); });
	test.fails('and it\'s as hard there as it is far, over both lines', () => { const run = woken(TOOL_AT); expect(run.out[run.at]).toBe(11); });
	test.fails('a line can fork', () => expect(contentProblems(forked)).toEqual([]));
	test.fails('a train for the end of a branch goes there', () => { const s = set(OTHER, {}, forked); board(s, { to: BRANCH }); expect(s.run.stations[s.run.going[0]!]).toBe(BRANCH); });
	// What it's called is up to whoever builds it. Home stays one platform until lines can be changed there, and so does the end of a line.
	test.fails('a station has a platform for each direction, and a way across', () => {
		const crosses = (s: Shift) => content.rooms[s.run.fight!.room]!.uses!.some((u) => (u.does as string) === 'cross');
		expect([...[BELOW, ARENA, FAR].map((id) => at(set(RIDDEN), id)), set(RIDDEN, { lights: true })].map(crosses)).toEqual([true, true, false, false]);
	});
	test.todo('trains both ways can be in at once, each at its own platform');
});
