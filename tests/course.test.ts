import { describe, expect, test } from 'vitest';
import { Course } from '../src/rules/course.ts';
import { TILT } from '../src/rules/surroundings.ts';

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('a way round', () => {
	const c = Course.of([100, 90, 300, 150]);
	test('ends where it starts, and never jumps', () => {
		for (let far = 0; far < c.length; far += 5) expect(apart(c.at(far), c.at(far + 5))).toBeLessThan(5.01);
		expect(apart(c.at(0), c.at(c.length))).toBeLessThan(0.01);
		expect(c.wrap(-10)).toBeCloseTo(c.length - 10);
	});
	test('knows how far round the nearest bit of it is', () => {
		for (let far = 3; far < c.length; far += 17) { const n = c.near(c.at(far)); expect(n.off).toBeLessThan(0.01); expect(Math.abs(n.far - far)).toBeLessThan(0.1); }
		expect(c.near({ x: 200, y: 120 }).off).toBeCloseTo(30 * TILT);
	});
});
