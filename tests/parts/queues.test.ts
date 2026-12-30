import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { type Queues, spotOf, waiting } from '../../src/rules/parts/queues.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { loosen } from '../../src/rules/surroundings.ts';
import { f, put, run } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { aboard, apart, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

everywhere((room) => fitted(room, (left, _, right, bottom): Queues => ({ do: 'queues', line: [[left, bottom - 6], [right, bottom - 6]], each: 12, most: 4, calls: 2, after: 4 })));

describe('a line', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), paces = (t: number) => ({ x: Math.sin(t * 40), y: 0 });
	/** Some of them in line, with her out of the way. */
	function lined(many = 4) {
		const all = aboard('queues'), { s, here } = all, each: Growth[] = [];
		f(s).does = [here];
		f(s).player.safe = 1e6;
		here.part = { ...here.part, calls: 1e6 };
		here.now.next = 1e6;
		place(s, f(s).width - 30, f(s).bottom - 4);
		for (let i = 0; i < many; i++) each.push(put(s, CRAWLER, 224, f(s).top + 6 + i * 8, { stun: 0, health: 30, full: 30 }));
		run(s, 7, paces);
		return { ...all, each };
	}
	const post = (s: Shift, room: Room) => f(s).things.find((t) => t.kind === partOf(room, 'queues').posts)!;

	test('they stand in it one behind the other, facing the front', () => {
		const { s, here, each } = lined();
		expect(each.map((e) => waiting(here, e))).toEqual(each.map(() => 'waits'));
		here.now.waits.forEach(({ id }, i) => expect(apart(f(s).growth.find((e) => e.id === id)!, spotOf(here.part, i))).toBeLessThan(2));
		const [[x], [back]] = here.part.line as [[number], [number]];
		for (const e of each) expect(e.face).toBe(Math.sign(x - back));
	});
	test('one at a time is called, with a moment\'s notice, and that one comes for her', () => {
		const { s, here, each } = lined(), { number } = here.now, order = here.now.waits.map((o) => o.id);
		here.now.next = 3;
		const all = run(s, 3, paces);
		expect(here.now.number).toBe(number + 1);
		expect(rang(all, here.part.sounds!.comes!)).toBe(1);
		run(s, 1, paces);
		expect(here.now.been).toEqual([order[0]]);
		expect(here.now.waits.map((o) => o.id)).toEqual(order.slice(1));
		run(s, 4, paces);
		const front = each.find((e) => e.id === order[0])!;
		expect(front.x).toBeGreaterThan(here.part.line[0]![0]! + 60);
	});
	test('one that\'s hit isn\'t waiting any more, and the rest move up', () => {
		const { s, here, each } = lined(), [first] = here.now.waits;
		each.find((e) => e.id === first!.id)!.health -= 2;
		run(s, 2, paces);
		expect(here.now.been).toEqual([first!.id]);
		expect(here.now.waits.length).toBe(3);
		expect(apart(f(s).growth.find((e) => e.id === here.now.waits[0]!.id)!, spotOf(here.part, 0))).toBeLessThan(2);
	});
	test('no more than there\'s room for, and the rest come for her', () => {
		const { here, each } = lined(12);
		expect(here.now.waits.length).toBe(here.part.most);
		expect(each.filter((e) => !waiting(here, e)).length).toBe(12 - here.part.most);
	});
	test('knock a post over and they all come. It\'s up again later, where it was', () => {
		const { s, here, each, room } = lined(), one = post(s, room), { x, y } = one;
		one.health = 0;
		f(s).things = f(s).things.filter((t) => t !== one);
		const all = run(s, 0.1, paces);
		expect([here.now.waits.length, here.now.been.length, all.filter((h) => h.type === 'voice').length]).toEqual([0, each.length, 1]);
		run(s, here.part.after + 0.2, paces);
		expect(f(s).things.some((t) => t.kind === here.part.posts && t.x === x && t.y === y)).toBe(true);
		const late = put(s, CRAWLER, 200, 90, { stun: 0 });
		run(s, 0.1, paces);
		expect(here.now.waits.map((o) => o.id)).toEqual([late.id]);
	});
	test('a train going by, or this one braking, knocks them all over', () => {
		const { s, here, room } = lined();
		loosen(sim(s));
		run(s, 0.1, paces);
		expect(post(s, room)).toBeUndefined();
		expect(here.now.down).toBeGreaterThan(0);
	});
	test('a file whose line is off the floor, or too short, or has nothing to hang ropes from, says so', () => {
		const say = (change: Partial<Queues>) => { const c = structuredClone(fightContent), id = Object.keys(c.rooms).find((r) => c.rooms[r]!.does?.some((p) => p.do === 'queues'))!; Object.assign(partOf(c.rooms[id]!, 'queues'), change); return checkFight(c, REAL).join(' '); };
		expect(say({ line: [[100, 20], [240, 120]] })).toMatch(/runs off the floor/);
		expect(say({ most: 40 })).toMatch(/isn't room for 40/);
		expect(say({ posts: 'till' })).toMatch(/needs? two/);
		expect(say({ posts: 'nothing-like-it' })).toMatch(/no content\/things/);
	});
	test('it keeps its place in a whole ride', () => { const { s } = aboard('queues'); run(s, 30, paces); expect(hereOf(s, 'queues').now.number).toBeGreaterThan(0); });
});
