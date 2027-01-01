import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, lines, REAL } from '../src/content/index.ts';
import type { Breaking, FightContent } from '../src/rules/content.ts';
import { mix } from '../src/rules/growth.ts';
import { STEP } from '../src/rules/fight.ts';
import { hit } from '../src/rules/hits.ts';
import type { Shift } from '../src/rules/shift.ts';
import { clearOf, strikeThing } from '../src/rules/surroundings.ts';
import { across, atGap, loadsOf, nextCars } from '../src/rules/cars.ts';
import { board, COIL, did, empty, f, HOME, put, RIVET, run, start, stations, STILL, thing, away, alongFront } from './rules.ts';

describe('cars', () => {
	test('a real car is the same inside for everyone, whichever train it\'s on', () => {
		const inside = (car: string, seed: number, trip: string) => { const s = start(RIVET, { seed }); board(s, { trip, cars: [car] }); return f(s).room; };
		const cars = Array.from({ length: 40 }, (_, i) => `${700 + i}`), rooms = cars.map((c) => inside(c, 1, 'a'));
		expect(cars.map((c) => inside(c, 99, 'b'))).toEqual(rooms);
		expect(new Set(rooms).size).toBeGreaterThan(3);
	});
	const SIX = ['0700', '0701', '0702', '0703', '0704', '0705'], alone = (car: string) => { const t = start(); board(t, { cars: [car] }); return f(t).room; };
	test('the doorway you walk through is the car you get, whichever way the train is going', () => {
		for (const direction of [0, 1] as const) for (const door of [0, 1]) for (const trip of ['a', 'b', 'c']) {
			const s = start(), [front, back] = atGap(trip, 6, HOME), { doors } = fightContent.rooms[f(s).room]!;
			f(s).player.x = doors![door]!;
			f(s).nextWave = 1e6;
			run(s, 2, { x: 0, y: -1, doors: 2 });
			expect(s.run.phase).toBe('boarding');
			s.board({ trip, service: trip, direction, to: stations.at(direction ? -1 : 0)!, load: 'busy', cars: SIX }, 90);
			// Its front is on the right on the way to the end of the line.
			expect(s.run.train!.at).toBe((door === 1) === (direction === 1) ? front : back);
			expect(f(s).room).toBe(alone(SIX[s.run.train!.at]!));
		}
	});
	test('it\'s the same two cars for everyone, and every car of a train gets its turn', () => {
		const pairs = Array.from({ length: 60 }, (_, i) => atGap(`8066${2500 + i}`, 6, HOME));
		expect(new Set(pairs.flat()).size).toBe(6);
		for (const [a, b] of pairs) expect(b).toBe(a! + 1);
		expect(atGap('one', 1, 3)).toEqual([0]);
	});
	test('at a stop you can step into the nearest cars you haven\'t been in', () => {
		const same = Array<string>(6).fill('busy');
		expect(nextCars(same, 2, [2])).toEqual([1, 3]);
		expect(nextCars(same, 0, [0])).toEqual([1, 2]);
		expect(nextCars(same, 3, [2, 3])).toEqual([1, 4]);
		// The last one she hasn't seen, and then all of them again.
		expect(nextCars(same, 4, [0, 1, 2, 3, 4])).toEqual([3, 5]);
		expect(nextCars(same, 5, [0, 1, 2, 3, 4, 5])).toEqual([3, 4]);
		// Green Line trains have two cars, and the Mattapan Line's have one.
		expect([nextCars(['busy', 'busy'], 1, [1]), nextCars(['busy'], 0, [0])]).toEqual([[0], [0]]);
	});
	test('and they aren\'t both as full, if there\'s one that isn\'t', () => {
		expect(nextCars(['busy', 'packed', 'busy', 'packed', 'busy', 'quiet'], 2, [2])).toEqual([0, 1]);
		expect(nextCars(['quiet', 'packed', 'busy', 'packed', 'packed', 'quiet'], 2, [0, 2])).toEqual([1, 5]);
	});
	test('they\'re listed as they stand, with the front on the right on the way to the end of the line', () => {
		expect([across([1, 3], 1), across([1, 3], 0)]).toEqual([[3, 1], [1, 3]]);
	});
	test('and the one you pick is the one you get', () => {
		for (const pick of [0, 1]) {
			const s = start();
			board(s, { cars: SIX, loads: ['quiet', 'busy', 'packed', 'quiet', 'busy', 'packed'] });
			Object.assign(f(s), { left: 0, growth: [], nextWave: 1e6, jolt: null });
			for (let i = 0; i < 300 && s.run.phase === 'fight'; i++) run(s, 0.1);
			while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
			const { steps } = s, was = s.run.train!.at, car = steps[pick]!;
			expect(steps.map((c) => c.at)).not.toContain(was);
			s.ride(90, car.at);
			expect(s.run.train).toMatchObject({ at: car.at, load: car.load, been: [was, car.at] });
			expect([car.number, f(s).room, f(s).load]).toEqual([SIX[car.at], alone(SIX[car.at]!), fightContent.shifts.loads[car.load]!.growth]);
			expect(s.steps).toEqual([]);
		}
	});
	test('the cars are as full as the feed says, and otherwise no two in a row are the same', () => {
		const levels = Object.keys(fightContent.shifts.loads), deal = (trip: string, load: string, known: (string | null)[] = []) => loadsOf(levels, trip, load, 6, known);
		expect(deal('x', 'quiet', ['packed', 'packed', 'busy', 'busy', 'quiet', 'quiet'])).toEqual(['packed', 'packed', 'busy', 'busy', 'quiet', 'quiet']);
		const seen = new Set<string>();
		for (let i = 0; i < 80; i++) for (const load of levels) {
			const cars = deal(`t${i}`, load, [null, 'busy']);
			expect(cars[1]).toBe('busy');
			cars.forEach((c, k) => { if (k) expect(c).not.toBe(cars[k - 1]); seen.add(`${load}/${c}`); });
			// A quiet train has no packed cars, unless the feed says it does.
			expect([load, cars.includes(load === 'quiet' ? 'packed' : load === 'packed' ? 'quiet' : 'nothing')]).toEqual([load, false]);
		}
		expect(seen.size).toBe(7);
	});
	test('the train brakes once on the way and once at the stop, with a second\'s warning', () => {
		const s = start(), brakes: number[] = [], warnings: number[] = [];
		board(s, {}, 90);
		for (let i = 0; i < 400 && s.run.phase === 'fight'; i++) {
			Object.assign(f(s), { nextWave: 1e6, growth: [], spits: [] });
			const happened = run(s, 0.1), t = f(s).time;
			if (did(happened, 'warning')) warnings.push(t);
			if (did(happened, 'brake')) brakes.push(t);
		}
		expect(brakes).toHaveLength(2);
		expect(brakes[0]).toBeGreaterThan(30 * 0.35);
		expect(brakes[0]).toBeLessThan(30 * 0.6 + 1.5);
		expect(brakes[1]).toBeGreaterThan(29.5);
		brakes.forEach((t, i) => expect(t - warnings[i]!).toBeCloseTo(1, 0));
	});
});

describe('what stands in the way', () => {
	test('nobody gets stuck between something solid and the end of the room', () => {
		for (const from of [90, 170]) for (const x of [22, 438]) {
			const s = empty(), p = f(s).player;
			f(s).width = 460;
			thing(s, 'shut-passage', x === 22 ? 32 : 428, 124);
			Object.assign(p, { x, y: from });
			run(s, 3, (_t) => ({ x: x === 22 ? -0.4 : 0.4, y: Math.sign(124 - p.y) }));
			expect([p.x, Math.sign(p.y - 124), Math.hypot(p.x - f(s).things[0]!.x, p.y - 124) > 21.9]).toEqual([x, Math.sign(from - 124), true]);
		}
	});
	test('pushing into the corner beside something solid holds her still', () => {
		for (const [x, way] of [[14, -1], [446, 1]] as const) for (const [y, down] of [[95, 1], [155, -1]] as const) {
			const s = empty(), p = f(s).player, seen = new Set<string>();
			f(s).width = 460;
			thing(s, 'shut-passage', way < 0 ? 32 : 428, 124);
			Object.assign(p, { x, y });
			const push = { x: way * 0.7, y: down * 0.7 };
			run(s, 2, push);
			run(s, 0.5, () => { seen.add(`${p.x.toFixed(2)} ${p.y.toFixed(2)}`); return push; });
			expect([...seen]).toHaveLength(1);
		}
	});
	test('nobody walks through something solid', () => {
		const s = empty(), p = f(s).player;
		thing(s, 'pole', p.x + 30, p.y);
		run(s, 1, { x: 1, y: 0 });
		expect(p.x).toBeLessThan(224 + 30);
		const pole = f(s).things[0]!, e = put(s, 'crawler', pole.x + 1, pole.y, { stun: 9 });
		p.fire = 1e6;
		run(s, 0.02);
		expect(Math.hypot(e.x - pole.x, e.y - pole.y)).toBeGreaterThan(pole.size + 2);
	});
	test('what rolls goes on when the train brakes, and hits each thing in its way once', () => {
		const [ball] = Object.entries(fightContent.things).find(([, t]) => t.rolls && !t.health)!, s = empty(), p = f(s).player;
		Object.assign(p, { x: 400, y: 96, fire: 1e6 });
		thing(s, ball, 100, 150);
		const near = put(s, 'crawler', 160, 150), other = put(s, 'crawler', 160, 110);
		run(s, 0.5);
		expect(f(s).things[0]!.x).toBe(100);
		f(s).braking = 0.01;
		run(s, 4);
		expect([f(s).things[0]!.x > 200, 50 - near.health, 50 - other.health]).toEqual([true, fightContent.things[ball]!.rolls!.damage, 0]);
		expect(f(s).things[0]!.rolling).toBeUndefined();
	});
	test('what was full leaves it on the floor when it breaks', () => {
		const full = Object.entries(fightContent.things).filter(([, t]) => t.breaks?.some((b) => b.do === 'spill'));
		expect(full.length).toBeGreaterThan(0);
		for (const [kind, { breaks }] of full) {
			const s = empty(), spill = breaks!.find((b) => b.do === 'spill')!;
			thing(s, kind, 100, 110);
			strikeThing({ run: s.run, fight: f(s), content: fightContent } as never, f(s).things[0]!, 'both', 99);
			run(s, 0.02);
			expect([kind, f(s).things.map((t) => [t.kind, t.size])]).toEqual([kind, [[(spill as { leaves: string }).leaves, (spill as { size: number }).size]]]);
		}
	});
	test('water never runs past the edge of the floor, however near it to a wall it was', () => {
		const spills = (kind: string) => fightContent.things[kind]!.breaks?.filter((b) => b.do === 'spill' || b.do === 'gushes').length;
		let poured = 0;
		for (const [id, room] of Object.entries(fightContent.rooms).filter(([, r]) => r.things)) for (const at of room.things!) if (at.thing && spills(at.thing)) {
			const s = empty(), fight = f(s);
			Object.assign(fight, { width: room.width ?? fight.width, top: room.top ?? fight.top, bottom: room.bottom ?? fight.bottom });
			thing(s, at.thing, at.x!, at.y!);
			strikeThing({ run: s.run, fight, content: fightContent } as never, fight.things[0]!, 'both', 99);
			for (const t of fight.things.filter((o) => fightContent.things[o.kind]!.wet)) {
				poured++;
				expect([id, at.thing, t.x - t.size >= 12, t.x + t.size <= fight.width - 12, t.y - t.size / 1.7 >= fight.top - 0.01, t.y + t.size / 1.7 <= fight.bottom + 0.01]).toEqual([id, at.thing, true, true, true, true]);
			}
		}
		expect(poured).toBeGreaterThan(8);
	});
	test('at the end of a car she stops short of the wall, and so does growth', () => {
		for (const way of [-1, 1]) {
			const s = empty(), fight = f(s);
			s.run.health = s.run.full = 1e6;
			const e = put(s, 'crawler', 224 + way * 190, 110, { stun: 0, health: 1e6, full: 1e6 });
			let out = Infinity;
			for (let i = 0; i < 6 / STEP; i++) {
				s.step({ x: way, y: 0, dash: i % 200 === 0, special: false, bait: false });
				for (const { x } of [fight.player, e]) out = Math.min(out, x, fight.width - x);
			}
			expect([fight.kind, Math.min(fight.player.x, fight.width - fight.player.x), out]).toEqual(['car', 22, 22]);
		}
	});
	test('every car can be fought in from end to end', () => {
		for (const [id, room] of Object.entries(fightContent.rooms).filter(([, r]) => r.kind === 'car')) {
			// Walking the floor in steps, going round whatever's solid.
			const stands = (room.things ?? []).flatMap((t) => ('thing' in t && fightContent.things[t.thing!]!.solid ? [{ ...t, r: (t.size ?? fightContent.things[t.thing!]!.size) + 6 }] : []));
			const open = (x: number, y: number) => x >= 22 && x <= room.width - 22 && y >= room.top + 18 && y <= room.bottom && !stands.some((t) => (t.box ? x > t.box[0] - 6 && x < t.box[2] + 6 && y > t.box[1] - 6 && y < t.box[3] + 6 : Math.hypot(t.x - x, t.y - y) < t.r)), seen = new Set<string>(), next = [[224, 124]], far = [224, 224];
			for (let r = 0; r < 60 && !open(224, next[0]![1]!); r++) next[0]![1] = 95 + r;
			for (const [x, y] of next) for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
				const [a, b] = [x! + dx!, y! + dy!], key = `${a} ${b}`;
				if (seen.has(key) || !open(a, b)) continue;
				seen.add(key);
				next.push([a, b]);
				far[0] = Math.min(far[0]!, a);
				far[1] = Math.max(far[1]!, a);
			}
			expect([id, far[0]! < 40, far[1]! > room.width - 40]).toEqual([id, true, true]);
		}
	});
	test('what\'s stacked up goes rolling off when it breaks, half of it each way, and stops at a wall', () => {
		const [stack, { breaks }] = Object.entries(fightContent.things).find(([, t]) => t.breaks?.some((b) => b.do === 'scatter'))!, { leaves, many, says } = breaks!.find((b) => b.do === 'scatter')! as Extract<Breaking, { do: 'scatter' }>, s = empty(), wall = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.stops?.includes('shots') && fightContent.things[id]!.solid && !fightContent.things[id]!.health)!;
		thing(s, wall, 300, 110, undefined, [280, 90, 320, 130]);
		thing(s, stack, 224, 112);
		strikeThing({ content: s.content, run: s.run, fight: f(s) }, f(s).things.at(-1)!, 'strike', 99);
		const said = f(s).happened.flatMap((h) => (h.type === 'voice' ? [h.says] : []));
		run(s, 6);
		const tins = f(s).things.filter((t) => t.kind === leaves);
		expect(tins.length).toBe(many);
		expect(tins.filter((t) => t.x < 224).length).toBe(many / 2);
		expect(tins.every((t) => t.x < 280 && !t.rolling)).toBe(true);
		expect(said).toEqual(says ? [says] : []);
	});
	test('a panel stops the shot that doesn\'t break it, and a pole stops none', () => {
		const hurt = (kind: string, size: number) => { const s = empty(RIVET), p = f(s).player; if (kind) thing(s, kind, p.x + 40, p.y, size); const e = put(s, 'crawler', p.x + 100, p.y); p.fire = 0; run(s, 0.02); p.fire = 1e6; run(s, 0.8); return 50 - e.health; };
		expect([hurt('', 0), hurt('pole', 3), hurt('rotten-panel', 7)]).toEqual([1, 1, 0]);
	});
	test('the coil\'s trail burns up spit, and only the coil\'s', () => {
		const spat = (weapon: string, y = 0, content = fightContent) => {
			const s = empty(weapon, content), p = f(s).player;
			Object.assign(p, { fire: 1e6, safe: 0 });
			run(s, 0.8, { x: 1, y: 0 });
			f(s).spits.push({ x: p.x - 30, y: p.y + y, vx: 74, vy: 0, left: 4, by: 'lamp-eater' });
			const arcs = did(run(s, 0.1, { x: 1, y: 0 }), 'arc');
			return [f(s).spits.length, arcs];
		};
		expect(spat(COIL)).toEqual([0, 1]);
		expect(spat(RIVET)).toEqual([1, 0]);
		// One quick step and then standing isn't a way to be safe.
		const s = empty(COIL), p = f(s).player;
		run(s, 0.05, { x: 1, y: 0 });
		expect(p.trail.length).toBeGreaterThan(0);
		run(s, 0.1);
		Object.assign(p, { safe: 0 });
		f(s).spits.push({ x: p.x - 20, y: p.y, vx: 74, vy: 0, left: 4, by: 'lamp-eater' });
		expect(did(run(s, 0.5), 'hurt')).toBe(1);
		// Not from right across the car.
		expect(spat(COIL, 30)).toEqual([1, 0]);
		// A trail only does it if its file says so.
		const plain = structuredClone(fightContent) as FightContent;
		for (const part of plain.weapons[COIL]!.moving!) delete part.burns;
		expect(spat(COIL, 0, plain)).toEqual([1, 0]);
	});
	test('a seat stops spit', () => {
		const spat = (seat: boolean) => { const s = empty(), p = f(s).player; Object.assign(p, { safe: 0, fire: 1e6 }); if (seat) thing(s, 'seat', p.x + 40, p.y); put(s, 'lamp-eater', p.x + 100, p.y, { stun: 0, stage: 1, timer: 0.01 }); run(s, 2); return s.run.health; };
		expect([spat(false), spat(true)]).toEqual([4, 5]);
	});
});

describe('growth', () => {
	test('a nest brings up more, up to a point, and throws out rings when you\'re near', () => {
		const s = empty(), p = f(s).player;
		p.fire = 1e6;
		put(s, 'nest', p.x + 120, p.y, { stun: 0, timer: 0.1, second: 0.1 });
		run(s, 0.3);
		expect(f(s).growth).toHaveLength(2);
		expect(f(s).spits).toHaveLength(9);
		for (let i = 0; i < 30; i++) { f(s).growth.forEach((e) => { e.timer = Math.min(e.timer, 0); e.health = 50; }); p.safe = 9; run(s, 0.1); }
		expect(f(s).growth.length).toBeLessThanOrEqual(11);
	});
	test('it drops health now and then', () => {
		const content: FightContent = { ...fightContent, enemies: { ...fightContent.enemies, crawler: { ...fightContent.enemies.crawler!, drops: 1 } } };
		const s = empty(COIL, content), p = f(s).player;
		p.fire = 0;
		put(s, 'crawler', p.x + 40, p.y, { health: 1 });
		run(s, 0.05);
		expect(f(s).hearts).toHaveLength(1);
		s.run.health = 3;
		run(s, 0.6, { x: 1, y: 0 });
		expect(s.run.health).toBe(4);
	});
	test('it comes up away from you, after a warning, and never too many at once', () => {
		let near = 0;
		for (let seed = 0; seed < 30; seed++) {
			const s = start(RIVET, { seed });
			board(s, { load: 'packed' });
			Object.assign(f(s), { jolt: null, nextWave: 0, things: [] });
			run(s, 0.02);
			near += f(s).coming.filter((m) => Math.hypot(m.x - f(s).player.x, m.y - f(s).player.y) < 62).length;
			expect(f(s).growth).toHaveLength(0);
			f(s).player.fire = 1e6;
			for (let i = 0; i < 12; i++) { f(s).nextWave = 0; f(s).player.safe = 9; run(s, 0.1); }
			expect(f(s).growth.length + f(s).coming.length).toBeLessThanOrEqual(9);
		}
		expect(near).toBe(0);
	});
	test('there\'s some on the platform while you wait, and asleep all along the tunnel', () => {
		const s = start();
		run(s, 7);
		expect(f(s).growth.length + f(s).coming.length + s.run.killed).toBeGreaterThan(0);
		const owl = start(RIVET, { kind: 'owl' });
		run(owl, 7, () => (f(owl).kind === 'platform' ? alongFront(owl) : STILL));
		expect(f(owl).growth.length).toBeGreaterThanOrEqual(9);
		expect(f(owl).growth.every((e) => e.asleep)).toBe(true);
		expect(Math.max(...f(owl).growth.map((e) => e.x)) - Math.min(...f(owl).growth.map((e) => e.x))).toBeGreaterThan(500);
	});
});

test('waking one wakes the ones beside it, and no others', () => {
	const s = empty(), p = f(s).player, at = (x: number) => put(s, 'crawler', p.x + x, p.y, { asleep: true });
	const [first, beside, far] = [at(100), at(140), at(195)];
	p.fire = 1e6;
	hit({ content: s.content, run: s.run, fight: f(s) }, first!, 1);
	expect([first!.asleep, beside!.asleep, far!.asleep]).toEqual([false, false, true]);
});

test('a dash adds to the charge', () => {
	const charge = (dash: boolean) => { const s = empty(); run(s, 0.3, (t) => ({ x: 1, y: 0, dash: dash && t === 0 })); return f(s).player.charge; };
	expect(charge(true) - charge(false)).toBeCloseTo(0.3, 5);
});

test('everything holds still for a moment when you\'re hurt', () => {
	const s = empty(), p = f(s).player;
	Object.assign(p, { safe: 0, fire: 1e6 });
	put(s, 'crawler', p.x + 5, p.y, { stun: 0 });
	run(s, 0.02);
	const { time } = f(s);
	run(s, 0.05);
	expect(f(s).time).toBe(time);
	run(s, 0.05);
	expect(f(s).time).toBeGreaterThan(time);
});

test('the Power button takes as long as the weapon says', () => {
	const s = empty(RIVET), p = f(s).player;
	run(s, 0.02, { x: 0, y: 0, special: true });
	expect(run(s, 7.8, { x: 0, y: 0, special: true }).filter((h) => h.type === 'special')).toHaveLength(0);
	expect(run(s, 0.4, { x: 0, y: 0, special: true }).filter((h) => h.type === 'special')).toHaveLength(1);
	expect(p.specialWait).toBeGreaterThan(7);
});

test('a station is made of its own surroundings, not home\'s', () => {
	const s = start();
	board(s, { to: stations.at(-1)! }, 90);
	Object.assign(f(s), { left: -0.7, nextWave: 1e6, growth: [], coming: [] });
	run(s, 1);
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	expect(s.here).toBe('place-aport');
	s.getOff();
	const kinds = f(s).things.map((t) => t.kind);
	expect(kinds).toContain('rotten-panel');
	expect(kinds).not.toContain('puddle');
});

test('a room can bring growth of its own', () => {
	const mixIn = (room: string) => { const s = empty(); away(s, 2); f(s).room = room; return new Map(mix({ content: s.content, run: s.run, fight: f(s) })); };
	expect(mixIn('car-benches').get('lamp-eater')).toBe(1);
	expect(mixIn('car-poles').has('lamp-eater')).toBe(false);
});

test('the coil\'s trail goes off once', () => {
	const s = empty(COIL), p = f(s).player;
	p.fire = 1e6;
	run(s, 0.5, { x: 1, y: 0 });
	expect(p.trail.length).toBeGreaterThan(3);
	run(s, 0.05);
	expect(p.trail).toHaveLength(0);
});

test('a power can need one that needs others', () => {
	const content = structuredClone(fightContent);
	content.powers['quick-charge']!.needs = ['galvanic-rot'];
	expect(checkFight(content, REAL)).toEqual([]);
});

test('retired content never turns up again', () => {
	const content = structuredClone(fightContent);
	content.powers['arc-weld']!.hidden = content.rooms['car-poles']!.hidden = content.enemies.crawler!.hidden = true;
	for (let i = 0; i < 40; i++) {
		const s = start(RIVET, { seed: i }, content);
		board(s, { trip: `t${i}`, cars: [`${700 + i}`] });
		expect(f(s).room).not.toBe('car-poles');
		Object.assign(f(s), { nextWave: 0, jolt: null });
		run(s, 0.02);
		expect(f(s).coming.some((m) => m.kind === 'crawler')).toBe(false);
		Object.assign(f(s), { coming: [], growth: [], left: -0.7, nextWave: 1e6 });
		run(s, 1);
		expect(s.run.offers).not.toContain('arc-weld');
	}
	expect(stations[HOME]).toBe('place-mvbcl');
});

test('the last train can go while you\'re on the platform, and nowhere else', () => {
	const s = start(RIVET, { kind: 'late' });
	s.turn('owl');
	expect(s.run.kind).toBe('owl');
	s.turn('no such kind');
	expect(s.run.kind).toBe('owl');
	board(s);
	s.turn('day');
	expect(s.run.kind).toBe('owl');
});

describe('getting around what\'s solid', () => {
	const cars = Object.keys(fightContent.rooms).filter((id) => fightContent.rooms[id]!.kind === 'car'), walkers = Object.keys(fightContent.enemies).filter((id) => !fightContent.enemies[id]!.rooted && fightContent.enemies[id]!.behavior.do !== 'hang');
	/** How long it takes to get to where she's standing, or as near as it likes to be, up to half a minute. */
	function gets(s: Shift, kind: string, from: readonly [number, number], her: readonly [number, number]): number {
		const { size, behavior: b } = fightContent.enemies[kind]!, near = b.do === 'spit' ? b.far + 5 : b.do === 'bash' || b.do === 'mend' ? b.range : b.do === 'steal' ? b.reach : size + 8, p = f(s).player;
		Object.assign(f(s), { growth: [], spits: [], left: 1e6 });
		Object.assign(p, { x: her[0], y: her[1], still: 9, fire: 1e9, safe: 1e9, charge: 1 });
		const e = put(s, kind, from[0], from[1], { stun: 0, timer: 1, second: 3 }), sim = { content: s.content, run: s.run, fight: f(s) };
		// Nobody starts inside a wall.
		clearOf(sim, p, 6);
		clearOf(sim, e, size);
		for (let t = 0; t < 30; t += STEP) { p.charge = 1; s.step(STILL); if (Math.hypot(e.x - p.x, e.y - p.y) < near) return t; }
		return Infinity;
	}
	for (const room of cars) test(`nothing gets stuck in ${room}`, () => {
		const { things } = fightContent.rooms[room]!, late: unknown[] = [];
		for (const kind of walkers) {
			const s = empty(), { width, top, bottom } = Object.assign(f(s), { room, width: fightContent.rooms[room]!.width, top: fightContent.rooms[room]!.top, bottom: fightContent.rooms[room]!.bottom });
			for (const her of [[40, top + 24], [40, bottom - 5], [width / 2, 112], [146, bottom - 1], [width - 40, top + 24], [width - 40, bottom - 5]] as const) for (let x = 20; x < width - 20; x += 48) for (let y = top + 8; y < bottom; y += 14) {
				// As far off as anything comes up. Whatever breaks is back in one piece each time.
				if (Math.abs(x - her[0]) > 240) continue;
				f(s).things = [];
				for (const t of things) if (t.thing) thing(s, t.thing, t.x, t.y, t.size, t.box);
				const t = gets(s, kind, [x, y], her);
				if (t > 20) late.push([kind, x, y, her, t]);
			}
		}
		expect(late).toEqual([]);
	});
	test('it walks around a row that stands against the wall, whichever side it\'s on', () => {
		for (const kind of walkers.filter((id) => fightContent.enemies[id]!.behavior.do !== 'spit')) for (const [wall, y] of [['top', 74], ['bottom', 152]] as const) for (const way of [-1, 1]) {
			const s = empty();
			for (const x of [200, 222, 244]) thing(s, 'column', x, y, 14);
			const t = gets(s, kind, [222 - way * 60, y], [222 + way * 60, y]);
			expect([kind, wall, way, t < 12]).toEqual([kind, wall, way, true]);
		}
	});
	test('shut in on every side, it climbs out', () => {
		for (const kind of walkers) {
			const s = empty();
			for (let a = 0; a < 8; a++) thing(s, 'column', 100 + Math.cos(a * Math.PI / 4) * 26, 112 + Math.sin(a * Math.PI / 4) * 26, 10);
			expect([kind, gets(s, kind, [100, 112], [300, 112]) < 20]).toEqual([kind, true]);
		}
	});
	test('she can hit whatever is behind something solid', () => {
		// Shots break anything that stops them, so there's nowhere to sit that no weapon reaches.
		const placed = Object.values(fightContent.rooms).flatMap((r) => r.things), walls = new Set([...placed.flatMap((t) => (t.box ? [t.thing] : [])), ...Object.values(fightContent.beyond).flatMap((b) => (b.box ? [b.door] : [])),
			// What's loose in a line's cars is only ever put down as one.
			...[...lines.values()].flatMap(({ places }) => places.flatMap(({ does = [] }) => does)).flatMap((part) => (part.do === 'trundles' ? part.has.map(({ thing }) => thing) : []))]);
		// A wall can't be broken, and nothing gets into one to sit there.
		for (const id of walls) expect(placed.filter((t) => t.thing === id && !t.box), id).toEqual([]);
		for (const [id, t] of Object.entries(fightContent.things)) if (t.stops?.includes('shots') && !walls.has(id)) expect([id, !!t.health && t.hurtBy?.includes('strike')]).toEqual([id, true]);
	});
});
