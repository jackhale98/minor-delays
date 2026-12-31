import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { crowd } from '../../src/rules/growth.ts';
import { hit, nearest } from '../../src/rules/hits.ts';
import { aimed, helps, softens, soon, wrong } from '../../src/rules/parts.ts';
import { announced, type Commutes, doorsOf, edgeOf, rolls, step, TRAIN } from '../../src/rules/parts/commutes.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import type { Side } from '../../src/rules/waiting.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.kind === 'station' && r.does?.some((p) => p.do === 'commutes'))!, PART = partOf(ROOM, 'commutes'), AT = ROOM.at as string;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
everywhere((room): Commutes => ({ ...PART, back: [room.width - 60], front: [60] }));

describe('trains that end here, on either side', () => {
	const NEST = { health: 1000, full: 1000, timer: 1e6, second: 1e6 }, MIDDLE = (Math.max(...PART.front) + Math.min(...PART.back)) / 2;
	/** Off the train there, out of the way in the middle, with a nest by each of the two places a train stops and nothing else. */
	const alone = () => {
		const s = arrive(AT), here = hereOf(s, 'commutes'), fight = f(s);
		here.part = { ...PART, off: [0], perMinute: 0, later: [], wakes: { ...PART.wakes, many: 0 } };
		s.run.full = 1e3;
		fight.growth = fight.growth.filter((e) => e.nest).slice(0, 2).map((e, i) => Object.assign(e, { ...NEST, ...spot(i ? 1 : -1) }));
		Object.assign(fight, { coming: [], nextWave: 1e6 });
		s.run.health = s.run.full;
		place(s, MIDDLE, (ROOM.top + ROOM.bottom) / 2);
		return { s, here, nest: (side: Side) => fight.growth.filter((e) => e.nest)[side < 0 ? 0 : 1]! };
	};
	/** Near where a train on that side stops, and in from its edge. */
	const spot = (side: Side, inFrom = 60) => ({ x: doorsOf(PART, side)[0]! + 60, y: edgeOf(ROOM, side) - side * inFrom });
	const go = (s: Shift, seconds: number, each: () => void = () => {}) => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); each(); } return all; };
	/** On to when this many seconds are left before its doors open. */
	const until = (s: Shift, left: number, turn = 1) => { const all: Happened[] = [], here = hereOf(s, 'commutes'); for (let i = 0; i < 6000 && (here.now.turn < turn || here.now.left > left); i++) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); } return all; };
	const { sounds } = PART;

	test('the sign\'s right the first time and wrong the second, and it never comes to the same side three times running', () => {
		const { s, here } = alone(), came: Side[] = [], right: boolean[] = [];
		for (let turn = 1; turn <= 24; turn++) { until(s, PART.warns - 0.1, turn); expect(announced(here)).toBe(true); came.push(here.now.side); right.push(here.now.said === here.now.side); f(s).growth = f(s).growth.filter((e) => e.nest); }
		expect(right.slice(0, 2)).toEqual([true, false]);
		expect(new Set(right.slice(2)).size).toBe(2);
		expect(new Set(came).size).toBe(2);
		came.forEach((side, i) => expect(i > 1 && side === came[i - 1] && side === came[i - 2]).toBe(false));
	});
	test('everybody who\'s waiting is at the side it\'s really coming to well before it\'s in sight, and nobody is before the sign says', () => {
		const { s, here } = alone(), there = (side: Side) => here.now.crowd!.filter((w) => Math.abs(w.y - edgeOf(ROOM, side)) < 20 && doorsOf(PART, side).some((x) => Math.abs(w.x - x) < 60)).length;
		for (const turn of [1, 2, 3]) {
			until(s, PART.warns - 0.1, turn);
			expect(there(here.now.side)).toBeLessThan(PART.waiting / 2);
			until(s, PART.lamp + 0.2, turn);
			expect([there(here.now.side) > PART.waiting / 2, there(-here.now.side as Side)]).toEqual([true, 0]);
		}
		expect(here.now.crowd).toHaveLength(PART.waiting);
	});
	test('it comes in and stops before its doors open, stands there, and goes', () => {
		const { s, here } = alone();
		until(s, TRAIN.comes + 0.1);
		expect(rolls(here)).toBe(null);
		const came = until(s, 0.1);
		expect([rang(came, sounds!.comes!), rolls(here)! < 0.05, rolls(here)! > 0]).toEqual([1, true, true]);
		until(s, -1);
		expect(rolls(here)).toBe(0);
		const went = until(s, -PART.stands - 0.1);
		expect([rang(went, sounds!.over!), rolls(here)! > 0]).toEqual([1, true]);
	});
	test('it only shows where they\'ll get off once there\'s a light on the rails, whichever side the sign says', () => {
		const { s, here } = alone(), at = (side: Side) => soon(sim(s), { x: doorsOf(PART, side)[0]!, y: edgeOf(ROOM, side) - side * 20 });
		for (const turn of [1, 2]) {
			until(s, PART.lamp + 0.1, turn);
			expect([...at(-1), ...at(1)]).toEqual([]);
			until(s, PART.lamp - 0.1, turn);
			expect([at(here.now.side).length, at(-here.now.side as Side).length]).toEqual([1, 0]);
		}
	});
	test('they take her along if she\'s at its doors when they open. It costs her what she\'d charged, and nothing else', () => {
		const { s, here } = alone(), run = (inFrom: number, dashing = 0) => {
			until(s, 0.05, here.now.turn + (here.now.left > 0 && here.now.turn ? 0 : 1));
			Object.assign(f(s).player, { charge: 1, thrown: 0, dashing, safe: 0 });
			place(s, doorsOf(PART, here.now.side)[0]!, edgeOf(ROOM, here.now.side) - here.now.side * inFrom);
			const was = { health: s.run.health, y: f(s).player.y }, side = here.now.side;
			go(s, 0.1);
			return [f(s).player.thrown! > 0, (f(s).player.y - was.y) * side < -5, s.run.health === was.health];
		};
		expect(run(20)).toEqual([true, true, true]);
		expect(run(PART.rush + 10)).toEqual([false, false, true]);
		expect(run(20, 0.15)).toEqual([false, false, true]);
	});
	test('growth that\'s at its doors goes along too, and a nest stays where it is', () => {
		const { s, here } = alone();
		until(s, 0.05);
		const { side } = here.now, y = edgeOf(ROOM, side) - side * 20, e = put(s, CRAWLER, doorsOf(PART, side)[0]!, y, { stun: 0.2, health: 1e4, full: 1e4 }), was = f(s).growth.filter((n) => n.nest).map((n) => n.y);
		go(s, 0.3);
		expect((e.y - y) * side).toBeLessThan(-10);
		expect(f(s).growth.filter((n) => n.nest).map((n) => n.y)).toEqual(was);
	});
	test('a nest is open for as long as there\'s a train in at its end, and what hits it then counts for more', () => {
		const { s, here, nest } = alone(), took = (side: Side) => { const e = nest(side), was = e.health; hit(sim(s), e, 10, { place: true }); return was - e.health; };
		here.part = { ...here.part, cases: 0 };
		until(s, 0.1);
		const { side } = here.now, other = -side as Side;
		expect([took(side), took(other)]).toEqual([10 * PART.shut, 10 * PART.shut]);
		go(s, 0.2);
		expect([took(side), took(other)]).toEqual([10 * PART.times, 10 * PART.shut]);
		expect(aimed(sim(s), nest(side))).toBeGreaterThan(aimed(sim(s), nest(other)));
		until(s, -PART.stands - 0.1);
		expect(took(side)).toBe(10 * PART.shut);
	});
	test('with no nest left at that end, the rest of them open', () => {
		const { s, here, nest } = alone();
		here.part = { ...here.part, cases: 0 };
		until(s, 0.1);
		const gone = nest(here.now.side), left = nest(-here.now.side as Side);
		f(s).growth = f(s).growth.filter((e) => e !== gone);
		go(s, 0.2);
		expect(softens(sim(s), left)).toBe(PART.times);
	});
	test('a hit on a shut one is told apart from any other', () => {
		const { s, nest } = alone();
		f(s).happened = [];
		hit(sim(s), nest(1), 10, { place: true });
		expect(f(s).happened.filter((h) => h.type === 'hit' || h.type === 'block')).toMatchObject([{ type: 'hit', hard: true }, { type: 'block', id: nest(1).id }]);
	});
	test('one gets off with a suitcase for each nest and no more than so many, and makes straight for one that\'s open', () => {
		const { s, here, nest } = alone();
		until(s, -1);
		const all = f(s).growth.filter((e) => e.kind === PART.carries), open = nest(here.now.side), far = () => Math.min(...f(s).growth.filter((e) => e.kind === PART.carries).map((e) => Math.hypot(e.x - open.x, e.y - open.y)));
		expect(all).toHaveLength(Math.min(PART.cases, 2));
		go(s, 0.4);
		const was = far();
		go(s, 0.3);
		expect(far()).toBeLessThan(was - 5);
	});
	test('one that gets there gives it back a share of what it\'s lost since the last train went, and it stays open', () => {
		const { s, here, nest } = alone();
		until(s, -0.1);
		const it = nest(here.now.side);
		it.health = 400;
		const all = go(s, PART.stands - 0.3), fed = all.filter((h) => h.type === 'fed');
		expect(fed).toMatchObject([{ id: it.id, gets: 0.6 * PART.mends }, { id: it.id }].slice(0, fed.length));
		expect(it.health).toBeGreaterThanOrEqual(400 + 600 * PART.mends);
		expect(it.health).toBeLessThan(1000);
		expect(rang(all, sounds!.mends!)).toBe(fed.length);
		expect(softens(sim(s), it)).toBe(PART.times);
	});
	test('one she\'s padlocked takes no suitcase and lets nothing out, locked before it\'s brought or while it\'s open. They wait there if there\'s no other, and go in once it\'s free', () => {
		for (const when of [0.5, -0.05]) {
			const { s, here, nest } = alone();
			here.part = { ...here.part, wakes: PART.wakes, stands: 6 };
			until(s, when);
			const it = nest(here.now.side);
			f(s).growth = f(s).growth.filter((e) => e === it || !e.nest);
			it.health = 400;
			f(s).key = { on: 'cabinet', id: it.id, left: 1e3 };
			f(s).spits = [];
			const all = go(s, 5.5), carriers = () => f(s).growth.filter((e) => e.kind === PART.carries);
			expect([all.filter((h) => h.type === 'fed'), f(s).growth.filter((e) => e.kind === PART.wakes.enemy), f(s).spits, it.health]).toEqual([[], [], [], 400]);
			expect(carriers().every((e) => Math.hypot(e.x - it.x, e.y - it.y) < 40)).toBe(true);
			delete f(s).key;
			expect(go(s, 0.5).filter((h) => h.type === 'fed').length).toBe(PART.cases);
			expect(carriers()).toEqual([]);
		}
	});
	test('and with another nest about they go to that one', () => {
		const { s, here, nest } = alone();
		until(s, 0.5);
		const it = nest(here.now.side), other = nest(-here.now.side as Side);
		f(s).key = { on: 'cabinet', id: it.id, left: 1e3 };
		const fed = new Set(go(s, 12).flatMap((h) => (h.type === 'fed' ? [h.id] : [])));
		expect([...fed]).toEqual([other.id]);
	});
	test('she goes for one with a suitcase before the nest it\'s going to, however near she is to that', () => {
		const { s, here, nest } = alone();
		until(s, -0.9);
		const it = nest(here.now.side), e = f(s).growth.find((g) => g.kind === PART.carries)!;
		Object.assign(e, { x: it.x - 60, y: it.y });
		expect(nearest(sim(s), { x: it.x + 14, y: it.y + 6 }, 190)?.id).toBe(e.id);
	});
	test('she\'s told as the first of them gets off, and not when it\'s off at the other end', () => {
		for (const near of [true, false]) {
			const { s, here, nest } = alone();
			until(s, -0.1);
			place(s, near ? nest(here.now.side).x - 100 : here.now.side < 0 ? 40 : ROOM.width - 40, 120);
			f(s).growth.filter((e) => e.nest).forEach((e) => (e.x = MIDDLE));
			expect(go(s, 1.6).filter((h) => h.type === 'hint' && h.says === PART.hint)).toHaveLength(near ? 1 : 0);
		}
	});
	test('however slow she is she gets there. A nest never has more once a train\'s gone than it had after the last one', () => {
		const { s, here, nest } = alone(), has = () => [nest(-1).health, nest(1).health];
		let was = has();
		for (let turn = 1; turn <= 12; turn++) {
			until(s, 0.1, turn);
			// A little at the wrong end, where it's shut, and everybody with a suitcase gets where they're going.
			nest(-here.now.side as Side).health -= 4;
			nest(here.now.side).health -= 4;
			until(s, -PART.stands - TRAIN.goes + 0.05, turn);
			const now = has();
			now.forEach((h, i) => expect(h).toBeLessThan(was[i]!));
			was = now;
		}
	});
	test('she\'s told to go by the others once the sign\'s had her at the wrong end twice', () => {
		const { s, here } = alone(), says: number[] = [];
		let fooled = 0;
		for (let turn = 1; turn <= 12 && !says.length; turn++) {
			until(s, 0.1, turn);
			const at = spot(here.now.said, 90);
			place(s, at.x, at.y);
			s.run.health = s.run.full;
			if (here.now.said !== here.now.side) fooled++;
			if (go(s, 0.3).some((h) => h.type === 'hint' && h.says === PART.tells)) says.push(fooled);
			f(s).growth = f(s).growth.filter((e) => e.nest);
			place(s, MIDDLE, 120);
		}
		expect(says).toEqual([2]);
	});
	/** Everybody but the nests, and whoever's still on the way. */
	const about = (s: Shift) => [...f(s).growth.filter((e) => !e.nest), ...f(s).coming].map((e) => e.kind);
	const clear = (s: Shift) => { f(s).growth = f(s).growth.filter((e) => e.nest); f(s).coming = []; };
	test('with room for them all, each train brings what it should and more of it than the last, with a kind or two the first one hadn\'t', () => {
		const { s, here } = alone(), many: number[] = [];
		here.part = { ...here.part, off: PART.off, later: PART.later, cases: 0, most: 99 };
		for (const turn of [1, 2, 3]) {
			until(s, 0.1, turn);
			clear(s);
			place(s, MIDDLE, 120);
			until(s, -PART.stands + 0.05, turn);
			const came = about(s), big = PART.later.filter((l) => l.from <= turn).map((l) => l.enemy);
			for (const kind of new Set(PART.later.map((l) => l.enemy))) expect(came.filter((k) => k === kind)).toHaveLength(big.filter((k) => k === kind).length);
			many.push(came.length);
			clear(s);
		}
		expect(many[0]).toBe(PART.off[0]);
		expect(many[1]).toBeGreaterThan(many[0]!);
		expect(many[2]).toBeGreaterThan(many[1]!);
	});
	test('if she never touches the big ones there still aren\'t more of them than two trains bring', () => {
		const { s, here } = alone(), last = Math.max(...PART.later.map((l) => l.from)), one = PART.later[0]!.enemy;
		here.part = { ...here.part, later: PART.later, cases: 0 };
		until(s, -PART.stands, last + 5);
		expect(about(s).filter((k) => k === one)).toHaveLength(PART.later.filter((l) => l.enemy === one).length * 2);
	});
	test('each comes a bit sooner after the last, until there\'s hardly a break', () => {
		const { s, here } = alone(), breaks: number[] = [];
		for (let turn = 1; turn <= 6; turn++) { until(s, -1, turn); clear(s); for (let i = 0; i < 600 && here.now.left < 0; i++) go(s, 0.01); breaks.push(here.now.left - PART.warns); }
		expect(breaks[0]).toBeCloseTo(PART.every - PART.sooner, 0);
		breaks.slice(1).forEach((b, i) => expect(b).toBeLessThanOrEqual(breaks[i]! + 0.02));
		expect(breaks[5]).toBeGreaterThan(0.3);
	});
	test('an open one spits sooner than it would, and one of them\'s at her. It doesn\'t as its doors open, or from further off than she can see', () => {
		// Half of what she can see across on a small phone.
		const SMALL = 189;
		for (const [far, turn] of [[90, 1], [90, 3], [SMALL, 3]] as const) {
			const { s, here, nest } = alone();
			here.part = { ...here.part, cases: 0 };
			until(s, 0.05, turn);
			const it = nest(here.now.side), wait = PART.rings[Math.min(turn, PART.rings.length) - 1]!, stay = () => place(s, it.x + far * (it.x < MIDDLE ? 1 : -1), 120);
			f(s).spits = [];
			for (const e of f(s).growth) e.second = 1e6;
			expect(go(s, wait - 0.35, stay).filter((h) => h.type === 'hurt')).toEqual([]);
			expect(f(s).spits).toEqual([]);
			go(s, 0.5, stay);
			const { x, y } = f(s).player, off = f(s).spits.map((b) => { const a = Math.atan2(b.vy, b.vx) - Math.atan2(y - it.y, x - it.x); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); });
			expect(off.length > 1).toBe(far < SMALL);
			if (off.length) expect(Math.min(...off)).toBeLessThan(0.15);
		}
	});
	test('one that\'s had a suitcase goes on spitting with its door shut until the next train\'s in, and what comes out of it is charged', () => {
		const { s, here, nest } = alone();
		here.part = { ...here.part, wakes: PART.wakes, warns: 6 };
		until(s, -PART.stands + 0.1);
		const it = nest(here.now.side), out = f(s).growth.filter((e) => e.kind === PART.wakes.enemy);
		expect(here.now.charged).toContain(it.id);
		expect([out.length, out.every((e) => e.twist === PART.wakes.twist)]).toEqual([PART.wakes.many * new Set(here.now.charged).size * here.part.cases / here.now.charged.length, true]);
		go(s, 0.2);
		expect(softens(sim(s), it)).toBe(PART.shut);
		f(s).spits = [];
		go(s, PART.rings[0]! + 0.2, () => { clear(s); place(s, it.x + (it.x < MIDDLE ? 90 : -90), 120); });
		expect(f(s).spits.length).toBeGreaterThan(0);
		here.part = { ...here.part, cases: 0 };
		until(s, -0.05, 2);
		expect(here.now.charged).toEqual([]);
	});
	test('once there\'ve been enough of them its doors stay open', () => {
		const { s, here, nest } = alone();
		here.part = { ...here.part, cases: 0, wears: 2 };
		until(s, -PART.stands - 0.1);
		expect([softens(sim(s), nest(-1)), softens(sim(s), nest(1))]).toEqual([PART.shut, PART.shut]);
		until(s, -PART.stands - 0.1, 2);
		expect([softens(sim(s), nest(-1)), softens(sim(s), nest(1))]).toEqual([PART.times, PART.times]);
	});
	test('bait stops one with a suitcase', () => {
		const { s, here, nest } = alone();
		until(s, -0.8);
		const [e] = f(s).growth.filter((e) => e.kind === PART.carries), it = nest(here.now.side);
		f(s).bait = { x: e!.x - 40, y: e!.y, left: 9 };
		it.health = 400;
		go(s, 1);
		expect(it.health).toBe(400);
	});
	test('one that\'s nearly in when it\'s over comes in and goes again, with nobody getting off and nothing on the floor', () => {
		const { s, here } = alone();
		here.part = { ...here.part, off: PART.off };
		until(s, 0.6);
		f(s).over = 'lit';
		expect(soon(sim(s), { x: doorsOf(PART, here.now.side)[0]!, y: edgeOf(ROOM, here.now.side) })).toEqual([]);
		const at: number[] = [];
		for (let i = 0; i < 60 * (PART.stands + 4); i++) { step(sim(s), here, 1 / 60); at.push(rolls(here) ?? -1); }
		expect([Math.min(...at.slice(0, 60 * PART.stands)), at.at(-1)]).toEqual([0, -1]);
		expect([f(s).growth.filter((e) => !e.nest), f(s).coming]).toEqual([[], []]);
	});
	test('nobody else gets off while there are enough of them about, but whoever\'s carrying something does', () => {
		const { s, here } = alone();
		here.part = { ...here.part, off: [12], most: 3 };
		until(s, -1);
		expect(f(s).growth.filter((e) => e.kind === PART.carries)).toHaveLength(PART.cases);
		until(s, -PART.stands + 0.1);
		expect(crowd(sim(s), f(s).growth.filter((e) => !e.nest && e.kind !== PART.carries))).toBeLessThanOrEqual(3 + 1);
	});
	test('when it\'s over they hurry off, and there\'s nobody waiting with the lights on', () => {
		const { s, here } = alone();
		until(s, -0.5);
		const was = here.now.crowd!.map((w) => w.x);
		light(s);
		here.now.crowd!.forEach((w) => expect(w.x).toBeLessThan(was[w.who]! - 200));
		expect(here.now.crowd!.length).toBeLessThan(PART.waiting);
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		go(s, PART.starts + PART.warns + 1);
		expect([hereOf(s, 'commutes').now.crowd, rolls(hereOf(s, 'commutes'))]).toEqual([[], null]);
		expect(softens(sim(s), put(s, 'nest', 100, 120, { nest: true }))).toBe(1);
	});
	test('once it\'s lit she gets on the train home at either edge, by the doors this platform has', () => {
		for (const n of [0, 1]) for (const [y, open] of [[-1, { doors: 2 }], [1, { below: 2 }]] as const) {
			const { s } = alone();
			light(s);
			while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
			const fight = f(s), { doors } = s.content.rooms[fight.room]!;
			expect([fight.kind, fight.width]).toEqual(['stop', ROOM.width]);
			Object.assign(fight.player, { x: doors![n]!, y: (fight.top + fight.bottom) / 2 });
			for (let i = 0; i < 180 && s.run.phase === 'fight'; i++) s.step({ ...STILL, y, ...open });
			expect([s.run.phase, fight.door, !!fight.below]).toEqual(['boarding', n, y > 0]);
		}
	});
	test('the bots go over to that end once they\'ve seen where the others went, and then they fight as they would anywhere', () => {
		const { s, here } = alone();
		until(s, PART.warns - 0.1);
		expect(helps(sim(s))).toEqual([]);
		until(s, 1);
		const [to] = helps(sim(s)), { side } = here.now, doors = doorsOf(PART, side), mid = doors.reduce((sum, x) => sum + x, 0) / doors.length;
		expect([Math.abs(to!.x - mid) < 100, Math.abs(to!.y - edgeOf(ROOM, side)) > PART.rush]).toEqual([true, true]);
		place(s, to!.x, to!.y);
		expect(helps(sim(s))).toEqual([]);
	});
	test('they aren\'t growth she can hit, and they get out of her way', () => {
		const { s, here } = alone();
		go(s, 1);
		expect(f(s).growth.every((e) => e.nest)).toBe(true);
		const [w] = here.now.crowd!;
		place(s, w!.x + 2, w!.y);
		go(s, 0.4);
		expect(Math.hypot(w!.x - f(s).player.x, w!.y - f(s).player.y)).toBeGreaterThan(14);
	});
});

describe('the check catches', () => {
	const say = (change: Partial<Commutes>, room: Room | null = ROOM) => wrong(fightContent, { ...PART, ...change }, room).join('\n');
	test('nothing\'s wrong with this one', () => expect(say({})).toBe(''));
	test.each<[string, Partial<Commutes>, string]>([
		['somebody who doesn\'t exist', { carries: 'nobody' }, 'no content/enemies/nobody.json'],
		['a suitcase carried by something that fights', { carries: CRAWLER }, 'has to be harmless'],
		['a kind nobody\'s made getting off later', { later: [{ from: 2, enemy: 'nobody' }] }, 'no content/enemies/nobody.json'],
		['a twist nobody\'s made', { wakes: { ...PART.wakes, twist: 'nothing' } }, 'no content/twists/nothing.json'],
		['doors past the end', { back: [ROOM.width + 40] }, 'past the end of the platform'],
		['a train that\'s in sight before anybody knows', { warns: 2 }, 'before the train\'s in sight']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
	test('no trains that end along a stretch of line', () => expect(say({}, null)).toContain('stop in a room'));
});
