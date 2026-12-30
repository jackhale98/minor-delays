import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { called, over, type Steams } from '../../src/rules/parts/steams.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { did, f, light, put, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.kind === 'station' && r.does?.some((p) => p.do === 'steams'))!, PART = partOf(ROOM, 'steams'), AT = ROOM.at as string;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const { from: _, ...ANYWHERE } = PART;
everywhere((room) => fitted(room, (left, top, right, bottom): Steams => ({ ...ANYWHERE, blows: [[left, top, right, bottom]] })));

describe('the locomotive', () => {
	/** Off the train there, with nests out of the way that make nothing, and nothing else about. */
	const alone = () => {
		const s = arrive(AT), here = hereOf(s, 'steams');
		Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { x: 540, y: 90, timer: 1e6, second: 1e6, health: 1e6 })), coming: [], nextWave: 1e6 });
		s.run.health = s.run.full = 100;
		return { s, here };
	};
	type There = ReturnType<typeof alone>;
	/** Some seconds of it with her standing there and holding her fire. */
	const quiet = ({ s }: There, seconds: number, each: () => void = () => {}): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9, safe: 0 }); s.step(STILL); all.push(...f(s).happened); each(); } return all; };
	/** Beside it, and well away from it. */
	const [[LEFT, TOP, RIGHT]] = PART.blows as [[number, number, number, number]], BY = { x: RIGHT - 30, y: TOP + 14 }, AWAY = { x: RIGHT + 60, y: TOP + 40 };
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6 };
	/** Whistling, this long before it blows, with her beside it. */
	const whistling = (left = PART.warns) => { const all = alone(); place(all.s, BY.x, BY.y); Object.assign(all.here.now, { left }); return all; };

	test('it gets steam up while she stands by it, and whistles once it\'s full', () => {
		const all = alone(), { s, here: { now }, here } = all;
		place(s, BY.x, BY.y);
		const heard = quiet(all, PART.takes - 0.1);
		expect([now.left, now.has > PART.takes * 0.9, rang(heard, PART.sounds!.warns!)]).toEqual([null, true, 0]);
		expect([rang(quiet(all, 0.2), PART.sounds!.warns!), called(here)]).toEqual([1, true]);
	});
	test('it goes down again when she steps away, and never whistles by itself', () => {
		const all = alone(), { s, here: { now } } = all;
		place(s, BY.x, BY.y);
		quiet(all, PART.takes * 0.6);
		const { has } = now;
		place(s, AWAY.x, AWAY.y);
		quiet(all, 1);
		expect(now.has).toBeLessThan(has * 0.8);
		const heard = quiet(all, 40);
		expect([now.has, now.left, rang(heard, PART.sounds!.warns!)]).toEqual([0, null, 0]);
	});
	test('it costs her a cell if she\'s still there when it blows, and only the one', () => {
		const all = whistling(), { s, here } = all, heard = quiet(all, PART.warns - 0.05);
		expect([s.run.health, did(heard, 'hurt')]).toEqual([100, 0]);
		const steam = quiet(all, PART.lasts + 0.2, () => { place(s, BY.x, BY.y); });
		expect([s.run.health, rang(steam, PART.sounds!.comes!), here.now.left]).toEqual([99, 1, null]);
		expect(s.run.log.hurtBy).toEqual({ [PART.from!.thing]: 1 });
	});
	test('from anywhere in it she can walk clear between the whistle and the steam', () => {
		const spots = PART.blows.flatMap(([l, t, r, b]) => [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].flatMap((i) => [0.1, 0.5, 0.9].map((j) => ({ x: l + (r - l) * i, y: t + (b - t) * j })))).filter(({ x, y }) => !ROOM.things.some(({ box }) => box && x > box[0] - 6 && x < box[2] + 6 && y > box[1] - 6 && y < box[3] + 6));
		expect(spots.length).toBeGreaterThan(12);
		for (const spot of spots) {
			const all = whistling(), { s } = all;
			f(s).growth = [];
			place(s, spot.x, spot.y);
			// Three quarters of a second to notice, and then the nearest way out.
			quiet(all, 0.75);
			const outs = [{ x: spot.x, y: TOP - 8 }, { x: spot.x, y: PART.blows.at(-1)![3] + 7 }, { x: LEFT - 8, y: spot.y }, { x: RIGHT + 8, y: spot.y }].filter(({ x, y }) => !ROOM.things.some(({ box }) => box && Math.min(x, spot.x) < box[2] && Math.max(x, spot.x) > box[0] && Math.min(y, spot.y) < box[3] && Math.max(y, spot.y) > box[1])).sort((a, b) => apart(a, spot) - apart(b, spot));
			for (let t = 0; t < PART.warns + PART.lasts; t += 1 / 60) { const { player: p } = f(s), d = apart(outs[0]!, p); s.step(d < 1 ? STILL : { x: (outs[0]!.x - p.x) / d, y: (outs[0]!.y - p.y) / d }); }
			expect([spot, s.run.health]).toEqual([spot, 100]);
		}
	});
	test('growth that hears the whistle hurries over, stops to look up at it, and gets the steam', () => {
		const all = whistling(), { s, here } = all, near = put(s, CRAWLER, RIGHT + 50, 130, { ...still, stun: 0 }), far = put(s, CRAWLER, ROOM.width - 16, 150, { ...still, stun: 0 }), nest = put(s, 'nest', LEFT + 14, TOP + 40, { ...still, nest: true });
		const was = far.x;
		place(s, 60, 90);
		quiet(all, PART.warns - 0.05);
		expect([over(PART.blows, near), near.stun > 0, near.health, nest.health, called(here)]).toEqual([true, true, 200, 200, true]);
		// The other's only after her.
		expect([over(PART.blows, far), was - far.x < 52 * PART.warns]).toEqual([false, true]);
		far.stun = 1e6;
		quiet(all, PART.lasts);
		expect([near.health, nest.health, far.health]).toEqual([200 - PART.damage, 200 - PART.damage, 200]);
	});
	test('whatever\'s overhead is out of its reach, and so is anybody past the end of it', () => {
		const all = whistling(0.1), { s } = all, kind = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'hang')!, up = put(s, kind, LEFT + 60, TOP + 20, still), past = put(s, CRAWLER, RIGHT + 6, 100, { ...still, stun: 1e6 });
		place(s, 60, 160);
		quiet(all, 1);
		expect([up.health, past.health]).toEqual([200, 200]);
	});
	test('the warning and the bots go by where the steam will be', () => {
		const { s, here } = whistling(1.2);
		expect(soon(sim(s), BY)).toEqual([{ left: 1.2, still: false }]);
		expect([soon(sim(s), AWAY), soon(sim(s), { x: BY.x, y: TOP - 8 })]).toEqual([[], []]);
		here.now.left = null;
		expect(soon(sim(s), BY)).toEqual([]);
	});
	test('it\'s somewhere to be with a crowd after her, or a nest that grew right by it, and not otherwise', () => {
		const { s, here } = alone();
		place(s, AWAY.x, AWAY.y);
		expect(helps(sim(s))).toEqual([]);
		for (let i = 0; i < 5; i++) put(s, CRAWLER, AWAY.x + 40, 90 + i * 14, still);
		const [spot] = helps(sim(s));
		expect(over(PART.blows, spot!)).toBe(true);
		// Out from there is a short walk.
		expect(Math.min(spot!.x - LEFT, RIGHT - spot!.x) / SPEED.walk).toBeLessThan(0.5);
		here.now.left = 1;
		expect(helps(sim(s))).toEqual([]);
		here.now.left = null;
		f(s).growth = [];
		put(s, 'nest', LEFT + 14, TOP + 40, { ...still, nest: true });
		expect(helps(sim(s)).length).toBeGreaterThan(0);
	});
	test('with the lights on it never gets any steam up, and what it had is gone', () => {
		const all = whistling(0.5), { s, here: { now } } = all;
		light(s);
		place(s, BY.x, BY.y);
		quiet(all, 8, () => { if (s.run.fight) place(s, BY.x, BY.y); });
		expect([now.has, now.left, s.run.health]).toEqual([0, null, 100]);
	});
});

describe('the check catches', () => {
	const say = (change: Partial<Steams>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join('\n');
	test('nothing\'s wrong with this one', () => expect(say({})).toBe(''));
	test.each<[string, Partial<Steams>, string]>([
		['steam out of something that isn\'t there', { from: { thing: 'street-barrier', x: 0, y: 0 } }, 'it hasn\'t got one'],
		['a box the wrong way round', { blows: [[200, 90, 120, 130]] }, 'in that order'],
		['steam off the edge of the floor', { blows: [[120, 40, 200, 100]] }, 'over the floor'],
		['a whistle that\'s too late to do anything about', { warns: 0.7 }, 'she can need'],
		['steam from one end of the room to the other', { from: undefined, blows: [[0, 66, 560, 174]] }, 'no way out'],
		['steam where she comes in', { from: undefined, blows: [[ROOM.start!.x - 30, 120, ROOM.start!.x + 30, 170]] }, 'where she starts']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
	test('steam along a stretch of line', () => expect(say({}, null)).toContain('in a room'));
});
