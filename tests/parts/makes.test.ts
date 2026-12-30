import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { goIn, leaveRoom } from '../../src/rules/beyond.ts';
import { apart as off, hit, nearest } from '../../src/rules/hits.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { along, type Doing, type Makes, missing } from '../../src/rules/parts/makes.ts';
import type { Room } from '../../src/rules/content.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const plant = fightContent.rooms['assembly-line']!, part = partOf(plant, 'makes'), WHOLE = fightContent.enemies[part.whole]!;
everywhere((r) => ({ ...part, belt: undefined, press: undefined, gap: 30, from: r.width - WALL, to: WALL + 10, row: r.top + 12, first: r.width / 2, out: { x: r.width / 2, y: r.top + 30 } }));

/** The belt with nothing on it yet and a set due, one nest that won't stop her, and her out of the way. */
function due() {
	const { s, here } = at('makes') as { s: Shift; here: Doing };
	Object.assign(f(s), { growth: [], coming: [] });
	put(s, 'nest', 30, f(s).bottom - 6, { health: 1e6, full: 1e6, nest: true, timer: 1e6, second: 1e6 });
	Object.assign(here.now, { set: null, works: null, rests: 0, made: [] });
	s.run.health = s.run.full = 1e3;
	place(s, 120, 200);
	return { s, here, p: f(s).player };
}
/** A whole set on the belt. */
function set() {
	const all = due();
	while (!all.here.now.set || all.here.now.set.ids.length < part.pieces.length || along(part, all.here.now.set, part.pieces.length - 1) > part.from - 2) run(all.s, 1 / 60);
	return all;
}
const take = (s: Shift, here: Doing, ...which: number[]) => { for (const i of which) hit(sim(s), f(s).growth.find((e) => e.id === here.now.set!.ids[i])!, 1e3, { place: true }); };
/** Until the machine's done with what's on the belt, and what came out. */
const out = (s: Shift, here: Doing) => { const was = new Set(f(s).growth.map((e) => e.id)), all = []; while (here.now.set) all.push(...run(s, 1 / 60)); return { all, made: f(s).growth.filter((e) => !was.has(e.id)) }; };
const names = part.pieces.map((o) => o.without), WEAPONS = Object.keys(fightContent.weapons);

describe('the belt', () => {
	test('brings one set at a time, in order, and the next only once the machine\'s done with it', () => {
		const { s, here } = due(), loose = part.pieces.map((o) => o.enemy);
		for (let t = 0; t < 40; t += 1 / 60) {
			run(s, 1 / 60);
			const on = f(s).growth.filter((e) => loose.includes(e.kind)).sort((a, b) => a.x - b.x);
			expect(on.map((e) => e.kind)).toEqual(loose.filter((k) => on.some((e) => e.kind === k)));
			expect(on.length).toBeLessThanOrEqual(loose.length);
			if (here.now.works !== null) expect(on).toEqual([]);
			for (const e of f(s).growth) if (!e.nest && !loose.includes(e.kind)) f(s).growth.splice(f(s).growth.indexOf(e), 1);
		}
	});
	test('makes a whole one of a whole set', () => { const { s, here } = set(), { made, all } = out(s, here); expect(made.map((e) => e.kind)).toEqual([part.whole]); expect([rang(all, part.sounds!.warns!), rang(all, part.sounds!.comes!)]).toEqual([1, 1]); });
	test.each(part.pieces.map((o, i) => [o.enemy, o.without, i] as const))('without the %s, what comes out is a %s', (_, without, i) => {
		const { s, here } = set();
		take(s, here, i);
		run(s, 1 / 60);
		expect(missing(sim(s), here.now.set!)).toEqual([i]);
		expect(out(s, here).made.map((e) => e.kind)).toEqual([without]);
	});
	test('makes nothing of a set with two gone, or all of them', () => {
		for (const gone of [[0, 1], [1, 2], [0, 2], [0, 1, 2]]) { const { s, here } = set(); take(s, here, ...gone); const { made, all } = out(s, here); expect([gone, made, rang(all, part.sounds!.over!)]).toEqual([gone, [], 1]); }
	});
	test('stops bringing them while there are enough about, and starts again', () => {
		const { s, here } = due();
		for (let i = 0; i < part.most; i++) here.now.made.push({ id: put(s, part.whole, 300 + i * 20, 200, { stun: 1e6 }).id });
		run(s, 5);
		expect(here.now.set).toBeNull();
		f(s).growth = f(s).growth.filter((e) => e.id !== here.now.made[0]!.id);
		run(s, part.every + 0.1);
		expect(here.now.set).not.toBeNull();
	});
	test('waits while everything\'s stopped', () => { const { s, here } = set(), { x } = here.now.set!; f(s).froze = f(s).time + 5; run(s, 2); expect(here.now.set!.x).toBe(x); });
	test('has nothing on it once the lights are on', () => { const { s, here } = set(); light(s); expect([here.now.set, here.now.works]).toEqual([null, null]); });
});

describe('it never does anything to her', () => {
	test('nothing it does is dangerous, wherever she is', () => { const { s } = set(); expect(soon(sim(s), f(s).player)).toEqual([]); });
	test('it doesn\'t move her or hurt her, up against the belt, in front of the machine and under the shutter', () => {
		const press = plant.things.find((t) => t.thing === part.press)!.box!, belt = plant.things.find((t) => t.thing === part.belt)!.box!;
		for (const [x, y] of [[320, belt[3] + 1], [420, belt[3] + 1], [part.to + 12, press[3] + 1], [part.out.x, part.out.y]] as const) {
			const { s, here, p } = set();
			take(s, here, 0, 1);
			place(s, x, y);
			for (let t = 0; t < 14; t += 1 / 60) { f(s).growth = f(s).growth.filter((e) => e.nest || here.now.set?.ids.includes(e.id)); run(s, 1 / 60); expect([p.x, p.y, p.vx, p.vy, p.thrown]).toEqual([x, y, 0, 0, 0]); }
			expect(s.run.log.hurtBy).toEqual({});
		}
	});
	test('she can\'t get up on the belt or in at the machine', () => {
		for (const x of [280, 400, 520]) { const { s, p } = set(), top = plant.things.find((t) => t.thing === part.belt)!.box![3]; place(s, x, 130); run(s, 2, { ...STILL, y: -1 }); expect(p.y).toBeGreaterThanOrEqual(top); }
	});
	test('she can walk out from under what comes out before it can do anything', () => {
		const { s, here, p } = set();
		while (here.now.works === null || here.now.works > 0.1) run(s, 1 / 60);
		place(s, part.out.x, part.out.y);
		while (here.now.set) run(s, 1 / 60);
		run(s, 1, { ...STILL, x: -1, y: 1 });
		expect(off(p, f(s).growth.find((e) => e.kind === part.whole)!)).toBeGreaterThan(40);
		expect(s.run.log.hurtBy).toEqual({});
	});
});

describe('what she shoots at', () => {
	/** Her with one of the weapons at so far down the room, with all three pieces in reach and a nest that's nearer than any of them. */
	const armed = (weapon: string, y: number) => {
		const all = set(), { s, here } = all, lot = here.now.set!;
		s.run.weapon = weapon;
		place(s, along(part, lot, 1) + 6, y);
		const nest = put(s, 'nest', f(s).player.x + 24, y + 16, { health: 1e6, full: 1e6, nest: true, timer: 1e6, second: 1e6 }), pieces = lot.ids.map((id) => f(s).growth.find((e) => e.id === id)!);
		return { ...all, nest, pieces };
	};
	const hurt = (all: readonly Growth[]) => all.some((e) => e.health < e.full);
	/** Enough walking on the spot to have something to let go of, and then stopping. */
	const fires = (s: Shift, seconds: number) => { const { x, y } = f(s).player; run(s, 0.8, (t: number) => { place(s, x, y); return { ...STILL, x: t % 0.4 < 0.2 ? 1 : -1 }; }); place(s, x, y); run(s, seconds); };
	test.each(WEAPONS)('is what\'s on the belt from anywhere over the line, with the %s', (weapon) => {
		for (const y of [113, 118, part.line - 1]) { const { s, pieces } = armed(weapon, y); expect(pieces).toContain(nearest(sim(s), f(s).player, 90)); fires(s, 0.7); expect([weapon, y, hurt(pieces)]).toEqual([weapon, y, true]); }
	});
	test.each(WEAPONS)('is never that from below it, however near they are and with nothing else about, with the %s', (weapon) => {
		for (const y of [part.line, part.line + 8]) {
			const { s, pieces, nest } = armed(weapon, y);
			fires(s, 0.7);
			expect([weapon, y, hurt(pieces)]).toEqual([weapon, y, false]);
			expect(nearest(sim(s), f(s).player, 190)).toBe(nest);
			f(s).growth = f(s).growth.filter((e) => e !== nest);
			expect(nearest(sim(s), f(s).player, 190)).toBeNull();
		}
	});
	test('changes as she steps over it, water and all', () => {
		const { s, nest, pieces } = armed('fire-hose', part.line + 1), p = f(s).player;
		fires(s, 0.3);
		expect([p.jet!.on === nest.id, hurt(pieces)]).toEqual([true, false]);
		place(s, p.x, part.line - 6);
		run(s, 1 / 60);
		expect(pieces.map((e) => e.id)).toContain(p.jet!.on);
		place(s, p.x, part.line + 1);
		run(s, 1 / 60);
		expect(p.jet!.on).toBe(nest.id);
	});
	test('is whatever\'s nearest over there too, once there\'s nothing on the belt in reach', () => { const { s, here, nest } = armed('rivet-gun', 118); here.now.set!.ids.forEach((id) => { f(s).growth = f(s).growth.filter((e) => e.id !== id); }); expect(nearest(sim(s), f(s).player, 190)).toBe(nest); });
	test('one off the belt is within reach of somebody standing in front of it, with any weapon, in time for it to count', () => {
		for (const weapon of WEAPONS) for (const i of [0, 1, 2]) {
			const { s, here } = set();
			s.run.weapon = weapon;
			const e = f(s).growth.find((g) => g.id === here.now.set!.ids[i])!;
			// Up and down beside it, stopping as she gets there, which is how either of them does its worst.
			for (let t = 0; e.health > 0 && here.now.set?.ids[i] === e.id; t += 1 / 60) { place(s, e.x + (t % 1.4 < 0.7 ? 1 : 0) * Math.sin(t * 9) * 12, part.line - 4); run(s, 1 / 60, t % 1.4 < 0.7 ? { ...STILL, x: 0.2 } : STILL); }
			// The next one along gets some of it now and then.
			expect([weapon, missing(sim(s), here.now.set!)]).toEqual([weapon, expect.arrayContaining([i])]);
		}
	});
});

describe('what comes out', () => {
	/** One of these just come out, with her in front of it and a long way off. */
	const made = (kind: string) => { const { s, here, p } = set(), i = names.indexOf(kind); if (i >= 0) take(s, here, i); const [e] = out(s, here).made; return { s, here, p, e: e! }; };
	const path = (s: Shift, e: Growth, seconds: number) => { const from = { x: e.x, y: e.y }; run(s, seconds); return off(from, e); };
	const [small, flat, blind] = names as [string, string, string];
	test('with no wheels it lies where it came out', () => { const { s, e } = made(flat); expect(path(s, e, 6)).toBeLessThan(1); });
	test('with no lights it goes in a straight line, wherever she is, and turns when it gets to a wall', () => {
		const { s, e, p } = made(blind);
		run(s, 1);
		const [x, y] = [e.x, e.y];
		run(s, 0.5);
		const way = Math.atan2(e.y - y, e.x - x);
		place(s, e.x + 40, e.y - 20);
		p.safe = 1e3;
		run(s, 0.3);
		expect(Math.atan2(e.y - y, e.x - x)).toBeCloseTo(way, 1);
		let far = 0;
		for (let i = 0; i < 20; i++) { const from = { x: e.x, y: e.y }; run(s, 1); far += off(from, e); }
		expect(far).toBeGreaterThan(400);
		expect([e.x > WALL - 1, e.x < f(s).width - WALL + 1, e.y > f(s).top, e.y <= f(s).bottom]).toEqual([true, true, true, true]);
	});
	test('and it drives into whatever\'s in its way, but for what\'s on the belt', () => {
		const { s, here, p, e } = made(blind), nest = put(s, 'nest', 0, 0, { health: 200, full: 200, nest: true, timer: 1e6, second: 1e6 });
		run(s, 1);
		const [wx, wy] = here.now.made.find((o) => o.id === e.id)!.way!;
		Object.assign(nest, { x: e.x + wx * 34, y: e.y + wy * 34 });
		// None of it's hers.
		p.fire = 1e6;
		const all = run(s, 1.2);
		expect(rang(all, part.sounds!.rams!)).toBe(1);
		expect(nest.health).toBe(200 - part.rams);
		// It went back the way it came, more or less.
		const [x, y] = here.now.made.find((o) => o.id === e.id)!.way!;
		expect(x * wx + y * wy).toBeLessThan(0);
		expect(e.health).toBeGreaterThan(0);
	});
	test('with no door it\'s small, and there\'s nothing in front of it', () => { const c = fightContent.enemies[small]!; expect([c.guard, c.size < WHOLE.size, c.health < WHOLE.health / 4]).toEqual([undefined, true, true]); });
	test('any of them is less trouble than a whole one', () => { for (const id of names) expect(fightContent.enemies[id]!.health).toBeLessThan(WHOLE.health); });
	test('a shock does less to one that\'s on tires', () => {
		const { s, e } = made(part.whole), { health } = e;
		hit(sim(s), e, 5, { touch: 'shock' });
		expect(health - e.health).toBeCloseTo(5 * WHOLE.rubber!, 5);
	});
});

describe('going out and coming back', () => {
	/** Out of the room and straight back into it. */
	const trip = (s: Shift) => { leaveRoom(s.run, f(s)); goIn(s.content, s.run, 'assembly-line', null); for (const e of f(s).growth) if (e.nest) Object.assign(e, { timer: 1e6, second: 1e6 }); Object.assign(f(s), { nextWave: 1e6, coming: [] }); f(s).player.fire = 1e6; return hereOf(s, 'makes'); };
	const loose = part.pieces.map((o) => o.enemy);
	test('leaves nothing standing at the belt but what\'s on it, however often', () => {
		const { s } = at('makes') as { s: Shift };
		s.run.health = s.run.full = 1e6;
		for (let i = 0; i < 6; i++) {
			const here = trip(s);
			for (let t = 0; t < 4; t += 1 / 60) { run(s, 1 / 60); expect(f(s).growth.filter((e) => loose.includes(e.kind) && !here.now.set?.ids.includes(e.id))).toEqual([]); }
		}
	});
	test('still knows what it made, so there are never more than there would be', () => {
		const { s } = at('makes') as { s: Shift }, all = [part.whole, ...names];
		s.run.health = s.run.full = 1e6;
		for (let i = 0; i < 9; i++) { trip(s); place(s, 90, 190); run(s, 9); expect(f(s).growth.filter((e) => all.includes(e.kind)).length).toBeLessThanOrEqual(part.most); }
	});
	test('and one with no lights still can\'t see her', () => {
		const { s, here } = set(), i = part.pieces.findIndex((o) => o.blind);
		take(s, here, i);
		out(s, here);
		for (let n = 0; n < 3; n++) {
			const now = trip(s).now, e = f(s).growth.find((o) => o.kind === names[i])!;
			run(s, 0.6);
			const [x, y] = now.made.find((o) => o.id === e.id)!.way!, from = { x: e.x, y: e.y };
			// Wherever she is, it's off the way it was going.
			place(s, e.x - x * 60, Math.min(f(s).bottom - 4, Math.max(f(s).top + 40, e.y - y * 60)));
			run(s, 0.25);
			expect((e.x - from.x) * x + (e.y - from.y) * y).toBeGreaterThan(5);
		}
	});
});

test('two of what it makes don\'t stand on top of each other', () => {
	const { s, here, p } = due();
	for (let i = 0; i < 4; i++) here.now.made.push({ id: put(s, part.whole, 300 + i, 180 + i, { timer: 1e6 }).id });
	here.now.rests = 1e6;
	Object.assign(p, { safe: 1e6, fire: 1e6 });
	place(s, 120, 180);
	run(s, 3);
	const all = f(s).growth.filter((e) => e.kind === part.whole);
	for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, (a.y - b.y) * 2)).toBeGreaterThan(18);
});

describe('bots', () => {
	test('stand in front of a piece while they\'re all there, and leave it once one\'s gone', () => {
		const { s, here } = set();
		place(s, 380, 150);
		const [spot] = helps(sim(s));
		expect(spot).toMatchObject({ x: expect.any(Number), y: part.row + 10 });
		expect(spot!.x).toBeGreaterThan(part.to);
		take(s, here, 1);
		expect(helps(sim(s))).toEqual([]);
	});
	test('don\'t start on one they can\'t get off in time', () => { const { s, here } = set(); place(s, 60, 200); here.now.set!.x = part.to - 60; run(s, 1 / 60); expect(helps(sim(s))).toEqual([]); });
});

test('as she comes in there\'s a set nearly at the machine, and she sees what it makes of it', () => {
	const { s, here } = at('makes') as { s: Shift; here: Doing };
	f(s).growth = f(s).growth.filter((e) => e.nest || here.now.set!.ids.includes(e.id));
	for (const n of f(s).growth) if (n.nest) Object.assign(n, { timer: 1e6, second: 1e6 });
	let t = 0;
	for (; here.now.last === undefined && t < 20; t += 1 / 60) run(s, 1 / 60);
	expect([here.now.last, t < 9]).toEqual(['made', true]);
	expect(f(s).growth.some((e) => e.kind === part.whole)).toBe(true);
	// In sight from where she starts, on the smallest screen there is.
	expect(part.out.x).toBeLessThan(310);
});

describe('one that\'s in the wrong place', () => {
	const why = (more: Partial<Makes>, room: Room | null = plant) => wrong(fightContent, { ...part, ...more }, room).join();
	test('says so', () => {
		expect(why({})).toBe('');
		expect(why({ whole: 'horse' })).toMatch(/horse/);
		expect(why({ pieces: [{ enemy: CRAWLER, without: part.whole }] })).toMatch(/rooted and harmless/);
		expect(why({ belt: 'bumper' })).toMatch(/one of the room's things/);
		expect(why({ to: plant.width - 80 })).toMatch(/no room for a belt/);
		expect(why({ first: plant.width })).toMatch(/past the end/);
		expect(why({ out: { x: 219, y: part.row - 10 } })).toMatch(/isn't the floor/);
		expect(why({ line: part.row + 2 })).toMatch(/nowhere to stand/);
		expect(why({}, null)).toMatch(/goes in a room/);
	});
});
