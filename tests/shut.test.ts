import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { Shut } from '../src/drawing/shut.ts';
import { WALL } from '../src/rules/surroundings.ts';
import { STEP } from '../src/rules/fight.ts';
import { f, RIVET, run, start } from './rules.ts';

// A fight can be on part of a room. The rest is closed off until she's won it.

const parts = Object.entries(fightContent.rooms).filter(([, r]) => r.part !== undefined), whole = (id: string) => Object.values(fightContent.rooms).find((r) => r.before === id)!;

describe('a fight on part of a room', () => {
	test('there\'s one at least, and what it\'s part of goes on past an end of it', () => { expect(parts.length).toBeGreaterThan(0); for (const [id, r] of parts) expect(whole(id).width).toBeGreaterThan(r.width); });
	test('nobody and nothing gets past its ends, and everything it needs is between them', () => {
		for (const [, r] of parts) for (const at of [...(r.things ?? []), ...(r.uses ?? []), ...(r.nests?.at ?? []), ...(r.start ? [r.start] : [])]) expect(at.x > 0 && at.x < r.width).toBe(true);
		const s = start(RIVET, { lights: true, lit: [] }), { width } = f(s);
		f(s).growth = []; f(s).nextWave = 1e6;
		for (const x of [-1, 1]) { run(s, 8, () => { s.run.health = 5; return { x, y: 0 }; }); expect(f(s).player.x).toBe(x < 0 ? WALL : width - WALL); expect(f(s).over).toBeNull(); }
	});
	test('when the lights come on she\'s where she was, in the whole of it', () => {
		const s = start(RIVET, { lights: true, lit: [] }), { room } = f(s), { part = 0, uses } = fightContent.rooms[room]!, at = { x: uses![0]!.x + 3, y: uses![0]!.y + 6 };
		f(s).growth = []; f(s).nextWave = 1e6;
		Object.assign(f(s).player, at);
		s.throwSwitch();
		run(s, 4);
		expect([f(s).kind, f(s).width]).toEqual(['home', whole(room).width]);
		expect([f(s).player.x, f(s).player.y]).toEqual([at.x + part, at.y]);
	});
});

describe('the checks', () => {
	const [id, r] = parts.find(([, p]) => p.by)!, says = (more: object, of = id) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [of]: { ...fightContent.rooms[of]!, ...more } } }, REAL).join('\n'), [on, all] = Object.entries(fightContent.rooms).find(([, h]) => h.before === id)!;
	test('it says where the way in is, and there\'s something there to go in by', () => {
		expect(says({})).toBe('');
		expect(says({ by: undefined })).toContain('has to say where the way in is');
		expect(says({ by: { x: r.width / 2, y: 120 } })).toContain('is the foot of a way in');
	});
	test('it can have a wall the room it turns into doesn\'t, which burns back, and never the other way round', () => expect(says({ things: [...all.things, { thing: 'long-table', x: r.part! + 200, y: 130, box: [r.part! + 150, 120, r.part! + 250, 132] }] }, on)).toContain('has to have the same walls'));
	test('it fits inside it', () => expect(says({ part: all.width - r.width + 1 })).toContain('has to be narrower and fit inside it'));
});

describe('what closes it off', () => {
	const floor = { top: 66, bottom: 172 }, all = (s: Shut, secs: number) => { const gone = []; for (let t = 0; t < secs; t += STEP) gone.push(...s.step(STEP, true)); return gone; };
	test('there\'s some at each end there\'s more behind, right down the floor, and none at one there isn\'t', () => {
		const both = new Shut(100, 200, 460, floor), right = new Shut(0, 200, 460, floor);
		expect([both.clumps.filter((c) => c.x < 0).length, both.clumps.filter((c) => c.x > 460).length]).toEqual([5, 5]);
		expect(right.clumps.every((c) => c.x > 460)).toBe(true);
	});
	test('it stays for as long as the fight does, and then every bit of it goes, once, before the room changes', () => {
		const s = new Shut(100, 200, 460, floor);
		for (let t = 0; t < 60; t++) expect(s.step(1, false)).toEqual([]);
		expect([s.left.length, s.open]).toEqual([10, 0]);
		const gone = all(s, 3);
		expect([gone.length, new Set(gone).size, s.left.length, s.open]).toEqual([10, 10, 0, 1]);
	});
	test('at an end she\'s just come in by it grows up behind her, and the other\'s shut already', () => {
		const s = new Shut(100, 200, 460, floor, 26), left = () => s.left.filter((c) => c.x < 0).length;
		expect([left(), s.left.length]).toEqual([0, 5]);
		for (let t = 0; t < 1; t += STEP) s.step(STEP, false);
		expect([left(), s.left.length]).toEqual([5, 10]);
	});
	test('nobody sees past it before any of it\'s gone', () => { const s = new Shut(100, 200, 460, floor); while (!all(s, STEP).length); expect(s.open).toBe(0); });
});
