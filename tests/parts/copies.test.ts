import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { lurch } from '../../src/rules/jolt.ts';
import { type Copies, front, machine } from '../../src/rules/parts/copies.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { did, f, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { aboard, apart, CRAWLER, place, rang } from './there.ts';

everywhere((room): Copies => ({ do: 'copies', thing: room.things[0]?.thing ?? 'copier', fits: 8, draws: 150, takes: 1, rests: 4, share: 0.6, prints: 'paper-her', lasts: 4, reach: 46, stuns: 1 }));

describe('a photocopier', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	/** Its room with nothing else going on, and her a long way off. */
	function office() {
		const all = aboard('copies'), { s, here } = all;
		f(s).does = [here];
		place(s, 60, f(s).bottom - 6);
		return { ...all, spot: front(machine(sim(s), here.part)!) };
	}
	/** She fidgets, so she doesn't fire. */
	const paces = (t: number) => ({ x: Math.sin(t * 40), y: 0 });

	test('growth that gets to it comes away twice, the second with less in it, and neither has another go', () => {
		const { s, here, spot } = office(), e = put(s, CRAWLER, spot.x + 50, spot.y, { stun: 0, health: 10, full: 10 });
		const all = run(s, 4, paces);
		expect(did(all, 'flash')).toBe(1);
		expect(f(s).growth.map((o) => o.kind)).toEqual([CRAWLER, CRAWLER]);
		const other = f(s).growth.find((o) => o.id !== e.id)!;
		expect(other.full).toBeLessThan(e.full);
		expect(here.now.been.sort()).toEqual([e.id, other.id].sort());
		expect(here.now.made).toEqual([other.id]);
		run(s, here.part.rests + 3, paces);
		expect(f(s).growth.length).toBe(2);
	});
	test('growth behind it goes round it to get there, whichever way it came from', () => {
		const { s, here } = office(), { box } = machine(sim(s), here.part)!, [left, top, right] = box!;
		for (const kind of Object.keys(fightContent.enemies).filter((id) => { const e = fightContent.enemies[id]!; return !e.rooted && !e.harmless && !e.hidden && e.health <= here.part.fits; })) for (const x of [left + 2, (left + right) / 2, right - 2]) {
			Object.assign(f(s), { growth: [] });
			Object.assign(here.now, { rests: 0, by: null, next: null, been: [], made: [] });
			// Behind it is as good as next to it, so it always fancies a go.
			const e = put(s, kind, x, top - 4, { stun: 0, health: here.part.fits });
			run(s, 6, paces);
			expect([kind, x, here.now.been.includes(e.id)]).toEqual([kind, x, true]);
		}
	});
	test('she gets a paper one of herself, and growth goes for that until it falls over. It doesn\'t go off', () => {
		const { s, here, spot } = office();
		place(s, spot.x, spot.y);
		const all = run(s, here.part.takes + 0.1);
		expect(rang(all, here.part.sounds!.comes!)).toBe(1);
		expect(f(s).bait).toMatchObject({ copy: here.part.prints });
		const paper = { ...f(s).bait! }, e = put(s, CRAWLER, spot.x - 90, spot.y + 20, { stun: 0, health: 1e4 });
		place(s, 400, f(s).bottom - 6);
		run(s, 2, paces);
		expect(apart(e, paper)).toBeLessThan(20);
		expect(did(run(s, here.part.lasts, paces), 'blast')).toBe(0);
		expect(f(s).bait).toBe(null);
		expect(f(s).growth.length).toBe(1);
	});
	test('whoever\'s there first has it until they walk off', () => {
		const { s, here, spot } = office();
		place(s, spot.x, spot.y);
		run(s, 0.2);
		const e = put(s, CRAWLER, spot.x + 6, spot.y, { stun: 0, health: 1e4 });
		run(s, 0.2);
		expect(here.now.by).toBe(0);
		place(s, 60, f(s).bottom - 6);
		run(s, 0.2, paces);
		expect(here.now.by).toBe(e.id);
	});
	test('what\'s too big for it doesn\'t get one', () => {
		const { s, here, spot } = office(), big = Object.entries(fightContent.enemies).find(([, e]) => e.behavior.do === 'lunge' && e.health > here.part.fits)![0], e = put(s, big, spot.x, spot.y, { stun: 0, health: 1e4 });
		run(s, 0.1, paces);
		expect([here.now.by, here.now.next]).toEqual([null, null]);
		expect(e.health).toBe(1e4);
	});
	test('dazzles whatever\'s round it and leaves her be', () => {
		const { s, here, spot } = office();
		place(s, spot.x, spot.y);
		run(s, here.part.takes - 0.2);
		const near = put(s, CRAWLER, spot.x + 30, spot.y, { stun: 0, health: 1e4 }), far = put(s, CRAWLER, spot.x - 150, spot.y, { stun: 0, health: 1e4 }), was = s.run.health;
		here.now.been = [near.id, far.id];
		run(s, 0.3);
		expect(near.stun).toBeGreaterThan(0);
		expect(far.stun).toBe(0);
		expect(s.run.health).toBe(was);
	});
	test('a jolt sets it off with nobody at it, so nothing comes out', () => {
		const { s, here } = office();
		f(s).player.still = 1;
		lurch(sim(s), 1);
		expect(did(run(s, 0.1, paces), 'flash')).toBe(1);
		expect(f(s).bait).toBe(null);
		expect(here.now.rests).toBeGreaterThan(0);
	});
	test('has to have a machine in the room, and something to print', () => {
		const id = Object.keys(fightContent.rooms).find((r) => fightContent.rooms[r]!.does?.some((p) => p.do === 'copies'))!, room = fightContent.rooms[id]!;
		const bad = (more: Partial<Copies>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, does: room.does!.map((p) => (p.do === 'copies' ? { ...p, ...more } : p)) } } }, REAL).join('\n');
		expect(bad({ thing: 'sofa' })).toContain('sofa');
		expect(bad({ prints: 'nobody' })).toContain('nobody');
	});
});
