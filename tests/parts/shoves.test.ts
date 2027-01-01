import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import type { Shoves } from '../../src/rules/parts/shoves.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { did, f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const cart = (at: [number, number][]): Shoves => ({ do: 'shoves', thing: 'market-cart', at, long: 40, wide: 26, speed: 210, takes: 0.7, damage: 6, harm: 32 });
/** Up to three of them, wherever in the room there's somewhere for one. */
everywhere((room) => {
	const all: [number, number][] = [];
	// Past any wall that's built on to the left-hand end, so a cart can't shut her into the corner behind it.
	const clear = Math.max(60, ...room.things.flatMap(({ box }) => (box && box[0] <= 0 ? [box[2] + 40] : [])));
	for (let y = room.top + 24; y < room.bottom - 8; y += 9) for (let x = clear; x < room.width - 60; x += 25) if (all.length < 3 && !wrong(fightContent, cart([...all, [x, y]]), room).length) all.push([x, y]);
	return cart(all);
});

describe('carts to shove', () => {
	/** With one cart in the middle of the floor, and one nest a long way off that won't stop her. */
	const alone = (x = 280, y = 146) => {
		const { s, here } = at('shoves');
		Object.assign(f(s), { growth: [], things: [] });
		put(s, 'nest', 30, f(s).top + 4, { health: 1e6, nest: true, timer: 1e6, second: 1e6 });
		here.now.carts = [{ x, y, speed: 0, rolls: false, hers: false, hit: [], leans: 0, pressed: 0, way: 1 }];
		f(s).player.safe = 0;
		return { s, here, c: here.now.carts[0]! };
	};
	/** On her feet, so she isn't firing, and never far from where she was. */
	const paces = (t: number) => ({ x: Math.sin(t * 9) / 2, y: 0 });
	const right = { ...STILL, x: 1 }, left = { ...STILL, x: -1 };

	test('she leans on one end, and it rolls away from her until it hits something', () => {
		for (const way of [1, -1]) {
			const { s, c, here } = alone();
			place(s, c.x - way * 40, c.y);
			const all = run(s, 0.6, way > 0 ? right : left);
			expect(Math.sign(c.speed)).toBe(way);
			expect(c.hers).toBe(true);
			all.push(...run(s, 3));
			expect(c.speed).toBe(0);
			expect((c.x - 280) * way).toBeGreaterThan(150);
			// It comes back a bit, so there's room to get behind it.
			const wall = way > 0 ? f(s).width - 14 : 14;
			expect(Math.abs(wall - c.x) - here.part.long / 2).toBeGreaterThan(20);
			expect([rang(all, here.part.sounds!.comes!), rang(all, here.part.sounds!.over!)]).toEqual([1, 1]);
		}
	});
	test('from its side it takes longer, and goes away from the end she\'s nearer', () => {
		for (const [off, way] of [[-8, 1], [8, -1]] as const) for (const up of [1, -1]) {
			const { s, c } = alone();
			place(s, c.x + off, c.y + up * 20);
			run(s, 0.35, { ...STILL, y: -up });
			expect(c.speed).toBe(0);
			run(s, 0.6, { ...STILL, y: -up });
			expect(Math.sign(c.speed)).toBe(way);
		}
	});
	test('walking by it, or standing at the end of it, does nothing', () => {
		const { s, c } = alone();
		place(s, c.x - 60, c.y + 14);
		run(s, 1.4, right);
		expect(f(s).player.x).toBeGreaterThan(c.x + 20);
		place(s, c.x - 24, c.y);
		run(s, 2);
		expect([c.x, c.speed]).toEqual([280, 0]);
	});
	test('she can dash into one', () => { const { s, c } = alone(); place(s, c.x - 34, c.y); run(s, 0.1, { ...right, dash: true }); expect(c.speed).toBeGreaterThan(0); });
	test('it hurts a nest, knocks down growth on the way and never hurts her', () => {
		const { s, c, here: { part } } = alone(), nest = put(s, 'nest', 480, c.y, { health: 500, timer: 1e6, second: 1e6 }), e = put(s, CRAWLER, 380, c.y, { health: 50, stun: 1e6 }), was = s.run.health;
		place(s, c.x - 26, c.y);
		run(s, 0.3, right);
		// Walking, so she isn't firing.
		run(s, 2, left);
		expect([500 - nest.health, 50 - e.health]).toEqual([part.harm, part.damage]);
		expect(s.run.health).toBe(was);
		expect(c.x).toBeLessThan(480 - part.long / 2);
	});
	test('it rolls on past a nest it finishes off', () => {
		const { s, c } = alone();
		put(s, 'nest', 420, c.y, { health: 5, timer: 1e6, second: 1e6 });
		place(s, c.x - 26, c.y);
		run(s, 0.3, right);
		run(s, 2);
		expect(c.x).toBeGreaterThan(f(s).width - 90);
	});
	test('the next one takes it from there', () => {
		const { s, c, here } = alone(), next = { ...structuredClone(c), x: 400 };
		here.now.carts.push(next);
		place(s, c.x - 26, c.y);
		run(s, 0.3, right);
		run(s, 2.5);
		expect(c.x).toBeLessThan(400);
		expect(next.x).toBeGreaterThan(f(s).width - 90);
	});
	test('it goes through whatever it breaks', () => {
		const { s, c } = alone(), breaks = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.breaks?.some((b) => b.do === 'scatter'))!;
		f(s).things.push({ id: 1e4, kind: breaks, x: 370, y: c.y, size: 11, health: 3, left: null, live: null, spent: 0 });
		place(s, c.x - 26, c.y);
		const all = [...run(s, 0.3, right), ...run(s, 2)];
		expect(did(all, 'break')).toBe(1);
		expect(c.x).toBeGreaterThan(f(s).width - 90);
	});
	describe('growth', () => {
		/** Some of it, held up by one that's between it and her. */
		const held = (many: number, kind = CRAWLER) => { const all = alone(); place(all.s, 200, all.c.y); for (let i = 0; i < many; i++) put(all.s, kind, all.c.x + 26 + i, all.c.y + (i % 3) - 1, { health: 1e3, stun: 0 }); return all; };
		test('shoves one at her, and she can hear it and see it coming', () => {
			const { s, c, here } = held(2), before = s.run.health, sounds = [], all = () => sim(s);
			let warned = 0;
			for (let t = 0; t < 4 && !c.rolls; t += 1 / 60) { sounds.push(...run(s, 1 / 60)); if (soon(all(), f(s).player).length) warned += 1 / 60; }
			expect([c.speed < 0, c.hers]).toEqual([true, false]);
			expect(rang(sounds, here.part.sounds!.warns!)).toBeGreaterThan(0);
			expect(warned).toBeGreaterThan(0.4);
			expect(soon(all(), f(s).player)[0]!.left).toBeGreaterThan(0);
			expect(soon(all(), { x: 200, y: c.y + 30 })).toEqual([]);
			run(s, 1);
			expect(s.run.health).toBe(before - 1);
			// It stops at her.
			expect(c.x).toBeGreaterThan(f(s).player.x);
		});
		test('and she can dash it straight back', () => {
			const { s, c, here: { part } } = held(1), e = f(s).growth.at(-1)!, before = s.run.health;
			for (let t = 0; t < 4 && !(c.rolls && c.x < f(s).player.x + 50); t += 1 / 60) run(s, 1 / 60);
			expect(c.hers).toBe(false);
			run(s, 0.1, { ...right, dash: true });
			expect([Math.sign(c.speed), c.hers, s.run.health]).toEqual([1, true, before]);
			run(s, 1);
			expect(1e3 - e.health).toBeGreaterThanOrEqual(part.damage);
		});
		test('is never held up by one for long', () => {
			for (const y of [0, 20, -20]) for (const kind of [CRAWLER, 'small-fry']) {
				const { s, c, here } = alone(), e = put(s, kind, c.x + (y ? 2 : 30), c.y - y, { health: 1e3, stun: 0 }), { x } = c;
				s.run.health = s.run.full = 99;
				place(s, y ? x : 200, c.y + y);
				let near = Infinity, shoved = false;
				for (let t = 0; t < 9; t += 1 / 60) { run(s, 1 / 60, paces(t)); near = Math.min(near, Math.hypot(e.x - f(s).player.x, e.y - f(s).player.y)); shoved ||= c.speed !== 0; }
				expect([shoved, near < 14 || s.run.health < 99], `${kind} from ${y}, ${here.part.takes}`).toEqual([true, true]);
			}
		});
	});
	test('nothing\'s spat through one', () => {
		const { s, c } = alone();
		place(s, c.x - 40, c.y);
		f(s).spits.push({ x: c.x + 60, y: c.y, vx: -90, vy: 0, left: 5, by: 'nest' });
		const { health } = s.run;
		run(s, 2);
		expect([s.run.health, f(s).spits.length]).toEqual([health, 0]);
	});
	test('one that\'s up against the end of the room lets her round it, or goes the other way', () => {
		for (const way of [1, -1]) {
			const { s, c } = alone(), x = c.x = way > 0 ? f(s).width - 34 : 34;
			place(s, x - way * 24, c.y);
			run(s, 1.5, { ...STILL, x: way });
			expect((f(s).player.x - x) * way).toBeGreaterThan(0);
			// Behind it there's nowhere it could hold her.
			run(s, 1.5, { ...STILL, x: -way });
			expect((f(s).player.x - x) * way).toBeLessThan(0);
		}
	});
	test('with the lights on it still rolls', () => { const { s, c } = alone(); light(s); place(s, c.x - 26, c.y); run(s, 0.5, right); expect(c.speed).toBeGreaterThan(0); });
	test('bots know where to stand for it, and get there', () => {
		const { s, here } = at('shoves'), { carts } = here.now;
		f(s).growth = f(s).growth.filter((e) => e.nest);
		const steps = run(s, 0.1);
		expect(steps).toBeDefined();
		for (let t = 0; t < 12 && !carts.some((c) => c.hers); t += 1 / 60) { const p = f(s).player, [to] = helps(sim(s)), d = Math.hypot(to!.x - p.x, to!.y - p.y) || 1; run(s, 1 / 60, { ...STILL, x: (to!.x - p.x) / d, y: (to!.y - p.y) / d }); }
		expect(carts.some((c) => c.hers)).toBe(true);
	});
});

describe('up at the market', () => {
	const room = fightContent.rooms[Object.keys(fightContent.rooms).find((r) => fightContent.rooms[r]!.kind === 'beyond' && fightContent.rooms[r]!.does?.some((p) => p.do === 'shoves'))!]!, part = partOf(room, 'shoves');
	test('every nest has one that\'d roll into it, whichever nests there are', () => {
		for (const nest of room.nests!.at!) expect(part.at.some(([x, y]) => Math.abs(y - nest.y) < 6 && Math.abs(x - nest.x) > 60)).toBe(true);
	});
	test('it and that nest are in sight as she comes in, and clear of the buttons, on the smallest phone', () => {
		const buttons = 310, { start } = room, nest = room.nests!.at![0]!, first = part.at.find(([x, y]) => Math.abs(y - start!.y) < 6 && x > start!.x)!;
		expect(first[0]).toBeLessThan(nest.x);
		expect(nest.x).toBeLessThan(buttons);
		expect(nest.y).toBe(first[1]);
	});
	test('she comes in right behind one that goes into the nearest', () => {
		const s = arrive('place-haecl'), here = hereOf(s, 'shoves');
		run(s, 1.5, { ...STILL, x: 1 });
		expect(here.now.carts.filter((c) => c.hers)).toHaveLength(1);
	});
	test('what\'s to be taken home is behind one, and can\'t be reached until it\'s been moved', () => {
		const { x, y, reach } = room.uses!.find((u) => u.does === 'take')!, there = (moved: boolean) => {
			const s = arrive('place-haecl');
			light(s);
			if (moved) Object.assign(hereOf(s, 'shoves').now.carts[1]!, { x: 380 });
			place(s, x, y + 50);
			for (const way of [0, 0.4, -0.4]) { place(s, x + way * 60, y + 50); run(s, 0.45, { ...STILL, x: -way, y: -1 }); if (Math.hypot(f(s).player.x - x, f(s).player.y - y) < reach) return true; }
			return false;
		};
		expect([there(false), there(true)]).toEqual([false, true]);
	});
	test('and once it\'s been moved, she can always get out again', () => {
		const { x, y } = room.uses!.find((u) => u.does === 'take')!;
		for (const at of [x, x - 12, x + 12, x + 30, x - 30]) {
			const s = arrive('place-haecl');
			light(s);
			Object.assign(hereOf(s, 'shoves').now.carts[1]!, { x: Math.min(526, at) });
			place(s, x, y);
			for (let t = 0; t < 4 && f(s).player.y < 145; t += 1 / 60) run(s, 1 / 60, { ...STILL, y: 1 });
			expect(f(s).player.y, `with it at ${at}`).toBeGreaterThan(140);
		}
	});
});

describe('one that\'s in the wrong place', () => {
	const why = (at: [number, number][], more: Partial<Room> = {}) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, market: { ...fightContent.rooms.market!, ...more, does: [cart(at)] } } }, REAL).join('\n');
	test('is off the floor', () => { expect(why([[20, 146]])).toMatch(/on the floor/); expect(why([[280, 86]])).toMatch(/on the floor/); });
	test('is on top of another, a nest or a thing', () => { expect(why([[280, 146], [300, 150]])).toMatch(/two of its/); expect(why([[90, 106]])).toMatch(/a nest is in the way/); expect(why([[348, 184]])).toMatch(/is in its/); });
	test('is out on the line', () => expect(wrong(fightContent, cart([[280, 146]]), null).join()).toMatch(/goes in a room/));
});
