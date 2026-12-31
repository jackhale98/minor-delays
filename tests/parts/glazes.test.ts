import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { chosen, type Doing, type Glazes, lightOf, shakes } from '../../src/rules/parts/glazes.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { f, run, STILL } from '../rules.ts';
import { at, place } from './there.ts';

const part = fightContent.rooms['glass-hall']!.does!.find((d): d is Glazes => d.do === 'glazes')!;
/** The hall, with her in the light from one bay and nothing on its way down. */
function hall(bay = part.bays.length - 1) {
	const { s, here } = at('glazes') as { s: Shift; here: Doing };
	run(s, 0.05);
	const l = lightOf(f(s), part, bay);
	place(s, l.x, l.y);
	Object.assign(here.now, { at: bay, moves: 0, since: 0, next: 1e6, drops: [] });
	f(s).player.safe = 0;
	return { s, here, it: () => f(s).growth.find((e) => e.id === here.now.id)! };
}
/** Glass from every bay that has some, a moment from landing. */
const shake = (s: Shift, { now }: Doing) => { now.drops = part.bays.flatMap((_, i) => (now.bays[i]!.left ? [{ ...shakes(f(s), part, i), left: 0.3, of: 1, what: 'glass' as const }] : [])); };

describe('a glass roof with something living in it', () => {
	test('she shoots the glass whose light she\'s in, and none from anywhere else', () => {
		for (const i of part.bays.keys()) { const { s, here } = hall(i); expect(chosen({ fight: f(s) }, here)).toBe(i); }
		const { s, here } = hall();
		place(s, (lightOf(f(s), part, 0).x + lightOf(f(s), part, 1).x) / 2, f(s).top + 44);
		run(s, 2);
		expect(here.now.told.broke).toBe(0);
	});
	test('what\'s up there isn\'t hurt until its own glass lands on it', () => {
		const { s, here, it } = hall(), full = it().health;
		run(s, 0.6);
		expect([here.now.does, it().health]).toEqual(['waits', full]);
		for (let t = 0; t < 6 && here.now.does !== 'down'; t += 0.1) run(s, 0.1);
		expect([here.now.does, here.now.told.caught]).toEqual(['down', 1]);
		expect(it().health).toBeLessThan(full);
	});
	test('while the button\'s held the board\'s up, glass can\'t hurt her, and she can\'t shoot', () => {
		const { s, here } = hall(), { health } = s.run;
		here.now.board = part.wears;
		shake(s, here);
		run(s, 1.5, { ...STILL, holds: true });
		expect([s.run.health, here.now.board, here.now.told.broke]).toEqual([health, part.wears - 1, 0]);
		run(s, 0.05);
		expect(f(s).player.covered).toBeUndefined();
	});
	test('without one it does, unless she\'s where there\'s no glass left', () => {
		for (const open of [false, true]) {
			const { s, here } = hall(1), { health } = s.run;
			if (open) here.now.bays.forEach((b) => { f(s).growth = f(s).growth.filter((e) => e.id !== b.id); Object.assign(b, { id: null, left: 0 }); });
			shake(s, here);
			run(s, 0.5);
			expect(s.run.health).toBe(open ? health : health - 1);
		}
	});
});
