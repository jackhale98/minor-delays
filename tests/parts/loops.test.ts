import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { goIn } from '../../src/rules/beyond.ts';
import { bossMark } from '../../src/rules/boss.ts';
import type { FightContent } from '../../src/rules/content.ts';
import { COMES, type Loops } from '../../src/rules/parts/loops.ts';
import { wrong } from '../../src/rules/parts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { f, light, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, hereOf, partOf, place, rang } from './there.ts';

everywhere(({ width }): Loops => ({ do: 'loops', at: width / 2, every: 14, stays: 6 }));

const [ID, YARD] = Object.entries(fightContent.beyond).flatMap(([id, b]) => Object.keys(b.rooms).filter((r) => fightContent.rooms[r]!.does?.some((p) => p.do === 'loops')).map((r) => [id, r] as const))[0]!, ROOM = fightContent.rooms[YARD]!, PART = partOf(ROOM, 'loops'), { boss: BOSS, rooms } = fightContent.beyond[ID]!;
const BOOTS = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.boots)!, ABOARD = Object.values(rooms[YARD]!).find((d) => d.train)!.to!, ON = ROOM.uses!.find((u) => u.does === 'board')!, OFF = fightContent.rooms[ABOARD]!.uses!.find((u) => u.does === 'alight')!;
/** Out of the back door of the station, with the lights on. */
const outside = (content: FightContent = fightContent, tool: string | null = BOOTS): Shift => { const s = arrive(ID, content, { tools: tool ? [tool] : [], tool }); light(s); goIn(s.content, s.run, YARD, 'front'); return s; };
/** At the ramp, however long it's been since it stopped there. */
const atIt = (s: Shift, since = 0) => { hereOf(s, 'loops').now.since = since; place(s, ON.x, ON.y); return s; };

describe('a train that goes round', () => {
	test('she sees it come in soon after she\'s out there, and it says so first, then as it stops and as it goes', () => {
		const s = outside(), { sounds, every, stays } = PART, all = run(s, COMES * 1.4 + 0.2);
		expect([rang(all, sounds!.warns!), rang(all, sounds!.comes!), rang(all, sounds!.over!)]).toEqual([1, 1, 0]);
		const round = run(s, every);
		expect([rang(round, sounds!.warns!), rang(round, sounds!.comes!), rang(round, sounds!.over!)]).toEqual([1, 1, 1]);
		expect(stays).toBeGreaterThan(4);
	});
	test('she can get on for as long as it\'s at the ramp, and not while it isn\'t', () => {
		const s = outside();
		expect(atIt(s).near?.does).toBe('board');
		expect(atIt(s, PART.stays - 0.1).near?.does).toBe('board');
		expect(atIt(s, PART.stays + 0.1).near).toBeNull();
		expect(s.getOn()).toBe(false);
		expect(atIt(s, PART.every - 0.1).near).toBeNull();
	});
	test('getting on takes her to what\'s aboard, and walking at it doesn\'t', () => {
		const s = atIt(outside());
		run(s, 1, { x: 1, y: -1 });
		expect(f(s).room).toBe(YARD);
		atIt(s);
		expect(s.getOn()).toBe(true);
		run(s, 0.2);
		expect([f(s).room, f(s).boss!.kind]).toEqual([ABOARD, BOSS]);
	});
	test('it\'s hers once whatever had it is dead: it stays where it is, and she can get off and on again', () => {
		const s = outside();
		s.run.opened.push(bossMark(ID, BOSS!));
		goIn(s.content, s.run, YARD, 'front');
		const all = run(s, PART.every * 2);
		expect(all.filter((h) => h.type === 'sound')).toEqual([]);
		place(s, ON.x, ON.y);
		s.getOn();
		run(s, 0.2);
		expect([f(s).room, f(s).growth.length]).toEqual([ABOARD, 0]);
		place(s, OFF.x, OFF.y);
		expect(s.near?.does).toBe('alight');
		s.getOn();
		run(s, 0.2);
		// Down at the ramp, and not at the door she came out by.
		expect([f(s).room, Math.abs(f(s).player.x - PART.at) < 40]).toEqual([YARD, true]);
	});
	test('she sees the water\'s live and can\'t get to it without the boots', () => {
		const without = outside(fightContent, null);
		without.run.health = without.run.full = 1e6;
		place(without, 60, ROOM.top + 40);
		run(without, 8, { x: 1, y: 0 });
		expect(f(without).player.x).toBeLessThan(ON.x - ON.reach!);
		const s = outside();
		place(s, 60, ROOM.top + 40);
		run(s, 8, { x: 1, y: 0 });
		expect(f(s).player.x).toBeGreaterThan(ON.x - ON.reach!);
		expect(s.run.health).toBe(s.run.full);
	});
});

test('it says what\'s wrong with one', () => {
	expect(wrong(fightContent, PART, ROOM)).toEqual([]);
	expect(wrong(fightContent, PART, null).join()).toContain('goes by a room');
	expect(wrong(fightContent, { ...PART, at: ROOM.width + 1 }, ROOM).join()).toContain('outside it');
	expect(wrong(fightContent, { ...PART, every: PART.stays + 1 }, ROOM).join()).toContain('back before it\'s gone');
});
