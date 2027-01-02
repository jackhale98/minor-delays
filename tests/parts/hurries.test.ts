import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { hit } from '../../src/rules/hits.ts';
import { alone, between, catches, COMPANY, HEADS, type Hurries, lit, MOUTH, open, soon, wrong } from '../../src/rules/parts/hurries.ts';
import { lets, misses, softens } from '../../src/rules/parts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { goIn, leaveRoom } from '../../src/rules/beyond.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.nests && r.does?.some((p) => p.do === 'hurries'))!, PART = partOf(ROOM, 'hurries'), AT = Object.keys(fightContent.beyond).find((id) => fightContent.rooms[fightContent.beyond[id]!.in] === ROOM)!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room): Hurries => ({ ...PART, sign: room.width / 2, ways: [Math.max(60, room.width * 0.2), Math.min(room.width - 60, room.width * 0.8)] }));

const still = { health: 1e4, full: 1e4, timer: 1e6, second: 1e6, stun: 0 };
/** In the lobby with its nests, which do nothing, and the crowd round them. A train's this long off, on this side. */
function there(left = 1e3, way = 0) {
	const s = arrive(AT), here = hereOf(s, 'hurries');
	Object.assign(s.run, { health: 100, full: 100, powers: {} });
	const go = (seconds: number, input = STILL): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { Object.assign(f(s).player, { fire: 9, safe: 0 }); f(s).coming = []; s.step(input); all.push(...f(s).happened); } return all; };
	here.now.left = 1e3;
	place(s, 30, ROOM.bottom - 6);
	go(STEP);
	f(s).growth = f(s).growth.filter((e) => e.nest);
	for (const e of f(s).growth) Object.assign(e, still);
	Object.assign(here.now, { left, way, turn: 1 });
	return { s, here, go, door: (to: number, off = 50) => place(s, PART.ways[to]!, ROOM.top + MOUTH.y + off), dash: (x = 0, y = -1) => go(0.3, { x, y, dash: true }) };
}
const doing = (all: ReturnType<typeof there>, is: string) => all.here.now.folk!.filter((w) => w.is === is).length;

describe('the sign', () => {
	test('there\'s a light that way for a good while before it says anything, and nobody takes any notice', () => {
		const all = there(PART.warns + 0.05);
		expect(lit(all.here)).toBe(false);
		expect(rang(all.go(0.1), PART.sounds!.warns!)).toBe(1);
		expect([lit(all.here), open(all.here)]).toEqual([true, false]);
		all.go(PART.warns - 0.3);
		expect(doing(all, 'waits')).toBe(all.here.now.folk!.length);
	});
	test('it lights once the doors are open, they all run for it at once, and nobody gets there', () => {
		const all = there(0.05), many = all.here.now.folk!.length, rush = all.go(0.1);
		expect([open(all.here), rang(rush, PART.sounds!.comes!), doing(all, 'runs')]).toEqual([true, 1, many]);
		const over = all.go(PART.stands + 0.2);
		expect([rang(over, PART.sounds!.over!), rang(over, PART.sounds!.on!)]).toEqual([1, 0]);
		all.go(6);
		expect(all.here.now.folk!.length).toBeGreaterThanOrEqual(many);
		expect(doing(all, 'waits')).toBe(all.here.now.folk!.length);
	});
	test('the same way never comes up more than twice running', () => {
		const all = there(0.1), ways: number[] = [];
		for (let i = 0; i < 24; i++) { all.here.now.left = PART.warns + STEP / 2; all.go(0.05); ways.push(all.here.now.way); all.here.now.left = 100; }
		expect(ways.some((w, i) => i > 1 && w === ways[i - 1] && w === ways[i - 2])).toBe(false);
		expect(new Set(ways).size).toBe(2);
	});
});

describe('when she runs for it', () => {
	test.each([0, 1])('toward the light on side %i they all go after her, get on, and are gone', (way) => {
		const all = there(3, way), many = all.here.now.folk!.length;
		all.door(way);
		all.dash();
		expect([all.here.now.led, doing(all, 'runs')]).toEqual([true, many]);
		place(all.s, 30, ROOM.bottom - 6);
		const heard = all.go(3 + PART.stands + 0.2);
		expect(rang(heard, PART.sounds!.on!)).toBe(1);
		expect(all.here.now.on).toBeGreaterThanOrEqual(many);
		expect(all.here.now.folk!.length).toBeLessThan(COMPANY);
	});
	test('whatever was after her goes too', () => {
		const all = there(3), e = put(all.s, CRAWLER, PART.ways[0]! + 60, ROOM.top + 50, { stun: 0 });
		all.door(0);
		all.dash();
		place(all.s, 30, ROOM.bottom - 6);
		all.go(3.2);
		expect(f(all.s).growth.find((o) => o.id === e.id)).toBeUndefined();
	});
	test('at a dark one a few of them look, and nobody goes', () => {
		const all = there(3, 1);
		all.door(0);
		const heard = all.dash();
		expect([all.here.now.led, all.here.now.heads?.way, rang(heard, PART.sounds!.heads!), doing(all, 'runs')]).toEqual([false, 0, 1, 0]);
		all.go(HEADS.lasts);
		expect(all.here.now.heads).toBeNull();
	});
	test('walking up to the light is nothing to anybody, and nor is dashing away from it', () => {
		const all = there(4);
		all.door(0);
		all.go(0.4, { x: 0, y: -1 });
		all.door(0, 30);
		all.dash(0, 1);
		expect([all.here.now.led, doing(all, 'runs')]).toEqual([false, 0]);
	});
});

describe('the crowd', () => {
	test('with one of them in the way a nest gets less than a third of it, and nobody else is hurt', () => {
		const all = there(), { s, here } = all, e = f(s).growth[0]!, w = here.now.folk!.find((o) => o.is === 'waits' && o.y > e.y)!;
		place(s, e.x + (w.x - e.x) * 4, e.y + (w.y - e.y) * 4);
		expect(catches(sim(s), here, e, f(s).player)).toBeDefined();
		expect(softens(sim(s), e)).toBe(PART.among);
		const was = e.health;
		hit(sim(s), e, 10);
		expect(was - e.health).toBeCloseTo(10 * PART.among);
		here.now.folk = [];
		expect(between(here, f(s).player, e)).toBeUndefined();
		expect(softens(sim(s), e)).toBe(1);
	});
	test('once they\'re gone the nests only stare after them: nothing comes out, and they don\'t spit', () => {
		const all = there(), { s, here } = all, e = f(s).growth[0]!, kind = s.content.enemies[CRAWLER]!;
		expect([alone(sim(s), here), lets(sim(s), kind), misses(sim(s), e)]).toEqual([false, true, false]);
		here.now.folk = here.now.folk!.slice(0, COMPANY - 1);
		expect([alone(sim(s), here), lets(sim(s), kind), misses(sim(s), e)]).toEqual([true, false, true]);
	});
	test('whoever they\'re about to run over can see it coming, and gets hurt if she stays there', () => {
		const all = there(0.05), { s, here } = all;
		const to = { x: PART.ways[0]!, y: ROOM.top + 26 };
		expect(soon(sim(s), here, to)).toBe(Infinity);
		place(s, to.x, to.y);
		all.go(0.1);
		expect(soon(sim(s), here, to)).toBeGreaterThan(1);
		const { health } = s.run;
		all.go(PART.turns + 1.6);
		expect(s.run.health).toBeLessThan(health);
		expect(s.run.log.hurtBy.crowd).toBeGreaterThan(0);
	});
	test('somebody else comes in off the street, until there are as many as there were', () => {
		const all = there();
		all.here.now.folk = [];
		all.go(PART.joins + 0.2);
		expect(all.here.now.folk!.length).toBe(1);
		all.go(PART.joins * (PART.many + 2));
		expect(all.here.now.folk!.length).toBe(PART.many);
	});
	test('they give up a few at a time, so there\'s an end to it however she goes about it', () => {
		const all = there();
		all.here.now.turn = 2 + Math.ceil(PART.many / PART.quits);
		all.go(12);
		expect(all.here.now.folk!.length).toBe(0);
	});
	test('they all walk out once the nests are gone, and there\'s nobody there with the lights on', () => {
		const all = there();
		light(all.s);
		for (let i = 0; i < 400; i++) all.s.step(STILL);
		expect(hereOf(all.s, 'hurries').now.folk).toEqual([]);
	});
	test('if she goes down and comes back nobody\'s stuck down there', () => {
		const all = there(6), { s } = all, room = f(s).room, e = put(s, CRAWLER, PART.ways[0]! + 40, ROOM.top + 30, { stun: 0 });
		all.door(0);
		all.dash();
		place(s, 30, ROOM.bottom - 6);
		all.go(2.6);
		expect(f(s).growth.find((o) => o.id === e.id)?.under).toBe(true);
		leaveRoom(s.run, f(s));
		goIn(s.content, s.run, room, null);
		s.step(STILL);
		expect(f(s).growth.some((o) => o.under)).toBe(false);
		expect(hereOf(s, 'hurries').now.folk!.length).toBe(PART.many);
	});
});

test('what\'s wrong in its file is said', () => {
	const says = (more: Partial<Hurries>, room: typeof ROOM | null = ROOM) => wrong(fightContent, { ...PART, ...more }, room);
	expect(says({})).toEqual([]);
	expect(says({}, null)).toHaveLength(1);
	expect(says({ ways: [10, 200] })).toHaveLength(1);
	expect(says({ names: ['Ashmont'] })).toHaveLength(1);
	expect(says({ among: 2 })).toHaveLength(1);
	expect(says({ every: PART.warns })).toHaveLength(1);
});
