import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { hit } from '../../src/rules/hits.ts';
import { helps, led, softens, soon, wrong } from '../../src/rules/parts.ts';
import { type Blows, BUILDS } from '../../src/rules/parts/blows.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.kind === 'station' && r.does?.some((p) => p.do === 'blows'))!, PART = partOf(ROOM, 'blows'), AT = ROOM.at as string;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room): Blows => ({ ...PART, fans: [room.width / 3, room.width * 2 / 3] }));

describe('the fans along the back wall', () => {
	const X = 246, TOP = ROOM.top, FRONT = ROOM.bottom, still = { health: 1e4, full: 1e4, timer: 1e6, second: 1e6 };
	/** Off the train there, with nothing about but a nest at the far end, and the wind this many seconds from starting. */
	const alone = (left = -BUILDS) => {
		const s = arrive(AT), here = hereOf(s, 'blows');
		Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).slice(0, 1).map((e) => Object.assign(e, { x: ROOM.width - 20, y: TOP + 4, ...still })), coming: [], nextWave: 1e6 });
		s.run.health = s.run.full;
		Object.assign(here.now, { left, much: left <= -BUILDS ? 1 : 0 });
		place(s, X, TOP + 40);
		return { s, here };
	};
	const go = (s: Shift, seconds: number, x = 0, y = 0) => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { f(s).player.fire = 9; s.step({ ...STILL, x, y }); all.push(...f(s).happened); } return all; };
	const { sounds } = PART;

	test('they get up to speed first, then there\'s wind, and then they stop', () => {
		const { s, here } = alone(PART.warns + 0.5);
		const warned = go(s, PART.warns);
		expect([rang(warned, sounds!.warns!), rang(warned, sounds!.comes!), here.now.much]).toEqual([1, 0, 0]);
		const blew = go(s, 0.5 + BUILDS + 0.1);
		expect([rang(blew, sounds!.comes!), here.now.much]).toEqual([1, 1]);
		expect(rang(go(s, PART.lasts - BUILDS), sounds!.over!)).toBe(1);
		expect([here.now.much, here.now.left > PART.warns]).toEqual([0, true]);
	});
	test('it builds up over a moment', () => { const { s, here } = alone(0.01); go(s, BUILDS / 2); expect(here.now.much).toBeGreaterThan(0.3); expect(here.now.much).toBeLessThan(0.7); });
	test('nothing moves until there\'s wind', () => {
		const { s } = alone(PART.warns), e = put(s, CRAWLER, X + 90, TOP + 20, { ...still, stun: 99 });
		go(s, PART.warns - 0.1);
		expect(e.y).toBe(TOP + 20);
	});
	test('it takes growth to the front edge and no farther, the small ones first', () => {
		const { s } = alone(), [small, big] = ['small-fry', 'door-holder'].map((kind) => put(s, kind, X + 120, TOP + 10, { ...still, stun: 99 }));
		go(s, 0.8);
		expect(small!.y).toBeGreaterThan(big!.y);
		expect(big!.y).toBeGreaterThan(TOP + 12);
		go(s, 2.5);
		expect(small!.y).toBeLessThanOrEqual(FRONT);
		expect(small!.y).toBeGreaterThan(FRONT - 8);
	});
	test('a nest stays where it grew, and so does whatever\'s overhead', () => { const { s } = alone(), stays = ['nest', 'straphanger'].map((kind, i) => put(s, kind, X + 90 + i * 60, TOP + 30, { ...still, nest: kind === 'nest' })); go(s, 2); expect(stays.map((e) => e.y)).toEqual([TOP + 30, TOP + 30]); });
	test('bait and cells go with it, and stop where she can still get to them', () => {
		const { s } = alone();
		f(s).bait = { x: X + 150, y: TOP + 20, left: 99 };
		f(s).hearts = [{ x: X - 150, y: TOP + 20, left: 99 }];
		go(s, PART.lasts - BUILDS - 0.1);
		const { bait, hearts: [cell] } = f(s);
		for (const { y } of [bait!, cell!]) { expect(y).toBeGreaterThan(TOP + 60); expect(y).toBeLessThan(FRONT - 4); }
	});
	test('it never moves her while she stands still', () => { const { s } = alone(); go(s, 3); expect(f(s).player.y).toBe(TOP + 40); });
	test('she can always walk against it', () => {
		const { s } = alone();
		place(s, X, FRONT - 10);
		go(s, 1.5, 0, -1);
		expect(f(s).player.y).toBeLessThan(FRONT - 40);
	});
	test('she\'s faster with it than against it', () => {
		const went = [1, -1].map((way) => { const { s } = alone(); place(s, X, TOP + 54); go(s, 0.4, 0, way); return Math.abs(f(s).player.y - TOP - 54); });
		expect(went[0]! - went[1]!).toBeCloseTo(PART.leans * 0.4 * 2, 0);
	});
	test('it never takes her into growth that\'s in front of her', () => {
		const { s } = alone(), across = (near: boolean) => { place(s, X, TOP + 40); f(s).growth = f(s).growth.filter((e) => e.nest); if (near) put(s, CRAWLER, X + 6, TOP + 54, { ...still, stun: 99, asleep: false }); s.run.health = s.run.full; go(s, 0.05, 1); return f(s).player.y; };
		expect(across(false)).toBeGreaterThan(TOP + 40);
		expect(across(true)).toBe(TOP + 40);
	});
	test('what she fires goes that way, and what already does goes faster', () => {
		const { s } = alone(), shot = (vx: number, vy: number) => { const o = { x: X, y: TOP + 30, vx, vy, damage: 1, left: 0.3, passed: [], through: 0, keeps: 1 }; f(s).shots.push(o as never); return o; }, [side, down, up] = [shot(270, 0), shot(0, 270), shot(0, -270)];
		go(s, 0.15);
		expect([side!.vy > 40, side!.vx, down!.vy > 330, up!.vy > -270]).toEqual([true, 270, true, true]);
	});
	test('a hit counts for more with the wind behind it, on nests too, and only then', () => {
		const { s, here } = alone(), at = (y: number, more = {}) => put(s, CRAWLER, X + 60, y, { ...still, stun: 99, ...more }), took = (e: ReturnType<typeof at>) => { hit(sim(s), e, 10, { place: true }); return 1e4 - e.health; };
		expect([took(at(TOP + 90)), took(at(TOP + 90, { nest: true })), took(at(TOP + 10)), took(at(TOP + 44))]).toEqual([10 * PART.times, 10 * PART.times, 10, 10]);
		here.now.much = 0;
		expect(took(at(TOP + 90))).toBe(10);
	});
	test('it says what it does the first time they start, once there\'s wind', () => {
		const { s } = alone(PART.warns), says = (all: Happened[]) => all.filter((h) => h.type === 'hint');
		expect(says(go(s, PART.warns - 0.1))).toEqual([]);
		expect(says(go(s, 0.3))).toMatchObject([{ of: 'blows', says: PART.hint, once: false }]);
	});
	test('it never hurts her, and what\'s blown about isn\'t stuck', () => {
		const { s, here } = alone(), e = put(s, CRAWLER, X + 60, TOP + 60, still);
		expect([soon(sim(s), { x: X, y: FRONT - 5 }), led(sim(s), e)]).toEqual([[], true]);
		here.now.much = 0;
		expect(led(sim(s), e)).toBe(false);
	});
	test('the bots go and stand between the fans and a nest once they start, and not before', () => {
		const { s, here } = alone(PART.warns + 1), nest = f(s).growth[0]!;
		Object.assign(nest, { x: 300, y: FRONT - 20 });
		place(s, 300, FRONT - 50);
		expect(helps(sim(s))).toEqual([]);
		here.now.left = PART.warns - 0.1;
		const [to] = helps(sim(s));
		expect([to!.y < nest.y - 14, Math.abs(to!.x - nest.x) <= 50]).toEqual([true, true]);
		place(s, to!.x, TOP + 10);
		nest.y = TOP + 90;
		expect(helps(sim(s))).toEqual([]);
	});
	test('with the lights on there\'s no wind', () => {
		const { s, here } = alone(-1);
		light(s);
		go(s, PART.every + PART.warns + 2);
		const e = put(s, CRAWLER, X, FRONT - 5, still);
		expect([here.now.much, softens(sim(s), e)]).toEqual([0, 1]);
	});
});

describe('the check catches', () => {
	const say = (change: Partial<Blows>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join('\n');
	test('nothing\'s wrong with this one', () => expect(say({})).toBe(''));
	test.each<[string, Partial<Blows>, string]>([
		['wind from nowhere', { fans: [] }, 'some fans'],
		['a fan past the end of the wall', { fans: [40, 700] }, 'on the wall'],
		['more wind than she can walk against', { leans: 60, pushes: 90 }, 'she can spare'],
		['wind that takes her along as fast as growth', { leans: 30, pushes: 30 }, 'faster than it does her'],
		['a hit that counts for less with the wind', { times: 0.5 }, 'at the least']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
	test('no wind along a stretch of line', () => expect(say({}, null)).toContain('across a room'));
});
