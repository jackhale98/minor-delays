import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { letGo, lock } from '../../src/rules/key.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { type Lobs, own, piles, spots } from '../../src/rules/parts/lobs.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { between, strikeThing } from '../../src/rules/surroundings.ts';
import { did, f, light, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, apart, arrive, at, CRAWLER, type Here, hush, outAndBack, partOf, place, rang } from './there.ts';

const [STATION, DUMP] = Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === 'lobs'))!, ROOM = fightContent.rooms[DUMP.in]!, PART = partOf(ROOM, 'lobs');
/** As many to begin with as there is anything in the room to get in the way. */
everywhere((room): Lobs => { const { first: _, tips, ...rest } = PART; return { ...rest, ...(piles(fightContent, room).length >= tips!.least && { tips: tips! }) }; });

describe('growth that throws what it finds', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
	/** In its room with only the nests, that can't be killed and let nothing out, and nothing held up yet. */
	const alone = () => { const all = at('lobs'), { s, here } = all; s.run.health = s.run.full = 100; f(s).growth = f(s).growth.filter((e) => e.nest); for (const e of f(s).growth) Object.assign(e, { health: 1e6, full: 1e6 }); place(s, 90, 206); here.now.begun = true; run(s, 0.05); return all; };
	const nests = (s: Shift): Growth[] => f(s).growth.filter((e) => e.nest);
	/** Everywhere there is to stand, and which of them can see her there. */
	const floor = (s: Shift) => { const all: { x: number; y: number; by: Growth[] }[] = []; for (let x = 24; x < f(s).width - 24; x += 8) for (let y = f(s).top + 8; y < f(s).bottom - 4; y += 8) if (!f(s).things.some((t) => t.box && x > t.box[0] - 8 && x < t.box[2] + 8 && y > t.box[1] - 8 && y < t.box[3] + 8) && nests(s).every((e) => apart(e, { x, y }) > 26)) all.push({ x, y, by: nests(s).filter((e) => spots(sim(s), PART, e, { x, y })) }); return all; };
	/** Until it lets go of what it's holding, with her doing whatever she does. */
	const thrown = (all: { s: Shift; here: Here<'lobs'> }, input?: Parameters<typeof run>[2]) => { for (let i = 0; i < 600 && !all.here.now.air.some((o) => o.left > 0); i++) run(all.s, 0.01, input); return all.here.now.air.find((o) => o.left > 0)!; };

	test('one of them has something up as she comes in, whether or not it can see her', () => {
		const s = arrive(STATION), here = f(s).does.find((h) => h.part.do === 'lobs') as Here<'lobs'>;
		run(s, 0.05);
		const i = here.now.all.findIndex((o) => o.holds);
		expect(i).toBe(PART.first);
		// Something's in the way, so that's what gets it, and that's the first thing she sees.
		expect(here.now.all[i]).toMatchObject({ sees: false });
		expect(here.now.all[i]!.holds!.on).toBeDefined();
		const { health } = s.run;
		run(s, PART.winds + 0.8);
		expect(s.run.health).toBe(health);
	});
	test('walking gets her away from one that\'s thrown from far off, and not from near by', () => {
		/** Hit or not, walking or standing, by the one nest that can see her from there. */
		const goes = (from: number, to: number, x: number) => {
			const all = alone(), { s } = all, open = floor(s).find(({ x, y, by }) => by.length && apart(by[0]!, { x, y }) > from && apart(by[0]!, { x, y }) < to && floor(s).filter((o) => o.y === y && Math.abs(o.x - x) < 44 && o.by.includes(by[0]!)).length > 10)!;
			f(s).growth = f(s).growth.filter((e) => e === open.by[0]);
			place(s, open.x, open.y);
			// To and fro, so she's always going when it lets go.
			let way = x;
			const walks = () => { const { player: p } = f(s); if (Math.abs(p.x - open.x) > 36) way = Math.sign(open.x - p.x) * x; return { x: way, y: 0 }; };
			thrown(all, walks);
			const on = way;
			run(s, 0.6, () => ({ x: on, y: 0 }));
			return Object.keys(s.run.log.hurtBy).length > 0;
		};
		expect([goes(30, 90, 0), goes(30, 90, 1), goes(150, 260, 0), goes(150, 260, 1)]).toEqual([true, true, true, false]);
	});
	test('the ring goes with her till it lets go, and stays where it was then', () => {
		const all = alone(), { s, here } = all, open = floor(s).find(({ by }) => by.length === 3)!;
		place(s, open.x, open.y);
		for (let i = 0; i < 600 && !here.now.all.some((o) => o.holds); i++) run(s, 0.01);
		run(s, 0.2, { x: 1, y: 0 });
		const { holds } = here.now.all.find((o) => o.holds)!;
		expect(apart(holds!, f(s).player)).toBeLessThan(3);
		const o = thrown(all, { x: 1, y: 0 }), was = { x: o.x, y: o.y };
		run(s, 0.1, { x: 1, y: 0 });
		expect(here.now.air[0]).toMatchObject(was);
	});
	test('whatever stops it makes it drop what it\'s got, and she\'s told all over again', () => {
		const ways: Record<string, (s: Shift, e: Growth) => () => void> = {
			'her padlock': (s, e) => { lock(sim(s), { on: 'cabinet', id: e.id, left: 3 }); return () => letGo(sim(s)); },
			'a shock, or a knock': (_, e) => { e.stun = 1; return () => { e.stun = 0; }; },
			'everything stopping': (s) => { f(s).froze = f(s).time + 1; return () => { delete f(s).froze; }; }
		};
		for (const [what, stops] of Object.entries(ways)) {
			const all = alone(), { s, here } = all, open = floor(s).find(({ by }) => by.length === 3)!, e = open.by[0]!;
			f(s).growth = [e];
			place(s, open.x, open.y);
			const holds = () => here.now.all[0]?.holds;
			for (let i = 0; i < 600 && !holds(); i++) run(s, 0.01);
			run(s, PART.winds - 0.3);
			const goes = stops(s, e), got = run(s, 0.05);
			expect([what, holds(), rang(got, PART.sounds!.over!), soon(sim(s), f(s).player).length]).toEqual([what, undefined, 1, 0]);
			run(s, 0.8);
			goes();
			// Not a thing till it's got something else up, and then as long as ever.
			let told = 0;
			for (; told < 600 && !holds(); told++) run(s, 0.01);
			expect([what, holds()!.left > PART.winds - 0.05, s.run.health]).toEqual([what, true, 100]);
		}
	});
	test('bait doesn\'t stop it, and doesn\'t draw it off her', () => {
		const all = alone(), { s, here } = all, open = floor(s).find(({ by }) => by.length === 3)!;
		place(s, open.x, open.y);
		for (let i = 0; i < 600 && !here.now.all.some((o) => o.holds); i++) run(s, 0.01);
		const at = here.now.all.find((o) => o.holds)!, { left } = at.holds!;
		f(s).bait = { x: open.x + 40, y: open.y, left: 5 };
		run(s, 0.3);
		expect(at.holds!.left).toBeCloseTo(left - 0.3, 1);
		expect(apart(at.holds!, f(s).player)).toBeLessThan(3);
	});
	test('behind something she\'s safe for as long as it lasts, and it takes what was meant for her', () => {
		const all = alone(), { s, here } = all, t = f(s).things.find((o) => o.health && floor(s).some(({ x, y, by }) => !by.length && nests(s).some((e) => between(sim(s), e, { x, y })?.t === o)))!, was = t.health!;
		const hides = floor(s).find(({ x, y, by }) => !by.length && nests(s).some((e) => between(sim(s), e, { x, y })?.t === t))!, open = floor(s).filter(({ by }) => by.length).sort((a, b) => apart(a, hides) - apart(b, hides))[0]!;
		place(s, open.x, open.y);
		for (let i = 0; i < 600 && !here.now.all.some((o) => o.holds); i++) run(s, 0.01);
		place(s, hides.x, hides.y);
		run(s, 12);
		expect(s.run.health).toBe(100);
		expect(f(s).things.reduce((sum, o) => sum + (piles(s.content, ROOM).some((p) => p.thing === o.kind) ? o.health! : 0), 0)).toBeLessThan(piles(s.content, ROOM).length * was);
	});
	test('they let nothing out while they can see her, and send something to look once they haven\'t for a bit', () => {
		const goes = (hides: boolean, seconds: number) => { const { s } = alone(); for (const e of nests(s)) e.timer = 0.5; const to = floor(s).find(({ by }) => (hides ? !by.length : by.length === 3))!; place(s, to.x, to.y); run(s, seconds); return f(s).growth.length + f(s).coming.length - nests(s).length; };
		expect(goes(false, 8)).toBe(0);
		expect(goes(true, 2)).toBe(0);
		expect(goes(true, 8)).toBeGreaterThan(1);
	});
	test('when there\'s not much left to hide behind, somebody tips another load', () => {
		const { s, here } = alone(), all = own(sim(s)), least = PART.tips!.least;
		const go = (n: number) => strikeThing(sim(s), f(s).things.find((t) => t.x === all[n]!.x && t.y === all[n]!.y)!, 'both', 1e3), left = () => f(s).things.filter((t) => t.health && all.some((o) => o.x === t.x && o.y === t.y)).length;
		for (let n = 0; n < all.length - least; n++) go(n);
		run(s, 0.1);
		expect(here.now.tips).toBeNull();
		go(all.length - least);
		const got = run(s, 0.1);
		expect([left(), rang(got, PART.sounds!.tips!), here.now.tips?.n]).toEqual([least - 1, 1, 0]);
		// Growth under it gets it, and so would she.
		const [x0, y0, x1, y1] = all[0]!.box!, e = put(s, CRAWLER, (x0 + x1) / 2, (y0 + y1) / 2, { health: 100, full: 100 });
		expect(soon(sim(s), e).length).toBe(1);
		const under = { x: e.x, y: e.y };
		run(s, PART.tips!.warns - 0.2);
		Object.assign(e, { ...under, health: 100 });
		for (let i = 0; i < 60 && here.now.tips; i++) run(s, 0.01);
		// A rivet of hers may have got it as well.
		expect([left(), here.now.tips]).toEqual([least, null]);
		expect(e.health).toBeLessThanOrEqual(100 - PART.damage);
	});
	test('right beside her if that\'s where it was', () => {
		const { s, here } = alone(), all = own(sim(s)), [x0, , , y1] = all[0]!.box!;
		for (let n = 0; n <= all.length - PART.tips!.least; n++) strikeThing(sim(s), f(s).things.find((t) => t.x === all[n]!.x && t.y === all[n]!.y)!, 'both', 1e3);
		place(s, x0 + 10, y1 + 10);
		run(s, 0.1);
		expect(here.now.tips?.n).toBe(0);
		run(s, PART.tips!.warns + 0.1);
		expect([s.run.health < 100 && !Object.keys(s.run.log.hurtBy).length, f(s).things.some((t) => t.x === all[0]!.x && t.y === all[0]!.y)]).toEqual([false, true]);
	});
	test('and never where she is', () => {
		const { s, here } = alone(), all = own(sim(s)), [x0, , x1, y1] = all[0]!.box!;
		for (let n = 0; n <= all.length - PART.tips!.least; n++) strikeThing(sim(s), f(s).things.find((t) => t.x === all[n]!.x && t.y === all[n]!.y)!, 'both', 1e3);
		place(s, (x0 + x1) / 2, y1 - 4);
		run(s, 0.1);
		expect(here.now.tips?.n).not.toBe(0);
	});
	test('she\'s told where it\'s safe before it is, and somebody who hasn\'t worked it out isn\'t', () => {
		const { s, here } = alone(), hides = floor(s).filter(({ by }) => !by.length), open = floor(s).filter(({ by }) => by.length === 1).sort((a, b) => Math.min(...hides.map((o) => apart(a, o))) - Math.min(...hides.map((o) => apart(b, o))))[0]!;
		place(s, open.x, open.y);
		for (let i = 0; i < 600 && !here.now.all.some((o) => o.holds); i++) run(s, 0.01);
		const to = hides.sort((a, b) => apart(a, open) - apart(b, open))[0]!, ring = here.now.all.find((o) => o.holds)!.holds!;
		Object.assign(ring, to);
		expect([soon(sim(s), to).length, soon(sim(s), to, true).length]).toEqual([0, 1]);
		ring.left = 0.5;
		expect(spots(sim(s), PART, nests(s).find((e) => e.id === here.now.all.find((o) => o.holds)!.id)!, helps(sim(s))[0]!)).toBe(false);
		expect(seemsTo(s)).toBe(true);
	});
	/** Whether it's still said to be a good place for her at all. */
	const seemsTo = (s: Shift) => helps(sim(s)).length > 0;
	test('growth that\'s standing there gets it, and its own nests don\'t', () => {
		const all = alone(), { s } = all, open = floor(s).find(({ by }) => by.length === 3)!;
		place(s, open.x, open.y);
		const e = put(s, CRAWLER, open.x, open.y, { health: 100, full: 100 });
		thrown(all);
		Object.assign(e, { x: open.x, y: open.y });
		// Whatever gets one knocks it down for a bit, and her rivets don't.
		let down = 0;
		for (let i = 0; i < 100; i++) { run(s, 0.01); down = Math.max(down, ...nests(s).map((o) => o.stun)); }
		expect(e.health).toBeLessThan(100);
		expect(down).toBe(0);
	});
	test('it\'s all over once the lights are on', () => {
		const { s, here } = alone();
		run(s, 3);
		light(s);
		expect(here.now).toMatchObject({ all: [], air: [], tips: null });
		const { health } = s.run;
		run(s, 6);
		expect(s.run.health).toBe(health);
	});
	test('she can go out and come back, and nothing\'s in the air that wasn\'t', () => {
		const s = hush(arrive(STATION, ALL)), many = f(s).growth.length;
		run(s, 1);
		outAndBack(s);
		const here = f(s).does.find((h) => h.part.do === 'lobs') as Here<'lobs'>;
		expect(here.now.air).toEqual([]);
		run(s, 1);
		expect([f(s).growth.length, did(run(s, 0.1), 'break')]).toEqual([many, 0]);
	});
	test('it says what\'s wrong with one', () => {
		const says = (part: Partial<Lobs>, room: Partial<Room> = {}) => wrong(fightContent, { ...PART, ...part }, { ...ROOM, ...room }).length;
		expect([says({}), says({ who: 'nobody' }), says({ who: CRAWLER }), says({ first: 9 }), says({}, { things: [] }), says({ winds: 0.5 })]).toEqual([0, 1, 1, 1, 1, 1]);
	});
});
