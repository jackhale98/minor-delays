import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { lurch } from '../../src/rules/jolt.ts';
import { type Bumps, bumpers, resting } from '../../src/rules/parts/bumps.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { did, f, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { aboard, apart, CRAWLER, partOf, place, rang } from './there.ts';

everywhere((room): Bumps => ({ do: 'bumps', things: { [room.things[0]?.thing ?? 'bumper']: { pushes: 280, damage: 1, scores: 10 } }, rests: 0.8, her: 0.2, dies: 20, out: 200, gives: 1000, tilts: 2 }));

describe('bumpers', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	/** The table with nobody on it but her, a long way from any of them. */
	function table() {
		const all = aboard('bumps'), { s, here } = all, each = bumpers(sim(s), here.part);
		f(s).does = [here];
		place(s, 224, f(s).top + 14);
		return { ...all, cap: each.find((t) => !t.does.up)!, flip: each.find((t) => t.does.up)! };
	}
	const paces = (t: number) => ({ x: Math.sin(t * 40), y: 0 });

	test('growth that touches one goes back the way it came, with less in it, and that scores', () => {
		const { s, here, cap } = table(), e = put(s, CRAWLER, cap.x + cap.size + 12, cap.y, { stun: 0, health: 30, full: 30 }), all = run(s, 0.3, paces);
		expect(e.x).toBeGreaterThan(cap.x + cap.size + 30);
		expect(e.health).toBeLessThan(30);
		expect(here.now.score).toBe(cap.does.scores);
		expect(rang(all, here.part.sounds!.comes!)).toBe(1);
	});
	test('she\'s thrown for a moment and it costs her nothing', () => {
		const { s, here, cap } = table(), was = s.run.health;
		place(s, cap.x + cap.size + 4, cap.y);
		run(s, 0.05);
		expect(f(s).player.thrown).toBeGreaterThan(0);
		run(s, here.part.her + 0.1);
		expect(f(s).player.thrown).toBeLessThanOrEqual(0);
		expect(apart(f(s).player, cap)).toBeGreaterThan(cap.size + 16);
		expect(s.run.health).toBe(was);
	});
	test('one that\'s been hit rests, and the others don\'t', () => {
		const { s, here, cap } = table(), first = put(s, CRAWLER, cap.x + cap.size + 10, cap.y, { stun: 0, health: 1e4 });
		run(s, 0.05, paces);
		expect(resting(here, cap)).toBe(true);
		expect(bumpers(sim(s), here.part).filter((t) => resting(here, t)).length).toBe(1);
		const next = put(s, CRAWLER, cap.x - cap.size - 8, cap.y, { stun: 9, health: 1e4 });
		run(s, here.part.rests / 2, paces);
		expect(next.health).toBe(1e4);
		run(s, here.part.rests, paces);
		expect(next.health).toBeLessThan(1e4);
		expect(first.health).toBeLessThan(1e4);
	});
	test('one that\'s up throws toward the doors, whichever side it\'s touched from', () => {
		for (const side of [-1, 1]) {
			const { s, flip } = table(), e = put(s, CRAWLER, flip.x + side * 10, flip.y - 6, { stun: 0, health: 1e4 }), was = e.y;
			run(s, 0.25, paces);
			expect(e.y).toBeLessThan(was - 30);
		}
	});
	test('what it says about that waits for whatever she\'s being warned of', () => {
		const { s, here } = table(), told = (seconds: number) => run(s, seconds).some((h) => h.type === 'voice' && h.says === here.part.says);
		Object.assign(here.now, { score: here.part.gives - 1, owes: false });
		put(s, CRAWLER, 200, f(s).top + 40, { health: 0.01, rusting: 1, rust: 1 });
		f(s).braking = 0.6;
		expect(told(0.3)).toBe(false);
		f(s).braking = 0;
		expect(told(0.3)).toBe(true);
		expect(told(0.3)).toBe(false);
	});
	test('growth that dies scores, out of a door scores more, and enough of it gives a cell', () => {
		const { s, here, cap } = table(), { dies, out, gives } = here.part;
		f(s).happened = [];
		put(s, CRAWLER, cap.x + 60, cap.y, { health: 0.5, full: 3 });
		f(s).hearts = [];
		run(s, 1.5);
		expect(here.now.score).toBeGreaterThanOrEqual(dies);
		expect(out).toBeGreaterThan(dies);
		here.now.score = gives - 1;
		const e = put(s, CRAWLER, cap.x + cap.size + 10, cap.y, { stun: 0, health: 1e4 }), all = run(s, 0.1, paces);
		expect(e.health).toBeLessThan(1e4);
		expect(f(s).hearts.length).toBe(1);
		expect(all.some((h) => h.type === 'voice' && h.says === here.part.says)).toBe(true);
	});
	test('a jolt tilts it: nothing throws and nothing scores until it\'s back', () => {
		const { s, here, cap } = table();
		f(s).player.still = 1;
		lurch(sim(s), 1);
		const all = run(s, 0.1, paces);
		expect(all.some((h) => h.type === 'voice' && h.says === here.part.tilt)).toBe(true);
		const e = put(s, CRAWLER, cap.x + cap.size + 8, cap.y, { stun: 9, health: 1e4 }), score = here.now.score;
		run(s, here.part.tilts - 0.5, paces);
		expect([e.health, here.now.score]).toEqual([1e4, score]);
		run(s, 1.5, paces);
		expect(e.health).toBeLessThan(1e4);
	});
	test('the sounds and the things it names are there', () => {
		const c = structuredClone(fightContent), room = Object.values(c.rooms).find((r) => r.does?.some((p) => p.do === 'bumps'))!;
		partOf(room, 'bumps').things = { nothing: { pushes: 1, damage: 1, scores: 1 } };
		expect(checkFight(c, REAL).join('\n')).toContain('nothing');
		expect(did([], 'die')).toBe(0);
	});
});
