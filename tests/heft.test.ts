import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { STEP } from '../src/rules/fight.ts';
import { ahead, heavy, HEFT, lands, STOP, stopsAt, worthIt } from '../src/rules/heft.ts';
import type { Happened, Input } from '../src/rules/state.ts';
import { suits } from '../src/rules/hits.ts';
import { empty, f, put, RIVET, STILL } from './rules.ts';
import { CRAWLER } from './parts/there.ts';

const [LONGER, AGAIN, SHAKES] = ['long-handle', 'grip-tape', 'heavy-head'];

const [ID] = Object.entries(fightContent.weapons).find(([, w]) => w.lands?.some((p) => p.do === 'slam'))!;
type Pound = Extract<Happened, { type: 'pound' }>;
/** Somebody holding it, in the middle of an empty room, and every time it's come down. */
function held() {
	const s = empty(ID), pounds: Pound[] = [];
	Object.assign(f(s).player, { x: 200, y: 130 });
	return { s, pounds, does: (input: Input, seconds: number) => { for (let t = 0; t < seconds; t += STEP) { s.step(input); pounds.push(...f(s).happened.filter((h): h is Pound => h.type === 'pound')); } } };
}

describe('something heavy', () => {
	test('comes down once where a dash ends, where the mark on the floor said', () => {
		const { s, pounds, does } = held();
		does({ x: 1, y: 0 }, 0.5);
		const at = lands({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!, { dx: 0, dy: 1 });
		s.step({ x: 0, y: 1, dash: true });
		// The stick going another way doesn't change it.
		does({ x: -1, y: 0 }, 1);
		expect(pounds).toHaveLength(1);
		expect(Math.hypot(pounds[0]!.x - at.x, pounds[0]!.y - at.y)).toBeLessThan(3);
	});
	const SOON = STOP.waits + STOP.raises;
	/** Walks for that long, stops, and says what that did to one standing just beside her. */
	function stopped(walks: number, off = 24) {
		const all = held(), { s, does } = all;
		does({ x: 1, y: 0 }, walks);
		const { charge, x, y } = f(s).player, e = put(s, CRAWLER, x + off, y, { health: 1e6, full: 1e6, stun: 9 });
		does(STILL, SOON + STEP * 3);
		return { ...all, charge, e, x, y, lost: 1e6 - e.health };
	}
	test('comes down when she stops too, once, just ahead of her, and it\'s all used up', () => {
		const { s, pounds, does } = held();
		does({ x: -1, y: 0 }, 0.6);
		const { x } = f(s).player;
		does(STILL, SOON - STEP * 2);
		expect(pounds).toHaveLength(0);
		does(STILL, 2);
		expect(pounds).toHaveLength(1);
		expect(x - pounds[0]!.x).toBeCloseTo(ahead({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!));
		expect([f(s).player.charge, f(s).player.heft]).toEqual([0, undefined]);
	});
	test('the more she\'s wound it up the harder and wider it is, a couple of steps are enough, and a dash is harder still', () => {
		const [little, half, full] = [0.2, 0.6, 1.3].map((t) => stopped(t));
		expect([little!, half!, full!].map((o) => o.pounds.length)).toEqual([1, 1, 1]);
		expect(half!.lost).toBeGreaterThan(little!.lost * 1.5);
		expect(full!.lost).toBeGreaterThan(half!.lost * 1.5);
		expect(half!.pounds[0]!.reach).toBeGreaterThan(little!.pounds[0]!.reach);
		expect(full!.pounds[0]!.reach).toBeGreaterThan(half!.pounds[0]!.reach);
		const dashed = onto();
		dashed.does(STILL, 0.5);
		expect(1e6 - dashed.e.health).toBeGreaterThan(full!.lost * 1.2);
		// One step hardly lifts it.
		const { pounds, does, s } = held();
		does({ x: 1, y: 0 }, 0.05);
		does(STILL, 1);
		expect([pounds.length, f(s).player.charge > 0]).toEqual([0, true]);
	});
	test('it lands on what\'s in reach, on whichever side of her that is, and she turns to it', () => {
		for (const off of [-24, 24]) {
			const { s, pounds, lost, x } = stopped(1.3, off);
			expect([Math.sign(pounds[0]!.x - x), f(s).player.face]).toEqual([Math.sign(off), Math.sign(off)]);
			expect(lost).toBeGreaterThan(5);
		}
	});
	test('where it\'d land if she stopped is known all along, and it grows', () => {
		for (const off of [null, -30, 30]) {
			const { s, pounds, does } = held(), sim = () => ({ content: s.content, run: s.run, fight: f(s) }), mark = () => stopsAt(sim(), heavy(s)!, f(s).player.charge);
			does({ x: 1, y: 0 }, 0.3);
			const small = mark().reach;
			does({ x: 1, y: 0 }, 1);
			if (off !== null) put(s, CRAWLER, f(s).player.x + off, f(s).player.y, { health: 1e6, full: 1e6, stun: 9 });
			const at = mark();
			expect([at.reach > small * 1.3, !!at.to]).toEqual([true, off !== null]);
			does(STILL, SOON + STEP * 3);
			expect(pounds).toHaveLength(1);
			expect([pounds[0]!.x, pounds[0]!.y, pounds[0]!.reach].map((n, i) => Math.abs(n - [at.x, at.y, at.reach][i]!) < 0.5)).toEqual([true, true, true]);
		}
	});
	test('she leans a little for what she was walking toward, and not for what\'s behind her', () => {
		const at = (off: number) => { const { s, does } = held(); does({ x: 1, y: 0 }, 1.3); const { x, y } = f(s).player; put(s, CRAWLER, x + off, y, { health: 1e6, full: 1e6, stun: 9 }); return Math.abs(stopsAt({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!, 1).x - x); };
		expect([at(50), at(-50)]).toEqual([20 + STOP.leans, 20]);
	});
	test('the mark for a dash is only worth showing when there\'s something there to land on', () => {
		const { s, does } = held(), sim = () => ({ content: s.content, run: s.run, fight: f(s) });
		does({ x: 1, y: 0 }, 0.5);
		expect(worthIt(sim(), heavy(s)!)).toBe(false);
		const { x, y } = lands(sim(), heavy(s)!);
		put(s, CRAWLER, x, y);
		expect(worthIt(sim(), heavy(s)!)).toBe(true);
	});
	test('a thumb that lifts for a moment to turn costs nothing, even with it on its way up', () => {
		const { s, pounds, does } = held();
		does({ x: 1, y: 0 }, 1);
		const { charge } = f(s).player;
		for (const lifts of [0.05, 0.1, SOON - STEP * 2]) { does(STILL, lifts); does({ x: -1, y: 0 }, STEP * 2); }
		expect([pounds.length, f(s).player.charge >= charge]).toEqual([0, true]);
		const { x } = f(s).player;
		does({ x: -1, y: 0 }, 0.2);
		expect(f(s).player.x).toBeLessThan(x - 5);
		does(STILL, 1);
		expect(pounds).toHaveLength(1);
	});
	test('if something throws her before it lands she still has it', () => {
		const { s, pounds, does } = held();
		does({ x: 1, y: 0 }, 1);
		does(STILL, STOP.waits + STEP * 3);
		expect(f(s).player.heft).toBeDefined();
		f(s).player.thrown = 0.3;
		does(STILL, 0.25);
		expect([pounds.length, f(s).player.charge > 0.8]).toEqual([0, true]);
		does(STILL, 0.5);
		expect(pounds).toHaveLength(1);
	});
	test('a dash holds her where it lands on something, and lets her go again', () => {
		const { s, pounds, does } = onto();
		while (!pounds.length) does({ x: 1, y: 0 }, STEP / 2);
		const { x } = f(s).player;
		does({ x: 1, y: 0 }, HEFT.stays - STEP * 2);
		expect(f(s).player.x).toBe(x);
		does({ x: 1, y: 0 }, 0.3);
		expect(f(s).player.x).toBeGreaterThan(x + 5);
	});
	/** Dashes to the right from a full wind-up, with one of those standing where it'll land, and that far past it. */
	function onto(owns: string[] = [], off = 0, kind = CRAWLER) {
		const all = held(), { s } = all;
		s.run.owns.push(...owns);
		Object.assign(f(s).player, { charge: 1, dx: 1, dy: 0 });
		const at = lands({ content: s.content, run: s.run, fight: f(s) }, heavy(s)!, { dx: 1, dy: 0 }), e = put(s, kind, at.x + off, at.y, { health: 1e6, full: 1e6 });
		s.step({ x: 1, y: 0, dash: true });
		return { ...all, e, at };
	}
	test('with nothing under it she can walk straight on', () => {
		const { s, pounds, does } = held();
		s.step({ x: 1, y: 0, dash: true });
		while (!pounds.length) does({ x: 1, y: 0 }, STEP / 2);
		const { x } = f(s).player;
		s.step({ x: 1, y: 0 });
		expect(f(s).player.x).toBeGreaterThan(x);
	});
	test('square on something, she can dash again sooner, and a miss is no quicker', () => {
		const waits = (off: number) => { const { s, pounds, does } = onto([], off); while (!pounds.length) does(STILL, STEP / 2); return f(s).player.dashWait; };
		expect(waits(0)).toBeLessThan(waits(200) * 0.5);
	});
	test('each short swing that lands winds her up for the next', () => {
		const { s, does } = held(), { x, y } = f(s).player;
		put(s, CRAWLER, x + 14, y, { health: 1e6, full: 1e6 });
		// It's knocked back out of reach after a couple.
		does(STILL, 6);
		expect(f(s).player.charge).toBeGreaterThanOrEqual(0.5);
	});
	test('a longer handle lands it farther off, and it still lands on the mark', () => {
		const [plain, long] = [onto(), onto([LONGER])];
		expect(long.at.x - plain.at.x).toBeGreaterThan(3);
		long.does(STILL, 0.5);
		expect(Math.abs(long.pounds[0]!.x - long.at.x)).toBeLessThan(3);
	});
	test('grip tape brings it down a second time when it hit something, half as hard, and only then', () => {
		const lost = (owns: string[]) => { const { e, does, pounds } = onto(owns); does(STILL, 1); return { n: pounds.length, lost: 1e6 - e.health }; }, once = lost([]), twice = lost([AGAIN]);
		expect([once.n, twice.n]).toEqual([1, 2]);
		// The first has knocked it back, so it isn't always square on.
		expect((twice.lost - once.lost) / once.lost).toBeGreaterThan(0.25);
		expect((twice.lost - once.lost) / once.lost).toBeLessThanOrEqual(0.51);
		const missed = onto([AGAIN], 200);
		missed.does(STILL, 1);
		expect(missed.pounds).toHaveLength(1);
	});
	test('a heavier head stuns what\'s near and not hit', () => {
		const stun = (owns: string[]) => { const { e, pounds, does } = onto(owns, 60); e.stun = 0; while (!pounds.length) does(STILL, STEP / 2); expect(e.health).toBe(1e6); return e.stun; };
		expect(stun([])).toBe(0);
		expect(stun([SHAKES])).toBeGreaterThan(0.3);
	});
	test('some powers are no use with a weapon, so they\'re never offered with it', () => {
		for (const [weapon, { without = [] }] of Object.entries(fightContent.weapons)) for (const id of without) {
			const all = { run: { weapon, powers: Object.fromEntries(Object.keys(fightContent.powers).map((p) => [p, 1])) }, content: fightContent };
			expect(suits(all, id)).toBe(false);
			expect(suits({ ...all, run: { ...all.run, weapon: RIVET } }, id)).toBe(true);
		}
		expect(fightContent.weapons[ID]!.without).toContain('standing-room');
	});
});
