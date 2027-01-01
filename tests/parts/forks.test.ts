import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { nearest } from '../../src/rules/hits.ts';
import { shutIn } from '../../src/rules/key.ts';
import { helps, soon, worth, wrong } from '../../src/rules/parts.ts';
import { along, back, begins, closes, type Forked, type Forks, full, long, NEAR, offers, on, wet } from '../../src/rules/parts/forks.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened, Input } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, arrive, at, CRAWLER, hereOf, outAndBack, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'forks'))!, PART = partOf(ROOM, 'forks'), BOARD = PART.board;
// No room says this now, since the button shows it, but a part still can.
PART.hint = 'Here\'s what it does.';
const AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === ID)!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room) => fitted(room, (left, top, right, bottom): Forks => { const y = (top + bottom) / 2, x = (left + right) / 2; return { ...PART, wide: Math.min(20, bottom - top), from: { x, y }, board: { x, y }, beds: [[{ x, y }, { x: right, y }], [{ x, y }, { x: left, y }]] }; }));

describe('the brook', () => {
	const still = { health: 400, full: 400, timer: 1e6, second: 1e6, stun: 0 }, [RIGHT, LEFT] = PART.beds as [Forks['from'][], Forks['from'][]], DRY = { x: 200, y: 180 };
	/** Down there with nothing about but a nest asleep in the corner, so it isn't cleared, and her clear of both beds. */
	const alone = () => { const { s, here } = at('forks'); f(s).growth = []; put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true }); place(s, DRY.x, DRY.y); Object.assign(s.run, { health: 100, full: 100 }); return { s, here }; };
	type There = ReturnType<typeof alone>;
	const pass = ({ s }: There, seconds: number, input: Input = STILL, each: () => void = () => {}): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9 }); s.step(input); all.push(...f(s).happened); each(); } return all; };
	const nest = (s: Shift, x: { x: number; y: number }) => put(s, 'nest', x.x, x.y, { ...still, nest: true });
	/** Kicks it from beside it, and stands her somewhere. */
	const kick = ({ s }: There, stands = DRY) => { place(s, BOARD.x, BOARD.y + 27); s.press(); place(s, stands.x, stands.y); };
	const loose = (s: Shift): Growth[] => f(s).growth.filter((e) => !e.nest);

	test('she can kick it from near the board and nowhere else, and then it has to back up, and it says when it has', () => {
		const all = alone(), { s, here } = all;
		place(s, BOARD.x, BOARD.y + NEAR - 1);
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
		place(s, BOARD.x, BOARD.y + NEAR + 2);
		expect(s.near).toBeNull();
		kick(all);
		expect([here.now.bed, offers(sim(s), here)]).toEqual([1, null]);
		const heard = pass(all, PART.fills - 0.1);
		place(s, BOARD.x, BOARD.y + 27);
		expect([rang(heard, PART.sounds!.comes!), offers(sim(s), here)]).toEqual([0, null]);
		expect(rang(pass(all, 0.2), PART.sounds!.comes!)).toBe(1);
		expect(offers(sim(s), here)).toEqual(BOARD);
	});
	test('it goes down the other bed and out of the first', () => {
		const all = alone(), { s, here } = all, a = along(RIGHT, long(RIGHT) * 0.6), b = along(LEFT, long(LEFT) * 0.6);
		expect([wet(here, a), wet(here, b)]).toEqual([true, false]);
		kick(all);
		pass(all, long(LEFT) / PART.rushes + 0.1);
		expect([wet(here, a), wet(here, b)]).toEqual([false, true]);
		pass(all, PART.fills);
		kick(all);
		pass(all, long(LEFT) / PART.rushes + 0.1);
		expect([wet(here, a), wet(here, b), s.run.health]).toEqual([true, false, 100]);
	});
	test('it takes whatever\'s in the way out at the end, and leaves alone whatever isn\'t', () => {
		const all = alone(), { s } = all, inIt = [0.3, 0.5, 0.8].map((share) => { const x = along(LEFT, long(LEFT) * share); return put(s, CRAWLER, x.x, x.y, still); }), dry = put(s, CRAWLER, DRY.x, DRY.y - 12, { ...still, stun: 9 });
		kick(all, { x: 500, y: 180 });
		pass(all, long(LEFT) / PART.rushes + 0.3);
		expect(loose(s).map((e) => e.id)).toEqual([dry.id]);
		expect(inIt.every((e) => e.dead)).toBe(true);
	});
	test('the water never hurts her, moves her or holds her, wherever it is', () => {
		for (const bed of [LEFT, RIGHT]) for (const share of [0.1, 0.5, 0.9]) {
			const all = alone(), { s } = all, to = along(bed, long(bed) * share);
			if (bed === RIGHT) { kick(all); pass(all, PART.fills + 0.1); }
			kick(all, to);
			expect(soon(sim(s), to)).toEqual([]);
			pass(all, 3);
			expect([f(s).player.x, f(s).player.y, s.run.health]).toEqual([to.x, to.y, 100]);
			pass(all, 0.5, { x: 1, y: 0 });
			expect(f(s).player.x).toBeGreaterThan(to.x + 25);
		}
	});
	test('growth wades through it, and comes up a dry bed faster than it walks', () => {
		const went = (x: { x: number; y: number }) => { const all = alone(), { s } = all, e = put(s, CRAWLER, x.x, x.y, { ...still, phase: 0 }); place(s, x.x + 90, x.y); pass(all, 0.6); return apart(e, x); };
		const floor = went({ x: 90, y: 178 }), up = went(along(LEFT, long(LEFT) - 40));
		expect(up / floor).toBeGreaterThan(PART.hurries * 0.7);
	});
	test('a nest under it is shut: nothing gets out, nothing gets in and the gun leaves it alone', () => {
		const all = alone(), { s, here } = all, e = nest(s, along(RIGHT, long(RIGHT) * 0.6));
		Object.assign(e, { timer: 0.1, second: 0.1 });
		place(s, e.x + 60, e.y);
		pass(all, 3);
		expect([closes(here, e), shutIn(sim(s), e), nearest(sim(s), f(s).player, 190), loose(s), f(s).spits]).toEqual([true, true, null, [], []]);
	});
	test('the water wears it down only so far, so she has to turn it away again to finish it', () => {
		const all = alone(), { s } = all, e = nest(s, along(RIGHT, long(RIGHT) * 0.6));
		pass(all, 2);
		expect(e.health / e.full).toBeCloseTo(1 - PART.wears * 2, 1);
		pass(all, 60);
		expect(e.health / e.full).toBeCloseTo(PART.leaves, 5);
	});
	test('it fills up while it\'s under, and what it held back comes out over a second or two, and not on her', () => {
		for (const [dx, dy] of [[0, 14], [16, 6], [-16, 6], [0, -10], [0, 0]] as const) {
			const all = alone(), { s, here } = all, e = nest(s, along(RIGHT, long(RIGHT) * 0.6)), came: number[] = [];
			pass(all, PART.holds.every * PART.holds.most + 0.2);
			expect([full(here, e), loose(s)]).toEqual([1, []]);
			kick(all, { x: e.x + dx, y: e.y + dy });
			let been = new Set<number>(), t = 0;
			pass(all, 5, STILL, () => {
				t += 1 / 60;
				const now = loose(s);
				for (const o of now) if (!been.has(o.id)) { came.push(t); expect(apart(o, f(s).player), 'not on her').toBeGreaterThan(18); expect(o.stun, 'gives her a moment').toBeGreaterThan(0.4); }
				been = new Set([...been, ...now.map((o) => o.id)]);
				f(s).growth = f(s).growth.filter((o) => o.nest || o.stun > 0.3);
			});
			expect(came.length).toBeGreaterThanOrEqual(PART.holds.most - 1);
			expect(came[0]).toBeGreaterThan(0.6);
			expect(came.at(-1)! - came[0]!).toBeGreaterThan(1);
			expect(came.at(-1)! - came[0]!).toBeLessThan(2.5);
			expect(came.every((at, i) => !i || at - came[i - 1]! > 0.15)).toBe(true);
			expect(here.now.held).toEqual([]);
		}
	});
	test('one she\'s padlocked lets none of it out till the lock\'s off, and one that\'s dead never does', () => {
		const all = alone(), { s, here } = all, e = nest(s, along(RIGHT, long(RIGHT) * 0.6));
		pass(all, 4);
		kick(all);
		f(s).key = { on: 'cabinet', id: e.id, left: 1e3 };
		pass(all, 3);
		expect([loose(s), here.now.held.length]).toEqual([[], 1]);
		delete f(s).key;
		Object.assign(e, { health: 0, dead: true });
		pass(all, 2);
		expect([loose(s), here.now.held]).toEqual([[], []]);
	});
	const told = (list: Happened[]) => list.filter((h) => h.type === 'hint' && h.says === PART.hint);
	test('she\'s told as soon as the board\'s on her screen, from anywhere on the floor, and only once', () => {
		for (const [x, y] of [[ROOM.start!.x, ROOM.start!.y], [ROOM.start!.x, ROOM.bottom - 4], [BOARD.x, ROOM.bottom - 4], [20, ROOM.bottom - 4], [20, ROOM.top + 6]] as const) {
			const all = alone();
			place(all.s, x, y);
			expect([x, y, told(pass(all, 3)).length, told(pass(all, 20)).length]).toEqual([x, y, 1, 0]);
		}
	});
	test('she\'s told in the first few seconds if she only stands where she comes in, on every try', () => {
		for (let seed = 1; seed < 9; seed++) {
			const s = arrive(AT, fightContent, { seed }), all: Happened[] = [];
			for (let i = 0; i < 180; i++) { s.step(STILL); all.push(...f(s).happened); }
			expect([seed, told(all).length]).toEqual([seed, 1]);
		}
	});
	test('she isn\'t told while it\'s off a small screen, or once she\'s kicked it, and kicking it says she\'s got it', () => {
		const all = alone(), { s } = all, { x } = BOARD;
		place(s, ROOM.width - 16, 160);
		expect(told(pass(all, 3))).toEqual([]);
		place(s, x, BOARD.y + 27);
		s.press();
		expect(f(s).since.filter((h) => h.type === 'got' || h.type === 'hint').map((h) => h.type)).toEqual(['got']);
		expect(told(pass(all, PART.fills + 5))).toEqual([]);
	});
	test('with nothing left but nests under water she\'s told again, however often she has been, until she kicks it', () => {
		const all = alone(), { s } = all;
		pass(all, 3);
		f(s).growth = [];
		nest(s, along(RIGHT, long(RIGHT) * 0.6));
		place(s, ROOM.width - 16, ROOM.bottom - 4);
		const heard = told(pass(all, 1));
		expect(heard.length).toBeGreaterThan(50);
		expect(heard.every((h) => h.type === 'hint' && h.again)).toBe(true);
		kick(all);
		nest(s, along(LEFT, long(LEFT) * 0.6));
		f(s).growth = f(s).growth.slice(-1);
		expect(told(pass(all, PART.fills + 2))).toEqual([]);
	});
	test('of two nests in one bed the farther waits for the nearer, and not for long if that\'s got nothing or can\'t', () => {
		const went = (change: (near: Growth, s: Shift, here: There['here']) => void) => {
			const all = alone(), { s, here } = all;
			kick(all);
			const near = nest(s, along(LEFT, long(LEFT) * 0.35)), far = nest(s, along(LEFT, long(LEFT) * 0.72)), came: [string, number][] = [], been = new Set<number>();
			pass(all, PART.fills + 0.1);
			expect([full(here, near), full(here, far)]).toEqual([1, 1]);
			kick(all, { x: 460, y: 180 });
			change(near, s, here);
			let t = 0;
			// A line of small ones counts as one, however many come after the first.
			pass(all, 7, STILL, () => { t += 1 / 60; for (const o of loose(s)) if (!been.has(o.id) && o.after === undefined) { been.add(o.id); came.push([apart(o, near) < apart(o, far) ? 'near' : 'far', t]); } f(s).growth = f(s).growth.filter((o) => o.nest); });
			return came;
		};
		const both = went(() => {}), nears = both.filter(([w]) => w === 'near'), fars = both.filter(([w]) => w === 'far');
		expect([nears.length, fars.length]).toEqual([PART.holds.most, PART.holds.most]);
		expect(fars[0]![1]).toBeGreaterThan(nears.at(-1)![1]);
		expect(fars[0]![1] - nears.at(-1)![1]).toBeLessThan(1);
		const dead = went((near) => Object.assign(near, { health: 0, dead: true }));
		expect(dead[0]![0]).toBe('far');
		expect(dead[0]![1]).toBeLessThan(1.5);
		const shut = went((near, s) => { f(s).key = { on: 'cabinet', id: near.id, left: 1e3 }; });
		expect(shut.every(([w]) => w === 'far')).toBe(true);
		expect(shut[0]![1]).toBeGreaterThan(2.5);
		expect(shut[0]![1]).toBeLessThan(3.6);
	});
	test('a bot that uses the room goes to the board for a crowd, any bot does once every nest is under, and neither stands in a bed', () => {
		const all = alone(), { s, here } = all, spot = () => helps(sim(s))[0];
		expect(spot()).toBeUndefined();
		for (const share of [0.3, 0.4, 0.5]) { const x = along(LEFT, long(LEFT) * share); put(s, CRAWLER, x.x, x.y, { ...still, stun: 99 }); }
		expect([worth(sim(s), here), spot()?.must]).toEqual([true, undefined]);
		expect(apart(spot()!, BOARD)).toBeLessThan(NEAR);
		expect(Math.min(...PART.beds.map((b) => on(b, spot()!).off))).toBeGreaterThan(PART.wide / 2);
		f(s).growth = [];
		nest(s, along(RIGHT, long(RIGHT) * 0.6));
		expect(spot()?.must).toBe(true);
	});
	test('on the way in she can stand still for three seconds and not be hurt', () => {
		for (let seed = 1; seed < 9; seed++) {
			const s = arrive(AT, fightContent, { seed });
			s.run.health = s.run.full = 100;
			for (let i = 0; i < 180; i++) s.step(STILL);
			expect([seed, s.run.health]).toEqual([seed, 100]);
		}
	});
	test('up the stairs and down again it\'s where it was: the same bed, the same nests as full, and it\'s gone on backing up', () => {
		const now: Forked = { ...begins(PART), bed: 1, head: 30, tail: 40, fills: 9, on: [4], held: [{ id: 4, many: 5, next: 0.7 }, { id: 5, many: 2, next: 0.7 }], shown: true, kicked: true };
		expect(back({ part: PART, now } as never, 4, new Map([[4, 14]]))).toEqual({ bed: 1, head: long(LEFT), tail: long(RIGHT), fills: 5, on: [], held: [{ id: 14, many: 5, next: 0.7 }], shown: true, kicked: true });
		const s = arrive(AT, fightContent), here = hereOf(s, 'forks');
		s.run.health = s.run.full = 1e4;
		for (let i = 0; i < 90; i++) s.step(STILL);
		place(s, BOARD.x, BOARD.y + 27);
		s.press();
		for (let i = 0; i < 120; i++) s.step(STILL);
		const was = { bed: here.now.bed, held: here.now.held.map((h) => Math.floor(h.many)).sort() };
		outAndBack(s);
		const again = hereOf(s, 'forks').now;
		expect({ bed: again.bed, held: again.held.map((h) => Math.floor(h.many)).sort() }).toEqual(was);
	});
	test('once it\'s lit it goes on running and does nothing else', () => {
		const { s, here } = alone();
		light(s);
		const last = hereOf(s, 'forks') ?? here;
		expect([offers(sim(s), last), helps(sim(s)), last.now.held]).toEqual([null, [], []]);
	});
	test('a room\'s file can\'t put a bed over something, or its board out of reach', () => {
		const say = (more: Partial<Forks>) => wrong(fightContent, { ...PART, ...more }, ROOM);
		expect(say({})).toEqual([]);
		expect(say({ beds: [PART.beds[0]!] })).toHaveLength(1);
		expect(say({ board: { x: 4, y: 20 } }).length).toBeGreaterThan(0);
		expect(say({ beds: [PART.beds[0]!, [BOARD, { x: 72, y: 184 }]] }).join()).toMatch(/is in one of its beds/);
	});
});
