import { describe, expect, test } from 'vitest';
import { fightContent, home } from '../src/content/index.ts';
import { burnt, platformDoor, shutOut, toTake } from '../src/rules/beyond.ts';
import type { Shift } from '../src/rules/shift.ts';
import { getOffAt } from '../src/play/trial.ts';
import { did, f, light, run, start } from './rules.ts';
import { ALL, arrive, near, place } from './parts/there.ts';

// A station with its nests on the platform, and somewhere off it that's shut until she has the right tool.

const { beyond, rooms, barriers, tools } = fightContent, [AT, PLACE] = Object.entries(beyond).find(([, b]) => b.by)!, BARRIER = barriers[PLACE.by!]!, [TOOL] = BARRIER.needs as [string], END = PLACE.in;
const LIT = Object.values(rooms).find((r) => r.kind === 'stop' && r.at === AT)!, DOWN = LIT.uses!.find((u) => u.does === 'down')!;
const door = (s: Shift) => f(s).things.find((t) => t.x === DOWN.x && t.y === DOWN.y)?.kind, to = (s: Shift, does: string) => { const u = rooms[f(s).room]!.uses!.find((o) => o.does === does)!; place(s, u.x, u.y + 16); };
const give = (s: Shift) => { s.run.tools = [TOOL]; return s; };
/** On the platform with its lights on, whether or not she's got what opens it. */
const lit = (has: boolean, opened: string[] = []) => { const s = start(undefined, { ...near(AT).from, lit: [home.station, AT], tools: has ? [TOOL] : [], opened, seed: 3 }, ALL); getOffAt(s, AT); return s; };

describe('somewhere boarded up', () => {
	test('is there to be seen in the dark, and it keeps quiet while she\'s fighting', () => {
		const s = give(arrive(AT));
		expect([f(s).kind, door(s)]).toEqual(['station', BARRIER.door]);
		s.run.health = s.run.full = 1e6;
		place(s, DOWN.x, DOWN.y + 16);
		expect(['open', 'down', 'press']).not.toContain(s.near?.does);
		expect([s.open(), did(run(s, 1, { x: 0, y: -1 }), 'shut')]).toEqual([false, 0]);
		// Nobody comes up inside it.
		for (const e of f(s).growth.filter((o) => o.nest)) expect(Math.hypot(e.x - DOWN.x, e.y - DOWN.y)).toBeGreaterThan(30);
	});
	test('without the tool she sees that it\'s shut, and there\'s no button', () => {
		const s = lit(false);
		expect(door(s)).toBe(BARRIER.door);
		place(s, DOWN.x, DOWN.y + 16);
		expect(s.near?.does).not.toBe('open');
		expect(s.near?.does).not.toBe('down');
		expect(s.open()).toBe(false);
		s.goDown();
		expect(did(run(s, 1, { x: 0, y: -1 }), 'shut')).toBe(1);
		expect(f(s).kind).toBe('stop');
	});
	test('with it she pries it open, for good, and it\'s the way in from then on', () => {
		const s = lit(true);
		place(s, DOWN.x, DOWN.y + 16);
		expect(s.near).toMatchObject({ does: 'open', says: BARRIER.button });
		expect(s.open()).toBe(true);
		expect([door(s), s.near?.does, s.run.opened.includes(platformDoor(AT)), shutOut(s.content, s.run)]).toEqual([PLACE.door, 'down', true, undefined]);
		s.goDown();
		expect(f(s).room).toBe(END);
		// Next time it's open whatever she has with her.
		expect(door(lit(false, [platformDoor(AT)]))).toBe(PLACE.door);
	});
	test('the page and what there is to take home stay on the platform, for somebody who can\'t get in', () => {
		const s = lit(false);
		expect(toTake(s.content, s.run)).toBeDefined();
		for (const does of ['read', 'take'] as const) { to(s, does); expect(s.near?.does).toBe(does); }
		expect(rooms[END]!.uses!.some((u) => u.does === 'read' || u.does === 'take')).toBe(false);
	});
	test('burning it out pays once, with cards as good as from the far end', () => {
		const s = lit(true);
		place(s, DOWN.x, DOWN.y + 16);
		s.open();
		s.goDown();
		const { found } = s.run, before = found.length;
		light(s);
		expect([burnt(s.run, AT), found.length - before]).toEqual([true, PLACE.pays!.finds]);
		expect(PLACE.pays!.minutes).toBeGreaterThan(s.run.out[AT]!);
	});
	test('nothing about it comes up while the growth\'s back on the platform', () => {
		const s = lit(true);
		f(s).back = { ...LIT.nests!.or!, thing: null } as never;
		s.fix();
		expect(f(s).kind).toBe('station');
		place(s, DOWN.x, DOWN.y + 16);
		expect(['open', 'down']).not.toContain(s.near?.does);
		expect(tools[TOOL]!.from).not.toBe(AT);
	});
});
