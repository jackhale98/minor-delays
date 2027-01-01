import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { hit } from '../../src/rules/hits.ts';
import { aimed, helps, soon } from '../../src/rules/parts.ts';
import { BOARDS, type Lifts, WENT, wrong } from '../../src/rules/parts/lifts.ts';
import type { Growth } from '../../src/rules/state.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { f, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, outAndBack, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'lifts'))!, PART = partOf(ROOM, 'lifts'), STEP = 1 / 60;
everywhere((room): Lifts => ({ ...PART, doors: [50, room.width - 50] }));

describe('an elevator', () => {
	/** In it on the way to the first floor, where nothing can hurt her. */
	function there() { const all = at('lifts'), { s } = all; s.run.health = s.run.full = 1e6; s.run.powers = {}; run(s, STEP); return all; }
	type There = ReturnType<typeof there>;
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	const until = ({ s, here }: There, done: () => boolean, most = 30) => { for (let t = 0; t < most && !done(); t += STEP) run(s, STEP); expect(done()).toBe(true); void here; };
	const opens = (all: There, to: number) => { until(all, () => all.here.now.open && all.here.now.to === to, 60); f(all.s).shots = []; };
	const nest = ({ s, here }: There, i: number) => f(s).growth.find((e) => e.id === here.now.nests![i])!;
	const door = (i: number) => PART.doors[PART.stops[i]!.door]!;
	const front = ({ s }: There, i: number) => place(s, door(i), ROOM.top + 50);
	const packed = ({ s, here }: There, which: number) => here.now.packed.filter(([, , d]) => d === which).map(([id]) => f(s).growth.find((e) => e.id === id)!);
	/** Whatever's in there with her goes, but for the nests. */
	const sweep = ({ s, here }: There) => { f(s).growth = f(s).growth.filter((e) => e.nest); f(s).spits = []; here.now.packed = here.now.packed.filter(([id]) => f(s).growth.some((e) => e.id === id)); };
	const hurt = (s: Shift, e: Growth, much = 4) => hit(sim(s), e, much);

	test('there\'s a nest for every floor it stops at, and nothing reaches one until its door opens', () => {
		const all = there(), { s, here } = all;
		expect(here.now.nests).toHaveLength(PART.stops.length);
		for (const e of f(s).growth.filter((g) => g.nest)) expect(hurt(s, e)).toBe(false);
		opens(all, 0);
		expect(nest(all, 0)).toMatchObject({ x: door(0) });
		expect(hurt(s, nest(all, 0))).toBe(true);
		expect(hurt(s, nest(all, 1))).toBe(false);
	});
	test('she has a few seconds before anything\'s there', () => { const all = there(); run(all.s, 3); expect(all.here.now.open).toBe(false); expect(f(all.s).growth.every((e) => e.nest && e.under)).toBe(true); expect(soon(sim(all.s), { x: 50, y: 130 })).toEqual([]); });
	test('from in front of the door a hit goes through everybody in it', () => {
		const all = there(), { s, here } = all;
		opens(all, 0);
		front(all, 0);
		const them = packed(all, PART.stops[0]!.door), had = them.map((e) => e.health);
		expect(them).toHaveLength(PART.stops[0]!.waiting + 1);
		hurt(s, them.at(-1)!, 1.5);
		run(s, STEP);
		expect(here.now.went).toEqual({ door: PART.stops[0]!.door, ago: 0 });
		them.forEach((e, i) => expect(e.health).toBeCloseTo(had[i]! - 1.5));
		// She's out of the way, so nothing else goes through them.
		place(s, 40, ROOM.top + 50);
		run(s, WENT + 0.1);
		expect(here.now.went).toBeNull();
	});
	test('from anywhere else it doesn\'t', () => {
		const all = there(), { s, here } = all;
		opens(all, 0);
		place(s, 40, ROOM.top + 50);
		const them = packed(all, PART.stops[0]!.door), last = them.at(-1)!, had = nest(all, 0).health;
		hurt(s, last, 1);
		run(s, STEP);
		expect(here.now.went).toBeNull();
		expect(nest(all, 0).health).toBe(had);
	});
	test('nor once they\'ve got on, or at the other door', () => {
		const all = there(), { s, here } = all;
		opens(all, 1);
		place(s, PART.doors[1 - PART.stops[1]!.door]!, ROOM.top + 50);
		const had = nest(all, 1).health, other = packed(all, 1 - PART.stops[1]!.door);
		expect(other).toHaveLength(PART.stops[1]!.also!);
		hurt(s, other[0]!, 0.5);
		run(s, STEP);
		expect(nest(all, 1).health).toBe(had);
		run(s, PART.packs);
		expect(here.now.packed).toEqual([]);
	});
	test('they stand still while they\'re in the doorway, and then come for her', () => {
		const all = there(), { s } = all;
		opens(all, 0);
		place(s, 40, ROOM.top + 60);
		const walks = packed(all, PART.stops[0]!.door).filter((e) => !e.nest), was = walks.map((e) => e.y);
		run(s, PART.packs - 0.2);
		expect(Math.max(...walks.map((e, i) => Math.abs(e.y - was[i]!)))).toBeLessThan(3);
		run(s, 1.2);
		expect(Math.max(...walks.map((e, i) => Math.abs(e.y - was[i]!)))).toBeGreaterThan(8);
	});
	test('in front of an open door she aims out of it first', () => {
		const all = there(), { s } = all;
		opens(all, 0);
		front(all, 0);
		expect(aimed(sim(s), nest(all, 0))).toBe(1);
		place(s, 40, ROOM.top + 50);
		expect(aimed(sim(s), nest(all, 0))).toBe(0);
	});
	test('it goes by a floor where the nest\'s gone', () => {
		const all = there(), { here } = all;
		hit(sim(all.s), nest(all, 0), 0);
		nest(all, 1).health = 0;
		f(all.s).growth = f(all.s).growth.filter((e) => e.health > 0);
		opens(all, 0);
		until(all, () => here.now.open === false);
		expect(here.now.to).toBe(2);
	});
	test('one that\'s still there on the way back gets on, and stays on', () => {
		const all = there(), { s, here } = all, top = PART.stops.length - 1;
		for (let i = 0; i <= top; i++) { opens(all, i); sweep(all); }
		expect(here.now.on).toEqual([]);
		opens(all, top - 1);
		const e = nest(all, top - 1);
		// It shakes first, where it was.
		run(s, PART.packs + 0.5);
		expect(here.now.boards?.id).toBe(e.id);
		expect(here.now.on).toEqual([]);
		expect(e.y).toBeLessThan(ROOM.top + 5);
		run(s, BOARDS.shakes + 0.3);
		expect(here.now.on).toEqual([e.id]);
		expect(e.y).toBeGreaterThan(ROOM.top + 25);
		until(all, () => !here.now.open);
		sweep(all);
		run(s, 1);
		expect(hurt(s, e)).toBe(true);
		expect(hurt(s, nest(all, 0))).toBe(false);
	});
	test('there\'s no harm in one that\'s getting on, until there\'s been time to get out of its way', () => {
		const all = there(), { s, here } = all, top = PART.stops.length - 1;
		for (let i = 0; i <= top; i++) { opens(all, i); sweep(all); }
		opens(all, top - 1);
		until(all, () => !!here.now.boards);
		const e = nest(all, top - 1), stays = () => { sweep(all); f(s).growth = f(s).growth.filter((g) => !g.nest || g === e || g.under); place(s, door(top - 1), ROOM.top + 32); };
		// She's standing right where it goes.
		for (let t = 0; t < BOARDS.shakes + BOARDS.safe - 0.1; t += STEP) { stays(); const had = s.run.health; run(s, STEP); expect(s.run.health).toBe(had); }
		expect(e.y).toBeGreaterThan(ROOM.top + 30);
		const had = s.run.health;
		for (let t = 0; t < 0.5; t += STEP) { stays(); run(s, STEP); }
		expect(s.run.health).toBeLessThan(had);
	});
	test('the last one left gets on the first time, and then it only goes from one end to the other, with a few more getting on', () => {
		const all = there(), { s, here } = all, top = PART.stops.length - 1;
		opens(all, 0);
		f(s).growth = f(s).growth.filter((e) => !e.nest || e.id === here.now.nests![2]);
		opens(all, 2);
		until(all, () => here.now.on.length === 1, 3);
		const seen: number[] = [];
		for (let n = 0; n < 4; n++) {
			until(all, () => !here.now.open);
			sweep(all);
			until(all, () => here.now.open);
			seen.push(here.now.to);
			expect(f(s).growth.filter((e) => !e.nest).length).toBeLessThanOrEqual(PART.few);
		}
		expect(seen).toEqual([top, 0, top, 0]);
	});
	test('going out and coming back in, it\'s where it was, with what she\'d done to it', () => {
		const all = there(), { s, here } = all;
		opens(all, 0);
		opens(all, 1);
		nest(all, 1).health = 9;
		outAndBack(s);
		run(s, STEP);
		const now = f(s).does.find((h) => h.part.do === 'lifts')!.now as typeof here.now;
		expect(now).toMatchObject({ to: 1, open: false });
		expect(new Set(now.nests).size).toBe(PART.stops.length);
		expect(f(s).growth.find((e) => e.id === now.nests![1])!.health).toBe(9);
	});
	test('once the last one\'s gone it goes up to the top, and the doors stay open', () => {
		const all = there(), { s, here } = all;
		opens(all, 0);
		until(all, () => !here.now.open);
		f(s).growth = [];
		const was = f(s).growth.length;
		run(s, 20);
		expect(here.now).toMatchObject({ open: true, to: PART.stops.length - 1 });
		expect(here.now.left).toBeGreaterThan(0);
		expect(f(s).growth).toHaveLength(was);
	});
	test('it can be heard setting off, stopping and shutting', () => { const { s } = there(), all = run(s, 12); for (const sound of Object.values(PART.sounds!)) expect(rang(all, sound)).toBeGreaterThan(0); });
	test('a bot that knows it goes and stands in front of the door that\'s next', () => { const all = there(); expect(helps(sim(all.s))).toMatchObject([{ x: door(0) }]); });
	test('a file that can\'t be right says so', () => {
		const no = (change: Partial<Lifts>) => wrong(fightContent, { ...PART, ...change }, ROOM).length;
		expect(no({})).toBe(0);
		expect(no({ doors: [5, 216] })).toBe(1);
		expect(no({ stops: PART.stops.toReversed() })).toBe(1);
		expect(no({ opens: 2 })).toBe(1);
		expect(no({ stops: [{ ...PART.stops[0]!, door: 7 }, PART.stops[1]!] })).toBe(1);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
		expect(ROOM.nests!.at).toHaveLength(PART.stops.length);
		void ID;
	});
});
