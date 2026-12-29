import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Art, checkArt, checkDoors, checkGrowth } from '../src/art/check.ts';
import { contentProblems, mapOf, published, rails, ridden, type World } from '../src/content/index.ts';
import { boardFor } from '../src/content/switchboard.ts';
import type { LineFolder } from '../src/content/types.ts';
import { Scene } from '../src/drawing/scene.ts';
import Between from '../src/play/Between.svelte';
import { Game } from '../src/play/game.svelte.ts';
import Hud from '../src/play/Hud.svelte';
import { Switches } from '../src/play/switches.ts';
import WallMap from '../src/play/WallMap.svelte';
import { goIn } from '../src/rules/beyond.ts';
import { pieces, stands } from '../src/rules/builds.ts';
import { roomOf } from '../src/rules/cars.ts';
import type { FightContent, Use } from '../src/rules/content.ts';
import { enter, STEP } from '../src/rules/fight.ts';
import { reach } from '../src/rules/layout.ts';
import { Shift, type Start } from '../src/rules/shift.ts';
import { minutesFrom, type Rails, stand } from '../src/rules/track.ts';
import { ACROSS, ARENA, BELOW, bigger, BRANCH, DEEPER, FAR, HOME, MADE, madeUp, OTHER, PART, PIECE, RIDDEN, TOOL_AT } from './made-up.ts';
import { board, put, STILL } from './rules.ts';

// Whether the pieces still to come will fit: a game with a second line and one more of everything, in made-up.ts, is checked, played and
// drawn. A test marked `fails` is something the finished game needs and this one can't do yet. Vitest says so once it can, and then the
// mark comes off. Nothing here names anything in content/, so adding to the game or changing it can't break this.

const { world, art } = madeUp(), sizes: [string, Art][] = [['as they are', art], ['half as big again', bigger(art)]], { content } = world;
/** Somewhere to draw. `drew` keeps every picture put on it, in order. */
const canvas = (drew: unknown[] = []) => {
	const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'drawImage' ? (image: unknown) => void drew.push(image) : /^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}), set: () => true });
	return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement;
};
let kept: Map<string, string>;
beforeEach(() => {
	kept = new Map([['minor-delays.save', JSON.stringify({ version: 2, lit: [HOME] })]]);
	vi.useFakeTimers({ now: new Date('2026-06-10T16:00:00Z') });
	let random = 7919;
	vi.spyOn(Math, 'random').mockImplementation(() => (random = (random * 16807) % 2147483647) / 2147483647);
	for (const [name, it] of Object.entries({
		document: { createElement: () => canvas(), hidden: false, querySelector: () => null }, location: { href: 'https://example.test/play/', pathname: '/play/', search: '' }, navigator: { getGamepads: () => [] },
		localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }, sessionStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false }), devicePixelRatio: 2,
		requestAnimationFrame: (go: (t: number) => void) => setTimeout(() => go(Date.now()), 50), cancelAnimationFrame: clearTimeout, fetch: async () => { throw new Error('No connection'); }
	})) vi.stubGlobal(name, it);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Every line, as the rules want them. */
const railsOf = (w: World): Record<string, Rails> => Object.fromEntries([...w.lines].map(([id, folder]) => [id, rails(folder)]));
/** What a trip along one of the lines starts from, with the new weapon, tool and everything else in hand. */
const from = (id: string, w: World = world): Start => { const lines = railsOf(w); return { seed: 1, weapon: MADE, kind: 'day', lines, line: id, home: HOME, lit: lines[id]!.stations, has: [MADE], owns: [MADE, PART], tools: [MADE, DEEPER], tool: MADE }; };
const set = (id: string, more: Partial<Start> = {}, w = world) => Shift.start(w.content, { ...from(id, w), ...more });
/** A station on the line she's on, at the platform for trains going this way. */
const spot = (s: Shift, id: string, way?: 0 | 1) => stand(s.run.lines, s.run.at.line, id, way);
/** Off a train at a lit station. */
const at = (s: Shift, id: string, way?: 0 | 1) => { Object.assign(s.run, { at: spot(s, id, way), phase: 'fork' }); s.getOff(); return s; };

describe('one more of everything', () => {
	test('the checks find nothing wrong with it', () => {
		expect(contentProblems(world)).toEqual([]);
		expect(checkGrowth(art, content, Object.fromEntries([...world.lines].map(([id, l]) => [id, l.places])))).toEqual([]);
		expect(checkDoors(art, content)).toEqual([]);
	});
	test.each(sizes)('nor with its drawings, %s', (_, drawings) => expect(checkArt(drawings, content)).toEqual([]));
	test('a station with a room of its own is the only one that gets it', () => {
		const all = from(RIDDEN).lines[RIDDEN]!.stations.filter((id) => id !== HOME);
		// It's given to each of them in turn, because one of them could have got it anyway.
		for (const own of all) {
			const c = structuredClone(content);
			c.rooms['made-arena']!.at = own;
			const gets = all.filter((id) => at(set(RIDDEN, { lit: [HOME] }, { ...world, content: c }), id).run.fight!.room === 'made-arena');
			expect(gets).toEqual([own]);
		}
	});

	describe('once a station has somewhere to explore, everything to find there is part of it', () => {
		const place = content.beyond[BELOW]!, page = world.lines.get(RIDDEN)!.places[0]!.madeOf.page!, ALL: [Use['does'], string][] = [['read', page], ['take', MADE], ['tool', DEEPER]];
		/** On its lit platform with only the tool that's somewhere else. */
		const up = () => at(set(RIDDEN, { has: [], tools: [MADE] }), BELOW);
		const offered = (s: Shift) => content.rooms[s.run.fight!.room]!.uses?.flatMap((u) => { Object.assign(s.run.fight!.player, { x: u.x, y: u.y }); return s.near?.does ?? []; }) ?? [];
		const wrong = (change: (c: FightContent) => void) => { const c = structuredClone(content); change(c); return contentProblems({ ...world, content: c }).join('\n'); };
		const own = (c: FightContent, change: (uses: Use[]) => Use[]) => { const top = Object.values(c.rooms).find((r) => r.kind === 'stop' && !r.hidden)!; c.rooms.own = { ...top, at: BELOW, things: top.things.filter((t) => !t.role), uses: change(top.uses!) }; };

		test('none of it is left on the platform', () => {
			const s = up(), there = offered(s);
			expect(there).toContain('down');
			for (const [does, thing] of ALL) expect([does, there.includes(does), s.run.fight!.things.some((t) => t.kind === thing)]).toEqual([does, false, false]);
			expect(s.hides).toBe(true);
		});
		test('she can get to all of it with what she can have by then, and it\'s hers', () => {
			const s = up(), found: string[] = [];
			s.run.beyond = { place: BELOW, seconds: 0, taken: [], rooms: {} };
			for (const room of reach(place, content.barriers, s.run.tools)) {
				goIn(content, s.run, room, null);
				Object.assign(s.run.fight!, { growth: [], coming: [] });
				for (const does of offered(s)) if (does === 'read') found.push(does); else if (does === 'take' || does === 'tool') { const u = content.rooms[room]!.uses!.find((u) => u.does === does)!; Object.assign(s.run.fight!.player, { x: u.x, y: u.y }); found.push((does === 'take' ? s.take() : s.takeTool())!); }
			}
			expect(found.sort()).toEqual(['read', MADE, DEEPER].sort());
		});
		test('two tools can\'t be locked behind each other, nor one behind itself', () => {
			expect(wrong((c) => { c.tools[MADE]!.from = ACROSS; })).toContain(`beyond/${BELOW}: she could never get to ${DEEPER},`);
			expect(wrong((c) => { c.barriers['made-smoke']!.needs = [DEEPER]; })).toContain(`beyond/${BELOW}: she could never get to ${DEEPER},`);
		});
		test('one that\'s retired leaves room for another', () => {
			const more = (hidden: boolean) => wrong((c) => { c.tools.old = { ...c.tools[MADE]!, hidden }; });
			expect(more(false)).toContain('only room for one');
			expect(more(true)).toBe('');
		});
		test('a platform that still has something to collect is reported', () => {
			const spots = ALL.map(([does]) => does), without = (...gone: string[]) => (uses: Use[]) => uses.filter((u) => !gone.includes(u.does));
			expect(wrong((c) => own(c, without(...spots)))).toBe('');
			for (const does of spots) expect(wrong((c) => own(c, without(...spots.filter((s) => s !== does)))), does).toContain(`everything to find at ${BELOW} is in the place below it`);
			expect(wrong((c) => { own(c, without(...spots)); c.rooms.own!.things.push({ thing: DEEPER, x: 200, y: 150 }); })).toContain('still has something to collect');
			expect(wrong((c) => own(c, without(...spots, 'down')))).toContain('needs exactly one spot for down');
		});
	});

	describe.each(sizes)('with its drawings %s', (_, drawings) => {
		/** Draws a second of whatever's going on, with one of the new monster in it. */
		function watch(scene: Scene, s: Shift, name: string): void {
			const here = { name, color: '#123456', read: 1 }, extras = { train: null, stick: null, exits: { down: true, up: true }, name: (id: string) => id }, { fight } = s.run;
			put(s, MADE, fight!.width / 2 + 40, 130, { stun: 0, twist: MADE });
			for (let i = 0; i < 1 / STEP && s.run.fight === fight; i++) { s.step(i % 20 < 10 ? STILL : { x: 1, y: 0, dash: i === 15 }); s.run.health = s.run.full; scene.step(s.run, here); if (i % 15 === 0) scene.draw(s.run, here, extras); }
		}
		test.each([RIDDEN, OTHER])('every room on the %s Line can be drawn', (id) => {
			const scene = new Scene(canvas(), drawings, content), drawn = new Set<string>(), { stations } = from(id).lines[id]!, fleet = content.fleets[id]!;
			scene.resize(1136, 520);
			const see = (s: Shift) => { drawn.add(s.run.fight!.room); watch(scene, s, s.here); };
			for (const [room, r] of Object.entries(content.rooms)) for (const place of r.kind === 'tunnel' ? stations.slice(0, 1) : r.kind === 'home' ? [HOME] : r.kind === 'car' || r.kind === 'beyond' ? [] : stations) {
				if (r.at && r.at !== place) continue;
				const s = set(id);
				s.run.at = spot(s, place);
				enter(content, s.run, room, place);
				see(s);
			}
			const [[first, last]] = fleet.numbers as [[string, string]], cars = Array.from({ length: +last - +first + 1 }, (_, i) => String(+first + i).padStart(first.length, '0'));
			for (const room of [...fleet.ordinary, ...Object.keys(fleet.special)]) { const s = set(id, { lit: [HOME] }), car = cars.find((n) => roomOf(content, id, n) === room)!; board(s, { cars: Array<string>(6).fill(car), to: stations.at(-1)! }); expect(s.run.fight!.room).toBe(room); see(s); }
			for (const [place, { rooms }] of Object.entries(content.beyond)) if (stations.includes(place)) for (const room of Object.keys(rooms)) {
				const s = set(id);
				Object.assign(s.run, { at: spot(s, place), beyond: { place, seconds: 0, taken: [], rooms: {} } });
				goIn(content, s.run, room, null);
				see(s);
			}
			expect(new Set([...drawn].map((room) => content.rooms[room]!.kind))).toEqual(new Set(Object.values(content.rooms).map((r) => r.kind)));
		});

		test.each([[RIDDEN, BELOW], [OTHER, ACROSS]])('on the %s Line, the boss under %s is its own', (id, place) => {
			const s = set(id), scene = new Scene(canvas(), drawings, content), end = Object.keys(content.beyond[place]!.rooms).find((r) => content.rooms[r]!.fits === 'end')!;
			scene.resize(1136, 520);
			Object.assign(s.run, { at: spot(s, place), beyond: { place, seconds: 0, taken: [], rooms: {} } });
			const { fight } = goIn(content, s.run, end, null);
			for (const e of fight.growth) if (e.nest) e.health = 0.1, e.rust = 1, e.rusting = 1;
			for (let i = 0; i < 20 && fight.boss?.id == null; i++) watch(scene, s, place);
			expect(fight.growth.find((e) => e.id === fight.boss!.id)?.kind).toBe(`boss-${place}`);
			watch(scene, s, place);
		});

		test('what fills the end of a room is drawn, under her if it\'s on the floor and in front of her if it\'s in the air', () => {
			const s = set(RIDDEN), drew: unknown[] = [], scene = new Scene(canvas(drew), drawings, content), here = { name: '', color: '#123456', read: 1 };
			scene.resize(1136, 520);
			Object.assign(s.run, { at: spot(s, BELOW), beyond: { place: BELOW, seconds: 0, taken: [], rooms: {} } });
			const { fight } = goIn(content, s.run, content.beyond[BELOW]!.in, null), filled = { ...fight.things[0]!, fills: [0, 60] as [number, number], live: null };
			/** The pictures it takes to draw her and nobody else, with an end of the room full of this. */
			const drawn = (kind?: string) => { Object.assign(fight, { growth: [], coming: [], things: kind ? [{ ...filled, kind }] : [] }); drew.length = 0; scene.draw(s.run, here, { train: null, stick: null, exits: { down: false, up: false }, name: (id) => id }); return [...drew]; };
			const without = drawn(), at = (kind: string) => { const all = drawn(kind); expect(all.length, kind).toBe(without.length + 1); return all.findIndex((image) => !without.includes(image)); };
			const kinds = Object.values(content.barriers).flatMap((b) => b.fills?.thing ?? []), air = (kind: string) => drawings.things[kind]!.notes.fills?.[0] === 'air', [over, under] = [kinds.filter(air), kinds.filter((k) => !air(k))].map((some) => some.map(at));
			expect(Math.min(...over!)).toBeGreaterThan(Math.max(...under!));
		});

		test('a trip in the real game: a ride, the lights, a night in the tent and the way down', async () => {
			const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1e3), until = async (what: () => boolean, seconds = 60) => { for (let t = 0; t < seconds && !what(); t += 0.25) await wait(0.25); expect(what()).toBe(true); };
			const open = async () => { const game = new Game(world, drawings); game.start(canvas(), true); game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 }); await wait(1.5); return game; };
			const calm = (game: Game) => { game.run!.health = game.run!.full; Object.assign(game.run!.fight!, { growth: [], coming: [], nextWave: 1e6, jolt: null }); };
			const by = async (game: Game, does: string) => { const { player, room } = game.run!.fight!, use = content.rooms[room]!.uses!.find((u) => u.does === does && stands(u, game.save.built!))!; Object.assign(player, { x: use.x, y: use.y + 6 }); await wait(0.2); };
			const raise = async (game: Game, id: string) => { const b = pieces(content).find((b) => b.id === id)!; Object.assign(game.run!.fight!.player, { x: b.x, y: b.y }); await wait(0.2); expect(game.plan).toMatchObject({ id, ready: true }); game.use(); await wait(1.6); expect(game.run!.built).toContain(id); };
			const reads = (view: typeof Hud) => render(view, { props: { game } }).body.replace(/<!--[^]*?-->|<[^>]+>/g, ' ').replace(/\s+/g, ' ');
			localStorage.setItem('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME], built: [], purse: { cents: 150, tickets: {} } }));
			let game = await open();
			expect([game.homeName, game.run!.fight!.kind]).toEqual(['Cross', 'home']);
			await until(() => game.board.length > 1, 5);
			expect(reads(Hud)).toContain('Quay');
			await by(game, 'map'); game.use(); await wait(0.5);
			expect(reads(WallMap)).toContain('Cross');
			game.look(() => game.map.choose(BELOW));
			expect(reads(WallMap)).toContain('Mill');
			game.map.open(); await wait(0.5); game.resume(); await wait(0.5);
			await raise(game, content.rooms[game.run!.fight!.room]!.uses!.find((u) => u.does === 'weapons')!.up!); await raise(game, MADE);
			expect([game.save.built!.length, game.save.purse.cents, game.run!.fight!.things.some((t) => t.kind === PIECE)]).toEqual([2, 50, true]);
			await by(game, 'weapons'); game.use(); await wait(0.5);
			expect(reads(Between)).toContain('Made weapon');
			game.resume(); await wait(0.5);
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
			reads(Between);
			await wait(0.5); game.choose(game.offers[0]!);
			await until(() => game.screen === 'fork', 5);
			expect(reads(Between)).toContain('Mill');
			await wait(0.5); game.getOff();
			expect([game.here, game.run!.fight!.kind]).toEqual(['Mill', 'station']);
			calm(game);
			await until(() => game.screen === 'lit', 15);
			expect(game.save.lit).toContain(BELOW);
			// She closes the page there, and opens it again.
			game = await open();
			expect([game.run!.at.station, game.run!.fight!.kind]).toEqual([BELOW, 'stop']);
			await by(game, 'down'); game.use(); await wait(0.5);
			expect(game.run!.fight!.kind).toBe('beyond');
		});
	});
});

test('the switchboard has the line she rides on it, with what\'s new to grow and to pick', () => {
	const s = new Switches(world.lines.get(RIDDEN)!.line, 2, 1, boardFor(world.switchboards));
	expect([s.line.length, s.board.order.includes(MADE), !!s.board.picks[MADE]]).toEqual([world.lines.get(RIDDEN)!.line.stations.length - 1, true, true]);
	const { timetable } = world.lines.get(RIDDEN)!;
	for (let i = 0; i < 60 / STEP; i++) { if (i % 30 === 0) s.see(timetable, Date.now() + i * STEP * 1e3, null, []); s.step(STEP); }
	expect(s.state.job ?? s.state.jobs).toBeTruthy();
});
describe('where she is on the railway', () => {
	const forked = madeUp({ forks: true }).world, { change } = content.shifts.far;
	/** The checks, with something changed on the line that forks. */
	const wrong = (spoil: (folder: LineFolder) => void) => { const lines = structuredClone(forked.lines); spoil(lines.get(OTHER)!); return contentProblems({ ...forked, lines }).join('\n'); };

	test('a trip left on another line goes on there, and its trains, its map and its stations are the ones she gets', async () => {
		const camp = at(set(OTHER), ACROSS).camp()!;
		kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, ACROSS], camp }));
		const game = new Game(world, art);
		game.start(canvas(), true);
		game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
		await vi.advanceTimersByTimeAsync(3000);
		expect(game.run!.at).toMatchObject({ line: OTHER, station: ACROSS });
		expect([game.line.id, game.lit]).toEqual([OTHER, [HOME, ACROSS]]);
		// It's the end of the line, so they all go back to the other end of it.
		expect(new Set(game.board.map((r) => r.to))).toEqual(new Set(['Dock']));
		// Giving up is waking up at home, which is on the first line.
		game.pause(); game.giveUp(); game.settled = true; game.quit();
		await vi.advanceTimersByTimeAsync(3000);
		expect([game.run!.at.line, game.line.id, game.homeName]).toEqual([RIDDEN, RIDDEN, 'Cross']);
		expect(new Set(game.board.map((r) => r.to))).toEqual(new Set(['Quay', 'End']));
	});
	test('how hard a station is goes by how far it is from home, over every line', () => {
		// Six minutes to where the lines meet, and five more.
		const { run } = set(OTHER), far = minutesFrom(TOOL_AT, railsOf(world), change);
		expect(far).toMatchObject({ [TOOL_AT]: 0, [BELOW]: 3, [HOME]: 6, [ARENA]: 9, [FAR]: 16, 'made-dock': 6 + change + 4, [ACROSS]: 6 + change + 5 });
		expect(run.out).toMatchObject({ [TOOL_AT]: 6, [BELOW]: 3, [HOME]: 0, [ARENA]: 3, [FAR]: 10, 'made-dock': 4, [ACROSS]: 5 });
	});
	test('the quickest way counts, even if that\'s off the line and back on, and somewhere no line goes is never near', () => {
		const line = (stations: string[], minutes: number[]): Rails => ({ stations, minutes, places: [] }), slow = line(['a', 'b', 'c', 'd'], [0, 10, 20, 30]), quick = line(['a', 'x', 'd'], [0, 1, 2]);
		expect(minutesFrom('a', { slow, quick, away: line(['y', 'z'], [0, 1]) }, 3)).toEqual({ a: 0, b: 10, c: 15, d: 2, x: 1, y: Infinity, z: Infinity });
	});
	test('on today\'s lines it\'s what it\'s always been, the minutes between the two', () => {
		const { home, lines } = published, { stations, minutes } = rails(lines.get(home.line)!), far = minutesFrom(home.station, { [home.line]: rails(lines.get(home.line)!) }, 0);
		expect(stations.map((id) => far[id])).toEqual(minutes.map((m) => Math.abs(m - minutes[stations.indexOf(home.station)]!)));
	});

	test('home can move to another line, and the map still knows the stations on the old one', () => {
		// In this world it's moved to one of its own already. Any of the published lines with a folder could have it too.
		const old = published.lines.get(published.home.line)!.line, moved = [...published.lines.values()].filter(({ line }) => line.id !== old.id).map(({ line: { id, stations } }): World => ({ ...published, home: { line: id, station: stations[0]!.id } }));
		for (const w of [world, ...moved]) {
			const { runs } = mapOf(w), was = runs.find((r) => r.line.id === old.id)!;
			expect([was.open, runs.at(-1)!.open?.line.id]).toEqual([null, w.home.line]);
			expect(was.stations).toEqual(old.stations);
			expect(contentProblems(w)).toEqual([]);
		}
	});

	test('a line can fork, and a branch can end nearer than the one listed before it', () => {
		const { minutes } = forked.lines.get(OTHER)!.line;
		expect(minutes.at(-1)).toBeLessThan(minutes.at(-2)!);
		expect(contentProblems(forked)).toEqual([]);
	});
	test('the checks say so if a line that forks doesn\'t say how', () => {
		expect(wrong(({ line }) => { delete line.runs; })).toContain('needs "runs"');
		expect(wrong(({ line }) => { line.runs!.pop(); })).toContain('Moor isn\'t on any of its "runs"');
		expect(wrong(({ line }) => { line.runs![1]!.reverse(); })).toContain('in the same order as the list');
		expect(wrong(({ line }) => { line.runs![1]!.push('made-nowhere'); })).toContain('two or more of its stations');
		expect(wrong(({ line }) => { line.minutes[3] = 4; })).toContain('going up along each way');
		expect(wrong(({ line }) => { line.runs = [['made-dock', HOME], [HOME, ACROSS], [HOME, BRANCH]]; })).toContain('none of its "runs" has every stop');
	});
	test('the end of one branch isn\'t next door to the end of the other, and both lead back to where they split', () => {
		for (const end of [ACROSS, BRANCH]) {
			const s = at(set(OTHER, {}, forked), end);
			expect([s.toward(1), s.toward(0)]).toEqual([null, HOME]);
			expect(board(s, { direction: 0, to: 'made-dock' })).toBe(true);
			expect(s.next).toBe(HOME);
		}
	});
	test('a train goes along its own branch, and no train goes from one to the other', () => {
		for (const [to, not] of [[ACROSS, BRANCH], [BRANCH, ACROSS]] as const) {
			const s = set(OTHER, {}, forked);
			board(s, { to });
			expect([s.next, s.run.going]).toEqual([to, [to]]);
			expect(board(at(set(OTHER, {}, forked), to), { to: not })).toBe(false);
		}
	});
	test('from the end of the line, a train passes where it splits and carries on along its own branch', () => {
		for (const to of [ACROSS, BRANCH]) {
			const loads = Object.entries(content.shifts.loads), s = at(set(OTHER, { home: TOOL_AT, line: RIDDEN, lit: [HOME, ACROSS, BRANCH, 'made-dock'] }, forked), HOME);
			s.run.at = stand(s.run.lines, OTHER, 'made-dock');
			board(s, { to, load: loads.find(([, l]) => l.lit !== 'each')![0] });
			expect(s.run.going).toEqual([HOME, to]);
		}
	});

	describe('with a platform for each direction', () => {
		const lines = railsOf(world), sides = { in: { id: 'in', ways: [0 as const] }, out: { id: 'out', ways: [1 as const] } };
		lines[RIDDEN]!.platforms = { [BELOW]: [sides.in, sides.out], [ARENA]: [sides.in, sides.out] };
		const on = (way: 0 | 1) => at(set(RIDDEN, { lines }), BELOW, way);
		/** The game, left on the platform for trains going this way and opened again. With null there's one platform for both. */
		const waits = (way: 0 | 1 | null) => {
			kept.set('minor-delays.save', JSON.stringify({ version: 2, lit: [HOME, BELOW], camp: at(set(RIDDEN), BELOW).camp()! }));
			const game = new Game(world, art);
			game.start(canvas(), true);
			game.resize(1136, 520, { left: 0, right: 0, top: 0, buttons: 0 });
			// No line's files give a station two yet, so it gets them here.
			if (way !== null) { const { at, lines } = game.run!; lines[RIDDEN]!.platforms[BELOW] = [sides.in, sides.out]; at.platform = way ? 'out' : 'in'; }
			return game;
		};
		test('she can only leave the way the trains at hers go, by train or on foot', () => {
			for (const way of [0, 1] as const) {
				const [there, back] = [HOME, TOOL_AT].map((id, i) => ({ direction: (1 - i) as 0 | 1, to: i ? TOOL_AT : FAR, next: id })), [right, other] = way ? [there!, back!] : [back!, there!];
				expect(on(way).run.at.platform).toBe(way ? 'out' : 'in');
				expect([on(way).toward(way), on(way).toward(way ? 0 : 1)]).toEqual([right.next, null]);
				expect(board(on(way), other)).toBe(false);
				expect(board(on(way), right)).toBe(true);
			}
		});
		test('a train puts her at the platform for the way it\'s going', () => {
			for (const direction of [0, 1] as const) {
				const s = set(RIDDEN, { lines, line: OTHER, home: 'made-dock', lit: [] });
				s.run.at = stand(s.run.lines, RIDDEN, direction ? HOME : FAR);
				board(s, { direction, to: direction ? FAR : TOOL_AT });
				Object.assign(s.run.fight!, { growth: [], coming: [], left: 0.01, jolt: null, nextWave: 1e6 });
				for (let i = 0; i < 300 && s.run.phase === 'fight'; i++) s.step(STILL);
				expect(s.run.at).toEqual({ line: RIDDEN, station: ARENA, platform: direction ? 'out' : 'in' });
			}
		});
		test('the sign has only the trains that come to hers', async () => {
			for (const [way, to] of [[null, ['Quay', 'End']], [0, ['Quay']], [1, ['End']]] as const) {
				const game = waits(way);
				await vi.advanceTimersByTimeAsync(3000);
				expect(new Set(game.board.map((r) => r.to))).toEqual(new Set(to));
			}
		});
		test('trains both ways are in at once, each at its own platform, and with only one the second has to wait', async () => {
			/** The clock when the doors of a train to each of these open. */
			const opens = async (way: 0 | 1 | null, ...to: string[]) => {
				vi.setSystemTime(new Date('2026-06-10T16:02:30Z'));
				const game = waits(way), all = new Map<string, number>();
				for (let i = 0; i < 480 && all.size < to.length; i++) { await vi.advanceTimersByTimeAsync(250); const name = game.message.replace(/ train$/, ''); if (to.includes(name) && !all.has(name)) all.set(name, Date.now()); }
				return to.map((name) => all.get(name)! / 1e3);
			};
			const [[back], [out], both] = [await opens(0, 'Quay'), await opens(1, 'End'), (await opens(null, 'Quay', 'End')).sort((a, b) => a - b)];
			expect(Math.abs(back! - out!)).toBeLessThan(1);
			expect(both[0]).toBeCloseTo(back!, 0);
			expect(both[1]! - both[0]!).toBeGreaterThan(20);
		});
		test('a trip that\'s left there is taken up again on the same side', () => {
			const { kind, lit } = from(RIDDEN), camp = on(0).camp()!;
			expect(camp.at).toEqual({ line: RIDDEN, station: BELOW, platform: 'in' });
			expect(Shift.wake(content, camp, { kind, lines, lit })!.run.at).toEqual(camp.at);
			// With one platform there now, there's no such side.
			expect(Shift.wake(content, camp, { kind, lines: railsOf(world), lit })).toBeNull();
		});
	});
});

describe('what the finished game needs and this one can\'t do yet', () => {
	test.fails('she can ride every line that meets hers', () => expect([...ridden(world.lines, world.home).keys()]).toEqual([RIDDEN, OTHER]));
	// What it's called is up to whoever builds it. Home stays one platform until lines can be changed there, and so does the end of a line.
	test.fails('a station has a platform for each direction, and a way across', () => {
		const crosses = (s: Shift) => content.rooms[s.run.fight!.room]!.uses!.some((u) => (u.does as string) === 'cross');
		expect([...[BELOW, ARENA, FAR].map((id) => at(set(RIDDEN), id)), set(RIDDEN, { lights: true })].map(crosses)).toEqual([true, true, false, false]);
	});
	test.todo('the train across the way is there as it really is when she gets to it, even if it\'s halfway through its stop');
});
