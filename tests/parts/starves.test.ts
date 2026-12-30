import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { hit } from '../../src/rules/hits.ts';
import { helps, slows, softens, soon, wants, wrong } from '../../src/rules/parts.ts';
import { NEAR, type Starves } from '../../src/rules/parts/starves.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.kind === 'station' && r.does?.some((p) => p.do === 'starves'))!, PART = partOf(ROOM, 'starves'), AT = ROOM.at as string;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room) => fitted(room, (left, top, right, bottom): Starves => ({ ...PART, where: [left, top, right, bottom], plug: { x: right, y: bottom } })));

describe('the half that was never wired', () => {
	const [LEFT, TOP, RIGHT] = PART.where as [number, number, number, number], IN = { x: RIGHT - 60, y: TOP + 50 }, OUT = { x: RIGHT + 60, y: TOP + 50 };
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6 };
	/** Off the train there, with nothing about. */
	const alone = () => { const s = arrive(AT); Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { x: ROOM.width - 20, y: TOP + 24, timer: 1e6, second: 1e6, health: 1e6 })), coming: [], nextWave: 1e6 }); return { s, here: hereOf(s, 'starves') }; };
	const quiet = (s: Shift, seconds: number) => { for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9, safe: 9 }); s.step(STILL); } };

	test('whatever hits growth hurts it more in there, and no more than usual outside', () => {
		const { s } = alone(), weak = put(s, CRAWLER, IN.x, IN.y, still), usual = put(s, CRAWLER, OUT.x, OUT.y, still);
		for (const e of [weak, usual]) hit(sim(s), e, 10, { place: true });
		expect([200 - weak.health, 200 - usual.health]).toEqual([10 * PART.times, 10]);
	});
	test('a hit that counts for more says so, and so does what finishes it off', () => {
		const { s } = alone(), told = (e: Growth, damage: number) => { f(s).happened = []; hit(sim(s), e, damage, { place: true }); return f(s).happened.flatMap((h) => (h.type === 'hit' || h.type === 'die' ? [[h.type, !!h.weak]] : [])); };
		for (const [at, weak] of [[IN, true], [OUT, false]] as const) { const e = put(s, CRAWLER, at.x, at.y, still); expect([...told(e, 10), ...told(e, 500)]).toEqual([['hit', weak], ['hit', weak], ['die', weak]]); }
	});
	test('a nest that grew in there is weaker too', () => {
		const { s } = alone(), nest = put(s, 'nest', IN.x, IN.y, { ...still, nest: true });
		hit(sim(s), nest, 10, { place: true });
		expect(200 - nest.health).toBe(10 * PART.times);
	});
	test('it\'s slower in there', () => {
		const { s } = alone(), [weak, usual] = [IN, OUT].map((at) => put(s, CRAWLER, at.x, at.y, { ...still, stun: 0 }));
		expect([slows(sim(s), weak!), slows(sim(s), usual!)]).toEqual([PART.pace, 1]);
	});
	test('whatever\'s overhead has the ceiling to feed on', () => {
		const { s } = alone(), kind = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'hang')!, up = put(s, kind, IN.x, IN.y, still);
		expect([softens(sim(s), up), slows(sim(s), up)]).toEqual([1, 1]);
	});
	test('it never does anything to her', () => {
		const { s } = alone(), was = s.run.health;
		place(s, IN.x, IN.y);
		quiet(s, 6);
		expect([s.run.health, soon(sim(s), IN)]).toEqual([was, []]);
	});
	/** Beside the plug, with it out. */
	const pulled = () => { const all = alone(), { s } = all; place(s, PART.plug.x + 10, PART.plug.y); s.press(); return all; };
	test('she can pull the plug from beside it, and nowhere else', () => {
		const { s, here } = alone();
		place(s, PART.plug.x + 80, PART.plug.y);
		expect(s.near).toBe(null);
		place(s, PART.plug.x + 10, PART.plug.y);
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
		s.press();
		expect([here.now.out, s.near, s.run.health]).toEqual([0, null, s.run.full]);
	});
	test.each([['from a step away', 0.9, 0, true], ['from two steps away', 1.2, 0, false], ['from just in front of it', 0, 0.9, true], ['from well in front of it', 0, 1.2, false]])('%s, she can or can\'t reach it', (_, wide, deep, can) => {
		const { s } = alone();
		place(s, PART.plug.x + NEAR.wide * wide, PART.plug.y + NEAR.deep * deep);
		expect(!!s.near).toBe(can);
	});
	test('she can reach it from anywhere behind it', () => {
		const { s } = alone();
		place(s, PART.plug.x + 10, TOP + 4);
		expect(s.near).toMatchObject({ does: 'press' });
	});
	test('pulling it says what the dark does', () => {
		const { s } = alone();
		place(s, PART.plug.x + 10, PART.plug.y);
		s.press();
		s.step(STILL);
		expect(f(s).happened).toContainEqual(expect.objectContaining({ type: 'hint', of: 'starves', says: PART.hint, once: false }));
	});
	test('with it out, growth and nests are weak wherever they are', () => {
		const { s } = pulled(), e = put(s, CRAWLER, OUT.x + 100, OUT.y, still), nest = put(s, 'nest', OUT.x + 60, OUT.y, { ...still, nest: true });
		for (const one of [e, nest]) hit(sim(s), one, 10, { place: true });
		expect([200 - e.health, 200 - nest.health, slows(sim(s), e)]).toEqual([10 * PART.times, 10 * PART.times, PART.pace]);
	});
	test('the nearest that can walk goes and plugs it back in', () => {
		const { s, here: { now } } = pulled(), walker = { ...still, stun: 0 }, near = put(s, CRAWLER, PART.plug.x + 130, PART.plug.y, walker), more = put(s, CRAWLER, PART.plug.x + 220, PART.plug.y, walker);
		place(s, PART.plug.x + 60, TOP + 6);
		quiet(s, 0.1);
		expect([now.goes, wants(sim(s), near), wants(sim(s), more)]).toEqual([near.id, PART.plug, null]);
		for (let t = 0; now.out !== null && t < 20; t += 0.1) quiet(s, 0.1);
		expect([now.out, now.goes, now.cools > PART.cools - 0.2, Math.hypot(near.x - PART.plug.x, near.y - PART.plug.y) < 14]).toEqual([null, null, true, true]);
	});
	test('if she sees to that one, the next goes', () => {
		const { s, here: { now } } = pulled(), [near, next] = [130, 200].map((far) => put(s, CRAWLER, PART.plug.x + far, PART.plug.y, still));
		quiet(s, 0.1);
		expect(now.goes).toBe(near!.id);
		f(s).growth = f(s).growth.filter((e) => e !== near);
		quiet(s, 0.1);
		expect(now.goes).toBe(next!.id);
	});
	test('it\'s never in again too soon for it to have been worth pulling', () => {
		const { s, here: { now } } = pulled();
		put(s, CRAWLER, PART.plug.x + 4, PART.plug.y, { ...still, stun: 0 });
		quiet(s, PART.least - 0.1);
		expect(now.out).not.toBe(null);
		quiet(s, 0.5);
		expect(now.out).toBe(null);
	});
	test('it\'s in again in the end with nothing there to do it, and she can\'t pull it again right away', () => {
		const { s, here: { now } } = pulled();
		quiet(s, PART.most - 0.1);
		expect([now.goes, now.out === null]).toEqual([null, false]);
		quiet(s, 0.3);
		expect([now.out, s.near]).toEqual([null, null]);
		quiet(s, PART.cools);
		expect(s.near?.does).toBe('press');
	});
	test('the bots go over to it while there\'s a nest to use it on', () => {
		const { s, here: { now } } = alone();
		place(s, PART.plug.x + 60, PART.plug.y);
		expect(helps(sim(s))).toMatchObject([PART.plug]);
		now.out = 1;
		expect(helps(sim(s))).toEqual([]);
	});
	test('with the lights on it\'s the same as anywhere else', () => {
		const { s } = alone();
		light(s);
		const e = put(s, CRAWLER, LEFT + 60, IN.y, still);
		expect([softens(sim(s), e), slows(sim(s), e), s.near?.does === 'press']).toEqual([1, 1, false]);
	});
});

describe('the check catches', () => {
	const say = (change: Partial<Starves>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join('\n');
	test('nothing\'s wrong with this one', () => expect(say({})).toBe(''));
	test.each<[string, Partial<Starves>, string]>([
		['a part with no wires that\'s the wrong way round', { where: [260, 66, 0, 174] }, 'in that order'],
		['one that goes off the edge of the floor', { where: [0, 40, 260, 174] }, 'it\'s floor'],
		['a room with no wires at all', { where: [0, 66, 560, 174] }, 'has to have some wires'],
		['a plug where nobody can get to it', { plug: { x: 280, y: 30 } }, 'she can get to'],
		['a plug under a nest', { plug: { ...ROOM.nests!.at![0]! } }, 'in the way of its plug'],
		['one that\'s out for longer at the least than at the most', { least: 9, most: 4 }, 'at the least'],
		['growth that\'s stronger in there', { times: 0.5 }, 'counts for more than once']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
	test('no wires along a stretch of line', () => expect(say({}, null)).toContain('part of a room'));
});
