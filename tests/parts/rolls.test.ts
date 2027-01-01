import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { hit, nearest } from '../../src/rules/hits.ts';
import { wrong } from '../../src/rules/parts.ts';
import { type Doing, type Flat, near, NEAR, type Rolling, type Rolls, SETTLES, softens, STRAINS, spot, stand, track } from '../../src/rules/parts/rolls.ts';
import { clearOf } from '../../src/rules/surroundings.ts';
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
	const { width, top, bottom, things } = room, deep = (bottom - top) * 0.5;
	// Clear of any stairs if it can be.
	for (const clear of [true, false]) for (let x = 70; x < width - 70; x += 6) for (const wide of [120, 80, 50]) for (const down of [deep, deep * 0.6, 14]) {
		const part: Rolls = { ...PART, around: [x, top - 40, x + wide, top + down], many: 1, long: 20, wide: 10 };
		if (clear && things.some(({ box }) => box && box[2] > x - 30 && box[0] < x + wide + 30 && box[3] > top)) continue;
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
	const stopped = (weapon?: string, far = { x: 134, y: 100 }) => { const all = there(weapon); pass(all, 0.05); all.here.now.flats.forEach((x, i) => Object.assign(x, { at: stand(PART, ROOM.top, i), to: stand(PART, ROOM.top, i), way: 0, sent: false, gone: false, swell: 0, ready: false, open: 0, many: 0, next: 0 })); all.here.now.rest = 1e6; f(all.s).growth = f(all.s).growth.filter((e) => e.nest); place(all.s, far.x, far.y); pass(all, 0.02); quiet(all); return all; };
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
		const all = stopped(), { s } = all;
		place(s, 330, 190);
		pass(all, 0.6);
		expect(s.near?.does).not.toBe('press');
		expect([NEAR < 44, NEAR < STRAINS]).toEqual([true, true]);
	});
	test('it goes out one way and comes in the other, a couple of seconds later, and everything\'s where there was one before', () => {
		const all = stopped(), { here } = all, last = here.now.flats[2]!;
		let gone = 0, back = 0, t = 0;
		shove(all, 2, 1);
		pass(all, 8, STILL, () => { quiet(all); t += 1 / 60; if (last.gone) gone ||= t; else if (gone) back ||= t; });
		expect(gone).toBeGreaterThan(0);
		expect(back).toBeGreaterThan(1.4);
		expect(back).toBeLessThan(3.5);
		expect(here.now.flats.every((x) => !x.gone && !x.way)).toBe(true);
		expect(here.now.flats.map((x) => Math.round(x.at)).sort((a, b) => a - b)).toEqual([0, 1, 2].map((i) => Math.round(stand(PART, ROOM.top, i))));
		expect(floor / PART.speed + (ROUND - floor) / PART.speed / PART.behind).toBeLessThan(5);
	});
	test('nothing gets at one that\'s gone, she can\'t aim at it, and nothing swells till it\'s back', () => {
		const all = stopped(), { s, here } = all, last = here.now.flats[2]!, e = on(all, last)!;
		swell(all, last);
		shove(all, 2, 1);
		here.now.rest = 0.1;
		pass(all, 1, STILL, () => { quiet(all); expect(here.now.flats.some((x) => x.swell > 0)).toBe(false); });
		expect(last.gone).toBe(true);
		const { health } = e;
		f(s).growth = [e];
		expect(nearest(sim(s), f(s).player, 1e3)).toBeNull();
		put(s, CRAWLER, 330, 200);
		pass(all, 0.3);
		expect([e.health, last.many]).toEqual([health, PART.swells.many]);
	});
	test('sent off swollen it comes in with its door open, and then every weapon hurts it, and whoever\'s aboard gets it too. Shut, none of them does', () => {
		for (const weapon of WEAPONS) {
			const all = stopped(weapon), { s, here } = all, last = here.now.flats[2]!, e = on(all, last)!;
			Object.assign(e, { health: 4000, full: 4000 });
			swell(all, last);
			shove(all, 2, 1);
			const c = spot(PART, ROOM.top, stand(PART, ROOM.top, 0));
			place(s, c.x + 20, c.y + 24);
			let open = 0;
			for (let t = 0; t < 8 && last.open <= 0; t += 1 / 60) { s.step(STILL); quiet(all); }
			expect(last.open, weapon).toBeGreaterThan(PART.opens - 0.1);
			const before = last.many;
			Object.assign(f(s).player, { fire: 0, charge: 1 });
			while (last.open > 0) { s.step(STILL); open += 1 / 60; }
			const lost = 4000 - e.health;
			expect(open, weapon).toBeGreaterThan(PART.opens - 0.2);
			expect(before, weapon).toBeGreaterThan(1);
			expect(lost, weapon).toBeGreaterThan(40);
			expect(last.many, weapon).toBeLessThan(before);
			// The same again, shut, and it doesn't so much as flinch.
			last.many = 0;
			Object.assign(e, { health: 4000, stun: 1e6, rust: 0 });
			f(s).growth = [e];
			Object.assign(f(s).player, { fire: 0, charge: 1 });
			const heard = pass(all, 2 * open);
			expect(e.health, weapon).toBe(4000);
			expect(heard.some((h) => h.type === 'hit' && h.id === e.id), weapon).toBe(false);
			expect(heard.some((h) => h.type === 'block' && h.id === e.id), weapon).toBe(true);
		}
	});
	test('if she isn\'t there they all get off, and never on her', () => {
		const all = stopped(), { s, here } = all, last = here.now.flats[2]!;
		swell(all, last);
		shove(all, 2, 1);
		place(s, 330, 200);
		let many = 0;
		pass(all, 9, STILL, () => { quiet(all); many = Math.max(many, last.many); for (const e of loose(s)) if (e.stun > 0.5) expect(apart(e, f(s).player)).toBeGreaterThan(20); });
		expect(many).toBe(PART.swells.many);
		expect([loose(s).length, last.many]).toEqual([Math.round(many), 0]);
	});
	test('one that was swelling when it went comes back open if it\'s the one she shoved, and any other\'s only been for a ride', () => {
		const open = (all: There) => { const seen = new Set<Flat>(); pass(all, 9, STILL, () => { quiet(all); for (const x of all.here.now.flats) if (x.open > 0) seen.add(x); }); expect(all.here.now.flats.every((x) => !x.gone && !x.way && !x.ready)).toBe(true); return [...seen]; };
		// Whichever way it goes, through however many others.
		for (let i = 0; i < 3; i++) for (const way of [1, -1] as const) { const all = stopped(), x = all.here.now.flats[i]!; swell(all, x); shove(all, i, way); expect(open(all)).toEqual([x]); }
		const all = stopped();
		shove(all, 2, 1);
		expect(open(all)).toEqual([]);
		expect(loose(all.s)).toEqual([]);
		// The one that was swelling only gets knocked along. It comes in shut, with everybody still on it, and then they get off.
		const other = stopped(), [, b] = other.here.now.flats as [Flat, Flat];
		swell(other, b);
		shove(other, 0, 1);
		for (let t = 0; t < 3 && !b.way; t += 1 / 60) { pass(other, 1 / 60); quiet(other); }
		expect([b.way, b.sent, b.ready, b.swell, b.many]).toEqual([1, true, false, 0, PART.swells.many]);
		expect(open(other)).toEqual([]);
		expect(loose(other.s).length).toBeGreaterThanOrEqual(PART.swells.many);
	});
	test('whatever\'s standing about where that comes in is staggered for as long, and nothing anywhere else is', () => {
		for (const ready of [true, false]) {
			const all = stopped(), { s, here } = all, last = here.now.flats[2]!, c = spot(PART, ROOM.top, stand(PART, ROOM.top, 0));
			if (ready) swell(all, last);
			shove(all, 2, 1);
			pass(all, 1, STILL, () => quiet(all));
			const by = put(s, CRAWLER, c.x + 40, c.y + 22), off = put(s, CRAWLER, 330, 200);
			by.stun = off.stun = 0;
			for (let t = 0; t < 6 && (last.gone || last.next < 0); t += 1 / 60) { s.step(STILL); quiet(all); s.run.health = s.run.full; Object.assign(by, { x: c.x + 40, y: c.y + 22 }); Object.assign(off, { x: 330, y: 200 }); }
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
	test('it hurts most the moment it\'s in and less and less after that, just as much from anywhere, and not at all once it\'s shut', () => {
		const all = stopped(), { s, here } = all, [a] = here.now.flats as [Flat], e = on(all, a)!, at = (open: number, off: number) => { a.open = open; place(s, e.x, e.y + off); return softens(sim(s), here, e); };
		expect(at(PART.opens, 40)).toBe(PART.weak);
		expect(at(PART.opens / 2, 40)).toBeCloseTo((PART.weak + 1) / 2);
		expect([at(PART.opens, 90), at(0, 40)]).toEqual([PART.weak, 0]);
		const { health } = e;
		expect([hit(sim(s), e, 9), e.health]).toEqual([false, health]);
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
	test('she aims at one with its door open before anything at all, and at a shut one only if there\'s nothing else', () => {
		const all = stopped(), { s, here } = all, [a, b, c] = here.now.flats as [Flat, Flat, Flat], at = where(a), aimed = () => nearest(sim(s), f(s).player, 190)?.id;
		place(s, at.x + 65, at.y + 60);
		expect([a, b, c].map((x) => x.nest)).toContain(aimed());
		const by = put(s, CRAWLER, at.x + 65, at.y - 10);
		expect(aimed()).toBe(by.id);
		a.open = PART.opens;
		expect(aimed()).toBe(a.nest);
		Object.assign(by, { x: at.x + 65, y: at.y + 45 });
		expect(aimed()).toBe(a.nest);
		// She holds on to what she's got while there's one on its way.
		f(s).growth = f(s).growth.filter((e) => e !== by);
		Object.assign(a, { open: 0, ready: true });
		expect(aimed()).toBeUndefined();
	});
	test('of two she could shove, it\'s the one that\'s swelling', () => {
		const all = stopped(), { s, here } = all, [a, b] = here.now.flats as [Flat, Flat], m = spot(PART, ROOM.top, (a.at + b.at) / 2);
		for (const x of [a, b]) { a.swell = b.swell = 0; swell(all, x); place(s, m.x, m.y); expect(near(sim(s), here)?.f).toBe(x); }
	});
	/** So far off the end of one that's away from the others. */
	const beside = (f: Flat, off: number) => { const c = where(f); return { x: c.x + (c.x < (PART.around[0] + PART.around[2]) / 2 ? -1 : 1) * (PART.long / 2 + off), y: c.y }; };
	test('the button\'s only filled in for the one that\'s straining, and that one\'s in reach from further off, whatever else she\'s beside', () => {
		const all = stopped(), { s, here } = all, [a, b] = here.now.flats as [Flat, Flat], by = beside(a, 8);
		place(s, by.x, by.y);
		expect(s.near).toMatchObject({ does: 'press', says: PART.button, quiet: true });
		swell(all, a);
		expect([s.near?.does, s.near?.quiet]).toEqual(['press', undefined]);
		const far = beside(a, (NEAR + STRAINS) / 2);
		for (const [fat, reached] of [[a, true], [b, false]] as const) {
			a.swell = b.swell = 0;
			delete here.now.was;
			swell(all, fat);
			place(s, far.x, far.y);
			expect(s.near?.does === 'press').toBe(reached);
		}
		// Right up against one that isn't, with the one that is a bit further off.
		const c = where(a), d = where(b), k = Math.hypot(d.x - c.x, d.y - c.y);
		a.swell = b.swell = 0;
		swell(all, b);
		for (let share = 0.3; share < 0.7; share += 0.05) { delete here.now.was; place(s, c.x + (d.x - c.x) * share, c.y + (d.y - c.y) * share); if (k) expect(near(sim(s), here)?.f, `${share}`).toBe(b); }
	});
	test('a shove that\'s only just too late is still for the one that was straining, and comes in open, and one that\'s later isn\'t', () => {
		for (const [seconds, counts] of [[0.25, true], [0.5, false]] as const) {
			const all = stopped(), { s, here } = all, [a, b] = here.now.flats as [Flat, Flat], by = beside(a, 12), quietly = () => { quiet(all); here.now.rest = 9; f(s).growth = f(s).growth.filter((e) => e.nest); f(s).spits = []; };
			swell(all, a, 0.01);
			place(s, by.x, by.y);
			pass(all, seconds, STILL, quietly);
			expect([a.swell, near(sim(s), here)?.f === a, !s.near?.quiet]).toEqual([0, true, counts]);
			// However near she is to another.
			const c = where(a), d = where(b);
			if (counts) { place(s, c.x + (d.x - c.x) * 0.55, c.y + (d.y - c.y) * 0.55); expect(near(sim(s), here)?.f).toBe(a); }
			s.press();
			expect([a.sent, a.ready, here.now.rest === 9]).toEqual([true, counts, true]);
			let open = false;
			pass(all, 4, STILL, () => { quietly(); open ||= a.open > 0; });
			expect(open).toBe(counts);
		}
	});
	test('standing right up against one doesn\'t hurt, and anywhere else a nest does', () => {
		for (const i of [0, 1, 2]) for (const way of [1, -1]) {
			const all = stopped(), { s, here } = all, c = where(here.now.flats[i]!), had = s.run.health;
			place(s, c.x, Math.max(ROOM.top + 4, c.y + way * 30));
			f(s).player.safe = 0;
			pass(all, 1.5, { ...STILL, y: -way }, () => { quiet(all); here.now.rest = 9; f(s).spits = []; f(s).growth = f(s).growth.filter((e) => e.nest); });
			expect(s.run.health, `${i}, ${way}`).toBe(had);
			if (way < 0) continue;
			place(s, 330, 190);
			const e = put(s, ROOM.nests!.enemy, 334, 190, { nest: true, stun: 0 });
			f(s).player.safe = 0;
			s.step(STILL);
			expect([e.nest, s.run.health]).toEqual([true, had - 1]);
		}
	});
	test('shoving one that isn\'t straining puts off the next that does, and shoving one that is doesn\'t', () => {
		const waits = (strains: boolean) => {
			const all = stopped(), { s, here } = all, [a] = here.now.flats as [Flat], by = beside(a, 8);
			if (strains) swell(all, a);
			here.now.rest = 0.5;
			place(s, by.x, by.y);
			s.press();
			expect(a.sent).toBe(true);
			return here.now.rest;
		};
		expect(waits(false)).toBe(SETTLES);
		expect(waits(true)).toBeLessThan(SETTLES / 2);
	});
	test('a press that\'s a moment late still counts after a dash or a hit has carried her off, for the one she was beside, and not for long', () => {
		for (const [seconds, counts] of [[0.3, true], [0.7, false]] as const) {
			const all = stopped(), { s, here } = all, [a] = here.now.flats as [Flat], by = beside(a, 10);
			swell(all, a);
			place(s, by.x, by.y);
			pass(all, 0.05);
			s.step({ x: 1, y: 1, dash: true });
			pass(all, seconds, { x: 1, y: 1 });
			expect(apart(f(s).player, where(a)), `${seconds}`).toBeGreaterThan(PART.long / 2 + STRAINS);
			expect(s.near?.does === 'press', `${seconds}`).toBe(counts);
			if (counts) { s.press(); expect([a.sent, a.ready]).toEqual([true, true]); }
		}
		// Carried off to one that isn't straining, it's still the one that is.
		const all = stopped(), { s, here } = all, [a, b] = here.now.flats as [Flat, Flat], by = beside(a, 10), c = where(b);
		swell(all, a);
		place(s, by.x, by.y);
		pass(all, 0.05);
		place(s, c.x, c.y + 30);
		pass(all, 0.1);
		expect(near(sim(s), here)?.f).toBe(a);
	});
	test('an empty one that\'s gone waits round the back, in nobody\'s way, and once it\'s over there are as many as there were, each in its own place', () => {
		for (const gone of [1, 2]) {
			const all = stopped(), { s, here } = all, away = here.now.flats.slice(0, gone), last = here.now.flats[2]!;
			f(s).growth = f(s).growth.filter((e) => e.id === last.nest);
			for (const x of away) Object.assign(x, { nest: null, way: 1, sent: true, gone: true, at: floor + 1 });
			pass(all, 3, STILL, () => quiet(all));
			expect(away.every((x) => x.gone)).toBe(true);
			const by = where(last);
			place(s, by.x + 10, by.y + 30);
			expect(near(sim(s), here)?.f).toBe(last);
			Object.assign(f(s), { growth: [], nests: 0 });
			pass(all, 12, STILL, () => { f(s).over = null; });
			expect(here.now.flats.map((x) => [x.gone, x.way])).toEqual(here.now.flats.map(() => [false, 0]));
			expect(here.now.flats.map((x) => Math.round(x.at)).sort((x, y) => x - y)).toEqual([0, 1, 2].map((i) => Math.round(stand(PART, ROOM.top, i))));
			// And she's nothing to let go of anything at.
			s.step({ x: 1, y: 0 });
			Object.assign(f(s).player, { charge: 1 });
			expect(pass(all, 1).filter((h) => h.type === 'volley' || h.type === 'shoot')).toEqual([]);
		}
	});
	test('one that\'s on its way round is shaken as it goes by the middle, if there\'s nobody else about', () => {
		for (const alone of [true, false]) {
			const all = stopped(), { s } = all, last = all.here.now.flats[2]!;
			swell(all, last);
			shove(all, 2, 1);
			if (!alone) put(s, CRAWLER, 330, 200);
			let many = 0;
			for (let t = 0; t < 5 && !(last.gone && last.at > (floor + ROUND) / 2 + 20); t += 1 / 60) { s.step(STILL); quiet(all); many = loose(s).length; }
			expect([many, last.many]).toEqual([1, PART.swells.many - (alone ? 1 : 0)]);
		}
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
		// It's out in front of it, where she can walk up to it.
		expect(h && h.y - c.y).toBeGreaterThan(PART.wide / 2);
		s.run.health = 1;
		place(s, h!.x, ROOM.bottom - 2);
		pass(all, 1, { x: 0, y: -1 });
		expect(f(s).hearts).toEqual([]);
	});
	test('taking the stairs in the middle of it starts nothing over in her favor', () => {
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
	test('the first comes in by itself to show her how it goes, and nobody tells her anything', () => {
		const all = there(), { s, here } = all, [a] = here.now.flats as [Flat];
		place(s, ROOM.start!.x, ROOM.start!.y);
		pass(all, 0.05);
		expect(a.gone).toBe(true);
		let longest = 0;
		const heard = pass(all, 30, STILL, () => { quiet(all); longest = Math.max(longest, a.open); s.run.health = s.run.full; });
		expect(longest).toBe(0);
		expect(heard.filter((h) => h.type === 'hint')).toHaveLength(0);
	});
	test('a file that can\'t work says so', () => {
		const why = (more: Partial<Rolls>) => wrong(fightContent, { ...PART, ...more }, ROOM).join(' ');
		expect(why({})).toBe('');
		expect(why({ around: [98, 90, 272, 156] })).toContain('behind the back wall');
		expect(why({ many: 9 })).toContain('room on its rails');
		expect(why({ around: [98, 6, 366, 156] })).not.toBe('');
		expect(why({ brings: 'nobody' })).toContain('nobody');
		expect(wrong(fightContent, PART, null)).not.toEqual([]);
	});
	test('nothing gets stuck between what stands in there and the rails, wherever she is and wherever the trucks are', () => {
		const late: unknown[] = [];
		for (const kind of Object.keys(fightContent.enemies).filter((id) => { const { rooted, hidden, behavior } = fightContent.enemies[id]!; return !rooted && !hidden && behavior.do === 'chase'; })) for (const her of [[20, ROOM.top + 14], [80, ROOM.bottom - 6], [80, 150], [ROOM.width - 24, ROOM.bottom - 6], [185, 110]] as const) {
			const all = stopped(), { s } = all;
			for (let x = 16; x < ROOM.width; x += 62) for (let y = ROOM.top + 8; y < ROOM.bottom; y += 30) {
				if (ROOM.things.some(({ box }) => box && x < box[2] && y > box[1] && y < box[3])) continue;
				Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest), spits: [] });
				place(s, her[0], her[1]);
				const e = put(s, kind, x, y, { stun: 0, timer: 1, second: 3 }), sim = { content: s.content, run: s.run, fight: f(s) };
				clearOf(sim, f(s).player, 6);
				clearOf(sim, e, fightContent.enemies[kind]!.size);
				let t = 0;
				for (; t < 20 && apart(e, f(s).player) > fightContent.enemies[kind]!.size + 14; t += 1 / 60) { quiet(all); all.here.now.rest = 1e6; f(s).player.safe = 9; s.step(STILL); }
				if (t >= 20) late.push([kind, x, y, her, Math.round(e.x), Math.round(e.y)]);
			}
		}
		expect(late).toEqual([]);
	});
	test('she\'s never pinned between the stairs, a truck and the rails, and she can always walk out', () => {
		const boxes = ROOM.things.flatMap((t) => (t.box ? [t.box] : [])), right = Math.max(...boxes.map((b) => b[2])), wrongs: unknown[] = [];
		for (let x = 10; x < right + 90; x += 14) for (let y = ROOM.top + 6; y < ROOM.bottom; y += 12) for (const way of [1, -1] as const) {
			if (boxes.some((b) => x < b[2] + 7 && y > b[1] - 7 && y < b[3] + 7)) continue;
			const all = stopped(undefined, { x, y }), { s, here } = all, p = f(s).player, inside = () => boxes.some((b) => p.x < b[2] && p.y > b[1] && p.y < b[3]);
			f(s).growth = f(s).growth.filter((e) => e.nest);
			Object.assign(here.now.flats[way > 0 ? 2 : 0]!, { way, sent: true });
			let was = { x: p.x, y: p.y }, most = 0;
			pass(all, 4, STILL, () => { here.now.rest = 1e6; most = Math.max(most, apart(p, was), +inside() * 99); was = { x: p.x, y: p.y }; });
			// To the right along the front, with nothing else in the way.
			pass(all, 8, { x: 1, y: 1 }, () => { here.now.rest = 1e6; });
			if (most > 5 || p.x < ROOM.width - 40) wrongs.push([x, y, way, Math.round(most), Math.round(p.x), Math.round(p.y)]);
		}
		expect(wrongs).toEqual([]);
	});
});
