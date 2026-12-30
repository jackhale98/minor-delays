import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { lurch } from '../../src/rules/jolt.ts';
import { inLight, rowsOf, type Sits, sitting } from '../../src/rules/parts/sits.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { flash } from '../../src/rules/surroundings.ts';
import type { Growth } from '../../src/rules/state.ts';
import { f, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { aboard, CRAWLER, partOf, place } from './there.ts';

everywhere((): Sits => ({ do: 'sits', thing: 'movie-row', each: 14, watches: [3, 6], turns: 0.5 }));

describe('an audience', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	/** Out of everybody's way, behind the last row. Its middle is in nobody's light. */
	const away = (s: Shift) => { const last = rowsOf(sim(s), partOf(fightContent.rooms[f(s).room]!, 'sits')).at(-1)!; return place(s, last.x, f(s).bottom - 6); };
	/** Some of them, settled. */
	function settled(many = 3) {
		const all = aboard('sits'), { s, here } = all, rows = rowsOf(sim(s), here.part), each: Growth[] = [];
		f(s).does = [here];
		away(s);
		here.now.been = [];
		const long = { ...here.part, watches: [40, 40] };
		here.part = long;
		for (let i = 0; i < many; i++) each.push(put(s, CRAWLER, 224, f(s).top + 10 + i * 12, { stun: 0, health: 30, full: 30 }));
		run(s, 8, paces(s));
		return { ...all, rows, each };
	}
	/** She fidgets, so she doesn't fire. */
	const paces = (_: Shift) => (t: number) => ({ x: Math.sin(t * 40), y: 0 });

	test('growth finds a seat each by the aisle, and stays in it with its back to her', () => {
		const { here, each, rows, s } = settled(6);
		expect(each.map((e) => sitting(here, e))).toEqual(each.map(() => 'back'));
		expect(new Set(here.now.seats.map((o) => `${o.row}/${o.x}`)).size).toBe(6);
		for (const e of each) expect(rows.some(({ box: [l, t, r] }) => e.x > l && e.x < r && e.y < t && e.y > t - 12)).toBe(true);
		const were = each.map((e) => [e.x, e.y]);
		run(s, 2, paces(s));
		each.forEach((e, i) => expect(Math.hypot(e.x - were[i]![0]!, e.y - were[i]![1]!)).toBeLessThan(1));
	});
	test('standing in the light has the row behind her look round, and then come for her', () => {
		const { s, here, rows, each } = settled(6), row = rows[here.now.seats[0]!.row]!, mine = each.filter((e) => here.now.seats.find((o) => o.id === e.id)!.row === here.now.seats[0]!.row), nearest = rows.findIndex((o, i) => o.x === row.x && here.now.seats.some((q) => q.row === i));
		place(s, row.x, f(s).top + 6);
		f(s).player.safe = 1e6;
		expect(inLight(sim(s), row, f(s).player)).toBe(true);
		run(s, 0.6);
		expect(here.now.seats.filter((o) => o.row === nearest).every((o) => o.up !== undefined)).toBe(true);
		run(s, here.part.turns + 0.3);
		expect(here.now.seats.some((o) => o.row === nearest)).toBe(false);
		expect(mine.length).toBeGreaterThan(0);
	});
	test('walking by behind them, nobody minds', () => {
		const { s, here } = settled(6);
		for (const { box: [l, , r, b] } of rowsOf(sim(s), here.part).slice(-1)) { place(s, l, b + 8); run(s, (r - l) / 82, () => ({ x: 1, y: 0 })); }
		expect(here.now.seats.filter((o) => o.up === undefined).length).toBe(6);
	});
	test('whoever\'s hit gets up, and the rest watch on', () => {
		const { s, here, each } = settled(4);
		each[0]!.health -= 1;
		run(s, 0.1, paces(s));
		expect(each.map((e) => sitting(here, e))).toEqual([null, 'back', 'back', 'back']);
	});
	test('they all get up when their picture goes off, and don\'t sit down in front of nothing', () => {
		const { s, here, each, rows } = settled(6);
		for (const { lit } of rows) flash(sim(s), lit!);
		run(s, 0.1, paces(s));
		expect(here.now.seats).toEqual([]);
		const late = put(s, CRAWLER, 224, f(s).top + 10, { stun: 0 });
		run(s, 1, paces(s));
		expect(sitting(here, late)).toBe(null);
		expect(each.every((e) => here.now.been.includes(e.id))).toBe(true);
	});
	test('a jolt has the front rows look round, and only those', () => {
		const { s, here, rows } = settled(18), front = rows.map((row) => !rows.some((o) => o.x === row.x && o.box[1] < row.box[1]));
		f(s).player.still = 1;
		lurch(sim(s), 1);
		run(s, 0.02);
		for (const o of here.now.seats) expect(o.up !== undefined).toBe(front[o.row]);
	});
	test('nobody watches for ever', () => {
		const { s } = aboard('sits');
		f(s).does = f(s).does.filter((h) => h.part.do === 'sits');
		away(s);
		const e = put(s, CRAWLER, 224, f(s).top + 10, { stun: 0, health: 1e4 }), { here } = { here: f(s).does[0] as never as { now: { been: number[] } } }, most = partOf(fightContent.rooms['car-movies']!, 'sits').watches[1]!;
		run(s, most + 9, (t) => ({ x: Math.sin(t * 40), y: 0 }));
		expect(here.now.been).toContain(e.id);
	});
	test('there\'s room between the rows, and round the ends of them, for her and the biggest of them', () => {
		const { s, here } = aboard('sits'), rows = rowsOf(sim(s), here.part);
		for (const a of rows) for (const b of rows) if (a.x === b.x && b.box[1] > a.box[3]) expect(b.box[1] - a.box[3]).toBeGreaterThan(16);
		for (const x of f(s).exits) for (const { box: [l, , r] } of rows) expect(x < l - 14 || x > r + 14).toBe(true);
	});
	test('she can\'t get through them, however hard she goes at one', () => {
		const { s, here } = aboard('sits'), [{ x, box }] = rowsOf(sim(s), here.part) as [ReturnType<typeof rowsOf>[number]];
		for (const way of [1, -1]) {
			place(s, x, way === 1 ? box[1] - 8 : box[3] + 10);
			run(s, 0.6, (t) => ({ x: 0, y: way, ...(t < 0.05 && { dash: true }) }));
			expect((f(s).player.y - (box[1] + box[3]) / 2) * way).toBeLessThan(0);
		}
	});
	test('the least comes first in how long they watch', () => {
		const c = structuredClone(fightContent);
		partOf(c.rooms['car-movies']!, 'sits').watches = [9, 3];
		expect(checkFight(c, REAL).join(' ')).toMatch(/the least first/);
		expect(STEP).toBeGreaterThan(0);
	});
});
