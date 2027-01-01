import { describe, expect, test } from 'vitest';
import { Bot, buttons } from '../../src/bots/bot.ts';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { after, aims, GETS, gone, NEAR, pace, stopped, type Winds, worth, wrong } from '../../src/rules/parts/winds.ts';
import { cargo } from '../../src/rules/finds.ts';
import { aimed, helps } from '../../src/rules/parts.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'winds'))!, PART = partOf(ROOM, 'winds'), CLOCK = ROOM.things.find((t) => t.thing === PART.thing)!;
const AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === ID)!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
// Something flat, wherever there's room for it.
const flat = 'paper-her';
everywhere((): Winds => ({ ...PART, thing: flat }), (room) => ({ things: [...room.things, { thing: flat, x: Math.round(room.width * 0.4), y: Math.round((room.top + room.bottom) / 2) }] }));

describe('the clock', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 1e6 }, KEYS = { x: CLOCK.x, y: CLOCK.y + 12 };
	/** In front of it with nobody about but a nest in the corner that's asleep, so the room isn't cleared. It's stopped, unless it has this long left. */
	const alone = (left = 0) => {
		const { s, here } = at('winds');
		f(s).growth = [];
		put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true });
		place(s, KEYS.x, KEYS.y);
		Object.assign(here.now, { left });
		Object.assign(s.run, { health: 100, full: 100, powers: {} });
		return { s, here };
	};
	type There = ReturnType<typeof alone>;
	/** So many seconds of standing there, shooting or not. */
	const wait = ({ s }: There, seconds: number, fires = false): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { if (!fires) f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; };

	test('just wound it takes a moment to get going, then it races, and it gets slower until it stops', () => {
		const all = alone(PART.runs), { s, here } = all, at = (left: number) => { here.now.left = left; return pace(sim(s), here); };
		const paces = [PART.runs, PART.runs - GETS, PART.runs / 2, 0.01, 0].map(at);
		expect(paces[0]).toBeLessThan(0.5);
		expect(paces[1]).toBeGreaterThan(PART.fast * 0.85);
		expect(paces[1]).toBeGreaterThan(paces[2]!);
		expect(paces[2]).toBeGreaterThan(paces[3]!);
		expect(paces[3]).toBeGreaterThan(0);
		expect(paces[4]).toBe(0);
	});
	test('it runs for as long as its file says, and says when it stops', () => {
		const all = alone(PART.runs), heard = wait(all, PART.runs - 0.1);
		expect([stopped(sim(all.s), all.here), rang(heard, PART.sounds!.comes!)]).toEqual([false, 0]);
		expect(rang(wait(all, 0.3), PART.sounds!.comes!)).toBe(1);
		expect(stopped(sim(all.s), all.here)).toBe(true);
	});
	test('once it\'s stopped, so has everything but her', () => {
		const all = alone(), { s } = all, fight = f(s), e = put(s, CRAWLER, KEYS.x + 90, KEYS.y, { health: 50, full: 50, stun: 0 }), spit = { x: KEYS.x + 50, y: KEYS.y, vx: -60, vy: 0, left: 9, by: 'nest' };
		fight.spits.push(spit as never);
		fight.coming.push({ kind: CRAWLER, x: 300, y: 180, left: 0.5 } as never);
		const was = JSON.stringify([e.x, e.y, e.phase, spit, fight.coming, fight.nextWave]);
		wait(all, 3);
		expect(JSON.stringify([e.x, e.y, e.phase, spit, fight.coming, fight.nextWave])).toBe(was);
		const { x } = fight.player;
		s.step({ x: 1, y: 0 });
		expect(fight.player.x).toBeGreaterThan(x);
	});
	test('nothing of hers fills up again while it\'s stopped, so there\'s nothing to wait for', () => {
		const all = alone(), { player } = f(all.s), waits = { dashWait: 0.5, specialWait: 3, baitWait: 4 };
		Object.assign(player, waits);
		wait(all, 3);
		expect(player).toMatchObject(waits);
		all.s.press();
		wait(all, 1);
		expect([player.dashWait <= 0, player.specialWait < 3, player.baitWait < 4]).toEqual([true, true, true]);
	});
	test('bait waits to go off as well, and so does rust', () => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, KEYS.x + 100, KEYS.y + 20, { ...still, rust: 5, rusting: 3 });
		s.step({ ...STILL, bait: true });
		const { left } = f(s).bait!;
		wait(all, 5);
		expect([f(s).bait!.left, e.health]).toEqual([left, 200]);
	});
	test('what she fires hangs in front of them, and lands when it\'s wound', () => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, 2, true);
		const { shots } = f(s), were = shots.map(({ x, y }) => [x, y]);
		expect([shots.length > 3, e.health, new Set(were.map(String)).size > 3]).toEqual([true, 200, true]);
		wait(all, 0.5);
		expect(f(s).shots.slice(0, were.length - 1).map(({ x, y }) => [x, y])).toEqual(were.slice(0, -1));
		s.press();
		wait(all, 1.5);
		expect([f(s).shots.length, e.health < 200 - 3]).toEqual([0, true]);
	});
	test('so does a hit that needs no shot', () => {
		const all = alone(), { s, here } = all, e = put(s, CRAWLER, KEYS.x + 50, KEYS.y + 10, still);
		s.run.weapon = Object.entries(fightContent.weapons).find(([, w]) => w.standing?.some((p) => p.do === 'zap'))![0];
		wait(all, 1, true);
		expect([here.now.hung.length > 0, e.health]).toEqual([true, 200]);
		s.press();
		expect([here.now.hung, e.health < 200]).toEqual([[], true]);
	});
	test.each(Object.keys(fightContent.weapons))('everything the %s does waits until it\'s wound: what it\'s charged up for, and its special', (weapon) => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, KEYS.x + 26, KEYS.y + 12, still);
		s.run.weapon = weapon;
		for (let i = 0; i < 3; i++) for (const x of [-1, 1]) for (let n = 0; n < 15; n++) s.step({ x, y: 0 });
		wait(all, 1.2, true);
		s.step({ ...STILL, special: true });
		wait(all, 0.5, true);
		expect([e.health, e.x, e.y]).toEqual([200, KEYS.x + 26, KEYS.y + 12]);
		place(s, KEYS.x, KEYS.y);
		s.press();
		wait(all, 1);
		expect(e.health).toBeLessThan(200 - 8);
	});
	test('what\'s up there stays until it\'s wound, and she has only so long to add to it', () => {
		const all = alone(), { s, here } = all, e = put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, PART.hits - 0.5, true);
		const before = f(s).shots.length;
		wait(all, 1, true);
		const many = f(s).shots.length;
		wait(all, 10, true);
		expect([many > before, f(s).shots.length, aims(sim(s), here, e)]).toEqual([true, many, -1]);
		s.press();
		wait(all, 1.5);
		expect(e.health).toBeLessThan(200 - many / 2);
	});
	test('nor does a hit that needs no shot go away, however long she takes to get back', () => {
		const all = alone(), { s, here } = all, e = put(s, CRAWLER, KEYS.x + 50, KEYS.y + 10, still);
		s.run.weapon = Object.entries(fightContent.weapons).find(([, w]) => w.standing?.some((p) => p.do === 'zap'))![0];
		wait(all, PART.hits + 1, true);
		const many = here.now.hung.length;
		wait(all, 10, true);
		expect([many > 2, here.now.hung.length]).toEqual([true, many]);
		const then = after(sim(s), here).get(e)!;
		s.press();
		expect(e.health).toBeLessThanOrEqual(then);
	});
	describe.each([['stopped', 0], ['about to stop', 0.05], ['slow', PART.runs / PART.fast / 2], ['racing', PART.runs - GETS]])('while it\'s %s', (_, left) => {
		test('a cell heals her once, and then it\'s gone', () => {
			const all = alone(left), { s } = all, { x, y } = f(s).player;
			s.run.health = 3;
			f(s).hearts.push({ x, y, left: 9 }, { x: x + 120, y, left: 9 });
			wait(all, STEP);
			expect([s.run.health, f(s).hearts.length]).toEqual([4, left > PART.runs / 2 ? f(s).hearts.length : 1]);
			wait(all, 0.5);
			expect([s.run.health, f(s).hearts.length]).toEqual([4, 1]);
		});
		test('with a spare battery one cell fills up her buttons once', () => {
			const all = alone(left), { s } = all, { player } = f(s);
			s.run.powers = { [Object.keys(fightContent.powers).find((p) => JSON.stringify(fightContent.powers[p]).includes('"spare"'))!]: 1 };
			Object.assign(player, { specialWait: 9, baitWait: 9 });
			f(s).hearts.push({ x: player.x, y: player.y, left: 9 });
			wait(all, STEP);
			expect([player.specialWait, player.baitWait]).toEqual([0, 0]);
			Object.assign(player, { specialWait: 9, baitWait: 9 });
			wait(all, 0.5);
			expect([player.specialWait > 8, player.baitWait > 8]).toEqual([true, true]);
		});
		test('a find\'s only hers once, if it\'s ever in a tunnel', () => {
			const all = alone(left), { s } = all, { player: { x, y }, things } = f(s), kind = fightContent.finds[cargo(fightContent, null)]!.thing!, room = s.content.rooms[f(s).room]!, was = room.lying;
			room.lying = [{ x, y }] as never;
			Object.assign(f(s), { lights: null });
			things.push({ ...things[0]!, id: 9003, kind, x, y, left: null, health: null, box: undefined });
			wait(all, 0.5);
			room.lying = was;
			expect([s.run.found.length, f(s).things.some((o) => o.id === 9003)]).toEqual([1, false]);
		});
		test('what somebody\'s taken, or she\'s broken, isn\'t there any more', () => {
			const all = alone(left), { s } = all, { player, things } = f(s), many = things.length;
			f(s).hearts.push({ x: player.x, y: player.y, left: 0 });
			things.push({ ...things[0]!, id: 9001, x: 400, y: 180, left: 0, health: null }, { ...things[0]!, id: 9002, x: 400, y: 190, left: null, health: 0 });
			s.run.health = 3;
			wait(all, 0.1);
			expect([s.run.health, f(s).hearts.length, f(s).things.length]).toEqual([3, 0, many]);
		});
	});
	test('she\'s told what to do each time it stops, until she\'s done it', () => {
		const all = alone(0.1), { s, here } = all, hints = (h: Happened[]) => h.filter((o) => o.type === 'hint').length;
		expect(hints(wait(all, 0.5))).toBe(1);
		expect(hints(wait(all, 3))).toBe(0);
		s.press();
		expect(wait(all, STEP).some((h) => h.type === 'got')).toBe(true);
		here.now.left = 0.05;
		expect(hints(wait(all, 0.5))).toBe(0);
	});
	test('she\'s told again once she\'s done firing, if she never has', () => {
		const told = (wound: number) => { const all = alone(), { s, here } = all; here.now.wound = wound; put(s, CRAWLER, KEYS.x + 90, KEYS.y, still); return [PART.hits + 1, 2, 3].map((t) => wait(all, t, true).filter((h) => h.type === 'hint' && h.also).length); };
		expect([told(0), told(1)]).toEqual([[0, 1, 0], [0, 0, 0]]);
	});
	test('she can wind it from anywhere along the front once it\'s stopped, and not before', () => {
		const { s, here } = alone(), can = (dx: number, dy: number) => { place(s, CLOCK.x + dx, CLOCK.y + dy); return !!s.near; }, half = fightContent.things[PART.thing]!.size;
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
		expect([can(half + NEAR.wide - 1, 10), can(-half - NEAR.wide + 1, 10), can(half + NEAR.wide + 2, 10), can(0, NEAR.deep - 1), can(0, NEAR.deep + 2), can(-half - NEAR.wide + 2, 4 - NEAR.up)]).toEqual([true, true, false, true, false, true]);
		here.now.left = 1;
		expect(can(0, 10)).toBe(false);
	});
	test('she never aims at somebody who has enough on the way', () => {
		const all = alone(), { s, here } = all, near = put(s, CRAWLER, KEYS.x + 60, KEYS.y + 20, { ...still, health: 2, full: 2 }), far = put(s, CRAWLER, KEYS.x - 90, KEYS.y + 20, still);
		expect(aimed(sim(s), near)).toBe(0);
		wait(all, 2, true);
		expect([aims(sim(s), here, near), aims(sim(s), here, far), f(s).shots.some((o) => o.vx < 0)]).toEqual([-1, 0, true]);
	});
	test('she knocks down what\'s hanging there by walking into it', () => {
		const all = alone(), { s } = all;
		f(s).spits.push({ x: KEYS.x + 2, y: KEYS.y, vx: -60, vy: 0, left: 9, by: 'nest' } as never);
		wait(all, 0.1);
		expect([f(s).spits, s.run.health]).toEqual([[], 100]);
	});
	test('its hands go on from where they were each time it\'s wound', () => {
		const { s, here } = alone();
		expect(gone(here)).toBe(1);
		s.press();
		expect([here.now.wound, gone(here)]).toEqual([1, 0]);
	});
	test('going down the stairs and back up doesn\'t wind it, and what she\'d left in the air is gone', () => {
		const all = alone(), { s } = all, up = ROOM.uses!.find((u) => u.does === 'up')!;
		put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, 1, true);
		place(s, up.x, up.y);
		wait(all, 1.1);
		s.goUp();
		expect(f(s).room).not.toBe(ID);
		s.step(STILL);
		const down = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		place(s, down.x, down.y + 10);
		s.goDown();
		const { now } = hereOf(s, 'winds');
		expect([f(s).room, now.left, now.hung, f(s).shots]).toEqual([ID, 0, [], []]);
	});
	test('a train coming in below while it\'s stopped doesn\'t start it, or knock anything down', () => {
		const all = alone(), { s, here } = all, e = put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, 1, true);
		const many = f(s).shots.length;
		s.step({ ...STILL, overhead: true });
		expect([stopped(sim(s), here), many > 0, f(s).shots.length >= many, e.health, s.near?.does]).toEqual([true, true, true, 200, 'press']);
	});
	test('it goes on from a save with everything still in the air', () => {
		const all = alone(), { s } = all;
		put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, 2, true);
		const again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
		for (const one of [s, again]) { one.press(); for (let t = 0; t < 2; t += STEP) one.step(STILL); }
		expect(JSON.parse(JSON.stringify(again.run.fight))).toEqual(JSON.parse(JSON.stringify(s.run.fight)));
		expect(f(again).growth.find((e) => e.kind === CRAWLER)!.health).toBeLessThan(200);
	});
	test('once it\'s lit it runs, and there\'s nothing to wind', () => {
		const all = alone(PART.runs), { s, here } = all;
		light(s);
		Object.assign(f(s), { over: null });
		place(s, KEYS.x, KEYS.y);
		expect([stopped(sim(s), here), pace(sim(s), here), s.near, helps(sim(s))]).toEqual([false, 1, null, []]);
	});
	test('a bot with nothing to put up there winds it all the same', () => {
		const all = alone(), { s, here } = all;
		wait(all, PART.hits);
		expect(worth(sim(s), here)).toBe(false);
		wait(all, 1);
		expect(worth(sim(s), here)).toBe(true);
	});
	test('a bot goes back to it once it can\'t add any more', () => {
		const all = alone(), { s, here } = all;
		put(s, CRAWLER, KEYS.x + 80, KEYS.y + 20, still);
		wait(all, 1, true);
		expect([helps(sim(s))[0], worth(sim(s), here)]).toEqual([expect.objectContaining({ must: true, early: true }), false]);
		wait(all, PART.hits - 0.5, true);
		expect([helps(sim(s))[0]!.early, worth(sim(s), here)]).toEqual([undefined, true]);
	});
});

describe('up behind the clock', () => {
	test('the clock\'s in sight as she comes in on the smallest phone', () => expect(CLOCK.x - ROOM.start!.x).toBeLessThan(190));
	test('she has to wind it to be done, and somebody who does it gets there', () => {
		for (const uses of [true, false]) { const s = arrive(AT), bot = new Bot(7, 1, uses); Object.assign(s.run, { health: 99, full: 99 }); for (let t = 0; t < 240 && !f(s).over; t += STEP) { buttons(s, bot); s.step(bot.input(s)); } expect([uses, f(s).over]).toEqual([uses, 'lit']); }
	});
});

describe('one that\'s in the wrong place', () => {
	const why = (more: Partial<Winds>, room = ROOM) => wrong(fightContent, { ...PART, ...more }, room).join();
	test('is reported', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(why({}, { ...ROOM, things: [] })).toMatch(/to wind/);
		expect(why({ first: PART.runs + 1 })).toMatch(/more left/);
		expect(why({ fast: 0.5 })).toMatch(/faster than usual/);
		expect(wrong(fightContent, PART, null).join()).toMatch(/in a room/);
	});
});
