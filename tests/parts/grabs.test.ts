import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { type Grabs, mark, off, REELS, SETTLES, whose } from '../../src/rules/parts/grabs.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { TILT } from '../../src/rules/surroundings.ts';
import { did, f, light, put, run } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, at, CRAWLER, type Here, partOf, place, rang } from './there.ts';

const WONDERLAND = fightContent.beyond['place-wondl']!, ROOM = fightContent.rooms[WONDERLAND.in]!, PART = partOf(ROOM, 'grabs');
const { shows: _, ...REST } = PART;
/** One as big as there's room for up to half its real size, that reaches as far as she can get out of in time. */
everywhere((room) => fitted(room, (left, top, right, bottom): Grabs => { const size = Math.min(24, (right - left) / 2, (bottom - top) / 2 * TILT); return { ...REST, at: [Math.round((left + right) / 2), Math.round((top + bottom) / 2)], size, reach: size * 2.6 }; }));

describe('a carousel', () => {
	const [X, Y] = PART.at;
	/** In its room with only the nests, which do nothing, and with nothing coming up by itself. */
	const alone = () => { const all = at('grabs'); all.here.now.fresh = false; f(all.s).growth = f(all.s).growth.filter((e) => e.nest); for (const e of f(all.s).growth) Object.assign(e, { health: 1e6, second: 1e6, timer: 1e6 }); all.s.run.health = all.s.run.full = 100; return all; };
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	/** This far off from its middle, to one side. */
	const spot = (far: number, side = -1) => ({ x: X + far * side, y: Y });
	/** Growth that stands where it's put. */
	const still = (s: Shift, far: number, side = 1): Growth => { const { x, y } = spot(far, side); return put(s, CRAWLER, x, y, { stun: 1e3, health: 1e3, full: 1e3 }); };
	/** Up to when it takes somebody, and a bit past that. */
	const goes = ({ s, here }: { s: Shift; here: Here<'grabs'> }, past = 0.05) => run(s, here.now.left + past);

	test('it takes her if she\'s the nearest, and throws her off again', () => {
		const all = alone(), { s } = all, { x, y } = spot(PART.size + 20);
		place(s, x, y);
		const got = goes(all);
		expect([s.run.health, rang(got, PART.sounds!.comes!)]).toEqual([99, 1]);
		run(s, 0.4);
		expect(off(PART, f(s).player)).toBeGreaterThan(PART.size + 20);
		expect(s.run.log.hurtBy).toEqual({ [PART.thing]: 1 });
	});
	test('it takes growth instead if that\'s nearer, and she\'s left alone', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.size + 40), e = still(s, PART.size + 20);
		place(s, x, y);
		goes(all);
		expect(s.run.health).toBe(100);
		expect(here.now.aboard.map((o) => o.id)).toEqual([e.id]);
	});
	test('and nobody it can\'t reach', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.reach + 6);
		place(s, x, y);
		still(s, PART.reach + 6);
		expect(rang(goes(all), PART.sounds!.comes!)).toBe(0);
		expect([s.run.health, here.now.aboard]).toEqual([100, []]);
	});
	test('it hurts her when it was said to, wherever she stands, and never where it wasn\'t', () => {
		for (let far = PART.size + 8; far < PART.reach + 40; far += 11) for (const growth of [null, PART.size + 30]) {
			const all = alone(), { s, here } = all, { x, y } = spot(far);
			if (growth) still(s, growth);
			place(s, x, y);
			const says = soon(sim(s), { x, y }).map((t) => t.left)[0] ?? Infinity;
			expect(says < Infinity, `${far}, ${growth}`).toBe(far < PART.reach && (!growth || far < growth));
			if (says < Infinity) expect(says).toBeCloseTo(here.now.left);
			goes(all);
			expect(s.run.health, `${far}, ${growth}`).toBe(says < Infinity ? 99 : 100);
		}
	});
	test('she can walk out of its reach once it starts to wind up', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.size + 10);
		run(s, here.now.left - PART.winds);
		place(s, x, y);
		run(s, (PART.reach - PART.size) / SPEED.walk + 0.1, () => ({ x: -1, y: 0 }));
		expect(here.now.left).toBeGreaterThan(0.3);
		goes(all);
		expect(s.run.health).toBe(100);
	});
	test('or dash as it goes', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.size + 30);
		place(s, x, y);
		run(s, here.now.left - 0.06);
		run(s, 0.12, (t) => ({ x: 0, y: 1, dash: t === 0 }));
		expect(s.run.health).toBe(100);
	});
	test('it\'s settled on somebody before it goes, so nothing changes at the last moment', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.size + 40), e = still(s, PART.size + 20);
		place(s, x, y);
		run(s, here.now.left - SETTLES + 0.05);
		expect(here.now.picked).toEqual([e.id]);
		// It was going to be that one, and now there isn't one. She's still not the one it takes.
		f(s).growth = f(s).growth.filter((o) => o !== e);
		goes(all);
		expect(s.run.health).toBe(100);
	});
	test('growth gets a ride, and it can\'t bite from there', () => {
		const all = alone(), { s, here } = all, e = still(s, PART.size + 20), { x, y } = spot(PART.size + 40);
		e.stun = 0;
		place(s, x, y);
		run(s, here.now.left - SETTLES + 0.05);
		e.stun = 1e3;
		goes(all, REELS + 0.05);
		expect(off(PART, e)).toBeLessThan(PART.size);
		const was = { x: e.x, y: e.y };
		place(s, e.x + 3, e.y);
		run(s, 0.3);
		expect(apart(was, e)).toBeGreaterThan(4);
		expect(s.run.health).toBe(100);
	});
	/** Somewhere on the floor this far from there, on whichever side there's room, and not on the ride. */
	const beside = (s: Shift, at: { x: number; y: number }, far: number) => Array.from({ length: 24 }, (_, i) => ({ x: at.x + Math.cos(i * Math.PI / 12) * far, y: at.y + Math.sin(i * Math.PI / 12) * far / TILT })).find((o) => o.x > 14 && o.x < f(s).width - 14 && o.y > f(s).top + 14 && o.y < f(s).bottom - 6 && off(PART, o) > PART.size + 14)!;
	/** Up to when the first of them goes, with her where she's put, and a moment past it. */
	const slings = (all: { s: Shift; here: Here<'grabs'> }) => { goes(all); return run(all.s, all.here.now.aboard[0]!.stays - all.here.now.aboard[0]!.on + 0.03); };
	const NESTS = ROOM.nests!.at!;
	test.each(NESTS.map((_, i) => [i]))('by nest %i she can have it slung there, from anywhere round it, and it always gets there', (i) => {
		for (let seat = 0; seat < 1; seat += 0.125) {
			const all = alone(), { s, here } = all, nest = f(s).growth.filter((e) => e.nest)[i]!, e = still(s, PART.size + 14), by = beside(s, nest, PART.aims - 4);
			e.health = PART.damage;
			place(s, 20, f(s).bottom - 6);
			goes(all, 0.02);
			here.now.aboard[0]!.seat = seat;
			place(s, by.x, by.y);
			expect(mark(sim(s), here)).toEqual({ x: nest.x, y: nest.y });
			// Only what's thrown counts, so she isn't shooting.
			const was = () => 1e6 - nest.health, got = run(s, PART.rides + PART.flings + 0.05, () => ({ x: 0, y: 0 })), slam = got.find((h) => h.type === 'slam');
			expect(slam, `from ${seat}`).toMatchObject({ on: nest.id });
			expect(was(), `from ${seat}`).toBeGreaterThanOrEqual(PART.harm);
			expect([rang(got, PART.sounds!.over!), here.now.aboard, e.health <= 0]).toEqual([1, [], true]);
			// Close enough to aim it isn't too close to be there when it lands.
			expect(s.run.health).toBe(100);
		}
	});
	test('away from the nests it comes down on her, where she was when the first of them went', () => {
		const all = alone(), { s, here } = all, e = still(s, PART.size + 20), { x, y } = spot(PART.reach + 20, 1);
		for (const n of f(s).growth.filter((o) => o.nest)) Object.assign(n, { x: 20, y: f(s).bottom - 6 });
		place(s, x, y);
		slings(all);
		expect(here.now.mark).toEqual({ x, y });
		expect(soon(sim(s), { x, y })[0]!.left).toBeLessThan(PART.flings);
		run(s, PART.flings);
		expect([s.run.health, s.run.log.hurtBy]).toEqual([99, { [PART.thing]: 1 }]);
		expect(apart(e, { x, y })).toBeLessThan(PART.lands);
	});
	test('and she can walk out from under it', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.reach + 20, 1);
		still(s, PART.size + 20);
		for (const n of f(s).growth.filter((o) => o.nest)) Object.assign(n, { x: 20, y: f(s).bottom - 6 });
		place(s, x, y);
		slings(all);
		// She takes a quarter of a second to see it.
		run(s, 0.25);
		run(s, PART.flings, () => ({ x: 1, y: 0 }));
		expect(s.run.health).toBe(100);
		expect(here.now.mark).toBe(null);
	});
	test('the first time it\'s a nest, however far off she is', () => {
		const { s, here } = at('grabs'), p = f(s).player, [nest] = f(s).growth.filter((e) => e.nest).sort((a, b) => apart(a, p) - apart(b, p));
		expect(apart(nest!, p)).toBeGreaterThan(PART.aims);
		s.run.health = s.run.full = 100;
		const got = run(s, PART.first + PART.rides + PART.flings + 0.5, () => ({ x: 0, y: 0 }));
		expect(got.some((h) => h.type === 'slam' && h.on === nest!.id)).toBe(true);
		expect([s.run.log.hurtBy[PART.thing], here.now.fresh]).toEqual([undefined, false]);
	});
	test('one that\'s in the air when everything stops hangs there', () => {
		const all = alone(), { s } = all, e = still(s, PART.size + 20), { x, y } = spot(PART.reach + 20, 1);
		place(s, x, y);
		slings(all);
		f(s).froze = f(s).time + 5;
		const was = { x: e.x, y: e.y }, { on } = e.flung!.over!;
		run(s, 3);
		expect([{ x: e.x, y: e.y }, e.flung!.over!.on]).toEqual([was, on]);
	});
	test('no more of them at once than there are places, and one after another', () => {
		const all = alone(), { s, here } = all, many = PART.takes + 2;
		for (let i = 0; i < many; i++) still(s, PART.size + 14 + i * 9);
		place(s, 20, f(s).bottom - 10);
		expect(whose(sim(s), here)).toHaveLength(PART.takes);
		goes(all, 0.1);
		expect(here.now.aboard).toHaveLength(PART.takes);
		const left = [0, 1, 2].map(() => { run(s, here.now.aboard.length ? Math.max(0.02, here.now.aboard[0]!.stays - here.now.aboard[0]!.on + 0.02) : 0.1); return here.now.aboard.length; });
		expect(left).toEqual([PART.takes - 1, PART.takes - 2, PART.takes - 3]);
	});
	test('it never takes a nest, or anything asleep', () => {
		const all = alone(), { s, here } = all;
		still(s, PART.size + 20).asleep = true;
		place(s, 20, f(s).bottom - 10);
		expect(f(s).growth.some((e) => e.nest && off(PART, e) < PART.reach)).toBe(true);
		goes(all);
		expect(here.now.aboard).toEqual([]);
	});
	test('she sees what it does as she comes in, without being in its reach', () => {
		const { s, here } = at('grabs');
		expect(off(PART, f(s).player)).toBeGreaterThan(PART.reach);
		const got = run(s, PART.first + 0.1);
		expect(did(got, 'spawn')).toBeGreaterThan(0);
		expect(here.now.aboard.length).toBeGreaterThan(0);
	});
	test('with everything stopped it waits', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.size + 20);
		place(s, x, y);
		run(s, 0.5);
		f(s).froze = f(s).time + 5;
		const { left, round } = here.now;
		run(s, 4);
		expect([here.now.left, here.now.round, s.run.health]).toEqual([left, round, 100]);
	});
	test('once the lights are on it only goes round', () => {
		const { s, here } = alone(), { x, y } = spot(PART.size + 20);
		light(s);
		place(s, x, y);
		const { round } = here.now, got = run(s, 12);
		expect([rang(got, PART.sounds!.warns!), rang(got, PART.sounds!.comes!), s.run.health]).toEqual([0, 0, 100]);
		expect(here.now.round).not.toBe(round);
		expect(soon(sim(s), { x, y })).toEqual([]);
	});
	test('somebody who uses it is told to stand farther off than the growth', () => {
		const { s, here } = alone(), { x, y } = spot(PART.size + 14);
		still(s, PART.size + 24);
		place(s, x, y);
		expect(helps(sim(s))).toEqual([]);
		run(s, here.now.left - PART.winds + 0.1);
		place(s, x, y);
		const [to] = helps(sim(s));
		expect(off(PART, to!)).toBeGreaterThan(PART.size + 24);
		expect(to!.x).toBeLessThan(x);
	});
	test('and then by the nearest nest, but not where they\'ll come down', () => {
		const all = alone(), { s, here } = all, { x, y } = spot(PART.reach + 20), [nest] = f(s).growth.filter((e) => e.nest).sort((a, b) => apart(a, { x, y }) - apart(b, { x, y }));
		still(s, PART.size + 20);
		place(s, 20, f(s).bottom - 6);
		goes(all);
		expect(here.now.aboard).toHaveLength(1);
		place(s, x, y);
		const [to] = helps(sim(s));
		place(s, to!.x, to!.y);
		expect(mark(sim(s), here)).toEqual({ x: nest!.x, y: nest!.y });
		expect(Math.hypot(to!.x - nest!.x, (to!.y - nest!.y) * TILT)).toBeGreaterThan(PART.lands);
	});
	test('its file can\'t put it anywhere it wouldn\'t work', () => {
		const says = (change: Partial<Grabs>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join(' ');
		expect(says({})).toBe('');
		expect(says({}, null)).toMatch(/goes in a room/);
		expect(says({ at: [20, Y] })).toMatch(/fit on the floor/);
		expect(says({ at: [ROOM.nests!.at![0]!.x, 128] })).toMatch(/a nest is on it/);
		expect(says({ reach: 400, winds: 9, first: 10, every: 20 })).toMatch(/nowhere in the room/);
		expect(says({ winds: 1 })).toMatch(/walk out of its reach/);
		expect(says({ every: 2 })).toMatch(/before it's finished/);
		expect(says({ flings: 0.4 })).toMatch(/out from under/);
		expect(says({ aims: PART.lands + 4 })).toMatch(/without standing under it/);
		expect(says({ shows: [[20, Y]] })).toMatch(/can't take what comes up/);
	});
});
