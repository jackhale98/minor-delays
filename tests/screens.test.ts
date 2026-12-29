import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { car } from './parts/everywhere.ts';
import { did, f, put, run, thing } from './rules.ts';

// Growth gets to a lit screen if she doesn't, and either way it's dark for a while.

describe('a screen', () => {
	const lit = () => { const s = car(); thing(s, 'screen', 200, f(s).top + 2); Object.assign(f(s).player, { x: 200, y: f(s).top + 14 }); return s; };
	const rests = fightContent.things['screen']!.flashes!.rests;
	test('dashing into one stuns what\'s near it, and then it\'s dark for a while', () => {
		const s = lit(), near = put(s, 'crawler', 240, f(s).top + 20, { stun: 0 }), far = put(s, 'crawler', 340, f(s).top + 20, { stun: 0 });
		expect(did(run(s, 0.4, { x: 0, y: -1, dash: true }), 'flash')).toBe(1);
		expect([near.stun > 0.5, far.stun > 0.5]).toEqual([true, false]);
		expect(f(s).things[0]!.spent).toBeGreaterThan(rests - 1);
		expect(did(run(s, 1, { x: 0, y: -1, dash: true }), 'flash')).toBe(0);
		f(s).growth = [];
		run(s, rests);
		expect(f(s).things[0]!.spent).toBeLessThanOrEqual(0);
	});
	test('growth that gets to it first comes away stronger, and only once', () => {
		const s = lit(), e = put(s, 'crawler', 190, f(s).top + 12, { stun: 0, health: 4, full: 4 });
		Object.assign(f(s).player, { x: 40, y: f(s).bottom - 6, still: 0 });
		const all = run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 }));
		expect([did(all, 'fed'), e.fed! > 1, e.full > 4]).toEqual([1, true, true]);
		f(s).things[0]!.spent = 0;
		expect(did(run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 })), 'fed')).toBe(0);
	});
	test('hitting what\'s feeding sets it off', () => {
		const s = lit(), e = put(s, 'crawler', 200, f(s).top + 8, { stun: 0 });
		Object.assign(f(s).player, { x: 60, y: f(s).bottom - 6 });
		const all = run(s, 3);
		expect(did(all, 'fed')).toBe(0);
		expect(did(all, 'flash')).toBe(1);
		expect(e.fed).toBeUndefined();
	});
});

test('the train only says to leave the screens alone once a ride', () => {
	const s = car(), says = () => { const e = put(s, 'crawler', 190, f(s).top + 12, { stun: 0 }), all = run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 })); f(s).growth = []; for (const t of f(s).things) t.spent = 0; return [did(all, 'fed'), did(all, 'voice'), e.fed! > 1]; };
	thing(s, 'screen', 200, f(s).top + 2);
	thing(s, 'screen', 420, f(s).top + 2);
	Object.assign(f(s).player, { x: 40, y: f(s).bottom - 6 });
	expect([says(), says()]).toEqual([[1, 1, true], [1, 0, true]]);
});
