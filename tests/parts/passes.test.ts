import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { beam } from '../../src/drawing/parts/passes.ts';
import type { Passes } from '../../src/rules/parts/passes.ts';
import { did, f, put, run, STILL, thing } from '../rules.ts';
import { car, everywhere, train } from './everywhere.ts';

const PASSES: Passes = { do: 'passes', first: 1, every: 3, warns: 2, says: 'Train.', source: 'nowhere' };

everywhere(() => PASSES);

describe('a train on the next track', () => {
	test('it\'s heard coming first, and it throws whoever\'s walking and not whoever\'s standing', () => {
		for (const [input, thrown] of [[STILL, false], [{ x: 1, y: 0 }, true]] as const) {
			const s = car(PASSES), before = run(s, 2.7, input);
			expect([did(before, 'nears'), did(before, 'passes'), did(before, 'voice')]).toEqual([1, 0, 1]);
			let hit = false;
			for (let i = 0; i < 40; i++) { if (did(run(s, 0.01, input), 'passes')) hit = f(s).player.thrown > 0; }
			expect(hit).toBe(thrown);
		}
	});
	test('it slides growth and rolls what\'s loose, and never costs her anything by itself', () => {
		const s = car(PASSES), e = put(s, 'crawler', 200, f(s).top + 40);
		thing(s, 'suitcase', 260, f(s).top + 60);
		const { health } = s.run, was = f(s).things[0]!.x;
		run(s, 4);
		expect(Math.abs(f(s).things[0]!.x - was)).toBeGreaterThan(20);
		expect(e.x).not.toBe(200);
		expect(s.run.health).toBe(health);
	});
	test('its light gets to her as the car jolts, wherever she is, and not before', () => {
		for (const way of [1, -1] as const) for (const x of [14, 120, 224, 434]) for (const y of [70, 110, 155]) {
			const s = car(), fight = f(s), at = (left: number, met = 0) => beam({ content: s.content, run: s.run, fight }, { part: { ...PASSES, warns: 2.2 }, wait: 0, turn: 0, left, now: { way } }, met);
			Object.assign(fight.player, { x, y });
			const here = at(1e-9)!, off = (left: number) => Math.abs(at(left)! - here);
			expect(here + (y - 88) * 0.35).toBeCloseTo(x);
			expect([off(0.5) > 74, off(0.1) < 60]).toEqual([true, true]);
			for (let left = 2.1; left > 0.1; left -= 0.1) expect(off(left)).toBeLessThanOrEqual(off(left + 0.1));
			expect(Math.sign(at(-0.1, here)! - here)).toBe(way);
			expect(at(-1.5, here)).toBe(null);
		}
	});
	test('nothing gets ready to pounce while she\'s being told to stand still for it', () => {
		const s = car(PASSES), eel = Object.entries(fightContent.enemies).find(([, e]) => e.behavior.do === 'lunge' && !e.needs)![0], e = put(s, eel, 200, f(s).top + 40, { stun: 0, timer: -1 });
		run(s, 1.05, { x: 0, y: 0 });
		Object.assign(e, { stage: 0, timer: -1, x: 200, stun: 0, health: 1e6 });
		Object.assign(f(s).player, { x: 260, y: f(s).top + 40, safe: 1e6 });
		for (let i = 0; i < 100 && train(s)!.left > 0.02; i++) { run(s, 1 / 60); expect(e.stage).toBe(0); }
		expect(train(s)!.left).toBeLessThan(0.6);
	});
	test('the first comes the other way and the next from behind', () => {
		const s = car(PASSES);
		expect(run(s, 12).flatMap((h) => (h.type === 'passes' ? [h.way] : [])).slice(0, 2)).toEqual([-1, 1]);
	});
});
