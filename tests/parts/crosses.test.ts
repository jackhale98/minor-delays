import { describe, expect, test } from 'vitest';
import { art } from '../../src/art/index.ts';
import { fightContent, lines } from '../../src/content/index.ts';
import { Trains } from '../../src/drawing/trains.ts';
import { Explorer, press } from '../../src/bots/explorer.ts';
import { Bot } from '../../src/bots/bot.ts';
import { STEP } from '../../src/rules/fight.ts';
import { aims, blocks, type Crosses, front, helps, isFar, OUT, past, worth, wrong } from '../../src/rules/parts/crosses.ts';
import { offered, softens } from '../../src/rules/parts.ts';
import type { Room } from '../../src/rules/content.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, outAndBack, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.does?.some((p) => p.do === 'crosses'))!, PART = partOf(ROOM, 'crosses'), [TOP, BOTTOM] = PART.rails as [number, number];
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** Tracks across any other room, as wide as there's space for, where nobody has anything to do on them, and stairs that nothing's standing at the foot of. */
const across = (room: Room): Crosses => {
	const { top, bottom, width } = room, wide = Math.min(BOTTOM - TOP, Math.max(8, bottom - top - 80)), marks = [...(room.uses ?? []), ...(room.start ? [room.start] : [])].map(({ y }) => y), rows = Array.from({ length: bottom - top - wide - 36 }, (_, i) => top + 18 + i);
	const off = (y: number) => Math.min(...marks.map((m) => Math.max(y - m, m - y - wide))), from = rows.sort((a, b) => Math.min(20, off(b)) - Math.min(20, off(a)) || Math.abs(a + wide / 2 - (top + bottom) / 2) - Math.abs(b + wide / 2 - (top + bottom) / 2))[0]!;
	const clear = (x: number) => !room.things.some((t) => { const [l, , r] = t.box ?? [t.x - 20, 0, t.x + 20, 0]; return x > l - 14 && x < r + 14; }) && !room.uses?.some((u) => Math.abs(u.x - x) < 42), stairs = Array.from({ length: Math.floor((width - 140) / 10) }, (_, i) => 70 + i * 10).filter(clear);
	return { ...PART, rails: [from, from + wide], stairs: stairs.length ? stairs.filter((_, i) => i % 4 === 0) : [width / 2] };
};
/** Without what stands about in it, or there's no way along a platform that narrow. */
const bare = (room: Room) => (room.kind !== 'beyond' ? {} : { things: room.things.filter((t) => !t.thing || !fightContent.things[t.thing]!.solid || fightContent.things[t.thing]!.stairs || !!fightContent.things[t.thing]!.opens) });
everywhere(across, bare);

describe('the trains that go through', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 1e6 }, NEAR = ROOM.bottom - 9, FAR = ROOM.top + 20, X = PART.stairs[1]!;
	/** By the middle stairs on the side she comes in on, with one nest across the tracks and nothing else. */
	const alone = () => {
		const { s, here } = at('crosses');
		f(s).growth = f(s).growth.filter((e) => e.nest).slice(0, 2);
		for (const e of f(s).growth) Object.assign(e, { health: 5000, full: 5000 });
		place(s, X, NEAR);
		Object.assign(s.run, { health: 100, full: 100, powers: {} });
		Object.assign(here.now, { far: false, left: 60 });
		return { s, here, nest: f(s).growth[0]! };
	};
	type There = ReturnType<typeof alone>;
	const wait = ({ s }: There, seconds: number, fires = false): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { if (!fires) f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; };
	/** With one going by, and its front well past the far end. */
	const going = () => { const all = alone(); Object.assign(all.here.now, { left: STEP / 2 }); wait(all, STEP); all.here.now.left = PART.lasts / 2; return all; };
	/** In there on the other platform. */
	const over = (all: There, y = FAR) => { place(all.s, X, y); all.here.now.far = true; return all; };

	test('one can be seen and heard coming, goes through and is gone', () => {
		const all = alone(), { now } = all.here;
		now.left = PART.seen + 0.1;
		const heard = wait(all, 0.3);
		expect(rang(heard, PART.sounds!.warns!)).toBe(1);
		expect(now.in).toBe(false);
		expect(rang(wait(all, PART.seen), PART.sounds!.comes!)).toBe(1);
		expect(now.in).toBe(true);
		const clacks = wait(all, PART.lasts);
		expect(rang(clacks, PART.sounds!.clacks!)).toBeGreaterThanOrEqual(PART.cars - 1);
		expect(now.in).toBe(false);
		expect(now.left).toBeGreaterThan(PART.gap - 1);
	});
	test('it\'s as long as the line\'s own cars are, so it\'s drawn where it is', () => {
		const line = [...lines].find(([, { line: { stations } }]) => stations.some(({ id }) => fightContent.beyond[id] && fightContent.rooms[fightContent.beyond[id]!.in] === ROOM))![0], trains = new Trains(art, fightContent, line, '#000000', ROOM.width, [0, ROOM.width]);
		expect(PART.cars * trains.pitch).toBe(PART.long);
	});
	test('they take turns which way they go', () => {
		const all = alone(), ways = [0, 1, 2].map(() => { all.here.now.left = PART.seen + STEP / 2; wait(all, PART.seen + PART.lasts + 0.2); return all.here.now.way; });
		expect(ways).toEqual([1, -1, 1]);
	});
	test('it only blocks where it is, from its front to its back', () => {
		const all = going(), { now, part } = all.here, wide = ROOM.width;
		now.left = PART.lasts - 0.01;
		expect([blocks(all.here, wide, 5), blocks(all.here, wide, wide - 5)]).toEqual([false, false]);
		now.left = PART.lasts / 2;
		expect([5, wide / 2, wide - 5].map((x) => blocks(all.here, wide, x))).toEqual([true, true, true]);
		now.left = 0.01;
		expect([blocks(all.here, wide, 5), blocks(all.here, wide, wide - 5)]).toEqual([false, false]);
		expect(front({ part, now: { ...now, way: -1, left: PART.lasts } }, wide)).toBe(wide);
	});
	test('she can\'t get down on the tracks, from either side', () => {
		const all = alone();
		for (let i = 0; i < 90; i++) all.s.step({ x: 0, y: -1 });
		expect(f(all.s).player.y).toBeGreaterThanOrEqual(BOTTOM);
		over(all);
		for (let i = 0; i < 90; i++) all.s.step({ x: 0, y: 1, dash: i === 40 });
		expect(f(all.s).player.y).toBeLessThan(TOP);
	});
	test('growth climbs over to get to her, and gets off before there\'s one there', () => {
		const all = alone(), e = put(all.s, CRAWLER, X, TOP - 4, { health: 900, full: 900, stun: 0 });
		wait(all, 2);
		expect(e.y).toBeGreaterThan(TOP);
		Object.assign(e, { y: (TOP + BOTTOM) / 2 + 2 });
		all.here.now.left = 0.99;
		wait(all, 0.98);
		expect(e.y).toBeGreaterThanOrEqual(BOTTOM);
		over(all);
		wait(all, 2);
		expect(all.here.now.in).toBe(true);
		expect(e.y).toBeGreaterThan(BOTTOM);
	});
	test('what\'s fired at it stops there, with a clank, and spit does too', () => {
		const all = going(), { s } = all, mid = (TOP + BOTTOM) / 2;
		const shot = { x: X, y: BOTTOM + 3, vx: 0, vy: -300, left: 1, damage: 5, passed: [] }, spit = { x: X + 30, y: TOP - 3, vx: 0, vy: 90, left: 4, damage: 3 };
		f(s).shots.push(shot as never); f(s).spits.push(spit as never);
		const heard = wait(all, 0.4);
		expect(heard.filter((h) => h.type === 'glances').length).toBe(2);
		expect(f(s).shots.concat(f(s).spits as never).some((o) => o.y > TOP && o.y < BOTTOM)).toBe(false);
		expect(mid).toBeGreaterThan(TOP);
	});
	test('a nest\'s shut until there\'s one going by. Nothing aims at it, and nothing that reaches it does anything', () => {
		const all = over(alone()), { nest } = all;
		expect([softens(sim(all.s), nest), aims(sim(all.s), all.here, nest)]).toEqual([0, -1]);
		Object.assign(all.here.now, { in: true, left: 3 });
		expect([softens(sim(all.s), nest), aims(sim(all.s), all.here, nest) >= 0]).toEqual([1, true]);
	});
	test('from the near side there\'s nothing to aim at while it\'s in the way', () => {
		const all = going(), e = put(all.s, CRAWLER, X, TOP - 20, still), mine = put(all.s, CRAWLER, X, NEAR - 20, still);
		expect([e, mine, all.nest].map((g) => aims(sim(all.s), all.here, g))).toEqual([-1, 0, -1]);
	});
	test('whoever\'s on the other side of it can\'t start on her until it\'s gone', () => {
		const lunges = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'lunge')!, all = over(going()), e = put(all.s, lunges, X + 10, BOTTOM + 8, { health: 900, full: 900, stun: 0, stage: 1, timer: 0.5, ax: 0, ay: -1 });
		for (let t = 0; t < 2; t += STEP) { wait(all, STEP / 2 + 0.001); expect(e.stage).toBe(0); }
	});
	test('a nest lets nothing out from when it\'s in sight until it\'s gone', () => {
		const all = alone(), nest = all.nest;
		nest.timer = nest.second = 0.1;
		all.here.now.left = PART.seen - 0.1;
		const before = f(all.s).growth.length;
		wait(all, PART.seen + PART.lasts - 0.4);
		expect(f(all.s).growth.length + f(all.s).coming.length).toBe(before);
	});
	test('with one nest left, the next comes sooner', () => {
		const all = alone();
		wait(all, 0.1);
		expect(all.here.now.left).toBeGreaterThan(PART.last + 1);
		f(all.s).growth = [all.nest];
		wait(all, 0.1);
		expect(all.here.now.left).toBeLessThanOrEqual(PART.last);
	});

	test('she goes up by any of the stairs and comes down the other side, as far along, with nothing able to touch her', () => {
		for (const x of PART.stairs) {
			const all = alone(), { s, here } = all, { player: p } = f(s);
			place(s, x + 8, NEAR);
			const e = put(s, CRAWLER, x, NEAR - 10, { health: 900, full: 900, stun: 0 }), health = s.run.health;
			expect(offered(sim(s))).toBeTruthy();
			s.press();
			wait(all, OUT + 0.1);
			expect([here.now.far, aims(sim(s), here, e)]).toEqual([false, -1]);
			wait(all, PART.takes - OUT - 0.05);
			expect([here.now.up, here.now.far, p.x, isFar(PART, p), s.run.health]).toEqual([null, true, x, true, health]);
		}
	});
	test('the stairs take a moment before they\'re any use again', () => {
		const all = alone(), { s } = all;
		s.press();
		wait(all, PART.takes + 0.1);
		expect(offered(sim(s))).toBeFalsy();
		wait(all, PART.waits);
		expect(offered(sim(s))).toBeTruthy();
		s.press();
		wait(all, PART.takes + 0.1);
		expect(isFar(PART, f(s).player)).toBe(false);
	});
	test('once it\'s lit she can still go across, no more come through, and she\'s where she was if she goes out and in', () => {
		const all = alone(), { s } = all;
		f(s).growth = [];
		wait(all, 4);
		const here = f(s).does.find((h) => h.part.do === 'crosses')! as typeof all.here;
		expect(f(s).lights).toBe('on');
		place(s, X, NEAR);
		expect(offered(sim(s))).toBeTruthy();
		s.press();
		const heard = wait(all, PART.starts + PART.gap);
		expect([isFar(PART, f(s).player), here.now.in, rang(heard, PART.sounds!.comes!)]).toEqual([true, false, 0]);
		const on = outAndBack(s);
		expect(f(on).player.y).toBeGreaterThan(BOTTOM);
	});
	test('a bot goes round for what\'s on the other side once it\'s lit, and back for the way out', () => {
		const all = alone(), { s } = all, bot = new Explorer(new Bot(3));
		f(s).growth = [];
		wait(all, 4);
		const sides = new Set<boolean>(), did: string[] = [];
		for (let i = 0; i < 60 * 90 && did.at(-1) !== 'up'; i++) {
			const { use, ...input } = bot.input(s);
			sides.add(isFar(PART, f(s).player));
			if (!use) { s.step(input); continue; }
			did.push(s.near!.does);
			if (s.near!.does !== 'up') press(s);
		}
		expect([...sides]).toEqual([false, true]);
		expect(did).toEqual(expect.arrayContaining(['press', 'read', 'take', 'up']));
	});

	test('a bot that uses it goes over in time for a train, and back when the rest have come over', () => {
		const all = alone(), { s, here } = all;
		here.now.left = 9;
		expect(worth(sim(s), here)).toBe(false);
		here.now.left = PART.takes;
		expect(worth(sim(s), here)).toBe(true);
		expect(helps(sim(s), here).some((h) => h.must && !h.early)).toBe(true);
		over(all);
		expect(worth(sim(s), here)).toBe(false);
		here.now.left = PART.gap;
		for (const dx of [0, 20, 40]) put(s, CRAWLER, X + dx, FAR, still);
		expect(worth(sim(s), here)).toBe(true);
		expect(past(sim(s), here, { x: X, y: FAR })).toBe(null);
		expect(past(sim(s), here, { x: X + 40, y: NEAR })?.x).toBe(X);
	});
	test('its file can\'t have a platform missing, stairs off the end, or one that\'s there before it\'s seen', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(wrong(fightContent, PART, null).length).toBe(1);
		for (const change of [{ rails: [TOP, ROOM.bottom - 4] }, { stairs: [4] }, { seen: PART.gap + 1 }, { last: PART.seen - 1 }, { takes: OUT }]) expect(wrong(fightContent, { ...PART, ...change }, ROOM).length).toBe(1);
	});
});
