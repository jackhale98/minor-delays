import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { stopsAt, type Tumbles } from '../../src/rules/parts/tumbles.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const BARRELS: Tumbles = { do: 'tumbles', thing: 'street-barrel', every: 1, warns: 0.8, speed: 140, wide: 24, most: 3, share: 0.7, damage: 3 };
everywhere(() => BARRELS);

describe('barrels down the street', () => {
	/** With one nest a long way off that won't stop her, nothing in the way, and one barrel over her. */
	const one = (more = {}) => {
		const { s, here } = at('tumbles');
		Object.assign(f(s), { growth: [], things: [] });
		put(s, 'nest', 30, f(s).bottom - 6, { health: 1e6, nest: true, timer: 1e6, second: 1e6 });
		place(s, 400, 180);
		f(s).player.safe = 0;
		Object.assign(here.now, { next: 1e6, all: [{ x: 400, y: f(s).top, left: 0.8, back: false, hit: [], ...more }] });
		return { s, here, b: here.now.all[0]! };
	};
	const wall = (s: Shift, y = 140) => f(s).things.push({ id: 1e4, kind: 'old-coach', x: 400, y, size: 40, health: null, left: null, live: null, spent: 0, box: [340, y - 20, 460, y] });

	test('one waits up at the edge, and then comes down the room', () => {
		const { s, b, here } = one(), { part } = here;
		run(s, 0.7);
		expect(b.y).toBe(f(s).top);
		const all = run(s, 0.6);
		expect(b.y - f(s).top).toBeCloseTo(part.speed * 0.5, -1);
		expect(rang(all, part.sounds!.comes!)).toBe(1);
	});
	test('she\'s told in time to walk out of the way, and it hurts her once if she doesn\'t', () => {
		const { s } = one(), { health } = s.run, [first] = soon(sim(s), f(s).player);
		expect(first!.left).toBeGreaterThan(1);
		expect(soon(sim(s), { x: 430, y: 180 })).toEqual([]);
		run(s, 2.5);
		expect(s.run.health).toBe(health - 1);
	});
	test('it goes by her if she steps to one side, or dashes through it', () => {
		const aside = one(), { health } = aside.s.run;
		run(aside.s, 0.5, { ...STILL, x: 1 });
		run(aside.s, 2);
		expect(aside.s.run.health).toBe(health);
		const through = one();
		for (let t = 0; t < 2.5; t += 1 / 60) run(through.s, 1 / 60, { ...STILL, y: -1, dash: through.b.y > f(through.s).player.y - 26 && f(through.s).player.dashing <= 0 });
		expect(through.s.run.health).toBe(health);
	});
	test('a wall stops it, and it goes back up the way it came', () => {
		const { s, b, here } = one(), { health } = s.run;
		wall(s);
		expect(stopsAt(sim(s), here.part, b)).toBe(120);
		expect(soon(sim(s), f(s).player)).toEqual([]);
		const all = run(s, 1.2);
		expect([b.back, rang(all, here.part.sounds!.over!)]).toEqual([true, 1]);
		expect(b.y).toBeLessThanOrEqual(120);
		run(s, 2);
		expect([here.now.all.length, s.run.health]).toEqual([0, health]);
	});
	test('one that\'s already past it keeps coming', () => { const { s, b } = one({ left: 0, y: 150 }); wall(s); run(s, 0.3); expect(b.back).toBe(false); expect(b.y).toBeGreaterThan(170); });
	test('growth is knocked over by it once, and nothing that\'s rooted is', () => {
		const { s, here: { part } } = one(), e = put(s, CRAWLER, 402, 150, { health: 50, stun: 1e6 }), nest = put(s, 'nest', 398, 130, { health: 50, nest: true, timer: 1e6, second: 1e6 });
		place(s, 100, 100);
		run(s, 1.4);
		expect([50 - e.health, 50 - nest.health]).toEqual([part.damage, 0]);
	});
	test('they roll straight past the ones a room says they do', () => {
		const { s, here: { part } } = one(), e = put(s, part.misses![0]!, 402, 150, { health: 50, stun: 1e6 });
		place(s, 100, 100);
		run(s, 1.4);
		expect(e.health).toBe(50);
		expect(wrong(fightContent, { ...BARRELS, misses: ['nobody'] }, fightContent.rooms.causeway!).join()).toMatch(/no kind of growth/);
	});
	test('they keep coming over her, side by side and never on top of each other', () => {
		const { s, here } = at('tumbles'), { part } = here;
		s.run.health = s.run.full = 1e6;
		place(s, 300, 190);
		let lots = 0, over = 0;
		for (let was = here.now.next, t = 0; t < 40; t += 1 / 60) {
			place(s, 300, 190);
			run(s, 1 / 60);
			const { all, next } = here.now, up = all.filter((b) => b.left > 0).sort((a, b) => a.x - b.x);
			for (let i = 1; i < up.length; i++) expect(up[i]!.x - up[i - 1]!.x).toBeGreaterThanOrEqual(part.wide - 0.01);
			if (next > was) { lots++; over += up.some((b) => part.warns - b.left < 0.02 && Math.abs(b.x - 300) < part.wide) ? 1 : 0; }
			was = next;
		}
		expect(lots).toBeGreaterThan(30);
		expect(over / lots).toBeGreaterThan(0.3);
	});
	test('no more of them come once the lights are on', () => { const { s, here } = at('tumbles'); light(s); run(s, 3); expect(here.now.all).toEqual([]); });
	test('it has nothing to say about where to stand', () => { const { s } = one(); expect(helps(sim(s))).toEqual([]); });
	test('too many at once is refused, and so is one along the line', () => {
		const room = fightContent.rooms.causeway!;
		expect(wrong(fightContent, { ...BARRELS, most: 12 }, room).join()).toMatch(/too many side by side/);
		expect(wrong(fightContent, BARRELS, null).join()).toMatch(/goes in a room/);
	});
});
