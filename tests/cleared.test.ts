import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { type Beat, Conductor, type Scene } from '../src/music/conductor.ts';
import { bosses, sounds, tunes } from '../src/music/index.ts';
import { joined } from '../src/music/read.ts';
import { type Going, moment, Soundtrack } from '../src/play/music.ts';
import type { Speaker } from '../src/play/speaker.ts';
import { toEnd } from '../src/play/trial.ts';
import { beaten, goIn, through } from '../src/rules/beyond.ts';
import { bossMark, seen, vigor } from '../src/rules/boss.ts';
import type { Way } from '../src/rules/content.ts';
import type { Shift } from '../src/rules/shift.ts';
import { at, tuned, ways } from './bosses.ts';
import { beat, f, run, settle } from './rules.ts';

// The music on the way in to a boss, and on the way out of anywhere she's done with. The game's own rules say what happens, and what's checked is what
// would be played.

const { beyond, rooms, enemies } = fightContent;
const told = vi.hoisted(() => ({ scenes: [] as Scene[] }));
vi.mock('../src/play/band.ts', () => ({ Band: class { play(_: unknown, __: unknown, scene: Scene) { told.scenes.push(scene); } makeRoom() {} } }));
beforeEach(() => { vi.useFakeTimers({ toFake: ['performance'] }); });
afterEach(() => { vi.useRealTimers(); });

const done = (place: string) => [place, ...(beyond[place]!.boss ? [bossMark(place, beyond[place]!.boss!)] : [])];

/** Everything between the game and the notes, on a clock of its own. */
async function listen(s: Shift) {
	const clock = { currentTime: 1 }, music = new Soundtrack({ awake: true, context: clock, mix: {} } as unknown as Speaker), all = Object.values(bosses).reduce(joined, tunes.motor!), band = new Conductor(all, sounds), beats: (Beat & { at: number })[] = [], heard: { t: number; where: Scene['where']; awake: number }[] = [];
	const awake = () => f(s).growth.filter((e) => !e.dead && !e.nest && !e.asleep).length;
	music.load();
	await vi.dynamicImportSettled();
	let next = 1.05;
	const go = (seconds: number, { doors = null, each = () => {} }: { doors?: number | null; each?: () => void } = {}) => {
		for (let t = 0; t < seconds; t += 0.1) {
			s.run.health = s.run.full;
			each();
			run(s, 0.1);
			vi.advanceTimersByTime(100);
			clock.currentTime += 0.1;
			music.follow((): Going => ({ run: s.run, content: fightContent, next: null, stops: false, doors: doors === null ? null : Math.max(0, doors - t), load: undefined, ended: false }), () => [], 12);
			const scene = told.scenes.at(-1)!;
			heard.push({ t: clock.currentTime, where: scene.where, awake: awake() });
			while (next < clock.currentTime + 0.1) { const b = band.beat(scene, next); beats.push({ ...b, at: next }); next = b.until; }
		}
	};
	return { go, beats, heard, clock };
}
const sings = (b: Beat) => b.notes.some((n) => n.line || sounds[n.sound]!.is === 'voices');

describe('on the way in', () => {
	test('there are four of them to check', () => expect(ways.length).toBe(Object.values(enemies).filter((e) => e.tune).length));
	test.each(ways)('%s: nobody sings until it\'s up and its health is all there to see, and then they do', async (_, there) => {
		const s = there(), { go, beats, clock } = await listen(s), boss = () => f(s).boss!;
		expect([boss().id, boss().kind in enemies]).toEqual([null, true]);
		// Long enough to hear all of it asleep, where it does sleep.
		go(boss().riding || fightContent.rooms[f(s).room]!.does?.some((p) => p.do === 'expresses') ? 0 : 40, { each: () => { for (const e of f(s).growth) if (!e.nest) e.dead = true; Object.assign(f(s), { nextWave: 1e6 }); } });
		let shown = 0, up = 0;
		for (let i = 0; i < 200 && !up; i++) go(0.1, { each: () => { for (const e of f(s).growth) if (e.nest) e.health = 0; if (boss().wakes === null) Object.assign(f(s).player, { x: boss().x + 40, y: boss().y + 60 }); if (!shown && seen(f(s))) shown = clock.currentTime; if (boss().id !== null) up = clock.currentTime; } });
		go(4);
		const first = beats.find(sings)!;
		expect(up).toBeGreaterThan(0);
		// Its name's been up for a while by then.
		expect(up - shown).toBeGreaterThan(3);
		expect(first.piece).toBe('stage 1 starts');
		expect(Math.abs(first.at - up)).toBeLessThan(0.15);
		expect(vigor(f(s))).toBeGreaterThan(0.9);
	});
	test.each(ways)('%s: there\'s more to hear the closer she gets while it sleeps', (_, there) => {
		const s = there(), boss = f(s).boss!, { x, y } = boss;
		if (boss.riding) return;
		f(s).growth = f(s).growth.filter((e) => e.nest);
		const levels = [400, 280, 200, 120, 60].map((far) => { Object.assign(f(s).player, { x: x + far, y }); return moment({ run: s.run, content: fightContent, next: null, stops: false, doors: null, load: undefined, ended: false }, null)!.level; });
		expect(levels).toEqual([...levels].sort((a, b) => a - b));
		expect(levels.at(-1)! - levels[0]!).toBeGreaterThan(10);
	});
});

describe('on the way out', () => {
	const growing = (s: Shift, asleep: boolean) => { for (const e of f(s).growth) if (!e.nest) e.asleep = asleep; Object.assign(f(s), { nextWave: 1e6 }); s.run.beyond!.seconds = 0; };
	const music = (s: Shift, was: Scene['where'] | null = null) => moment({ run: s.run, content: fightContent, next: null, stops: false, doors: null, load: undefined, ended: false }, was)!;
	test.each(Object.keys(beyond))('%s: it\'s calm in every room once she\'s done with it, and a fight only when something\'s awake', (place) => {
		const s = at(place, done(place)), all = { ...beyond[place]!.rooms, ...beyond[place]!.turns?.rooms };
		for (const [room, ways] of Object.entries(all)) for (const way of [null, ...Object.keys(ways)] as (Way | null)[]) {
			s.run.beyond = { place, seconds: 0, taken: [], rooms: {} };
			goIn(fightContent, s.run, room, way);
			expect(beaten(fightContent, s.run)).toBe(true);
			growing(s, true);
			expect([room, music(s)]).toEqual([room, { where: 'lit', level: 0, late: 1 }]);
			f(s).growth.push({ ...structuredClone(f(s).growth[0] ?? { id: 1 }), nest: false, dead: false, asleep: false } as never);
			expect([room, music(s).where], room).toEqual([room, 'nests']);
			f(s).growth.at(-1)!.dead = true;
			expect([room, music(s, 'nests').where], room).toEqual([room, 'lit']);
		}
	});
	test('until she is done with it, it isn\'t', () => {
		for (const place of Object.keys(beyond).filter((id) => beyond[id]!.boss)) {
			const s = at(place, [place]);
			s.run.beyond = { place, seconds: 0, taken: [], rooms: {} };
			// Some are only the one room, and it's in there.
			const room = Object.keys(beyond[place]!.rooms).find((r) => !['in', 'end'].includes(rooms[r]!.fits!)) ?? beyond[place]!.in;
			goIn(fightContent, s.run, room, null);
			expect(music(s).where, place).toBe(rooms[room]!.lair ? 'boss' : 'nests');
		}
	});
	const place = Object.keys(beyond).find((id) => tuned(beyond[id]!.boss) && Object.keys(beyond[id]!.rooms).length > 4)!;
	/** The way back to the platform from the end of it, a room at a time. */
	const back = (): Way[] => { const all = beyond[place]!.rooms, far = new Map<string, Way[]>([[beyond[place]!.in, []]]); for (const [room, way] of far) for (const [from, doors] of Object.entries(all)) for (const [w, d] of Object.entries(doors)) if (d.to === room && !far.has(from)) far.set(from, [w as Way, ...way]); return far.get(Object.keys(all).find((r) => rooms[r]!.lair)!)!; };
	const up = (s: Shift) => { const { x, y } = rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!; Object.assign(f(s).player, { x, y }); settle(s).goUp(); expect(f(s).kind).toBe('stop'); };
	/** The most who come in, in any four beats, who weren't there in the eight before or any time since. */
	const most = (beats: Beat[]) => { const who = (b: Beat) => b.notes.map((n) => n.part).filter((p) => p !== 'trains'), met = new Set(beats.slice(0, 8).flatMap(who)); let all = 0; for (let i = 8; i + 4 <= beats.length; i += 4) { const more = new Set(beats.slice(i, i + 4).flatMap(who).filter((p) => !met.has(p))); all = Math.max(all, more.size); for (const p of more) met.add(p); } return all; };
	test.each([['a train a long way off', 100], ['a train nearly in', 12], ['no train', null]] as const)('from a dead boss to the platform with %s, it\'s never a fight and nobody jumps in', async (_, doors) => {
		const s = at(place, [place]);
		toEnd(s);
		const { go, beats, heard, clock } = await listen(s);
		beat(f(s));
		go(20, { each: () => { if (s.run.phase === 'choose') s.choose(s.run.offers[0]!); } });
		expect(beaten(fightContent, s.run)).toBe(true);
		for (const way of back()) { f(s).way = way; through(fightContent, s.run); go(4, { each: () => { Object.assign(f(s), { growth: [], nextWave: 1e6 }); } }); }
		const out = clock.currentTime;
		up(s);
		go(60, { doors });
		expect(heard.filter((h) => h.where === 'nests')).toEqual([]);
		const on = beats.findIndex((b) => b.at >= out);
		expect(most(beats.slice(on - 8))).toBeLessThan(3);
		expect(new Set(beats.slice(on - 8, on).flatMap((b) => b.notes.map((n) => n.part))).size).toBeLessThan(5);
		expect(new Set(beats.slice(on).flatMap((b) => b.notes.map((n) => n.part))).size).toBeGreaterThan(6);
	});
	test('if growth wakes on the way, the fight builds up and dies down', async () => {
		const s = at(place, done(place));
		s.run.beyond = { place, seconds: 0, taken: [], rooms: {} };
		const room = Object.keys(beyond[place]!.rooms).find((r) => rooms[r]!.fits !== 'end' && (rooms[r]!.holds ?? 0) > 5)!;
		goIn(fightContent, s.run, room, null);
		const { go, beats, heard, clock } = await listen(s), all = f(s).growth.filter((e) => !e.nest).slice(0, 3), still = () => { Object.assign(f(s), { nextWave: 1e6, growth: fighting ? all.map((e) => ({ ...e, asleep: false, stun: 1 })) : [] }); }; let fighting = false;
		go(12, { each: still });
		const from = clock.currentTime; fighting = true;
		go(14, { each: () => { still(); Object.assign(f(s).player, { safe: 9 }); } });
		const to = clock.currentTime; fighting = false;
		go(20, { each: still });
		const where = (a: number, b: number) => [...new Set(heard.filter((h) => h.t > a + 0.05 && h.t < b).map((h) => h.where))], size = (a: number) => new Set(beats.filter((b) => b.at >= a && b.at < a + 1.9).flatMap((b) => b.notes.map((n) => n.part))).size;
		expect([where(0, from), where(from, to), where(to + 9, to + 20)]).toEqual([['lit'], ['nests'], ['lit']]);
		expect([size(from + 0.5) < 5, size(to - 2) > size(from + 0.5) + 1]).toEqual([true, true]);
	});
});
