import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { Explorer, press } from '../../src/bots/explorer.ts';
import { Bot } from '../../src/bots/bot.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { goIn } from '../../src/rules/beyond.ts';
import { helps, soon } from '../../src/rules/parts.ts';
import { due, fed, half, NEAR, offers, ringing, type Switches, worth } from '../../src/rules/parts/switches.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { did as count, f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const did = (...of: Parameters<typeof count>) => count(...of) > 0;

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'switches'))!, PART = partOf(ROOM, 'switches');
const [AT] = Object.entries(fightContent.beyond).find(([, b]) => ID in b.rooms)!, BOOTS = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.boots)!;
/** In the middle of whatever room it is, and ringing for as long as it takes to walk out of half of it. */
everywhere((room: Room): Switches => { const at = Math.round(room.width / 2), rings = Math.max(PART.rings, (Math.max(at, room.width - at) - WALL) / SPEED.walk + 1.1 - PART.first); return { ...PART, at, rings, swings: rings + 9 }; });

describe('the power', () => {
	/** In there, with nests that make nothing, and nothing else about. She holds her fire, so whatever's done to them is the power's doing. */
	const alone = (tool?: string) => {
		const s = arrive(AT, fightContent, tool ? { tools: [tool], tool } : {});
		light(s);
		goIn(fightContent, s.run, ID, null);
		s.run.health = s.run.full = 1e6;
		Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { timer: 1e6, second: 1e6 })), coming: [], nextWave: 1e6 });
		return { s, here: hereOf(s, 'switches') };
	};
	type There = ReturnType<typeof alone>;
	const quiet = ({ s }: There, secs: number, each: () => void = () => {}) => { const all = []; for (let t = 0; t < secs; t += 1 / 60) { f(s).coming = []; f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); each(); } return all; };
	/** The middle of a half, off anything wet. */
	const middle = (side: 0 | 1) => ({ x: side ? (PART.at + ROOM.width) / 2 : 60, y: ROOM.bottom - 8 });
	const stand = ({ s }: There, side: 0 | 1) => { const { x, y } = middle(side); place(s, x, y); f(s).player.safe = 0; };

	test('starts on the half she doesn\'t come in at, and there are nests on both', () => {
		const { s, here } = alone();
		expect(half(PART, f(s).player)).not.toBe(here.now.on);
		expect(new Set(f(s).growth.map((e) => half(PART, e))).size).toBe(2);
	});
	test('shocks her on the half that has it, over and over, and never on the other', () => {
		for (const side of [0, 1] as const) {
			const all = alone(), { s, here } = all;
			here.now.on = side;
			stand(all, side);
			const hurts = quiet(all, PART.first + PART.every * 2 + 0.6, () => Object.assign(f(s).player, middle(side))).filter((h) => h.type === 'hurt').length;
			expect([side, hurts]).toEqual([side, 3]);
			Object.assign(here.now, { on: side, left: PART.swings, next: PART.first });
			stand(all, side ? 0 : 1);
			expect(did(quiet(all, PART.first + PART.every * 2 + 0.1), 'hurt')).toBe(false);
		}
	});
	test('she\'s told when, and that\'s when', () => {
		const all = alone(), { s, here } = all, sim = { content: s.content, run: s.run, fight: f(s) };
		stand(all, here.now.on);
		for (let t = 0; t < 12; t += 1 / 60) { const [said] = soon(sim, middle(here.now.on)), was = here.now.next, left = due(here); quiet(all, 1 / 60); if (here.now.next > was) expect([said!.left <= 1 / 60 + 1e-9, left < Infinity]).toEqual([true, true]); }
	});
	test('shocks and stuns growth there, and what\'s on the other half never knows', () => {
		const all = alone(), { s, here } = all, on = here.now.on, off = on ? 0 : 1;
		stand(all, off);
		const there = put(s, CRAWLER, middle(on).x, middle(on).y, { health: 99, full: 99 }), safe = put(s, CRAWLER, middle(off).x + 60, middle(off).y - 40, { health: 99, full: 99 });
		quiet(all, PART.first + 0.05);
		expect([99 - there.health, 99 - safe.health]).toEqual([PART.damage, 0]);
	});
	test('gives the nests on its half their health back, and does them no harm', () => {
		const all = alone(), { s, here } = all, nests = f(s).growth;
		stand(all, here.now.on ? 0 : 1);
		for (const e of nests) e.health = e.full / 2;
		quiet(all, 4);
		for (const e of nests) { const mine = half(PART, e) === here.now.on; expect(fed({ fight: f(s) }, e)).toBe(mine); expect(e.health / e.full).toBeCloseTo(mine ? 0.5 + PART.heals * 4 : 0.5, 2); }
	});
	test('boots are good against what comes up out of the floor, and not what comes down from above', () => {
		for (const side of [0, 1] as const) {
			const all = alone(BOOTS), { s, here } = all, floor = PART.halves[side] === 'floor';
			here.now.on = side;
			stand(all, side);
			let charge = 0;
			const got = quiet(all, PART.first + 0.05, () => { charge = f(s).player.charge; });
			expect([side, did(got, 'hurt')]).toEqual([side, !floor]);
			if (floor) expect(charge).toBeGreaterThan(0.9);
		}
		expect([...PART.halves].sort()).toEqual(['above', 'floor']);
	});
	test('swings over by itself, rings first, and there are no more shocks from then until she\'s had time to walk out', () => {
		const all = alone(), { here } = all, was = here.now.on, side = was ? 0 : 1;
		stand(all, side);
		const before = quiet(all, PART.swings - PART.rings - 0.1);
		expect([ringing(here), rang(before, PART.sounds!.warns!)]).toEqual([false, 0]);
		const rings = quiet(all, PART.rings - 0.1);
		expect([ringing(here), here.now.on, rang(rings, PART.sounds!.warns!), rang(rings, PART.sounds!.comes!)]).toEqual([true, was, 1, 0]);
		// From the far end of it, she walks and gets there.
		const t = alone(), end = side ? ROOM.width - WALL : WALL;
		quiet(t, PART.swings - PART.rings + 0.05);
		Object.assign(f(t.s), { growth: f(t.s).growth.filter((e) => half(PART, e) === was) });
		place(t.s, end, ROOM.bottom - 6);
		const walk = run(t.s, PART.rings + PART.first + 0.2, { x: side ? -1 : 1, y: 0 });
		expect([did(walk, 'hurt'), did(walk, 'switch'), rang(walk, PART.sounds!.comes!)]).toEqual([false, true, 1]);
	});
	test('she can throw it from beside it, and then it\'s the other half that\'s live, after a moment to get off it', () => {
		const all = alone(), { s, here } = all, was = here.now.on;
		place(s, PART.at - NEAR.wide - 4, ROOM.top + 16);
		expect([s.near?.does, s.press()]).toEqual([undefined, false]);
		place(s, PART.at - 8, ROOM.top + 16);
		expect(s.near).toMatchObject({ does: 'press', says: 'Throw it', x: PART.at });
		expect(s.press()).toBe(true);
		expect(here.now).toMatchObject({ on: was ? 0 : 1, left: PART.swings, next: PART.first });
		expect(did(quiet(all, 1 / 60), 'switch')).toBe(true);
		// It has to cool down.
		expect([s.near?.does, s.press()]).toEqual([undefined, false]);
		const { x, y } = f(s).player;
		quiet(all, PART.cools + 0.1);
		place(s, x, y);
		expect(s.near?.does).toBe('press');
	});
	test('it\'s off for good once the nests are gone, and there\'s nothing left to throw', () => {
		const all = alone(), { s, here } = all;
		f(s).growth = [];
		run(s, 4);
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		const { on } = here.now;
		stand(all, on);
		place(s, PART.at, ROOM.top + 10);
		expect([did(quiet(all, PART.swings + 3), 'hurt'), hereOf(s, 'switches').now.on, offers({ fight: f(s) }, hereOf(s, 'switches')), s.near?.does]).toEqual([false, on, null, undefined]);
	});
	test('a bot goes to it once there\'s nothing left to burn on its own half, and throws it', () => {
		const all = alone(), { s, here } = all, on = here.now.on, sim = () => ({ content: s.content, run: s.run, fight: f(s) });
		expect([worth(sim(), here), helps(sim())]).toEqual([false, []]);
		f(s).growth = f(s).growth.filter((e) => half(PART, e) === on);
		expect([worth(sim(), here), helps(sim()).length]).toEqual([true, 1]);
		const bot = new Explorer(new Bot(4, 1));
		let thrown = false;
		for (let t = 0; t < 8 && !thrown; t += 1 / 60) { f(s).coming = []; const { use, ...input } = bot.input(s); if (use) { press(s); thrown = here.now.on !== on; } else s.step(input); }
		expect(thrown).toBe(true);
	});
	test('its file is checked', () => {
		const says = (more: Partial<Switches>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [ID]: { ...ROOM, does: [{ ...PART, ...more }] } } }, REAL).join('\n');
		expect(says({})).toBe('');
		expect(says({ rings: 1 })).toMatch('before she could walk out of the way');
		expect(says({ swings: PART.rings })).toMatch('never stops ringing');
		expect(says({ at: 20 })).toMatch('too close to the end');
		expect(says({ builds: 9 })).toMatch('longer to build up');
		expect(says({ halves: ['floor'] as unknown as Switches['halves'] })).toMatch('halves');
	});
});
