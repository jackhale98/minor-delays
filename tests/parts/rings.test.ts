import { describe, expect, test } from 'vitest';
import { Bot, buttons } from '../../src/bots/bot.ts';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { hit } from '../../src/rules/hits.ts';
import { aims, GOOD, hum, manyOf, off, pipeAt, quiet, type Rings, sounding, spread, SWING, tame, worth, wrong } from '../../src/rules/parts/rings.ts';
import { helps, offered, tame as tamed } from '../../src/rules/parts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const rooms = Object.values(fightContent.rooms).filter((r) => r.does?.some((p) => p.do === 'rings')), ROOM = rooms.find((r) => r.nests)!, PART = partOf(ROOM, 'rings'), [LEVER] = PART.levers, AT = ROOM.at!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room): Rings => ({ ...PART, from: 20, to: Math.min(room.width - 20, 260), levers: [{ x: 40, y: room.top + 30 }] }));

const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 1e6 };
/** At the first lever, with nobody about but one nest, over by the far end of the pipes, and nobody on the way over. */
function alone() {
	const s = arrive(AT), here = hereOf(s, 'rings');
	Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 });
	const nest = put(s, 'nest', PART.to + 90, ROOM.top + 20, { ...still, nest: true });
	here.now.wait = 1e6;
	place(s, LEVER!.x, LEVER!.y + 12);
	Object.assign(s.run, { health: 100, full: 100, powers: {} });
	return { s, here, nest };
}
type There = ReturnType<typeof alone>;
/** So many seconds of standing there without shooting. */
const wait = ({ s }: There, seconds: number): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; };
/** Until the lever's this long past her end. */
const until = (all: There, at: number): void => { for (let i = 0; i < 600 && Math.abs(all.here.now.at - at) > STEP; i++) wait(all, STEP); };
/** It's heard in the step after. */
const push = (all: There): Happened[] => { all.s.press(); return wait(all, STEP); };
/** Everything this nest is hit for, as a share of 10. */
const hurts = ({ s }: There, e: Growth): number => { const was = e.health; hit(sim(s), e, 10); return (was - e.health) / 10; };
/** A lot of them, over where she's standing, with the pipes going or not. */
function crossing(x: number, loud: boolean) { const all = alone(); place(all.s, x, ROOM.top + 60); Object.assign(all.here.now, { wait: PART.warns, swing: loud ? 1 : 0 }); return all; }

describe('the lever', () => {
	test('the first push starts them off, and isn\'t enough to ring anything', () => {
		const all = alone();
		expect(offered(sim(all.s))?.button).toBe(PART.button);
		expect(rang(push(all), PART.sounds!.over!)).toBe(1);
		expect([all.here.now.swing, sounding(all.here)]).toEqual([expect.closeTo(SWING.first, 2), false]);
	});
	test('a push each time it gets to her end has them all ringing before long, and a few more have them going as far as they go', () => {
		const all = alone();
		push(all);
		let swings = 0;
		while (!sounding(all.here) && swings < 9) { until(all, PART.period - 0.1); push(all); swings++; wait(all, 0.3); }
		expect(swings).toBeLessThanOrEqual(2);
		for (let i = 0; i < 4; i++) { until(all, PART.period - 0.1); push(all); wait(all, 0.3); }
		expect(all.here.now.swing).toBeGreaterThan(0.95);
	});
	test('one at the wrong time knocks, and takes some of it away but not all', () => {
		const all = alone();
		all.here.now.swing = 0.9;
		until(all, PART.period / 2 + 0.1);
		const was = all.here.now.swing, heard = push(all);
		expect([rang(heard, PART.sounds!.knocks!), rang(heard, PART.sounds!.over!), all.here.now.last!.good]).toEqual([1, 0, false]);
		expect(all.here.now.swing).toBeCloseTo(was - SWING.bad);
		expect(sounding(all.here)).toBe(true);
	});
	test('it\'s only the first one in each swing that counts', () => {
		const all = alone();
		push(all);
		until(all, PART.period - 0.1);
		push(all);
		const { swing } = all.here.now;
		wait(all, 0.05);
		expect(rang(push(all), PART.sounds!.knocks!)).toBe(0);
		expect(all.here.now.swing).toBeLessThanOrEqual(swing);
	});
	test('pushing it over and over never gets them going', () => {
		const all = alone();
		for (let t = 0; t < 20; t += 0.15) { push(all); wait(all, 0.15); expect(sounding(all.here)).toBe(false); }
	});
	test('left alone they ring for a good while, and then hang still', () => {
		const all = alone();
		all.here.now.swing = 1;
		wait(all, 10);
		expect(sounding(all.here)).toBe(true);
		wait(all, 20);
		expect(all.here.now.swing).toBe(0);
	});
	test('the button\'s filled in when it\'s time to push and only an outline the rest of the swing, and a push is good whenever it\'s filled', () => {
		const all = alone(), { s, here } = all, looks = () => quiet(sim(s), here);
		expect(looks()).toBe(false);
		push(all);
		for (let t = 0; t < PART.period * 3; t += STEP) { wait(all, STEP); expect(looks()).toBe(here.now.pushed || off(here) > GOOD); }
	});
	test('there\'s no reaching it from across the room', () => { const all = alone(); place(all.s, LEVER!.x + 60, LEVER!.y + 12); expect(offered(sim(all.s))).toBeUndefined(); });
});

describe('whoever comes over the track', () => {
	test('they come across from wherever she was just before, with a warning', () => {
		const all = crossing(200, false), { s, here } = all;
		expect(rang(wait(all, 0.2), PART.sounds!.warns!)).toBe(1);
		place(s, 240, ROOM.top + 60);
		wait(all, PART.warns - 0.6);
		expect(here.now.lane).toBe(240);
		wait(all, 0.5);
		const over = f(s).growth.filter((e) => !e.nest);
		expect(over.length).toBe(PART.crowd);
		for (const e of over) expect(Math.abs(e.x - 240)).toBeLessThan(40);
	});
	test('with the hammers still nobody hums', () => { const all = crossing(200, false); wait(all, PART.warns + 0.2); expect(all.here.now.hums).toEqual([]); });
	test('with them going each one hums with the pipe it came by, and it makes that pipe\'s note', () => {
		const all = crossing(200, true), heard = wait(all, PART.warns + 0.1), { hums, rang: pipes } = all.here.now;
		expect(hums.length).toBe(PART.crowd);
		for (const { pipe } of hums) { expect(pipes[pipe]).toBeLessThan(0.3); expect(rang(heard, PART.notes[pipe]!)).toBeGreaterThan(0); }
		expect(hums.map((h) => h.pipe)).toEqual(spread(200, PART.crowd).map((x) => pipeAt(PART, x)));
	});
	test('it wears them out, there\'s no harm in touching one, and she leaves it to it unless it\'s right there', () => {
		const all = crossing(200, true), { s, here } = all;
		wait(all, PART.warns + 0.1);
		const e = f(s).growth.find((g) => hum(here, g) && !g.nest)!;
		expect([tame(here, e), tamed(sim(s), e)]).toEqual([true, true]);
		Object.assign(e, { x: f(s).player.x + 80, y: f(s).player.y });
		expect(aims(sim(s), here, e)).toBe(-1);
		Object.assign(e, { x: f(s).player.x + 20 });
		expect(aims(sim(s), here, e)).toBe(0);
		Object.assign(e, { stun: 9, health: 50 });
		wait(all, 1);
		expect(50 - e.health).toBeCloseTo(PART.hurts, 0);
	});
	test('there are more of them each time', () => {
		const { here } = alone(), many = [0, PART.grows, PART.grows * 2].map((turn) => { here.now.turn = turn; return manyOf(here); });
		expect(many).toEqual([PART.crowd, PART.crowd + 1, PART.crowd + 2]);
	});
});

describe('a nest', () => {
	/** One of them brushes against it, humming. */
	const brushed = () => { const all = alone(), { s, here, nest } = all, e = put(s, CRAWLER, nest.x + 14, nest.y, still); here.now.hums.push({ id: e.id, left: PART.hums, pipe: 2, gave: [] }); return { all, e, nest, heard: wait(all, STEP) }; };
	test('with its door shut it only feels some of a hit', () => { const all = alone(); expect(hurts(all, all.nest)).toBeCloseTo(PART.shut); });
	test('one that hums brushing against it rings it, once, and then hits count for more', () => {
		const { all, e, nest, heard } = brushed();
		expect([rang(heard, PART.notes[2]!), hum(all.here, nest)?.pipe, still.health - nest.health]).toEqual([1, 2, PART.nests]);
		expect(hurts(all, nest)).toBeCloseTo(PART.times);
		const { health } = nest;
		Object.assign(e, { health: 200 });
		wait(all, 0.5);
		expect(nest.health).toBe(health);
	});
	test('its door flies open the first time, and not again while it hums', () => {
		const { all, nest, heard } = brushed(), flies = (h: Happened[]) => h.filter((w) => w.type === 'slam' && w.on === nest.id).length;
		expect([flies(heard), rang(heard, PART.sounds!.opens!)]).toEqual([1, 1]);
		const again = put(all.s, CRAWLER, nest.x - 14, nest.y, still);
		all.here.now.hums.push({ id: again.id, left: PART.hums, pipe: 4, gave: [] });
		expect([flies(wait(all, STEP)), hum(all.here, nest)!.pipe]).toEqual([0, 4]);
	});
	test('a hit on one that hums says it counted for more, so it can look it', () => {
		const { all, nest } = brushed(), said = () => { f(all.s).happened = []; hurts(all, nest); return f(all.s).happened.find((h) => h.type === 'hit')!; };
		expect(said()).toMatchObject({ weak: true });
		all.here.now.hums = [];
		expect(said()).toMatchObject({ hard: true });
	});
	test('it stops in time, and lets nothing out until a bit after', () => {
		const { all, nest } = brushed();
		Object.assign(nest, { timer: 0.1, second: 0.1, stun: 0 });
		f(all.s).growth = [nest];
		wait(all, PART.holds - 0.1);
		expect([!!hum(all.here, nest), f(all.s).growth.length, f(all.s).spits.length]).toEqual([true, 1, 0]);
		wait(all, 0.3);
		expect([!!hum(all.here, nest), nest.timer > PART.quiets - 0.5]).toEqual([false, true]);
	});
	test('one that hums doesn\'t set off another beside it', () => {
		const { all, nest } = brushed(), other = put(all.s, 'nest', nest.x + 20, nest.y, { ...still, nest: true });
		f(all.s).growth = [nest, other];
		wait(all, 1);
		expect(hum(all.here, other)).toBeUndefined();
	});
});

describe('a bot', () => {
	test('goes to a lever until they\'re going well, and then has a nest between her and where they come over', () => {
		const all = alone(), { s, here, nest } = all;
		expect(PART.levers.map((l) => l.x)).toContain(helps(sim(s))[0]!.x);
		here.now.swing = 1;
		place(s, 200, ROOM.top + 60);
		const [to] = helps(sim(s));
		expect(to!.x).toBeGreaterThan(nest.x);
		expect(to!.y).toBeGreaterThanOrEqual(nest.y);
	});
	test('only pushes when it\'s time, and gets them going', () => {
		const all = alone(), { s, here } = all, bot = new Bot(3, 1, true);
		for (let t = 0; t < 12; t += STEP) { const act = bot.input(s); buttons(s, bot); s.step(act); if (here.now.last) expect(here.now.last.good).toBe(true); }
		expect(here.now.swing).toBeGreaterThan(0.6);
	});
	test('leaves it alone once it\'s lit', () => { const all = alone(); light(all.s); expect(helps(sim(all.s))).toEqual([]); });
});

describe('once it\'s lit', () => {
	const lit = rooms.find((r) => r !== ROOM)!;
	test('the pipes are where they were, to play with', () => expect({ ...partOf(lit, 'rings') }).toEqual(PART));
	test('nobody hums and nobody comes over', () => {
		const all = alone(), { s, here } = all;
		Object.assign(here.now, { swing: 1, wait: 0.1, hums: [{ id: all.nest.id, left: 2, pipe: 0, gave: [] }] });
		light(s);
		wait(all, 1);
		expect([here.now.hums, here.now.lane, f(s).growth.filter((e) => !e.nest)]).toEqual([[], null, []]);
		expect(worth(sim(s), here) || !!offered(sim(s))).toBe(true);
	});
	test('once they\'re hit they all ring, half of them each way, and hanging still they don\'t', () => {
		const { s, nest } = alone(), notes = (h: Happened[]) => PART.notes.map((n) => rang(h, n));
		light(s);
		wait({ s, nest, here: hereOf(s, 'rings') }, 1);
		const here = hereOf(s, 'rings'), all = { s, nest, here };
		expect(notes(wait(all, PART.period)).every((n) => n === 0)).toBe(true);
		Object.assign(here.now, { swing: 1, at: PART.period / 2 - 0.05 });
		expect(notes(wait(all, 0.6))).toEqual(PART.notes.map((_, i) => (i % 2 ? 0 : 1)));
		until(all, PART.period - 0.05);
		expect(notes(wait(all, 0.6))).toEqual(PART.notes.map((_, i) => (i % 2 ? 1 : 0)));
	});
	test('the chimes can be taken from as far off as most things', () => expect(lit.uses!.find((u) => u.does === 'take')!.reach).toBe(18));
});

describe('on the platform', () => {
	test('there\'s a lever by each end of the pipes, and a nest out past each end', () => {
		const xs = ROOM.nests!.at!.map((n) => n.x);
		expect([Math.min(...PART.levers.map((l) => l.x)) < PART.from, Math.max(...PART.levers.map((l) => l.x)) > PART.to]).toEqual([true, true]);
		expect([Math.min(...xs) < PART.from, Math.max(...xs) > PART.to]).toEqual([true, true]);
	});
	test('there\'s a note for every pipe', () => expect(PART.notes.length).toBe(PART.many));
});

describe('pipes that are in the wrong place', () => {
	test('there\'s no room for them', () => expect(wrong(fightContent, { ...PART, to: ROOM.width + 40 }, ROOM).join()).toMatch(/don't fit/));
	test('there\'s no getting to a lever', () => expect(wrong(fightContent, { ...PART, levers: [{ x: 5, y: ROOM.top + 20 }] }, ROOM).join()).toMatch(/no getting to/));
	test('nobody\'s heard of who comes over', () => expect(wrong(fightContent, { ...PART, joins: [{ enemy: 'nobody', share: 1 }] }, ROOM).join()).toMatch(/nobody/));
	test('they\'re out on the line', () => expect(wrong(fightContent, PART, null).join()).toMatch(/in a room/));
});
