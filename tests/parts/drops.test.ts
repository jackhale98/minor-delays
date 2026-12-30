import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { type Doing, type Drops, fits, under } from '../../src/rules/parts/drops.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, at, CRAWLER, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** One that's small enough for any room there is. */
const RING: Drops = { do: 'drops', falls: [{ thing: 'sign-doughnut', wide: 200, deep: 90, round: true, holes: [[0, 0, 50, 30]] }], every: 3, warns: 2.6, lies: 0.5, damage: 4 };
everywhere(() => RING);

const lot = fightContent.rooms.underpass!, part = lot.does!.find((d): d is Drops => d.do === 'drops')!;
/** The first of them, a second from landing with its middle at 270, one nest a long way off, and nobody else. She's under it. */
function one(left = 1, n = 0) {
	const { s, here } = at('drops') as { s: Shift; here: Doing };
	Object.assign(f(s), { growth: [], things: [], coming: [] });
	put(s, 'nest', 30, f(s).bottom - 6, { health: 1e6, full: 1e6, nest: true, timer: 1e6, second: 1e6 });
	Object.assign(here.now, { next: 1e6, first: false, at: { n, x: 270, left } });
	const y = (f(s).top + f(s).bottom) / 2, it = here.part.falls[n]!, [along, down] = it.holes.find(fits)!, hole = { x: 270 + along, y: y + down };
	place(s, hole.x + 60, y);
	f(s).player.safe = 0;
	return { s, here, it, y, hole };
}

describe('something enormous that lands on its back', () => {
	test('it hurts her once if she\'s under it, however long it lies there', () => {
		const { s, here } = one(), { health } = s.run, all = run(s, 1.1);
		expect([s.run.health, rang(all, part.sounds!.comes!)]).toEqual([health - 1, 1]);
		run(s, part.lies - 0.2);
		expect(here.now.at).not.toBeNull();
		run(s, 0.3);
		expect([here.now.at, s.run.health]).toEqual([null, health - 1]);
	});
	test('she\'s fine in a hole, and out past the edge', () => {
		for (const n of part.falls.keys()) for (const where of ['hole', 'edge']) {
			const { s, hole, it, y } = one(1, n), { health } = s.run;
			if (where === 'hole') place(s, hole.x, hole.y); else place(s, 270 + it.wide / 2 + 6, y);
			expect(soon(sim(s), f(s).player)).toEqual([]);
			// Somebody who hasn't noticed the holes takes the hole for part of it.
			expect(soon(sim(s), f(s).player, true)).toHaveLength(where === 'hole' ? 1 : 0);
			run(s, 1.5);
			expect([it.thing, where, s.run.health]).toEqual([it.thing, where, health]);
		}
	});
	test('a dash as it lands gets her through it', () => {
		const { s } = one(), { health } = s.run;
		run(s, 0.93);
		run(s, 0.3, { ...STILL, x: 1, dash: true });
		expect(s.run.health).toBe(health);
	});
	test('growth under it takes the lot, nests as well, and what\'s in the hole with her doesn\'t', () => {
		const { s, hole, y } = one(), still = { health: 50, stun: 1e6, timer: 1e6, second: 1e6 }, [near, safe, nest] = [put(s, CRAWLER, hole.x - 70, y, still), put(s, CRAWLER, hole.x, hole.y, still), put(s, 'nest', hole.x + 80, y, { ...still, nest: true })];
		place(s, hole.x + 6, hole.y);
		run(s, 1.1);
		// The rest is hers: she shoots whatever's nearest.
		expect([near, safe, nest].map((e) => 50 - e!.health >= part.damage)).toEqual([true, false, true]);
	});
	test('it says how long she has, and the hole to go to once it\'s time she went', () => {
		const { s, hole } = one(2);
		expect(soon(sim(s), f(s).player).map(({ left }) => left)).toEqual([2]);
		expect(helps(sim(s))).toEqual([]);
		run(s, 0.6);
		const [to] = helps(sim(s));
		expect(apart(to!, hole)).toBeLessThan(0.01);
		expect(apart(to!, f(s).player) / SPEED.walk).toBeLessThan(to!.left);
	});
	test('wherever she is there\'s a hole she can walk to in time, and never one over her already', () => {
		const { s, here } = at('drops') as { s: Shift; here: Doing };
		s.run.health = s.run.full = 1e6;
		const seen = new Set<number>();
		let deep = 0, all = 0;
		for (let i = 0; i < 60; i++) {
			const x = 20 + (i * 97) % (f(s).width - 40), y = f(s).top + 6 + (i * 31) % (f(s).bottom - f(s).top - 10);
			Object.assign(here.now, { next: 0, first: false, at: null });
			place(s, x, y);
			run(s, 1 / 60);
			const it = here.part.falls[here.now.at!.n]!, middle = (f(s).top + f(s).bottom) / 2;
			seen.add(here.now.at!.n);
			const ways = it.holes.filter(fits).map(([along, down]) => ({ x: here.now.at!.x + along, y: middle + down })).filter((h) => h.x > 14 && h.x < f(s).width - 14).map((h) => Math.hypot(h.x - x, (h.y - y) / SPEED.deep) / SPEED.walk);
			expect([i, Math.min(...ways) < here.part.warns - 0.4]).toEqual([i, true]);
			if (under(f(s), it, here.now.at!.x, { x, y }, 0)) deep++;
			all++;
		}
		expect(seen.size).toBe(part.falls.length);
		expect(deep / all).toBeGreaterThan(0.75);
	});
	test('the first is on its way as she comes in, with one growth in the hole and more under the rest', () => {
		const { s, here } = at('drops') as { s: Shift; here: Doing };
		run(s, 1 / 60);
		const it = here.part.falls[0]!, { x, left } = here.now.at!, come = f(s).coming.map((c) => under(f(s), it, x, c, 0));
		expect([x, left > 1, come.filter(Boolean).length, come.length]).toEqual([part.first, true, 2, 3]);
		expect(soon(sim(s), lot.start!)).toEqual([]);
	});
	test('nothing\'s left up there once the lights are on', () => { const { s, here } = one(); light(s); run(s, 0.5); expect(here.now.at).toBeNull(); });
});

describe('one that\'s in the wrong place', () => {
	const why = (more: Partial<Drops>, room = lot) => wrong(fightContent, { ...part, ...more }, room).join(), [ring] = part.falls;
	test('has nowhere for her to stand', () => expect(why({ falls: [{ ...ring!, holes: [[0, 0, 12, 8]] }] })).toMatch(/no hole that's big enough/));
	test('comes down too soon', () => expect(why({ warns: 1.4 })).toMatch(/she can need/));
	test('has a hole that\'s off the edge of it, or off the floor', () => { expect(why({ falls: [{ ...ring!, holes: [[120, 0, 50, 30]] }] })).toMatch(/over the edge of it/); expect(why({}, { ...lot, top: 150 })).toMatch(/isn't over the floor/); });
	test('is still there when the next one comes', () => expect(why({ every: 0.5 })).toMatch(/before the last one has gone/));
	test('is out on the line', () => expect(wrong(fightContent, part, null).join()).toMatch(/lands in a room/));
});

test('it takes four of them to do for a nest, so she does most of it herself', () => expect(part.damage * 3).toBeLessThan(fightContent.enemies.nest!.health));

test('each is drawn the size the room says it is, with its holes where the room says they are', () => {
	for (const it of part.falls) {
		const rows = readFileSync(`art/things/${it.thing}.txt`, 'utf8').split('[flat]\n')[1]!.split('\n\n')[0]!.trim().split('\n');
		expect([it.thing, rows[0]!.length, rows.length]).toEqual([it.thing, it.wide, it.deep]);
		const clear = (x: number, y: number) => rows[Math.floor(it.deep / 2 + y)]![Math.floor(it.wide / 2 + x)] === '.', across = (share: number) => [[share, 0], [-share, 0], [0, share], [0, -share]] as const;
		for (const [along, down, wide, deep] of it.holes) {
			for (const [x, y] of [[0, 0], ...across(0.8)] as const) expect([it.thing, along, x, y, clear(along + x * wide / 2, down + y * deep / 2)]).toEqual([it.thing, along, x, y, true]);
			for (const [x, y] of across(1.3)) expect([it.thing, along, x, y, clear(along + x * wide / 2, down + y * deep / 2)]).toEqual([it.thing, along, x, y, false]);
		}
	}
});
