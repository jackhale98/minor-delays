import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { CLEAR, helps, smoky, type Sprouts, wrong } from '../../src/rules/parts/sprouts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, outAndBack, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.does?.some((p) => p.do === 'sprouts'))!, PART = partOf(ROOM, 'sprouts');
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((): Sprouts => PART);

describe('the mushrooms', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 1e6 }, MID = { x: 270, y: 180 };
	/** In the middle with nobody about but a nest in the corner that's asleep, so the room isn't cleared. */
	const alone = () => {
		const { s, here } = at('sprouts');
		f(s).growth = [];
		put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true });
		place(s, MID.x, MID.y);
		Object.assign(s.run, { health: 100, full: 100, powers: {} });
		return { s, here };
	};
	type There = ReturnType<typeof alone>;
	const wait = ({ s }: There, seconds: number, fires = false): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { if (!fires) f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; };
	/** Something's finished off there. */
	const fell = (all: There, x: number, y: number) => { const e = put(all.s, CRAWLER, x, y, still); wait(all, STEP); Object.assign(e, { health: 0.01, rust: 9, rusting: 5 }); return wait(all, 1.2); };
	const grown = (x: number, y: number, more = {}) => ({ id: 50, x, y, age: 9, ready: true, ...more });
	/** In what's come out of one. */
	const puffed = () => { const all = alone(); all.here.now.puffs.push({ ...MID, age: 0.5 }); return all; };

	test('one comes up where something was finished off, and says so', () => {
		const all = alone(), heard = fell(all, MID.x + 90, MID.y);
		expect(all.here.now.caps.map(({ x, y }) => [Math.round(x / 10), Math.round(y / 10)])).toEqual([[(MID.x + 90) / 10, MID.y / 10]]);
		expect(rang(heard, PART.sounds!.comes!)).toBe(1);
	});
	test('two don\'t come up in the same spot, and there are never more than its file says', () => {
		const all = alone();
		fell(all, MID.x + 90, MID.y); fell(all, MID.x + 96, MID.y);
		expect(all.here.now.caps.length).toBe(1);
		all.here.now.caps = Array.from({ length: PART.most }, (_, i) => grown(130 + i * 60, 205, { id: 60 + i }));
		fell(all, MID.x + 30, 130);
		wait(all, 1);
		expect(all.here.now.caps.length).toBe(PART.most);
		expect(all.here.now.caps.some((c) => c.id === 60)).toBe(false);
	});
	test('one never comes up in front of a nest, or where she\'d read, take or leave something', () => {
		const all = alone(), nest = put(all.s, 'nest', 330, 130, { ...still, nest: true, asleep: true });
		fell(all, nest.x + 4, nest.y + 22);
		expect(Math.abs(all.here.now.caps[0]!.x - nest.x)).toBeGreaterThan(30);
		all.here.now.caps = [];
		for (const u of ROOM.uses!) fell(all, u.x + 3, u.y + 4);
		expect(all.here.now.caps).toEqual([]);
	});
	test('a new one doesn\'t go off until she\'s been clear of it', () => {
		const all = alone();
		all.here.now.caps.push(grown(MID.x + 2, MID.y, { ready: false }));
		wait(all, 1);
		expect(all.here.now.puffs.length).toBe(0);
		place(all.s, MID.x + CLEAR + 6, MID.y); wait(all, 0.1);
		place(all.s, MID.x, MID.y);
		expect(rang(wait(all, 0.1), PART.sounds!.over!)).toBe(1);
		expect(all.here.now.puffs.length).toBe(1);
	});
	test('growth never sets one off, and nor does what she fires', () => {
		const all = alone();
		all.here.now.caps.push(grown(MID.x + 50, MID.y));
		put(all.s, CRAWLER, MID.x + 52, MID.y, still);
		wait(all, 3, true);
		expect(all.here.now.puffs.length).toBe(0);
	});
	test('in it she can\'t aim at anything past her lamp, and gets her aim back when it\'s gone', () => {
		const all = puffed(), far = put(all.s, CRAWLER, MID.x + 110, MID.y, still);
		wait(all, 1, true);
		expect([all.here.now.hid, far.health]).toEqual([[far.id], 200]);
		wait(all, PART.lasts + 1, true);
		expect(all.here.now.hid).toEqual([]);
		expect(far.health).toBeLessThan(200);
	});
	test('nothing in it or past it can see her: it stays about where it was, and a nest doesn\'t spit', () => {
		const all = puffed(), e = put(all.s, CRAWLER, MID.x + 70, MID.y, { ...still, stun: 0 }), nest = put(all.s, 'nest', MID.x - 90, MID.y, { ...still, nest: true, stun: 0, second: 0.2 });
		wait(all, 3);
		expect(Math.hypot(e.x - MID.x - 70, e.y - MID.y)).toBeLessThan(24);
		expect(f(all.s).spits.length).toBe(0);
		expect(nest.health).toBe(200);
		wait(all, PART.lasts);
		expect(f(all.s).spits.length + Number(Math.hypot(e.x - f(all.s).player.x, e.y - f(all.s).player.y) < 40)).toBeGreaterThan(0);
	});
	test('a hit nobody sees coming takes more out of them', () => {
		const took = (all: There) => { const e = put(all.s, CRAWLER, MID.x + 30, MID.y, still); wait(all, 1.5, true); return 200 - e.health; };
		expect(took(puffed()) / took(alone())).toBeCloseTo(PART.times, 1);
	});
	test('it doesn\'t hurt her, and it clears', () => {
		const all = puffed();
		wait(all, PART.lasts + 0.5);
		expect([all.s.run.health, all.here.now.puffs.length, smoky(all.here, MID, { x: 0, y: 0 })]).toEqual([100, 0, false]);
	});
	test('they\'re still up when she\'s been out and come back', () => {
		const all = alone();
		all.here.now.caps.push(grown(300, 150)); all.here.now.puffs.push({ ...MID, age: 1 });
		outAndBack(all.s);
		const now = f(all.s).does.find((h) => h.part.do === 'sprouts')!.now as There['here']['now'];
		expect([now.caps.length, now.puffs.length]).toEqual([1, 0]);
	});
	test('a bot goes for one that\'s beside a nest, and then up to the nest', () => {
		const all = alone(), nest = put(all.s, 'nest', 330, 150, { ...still, nest: true });
		all.here.now.caps.push(grown(370, 170));
		expect(helps(sim(all.s), all.here)[0]).toMatchObject({ x: 370, y: 170 });
		all.here.now.caps = []; all.here.now.puffs.push({ x: 370, y: 170, age: 0.5 });
		const to = helps(sim(all.s), all.here)[0]!;
		expect(to.about).toBe(true);
		expect(Math.hypot(to.x - nest.x, to.y - nest.y)).toBeLessThan(45);
	});
	test('its file can\'t have growth see farther in it than she does', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(wrong(fightContent, { ...PART, near: PART.sees }, ROOM).length).toBe(1);
		expect(wrong(fightContent, { ...PART, times: 0.5 }, ROOM).length).toBe(1);
	});
});
