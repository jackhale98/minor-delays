import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent } from '../src/content/index.ts';
import { washer, Washer } from '../src/drawing/washer.ts';
import { STEP } from '../src/rules/fight.ts';
import type { Input } from '../src/rules/state.ts';
import { empty, f, STILL, thing } from './rules.ts';

const [ID] = Object.entries(fightContent.weapons).find(([, w]) => w.stop?.some((p) => p.do === 'jet'))!, LONG = 30;
/** She walks about for a while, and it says where it was each time it moved. */
function follows(moves: (t: number) => Input, seconds: number, ready: (s: ReturnType<typeof empty>) => void = () => {}) {
	const s = empty(ID), it = new Washer(), all: { x: number; y: number; from: { x: number; y: number }; up: number }[] = [];
	Object.assign(f(s).player, { x: 200, y: 120 });
	ready(s);
	for (let t = 0; t < seconds; t += STEP) { s.run.health = s.run.full; s.step(moves(t)); it.step({ content: s.content, run: s.run, fight: f(s) }, LONG, STEP); all.push({ ...it.at!, from: { x: f(s).player.x, y: f(s).player.y }, up: it.up }); }
	return { it, all, s };
}
/** A thumb that's all over the place. */
const wild = (t: number): Input => { const turn = Math.floor(t / 0.4), a = Math.sin(turn * 12.9898) * 43758.5453; return turn % 5 === 4 ? STILL : { x: Math.cos(a), y: Math.sin(a), ...(turn % 7 === 3 && { dash: true }) }; };

describe('the pressure washer behind her', () => {
	test('keeps up with her wherever she goes, without jumping about', () => {
		const { all } = follows(wild, 30);
		expect(Math.max(...all.map(({ x, y, from }) => Math.hypot(x - from.x, y - from.y)))).toBeLessThan(LONG + 18);
		expect(Math.max(...all.slice(1).map((a, i) => Math.hypot(a.x - all[i]!.x, a.y - all[i]!.y)))).toBeLessThan(7);
	});
	test('gets out from under her feet', () => {
		const { all } = follows(wild, 30), on = all.filter(({ x, y, from }) => Math.abs(x - from.x) < 12 && y - from.y > -6 && y - from.y < 12);
		expect(on.length / all.length).toBeLessThan(0.04);
		// She stops, and it does.
		const { all: stops } = follows((t) => (t < 1 ? { x: 1, y: 0 } : STILL), 3), [a, b] = [stops.at(-30)!, stops.at(-1)!];
		expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.5);
		expect(Math.abs(b.x - b.from.x)).toBeGreaterThan(18);
	});
	test('goes round a post, or over it', () => {
		const post = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.solid && fightContent.things[id]!.stops && !fightContent.things[id]!.health)!;
		const { all } = follows((t) => (t < 2 ? { x: 1, y: 0.02 } : { x: -1, y: 0.02 }), 4, (s) => thing(s, post, 230, 112));
		expect(Math.max(...all.map(({ x, y, from }) => Math.hypot(x - from.x, y - from.y)))).toBeLessThan(LONG + 28);
	});
	test('is behind whatever she has to see', () => {
		const { it } = follows(() => STILL, 0.1), { x, y } = it.at!;
		expect(it.depth([])).toBe(y);
		expect(it.depth([{ x: x + 10, y: y - 12, depth: y - 12 }])).toBeLessThan(y - 12);
		expect(it.depth([{ x: x + 80, y: y - 12, depth: y - 12 }])).toBe(y);
	});
	test('has its water in it, up to how much there is', () => {
		for (const way of ['side', 'front', 'back'] as const) {
			const wet = [0, 0.5, 1].map((has) => washer(art.tools.washer!, way, has, 1, false).join('').replace(/[^tT]/g, '').length);
			expect(wet[0]).toBe(0);
			expect(wet[1]).toBeGreaterThan(0);
			expect(wet[2]).toBeGreaterThan(wet[1]!);
		}
	});
	test('is none of the growth\'s colors, and neither is where it\'s kept', () => {
		for (const { frames } of [art.tools.washer!, art.things['washer-bay']!, art.things[ID!]!, art.weapons[ID!]!]) for (const { rows } of Object.values(frames)) expect(rows.join('')).not.toMatch(/[pPdh]/);
	});
});
