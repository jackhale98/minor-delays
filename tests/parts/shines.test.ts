import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps, soon } from '../../src/rules/parts.ts';
import { inside, near, type Shines, wrong } from '../../src/rules/parts/shines.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { did, f, light, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.does?.some((p) => p.do === 'shines'))!, PART = partOf(ROOM, 'shines');
/** As much of it as there's floor for, from one end of the room to the other and back. */
everywhere((room): Shines => {
	const deep = Math.min(PART.deep, room.bottom - room.top - 4), long = Math.min(PART.long, room.width / 4), wide = long / 2 + PART.slant * deep / 2 + 26, y = (room.top + room.bottom) / 2;
	return { ...PART, deep, long, at: [[wide, y], [room.width - wide, y]], from: [room.width / 2 - 40, 5, room.width / 2 + 40, 40] };
});

describe('light from a window', () => {
	/** Up there with only the nests, a long way off and not doing anything. */
	const alone = () => { const all = at('shines'), { s } = all; s.run.health = s.run.full = 1e6; for (const e of f(s).growth) Object.assign(e, { x: 505, y: f(s).top + 4, health: 1e6 }); return all; };
	type There = ReturnType<typeof alone>;
	const sim = ({ s }: There) => ({ content: s.content, run: s.run, fight: f(s) });
	const [first, second] = PART.at.map(([x, y]) => ({ x, y })) as [{ x: number; y: number }, { x: number; y: number }];
	const is = ({ here }: There, e: { x: number; y: number }) => inside(PART, here.now, e);
	/** One that's coming for her, however often she hits it. */
	const comer = ({ s }: There, x: number, y: number) => put(s, CRAWLER, x, y, { health: 1e6, stun: 0 });
	const steady = (e: Growth) => Object.assign(e, { vx: 0, vy: 0, stun: 0 });
	/** Out of the way, and in nobody's light. */
	const away = ({ s }: There) => place(s, 20, f(s).bottom - 4);
	const seconds = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.hypot(to.x - from.x, to.y - from.y) / PART.speed;

	test('it stops at each of its places in turn, for as long as it says, and goes round again', () => {
		const all = alone(), { s, here } = all, stops: [number, number][] = [];
		away(all);
		expect(here.now).toMatchObject({ ...first, left: PART.stays });
		for (let n = 0; n < 60 * 60; n++) { run(s, 1 / 60); if (here.now.left === PART.stays) stops.push([here.now.x, here.now.y]); }
		expect(stops.slice(0, PART.at.length + 1)).toEqual([...PART.at.slice(1), ...PART.at.slice(0, 2)]);
	});
	test('it tells her before it goes, and it goes slower than she walks', () => {
		const all = alone(), { s, here } = all;
		away(all);
		expect(rang(run(s, PART.stays - PART.warns - 0.1), PART.sounds!.warns!)).toBe(0);
		expect(rang(run(s, 0.2), PART.sounds!.warns!)).toBe(1);
		expect(here.now).toMatchObject(first);
		run(s, PART.warns - 0.1 + 1);
		expect(Math.hypot(here.now.x - first.x, here.now.y - first.y)).toBeCloseTo(PART.speed, -1);
		expect(PART.speed).toBeLessThan(SPEED.walk * SPEED.deep);
	});
	test('growth comes after her as far as the edge, and no farther', () => {
		const all = alone(), { s } = all, e = comer(all, first.x + 110, first.y);
		place(s, first.x, first.y);
		for (let n = 0; n < 60 * 5; n++) { run(s, 1 / 60); place(s, first.x, first.y); steady(e); expect(is(all, e)).toBe(false); }
		expect(e.x - first.x).toBeLessThan(PART.long / 2 + PART.slant * PART.deep / 2 + 12);
		expect(did(f(s).happened, 'hurt')).toBe(0);
	});
	test('nothing that walks can touch her anywhere in it, right up to the edge', () => {
		const wide = PART.long / 2 - 1, high = PART.deep / 2 - 1;
		for (const [across, down] of [[-wide, 0], [wide, 0], [-wide, -high], [wide, high], [0, high], [0, -high]] as const) {
			const all = alone(), { s } = all, spot = { x: first.x + across + down * PART.slant, y: first.y + down };
			for (const [x, y] of [[-70, 0], [70, 0], [0, 30]] as const) comer(all, spot.x + x, Math.min(f(s).bottom - 1, spot.y + y));
			for (let n = 0; n < 60 * 4; n++) { place(s, spot.x, spot.y); for (const e of f(s).growth) if (!e.nest) steady(e); run(s, 1 / 60); }
			expect([across, down, s.run.health]).toEqual([across, down, 1e6]);
		}
	});
	test('and with her out in the dark, it goes round', () => {
		const all = alone(), { s } = all, e = comer(all, first.x + 110, first.y);
		place(s, 40, first.y);
		for (let n = 0; n < 60 * 14 && Math.abs(e.x - 40) > 20; n++) { run(s, 1 / 60); place(s, 40, first.y); steady(e); expect(is(all, e)).toBe(false); }
		expect(Math.abs(e.x - 40)).toBeLessThan(21);
	});
	test('whatever it comes to gets out of the way', () => {
		const all = alone(), { s, here } = all, e = comer(all, second.x, second.y);
		away(all);
		for (let n = 0; n < 60 * (PART.stays + seconds(first, second) + 1); n++) { run(s, 1 / 60); away(all); if (here.now.to === 1 && here.now.left > 0) break; }
		run(s, 0.2);
		expect(here.now).toMatchObject(second);
		expect(is(all, e)).toBe(false);
	});
	test('so does whatever comes up in the middle of it', () => {
		const all = alone(), { s } = all, e = comer(all, first.x, first.y);
		away(all);
		run(s, 0.6);
		expect(is(all, e)).toBe(false);
	});
	test('a nest it\'s on is quiet until it\'s gone by, and she can stand against it', () => {
		const all = alone(), { s, here } = all, nest = f(s).growth.find((e) => e.nest)!, before = s.run.health;
		Object.assign(nest, { ...first, timer: 0.1, second: 0.1 });
		let quiet = 0;
		for (; here.now.left > 0; quiet++) { const all = run(s, 1 / 60); place(s, first.x + 12, first.y); expect([did(all, 'spit'), did(all, 'spawn')]).toEqual([0, 0]); }
		expect(quiet / 60).toBeCloseTo(PART.stays, 0);
		expect(s.run.health).toBe(before);
		place(s, 60, first.y);
		expect(did(run(s, seconds(first, second) + 1), 'spit')).toBeGreaterThan(0);
	});
	test('everywhere it stops there\'s a nest for it to quiet', () => { for (const [x, y] of PART.at) expect(ROOM.nests!.at!.some((nest) => inside(PART, { x, y }, nest)), `${x}, ${y}`).toBe(true); });
	test('the dark it leaves fills up behind it, with the same warning as any other growth', () => {
		const all = alone(), { s, here } = all, came: { x: number; y: number }[] = [];
		away(all);
		run(s, PART.stays - 0.1);
		expect(f(s).coming).toEqual([]);
		for (let n = 0; n < 60 * (seconds(first, second) + 1); n++) { const had = f(s).coming.length; run(s, 1 / 60); away(all); const last = f(s).coming.at(-1); if (f(s).coming.length > had && last) { came.push(last); expect(is(all, last)).toBe(false); } f(s).growth = f(s).growth.filter((e) => e.nest); }
		expect(came).toHaveLength(PART.fills);
		for (const e of came) expect(inside(PART, first, e, 10)).toBe(true);
		expect(here.now.dark).toEqual([]);
	});
	test('it does nothing to her, and says where she\'d do well to be', () => {
		const all = alone(), { s, here } = all;
		place(s, 300, f(s).bottom);
		const [spot] = helps(sim(all));
		expect(spot).toEqual({ ...near(PART, here.now, f(s).player), left: Infinity, about: true });
		expect(is(all, spot!)).toBe(true);
		place(s, first.x, first.y);
		expect(helps(sim(all))[0]).toMatchObject(first);
		expect(soon(sim(all), first)).toEqual([]);
	});
	test('with the nests gone it stays where it\'s got to, and nothing more comes up', () => {
		const all = alone(), { s, here } = all;
		run(s, PART.stays + 1);
		light(s);
		f(s).growth = f(s).growth.filter((e) => !e.nest);
		run(s, seconds(first, second) + 2);
		expect(here.now).toMatchObject(second);
		expect([did(run(s, 20), 'spawn'), here.now.x, helps(sim(all))]).toEqual([0, second.x, []]);
	});
	test('it goes on just the same from a save', () => {
		for (const before of [2, PART.stays + 1]) {
			const { s } = at('shines');
			s.run.health = s.run.full = 1e6;
			run(s, before);
			const again = new Shift(ALL, JSON.parse(JSON.stringify(s.run)));
			for (let n = 0; n < 60 * 9; n++) { run(s, 1 / 60); run(again, 1 / 60); }
			expect(hereOf(again, 'shines').now).toEqual(hereOf(s, 'shines').now);
			expect(f(again).growth.map((e) => [e.kind, e.x, e.y])).toEqual(f(s).growth.map((e) => [e.kind, e.x, e.y]));
		}
	});
	test('one that doesn\'t fit is told so', () => {
		const say = (change: Partial<Shines>) => wrong(fightContent, { ...PART, ...change }, ROOM);
		expect(say({})).toEqual([]);
		expect(say({ at: [[60, 136], ...PART.at] })).toHaveLength(1);
		expect(say({ at: [[130, ROOM.bottom - 5], ...PART.at] })).toHaveLength(1);
		expect(say({ slant: 0.1 })).toHaveLength(1);
		expect(say({ warns: PART.stays + 1 })).toHaveLength(1);
		expect(say({ from: [50, 10, 20, 40] })).toHaveLength(1);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
	});
});
