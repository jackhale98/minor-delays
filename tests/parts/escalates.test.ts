import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { helps, offered, soon, wrong } from '../../src/rules/parts.ts';
import { type Escalates, loose, NEAR, on, riding, STANDS } from '../../src/rules/parts/escalates.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { COIL, did, f, light, RIVET, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, arrive, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'station' && r.does?.some((p) => p.do === 'escalates'))!, PART = partOf(ROOM, 'escalates'), AT = ROOM.at as string, THING = PART.thing;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
type Spot = Room['things'][number];
const stairs = (left: number, bottom: number, wide = 100): Spot => ({ thing: THING, x: left + wide / 2, y: bottom, box: [left, bottom - 26, left + wide, bottom] });
/** Wherever in the room there's enough floor for it. If there's none, the rest of the room makes way. */
export const fits = (room: Room): { part: Escalates; more: Pick<Room, 'things' | 'top'> } => {
	const walls = room.things.filter((t) => t.box || !t.thing || !fightContent.things[t.thing]!.solid);
	for (const [things, top] of [[room.things, room.top], [walls, room.top], [[], room.top], [[], room.top - 40]] as const) for (const way of [1, -1] as const) for (let y = top + (room.kind === 'beyond' ? 26 : 36); y < room.bottom - 30; y += 2) for (let x = 14; x + 114 < room.width; x += 8) {
		if (room.doors?.some((door) => x < door + 20 && x + 100 > door - 20) || [...room.uses ?? [], ...Object.values(room.leads ?? {}).flatMap(({ at }) => (at ? [at, { x: at.x + 20, y: at.y }, { x: at.x - 20, y: at.y }] : []))].some((u) => u.x > x - 6 && u.x < x + 106 && u.y > y - 32 && u.y < y + 6)) continue;
		// Not jammed up against a wall the room has already, where there's no way past the two of them.
		if (things.some(({ box }) => box && (box[0] <= 0 || box[2] >= room.width) && x < box[2] + 30 && x + 100 > box[0] - 30 && y - 26 < box[3] + 30 && y > box[1] - 30)) continue;
		const all = [...things.filter((t) => t.thing !== THING), stairs(x, y)], part = { ...PART, way };
		if (!wrong(fightContent, part, { ...room, things: all, top }).length) return { part, more: { things: all, top } };
	}
	throw new Error(`There's nowhere for it in ${JSON.stringify(room)}`);
};
everywhere((room) => fits(room).part, (room) => fits(room).more);

describe('the stairs', () => {
	/** Off the train there, with nests that make nothing and nothing else about, out of everybody's way. */
	const alone = (weapon = RIVET) => {
		const s = arrive(AT, fightContent, { weapon }), here = hereOf(s, 'escalates'), t = f(s).things.find((t) => t.kind === THING)!, [, , right, bottom] = t.box!;
		Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { x: 540, y: 90, timer: 1e6, second: 1e6, health: 1e6 })), coming: [], nextWave: 1e6 });
		s.run.health = s.run.full = 1e6;
		place(s, fightContent.rooms[f(s).room]!.width - 30, 168);
		return { s, here, t, foot: { x: right, y: bottom } };
	};
	type There = ReturnType<typeof alone>;
	/** Some seconds of it with her holding her fire. */
	const quiet = ({ s }: There, seconds: number, each: () => void = () => {}): Happened[] => { const all: Happened[] = []; for (let t = 0; t < seconds; t += 1 / 60) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); each(); } return all; };
	const beside = ({ s, foot }: There) => place(s, foot.x + STANDS.x, foot.y + STANDS.y);
	/** With this many on it, and her beside its foot. */
	const full = (many = 3) => { const all = alone(); for (let t = 0; t < 20 && riding(f(all.s)).length < many; t += 1 / 60) quiet(all, 1 / 60); beside(all); quiet(all, 1 / 60); return all; };

	test('they stand on it one behind another, and walk off at the bottom like anybody else', () => {
		const all = alone(), { s, here: { part }, t, foot } = all, was = new Map<number, number>(), off = new Set<number>();
		quiet(all, 14, () => {
			const rides = riding(f(s));
			for (const [i, e] of rides.entries()) {
				const at = on(t.box, part.way, e.rides!);
				expect([e.x, e.y]).toEqual([at.x, at.y]);
				if (i) expect(rides[i - 1]!.rides! - e.rides!).toBeGreaterThan(8);
				// It only ever comes down, and only ever that fast.
				if (was.has(e.id)) expect(e.rides! - was.get(e.id)!).toBeCloseTo(part.speed / 60, 5);
				was.set(e.id, e.rides!);
			}
			for (const e of f(s).growth) if (was.has(e.id) && e.rides === undefined && !off.has(e.id)) { off.add(e.id); expect([e.asleep, e.stun <= 0, apart(e, foot) < 16, e.y < f(s).bottom], `${e.kind}`).toEqual([false, true, true, true]); }
		});
		expect(off.size).toBeGreaterThan(3);
	});
	test('she can jam it from beside its foot, and from nowhere else', () => {
		const all = full(), { s, foot, here } = all;
		expect([s.near?.does, (s.near as { says?: string }).says, offered(sim(s))?.here]).toEqual(['press', PART.button, here]);
		for (const [x, y] of [[foot.x + NEAR.wide + 4, foot.y + 12], [foot.x - 90, foot.y + 12], [foot.x + 10, foot.y + NEAR.deep + 6]] as const) { place(s, x, y); expect(s.near?.does, `${x}, ${y}`).not.toBe('press'); }
	});
	test('jammed, everybody on it stays right where they are until it shakes loose, and then it goes at the same speed as ever', () => {
		const all = full(), { s, here: { part, now }, here, t } = all, on1 = riding(f(s)).map((e) => [e.id, e.rides]), { gone } = now;
		s.press();
		const heard = quiet(all, part.stays - 0.1);
		expect(riding(f(s)).map((e) => [e.id, e.rides])).toEqual(on1);
		expect([now.gone, rang(heard, part.sounds!.comes!), rang(heard, part.sounds!.over!), loose(here) > 0.8]).toEqual([gone, 1, 0, true]);
		for (const e of riding(f(s))) expect(apart(e, on(t.box, part.way, e.rides!))).toBeLessThan(0.01);
		expect(rang(quiet(all, 0.2), part.sounds!.over!)).toBe(1);
		const from = riding(f(s)).at(-1)!, { rides } = from;
		quiet(all, 1);
		expect(from.rides! - rides!).toBeCloseTo(part.speed, 0);
	});
	test('nobody else gets on while it\'s jammed, and she can\'t jam it again until it has run for a while', () => {
		const all = full(), { s, here: { part, now } } = all, { ids } = s.run;
		s.press();
		quiet(all, 1);
		expect([s.near, s.run.ids]).toEqual([null, ids]);
		quiet(all, part.stays - 0.9);
		expect([now.jammed, s.near]).toEqual([0, null]);
		quiet(all, part.cools);
		beside(all);
		expect(s.near?.does).toBe('press');
	});
	test('it never hurts her or moves her, and nor does anybody who\'s on it', () => {
		for (const [dx, dy] of [[2, 4], [10, 6], [16, -6], [-20, 6], [-90, 4]] as const) for (const jams of [false, true]) {
			const all = alone(), { s, foot } = all, at = { x: foot.x + dx, y: foot.y + dy };
			place(s, at.x, at.y);
			quiet(all, 0.1);
			const { x, y } = f(s).player;
			const heard = quiet(all, 9, () => { f(s).player.safe = 0; f(s).growth = f(s).growth.filter((e) => e.nest || e.rides !== undefined); if (jams && s.near?.does === 'press') s.press(); });
			expect([did(heard, 'hurt'), f(s).player.x, f(s).player.y], `${dx}, ${dy}`).toEqual([0, x, y]);
		}
		expect(soon(sim(alone().s), { x: 370, y: 120 }).filter((d) => d.left < Infinity)).toEqual([]);
	});
	test('both weapons reach whoever\'s stuck on it', () => {
		for (const weapon of [RIVET, COIL]) {
			const all = alone(weapon), { s, here: { part, now }, t } = all;
			for (let n = 0; n < 20 && riding(f(s)).length < 4; n += 1 / 60) quiet(all, 1 / 60);
			f(s).growth = f(s).growth.filter((e) => e.rides !== undefined);
			const before = f(s).growth.reduce((sum, e) => sum + e.health, 0);
			now.jammed = part.stays;
			run(s, 6, (n) => { beside(all); return { x: Math.sin(n * 9) / 9, y: 0 }; });
			expect([weapon, f(s).growth.filter((e) => e.rides !== undefined).reduce((sum, e) => sum + e.health, 0) < before / 2, t.x]).toEqual([weapon, true, t.x]);
		}
	});
	test('what\'s dropped on it comes down to where she can get it, even when it\'s jammed', () => {
		for (const jammed of [0, 5]) {
			const all = alone(), { s, here: { part, now }, t, foot } = all;
			now.jammed = jammed;
			f(s).hearts = [{ ...on(t.box, part.way, 30), left: 20 } as never];
			place(s, fightContent.rooms[f(s).room]!.width - 30, 168);
			quiet(all, 3);
			const [h] = f(s).hearts;
			expect([h!.y > foot.y, h!.x > foot.x, apart(h!, foot) < 16]).toEqual([true, true, true]);
		}
	});
	test('the bots know when it\'s worth it, and where to stand', () => {
		const { s, foot, here } = full(), [spot] = helps(sim(s));
		expect(spot).toMatchObject({ x: foot.x + STANDS.x, y: foot.y + STANDS.y });
		expect(spot!.left).toBeGreaterThan(0);
		s.press();
		expect(here.now.jammed).toBe(here.part.stays);
		expect(helps(sim(s))).toEqual([]);
	});
	test('with the lights on it goes on running, with nobody on it and nothing to press', () => {
		const all = full(), { s } = all;
		s.press();
		light(s);
		const here = hereOf(s, 'escalates'), { gone } = here.now;
		beside(all);
		quiet(all, 8);
		expect([f(s).kind, f(s).growth.length, here.now.gone > gone + 100, here.now.jammed, s.near?.does === 'press']).toEqual(['stop', 0, true, 0, false]);
	});
	test('its file is checked', () => {
		const says = (part: Partial<Escalates>, room: Partial<Room> = {}) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [ID]: { ...ROOM, ...room, does: [{ ...PART, ...part }] } } }, REAL).join('\n'), box = (...box: [number, number, number, number]) => ({ things: ROOM.things.map((t) => (t.thing === THING ? { ...t, box } : t)) });
		expect(says({})).toBe('');
		expect(says({ thing: 'tent' })).toMatch('has to be one of the room\'s things');
		expect(says({ way: 2 as never })).toMatch('way');
		expect(says({}, box(204, 76, 280, 104))).toMatch('at least 90');
		expect(says({}, box(440, 76, 552, 104))).toMatch('no floor to get off onto');
		expect(wrong(fightContent, PART, { ...ROOM, ...box(204, 76, 356, 104), kind: 'beyond', back: 240 } as Room).join()).toMatch(/across a way into the room.*against the back wall/);
		expect(says({}, box(204, 110, 356, 150))).toMatch('of floor in front of it');
		expect(says({}, { things: [...ROOM.things, { thing: 'column', x: ROOM.things.find((t) => t.thing === THING)!.box![2] + 16, y: 108 }] })).toMatch('its column is in the way');
		expect(says({ sounds: { comes: 'nothing' } })).toMatch('"nothing"');
	});
});
