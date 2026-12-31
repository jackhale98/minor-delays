import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { aloft } from '../../src/rules/habits.ts';
import { helps, soon, worth, wrong } from '../../src/rules/parts.ts';
import { back, begins, NEAR, offers, PULLS, type Sinks, type Sunk } from '../../src/rules/parts/sinks.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened, Input } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, arrive, at, CRAWLER, hereOf, outAndBack, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'sinks'))!, PART = partOf(ROOM, 'sinks'), { heater: HEATER } = PART;
const AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === ID)!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room) => fitted(room, (left, top, right, bottom): Sinks => ({ ...PART, firm: [[left, (top + bottom) / 2, (left + right) / 2, bottom]], heater: { x: left + 6, y: top } })));

describe('the soft floor', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 0 }, RIGHT: Input = { x: 1, y: 0 };
	/** Somewhere that goes soft, clear of everything, and somewhere that doesn't. */
	const SOFT = { x: 250, y: 190 }, [left, top, right, bottom] = PART.firm[0]!, FIRM = { x: (left! + right!) / 2, y: (top! + bottom!) / 2 };
	/** In the busway, with nothing else about but a nest that's asleep in the corner, so it isn't cleared. */
	const alone = () => { const { s, here } = at('sinks'); f(s).growth = []; put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true }); place(s, SOFT.x, SOFT.y); Object.assign(s.run, { health: 100, full: 100 }); return { s, here }; };
	type There = ReturnType<typeof alone>;
	const pass = ({ s }: There, seconds: number, input: Input = STILL): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9 }); s.step(input); all.push(...f(s).happened); } return all; };
	/** Turns it on, and stands her on what's firm. */
	const heat = ({ s }: There, stands = FIRM) => { place(s, HEATER.x, HEATER.y + 14); s.press(); place(s, stands.x, stands.y); };

	test('she can turn it on from beside it or in front of it, and nowhere else', () => {
		const { s } = alone(), can = (dx: number, dy: number) => { place(s, HEATER.x + dx, HEATER.y + dy); return !!s.near; };
		expect([can(0, 14), can(NEAR.wide - 1, 14), can(NEAR.wide + 2, 14), can(0, NEAR.deep - 1), can(0, NEAR.deep + 2)]).toEqual([true, true, false, true, false]);
		place(s, HEATER.x, HEATER.y + 14);
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
	});
	test('it\'s soft for as long as it says, then it has to cool, and it says when it\'s hard', () => {
		const all = alone(), { s, here } = all;
		heat(all);
		const heard = pass(all, PART.heats - 0.1);
		expect([here.now.soft > 0, rang(heard, PART.sounds!.over!)]).toEqual([true, 0]);
		expect(rang(pass(all, 0.2), PART.sounds!.over!)).toBe(1);
		place(s, HEATER.x, HEATER.y + 14);
		expect([here.now.soft > 0, s.near]).toEqual([false, null]);
		pass(all, PART.cools);
		expect(s.near).toMatchObject({ does: 'press' });
	});
	test('growth goes in, does nothing and can\'t be hit, and comes out once it\'s been hard for long enough', () => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, 100, 180, still);
		heat(all);
		pass(all, PART.sinks - 0.1);
		expect(e.under).toBeFalsy();
		pass(all, 0.3);
		const was = { x: e.x, y: e.y };
		expect([e.under, aloft(sim(s), e)]).toEqual([true, true]);
		pass(all, PART.heats + PART.keeps - PART.sinks - 0.5);
		expect([e.under, e.x, e.y, s.run.health]).toEqual([true, was.x, was.y, 100]);
		pass(all, 0.6);
		expect(e.under).toBeUndefined();
		pass(all, 2);
		expect(apart(e, was)).toBeGreaterThan(4);
	});
	test('they don\'t all come out at once, and they do all come out', () => {
		const all = alone(), { s, here } = all, them = [60, 90, 230, 260, 300, 330, 450, 480].map((x) => put(s, CRAWLER, x, 180, still)), under = () => them.filter((e) => e.under).length;
		heat(all);
		pass(all, PART.heats);
		expect(under()).toBe(them.length);
		pass(all, PART.keeps + 0.1);
		expect(under()).toBeLessThan(them.length);
		expect(under()).toBeGreaterThan(0);
		pass(all, 2);
		expect([under(), here.now.in]).toEqual([0, []]);
	});
	test('whatever\'s light runs over the top, and so does whatever\'s on what\'s firm', () => {
		const all = alone(), { s } = all, small = put(s, CRAWLER, 100, 180, { ...still, health: PART.bears, full: PART.bears }), on = put(s, CRAWLER, FIRM.x, FIRM.y, { ...still, stun: 1e6 });
		heat(all, { x: 480, y: 130 });
		pass(all, PART.sinks + 0.3);
		expect([small.under, on.under]).toEqual([undefined, undefined]);
	});
	test('nothing comes out of a nest while it\'s soft, or gets spat, and it can still be hit', () => {
		const all = alone(), { s } = all, nest = put(s, 'nest', 420, 118, { ...still, nest: true, timer: 0.5, second: 0.5 }), out = () => f(s).growth.length + f(s).coming.length;
		heat(all);
		const were = out(), heard = pass(all, PART.heats - 0.5);
		expect([heard.filter((h) => h.type === 'spit').length, out(), nest.under, aloft(sim(s), nest)]).toEqual([0, were, undefined, false]);
		pass(all, 3);
		expect(out() + f(s).spits.length).toBeGreaterThan(were);
	});
	test('her boots go in while she stands there, then hold her, and walking gets her out in no time', () => {
		const all = alone(), { s, here } = all;
		heat(all, SOFT);
		pass(all, PART.holds - 0.2);
		// It shows before it holds.
		expect([here.now.held, here.now.boots > 0.7]).toEqual([null, true]);
		const heard = pass(all, 0.4);
		expect([!!here.now.held, rang(heard, PART.sounds!.comes!)]).toEqual([true, 1]);
		pass(all, PULLS - 0.1, RIGHT);
		expect(f(s).player.x).toBe(SOFT.x);
		pass(all, 0.4, RIGHT);
		expect(f(s).player.x).toBeGreaterThan(SOFT.x + 10);
	});
	test('a dash gets her out straight away', () => {
		const all = alone(), { s, here } = all;
		heat(all, SOFT);
		pass(all, PART.holds + 0.2);
		expect(here.now.held).not.toBeNull();
		pass(all, 1 / 60, { ...RIGHT, dash: true });
		pass(all, 0.1, RIGHT);
		expect([here.now.held, f(s).player.x > SOFT.x + 5]).toEqual([null, true]);
	});
	test('it never hurts her, or holds her while she keeps moving or stands on what\'s firm', () => {
		const all = alone(), { s, here } = all;
		heat(all);
		pass(all, 4);
		expect(here.now.boots).toBe(0);
		place(s, SOFT.x, SOFT.y);
		for (let i = 0; i < 12; i++) { pass(all, 0.4, { x: i % 2 ? 1 : -1, y: 0 }); expect(here.now.held).toBeNull(); }
		expect([s.run.health, soon(sim(s), SOFT)]).toEqual([100, []]);
	});
	test('once it\'s lit, the floor\'s hard, she\'s free and nobody\'s left in it', () => {
		const all = alone(), { s, here } = all, e = put(s, CRAWLER, 100, 180, still);
		heat(all, SOFT);
		pass(all, PART.holds + 0.2);
		expect([e.under, !!here.now.held]).toEqual([true, true]);
		light(s);
		pass(all, 0.1);
		expect([f(s).growth.some((g) => g.under), here.now.held, here.now.soft, here.now.in, offers(sim(s), here), helps(sim(s))]).toEqual([false, null, 0, [], null, []]);
	});
	test('going out and coming back in doesn\'t cool the heater, set the floor or let anybody out', () => {
		const all = alone(), { s } = all, now = () => hereOf(s, 'sinks').now, under = () => f(s).growth.filter((g) => g.under).length;
		put(s, CRAWLER, 100, 180, still);
		heat(all);
		pass(all, 2);
		const { soft } = now();
		outAndBack(s);
		pass(all, 1 / 60);
		expect([now().soft, now().in.length, under(), !!s.near]).toEqual([expect.closeTo(soft, 1), 1, 1, false]);
		pass(all, soft);
		expect([now().soft, now().in.length, under()]).toEqual([expect.any(Number), 1, 1]);
		expect(now().soft).toBeLessThanOrEqual(0);
		const { cools } = now();
		outAndBack(s);
		pass(all, 1 / 60);
		expect([now().cools, now().in.length, under()]).toEqual([expect.closeTo(cools, 1), 1, 1]);
		// She's never held by the boots as she comes in.
		expect([now().held, now().boots]).toEqual([null, 0]);
	});
	test('it carries on while she\'s away', () => {
		const { here } = alone(), was = (now: Partial<Sunk>, away: number) => back({ ...here, now: { ...begins(), ...now } }, away, new Map([[7, 70]])), { cools, keeps } = PART;
		expect(was({ soft: 5, in: [{ id: 7, left: keeps }] }, 2)).toMatchObject({ soft: 3, cools: 0, in: [{ id: 70, left: keeps }] });
		expect(was({ soft: 5, in: [{ id: 7, left: keeps }] }, 6)).toMatchObject({ soft: 0, cools: cools - 1, in: [{ id: 70, left: keeps - 1 }] });
		expect(was({ cools: 3, in: [{ id: 7, left: 2 }, { id: 8, left: 9 }] }, 1)).toMatchObject({ soft: 0, cools: 2, in: [{ id: 70, left: 1 }] });
		expect(was({ soft: 5, in: [{ id: 7, left: keeps }] }, 99)).toEqual(begins());
		expect(was({}, 5)).toEqual(begins());
	});
	test('she\'s told what it\'s for the first time she turns it on, and only then', () => {
		const { s } = alone();
		place(s, HEATER.x, HEATER.y + 14);
		s.press();
		s.step(STILL);
		expect(f(s).happened).toContainEqual(expect.objectContaining({ type: 'hint', of: 'sinks', says: PART.hint, once: true }));
	});
	test('a bot waits until there\'s a crowd', () => {
		const { s, here } = alone(), ready = () => [helps(sim(s)).length > 0, worth(sim(s), here)];
		for (const x of [100, 130]) put(s, CRAWLER, x, 180, still);
		expect(ready()).toEqual([false, false]);
		put(s, CRAWLER, 160, 180, still);
		expect(ready()).toEqual([true, true]);
	});
});

describe('up in the busway', () => {
	test('every nest stands on what goes soft, and the heater\'s in sight as she comes in on the smallest phone', () => {
		for (const { x, y } of ROOM.nests!.at!) expect(PART.firm.some(([l, t, r, b]) => x > l && x < r && y > t && y < b)).toBe(false);
		expect(HEATER.x - ROOM.start!.x).toBeLessThan(190);
	});
	test('she comes in to nests that are going, and it\'s ready', () => { const s = arrive(AT), here = hereOf(s, 'sinks'); expect([f(s).growth.filter((e) => e.nest).length, here.now.soft, here.now.cools]).toEqual([ROOM.nests!.from.length, 0, 0]); });
});

describe('one that\'s in the wrong place', () => {
	test('is out on the line', () => expect(wrong(fightContent, PART, null).join()).toMatch(/in a room/));
	test('has its heater out of reach', () => expect(wrong(fightContent, { ...PART, heater: { x: 4, y: 110 } }, ROOM).join()).toMatch(/get to/));
	test('has something firm that isn\'t floor', () => expect(wrong(fightContent, { ...PART, firm: [[10, 10, 40, 40]] }, ROOM).join()).toMatch(/all of it's floor/));
	test('has her by the boots too soon', () => expect(wrong(fightContent, { ...PART, holds: 0.4 }, ROOM).join()).toMatch(/can't stand/));
});
