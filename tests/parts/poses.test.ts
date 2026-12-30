import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { type Poses, posing } from '../../src/rules/parts/poses.ts';
import { f, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { aboard, CRAWLER, partOf, place, rang } from './there.ts';

const OTHER = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'lunge')!;
everywhere((): Poses => ({ do: 'poses', kinds: [CRAWLER], sees: 130, waits: 0.3, quick: 1.4 }));

describe('growth that stands still while she looks', () => {
	/** Its room with nothing in it, and her in the middle facing right. */
	function shop() {
		const all = aboard('poses'), { s, here } = all;
		Object.assign(f(s), { does: [here], things: [] });
		place(s, 200, f(s).top + 50);
		f(s).player.face = 1;
		return all;
	}
	/** Up and down, so she doesn't fire and goes on facing the way she was. */
	const paces = (t: number) => ({ x: 0, y: Math.sin(t * 40) });

	test('stops while she\'s facing it, and comes on once she\'s turned round', () => {
		const { s, here } = shop(), e = put(s, CRAWLER, 280, f(s).top + 50, { stun: 0, health: 1e4 }), was = e.x;
		run(s, 1, paces);
		expect(posing(here, e)).toBe(true);
		expect(Math.abs(e.x - was)).toBeLessThan(2);
		f(s).player.face = -1;
		run(s, here.part.waits / 2, paces);
		expect(posing(here, e)).toBe(true);
		run(s, 1, paces);
		expect(posing(here, e)).toBe(false);
		expect(e.x).toBeLessThan(was - 10);
	});
	test('is quicker behind her back than it is anywhere else', () => {
		const far = (quick: number) => { const { s, here } = shop(); here.part = { ...here.part, quick }; const e = put(s, CRAWLER, 100, f(s).top + 50, { stun: 0, health: 1e4 }); run(s, 0.8, paces); return e.x - 100; };
		expect(far(1.5)).toBeGreaterThan(far(1) * 1.3);
	});
	test('doesn\'t bother if she can\'t see it for something a shot wouldn\'t go through', () => {
		const all = aboard('poses'), { s, here } = all, rack = f(s).things.find((t) => t.box && fightContent.things[t.kind]!.stops?.includes('shots'))!, [left, top, right, bottom] = rack.box!, y = (top + bottom) / 2, side = left > 60 ? -1 : 1;
		f(s).does = [here];
		place(s, side < 0 ? left - 14 : right + 14, y);
		f(s).player.face = side < 0 ? 1 : -1;
		const e = put(s, CRAWLER, side < 0 ? right + 8 : left - 8, y, { stun: 0, health: 1e4 });
		run(s, 0.1, paces);
		expect(posing(here, e)).toBe(false);
		f(s).things = f(s).things.filter((t) => t !== rack);
		run(s, 0.1, paces);
		expect(posing(here, e)).toBe(true);
	});
	test('makes a sound each time another one stops', () => {
		const { s, here } = shop(), sound = here.part.sounds!.comes!;
		put(s, CRAWLER, 280, f(s).top + 50, { stun: 0, health: 1e4 });
		expect(rang(run(s, 0.5, paces), sound)).toBe(1);
		put(s, CRAWLER, 250, f(s).top + 30, { stun: 0, health: 1e4 });
		expect(rang(run(s, 0.5, paces), sound)).toBe(1);
	});
	test('is only the kinds it says, and only from so near', () => {
		const { s, here } = shop(), eel = put(s, OTHER, 280, f(s).top + 50, { stun: 0, health: 1e4 }), far = put(s, CRAWLER, 200 + here.part.sees + 40, f(s).top + 50, { stun: 0, health: 1e4 });
		run(s, 0.1, paces);
		expect([posing(here, eel), posing(here, far)]).toEqual([false, false]);
	});
	test('can be hit all the same, and nothing\'s posing once the ride\'s over', () => {
		const { s, here } = shop(), e = put(s, CRAWLER, 260, f(s).top + 50, { stun: 0, health: 30, full: 30 });
		run(s, 1.2);
		expect(e.health).toBeLessThan(30);
		f(s).over = 'lit';
		run(s, 0.1, paces);
		expect(here.now.still).toEqual([]);
	});
	test('has to be a kind there is', () => {
		const c = structuredClone(fightContent);
		partOf(Object.values(c.rooms).find((r) => r.does?.some((p) => p.do === 'poses'))!, 'poses').kinds = ['nobody'];
		expect(checkFight(c, REAL).join('\n')).toContain('nobody');
	});
});
