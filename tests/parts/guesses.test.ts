import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { by, type Guesses, spots } from '../../src/rules/parts/guesses.ts';
import { f, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { aboard, partOf, place } from './there.ts';

everywhere(({ width }): Guesses => ({ do: 'guesses', at: [width * 0.25, width * 0.5, width * 0.75], first: 0.5, every: 2, warns: 0.5, hops: [1, 2], hop: 0.3, thinks: 1, near: 40, right: { gives: 1 }, wrong: { lets: 1 } }));

describe('a star over a number', () => {
	const paces = (t: number) => ({ x: Math.sin(t * 40), y: 0 });
	/** As far as the question, with the show the only thing going on. */
	function asked() {
		const all = aboard('guesses'), { s, here } = all;
		f(s).does = [here];
		here.wait = 0;
		for (let i = 0; i < 200 && here.now?.doing !== 'asks'; i++) run(s, 0.05, paces);
		expect(here.now!.doing).toBe('asks');
		return { ...all, round: here.now!, x: spots(f(s), here.part) };
	}

	test('it\'s never in the same place twice running, and moves once more each round', () => {
		const { s, here } = aboard('guesses');
		f(s).does = [here];
		for (let turn = 0; turn < 3; turn++) {
			Object.assign(here, { wait: 0, now: null });
			let moves = 0, was = -1, left = -1;
			for (let i = 0; i < 400 && here.now?.doing !== 'asks'; i++) {
				run(s, 1 / 60, paces);
				if (here.now && here.now.hops !== left) { if (left >= 0) { moves++; expect(here.now.at).not.toBe(was); } left = here.now.hops; was = here.now.at; }
			}
			expect(moves).toBe(Math.min(here.part.hops[1]!, here.part.hops[0]! + turn));
		}
	});
	test('being by the right one when the time\'s up gives her cells', () => {
		const { s, here, round, x } = asked();
		f(s).hearts = [];
		place(s, x[round.at]!, f(s).bottom - 6);
		const all = run(s, here.part.thinks + 0.05, paces);
		expect([round.pick, round.doing]).toEqual([round.at, 'tells']);
		expect(f(s).hearts.length).toBe(here.part.right.gives);
		expect(f(s).coming.length).toBe(0);
		expect(all.some((h) => h.type === 'voice' && h.says === here.part.right.says)).toBe(true);
	});
	test('anywhere on the rings round a number is on it', () => {
		// They're painted this far out from the middle, and they don't quite touch.
		const RINGS = 58, { s, here, x } = asked();
		for (const [i, at] of x.entries()) for (const side of [-1, 1]) { place(s, at + side * RINGS, f(s).top + 50); expect(by(f(s), here.part)).toBe(i); }
	});
	test('the question waits for whatever she\'s being warned of', () => {
		const { s, here, round } = asked();
		f(s).braking = 0.5;
		Object.assign(round, { says: here.part.asks });
		const asks = (seconds: number) => run(s, seconds, paces).some((h) => h.type === 'voice' && h.says === here.part.asks);
		expect(asks(0.3)).toBe(false);
		f(s).braking = 0;
		expect(asks(0.1)).toBe(true);
		expect(asks(0.3)).toBe(false);
	});
	test('the wrong one lets growth in there', () => {
		const { s, here, round, x } = asked(), other = (round.at + 1) % x.length;
		place(s, x[other]!, f(s).bottom - 6);
		run(s, here.part.thinks + 0.05, paces);
		expect(f(s).coming.length).toBe(here.part.wrong.lets);
		for (const m of f(s).coming) expect(Math.abs(m.x - x[other]!)).toBeLessThan(20);
	});
	test('no answer is no harm done, and then it\'s over', () => {
		const { s, here, x } = asked();
		place(s, (x[0]! + x[1]!) / 2, f(s).bottom - 6);
		expect(by(f(s), here.part)).toBe(null);
		run(s, here.part.thinks + 2.2, paces);
		expect([f(s).coming.length, here.now]).toEqual([0, null]);
	});
	test('it doesn\'t start what it couldn\'t finish', () => {
		const { s, here } = aboard('guesses');
		f(s).does = [here];
		Object.assign(f(s), { left: 6 });
		here.wait = 0;
		run(s, 2, paces);
		expect(here.now).toBe(null);
	});
	test('it says how often it moves with the least first', () => {
		const c = structuredClone(fightContent);
		partOf(Object.values(c.rooms).find((r) => r.does?.some((p) => p.do === 'guesses'))!, 'guesses').hops = [5, 2];
		expect(checkFight(c, REAL).join('\n')).toMatch(/the least first/);
	});
});
