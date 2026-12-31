import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { STEP } from '../src/rules/fight.ts';
import { heavy, HEFT, lands } from '../src/rules/heft.ts';
import type { Happened, Input } from '../src/rules/state.ts';
import { suits } from '../src/rules/hits.ts';
import { empty, f, put, RIVET, STILL } from './rules.ts';
import { CRAWLER } from './parts/there.ts';

const [LONGER, AGAIN, SHAKES] = ['long-handle', 'grip-tape', 'heavy-head'];

const [ID] = Object.entries(fightContent.weapons).find(([, w]) => w.lands?.some((p) => p.do === 'slam'))!;
type Pound = Extract<Happened, { type: 'pound' }>;
/** Somebody holding it, in the middle of an empty room, and every time it's come down. */
function held() {
	const s = empty(ID), pounds: Pound[] = [];
	Object.assign(f(s).player, { x: 200, y: 130 });
	return { s, pounds, does: (input: Input, seconds: number) => { for (let t = 0; t < seconds; t += STEP) { s.step(input); pounds.push(...f(s).happened.filter((h): h is Pound => h.type === 'pound')); } } };
}

describe('something heavy', () => {
	test('comes down once where a dash ends, where the mark on the floor said', () => {
		const { s, pounds, does } = held();
		does({ x: 1, y: 0 }, 0.5);
		const at = lands({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!, { dx: 0, dy: 1 });
		s.step({ x: 0, y: 1, dash: true });
		// The stick going another way doesn't change it.
		does({ x: -1, y: 0 }, 1);
		expect(pounds).toHaveLength(1);
		expect(Math.hypot(pounds[0]!.x - at.x, pounds[0]!.y - at.y)).toBeLessThan(3);
	});
	test('only comes down for a dash, and stays wound up if she just stops', () => {
		const { s, pounds, does } = held();
		does({ x: 1, y: 0 }, 1.3);
		const { charge } = f(s).player;
		does(STILL, 2);
		expect(pounds).toHaveLength(0);
		expect(charge).toBe(1);
		expect(f(s).player.charge).toBe(1);
	});
	test('holds her where it lands on something, and lets her go again', () => {
		const { s, pounds, does } = onto();
		while (!pounds.length) does({ x: 1, y: 0 }, STEP / 2);
		const { x } = f(s).player;
		does({ x: 1, y: 0 }, HEFT.stays - STEP * 2);
		expect(f(s).player.x).toBe(x);
		does({ x: 1, y: 0 }, 0.3);
		expect(f(s).player.x).toBeGreaterThan(x + 5);
	});
	/** Dashes to the right from a full wind-up, with one of those standing where it'll land, and that far past it. */
	function onto(owns: string[] = [], off = 0, kind = CRAWLER) {
		const all = held(), { s } = all;
		s.run.owns.push(...owns);
		Object.assign(f(s).player, { charge: 1, dx: 1, dy: 0 });
		const at = lands({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!, { dx: 1, dy: 0 }), e = put(s, kind, at.x + off, at.y, { health: 1e6, full: 1e6 });
		s.step({ x: 1, y: 0, dash: true });
		return { ...all, e, at };
	}
	test('with nothing under it she can walk straight on', () => {
		const { s, pounds, does } = held();
		s.step({ x: 1, y: 0, dash: true });
		while (!pounds.length) does({ x: 1, y: 0 }, STEP / 2);
		const { x } = f(s).player;
		s.step({ x: 1, y: 0 });
		expect(f(s).player.x).toBeGreaterThan(x);
	});
	test('square on something, she can dash again sooner, and a miss is no quicker', () => {
		const waits = (off: number) => { const { s, pounds, does } = onto([], off); while (!pounds.length) does(STILL, STEP / 2); return f(s).player.dashWait; };
		expect(waits(0)).toBeLessThan(waits(200) * 0.5);
	});
	test('each short swing that lands winds her up for the next', () => {
		const { s, does } = held(), { x, y } = f(s).player;
		put(s, CRAWLER, x + 14, y, { health: 1e6, full: 1e6 });
		// It's knocked back out of reach after a couple.
		does(STILL, 6);
		expect(f(s).player.charge).toBeGreaterThanOrEqual(0.5);
	});
	test('a longer handle lands it farther off, and it still lands on the mark', () => {
		const [plain, long] = [onto(), onto([LONGER])];
		expect(long.at.x - plain.at.x).toBeGreaterThan(3);
		long.does(STILL, 0.5);
		expect(Math.abs(long.pounds[0]!.x - long.at.x)).toBeLessThan(3);
	});
	test('grip tape brings it down a second time when it hit something, half as hard, and only then', () => {
		const lost = (owns: string[]) => { const { e, does, pounds } = onto(owns); does(STILL, 1); return { n: pounds.length, lost: 1e6 - e.health }; }, once = lost([]), twice = lost([AGAIN]);
		expect([once.n, twice.n]).toEqual([1, 2]);
		// The first has knocked it back, so it isn't always square on.
		expect((twice.lost - once.lost) / once.lost).toBeGreaterThan(0.25);
		expect((twice.lost - once.lost) / once.lost).toBeLessThanOrEqual(0.51);
		const missed = onto([AGAIN], 200);
		missed.does(STILL, 1);
		expect(missed.pounds).toHaveLength(1);
	});
	test('a heavier head stuns what\'s near and not hit', () => {
		const stun = (owns: string[]) => { const { e, pounds, does } = onto(owns, 60); e.stun = 0; while (!pounds.length) does(STILL, STEP / 2); expect(e.health).toBe(1e6); return e.stun; };
		expect(stun([])).toBe(0);
		expect(stun([SHAKES])).toBeGreaterThan(0.3);
	});
	test('some powers are no use with a weapon, so they\'re never offered with it', () => {
		for (const [weapon, { without = [] }] of Object.entries(fightContent.weapons)) for (const id of without) {
			const all = { run: { weapon, powers: Object.fromEntries(Object.keys(fightContent.powers).map((p) => [p, 1])) }, content: fightContent };
			expect(suits(all, id)).toBe(false);
			expect(suits({ ...all, run: { ...all.run, weapon: RIVET } }, id)).toBe(true);
		}
		expect(fightContent.weapons[ID]!.without).toContain('standing-room');
	});
});
