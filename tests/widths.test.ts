import { describe, expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { stretches } from '../src/play/switches.ts';
import { aimed, near, widths } from '../src/play/widths.ts';

describe.each([...lines.values()].map(({ line }) => [line.name, stretches(line)] as const))('how wide the switches are on the %s', (_, line) => {
	// The smallest phone it's made for, and a usual one, in the page's pixels.
	const ROOMS = [540, 824], gaps = line.slice(1).filter(([a], i) => a !== line[i]![1]).length * 0.7, sum = (all: number[]) => all.slice(0, -1).reduce((a, b) => a + b, 0) + gaps * all.at(-1)!;
	test('the line always takes up all the room, and the ones by her train are wide enough for a thumb', () => {
		for (const room of ROOMS) for (const on of line.keys()) for (const at of [0, 0.3, 0.5, 1]) {
			const all = widths(near(line, [{ on, at }]), room, gaps);
			expect(sum(all)).toBeCloseTo(room);
			expect(all[on]).toBeGreaterThan(41);
			expect(Math.min(...all)).toBeGreaterThan(12.9);
			for (const [i, ends] of line.entries()) if (line[on]!.some((n) => ends.includes(n))) expect(all[i]).toBeGreaterThanOrEqual(34);
		}
	});
	test('with two trains both have room, and with none it\'s even', () => {
		for (const room of ROOMS) {
			for (const on of line.keys()) for (const other of [on + 2, on + 5]) if (other < line.length) { const all = widths(near(line, [{ on, at: 0.5 }, { on: other, at: 0.5 }]), room, gaps); expect(sum(all)).toBeCloseTo(room); expect(Math.min(all[on]!, all[other]!)).toBeGreaterThanOrEqual(32); }
			const even = widths(near(line, []), room, gaps);
			for (const w of even) expect(w).toBeCloseTo(room / (line.length + gaps));
		}
	});
	test('nothing jumps as a train goes along', () => {
		let was: number[] | null = null;
		for (const on of line.keys()) for (let at = 0; at <= 1; at += 0.02) { const all = widths(near(line, [{ on, at }]), 540, gaps); if (was && line[on]![0] === line[Math.max(0, on - 1)]![1]) for (const [i, w] of all.entries()) expect(Math.abs(w - was[i]!)).toBeLessThan(3); was = all; }
	});
});

test('a press goes by how the line was a moment before, and by how it is once it\'s still', () => {
	// It moves over at 10 seconds, a bit more every frame.
	const seen = [{ at: 0, is: 'before' }], at = (now: number) => aimed(seen, now);
	expect(at(9.99)).toBe('before');
	for (const [n, is] of ['a', 'b', 'c'].entries()) { seen.push({ at: 10 + n * 0.1, is }); expect(at(10 + n * 0.1)).toBe('before'); }
	expect([at(10.24), at(10.26), at(10.36), at(10.46), at(99)]).toEqual(['before', 'a', 'b', 'c', 'c']);
	expect(seen).toHaveLength(1);
});
