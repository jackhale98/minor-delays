import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { STEP } from '../../src/rules/fight.ts';
import { begin, soon, wrong } from '../../src/rules/parts.ts';
import { chosen, covers, type Doing, type Glazes, lightOf, offers, paneAt, shake, under, within } from '../../src/rules/parts/glazes.ts';
import { spraying } from '../../src/rules/hose.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { empty, f, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';

const REAL = Object.values(fightContent.rooms).flatMap((r) => r.does ?? []).find((p): p is Glazes => p.do === 'glazes')!, { out: _, pries: __, tells: ___, ...USUAL } = REAL;
/** A roof over any room, with nothing living in it, so it shakes by itself. Home's too full to keep a board clear of the lamp board as well. */
const over = ({ width, top, bottom, uses = [] }: Pick<Room, 'width' | 'top' | 'bottom' | 'uses'>): Glazes => {
	const many = Math.max(1, Math.floor((width - 40) / 90)), deep = Math.min(40, bottom - top - 8), bays = Array.from({ length: many }, (_, i) => Math.round(width * (i + 0.5) / many));
	return { ...USUAL, bays, light: [0, Math.round(deep / 2) + 2, 44, deep, 0.3], boards: Array.from({ length: Math.ceil(width / 60) }, (_, i) => Math.min(width - 12, 24 + i * 60)).filter((x) => uses.every((u) => u.does === 'lamps' || Math.abs(u.x - x) > 50)), shakes: { every: 1.2, warns: 1.5 } };
};
everywhere(over);

/** One of those in an empty car, with her in the light from a bay and nothing on its way down. */
function there(bay = 0) {
	const s = empty(), part = { ...over(f(s)), shakes: { every: 1e6, warns: 1 } };
	f(s).does = begin([part]);
	f(s).growth = [];
	s.run.health = s.run.full = 50;
	const here = f(s).does[0] as Doing, { x, y } = lightOf(f(s), part, bay);
	Object.assign(f(s).player, { x, y, safe: 0 });
	run(s, STEP);
	return { s, here, part, sim: () => ({ content: s.content, run: s.run, fight: f(s) }) };
}
const glass = (s: Shift, { now }: Doing) => now.bays.map((b) => f(s).growth.find((e) => e.id === b.id)!);

describe('a glass roof', () => {
	test('the glass she shoots is what\'s over the light she\'s in, and there\'s none to shoot from the shade', () => {
		for (const i of over(f(empty())).bays.keys()) {
			const { s, here, sim } = there(i);
			expect(chosen(sim(), here)).toBe(i);
			run(s, 1.2);
			expect(glass(s, here).map((e) => (!e ? 'down' : e.health < e.full ? 'hit' : 'whole'))).toEqual(here.now.bays.map((_, k) => (k === i ? expect.stringMatching(/down|hit/) : 'whole')));
		}
		const { s, here, part, sim } = there();
		f(s).player.x = part.bays[0]! + 44 / 2 + 14;
		expect(chosen(sim(), here)).toBe(-1);
		run(s, 1.5);
		expect(glass(s, here).every((e) => e.health === e.full)).toBe(true);
	});
	test('it comes down exactly where the light was, and nowhere else', () => {
		const { s, here, part } = there(), at = lightOf(f(s), part, 0);
		here.now.drops = [{ bay: 0, left: 0.5, of: 1, whole: true }];
		for (const [x, y, hits] of [[at.x, at.y, true], [at.x - at.wide / 2 + 3, at.y, true], [at.x - at.wide / 2 - 3, at.y, false], [at.x + at.wide / 2 + 3, at.y, false]] as const) expect([x, within({ x, y }, at)]).toEqual([x, hits]);
		run(s, 0.6);
		expect(s.run.health).toBe(49);
	});
	test('while it\'s held up a board stops all of it, she can\'t shoot, and it lasts so many times', () => {
		const { s, here, part, sim } = there();
		here.now.board = part.wears;
		for (let left = part.wears - 1; left >= 0; left--) {
			shake(sim(), here, 0.3);
			run(s, 0.6, { ...STILL, holds: true });
			expect([s.run.health, here.now.board, !!f(s).player.covered]).toEqual([50, left, left > 0]);
		}
		shake(sim(), here, 0.3);
		run(s, 2.5, { ...STILL, holds: true });
		expect(s.run.health).toBe(49);
	});
	test('water stops the moment it\'s up, and what\'s left comes out once it\'s down', () => {
		const { s, here, part } = there(), p = f(s).player;
		s.run.weapon = Object.keys(fightContent.weapons).find((w) => fightContent.weapons[w]!.stop!.some((o) => o.do === 'jet'))!;
		here.now.board = part.wears;
		for (const b of here.now.bays) f(s).growth.find((e) => e.id === b.id)!.health = 1e3;
		Object.assign(p, { charge: 1, still: 0, moved: 1 });
		run(s, 0.3);
		expect(spraying(f(s))).toBe(true);
		s.step({ ...STILL, holds: true });
		expect(spraying(f(s))).toBe(false);
		const { left } = p.jet!;
		run(s, 1, { ...STILL, holds: true });
		expect([spraying(f(s)), p.jet!.left]).toEqual([false, left]);
		run(s, 0.1);
		expect(spraying(f(s))).toBe(true);
	});
	test('down by her side a board stops nothing', () => {
		const { s, here, part, sim } = there();
		here.now.board = part.wears;
		shake(sim(), here, 0.3);
		run(s, 0.6);
		expect([s.run.health, here.now.board]).toEqual([49, part.wears]);
	});
	test('nothing comes down where the glass is gone', () => {
		const { s, here, sim } = there();
		f(s).growth = [];
		Object.assign(here.now.bays[0]!, { id: null, left: 0 });
		shake(sim(), here, 0.3);
		expect(here.now.drops.some((d) => d.bay === 0)).toBe(false);
		run(s, 0.6);
		expect(s.run.health).toBe(50);
	});
	test('once there\'s no glass left she puts the board down, and there\'s no taking another', () => {
		const { s, here, part, sim } = there();
		here.now.board = part.wears;
		for (const b of here.now.bays) Object.assign(b, { left: 0, id: null });
		f(s).growth = [];
		run(s, 0.1);
		Object.assign(f(s).player, { x: part.boards[0], y: f(s).top + 6 });
		expect([here.now.board, offers(sim(), here)]).toEqual([0, null]);
	});
	test('the bays share the whole floor out, so there\'s no gap between two of them', () => {
		const { s, part } = there(), { top, bottom, width } = f(s);
		for (let x = 10; x < width - 10; x += 3) for (let y = top; y <= bottom; y += 6) expect(part.bays.filter((_, i) => within({ x, y }, under(f(s), part, i))).length, `${x}, ${y}`).toBeGreaterThan(0);
	});
	test('it warns for as long as it takes her to get a board and put it up', () => {
		const { s, here, part, sim } = there();
		for (const many of [part.boards.length, 1]) {
			here.now.planks = part.boards.map((_, i) => (i < many ? 1 : 0));
			here.now.drops = [];
			shake(sim(), here, 0.1);
			for (const x of [10, f(s).width / 2, f(s).width - 10]) for (const y of [f(s).top + 6, f(s).bottom - 2]) expect(here.now.drops[0]!.left).toBeGreaterThan(covers(sim(), here, { x, y }));
		}
		// With one in her hands there's no need.
		here.now.board = part.wears;
		here.now.drops = [];
		shake(sim(), here, 1);
		expect(here.now.drops[0]!.left).toBe(1);
	});
	test('where a pane is drawn is where she shoots at it, and the wall doesn\'t push it down', () => {
		const { s, here, part } = there();
		run(s, 0.5);
		glass(s, here).forEach((e, i) => { if (e) expect({ x: e.x, y: e.y }).toEqual(paneAt(f(s), part, i, part.panes - here.now.bays[i]!.left)); });
	});
	test('a room\'s file can\'t put its light or its windows out of the room', () => {
		const room = Object.values(fightContent.rooms).find((r) => r.does?.includes(REAL))!, say = (more: Partial<Glazes>) => wrong(fightContent, { ...REAL, ...more }, room);
		expect(say({})).toEqual([]);
		expect(say({ bays: [10] }).join()).toMatch(/outside the room/);
		expect(say({ boards: [2] }).join()).toMatch(/one of its boards/);
		expect(say({ light: [0, 200, 40, 40, 0] }).join()).toMatch(/isn't on the floor/);
		expect(wrong(fightContent, REAL, null)).toHaveLength(1);
	});
	test('what\'s coming is told of all over the floor it lands on', () => {
		const { s, here, sim } = there();
		shake(sim(), here, 1);
		const { top, bottom, width } = f(s);
		for (const x of [20, width / 2, width - 20]) for (const y of [top + 8, bottom - 4]) expect(Math.min(...soon(sim(), { x, y }).map((o) => o.left))).toBeLessThan(2.2);
	});
});
