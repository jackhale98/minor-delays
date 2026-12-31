import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { STEP } from '../src/rules/fight.ts';
import { heavy, HEFT, lands } from '../src/rules/heft.ts';
import type { Happened, Input } from '../src/rules/state.ts';
import { empty, f, STILL } from './rules.ts';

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
	test('holds her where it lands, and lets her go again', () => {
		const { s, pounds, does } = held();
		s.step({ x: 1, y: 0, dash: true });
		while (!pounds.length) does({ x: 1, y: 0 }, STEP / 2);
		const { x } = f(s).player;
		does({ x: 1, y: 0 }, HEFT.stays - STEP * 2);
		expect(f(s).player.x).toBe(x);
		does({ x: 1, y: 0 }, 0.3);
		expect(f(s).player.x).toBeGreaterThan(x + 5);
	});
});
