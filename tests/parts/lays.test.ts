import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { helps, led, soon, wants, wrong } from '../../src/rules/parts.ts';
import { type Lays, placeAt, reaches, stands, tableOf } from '../../src/rules/parts/lays.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { f, light, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, apart, arrive, at, CRAWLER, type Here, hush, outAndBack, partOf, place, rang } from './there.ts';

const [STATION, HALL] = Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === 'lays'))!, ROOM = fightContent.rooms[HALL.in]!, PART = partOf(ROOM, 'lays');
/** A short one in any room, as low down as there's floor for it and clear of its nests, its doors, and where she starts. */
const short = ({ width, bottom, top, start, nests, doors = [], uses = [], builds = [], things }: Room): Room['things'][number] => {
	const keep = [start, ...(nests?.at ?? []), ...uses, ...builds], half = Math.round(width / 2);
	for (const all of [things, []]) for (let y = bottom - 24; y > top + 20; y -= 6) for (let off = 0; off < half - 95; off += 10) for (const x of [half - off, half + off]) {
		if (keep.some((at) => at && Math.abs(at.x - x) < 64 && Math.abs(at.y - y) < 26) || doors.some((door) => Math.abs(door - x) < 70) || all.some(({ box }) => box && box[0] < x + 74 && box[2] > x - 74 && box[1] < y + 30 && box[3] > y - 30)) continue;
		return { thing: PART.table, x, y: y + 7, box: [x - 50, y - 7, x + 50, y + 7] };
	}
	const y = Math.round((top + bottom) / 2);
	return { thing: PART.table, x: half, y: y + 7, box: [half - 50, y - 7, half + 50, y + 7] };
};
everywhere((): Lays => { const { from: _, first: __, ...rest } = PART; return { ...rest, places: 3, course: 3 }; }, (room) => ({ things: [...room.things, short(room)] }));

describe('a table that\'s laid', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), [LEFT, TOP, RIGHT, BOTTOM] = ROOM.things.find((t) => t.thing === PART.table)!.box!, MIDDLE = (LEFT + RIGHT) / 2;
	/** In the hall with a nest that lets nothing out, on the near side of the table, and everything on it on. */
	const alone = (y = BOTTOM + 30) => { const all = at('lays'), { s, here } = all; s.run.health = s.run.full = 1e3; f(s).growth = f(s).growth.filter((e) => e.nest).slice(0, 1); Object.assign(f(s).growth[0]!, { x: RIGHT + 30, y: BOTTOM + 40, health: 1e6, full: 1e6 }); place(s, MIDDLE, y); here.now.begun = true; return all; };
	const one = (s: Shift, x: number, y: number): Growth => put(s, CRAWLER, x, y, { stun: 0, health: 1e6, full: 1e6 });
	/** Until it's across, or for as long as this. */
	const comes = (s: Shift, e: Growth, most: number) => { let t = 0; while (t < most && e.y < BOTTOM) { run(s, 0.05); t += 0.05; } return t; };
	const near = (s: Shift, x: number) => { const t = tableOf(sim(s), PART)!; return Array.from({ length: PART.places }, (_, n) => n).sort((a, b) => Math.abs(placeAt(PART, t, a) - x) - Math.abs(placeAt(PART, t, b) - x)); };

	/** Everything off but these, and the kitchen's shut. */
	const only = (here: Here<'lays'>, ...on: number[]) => { here.now.next = 1e6; here.now.left = here.now.left.map((_, n) => (on.includes(n) ? PART.lasts : 0)); };
	/** One with its hands on a place already. */
	const at_ = (s: Shift, here: Here<'lays'>, n: number): Growth => { const e = one(s, 0, TOP - 9); Object.assign(e, stands(sim(s), PART, tableOf(sim(s), PART)!, e, n)); here.now.at.push({ id: e.id, n }); return e; };
	/** One to do a lot of these in. */
	const quick = alone();
	Object.assign(f(quick.s).growth[0]!, { x: ROOM.width - 14, y: ROOM.bottom - 6 });
	const { warns, next, goes, stuns } = PART.blows, FEEDS = PART.lasts - warns;

	test('growth stops at what\'s on till it\'s off, and then it comes under', () => {
		const { s, here } = alone(BOTTOM + 54), e = one(s, MIDDLE, TOP - 26);
		only(here, 3);
		place(s, placeAt(PART, tableOf(sim(s), PART)!, 3), BOTTOM + 54);
		run(s, 0.8);
		expect(here.now.at).toEqual([{ id: e.id, n: 3 }]);
		expect(apart(e, stands(sim(s), PART, tableOf(sim(s), PART)!, e, 3))).toBeLessThan(8);
		const took = comes(s, e, 30);
		expect(took).toBeGreaterThan(PART.lasts - 1);
		expect(took).toBeLessThan(PART.lasts + stuns + 2);
		expect(here.now.left.every((left) => !left)).toBe(true);
	});
	test('it goes straight under where nothing\'s on', () => {
		const { s, here } = alone(), e = one(s, MIDDLE, TOP - 30);
		here.now.left = here.now.left.map(() => 0);
		expect(comes(s, e, 10)).toBeLessThan(2);
		const { s: other, here: there } = alone(), far = one(other, MIDDLE, TOP - 30), [a, b] = near(other, MIDDLE);
		there.now.left[a!] = there.now.left[b!] = 0;
		run(other, 0.1);
		// There's something on not much farther along, and it'd rather have that.
		expect(there.now.left[there.now.at.find((o) => o.id === far.id)!.n]).toBeGreaterThan(0);
	});
	test('on her side it takes no notice, and a nest stays where it is', () => {
		const { s, here } = alone(), e = one(s, MIDDLE + 60, BOTTOM + 24), nest = f(s).growth.find((o) => o.nest)!, was = { x: nest.x, y: nest.y };
		run(s, 0.1);
		expect([wants(sim(s), e), here.now.at]).toEqual([null, []]);
		run(s, 2);
		expect(apart(e, f(s).player)).toBeLessThan(26);
		place(s, MIDDLE, TOP - 26);
		run(s, 1);
		expect({ x: nest.x, y: nest.y }).toEqual(was);
		expect(here.now.at.map(({ id }) => id)).toEqual([e.id]);
		expect(led(sim(s), e)).toBe(true);
	});
	test('one that\'s nearly out takes every one that\'s on in a row with it, one after another, and stops where one\'s off', () => {
		const { s, here } = alone(BOTTOM + 50), e = at_(s, here, 2);
		only(here, 1, 2, 3, 5);
		run(s, FEEDS - 0.2);
		expect(here.now.going).toEqual([]);
		expect(rang(run(s, 0.4), PART.sounds!.goes!)).toBe(1);
		expect(here.now.going.map(({ n, way }) => [n, way]).sort()).toEqual([[1, 1], [2, 1], [3, 1]]);
		const [far, near] = [1, 2].map((n) => here.now.going.find((o) => o.n === n)!.left);
		expect(far! - near!).toBeCloseTo(next);
		// It's got hold of something it can't let go of, wherever she goes.
		expect(e.stun).toBeGreaterThan(near! + stuns - 0.01);
		place(s, MIDDLE, TOP - 40);
		run(s, near! + 0.05);
		expect(here.now.left[2]).toBe(0);
		expect(here.now.left[1]).toBeGreaterThan(0);
		run(s, next);
		expect(here.now.left.map((left) => left > 0)).toEqual(Array.from({ length: PART.places }, (_, n) => n === 5));
		expect(e.stun).toBeGreaterThan(0);
	});
	test('just what\'s lit up is what hurts, on both sides, from one end to the other, for one by itself and for a row', () => {
		const { width, top, bottom } = ROOM, t = tableOf(sim(alone().s), PART)!;
		for (const ns of [[0], [3], [PART.places - 1], [1, 2, 3], Array.from({ length: PART.places }, (_, n) => n)]) for (const way of [1, -1]) {
			const lit = ns.map((n) => reaches(PART, t, { n, way })), [edge, wall] = way > 0 ? [BOTTOM, bottom] : [TOP, top];
			for (let x = LEFT - 40; x <= Math.min(RIGHT + 40, width - 12); x += 3) for (const out of [4, 20, goes - 1, goes + 1, Math.abs(wall - edge)]) {
				const { s, here } = quick, y = edge + way * out;
				s.run.health = 1e3;
				Object.assign(f(s).player, { x, y, safe: 0, dashing: 0 });
				here.now = { ...here.now, left: here.now.left.map((_, n) => (ns.includes(n) ? warns : 0)), going: ns.map((n) => ({ n, left: 0.01, way, stuck: [] })), sparks: [], at: [], next: 1e6 };
				const { health } = s.run;
				for (let i = 0; i < 24; i++) { Object.assign(f(s).player, { x, y, vx: 0, vy: 0 }); run(s, 1 / 60); }
				expect([ns.join(), way, x, out, s.run.health < health]).toEqual([ns.join(), way, x, out, lit.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d)]);
			}
		}
	});
	test('the sparks go to the side she was on, as far as the light on the floor and no farther', () => {
		for (const from of [BOTTOM + 20, TOP - 20]) {
			const { s, here } = alone(from), x = placeAt(PART, tableOf(sim(s), PART)!, 3), way = from > BOTTOM ? 1 : -1, edge = way > 0 ? BOTTOM : TOP;
			only(here, 3);
			here.now.left[3] = warns;
			here.now.going = [{ n: 3, left: warns, way, stuck: [] }];
			place(s, x, from);
			expect(soon(sim(s), f(s).player)[0]!.left).toBeGreaterThan(warns);
			expect(soon(sim(s), f(s).player, true)).toEqual([]);
			for (const at of [{ x, y: edge + way * (goes + 12) }, { x, y: (way > 0 ? TOP : BOTTOM) - way * 20 }]) expect(soon(sim(s), at)).toEqual([]);
			const { health } = s.run;
			run(s, warns + 0.6);
			expect(health - s.run.health).toBe(1);
			expect(here.now.sparks).toEqual([]);
		}
	});
	test('wherever she is there\'s time to step back out of it or go over, with something right behind her', () => {
		const { s, here } = alone(), t = tableOf(sim(s), PART)!, { top, bottom, width } = ROOM;
		// All of it going at once, from one end.
		for (const way of [1, -1]) {
			here.now.going = here.now.left.map((_, n) => ({ n, left: warns, way, stuck: [] }));
			const safe = (x: number, y: number) => !soon(sim(s), { x, y }).length;
			for (let x = 14; x < width - 14; x += 10) for (let y = way > 0 ? BOTTOM + 8 : top + 3; y < (way > 0 ? bottom - 1 : TOP - 8); y += 6) {
				if (safe(x, y)) continue;
				// Straight back to the wall, or straight to the table and over, and either's enough by itself.
				const back = Math.abs(y - (way > 0 ? bottom - 2 : top + 2)) / 82, up = Math.max(0, Math.abs(y - (way > 0 ? BOTTOM : TOP)) - 12) / 82;
				expect([x, y, safe(x, way > 0 ? bottom - 2 : top + 2), back < warns - 0.5, up < warns - 0.5]).toEqual([x, y, true, true, true]);
			}
		}
		expect(t.box).toBeDefined();
	});
	test('it never comes from anywhere she can\'t see on a small phone', () => {
		expect(goes + 40).toBeLessThan(379 / 2 - 60);
	});
	test('the kitchen rings, and then some of what\'s off is on again', () => {
		const { s, here } = alone(), { sounds, course, warns, every, places, lasts } = PART;
		// It's got nothing to do while it's all on.
		expect(rang(run(s, every + 2), sounds!.warns!)).toBe(0);
		here.now.left = here.now.left.map(() => 0);
		expect(rang(run(s, 0.1), sounds!.warns!)).toBe(1);
		expect(here.now.coming).toHaveLength(Math.min(course, places));
		expect(new Set(here.now.coming).size).toBe(here.now.coming.length);
		const { coming } = here.now;
		expect(here.now.left.every((left) => !left)).toBe(true);
		run(s, warns);
		expect(here.now.left).toEqual(Array.from({ length: places }, (_, n) => (coming.includes(n) ? lasts : 0)));
		expect(here.now.coming).toEqual([]);
	});
	test('some come up across it from her as she comes in, and stop at it', () => {
		const s = arrive(STATION), here = f(s).does.find((h) => h.part.do === 'lays') as Here<'lays'>;
		run(s, 0.05);
		const far = f(s).player.y < TOP;
		expect(f(s).coming.filter(({ y }) => (y > BOTTOM) === far).length).toBeGreaterThanOrEqual(PART.first!);
		const { health } = s.run;
		run(s, 3.5);
		expect(here.now.at.length).toBeGreaterThan(0);
		expect(s.run.health).toBe(health);
	});
	test('a dash takes her over it from either side, anywhere along it, and walking doesn\'t', () => {
		for (const [from, way] of [[BOTTOM + 8, -1], [TOP - 8, 1]] as const) for (const x of [LEFT + 14, MIDDLE, RIGHT - 14]) for (const dash of [true, false]) {
			const { s } = alone(from);
			place(s, x, from);
			run(s, 0.02, { x: 0, y: way, dash });
			run(s, 0.5, { x: 0, y: way });
			expect([x, way, dash, f(s).player.y < TOP]).toEqual([x, way, dash, dash === (way < 0)]);
		}
	});
	test('over the table\'s the place to go when it\'s about to blow, and there\'s no hurry if it\'s the other side it\'ll go to', () => {
		const { s, here } = alone(BOTTOM + 8), says = () => helps(sim(s));
		expect(says()).toEqual([]);
		here.now.going = [{ n: 3, left: 1, way: 1, stuck: [] }];
		place(s, placeAt(PART, tableOf(sim(s), PART)!, 3), BOTTOM + 8);
		expect(says()).toMatchObject([{ dash: true }]);
		expect(says()[0]!.y).toBeLessThan(TOP);
		here.now.going[0]!.way = -1;
		expect(says()).toEqual([]);
	});
	test('it\'s all on again once the lights are, and nobody goes near it', () => {
		const { s, here } = alone();
		here.now.left[2] = 0;
		light(s);
		run(s, 1);
		expect(here.now).toMatchObject({ at: [], going: [], sparks: [], coming: [], left: Array.from({ length: PART.places }, () => PART.lasts) });
	});
	test('it\'s as she left it when she comes back, with the same growth', () => {
		const s = hush(arrive(STATION, ALL));
		run(s, 1);
		const was = f(s).does.find((h) => h.part.do === 'lays') as Here<'lays'>, many = f(s).growth.length;
		was.now.left = [0, 3, 0, PART.lasts, 1, 0, 2, PART.lasts].slice(0, PART.places);
		const left = [...was.now.left];
		outAndBack(s);
		const here = f(s).does.find((h) => h.part.do === 'lays') as Here<'lays'>;
		expect(here.now.left).toEqual(left);
		run(s, 0.5);
		expect(f(s).growth.length).toBe(many);
		expect(f(s).coming).toEqual([]);
	});
	test('it says what\'s wrong with one', () => {
		const says = (part: Partial<Lays>, room: Partial<Room> = {}) => wrong(fightContent, { ...PART, ...part }, { ...ROOM, ...room }).length, moved = (box: [number, number, number, number]) => ({ things: ROOM.things.map((t) => (t.thing === PART.table ? { ...t, box } : t)) });
		expect([says({}), says({ table: 'nothing' }), says({ things: ['nothing'] }), says({ from: 'nowhere' }), says({ course: PART.places + 1 }), says({ lasts: warns }), says({}, moved([LEFT, TOP, RIGHT, TOP + 40])), says({}, moved([10, TOP, RIGHT, BOTTOM]))]).toEqual([0, 2, 1, 1, 1, 1, 1, 1]);
	});
});
