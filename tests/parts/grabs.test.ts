import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED } from '../../src/rules/fight.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { type Grabs, off, REELS, SETTLES, whose } from '../../src/rules/parts/grabs.ts';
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
	test('then it\'s slung into the nearest nest', () => {
		const all = alone(), { s, here } = all, nests = f(s).growth.filter((e) => e.nest), e = still(s, PART.size + 20);
		e.health = PART.damage;
		place(s, 20, f(s).bottom - 10);
		const got = goes(all, PART.rides + 1);
		expect([rang(got, PART.sounds!.over!), did(got, 'slam')]).toEqual([1, 1]);
		expect(here.now.aboard).toEqual([]);
		// She's shooting at the one by her, so it's only the one it's near that counts.
		const [near] = nests.sort((a, b) => apart(a, { x: X + PART.size, y: Y }) - apart(b, { x: X + PART.size, y: Y }));
		expect(1e6 - near!.health).toBeCloseTo(PART.harm, 3);
		expect(e.health).toBeLessThanOrEqual(0);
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
	test('its file can\'t put it anywhere it wouldn\'t work', () => {
		const says = (change: Partial<Grabs>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join(' ');
		expect(says({})).toBe('');
		expect(says({}, null)).toMatch(/goes in a room/);
		expect(says({ at: [20, Y] })).toMatch(/fit on the floor/);
		expect(says({ at: [ROOM.nests!.at![0]!.x, 128] })).toMatch(/a nest is on it/);
		expect(says({ reach: 400, winds: 9, first: 10, every: 20 })).toMatch(/nowhere in the room/);
		expect(says({ winds: 1 })).toMatch(/walk out of its reach/);
		expect(says({ every: 2 })).toMatch(/before it's finished/);
		expect(says({ shows: [[20, Y]] })).toMatch(/can't take what comes up/);
	});
});
