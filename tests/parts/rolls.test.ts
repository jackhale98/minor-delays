import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { nearest } from '../../src/rules/hits.ts';
import { wrong } from '../../src/rules/parts.ts';
import { AIMS, type Doing, type Flat, near, NEAR, type Rolling, type Rolls, softens, spot, stand, track } from '../../src/rules/parts/rolls.ts';
import { goIn } from '../../src/rules/beyond.ts';
import { getOffAt } from '../../src/play/trial.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened, Input } from '../../src/rules/state.ts';
import { f, put, start, STILL, WEAPONS } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, apart, CRAWLER, hereOf, hush, near as from, outAndBack, partOf, place } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'rolls'))!, PART = partOf(ROOM, 'rolls'), AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.rooms[ID])!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), { floor, all: ROUND } = track(PART, ROOM.top);
// A short stretch of rail in the middle of any room, with one thing on it.
everywhere((room): Rolls => {
	const { width, top, bottom } = room, deep = (bottom - top) * 0.5;
	for (let x = 70; x < width - 70; x += 6) for (const wide of [120, 80, 50]) for (const down of [deep, deep * 0.6, 14]) {
		const part: Rolls = { ...PART, around: [x, top - 40, x + wide, top + down], many: 1, long: 20, wide: 10 };
		if (x + wide < width - 24 && !wrong(fightContent, part, room).length) return part;
	}
	throw new Error(`There's nowhere for it in ${JSON.stringify(room)}`);
});

describe('the trucks', () => {
	/** In there with a weapon, and nothing coming but what they do. */
	const there = (weapon = WEAPONS[0]!) => { const s = start(weapon, { ...from(AT).from, seed: 3 }, ALL); getOffAt(s, AT); s.run.beyond = { place: AT, seconds: 0, taken: [], rooms: {} }; goIn(s.content, s.run, ID, null); hush(s); s.run.health = s.run.full = 1e6; return { s, here: hereOf(s, 'rolls') as Doing }; };
	type There = ReturnType<typeof there>;
	const pass = ({ s }: There, seconds: number, input: Input = STILL, each: () => void = () => {}): Happened[] => { const all: Happened[] = []; for (let t = 0; t < seconds; t += 1 / 60) { s.step(input); all.push(...f(s).happened); each(); } return all; };
	/** All of them stopped, with nobody on them, and her out of the way. */
	const stopped = (weapon?: string, far = { x: 160, y: 104 }) => { const all = there(weapon); pass(all, 0.05); all.here.now.flats.forEach((x, i) => Object.assign(x, { at: stand(PART, ROOM.top, i), to: stand(PART, ROOM.top, i), way: 0, sent: false, gone: false, swell: 0, ready: false, open: 0, many: 0, next: 0 })); all.here.now.rest = 1e6; f(all.s).growth = f(all.s).growth.filter((e) => e.nest); place(all.s, far.x, far.y); pass(all, 0.02); quiet(all); return all; };
	const on = ({ s }: There, x: Flat): Growth | undefined => f(s).growth.find((e) => e.id === x.nest), where = (x: Flat) => spot(PART, ROOM.top, x.at);
	const quiet = (all: There) => Object.assign(f(all.s).player, { fire: 1e6, charge: 0, still: 0 });
	/** It's swelling. */
	const swell = ({ here }: There, x: Flat, left = PART.swells.for) => { x.swell = left; here.now.last = x.nest!; };
	/** From one end of it. */
	const shove = (all: There, i: number, way: 1 | -1) => { const { s, here } = all, c = spot(PART, ROOM.top, here.now.flats[i]!.at - way * (PART.long / 2 + 12)); place(s, c.x, c.y); expect(s.near).toMatchObject({ does: 'press', says: PART.button }); s.press(); };
	const loose = (s: Shift) => f(s).growth.filter((e) => !e.nest);

	test('she shoves one from near it, away from her whichever end she\'s at, and only one at a time', () => {
		for (const way of [1, -1] as const) {
			const all = stopped(), { s, here } = all, [a, b] = here.now.flats as [Flat, Flat];
			shove(all, 1, way);
			expect([b.way, b.sent, a.way]).toEqual([way, true, 0]);
			place(s, where(a).x, where(a).y + 30);
			expect(near(sim(s), here)).toBeNull();
		}
		const { s } = stopped();
		place(s, 160, 100);
		expect(s.near?.does).not.toBe('press');
		expect(NEAR).toBeLessThan(44);
	});
	test('it goes out one way and comes in the other, four to six seconds later, and everything\'s where there was one before', () => {
		const all = stopped(), { here } = all, last = here.now.flats[2]!;
		let gone = 0, back = 0, t = 0;
		shove(all, 2, 1);
		pass(all, 8, STILL, () => { quiet(all); t += 1 / 60; if (last.gone) gone ||= t; else if (gone) back ||= t; });
		expect(gone).toBeGreaterThan(0);
		expect(back).toBeGreaterThan(2.5);
		expect(back).toBeLessThan(6);
		expect(here.now.flats.every((x) => !x.gone && !x.way)).toBe(true);
		expect(here.now.flats.map((x) => Math.round(x.at)).sort((a, b) => a - b)).toEqual([0, 1, 2].map((i) => Math.round(stand(PART, ROOM.top, i))));
		expect(ROUND / PART.speed).toBeLessThan(6.5);
	});
	test('nothing gets at one that\'s gone, she can\'t aim at it, and nothing swells till it\'s back', () => {
		const all = stopped(), { s, here } = all, last = here.now.flats[2]!, e = on(all, last)!;
		swell(all, last);
		shove(all, 2, 1);
		here.now.rest = 0.1;
		pass(all, 2, STILL, () => { quiet(all); expect(here.now.flats.some((x) => x.swell > 0)).toBe(false); });
		expect(last.gone).toBe(true);
		const { health } = e;
		f(s).growth = [e];
		expect(nearest(sim(s), f(s).player, 1e3)).toBeNull();
		pass(all, 0.5);
		expect([e.health, last.many]).toEqual([health, PART.swells.many]);
	});
	test('sent off swollen it comes in with its guard down, every weapon hurts it a lot more then, and whoever\'s aboard gets it too', () => {
		for (const weapon of WEAPONS) {
			const all = stopped(weapon), { s, here } = all, last = here.now.flats[2]!, e = on(all, last)!;
			Object.assign(e, { health: 4000, full: 4000 });
			swell(all, last);
			shove(all, 2, 1);
			const c = spot(PART, ROOM.top, stand(PART, ROOM.top, 0));
			place(s, c.x - 62, c.y + 14);
			let open = 0;
			for (let t = 0; t < 8 && last.open <= 0; t += 1 / 60) { s.step(STILL); quiet(all); }
			expect(last.open, weapon).toBeGreaterThan(PART.opens - 0.1);
			const before = last.many;
			Object.assign(f(s).player, { fire: 0, charge: 1 });
			while (last.open > 0) { s.step(STILL); open += 1 / 60; }
			const lost = 4000 - e.health;
			// The same again, shut.
			last.many = 0;
			Object.assign(e, { health: 4000, stun: 1e6 });
			Object.assign(f(s).player, { fire: 0, charge: 1 });
			for (let t = 0; t < open; t += 1 / 60) s.step(STILL);
			expect(open, weapon).toBeGreaterThan(PART.opens - 0.2);
			expect(before, weapon).toBeGreaterThan(1);
			expect(lost / (4000 - e.health), weapon).toBeGreaterThan(4);
		}
	});
	test('if she isn\'t there they all get off, and never on her', () => {
		const all = stopped(), { s, here } = all, last = here.now.flats[2]!;
		swell(all, last);
		shove(all, 2, 1);
		place(s, 400, 200);
		let many = 0;
		pass(all, 9, STILL, () => { quiet(all); many = Math.max(many, last.many); for (const e of loose(s)) if (e.stun > 0.5) expect(apart(e, f(s).player)).toBeGreaterThan(20); });
		expect(many).toBe(PART.swells.many);
		expect([loose(s).length, last.many]).toEqual([Math.round(many), 0]);
	});
	test('only the one she sent off swollen comes back open, and any other\'s only been for a ride', () => {
		const open = (all: There) => { const seen = new Set<Flat>(); pass(all, 9, STILL, () => { quiet(all); for (const x of all.here.now.flats) if (x.open > 0) seen.add(x); }); expect(all.here.now.flats.every((x) => !x.gone && !x.way && !x.ready)).toBe(true); return [...seen]; };
		// Whichever way it goes, through however many others.
		for (let i = 0; i < 3; i++) for (const way of [1, -1] as const) { const all = stopped(), x = all.here.now.flats[i]!; swell(all, x); shove(all, i, way); expect(open(all)).toEqual([x]); }
		const all = stopped();
		shove(all, 2, 1);
		expect(open(all)).toEqual([]);
		expect(loose(all.s)).toEqual([]);
		// The one that was swelling gets knocked along, so whoever was in it gets out.
		const other = stopped(), [, b] = other.here.now.flats as [Flat, Flat];
		swell(other, b);
		shove(other, 0, 1);
		for (let t = 0; t < 3 && !b.way; t += 1 / 60) { pass(other, 1 / 60); quiet(other); }
		expect([b.way, b.sent, b.swell, b.many]).toEqual([1, true, 0, PART.swells.many]);
		expect(open(other)).toEqual([]);
	});
	test('whatever\'s standing about where that comes in is staggered for as long, and nothing anywhere else is', () => {
		for (const ready of [true, false]) {
			const all = stopped(), { s, here } = all, last = here.now.flats[2]!, c = spot(PART, ROOM.top, stand(PART, ROOM.top, 0));
			if (ready) swell(all, last);
			shove(all, 2, 1);
			pass(all, 2, STILL, () => quiet(all));
			const by = put(s, CRAWLER, c.x + 40, c.y + 22), off = put(s, CRAWLER, 60, 200);
			by.stun = off.stun = 0;
			for (let t = 0; t < 6 && (last.gone || last.next < 0); t += 1 / 60) { s.step(STILL); quiet(all); s.run.health = s.run.full; Object.assign(by, { x: c.x + 40, y: c.y + 22 }); Object.assign(off, { x: 60, y: 200 }); }
			expect([by.stun > PART.opens - 0.1, off.stun > 1]).toEqual([ready, false]);
		}
	});
	test('one that\'s burned out while it\'s swelling leaves nothing behind, and the next one\'s turn comes', () => {
		const all = stopped(), { s, here } = all, a = here.now.flats[0]!, e = on(all, a)!;
		swell(all, a);
		f(s).growth = f(s).growth.filter((o) => o !== e);
		pass(all, 0.1);
		expect([a.nest, a.swell, a.many]).toEqual([null, 0, 0]);
		here.now.rest = 0.1;
		pass(all, 0.3, STILL, () => quiet(all));
		expect(here.now.flats.filter((x) => x.swell > 0).map((x) => x.nest === null)).toEqual([false]);
	});
	test('it hurts most the moment it\'s in, less and less after that, and hardly at all from far off', () => {
		const all = stopped(), { s, here } = all, [a] = here.now.flats as [Flat], e = on(all, a)!, at = (open: number, off: number) => { a.open = open; place(s, e.x, e.y + off); return softens(sim(s), here, e); };
		expect(at(PART.opens, 40)).toBe(PART.weak);
		expect(at(PART.opens / 2, 40)).toBeCloseTo((PART.weak + PART.tough!) / 2);
		expect([at(PART.opens, AIMS + 1), at(0, 40)]).toEqual([PART.tough, PART.tough]);
	});
	test('one at a time they swell, never the same one twice running, and let that many out if nobody shoves them', () => {
		const all = stopped(), { s, here } = all, turns: number[] = [];
		here.now.rest = 0.1;
		let most = 0;
		pass(all, 24, STILL, () => { quiet(all); s.run.health = s.run.full; const fat = here.now.flats.filter((x) => x.swell > 0); expect(fat.length).toBeLessThan(2); if (fat[0] && turns.at(-1) !== fat[0].nest) turns.push(fat[0].nest!); most = Math.max(most, ...here.now.flats.map((x) => x.many)); });
		expect(turns.length).toBeGreaterThan(2);
		expect(turns.length).toBe(Math.ceil((24 - 0.1) / (PART.swells.every + PART.swells.for)));
		expect(most).toBe(PART.swells.many);
		expect(loose(s).length).toBeGreaterThanOrEqual(PART.swells.many);
	});
	test('she aims at one with its guard down first, if it\'s near', () => {
		const all = stopped(undefined, { x: 160, y: 104 }), { s, here } = all, [a] = here.now.flats as [Flat], c = where(a);
		a.open = PART.opens;
		put(s, CRAWLER, c.x - 40, c.y + 30);
		place(s, c.x - AIMS + 20, c.y + 20);
		expect(nearest(sim(s), f(s).player, 190)?.id).toBe(a.nest);
	});
	test('they never hurt her, hold her or leave her on them, wherever she is and whichever way they go', () => {
		for (const way of [1, -1] as const) for (let i = 0; i < 3; i++) for (let share = 0; share <= 1; share += 0.1) {
			const all = stopped(), { s, here } = all, c = spot(PART, ROOM.top, floor * share), { health } = s.run;
			shove(all, i, way);
			f(s).growth.forEach((e) => Object.assign(e, { stun: 1e6 }));
			place(s, c.x, Math.max(ROOM.top + 4, c.y));
			pass(all, 7, STILL, () => { quiet(all); const p = f(s).player; expect(p.x > 8 && p.x < ROOM.width - 8 && p.y >= ROOM.top && p.y <= ROOM.bottom).toBe(true); });
			expect(s.run.health).toBe(health);
			const p = f(s).player;
			for (const x of here.now.flats) if (!x.gone) expect(Math.abs(p.x - where(x).x) < PART.long / 2 - 2 && Math.abs(p.y - where(x).y) < 6, `on one, from ${share}`).toBe(false);
			// She can always walk off somewhere.
			const was = { x: p.x, y: p.y }, went = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, y]) => { place(s, was.x, was.y); pass(all, 0.4, { x, y }, () => quiet(all)); return apart(was, p); });
			expect(went.filter((d) => d > 20).length, `stuck at ${share}`).toBeGreaterThan(1);
		}
	}, 60_000);
	test('what she drops, and whatever\'s walking, never ends up under one', () => {
		const all = stopped(), { s, here } = all, c = where(here.now.flats[1]!);
		f(s).hearts.push({ id: 1e6, x: c.x, y: c.y, left: 99 } as never);
		pass(all, 1);
		const [h] = f(s).hearts;
		expect(!h || Math.abs(h.x - c.x) > PART.long / 2 - 1 || Math.abs(h.y - c.y) > 6).toBe(true);
	});
	test('the stairs in the middle of it start nothing over in her favor', () => {
		const all = stopped(), { s } = all;
		shove(all, 1, 1);
		pass(all, 2, STILL, () => quiet(all));
		const flats = structuredClone(all.here.now.flats), nests = f(s).growth.filter((e) => e.nest).map((e) => Math.round(e.health));
		outAndBack(s);
		const now = hereOf(s, 'rolls').now as Rolling;
		expect(now.flats.map((x) => [Math.round(x.many), x.nest === null])).toEqual(flats.map((x) => [Math.round(x.many), x.nest === null]));
		expect(now.flats.every((x) => x.open === 0)).toBe(true);
		expect(f(s).growth.filter((e) => e.nest).map((e) => Math.round(e.health))).toEqual(nests);
		pass({ s, here: hereOf(s, 'rolls') as Doing }, 8, STILL, () => quiet(all));
		expect((hereOf(s, 'rolls').now as Rolling).flats.every((x) => !x.gone)).toBe(true);
	});
	test('the first comes in by itself to show her how it goes, and she\'s told once if she never shoves one', () => {
		const all = there(), { s, here } = all, [a] = here.now.flats as [Flat];
		place(s, ROOM.start!.x, ROOM.start!.y);
		pass(all, 0.05);
		expect(a.gone).toBe(true);
		let longest = 0;
		const heard = pass(all, 30, STILL, () => { quiet(all); longest = Math.max(longest, a.open); s.run.health = s.run.full; });
		expect(longest).toBe(0);
		expect(heard.filter((h) => h.type === 'hint' && h.says === PART.hint)).toHaveLength(1);
	});
	test('a file that can\'t work says so', () => {
		const why = (more: Partial<Rolls>) => wrong(fightContent, { ...PART, ...more }, ROOM).join(' ');
		expect(why({})).toBe('');
		expect(why({ around: [46, 90, 274, 158] })).toContain('behind the back wall');
		expect(why({ many: 9 })).toContain('room on its rails');
		expect(why({ around: [46, 6, 430, 158] })).not.toBe('');
		expect(why({ brings: 'nobody' })).toContain('nobody');
		expect(wrong(fightContent, PART, null)).not.toEqual([]);
	});
});
