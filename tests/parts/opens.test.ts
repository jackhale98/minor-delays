import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps } from '../../src/rules/parts.ts';
import { due, type Opens, wrong } from '../../src/rules/parts/opens.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { did, f, light, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, apart, arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'station' && r.does?.some((p) => p.do === 'opens'))!, PART = partOf(ROOM, 'opens');
/** Plates in two rows wherever there's room for them, and nothing on the wall that isn't there already. */
everywhere((room): Opens => {
	const spots = Array.from({ length: 40 }, (_, i): [number, number] => [40 + i * 30, i % 2 ? room.bottom - 14 : room.top + 16]).filter(([x]) => x < room.width - 30);
	return { ...PART, at: spots.filter((at) => !wrong(fightContent, { ...PART, at: [at] }, room).length), wall: { ...PART.wall, x: Math.round(room.width / 2) } };
});

describe('plates in the floor', () => {
	/** Off a train there, with nothing about but nests a long way off, so it isn't over. */
	const alone = () => { const s = arrive(ROOM.at!); s.run.health = s.run.full = 1e6; for (const e of f(s).growth) Object.assign(e, { x: 20, y: f(s).top + 4, health: 1e6, timer: 1e6, second: 1e6 }); Object.assign(f(s), { nextWave: 1e6, coming: [] }); return { s, here: hereOf(s, 'opens') }; };
	type There = ReturnType<typeof alone>;
	const spot = (i: number) => ({ x: PART.at[i]![0], y: PART.at[i]![1] });
	/** Where she's no use to anybody. */
	const away = ({ s }: There) => place(s, 540, f(s).bottom - 4);
	/** She stands on whichever's next until it's gone. */
	const stamp = ({ s, here }: There): Happened[] => { const [i] = here.now.next, all: Happened[] = []; for (let n = 0; n < 1200 && here.now.next[0] === i; n++) { const { x, y } = spot(i!); place(s, x, y); all.push(...run(s, 1 / 60)); } return all; };
	const sorts = (all: Happened[]) => all.filter((h) => h.type === 'spawn');

	test('the wall shows which are next, in order, and that\'s the order they go in', () => {
		const all = alone(), { s, here } = all, went: number[] = [], said: number[] = [];
		away(all);
		run(s, 1 / 60);
		said.push(...here.now.next);
		expect(said).toHaveLength(PART.shows);
		for (let n = 0; n < 60 * PART.every * 7; n++) { const was = [...here.now.next]; run(s, 1 / 60); away(all); if (here.now.out && here.now.out.at !== went.at(-1)) went.push(here.now.out.at); for (const i of here.now.next) if (!was.includes(i)) said.push(i); }
		expect(went.length).toBeGreaterThan(4);
		expect(went).toEqual(said.slice(0, went.length));
	});
	test('the first is the nearest to her, and there\'s time to walk to each from the last', () => {
		const { s, here } = alone(), p = { ...f(s).player };
		run(s, 1 / 60);
		const [first] = here.now.next;
		for (const [x, y] of PART.at) expect(Math.hypot(spot(first!).x - p.x, (spot(first!).y - p.y) / SPEED.deep)).toBeLessThanOrEqual(Math.hypot(x - p.x, (y - p.y) / SPEED.deep));
		for (let n = 0; n < 1200; n++) { const was = here.now.next.at(-1)!; run(s, 1 / 60); const now = here.now.next.at(-1)!; if (now !== was) expect(apart(spot(was), spot(now)) / SPEED.walk).toBeLessThan(PART.every); }
	});
	test('some come up through one that opens, and then it falls shut', () => {
		const all = alone(), { s, here } = all;
		away(all);
		run(s, PART.first - 0.1);
		const [i] = here.now.next, got = run(s, 1.2);
		expect(sorts(got)).toHaveLength(PART.brings.many);
		for (const { x, y } of sorts(got)) expect(apart({ x, y }, spot(i!))).toBeLessThan(16);
		run(s, 1);
		expect(here.now.out).toBeNull();
		expect(here.now.shut).toEqual([]);
	});
	test('they come one at a time to start with, and then more at once, whether or not she\'s stamped any', () => {
		const { many, then, after } = PART.brings;
		expect([many, then > many]).toEqual([1, true]);
		for (const stamps of [0, 1]) {
			const all = alone(), { s, here } = all, came: number[] = [];
			run(s, 1 / 60);
			for (let n = 0; n < stamps; n++) stamp(all);
			away(all);
			for (let gone = stamps; gone < after + 2; gone = here.now.gone) { let up = 0; while (here.now.gone === gone) { up += sorts(run(s, 1 / 60)).length; away(all); f(s).growth = f(s).growth.filter((e) => e.nest); } came.push(up); }
			// The first of these is before any has opened.
			expect(came.slice(1)).toEqual(Array.from({ length: after + 1 - stamps }, (_, i) => (i + stamps < after ? many : then)));
		}
	});
	test('the first to get away from her pops its bulb, and only that one', () => {
		const all = alone(), { s, here } = all, pop = PART.wall.sounds!.comes!;
		run(s, 1 / 60);
		expect(rang(stamp(all), pop)).toBe(0);
		away(all);
		let pops = 0;
		for (let n = 0; n < 60 * PART.every * 4.5; n++) { pops += rang(run(s, 1 / 60), pop); away(all); if (pops && here.now.missed === 1) expect(here.now.out?.at === undefined || here.now.gone === 2).toBe(true); }
		expect([pops, here.now.missed > 2]).toEqual([1, true]);
	});
	test('if she\'s standing on it she stamps it shut, and nothing comes up through it again', () => {
		const all = alone(), { s, here } = all;
		run(s, 1 / 60);
		const [i] = here.now.next, got = stamp(all);
		expect(sorts(got)).toEqual([]);
		expect([rang(got, PART.sounds!.over!), rang(got, PART.sounds!.comes!), did(got, 'ring')]).toEqual([1, 0, 1]);
		expect(here.now.shut).toEqual([i]);
		for (let n = 0; n < 60 * 40; n++) { away(all); run(s, 1 / 60); f(s).growth = f(s).growth.filter((e) => e.nest); expect(here.now.next).not.toContain(i); expect(here.now.out?.at).not.toBe(i); }
	});
	test('it slams as soon as it lifts, so she doesn\'t have to wait there', () => {
		const all = alone(), { s, here } = all;
		run(s, 1 / 60);
		stamp(all);
		expect(f(s).time).toBeCloseTo(PART.first - PART.lifts, 0);
		expect(here.now.left).toBeCloseTo(PART.lifts + PART.every, 0);
	});
	test('and once they\'re all shut that\'s the end of it', () => {
		const all = alone(), { s, here } = all;
		run(s, 1 / 60);
		for (let n = 0; n < PART.at.length; n++) stamp(all);
		expect([here.now.shut.length, here.now.next, here.now.out]).toEqual([PART.at.length, [], null]);
		expect(sorts(run(s, 20))).toEqual([]);
	});
	test('one slamming throws back what\'s near, and nothing farther off', () => {
		const all = alone(), { s, here } = all;
		run(s, 1 / 60);
		const { x, y } = spot(here.now.next[0]!), near = put(s, CRAWLER, x + 30, y, { health: 1e4, stun: 1e6 }), far = put(s, CRAWLER, x + PART.throws.reach + 60, y, { health: 1e4, stun: 1e6 });
		run(s, PART.first - PART.lifts - 0.1);
		Object.assign(near, { x: x + 30, y, stun: 0, vx: 0, vy: 0, health: 1e4 });
		stamp(all);
		run(s, 0.3);
		expect(near.x - x).toBeGreaterThan(40);
		expect(near.stun).toBeGreaterThan(PART.throws.stuns - 0.6);
		expect(Math.abs(far.x - x - PART.throws.reach - 60)).toBeLessThan(3);
	});
	test('nothing\'s next with the lights on, on a quiet platform, or once it\'s won', () => {
		const lit = alone();
		run(lit.s, 6);
		light(lit.s);
		run(lit.s, 1);
		expect([lit.here.now.next, lit.here.now.out]).toEqual([[], null]);
		expect(helps({ content: lit.s.content, run: lit.s.run, fight: f(lit.s) })).toEqual([]);
		expect(sorts(run(lit.s, 10))).toEqual([]);
	});
	test('it goes on just the same from a save', () => {
		const all = alone(), { s } = all;
		run(s, 7);
		const again = new Shift(ALL, JSON.parse(JSON.stringify(s.run)));
		for (let n = 0; n < 60 * 8; n++) { run(s, 1 / 60); run(again, 1 / 60); }
		expect(hereOf(again, 'opens').now).toEqual(hereOf(s, 'opens').now);
	});
	test('whoever reads the wall is told where and when', () => {
		const { s, here } = alone();
		run(s, 1);
		const spots = helps({ content: s.content, run: s.run, fight: f(s) });
		expect(spots.map(({ x, y }) => [x, y])).toEqual(here.now.next.map((i) => PART.at[i]));
		expect(spots.map(({ left }) => left)).toEqual(here.now.next.map((i) => due(here, i)));
		expect(spots[1]!.left - spots[0]!.left).toBeCloseTo(PART.every, 5);
	});
	test('the room that\'s lit has the same plates under the same bulbs', () => {
		const lit = partOf(Object.values(fightContent.rooms).find((r) => r.at === ROOM.at && r.kind === 'stop')!, 'opens');
		expect([lit.at, lit.wall.x, lit.wall.rows, lit.wall.thing]).toEqual([PART.at, PART.wall.x, PART.wall.rows, PART.wall.thing]);
	});
});

describe('what\'s wrong with a file', () => {
	const having = (more: Partial<Opens>, room: Partial<Room> = {}) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [ID]: { ...ROOM, does: [{ ...PART, ...more }], ...room } } }, REAL).join('\n');
	test('nothing, as it is', () => expect(having({})).toBe(''));
	test.each<[string, string, string]>([
		['a plate off the floor', having({ at: [[100, 92], [200, ROOM.bottom + 10]] }), 'isn\'t on the floor'],
		['two with one bulb between them', having({ at: [[200, 92], [204, 148]] }), 'one bulb would do for both'],
		['a nest on one', having({}, { nests: { ...ROOM.nests!, at: ROOM.nests!.at!.map(() => ({ x: PART.at[0]![0], y: PART.at[0]![1] })) } }), 'a nest is on the plate'],
		['too far to walk to the next', having({ near: 500 }), 'too far away to walk to in time']
	])('%s', (_, got, says) => expect(got).toContain(says));
});
