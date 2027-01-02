import { describe, expect, test } from 'vitest';
import { Bot } from '../../src/bots/bot.ts';
import { art } from '../../src/art/index.ts';
import { fightContent } from '../../src/content/index.ts';
import { camera, middle } from '../../src/drawing/view.ts';
import { STEP } from '../../src/rules/fight.ts';
import { hit, nearest } from '../../src/rules/hits.ts';
import { aimed, helps } from '../../src/rules/parts.ts';
import { along, behind, long, misses, onTo, type Rounds, spot, wayAt, walks, wrong } from '../../src/rules/parts/rounds.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened } from '../../src/rules/state.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'rounds'))!, PART = partOf(ROOM, 'rounds'), AT = Object.entries(fightContent.beyond).find(([, b]) => b.in === ID)![0];
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), still = { health: 200, full: 200, timer: 1e6, second: 1e6 };
everywhere((room): Rounds => fitted(room, (left, top, right, bottom) => ({ ...PART, around: [left, top, right, bottom], draft: undefined })));

/** In the passages with only so many nests on their carts, and nobody else. */
function rolling(many = 3) {
	const s = arrive(AT), here = hereOf(s, 'rounds');
	Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest).slice(0, many), coming: [], nextWave: 1e6 });
	for (const e of f(s).growth) Object.assign(e, still);
	here.now.at = {};
	Object.assign(s.run, { health: 1e3, full: 1e3, powers: {} });
	const all = { s, here, nests: f(s).growth };
	wait(all, STEP);
	return all;
}
type There = ReturnType<typeof rolling>;
function wait({ s }: Pick<There, 's'>, seconds: number): Happened[] { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; }
/** So far on from a nest, or behind it if that's less than nothing. */
const off = ({ s, here }: There, e: Growth, far: number): void => { const { x, y } = spot(PART, along(PART, e) + far); place(s, x, y); here.now.her = along(PART, { x, y }); };
/** What gets through of a hit of 10, as a share of it, and what's said of it. */
function hurts({ s }: There, e: Growth) { const was = e.health; f(s).happened.length = 0; hit(sim(s), e, 10); return { got: (was - e.health) / 10, said: [...f(s).happened] }; }

describe('the way round', () => {
	test('is a loop, and how far round somewhere is comes back as the same place', () => {
		for (let u = 0; u < long(PART); u += 7) expect(onTo(PART, along(PART, spot(PART, u)), u) % long(PART), `${u}`).toBeCloseTo(0, 5);
		expect(['right', 'down', 'left', 'up']).toEqual([1, PART.around[2]! - PART.around[0]! + 5, long(PART) / 2 + 5, long(PART) - 5].map((u) => wayAt(PART, u)));
	});
	test('has to be on the floor, and the right way round', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
		const [l, t, r, b] = PART.around as [number, number, number, number];
		expect(wrong(fightContent, { ...PART, around: [r, t, l, b] }, ROOM)).toHaveLength(1);
		expect(wrong(fightContent, { ...PART, around: [l, t, ROOM.width + 9, b] }, ROOM)).toHaveLength(1);
	});
});

describe('the carts', () => {
	test('roll round by themselves, as far apart as they were, and never stop', () => {
		const all = rolling(), from = all.nests.map((e) => along(PART, e));
		wait(all, 6);
		for (const [i, e] of all.nests.entries()) expect(onTo(PART, from[i]!, along(PART, e))).toBeCloseTo(6 * PART.pace, 0);
		expect(onTo(PART, along(PART, all.nests[1]!), along(PART, all.nests[0]!))).toBeCloseTo(PART.apart, 3);
	});
	test('go faster for each one that\'s gone', () => {
		const all = rolling(), [first] = all.nests, gone = f(all.s);
		gone.growth = [first!];
		const from = along(PART, first!);
		wait(all, 2);
		expect(onTo(PART, from, along(PART, first!))).toBeCloseTo(2 * PART.pace * (1 + 2 * PART.lighter), 0);
	});
	test('squeak as they turn a corner', () => {
		const all = rolling(1);
		expect(rang(wait(all, long(PART) / PART.pace), PART.sounds!.comes!)).toBe(4);
	});
	test('start out of her reach, with somebody\'s back to her', () => {
		const s = arrive(AT), here = hereOf(s, 'rounds');
		s.step(STILL);
		const nests = f(s).growth.filter((e) => e.nest);
		expect(nests).toHaveLength(ROOM.nests!.from.length);
		for (const e of nests) expect(Math.hypot(e.x - f(s).player.x, e.y - f(s).player.y)).toBeGreaterThan(100);
		expect(nests.some((e) => behind(here, e))).toBe(true);
	});
});

describe('front and back', () => {
	test('most of a hit from in front glances off, with a spark and nothing white, and all of one from behind goes in', () => {
		const all = rolling(1), [e] = all.nests as [Growth];
		off(all, e, 60);
		const front = hurts(all, e);
		expect(front.got).toBeCloseTo(PART.front);
		expect(front.said.filter((h) => h.type === 'block')).toHaveLength(1);
		expect(front.said.find((h) => h.type === 'hit')).toMatchObject({ hard: true });
		off(all, e, -60);
		const back = hurts(all, e);
		expect(back.got).toBe(1);
		expect(back.said.filter((h) => h.type === 'block')).toEqual([]);
		expect(back.said.find((h) => h.type === 'hit')).not.toHaveProperty('hard');
	});
	test('it doesn\'t spit at her from behind her back, and does from in front', () => {
		const all = rolling(1), [e] = all.nests as [Growth];
		off(all, e, 60);
		expect(misses(all.here, e)).toBe(false);
		off(all, e, -60);
		expect(misses(all.here, e)).toBe(true);
	});
	test('between two of them she goes for the back, though the front\'s nearer, and for the front when that\'s all there is', () => {
		const all = rolling(2), [first, last] = all.nests as [Growth, Growth];
		off(all, last, PART.apart * 0.4);
		expect(nearest(sim(all.s), f(all.s).player, 150)).toBe(first);
		expect(aimed(sim(all.s), last)).toBe(-1);
		f(all.s).growth = [last];
		expect(nearest(sim(all.s), f(all.s).player, 150)).toBe(last);
	});
	test('whoever\'s right beside her still comes before either', () => {
		const all = rolling(2), { player } = f(all.s);
		off(all, all.nests[1]!, PART.apart * 0.4);
		const near = put(all.s, CRAWLER, player.x + 14, player.y, still);
		expect(nearest(sim(all.s), player, 150)).toBe(near);
	});
	test('there\'s a drawing for each side, in every pose the front has, and nobody looks out of the back', () => {
		const { frames } = art.things[PART.draws]!, eyes = (name: string) => frames[name]!.rows.some((r) => r.includes('P'));
		for (const side of ['side-', 'back-']) for (const pose of ['move1', 'move2', 'poised1', 'poised2', 'spit', 'dying1', 'dying2', 'dying3', 'worn-move1', 'worn-poised1', 'worn-spit']) expect(frames[side + pose], side + pose).toBeDefined();
		expect([eyes('move1'), eyes('side-move1'), eyes('back-move1')]).toEqual([true, true, false]);
	});
});

describe('the rest of them', () => {
	test('go on round ahead of the carts, and come up behind her', () => {
		const all = rolling(1), { s, here } = all;
		off(all, all.nests[0]!, -80);
		const at = spot(PART, along(PART, all.nests[0]!) + 30), e = put(s, CRAWLER, at.x, at.y, { ...still, stun: 0 });
		expect(walks(sim(s), here, e)).not.toBeNull();
		const from = along(PART, e);
		wait(all, 3);
		expect(onTo(PART, from, along(PART, e))).toBeGreaterThan(3 * PART.pace * 1.5);
		expect(onTo(PART, from, along(PART, e))).toBeLessThan(long(PART) / 2);
	});
	test('only go for her once she\'s ahead of them and near', () => {
		const all = rolling(1), { s, here } = all, at = spot(PART, 60), e = put(s, CRAWLER, at.x, at.y, still);
		for (const [far, goes] of [[40, true], [-40, false], [PART.sees + 30, false]] as const) { const to = spot(PART, 60 + far); place(s, to.x, to.y); here.now.her = along(PART, to); expect(walks(sim(s), here, e) === null, `${far}`).toBe(goes); }
	});
});

test('somebody who knows the room stops behind the last of them', () => {
	const all = rolling(), { s, here } = all, bot = new Bot(3, 0.5, true), last = all.nests.at(-1)!;
	let stood = 0;
	for (let t = 0; t < 12; t += STEP) { s.step(bot.input(s)); if (f(s).player.still > 0.3 && behind(here, last) && onTo(PART, here.now.her, along(PART, last)) < 150) stood += STEP; for (const e of all.nests) e.health = 200; }
	expect(helps(sim(s))).toHaveLength(1);
	expect(stood).toBeGreaterThan(3);
});

describe('the picture', () => {
	test('doesn\'t go along with her, and has the whole room between the notch and the buttons', () => {
		expect((art.rooms.passages!.passages as { still?: boolean }).still).toBe(true);
		// A phone with a small screen: what's left and right of the carts is all that's under anything.
		const left = middle(ROOM.width, 379, 0, 0, 92), right = left + 379 - 92, [l, , r] = PART.around as [number, number, number, number];
		expect([l - 26 >= left, r + 18 <= right]).toEqual([true, true]);
		expect(camera(30, ROOM.width, 379, 0, 0, 92)).not.toBe(camera(260, ROOM.width, 379, 0, 0, 92));
	});
	test('the carts are all on the screen from the lamp on top down, with nothing she has to dodge off it', () => expect(PART.around[1]! - art.things[PART.draws]!.frames.move1!.rows.length).toBeGreaterThanOrEqual(6));
});
