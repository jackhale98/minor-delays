import { afterEach, describe, expect, test, vi } from 'vitest';
import { art } from '../../src/art/index.ts';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, home, REAL } from '../../src/content/index.ts';
import { Scene } from '../../src/drawing/scene.ts';
import { stage } from '../../src/play/look.ts';
import { rough } from '../../src/play/trial.ts';
import { beaten, goIn } from '../../src/rules/beyond.ts';
import { body, bossMark, FLAT } from '../../src/rules/boss.ts';
import type { FightContent } from '../../src/rules/content.ts';
import { nearest } from '../../src/rules/hits.ts';
import { along, CASE, caseAt, type Coming, covered, type Doing, type Expresses, isOpen, type Nonstop, soon, STANDS, type Standing } from '../../src/rules/parts/expresses.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Sim } from '../../src/rules/state.ts';
import type { Side } from '../../src/rules/waiting.ts';
import { LINES } from '../bosses.ts';
import { f, run, STILL, WEAPONS } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { CRAWLER } from './there.ts';

// The train on Reading's two tracks: it goes by, then it stops, then it goes by in the dark. Whoever else is waiting for it always knows where it'll be.

const ALL = rough(fightContent), ROOM = Object.keys(ALL.rooms).find((id) => ALL.rooms[id]!.does?.some((p) => p.do === 'expresses'))!, [ID, PLACE] = Object.entries(ALL.beyond).find(([, b]) => b.in === ROOM)!;
const MINE = ALL.rooms[ROOM]!.does!.find((p): p is Expresses => p.do === 'expresses')!, KIND = PLACE.boss!, IT = ALL.enemies[KIND]!, MARK = bossMark(ID, KIND), FROM = IT.behavior.do === 'boss' ? IT.behavior.stages.map((s) => s.from) : [];
type Does = Expresses['stages'][number]['turns'][number][number];
const orders = <D extends Does['do']>(at: number, what: D) => MINE.stages[at]!.turns.flat().filter((d): d is Extract<Does, { do: D }> => d.do === what);
/** The stages where it goes by, and the one where it stops. */
const BY = MINE.stages.flatMap((_, at) => (orders(at, 'comes').length ? [at] : [])), STOPS = MINE.stages.findIndex((_, at) => orders(at, 'stops').length), STOP = orders(STOPS, 'stops')[0]!;

// With nobody in there to be the boss it's the same as when it's been beaten.
everywhere((r) => ({ ...MINE, reach: (r.bottom - r.top) / 2 + 6, stages: MINE.stages.map((s) => ({ ...s, turns: s.turns.map((t) => t.map((d) => (d.do === 'boards' ? { ...d, kinds: [CRAWLER] } : d.do === 'comes' ? { ...d, lies: 0.5 } : d.do === 'stops' ? { ...d, leaves: CRAWLER } : d))) })) }));

function there(content: FightContent = ALL, seed = 3): Shift {
	const s = stage(content, { seed, weapon: 'rivet-gun', kind: 'day', lines: LINES, lit: [home.station], lights: true }, { line: home.line, station: home.station }, { room: ROOM, at: ID, hour: '', weapon: '', growth: '' });
	s.run.powers = {};
	return s;
}
const here = (s: Shift) => f(s).does.find((h) => h.part.do === 'expresses') as Doing, now = (s: Shift): Nonstop => here(s).now, sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) });
/** It does nothing of its own until a test has it do something. */
const idle = (s: Shift): void => { f(s).boss!.marks = []; Object.assign(now(s), { is: 'rests', left: 1e6, trains: [], stands: [], cases: [] }); Object.assign(f(s), { coming: [], hearts: [], growth: f(s).growth.filter((e) => e.id === f(s).boss!.id) }); };
/** Up, this far on, with nothing coming. */
function up(at = 0, seed = 3): Shift {
	const s = there(ALL, seed);
	f(s).player.safe = 1e6;
	for (let i = 0; i < 900 && !body(f(s)); i++) s.step(STILL);
	body(f(s))!.health = IT.health * FROM[at]! - (at ? 0.01 : 0);
	run(s, 6);
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	expect(now(s).stage).toBe(at);
	idle(s);
	Object.assign(now(s), { lied: 0, stops: 0 });
	f(s).player.safe = 0;
	return s;
}
/** One's announced on this side, and said to be on that one. */
const comes = (s: Shift, side: Side, said: Side = side, more: Partial<Coming> = {}): Coming => { const { warns, knows, lamp, pace } = orders(BY.includes(now(s).stage) ? now(s).stage : 0, 'comes')[0]!, t: Coming = { side, said, left: warns, of: warns, knows, lamp, pace, shut: false, swept: [], ...more }; now(s).trains.push(t); return t; };
/** One comes in to stand there, and this door opens. */
const stops = (s: Shift, side: Side, door: number, said = door, way = 0): Standing => { const t: Standing = { side, door, said, been: 0, opens: STANDS.says + STOP.opens, shuts: STANDS.says + STOP.opens + STOP.stands, way, done: 0, warns: STOP.warns, leaves: STOP.leaves, most: STOP.most, says: '' }; now(s).stands.push(t); return t; };
const SIDES: Side[] = [-1, 1], DOORS = MINE.doors.map((_, i) => i), edge = (s: Shift, side: Side) => (side < 0 ? f(s).top : f(s).bottom), at = (s: Shift, x: number, y: number) => Object.assign(f(s).player, { x, y, vx: 0, vy: 0 });
const ALL_STOPS = SIDES.flatMap((side) => DOORS.flatMap((door) => MINE.ways.map((_, way) => [side, door, way] as const)));

describe('who\'s waiting', () => {
	test('by the time its light\'s on the rails they\'re all on the side it\'s really coming on, whatever was said', () => {
		for (const stage of BY) for (const side of SIDES) for (const said of SIDES) {
			const s = up(stage), t = comes(s, side, said);
			f(s).player.x = 20;
			run(s, t.of - t.lamp);
			const off = now(s).crowd!.map((w) => (w.y - (f(s).top + f(s).bottom) / 2) * side);
			expect(off.filter((y) => y > 0).length, `${stage} ${side} ${said}`).toBeGreaterThanOrEqual(MINE.waiting - 2);
			run(s, 0.4);
			expect(now(s).crowd!.every((w) => Math.abs(w.y - edge(s, side)) < 24)).toBe(true);
		}
	});
	test('they line up at the door that\'s really going to open, whichever sign\'s on, well before it does', () => {
		for (const side of SIDES) for (const door of DOORS) for (const said of DOORS) {
			const s = up(STOPS), t = stops(s, side, door, said), nearest = (x: number) => DOORS.reduce((a, b) => (Math.abs(MINE.doors[b]! - x) < Math.abs(MINE.doors[a]! - x) ? b : a));
			at(s, 230, (f(s).top + f(s).bottom) / 2);
			run(s, t.opens - 0.7);
			const all = now(s).crowd!.map((w) => nearest(w.x)), its = all.filter((d) => d === door).length;
			for (const other of DOORS) if (other !== door) expect(its, `side ${side}, ${door} opens, ${said} said`).toBeGreaterThan(all.filter((d) => d === other).length + 1);
		}
	});
	test('they\'re nothing to do with the fight: nothing aims at them, and a shot goes straight through', () => {
		const s = up();
		run(s, 0.1);
		expect(now(s).crowd).toHaveLength(MINE.waiting);
		expect(f(s).growth.map((e) => e.kind)).toEqual([KIND]);
		expect(nearest(sim(s), f(s).player, 400)).toBeFalsy();
		const w = now(s).crowd![3]!;
		f(s).shots.push({ x: w.x - 60, y: w.y, vx: 270, vy: 0, left: 0.85, damage: 9, passed: [] } as never);
		run(s, 0.5);
		expect([now(s).crowd!.length, f(s).shots.length]).toEqual([MINE.waiting, 1]);
	});
});

describe('one that goes by', () => {
	test('the first time what\'s said isn\'t so, its doors are shut', () => {
		const last = BY.at(-1)!;
		for (let seed = 1; seed < 6; seed++) {
			const s = up(last, seed), all: Coming[] = [];
			f(s).player.safe = 1e6;
			now(s).left = 0;
			for (let i = 0; i < 60 * 30; i++) { s.step(STILL); for (const t of now(s).trains) if (!all.includes(t)) all.push(t); }
			const lies = all.filter((t) => t.side !== t.said);
			expect(lies.length).toBeGreaterThan(1);
			expect(lies.map((t) => t.shut)).toEqual(lies.map((_, i) => !i));
		}
	});
	test('it can only be got at while the car it\'s in is going past', () => {
		const s = up(), t = comes(s, -1);
		f(s).player.safe = 1e6;
		let seen = 0;
		for (let i = 0; i < 60 * 9; i++) {
			s.step(STILL);
			const [from, to] = along(t, MINE).car, shows = now(s).trains.includes(t) && to >= 12 && from <= f(s).width - 12;
			expect(now(s).there).toBe(shows);
			expect(!!nearest(sim(s), { x: 230, y: 120 }, 9999)).toBe(shows);
			seen += +shows;
		}
		expect(seen / 60).toBeGreaterThan(1.5);
	});
	test('nothing touches it while it isn\'t there, wherever it\'s fired and whatever goes off', () => {
		const s = up(), p = f(s).player, had = body(f(s))!.health;
		p.safe = 1e6;
		for (const x of [14, 60, 230, 400, 446]) for (const y of [f(s).top + 3, 105, f(s).bottom]) for (const [vx, vy] of [[270, 0], [-270, 0], [0, 270], [0, -270]] as const) f(s).shots.push({ x, y, vx, vy, left: 0.85, damage: 9, passed: [] } as never);
		for (const x of [14, 230]) { Object.assign(p, { x, y: f(s).top + 3, specialWait: 0 }); s.step({ ...STILL, special: true }); run(s, 1); }
		expect(body(f(s))!.health).toBe(had);
	});
	test('its own half of the floor is no place to be, and the other\'s fine all the way along', () => {
		for (const side of SIDES) for (const x of [20, 120, 230, 340, 440]) for (const inIt of [true, false]) {
			const s = up(), [high, low] = covered(f(s), side, MINE.reach);
			comes(s, side, side, { left: 0.1 });
			let hurt = 0;
			for (let i = 0; i < 60 * 5; i++) { at(s, x, inIt ? (high + low) / 2 : side < 0 ? low + 1 : high - 2); const had = s.run.health; s.step(STILL); if (s.run.health < had) { hurt++; break; } }
			expect(hurt, `${side} ${x} ${inIt}`).toBe(+inIt);
		}
	});
	test('there\'s nowhere that\'s out of both, there\'s room for her on the side it isn\'t on, and it catches her once as it goes by', () => {
		const s = up(), { top, bottom } = f(s), [, low] = covered(f(s), -1, MINE.reach), [high] = covered(f(s), 1, MINE.reach), middle = (top + bottom) / 2;
		expect(low - high).toBeGreaterThan(24);
		expect(Math.min(bottom - low, high - top)).toBeGreaterThan(18);
		for (const side of SIDES) for (const x of [30, 230, 430]) { const s = up(); comes(s, side, side, { left: 0.3 }); at(s, x, middle); const had = s.run.health; run(s, 4); expect(had - s.run.health, `${side} ${x}`).toBe(1); }
	});
	test('its light comes on just as long before it gets to her wherever she is, and that\'s before there\'s any of it in the room', () => {
		for (const stage of BY) for (const x of [16, 230, 444]) {
			const s = up(stage), t = comes(s, 1);
			for (f(s).player.safe = 1e6; t.lit === undefined;) { f(s).player.x = x; s.step(STILL); }
			expect(t.left + x / t.pace).toBeCloseTo(t.lamp, 1);
			expect(along(t, MINE).front).toBeLessThan(0);
		}
	});
	test('whoever waits for its light can walk clear of it in the first stage. In the last only a dash does it, and that costs her what she\'s loaded', () => {
		const SEES = 0.35;
		for (const stage of BY) for (const side of SIDES) for (const x of [40, 230, 420]) for (const deep of [0, 20]) for (const dashes of [false, true]) {
			const s = up(stage), p = f(s).player, t = comes(s, side, -side as Side), had = s.run.health, [high, low] = covered(f(s), side, MINE.reach);
			Object.assign(p, { x, y: side < 0 ? f(s).top + deep : f(s).bottom - deep, charge: 1 });
			let dashed = false, kept = 1;
			for (let i = 0; i < 60 * 5; i++) {
				const out = p.y > low + 1 || p.y < high - 2, goes = (t.lit ?? 0) >= SEES && !out, dash: boolean = goes && dashes && !dashed;
				dashed ||= dash;
				s.step({ ...STILL, y: goes ? -side : 0, dash });
				if (dashed && p.dashing <= 0 && kept === 1) kept = p.charge;
			}
			const says = `stage ${stage}, side ${side}, ${x} along, ${deep} from the wall, ${dashes ? 'a dash' : 'walking'}`;
			expect(s.run.health, says).toBe(had - +(stage > 0 && !dashes));
			if (stage && dashes) expect(kept, says).toBeLessThan(0.1);
		}
	});
	test('shots get to it on both tracks', () => {
		for (const side of SIDES) {
			const s = up(), e = body(f(s))!, had = e.health;
			comes(s, side, side, { left: 0.05 });
			at(s, 200, side < 0 ? f(s).bottom - 10 : f(s).top + 10);
			Object.assign(f(s).player, { charge: 1, safe: 9 });
			// She stops as it comes past.
			run(s, 0.6, { x: 1, y: 0 });
			run(s, 1.8);
			expect(had - e.health).toBeGreaterThan(6);
		}
	});
	test('something heavy brought down on what\'s streaming out hurts it, from where that doesn\'t get to her', () => {
		const heavy = Object.keys(fightContent.weapons).filter((w) => fightContent.weapons[w]!.lands?.some((l) => l.do === 'slam'));
		expect(heavy.length).toBeGreaterThan(0);
		for (const weapon of heavy) for (const side of SIDES) for (const x of [60, 230, 400]) {
			const s = up(), e = body(f(s))!, had = e.health, t = comes(s, side, side, { left: 0.05 }), p = f(s).player, [high, low] = covered(f(s), side, MINE.reach), cells = s.run.health;
			s.run.weapon = weapon;
			at(s, x, side < 0 ? low + 5 : high - 6);
			for (; along(t, MINE).front < x + 60;) { s.step({ x: Math.floor(t.left * 8) % 2 ? 1 : -1, y: 0 }); p.x = x; }
			Object.assign(p, { charge: 1 });
			run(s, 1);
			expect(had - e.health, `${weapon}, ${side}, ${x}`).toBeGreaterThan(8);
			expect(s.run.health).toBe(cells);
		}
	});
	test('no luggage is marked while its train\'s light is still off, since it lands on the side that\'s safe', () => {
		let marked = 0;
		for (const stage of BY) for (const x of [20, 230, 440]) for (let seed = 1; seed < 4; seed++) {
			const s = up(stage, seed), seen = new Set<unknown>();
			now(s).left = 0;
			for (let i = 0; i < 60 * 20; i++) {
				Object.assign(f(s).player, { x, y: f(s).top + 40, safe: 9 });
				s.step(STILL);
				for (const m of f(s).boss!.marks) if (m.do === 'strike' && !seen.has(m)) {
					seen.add(m);
					marked++;
					const lit = now(s).trains.filter((t) => t.lit !== undefined).map((t) => covered(f(s), t.side, MINE.reach));
					expect(lit.some(([high, low]) => m.y < high || m.y > low), `stage ${stage}, ${x} along`).toBe(true);
				}
			}
		}
		expect(marked).toBeGreaterThan(60);
	});
	test('standing on the line down the middle and only stepping out of the way of what\'s thrown doesn\'t win', () => {
		for (let seed = 1; seed < 5; seed++) {
			const s = there(ALL, seed), p = f(s).player, middle = (f(s).top + f(s).bottom) / 2;
			let moved = 0;
			for (let i = 0; i < 60 * 300 && s.run.phase !== 'over' && f(s).boss?.gone === undefined; i++) {
				const m = f(s).boss!.marks.find((m) => m.do === 'strike' && m.left > 0 && Math.hypot(p.x - m.x, (p.y - m.y) / FLAT) < m.reach + 6), shoots = now(s).there && (p.charge > 0.9 || p.still > 0);
				const x = m ? Math.sign(p.x - m.x) || 1 : shoots ? 0 : moved % 60 < 30 ? 1 : -1;
				if (x) moved++;
				s.step({ x, y: Math.abs(middle - p.y) > 1 ? Math.sign(middle - p.y) : 0 });
				if (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
			}
			expect(s.run.phase, `${seed}`).toBe('over');
			expect(s.run.log.hurtBy[`${KIND}/comes`]).toBeGreaterThan(2);
		}
	});
});

describe('one that stops', () => {
	test('the first time what\'s said is so, the second it isn\'t, and it\'s on the other track every time and never the same door twice running', () => {
		let lies = 0, all = 0;
		for (let seed = 1; seed < 9; seed++) {
			const s = up(STOPS, seed), seen: Standing[] = [];
			f(s).player.safe = 1e6;
			now(s).left = 0;
			for (let i = 0; i < 60 * 60; i++) { at(s, 20, 107); s.step(STILL); for (const t of now(s).stands) if (!seen.includes(t)) seen.push(t); }
			expect(seen.length).toBeGreaterThan(5);
			expect(seen.slice(0, 2).map((t) => t.door === t.said)).toEqual([true, false]);
			seen.forEach((t, i) => { if (i) { expect(t.side).toBe(-seen[i - 1]!.side); expect(t.door).not.toBe(seen[i - 1]!.door); expect(t.way).toBe((seen[i - 1]!.way + 1) % MINE.ways.length); } });
			lies += seen.slice(2).filter((t) => t.door !== t.said).length;
			all += seen.length - 2;
		}
		expect(lies / all).toBeGreaterThan(0.3);
		expect(lies / all).toBeLessThan(0.7);
	});
	test('it can only be got at through the door that\'s open, while it is', () => {
		for (const side of SIDES) for (const door of DOORS) {
			const s = up(STOPS), t = stops(s, side, door), e = body(f(s))!, y = side < 0 ? f(s).top + 6 : f(s).bottom - 6;
			f(s).player.safe = 1e6;
			at(s, 230, 107);
			for (let i = 0; i < 60 * 8; i++) {
				const open = isOpen(t) && now(s).stands.includes(t), had = e.health, x = MINE.doors[i % 3]!, shot = { x, y, vx: 0, vy: side * 270, left: 0.2, damage: 1, passed: [] };
				f(s).growth = [e];
				Object.assign(f(s), { shots: i % 12 ? f(s).shots : [shot], coming: [] });
				s.step(STILL);
				if (!open) expect(e.health, `${side} ${door} at ${t.been.toFixed(2)}`).toBeGreaterThanOrEqual(had - (isOpen(t) ? 1 : 0));
				if (e.health < had) expect(Math.abs(e.x - MINE.doors[door]!)).toBeLessThan(1);
			}
		}
	});
	test('a shot at either of the other doors does nothing, and one at the open one does', () => {
		for (const side of SIDES) for (const door of DOORS) for (const aims of DOORS) {
			const s = up(STOPS), t = stops(s, side, door), e = body(f(s))!, had = e.health;
			f(s).player.safe = 1e6;
			for (; t.been < t.opens + 0.5;) { at(s, 20, 107); Object.assign(f(s).player, { still: 0 }); s.step({ x: -1, y: 0 }); }
			const mid = e.health;
			expect(mid).toBe(had);
			f(s).shots.push({ x: MINE.doors[aims]!, y: 107, vx: 0, vy: side * 270, left: 0.6, damage: 3, passed: [] } as never);
			run(s, 0.55, { x: -1, y: 0 });
			expect(mid - e.health, `${side}, ${door} open, at ${aims}`).toBe(aims === door ? 3 : 0);
		}
	});
	test('nothing about the train itself hurts or moves her: in, out, and with its doors opening and shutting right beside her', () => {
		for (const side of SIDES) for (const door of DOORS) for (const x of [14, ...MINE.doors, 446]) {
			const s = up(STOPS), t = stops(s, side, door), had = s.run.health, y = edge(s, side) - side * 2;
			at(s, x, y);
			// None of its luggage, which is another thing.
			t.done = 99; t.most = 0;
			run(s, t.shuts + STANDS.waits + STANDS.goes + 0.5);
			expect([s.run.health, f(s).player.x, now(s).stands.length], `${side} ${door} ${x}`).toEqual([had, x, 0]);
		}
	});
	test('luggage is marked only once the door\'s open, for all the time it says, and it doesn\'t hurt before it rolls or anywhere that isn\'t marked', () => {
		for (const [side, door, way] of ALL_STOPS) {
			const s = up(STOPS), t = stops(s, side, door, door, way), first = new Map<object, number>();
			for (let i = 0; i < 60 * 9; i++) {
				const p = at(s, 12 + (i * 7) % 436, f(s).top + (i * 13) % 82), had = s.run.health, { top, bottom } = f(s);
				p.safe = 0;
				s.step(STILL);
				for (const c of now(s).cases) { if (!first.has(c)) { first.set(c, t.been); expect(t.been).toBeGreaterThanOrEqual(t.opens); expect(c.of).toBe(STOP.warns); } expect(caseAt(c).y).toBeGreaterThan(top - 40); expect(caseAt(c).y).toBeLessThan(bottom + 40); }
				if (s.run.health < had) { expect(now(s).cases.some((c) => c.left <= 0 && Math.hypot(caseAt(c).x - p.x, caseAt(c).y - p.y) < CASE.wide + 2)).toBe(true); s.run.health = s.run.full; }
				Object.assign(f(s), { coming: [], growth: f(s).growth.filter((e) => e.kind === KIND) });
			}
			expect(first.size).toBe(MINE.ways[way]!.length);
		}
	});
	test('right by the open door she can stand the whole time, unless it comes along the platform', () => {
		for (const [side, door, way] of ALL_STOPS) if (!MINE.ways[way]!.some((w) => w.deep)) {
			const x = MINE.doors[door]!, safe = [0, -14, 14, -28, 28].flatMap((dx) => [8, 16, 24, 34].map((dy) => [x + dx, dy] as const)).filter(([x, dy]) => {
				const s = up(STOPS), t = stops(s, side, door, door, way), y = edge(s, side) - side * dy, had = s.run.health;
				for (; t.been < t.shuts;) { at(s, x, y); s.step(STILL); Object.assign(f(s), { coming: [] }); }
				return s.run.health === had && x > 12 && x < 448;
			});
			expect(safe.length, `side ${side}, door ${door}, way ${way}`).toBeGreaterThan(0);
		}
	});
	test('whatever way it comes, somebody by the open door who steps over to the nearest spot that isn\'t marked is never hit, and never goes far', () => {
		for (const [side, door, way] of ALL_STOPS) {
			const s = up(STOPS), t = stops(s, side, door, door, way), x = MINE.doors[door]!, y = (dy: number) => edge(s, side) - side * dy, had = s.run.health, spots = [-30, -15, 0, 15, 30].flatMap((dx) => Array.from({ length: 15 }, (_, i) => ({ x: x + dx, y: y(8 + i * 4) })));
			let went = 0;
			at(s, x, y(20));
			for (; t.been < t.shuts;) {
				const p = f(s).player, away = (o: { x: number; y: number }) => Math.hypot(o.x - p.x, o.y - p.y), to = soon(sim(s), here(s), p) < 1.2 ? spots.filter((o) => soon(sim(s), here(s), o) === Infinity).sort((a, b) => away(a) - away(b))[0] : undefined, d = to ? away(to) || 1 : 1;
				if (to) went += 1 / 60;
				s.step(to ? { x: (to.x - p.x) / d, y: (to.y - p.y) / d } : STILL);
				Object.assign(f(s), { coming: [] });
			}
			expect(s.run.health, `side ${side}, door ${door}, way ${way}`).toBe(had);
			expect(went).toBeLessThan(STOP.stands / 2);
		}
	});
	test('between the other two doors isn\'t safe: in each of the ways it comes, luggage gets to both of them', () => {
		for (const [side, door, way] of ALL_STOPS) for (const other of DOORS) if (other !== door && !MINE.ways[way]!.some((w) => w.deep)) {
			const s = up(STOPS), t = stops(s, side, door, door, way), had = s.run.health, y = edge(s, side) - side * 30;
			for (; t.been < t.shuts;) { at(s, MINE.doors[other]!, y); s.step(STILL); Object.assign(f(s), { coming: [] }); }
			expect(s.run.health, `side ${side}, door ${door}, at ${other}, way ${way}`).toBeLessThan(had);
		}
	});
	test('stood there wound up by a door that\'s still shut, she holds on to it till it opens, whatever she\'s carrying', () => {
		for (const weapon of WEAPONS.filter((w) => !fightContent.weapons[w]!.from)) for (const side of SIDES) {
			const s = up(STOPS), t = stops(s, side, 1), e = body(f(s))!, had = e.health, p = f(s).player;
			s.run.weapon = weapon;
			t.done = 99; t.most = 0;
			for (; t.been < t.opens - 0.5;) s.step({ x: Math.floor(t.been * 4) % 2 ? 1 : -1, y: 0 });
			at(s, MINE.doors[1]!, edge(s, side) - side * 30);
			p.charge = 1;
			for (; t.been < t.opens;) s.step(STILL);
			expect([weapon, p.charge > 0.9]).toEqual([weapon, true]);
			run(s, 1.5);
			expect(had - e.health, weapon).toBeGreaterThan(2);
		}
	});
	test('only a little of it gets off, never out of the door that\'s open, and not before the end', () => {
		for (const side of SIDES) for (const door of DOORS) {
			const s = up(STOPS), t = stops(s, side, door);
			f(s).player.safe = 1e6;
			for (; t.been < t.shuts - 1;) { at(s, 230, 107); s.step(STILL); expect(f(s).coming).toEqual([]); expect(f(s).growth).toHaveLength(1); }
			run(s, 1.5);
			const off = [...f(s).coming, ...f(s).growth.filter((e) => e.kind !== KIND)];
			expect(off.length).toBeGreaterThan(0);
			expect(off.length).toBeLessThan(7);
			for (const o of off) expect(Math.abs(o.x - MINE.doors[door]!)).toBeGreaterThan(40);
		}
	});
});

describe('the fight', () => {
	test('there are three safe seconds when she comes in, wherever she stands', () => {
		for (const y of [70, 105, 142]) { const s = there(), had = s.run.health; f(s).player.y = y; run(s, 3); expect(s.run.health).toBe(had); }
	});
	test('it can\'t be won with a gun that does nothing', () => {
		const weapons = structuredClone(ALL.weapons), blunt = (o: unknown): void => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k === 'damage') (o as Record<string, unknown>)[k] = 0; else blunt(v); };
		blunt(weapons);
		const s = there({ ...ALL, weapons });
		run(s, 7);
		for (let i = 0; i < 60 * 120; i++) { f(s).player.safe = 9; s.run.health = 5; s.step({ x: 0, y: Math.floor(i / 90) % 2 ? 0 : Math.floor(i / 180) % 2 ? 1 : -1 }); }
		expect([s.run.phase, body(f(s))?.health, f(s).boss?.gone]).toEqual(['fight', IT.health, undefined]);
	});
	test('closing the page in the middle of any of it loses nothing', () => {
		for (const begin of [(s: Shift) => void comes(s, 1, -1), (s: Shift) => void stops(s, -1, 2, 0, 1)]) {
			const s = up(begin(up()) === undefined ? STOPS : 0);
			begin(s);
			for (let k = 0; k < 6; k++) {
				run(s, 0.9);
				const [again, on] = [0, 1].map(() => { const one = new Shift(s.content, JSON.parse(JSON.stringify(s.run))); run(one, 3); return one; });
				expect(JSON.stringify(again!.run)).toBe(JSON.stringify(on!.run));
				expect(now(again!).crowd).toHaveLength(MINE.waiting);
			}
			const on = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
			run(on, 2); run(s, 2);
			expect(JSON.parse(JSON.stringify(on.run))).toEqual(JSON.parse(JSON.stringify(s.run)));
		}
	});
	test('once it\'s dead one more comes in and stops, whoever was waiting goes, and it\'s all the same if she leaves and comes back', () => {
		for (const begin of [(s: Shift) => void comes(s, 1, -1, { left: -0.3 }), (s: Shift) => void Object.assign(stops(s, 1, 1), { been: 3.4 })]) {
			const s = up(MINE.stages.length - 1);
			begin(s);
			run(s, 0.1);
			f(s).growth = f(s).growth.filter((e) => e.kind !== KIND);
			const all = run(s, 14);
			expect(all.some((h) => h.type === 'voice' && h.says === MINE.over)).toBe(true);
			expect(beaten(s.content, s.run)).toBe(true);
			while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
			run(s, 1);
			const left = () => ({ things: f(s).things.map(({ kind, x, y }) => ({ kind, x, y })), growth: f(s).growth.length, waiting: now(s).crowd?.length ?? 0, trains: now(s).trains.length + now(s).stands.length, is: now(s).is }), was = left(), paid = () => s.run.opened.filter((id) => id === MARK).length;
			expect(was).toMatchObject({ growth: 0, waiting: 0, trains: 0, is: 'gone' });
			expect(paid()).toBe(1);
			for (let i = 0; i < 2; i++) { goIn(s.content, s.run, ROOM, null); run(s, 3); expect(left()).toEqual(was); expect(paid()).toBe(1); }
		}
	});
});

describe('on screen', () => {
	/** A canvas that draws nothing, and everything it was asked to draw. */
	const paper = () => {
		const asked: string[] = [], show = (v: unknown): string => (typeof v === 'number' ? v.toFixed(2) : typeof v === 'object' ? '' : String(v));
		const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : (...all: unknown[]) => { asked.push(`${String(name)} ${all.map(show).join()}`); return pen; }), set: (_, name, v) => { asked.push(`${String(name)}=${show(v)}`); return true; } });
		const canvas = () => ({ width: 0, height: 0, getContext: () => pen }) as unknown as HTMLCanvasElement;
		vi.stubGlobal('document', { createElement: canvas });
		return { canvas, asked };
	};
	const HERE = { name: '', color: '#000', read: 0, sky: 'day' as const }, WITH = { train: null, stick: null, exits: { down: false, up: false }, name: (id: string) => id };
	afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
	/** The same moment twice, with one thing about it different, until `done`, and for how many frames they look just the same. */
	const alike = (size: readonly [number, number], make: () => Shift, one: (s: Shift) => void, other: (s: Shift) => void, done: (s: Shift) => boolean) => {
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
		const { canvas, asked } = paper(), all = [one, other].map((begin) => { const s = make(), scene = new Scene(canvas(), art, ALL, false); begin(s); f(s).player.safe = 1e6; scene.resize(...size); return { s, frame: () => { s.step(STILL); asked.length = 0; scene.step(s.run, HERE); scene.draw(s.run, HERE, WITH); return asked.join('\n'); } }; });
		for (let frames = 0; ; frames++) { const same = all[0]!.frame() === all[1]!.frame(); if (!same || done(all[0]!.s)) return { frames, same, done: done(all[0]!.s) }; }
	};
	const SIZES = [[1704, 786], [1136, 520]] as const;
	test('until its light\'s on the rails nothing but whoever\'s waiting gives away which side it\'s on, and then it\'s all there at once', () => {
		for (const size of SIZES) for (const stage of BY) for (const said of SIDES) {
			const went = alike(size, () => up(stage), (s) => comes(s, -1, said, { knows: 99 }), (s) => comes(s, 1, said, { knows: 99 }), (s) => now(s).trains[0]!.lit !== undefined);
			expect(went, `${size} stage ${stage}`).toMatchObject({ same: false, done: true });
			expect(went.frames).toBeGreaterThan(20);
		}
	});
	test('until the door opens nothing but whoever\'s waiting gives away which it\'ll be', () => {
		for (const size of SIZES) for (const side of SIDES) {
			const went = alike(size, () => { const s = up(STOPS); s.step(STILL); now(s).crowd = []; return s; }, (s) => stops(s, side, 0, 1), (s) => stops(s, side, 2, 1), (s) => isOpen(now(s).stands[0]!));
			expect(went, `${size} side ${side}`).toMatchObject({ same: false, done: true });
			expect(went.frames).toBeGreaterThan(100);
		}
	});
	test('all of it can be drawn, and once it\'s dead its train stands there when she comes back', () => {
		const { canvas, asked } = paper(), s = up(STOPS), scene = new Scene(canvas(), art, ALL, false), look = () => { scene.step(s.run, HERE); asked.length = 0; scene.draw(s.run, HERE, WITH); return asked.length; };
		scene.resize(1136, 520);
		now(s).left = 0;
		for (let i = 0; i < 60 * 15; i++) { f(s).player.safe = 9; s.step(STILL); if (i % 5 === 0) expect(look()).toBeGreaterThan(50); }
		f(s).growth = [];
		for (let i = 0; i < 60 * 14 && f(s).boss; i++) { s.step(STILL); if (i % 5 === 0) look(); }
		expect(f(s).boss).toBeNull();
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		goIn(s.content, s.run, ROOM, null);
		expect(look()).toBeGreaterThan(50);
	});
});

describe('mistakes in the file', () => {
	const broken = (change: (p: Expresses) => void) => { const c = structuredClone(fightContent); change(c.rooms[ROOM]!.does!.find((p): p is Expresses => p.do === 'expresses')!); return checkFight(c, REAL).join('\n'); };
	const first = (p: Expresses, at: number) => p.stages[at]!.turns[0]!.find((d) => d.do === 'comes') as { lamp: number };
	test('there are none', () => expect(broken(() => {})).toBe(''));
	test('a light too late to walk clear of, or for even a dash', () => { expect(broken((p) => { first(p, 0).lamp = 0.6; })).toContain('long enough to walk'); expect(broken((p) => { first(p, BY.at(-1)!).lamp = 0.4; })).toContain('long enough to dash'); });
	test('something getting off that there isn\'t any of', () => expect(broken((p) => { (p.stages[STOPS]!.turns[0]![0] as { leaves: string }).leaves = 'nobody'; })).toContain('"nobody" gets off its train'));
	test('a door without a name', () => expect(broken((p) => { p.names.push('last'); })).toContain('a name for each'));
	test('luggage with nowhere to go', () => expect(broken((p) => { p.ways[0]!.push({ at: 1, from: 0 }); })).toContain('luggage comes "from" 0 or 1'));
	test('half the floor or less', () => expect(broken((p) => { p.reach = 40; })).toContain('past the middle of the floor'));
});
