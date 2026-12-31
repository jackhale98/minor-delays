import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { flight } from '../../src/rules/fling.ts';
import { nearest } from '../../src/rules/hits.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { lands, LIFTS, shuts, type Splits } from '../../src/rules/parts/splits.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened, Input } from '../../src/rules/state.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, arrive, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'splits'))!, PART = partOf(ROOM, 'splits');
// No room says this now, since the button shows it, but a part still can.
PART.hint = 'Here\'s what it does.';
const AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === ID)!, LINE = PART.arms[0]!.y;
/** The first arm and the middle of it, and the way round. */
const ARM = PART.arms[0]!, middle = (ARM.x + ARM.to) / 2, GAP = (WALL + shuts(PART)[0]![0]) / 2;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
// The longest one there's room for, with a way round it.
everywhere((room): Splits => {
	const { width, top, bottom } = room;
	for (const long of [0.6, 0.45, 0.3, 0.2]) for (const from of [40, 60, 90, 130, 180, 240, 300]) for (let y = top + 19; y < bottom - 18; y += 4) { const part: Splits = { ...PART, arms: [{ x: from, y, to: Math.round(from + width * long) }] }; if (from + width * long < width - 60 && !wrong(fightContent, part, room).length) return part; }
	throw new Error(`There's nowhere for them in ${JSON.stringify(room)}`);
});

describe('the crossing gates', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 0 }, UP: Input = { x: 0, y: -1 }, cycle = PART.warns + PART.shut + PART.open;
	/** Up in the street in front of an arm, with nothing else about but a nest that's asleep in the corner, so it isn't cleared. Nobody comes running in, unless that's what it's about. */
	const alone = (more = false) => { const { s, here } = at('splits'); if (!more) here.part = { ...here.part, from: undefined }; f(s).growth = []; put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true }); place(s, middle, LINE + 34); Object.assign(s.run, { health: 100, full: 100 }); return { s, here }; };
	type There = ReturnType<typeof alone>;
	const pass = ({ s }: There, seconds: number, input: Input = STILL): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9 }); s.step(input); all.push(...f(s).happened); } return all; };
	/** The arms are down, and have been for this long. */
	const shut = (since = 0.1) => { const all = alone(); pass(all, PART.first + PART.warns + since); expect(all.here.now.is).toBe('down'); return all; };
	const over = ({ s }: There, e: Growth) => (e.y > LINE) === (f(s).player.y > LINE);

	test('the bell rings, they come down, and then they go up again, over and over', () => {
		const all = alone(), { here } = all, seen: string[] = [], heard: Happened[] = [];
		for (let i = 0; i < 2; i++) for (const wait of [i ? PART.open : PART.first, PART.warns, PART.shut]) { seen.push(here.now.is); heard.push(...pass(all, wait - 0.2)); expect(here.now.is).toBe(seen.at(-1)); while (here.now.is === seen.at(-1)) heard.push(...pass(all, 1 / 60)); }
		expect(seen).toEqual(['up', 'ringing', 'down', 'up', 'ringing', 'down']);
		expect([PART.sounds!.warns!, PART.sounds!.comes!, PART.sounds!.over!].map((id) => rang(heard, id))).toEqual([2, 2, 2]);
	});
	test('they\'re heard to shake a moment before they go up, once, and not before', () => {
		const all = shut(), heard = (seconds: number) => rang(pass(all, seconds), PART.sounds!.lifts!);
		expect(LIFTS).toBeLessThan(PART.shut);
		expect([heard(all.here.now.left - LIFTS - 0.1), heard(0.2), heard(LIFTS + 1)]).toEqual([0, 1, 0]);
	});
	test('nothing walks through them, and nothing\'s left in the way once they\'re up', () => {
		const all = shut(), { s, here } = all, e = put(s, CRAWLER, middle, LINE - 40, still), things = f(s).things.length;
		pass(all, 3);
		expect([over(all, e), here.now.line]).toEqual([false, [e.id]]);
		pass(all, PART.shut - 3);
		expect(f(s).things.length).toBe(things - 1);
	});
	test('she can duck under with a dash, and she can\'t walk through', () => {
		const all = shut(), { s } = all, p = f(s).player;
		pass(all, 0.6, UP);
		expect(p.y).toBeGreaterThan(LINE);
		pass(all, 0.4, { ...UP, dash: true });
		expect(p.y).toBeLessThan(LINE);
	});
	test('she can shoot over them, and nobody can spit at her through them', () => {
		const { stops = [], over, solid } = fightContent.things[PART.thing]!;
		expect([stops, over, solid]).toEqual([['spit'], true, true]);
	});
	test('one never comes down on her, wherever she\'s standing', () => {
		for (const dy of [-8, -4, -1, 0, 1, 4, 8]) for (const x of [ARM.x + 6, middle, ARM.to - 2]) {
			const all = alone(), { s } = all, p = f(s).player;
			place(s, x, LINE + dy);
			pass(all, PART.first + PART.warns + 0.2);
			expect([all.here.now.is, s.run.health, Math.abs(p.y - LINE) >= 7, Math.abs(p.x - x) < 1, Math.abs(p.y - LINE - dy) < 12]).toEqual(['down', 100, true, true, true]);
		}
	});
	test('growth keeps across from her while it waits', () => {
		const all = shut(), { s } = all, e = put(s, CRAWLER, middle - 40, LINE - 16, still);
		pass(all, 1.5);
		expect(Math.abs(e.x - f(s).player.x)).toBeLessThan(8);
	});
	test('only so many of them wait, and the rest find a way round', () => {
		const all = shut(), { s, here } = all, crowd = Array.from({ length: PART.holds + 2 }, (_, i) => put(s, CRAWLER, middle - 45 + i * 16, LINE - 18, still));
		pass(all, 1);
		expect(here.now.line.length).toBe(PART.holds);
		pass(all, PART.shut - 1.4);
		expect(crowd.filter((e) => here.now.line.includes(e.id)).length).toBe(PART.holds);
		expect(crowd.filter((e) => over(all, e)).length).toBeGreaterThan(0);
	});
	test('when they go up, whatever\'s waiting goes up with them, and comes down on a nest if there\'s one behind it', () => {
		const all = shut(), { s, here } = all, nest = put(s, 'nest', middle, LINE - PART.far, { ...still, nest: true, stun: 1e6 }), two = [-6, 6].map((x) => put(s, CRAWLER, middle + x, LINE - 18, still));
		pass(all, here.now.left - 0.1);
		expect(two.map((e) => lands(sim(s), PART, e))).toEqual([1, 2].map(() => ({ x: nest.x, y: nest.y, nest: nest.id })));
		const heard = pass(all, 0.1 + PART.takes / 2);
		expect(two.map((e) => flight(e.flung!.over!, e.flung!.over!.on).high > 0.9)).toEqual([true, true]);
		heard.push(...pass(all, PART.takes / 2 + 0.1));
		expect([200 - nest.health, ...two.map((e) => 200 - e.health)]).toEqual([PART.harm * 2, PART.damage, PART.damage]);
		expect(heard.filter((h) => h.type === 'slam' && h.on === nest.id).length).toBe(2);
	});
	test('with no nest there it comes down in the street, on its own side', () => {
		for (const side of [-1, 1]) {
			const all = shut(), { s, here } = all, e = put(s, CRAWLER, middle, LINE + side * 16, still);
			place(s, middle, LINE - side * 34);
			pass(all, here.now.left + PART.takes + 0.1);
			expect([200 - e.health, over(all, e), e.stun > 0.5, e.y > ROOM.top && e.y < ROOM.bottom]).toEqual([PART.damage, false, true, true]);
			expect(Math.abs(e.y - LINE)).toBeGreaterThan(24);
		}
	});
	test('nothing\'s ever thrown at her, and it never hurts her', () => {
		const all = shut(), { s, here } = all, e = put(s, CRAWLER, middle, LINE - 16, still);
		pass(all, here.now.left + 0.05);
		// Right under where it's coming down.
		const { to } = e.flung!.over!;
		place(s, to.x, to.y);
		pass(all, PART.takes);
		expect([s.run.health, soon(sim(s), to)]).toEqual([100, []]);
	});
	test('she leaves whatever\'s waiting alone, and shoots over it at what\'s behind', () => {
		for (const weapon of Object.keys(fightContent.weapons).filter((w) => !fightContent.weapons[w]!.hidden)) {
			const all = shut(), { s, here } = all, one = put(s, CRAWLER, middle, LINE - 14, still);
			s.run.weapon = weapon;
			pass(all, 0.4);
			expect([here.now.line, nearest(sim(s), f(s).player, 300)?.id]).toEqual([[one.id], undefined]);
			const nest = put(s, 'nest', middle, LINE - PART.far, { ...still, nest: true, stun: 1e6 });
			for (let i = 0; i < 90; i++) s.step({ x: i < 40 ? (i % 20 < 10 ? 1 : -1) : 0, y: 0 });
			// Something heavy doesn't reach over anything, so she only leaves it alone.
			expect([weapon, one.health, nest.health < 200]).toEqual([weapon, 200, !fightContent.weapons[weapon]!.lands]);
		}
	});
	test('more of them come running in when the bell goes, one after another, and none once it\'s lit', () => {
		const all = alone(true), { s, here } = all, { many } = PART.from!, there = () => f(s).growth.length + f(s).coming.length - 1;
		pass(all, PART.first - 0.1);
		expect(there()).toBe(0);
		pass(all, 0.2);
		expect([there(), here.now.more]).toEqual([1, many - 1]);
		pass(all, PART.warns);
		expect([there(), here.now.more]).toEqual([many, 0]);
		light(s);
		Object.assign(f(s), { over: null, growth: [], coming: [] });
		pass(all, cycle);
		expect(there()).toBeLessThan(1);
	});
	test('growth that\'s under one when it comes down is stopped where it is', () => {
		const all = alone(), { s } = all;
		pass(all, PART.first + PART.warns - 0.05);
		const e = put(s, CRAWLER, middle, LINE - 2, { ...still, stun: 0.06 });
		pass(all, 0.2);
		expect(e.stun).toBeGreaterThan(1);
	});
	test('nobody\'s left behind them: there\'s a way round for her as well', () => {
		const all = shut(), { s } = all;
		place(s, GAP, LINE + 30);
		pass(all, 0.8, UP);
		expect(f(s).player.y).toBeLessThan(LINE);
	});
	test('she\'s told what they do the first time they toss somebody, and only then', () => {
		const all = shut(), { s, here } = all, hints = (heard: Happened[]) => heard.filter((h) => h.type === 'hint').length;
		expect(hints(pass(all, here.now.left + PART.open + PART.warns + 1))).toBe(0);
		put(s, CRAWLER, middle, LINE - 16, still);
		const heard = pass(all, here.now.left + 0.05);
		expect(heard).toContainEqual(expect.objectContaining({ type: 'hint', of: 'splits', says: PART.hint, once: true }));
	});
	test('going back down and up again leaves them up, and doesn\'t bring the next bell any sooner', () => {
		const all = shut(), { s, here } = all, due = here.now.left + PART.open, up = ROOM.uses!.find((u) => u.does === 'up')!;
		place(s, up.x, up.y);
		s.goUp();
		expect(f(s).room).not.toBe(ID);
		const down = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		place(s, down.x, down.y + 10);
		s.goDown();
		const { now } = hereOf(s, 'splits');
		expect([now.is, now.line, f(s).things.filter((t) => t.kind === PART.thing).length]).toEqual(['up', [], 0]);
		expect(now.left).toBeCloseTo(due, 0);
	});
	test('once it\'s lit they go up, and they stay up', () => {
		const all = shut(), { s, here } = all;
		light(s);
		Object.assign(f(s), { over: null });
		const heard = pass(all, cycle);
		expect([here.now.is, f(s).things.some((t) => t.kind === PART.thing), rang(heard, PART.sounds!.warns!), helps(sim(s))]).toEqual(['up', false, 0, []]);
	});
	test('a bot stands across from a nest while they\'re down, and ducks under if they\'re all on its side', () => {
		const all = shut(), { s } = all, nest = put(s, 'nest', middle + 30, LINE - PART.far, { ...still, nest: true });
		expect(helps(sim(s))).toEqual([expect.objectContaining({ x: nest.x })]);
		expect(helps(sim(s))[0]!.y).toBeGreaterThan(LINE);
		place(s, middle, LINE + 28);
		put(s, CRAWLER, middle, LINE + 60, still);
		expect(helps(sim(s))).toEqual([expect.objectContaining({ dash: true, x: f(s).player.x })]);
		expect(helps(sim(s))[0]!.y).toBeLessThan(LINE);
	});
});

describe('up at the street', () => {
	test('every nest\'s behind a gate, near enough for growth to come down on', () => {
		for (const nest of ROOM.nests!.at!) expect(PART.arms.some((a) => nest.x > Math.min(a.x, a.to) + 8 && nest.x < Math.max(a.x, a.to) - 8 && apart(nest, { x: nest.x, y: LINE - PART.far }) < PART.aims - 10), `${nest.x}`).toBe(true);
	});
	test('she comes in to nests that are going, with the gates up', () => { const s = arrive(AT); expect([f(s).growth.filter((e) => e.nest).length, hereOf(s, 'splits').now.is]).toEqual([ROOM.nests!.from.length, 'up']); });
});

describe('gates that are in the wrong place', () => {
	const has = (more: Partial<Splits>, room = ROOM) => wrong(fightContent, { ...PART, ...more }, room).join();
	test('there\'s no way round them', () => expect(has({ arms: [{ x: 32, y: LINE, to: 270 }, { x: 508, y: LINE, to: 270 }] })).toMatch(/way round/));
	test('they\'re not in line', () => expect(has({ arms: [PART.arms[0]!, { ...PART.arms[1]!, y: LINE + 10 }] })).toMatch(/one row/));
	test('they\'re up against the wall', () => expect(has({ arms: [{ ...ARM, y: ROOM.top + 10 }] })).toMatch(/one row/));
	test('something\'s where one comes down', () => expect(has({}, { ...ROOM, things: [{ thing: 'road-heater', x: middle, y: LINE }] })).toMatch(/in the way/));
	test('she\'d walk through them, or couldn\'t duck under', () => expect(has({ thing: 'crossing-post' })).toMatch(/"over"/));
	test('are out on the line', () => expect(wrong(fightContent, PART, null).join()).toMatch(/in a room/));
});
