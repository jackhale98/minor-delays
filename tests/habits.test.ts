import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import type { Behavior } from '../src/rules/content.ts';
import { STEP, step } from '../src/rules/fight.ts';
import { bring, wave } from '../src/rules/growth.ts';
import { aloft, guarded, HOOK, PRY } from '../src/rules/habits.ts';
import { hit, nearest } from '../src/rules/hits.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Growth, Input, Sim } from '../src/rules/state.ts';
import { board, COIL, did, empty, f, HOME, put, RIVET, run, start, STILL, thing, where, away } from './rules.ts';

const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) }), her = (s: Shift, x: number, y: number, more = {}) => Object.assign(f(s).player, { x, y, still: 9, safe: 0, ...more });
/** Awake, with its health as it would be. */
const wakes = (s: Shift, kind: string, x: number, y: number, more: Partial<Growth> = {}) => { const { health } = fightContent.enemies[kind]!; return put(s, kind, x, y, { stun: 0, timer: 0.1, second: 1, health, full: health, ...more }); };
const does = <K extends Behavior['do']>(kind: string, _: K) => fightContent.enemies[kind]!.behavior as Extract<Behavior, { do: K }>;
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** She can't fire, so whatever happens is up to it. */
const unarmed = { fire: 1e9 };

describe('small fry', () => {
	const line = (s: Shift, x = 120, y = 100) => { bring(sim(s), 'small-fry', x, y, { stun: 0 }); run(s, 2); return f(s).growth; };
	test('they come up one after another out of the same spot, and count for less in a crowd', () => {
		// Only them and one other kind, so it's the same crowd whatever else there is.
		const { enemies } = fightContent, s = empty(RIVET, { ...fightContent, enemies: { crawler: enemies.crawler!, 'small-fry': enemies['small-fry']! } });
		her(s, 330, 130, unarmed);
		f(s).waited = 0;
		s.run.at = where(HOME); away(s, 5);
		wave(sim(s), 40);
		const fry = f(s).coming.filter((m) => m.kind === 'small-fry').length, others = f(s).coming.length - fry;
		expect(fry).toBeGreaterThan(0);
		const most = 9 + 5 * fightContent.shifts.far.crowd;
		expect(fry + others).toBeGreaterThan(9);
		run(s, 0.85);
		const at = f(s).growth.filter((e) => e.kind === 'small-fry').length;
		expect(at).toBe(fry);
		expect(others + fry).toBeLessThanOrEqual(Math.ceil(most) + 1);
		run(s, 1.3);
		expect(f(s).growth.filter((e) => e.kind === 'small-fry').length + s.run.killed).toBeGreaterThanOrEqual(fry * 5);
	});
	test('the first walks where she walked, and each of the rest where the one in front did', () => {
		const s = empty();
		her(s, 200, 100, unarmed);
		line(s);
		// Along, then down, then back: the first cuts no corners.
		const been: { x: number; y: number }[] = [];
		const ways: [number, number, number][] = [[1, 0, 1.4], [0, 1, 0.7], [-1, 0, 1.4]];
		let far = 0;
		for (const [x, y, t] of ways) run(s, t, () => { const p = f(s).player; been.push({ x: p.x, y: p.y }); const first = f(s).growth.find((e) => e.after === undefined)!; if (first.path!.length > 3 && first.x > 205) far = Math.max(far, Math.min(...been.map((b) => apart(b, first)))); return { x, y }; });
		expect(far).toBeLessThan(14);
		const all = f(s).growth, gaps = all.filter((e) => e.after !== undefined).map((e) => apart(e, all.find((o) => o.id === e.after)!));
		expect(all).toHaveLength(5);
		expect(Math.max(...gaps)).toBeLessThan(22);
		expect(Math.min(...gaps)).toBeGreaterThan(5);
	});
	test('one hit each, and the next in line carries on', () => {
		const s = empty();
		her(s, 330, 130, unarmed);
		const all = line(s);
		away(s, 16);
		expect(bring(sim(s), 'small-fry', 60, 80).full).toBe(1);
		const [first, second] = all, path = first!.path;
		hit(sim(s), first!, 1);
		expect(first!.dead).toBe(true);
		expect(second!).toMatchObject({ after: undefined, path });
	});
	test('asleep in a tunnel, they\'re in a row and wake together', () => {
		const s = empty();
		bring(sim(s), 'small-fry', 200, 100, { asleep: true });
		expect(f(s).growth.map((e) => e.asleep)).toEqual(Array(5).fill(true));
		her(s, 190, 110);
		run(s, 0.1);
		expect(f(s).growth.some((e) => e.asleep)).toBe(false);
	});
	test('by day it hears her coming down the tunnel, and once the trains have stopped it doesn\'t', () => {
		const notices = (kind: string) => {
			const s = empty();
			s.run.kind = kind;
			f(s).kind = 'tunnel';
			f(s).nextWave = 1e6;
			let off = 0;
			for (let x = 40; x < 400 && !off; x += 4) { bring(sim(s), 'crawler', 380, 100, { asleep: true }); her(s, x, 100); s.step({ x: 1, y: 0 }); if (f(s).growth.some((e) => !e.asleep)) off = 380 - x; f(s).growth = []; }
			return off;
		};
		expect(notices('owl')).toBeLessThan(60);
		for (const kind of ['rush', 'day', 'late']) expect(notices(kind)).toBeGreaterThan(150);
	});
});

describe('a pickpocket', () => {
	const heart = (s: Shift, x: number, y: number) => void f(s).hearts.push({ x, y, left: 14 });
	test('it takes health off the floor and leaves by the nearest door with it', () => {
		const s = empty();
		her(s, 420, 150, unarmed);
		heart(s, 200, 110);
		const e = wakes(s, 'pickpocket', 160, 110), all = run(s, 1);
		expect(did(all, 'take')).toBe(1);
		expect(f(s).hearts).toHaveLength(0);
		expect(e.got).toEqual({ hearts: 1, charge: 0 });
		const rest = run(s, 6), left = rest.find((h) => h.type === 'leave')!;
		expect(f(s).exits.some((x) => Math.abs(x - left.x) < 10)).toBe(true);
		expect(left.y).toBeLessThan(f(s).top + 14);
		expect([did(rest, 'die'), s.run.killed, f(s).growth.length]).toEqual([0, 0, 0]);
	});
	test('it stands at the door for a moment before it goes, and it can still be hit there', () => {
		// There's always the chance of one of its own on top, so not here.
		const content = structuredClone(fightContent);
		content.enemies.pickpocket!.drops = 0;
		const s = empty(RIVET, content);
		her(s, 420, 150, unarmed);
		const e = wakes(s, 'pickpocket', f(s).exits[0]!, f(s).top + 4, { stage: 2, got: { hearts: 2, charge: 0 } });
		run(s, 0.2);
		expect(e.stage).toBe(3);
		expect(run(s, 0.5).some((h) => h.type === 'leave')).toBe(false);
		expect(hit(sim(s), e, 99)).toBe(true);
		expect(f(s).hearts).toHaveLength(2);
	});
	test('with nothing on the floor it takes her charge, with a warning, and gives it back when it dies', () => {
		const s = empty();
		her(s, 200, 120, { charge: 1, ...unarmed });
		const e = wakes(s, 'pickpocket', 232, 120, { timer: 0 });
		let warned = 0;
		while (!e.got?.charge && warned < 3) { step(sim(s), { x: 0.01, y: 0 }); f(s).player.charge = Math.max(f(s).player.charge, e.stage < 2 ? 1 : 0); if (e.stage === 1) warned += STEP; }
		expect(warned).toBeGreaterThan(0.55);
		expect(f(s).player.charge).toBe(0);
		expect(s.run.health).toBe(s.run.full);
		hit(sim(s), e, 99);
		expect(f(s).player.charge).toBe(1);
	});
	test('walk away in time, or dash at the last moment, and it misses', () => {
		const away = empty();
		her(away, 200, 120, { charge: 1, ...unarmed });
		const slow = wakes(away, 'pickpocket', 216, 120, { stage: 1, timer: does('pickpocket', 'steal').windup });
		run(away, 0.7, { x: -1, y: 0 });
		expect([slow.stage, slow.got?.charge]).toEqual([0, 0]);
		for (const input of [{ x: -1, y: 0, dash: true }, { x: 0, y: 1, dash: true }]) {
			const s = empty();
			her(s, 200, 120, { charge: 1, ...unarmed });
			const { windup } = does('pickpocket', 'steal'), e = wakes(s, 'pickpocket', 216, 120, { stage: 1, timer: windup });
			run(s, windup - 0.1);
			expect(e.stage).toBe(1);
			run(s, 0.12, input);
			expect([input, e.stage, e.got?.charge ?? 0]).toEqual([input, 0, 0]);
		}
	});
	test('it runs off with thrown bait, which goes off in its hands', () => {
		const s = empty();
		her(s, 60, 150, unarmed);
		f(s).bait = { x: 220, y: 110, left: 3 };
		const e = wakes(s, 'pickpocket', 200, 110);
		run(s, 1.2);
		expect(f(s).bait!.by).toBe(e.id);
		expect(apart(f(s).bait!, e)).toBeLessThan(3);
		// The rest go after it.
		const other = wakes(s, 'crawler', e.x + 60, e.y), before = apart(other, e);
		run(s, 0.4);
		expect(apart(other, e)).toBeLessThan(before);
		expect(did(run(s, 2), 'blast')).toBe(1);
	});
	test('it won\'t go out with lit bait in its hands, however long it lasts, and goes once it\'s gone off', () => {
		const s = empty(), e = wakes(s, 'pickpocket', f(s).exits[0]!, f(s).top + 4, { stage: 2, health: 1e6, full: 1e6 });
		her(s, 420, 150, unarmed);
		f(s).bait = { x: e.x, y: e.y, left: 5, by: e.id };
		expect([did(run(s, 4.5), 'leave'), e.stage]).toEqual([0, 3]);
		const after = run(s, 6);
		expect([did(after, 'blast'), did(after, 'leave')]).toEqual([1, 1]);
	});
	test('with nothing worth taking it gives up and goes, so the ride can end', () => {
		const s = empty(), { patience } = does('pickpocket', 'steal');
		// The brakes are over with. Standing through them would give her a charge to take.
		Object.assign(f(s), { left: 0, length: 1, stopping: true });
		her(s, 420, 150, unarmed);
		wakes(s, 'pickpocket', 60, 120);
		const all = run(s, patience - 1);
		expect([did(all, 'leave'), did(all, 'take'), f(s).growth.length, f(s).over]).toEqual([0, 0, 1, null]);
		expect(did(run(s, 8), 'leave')).toBe(1);
		expect(s.run.fight?.over ?? 'arrived').toBe('arrived');
	});
	test('killed with bait, it drops it where it is', () => {
		const s = empty();
		her(s, 60, 150, unarmed);
		const e = wakes(s, 'pickpocket', 220, 110, { stage: 2 });
		f(s).bait = { x: 220, y: 110, left: 3, by: e.id };
		hit(sim(s), e, 99);
		expect(f(s).bait).toMatchObject({ by: undefined, x: 220, y: 110 });
	});
	test('it only touches what\'s loose: nothing she carries, has banked or fights with changes, and it never hurts', () => {
		for (let seed = 1; seed < 6; seed++) {
			const s = empty();
			Object.assign(s.run, { seed, found: [{ find: 'x', cents: 5 }], carrying: ['cat'], powers: { 'arc-weld': 1 } });
			const mine = () => JSON.stringify([s.run.weapon, s.run.powers, s.run.found, s.run.has, s.run.carrying, s.run.skips, s.run.health]), was = mine();
			her(s, 200, 120, unarmed);
			for (const x of [90, 250, 300]) heart(s, x, 100);
			for (const x of [100, 200, 300]) wakes(s, 'pickpocket', x, 100);
			run(s, 20, (t) => ({ x: Math.sin(t * 3), y: 0 }));
			expect(mine()).toBe(was);
			expect(f(s).growth).toEqual([]);
		}
	});
	test('it needs a door, so it stays off platforms and out of cars whose doors nobody has placed', () => {
		const kinds = (s: Shift) => { const seen = new Set<string>(); for (let i = 0; i < 200; i++) { f(s).coming = []; wave(sim(s), 3); f(s).coming.forEach((m) => seen.add(m.kind)); } return seen; };
		const s = empty(); away(s, 15);
		expect(kinds(s)).toContain('pickpocket');
		f(s).exits = [];
		expect(kinds(s)).not.toContain('pickpocket');
	});
});

describe('a door-holder', () => {
	test('nothing gets through from in front, and everything does from behind', () => {
		const s = empty(), e = wakes(s, 'door-holder', 200, 110, { face: -1, second: 0.7 });
		expect(hit(sim(s), e, 3, { from: { x: 120, y: 110 } })).toBe(false);
		expect(f(s).happened.at(-1)).toMatchObject({ type: 'block', id: e.id, fromX: 120 });
		expect(e.health).toBe(e.full);
		expect(hit(sim(s), e, 3, { from: { x: 280, y: 110 } })).toBe(true);
		expect(hit(sim(s), e, 3, { from: { x: 200, y: 40 } })).toBe(true);
		expect(e.health).toBe(e.full - 6);
	});
	for (const weapon of [RIVET, COIL]) test(`what the ${weapon} fires on its own stops at the door`, () => {
		const s = empty(weapon), e = wakes(s, 'door-holder', 200, 110, { face: -1, stun: 0 });
		her(s, 140, 110, { still: 3, fire: 0 });
		const all = run(s, 0.8);
		expect(did(all, 'block')).toBeGreaterThan(0);
		expect(e.health).toBe(e.full);
	});
	test('the coil\'s trail runs along the floor, so setting it off gets under the door', () => {
		const s = empty(COIL), e = wakes(s, 'door-holder', 200, 110, { face: -1, timer: 9 });
		her(s, 140, 110, { still: 0, moved: 1, fire: 9, charge: 1, trail: Array.from({ length: 10 }, (_, i) => ({ x: 194 - i * 6, y: 110 })) });
		const all = run(s, 0.2);
		expect([did(all, 'volley'), did(all, 'block'), e.health < e.full]).toEqual([1, 0, true]);
	});
	test('she aims at anything else in reach first, however much further off it is', () => {
		const s = empty(), e = wakes(s, 'door-holder', 180, 110, { face: -1 }), other = wakes(s, 'crawler', 300, 120);
		expect(nearest(sim(s), { x: 140, y: 110 }, 190)).toBe(other);
		expect(nearest(sim(s), { x: 140, y: 110 }, 100)).toBe(e);
		e.face = 1;
		expect(nearest(sim(s), { x: 140, y: 110 }, 190)).toBe(e);
	});
	test('it\'s open while the door is over its head, and she has time to get out from under it', () => {
		const s = empty(), e = wakes(s, 'door-holder', 180, 110, { face: 1 });
		her(s, 200, 110, unarmed);
		run(s, 0.1);
		expect(e.stage).toBe(1);
		expect(guarded(sim(s), e, f(s).player)).toBe(false);
		expect(hit(sim(s), e, 1, { from: f(s).player })).toBe(true);
		const walked = run(s, 1, { x: 1, y: 0 });
		expect([did(walked, 'land'), did(walked, 'hurt')]).toEqual([1, 0]);
		const still = empty();
		wakes(still, 'door-holder', 180, 110, { face: 1 });
		her(still, 200, 110, unarmed);
		expect(did(run(still, 1.2), 'hurt')).toBe(1);
		expect(still.run.log.hurtBy).toEqual({ 'door-holder': 1 });
	});
	test('dash past it and it takes a while to turn round', () => {
		const s = empty(), e = wakes(s, 'door-holder', 200, 110, { face: -1, second: 0.7 });
		her(s, 167, 118, { ...unarmed, safe: 9 });
		run(s, 0.2, (t) => ({ x: 1, y: 0, dash: t === 0 }));
		expect(f(s).player.x).toBeGreaterThan(e.x + 5);
		expect(guarded(sim(s), e, f(s).player)).toBe(false);
		let open = 0;
		while (e.face < 0 && open < 3) { s.step(STILL); open += STEP; }
		expect(open).toBeGreaterThan(0.4);
		expect(open).toBeLessThan(1.5);
	});
});

describe('a feeder', () => {
	const two = (gap = 70) => { const s = empty(); her(s, 60, 150, { ...unarmed }); const e = wakes(s, 'feeder', 240, 100, { timer: 0 }), sick = wakes(s, 'crawler', 240 + gap, 100, { health: 1, full: 9, stun: 1e6 }); return { s, e, sick }; };
	test('it plugs into whoever needs it and mends them', () => {
		const { s, e, sick } = two(), all = run(s, 2);
		expect(did(all, 'plug')).toBe(1);
		expect(e.on).toBe(sick.id);
		expect(sick.health).toBeGreaterThan(2.5);
		run(s, 12);
		expect(sick.health).toBe(sick.full);
	});
	test('walking through the cord does nothing, and dashing through it pulls it out for a while', () => {
		for (const dash of [false, true]) {
			const { s, e } = two();
			run(s, 0.3);
			her(s, 275, 88, { ...unarmed, safe: 9 });
			const all = run(s, 0.4, (t) => ({ x: 0, y: 1, dash: dash && t === 0 }));
			expect([dash, did(all, 'cut'), e.on !== undefined]).toEqual([dash, dash ? 1 : 0, !dash]);
			if (dash) { const { again } = does('feeder', 'mend'); expect(did(run(s, again - 0.5), 'plug')).toBe(0); expect(did(run(s, 1.5), 'plug')).toBe(1); }
		}
	});
	test('two of them never keep each other going, and it leaves small ones alone', () => {
		const s = empty();
		her(s, 60, 150, unarmed);
		for (const [kind, x] of [['feeder', 300], ['feeder', 340], ['small-fry', 320]] as const) wakes(s, kind, x, 90, { health: 0.5, timer: 0 });
		expect(did(run(s, 3), 'plug')).toBe(0);
	});
	test('on its own it swings the plug at her, with time to step out of the way', () => {
		const at = (input: Input) => { const s = empty(); her(s, 180, 110, unarmed); wakes(s, 'feeder', 240, 110, { timer: 0 }); return run(s, 1.4, input); };
		expect(did(at(STILL), 'hurt')).toBe(1);
		expect(did(at({ x: 0, y: 1 }), 'hurt')).toBe(0);
	});
	test('the plug is live, so it sets off water', () => {
		const s = empty();
		her(s, 180, 110, unarmed);
		thing(s, 'puddle', 168, 110, 22);
		wakes(s, 'feeder', 240, 110, { timer: 0 });
		expect(did(run(s, 1.8), 'current')).toBe(1);
	});
});

describe('a straphanger', () => {
	const over = (more: Partial<Growth> = {}) => { const s = empty(); her(s, 200, 120, { still: 0, charge: 0, fire: 0 }); const e = wakes(s, 'straphanger', 204, 118, { timer: 0, ...more }); return { s, e, b: does('straphanger', 'hang') }; };
	test('up there nothing hits it and nothing aims at it', () => {
		const { s, e } = over();
		e.wait = 1e6;
		expect(aloft(sim(s), e)).toBe(true);
		expect(nearest(sim(s), f(s).player, 200)).toBeNull();
		expect(hit(sim(s), e, 99)).toBe(false);
		f(s).shots.push({ x: 190, y: 118, vx: 270, vy: 0, left: 0.85, damage: 9, heavy: true, around: false, keeps: 0, through: 0, passed: [] });
		f(s).braking = 0.05;
		run(s, 0.4, { x: 0.3, y: 0 });
		expect([e.health, e.vx, f(s).shots.length]).toEqual([e.full, 0, 1]);
	});
	test('it stops over her when she stops, and where it lands is settled before it drops', () => {
		const { s, e, b } = over();
		run(s, b.still + 0.1);
		expect(e.stage).toBe(1);
		const { ax, ay } = e, all = run(s, b.windup, { x: 1, y: 0 });
		expect([e.ax, e.ay]).toEqual([ax, ay]);
		expect([did(all, 'land'), did(all, 'hurt')]).toEqual([1, 0]);
		const still = over();
		expect(did(run(still.s, b.still + b.windup + 0.2), 'hurt')).toBe(1);
	});
	test('it hits whatever\'s under it, and nothing else about it hurts', () => {
		const { s, b } = over(), under = wakes(s, 'crawler', 205, 122, { stun: 1e6 });
		run(s, 0.55);
		f(s).player.safe = 9;
		run(s, b.windup + 0.1);
		expect(under.health).toBeLessThanOrEqual(0);
	});
	test('then it comes down for it, and that\'s when she can hit it', () => {
		const { s, e, b } = over();
		her(s, 120, 120, { ...unarmed, still: 0 });
		Object.assign(e, { stage: 1, timer: 0.05, ax: 204, ay: 118 });
		run(s, 0.1 + b.climbs);
		expect([e.stage, aloft(sim(s), e)]).toEqual([3, false]);
		expect(nearest(sim(s), f(s).player, 200)).toBe(e);
		expect(hit(sim(s), e, 1)).toBe(true);
		run(s, b.down);
		expect(aloft(sim(s), e)).toBe(true);
	});
	test('it drops it in the end even if she never stops, so a ride always finishes', () => {
		const { s, b } = over();
		expect(did(run(s, b.patience + b.windup + 3, (t) => ({ x: Math.sin(t * 2), y: 0 })), 'land')).toBeGreaterThan(0);
	});
	test('it needs a rail, and there\'s only ever one', () => {
		const s = empty(); away(s, 16);
		let most = 0;
		for (let i = 0; i < 300; i++) { f(s).coming = []; wave(sim(s), 9); most = Math.max(most, f(s).coming.filter((m) => m.kind === 'straphanger').length); }
		expect(most).toBe(1);
		for (const [id, r] of Object.entries(fightContent.rooms)) if (r.kind !== 'car' && r.kind !== 'bus') expect([id, r.rail ?? false]).toEqual([id, false]);
	});
});

describe('a hook and line', () => {
	const TOOL = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.hooks)!;
	/** In a car with one of these beside her, about to dash past it. */
	const by = (kind: string, tool: string | null = TOOL, more: Partial<Growth> = {}, far = 24) => { const s = empty(); s.run.tools = tool ? [tool] : []; s.run.tool = tool; her(s, 180, 120, unarmed); f(s).player.charge = 1; const e = wakes(s, kind, 180 + far, 118, { timer: 1e6, ...more }); return { s, e }; };
	const past = (s: Shift, x = -1) => { s.step({ x, y: 0, dash: true }); return [...f(s).happened, ...run(s, 0.3)]; };
	test('a dash near a straphanger has it down off the rail, where she can hit it', () => {
		const { s, e } = by('straphanger');
		expect(aloft(sim(s), e)).toBe(true);
		expect(did(past(s), 'hook')).toBe(1);
		expect([aloft(sim(s), e), e.stun > HOOK.stuns - 0.5, hit(sim(s), e, 1)]).toEqual([false, true, true]);
		run(s, HOOK.stuns);
		const { down, climbs } = does('straphanger', 'hang');
		run(s, down + climbs);
		expect(aloft(sim(s), e)).toBe(true);
	});
	test('and near a pickpocket, whatever it took', () => {
		const { s, e } = by('pickpocket', TOOL, { stage: 2, got: { hearts: 2, charge: 0.5 } });
		f(s).bait = { x: e.x, y: e.y, left: 5, by: e.id } as NonNullable<ReturnType<typeof f>['bait']>;
		expect(did(past(s), 'hook')).toBe(1);
		expect([f(s).hearts.length, e.got, f(s).bait?.by, e.stun > 0]).toEqual([2, { hearts: 0, charge: 0 }, undefined, true]);
	});
	test.each([['without it', null, 24], ['with something else', Object.keys(fightContent.tools).find((id) => id !== TOOL)!, 24], ['from too far off', TOOL, HOOK.reach + 40]] as const)('%s, a dash is only a dash', (_, tool, far) => {
		const { s, e } = by('straphanger', tool, {}, far);
		expect([did(past(s), 'hook'), aloft(sim(s), e)]).toEqual([0, true]);
	});
	test('it does nothing to anything else, or if she only walks', () => {
		const { s, e } = by('crawler');
		expect([did(past(s), 'hook'), e.stun <= 0]).toEqual([0, true]);
		const walks = by('straphanger').s;
		expect(did(run(walks, 0.4, { x: 1, y: 0 }), 'hook')).toBe(0);
	});
});

describe('a pry bar', () => {
	const TOOL = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.pries)!;
	const HOLDER = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.guard)!;
	const by = (kind: string, tool: string | null = TOOL, far = 24) => { const s = empty(); s.run.tools = tool ? [tool] : []; s.run.tool = tool; her(s, 180, 120, unarmed); return { s, e: wakes(s, kind, 180 + far, 118, { face: -1 }) }; };
	const past = (s: Shift) => { s.step({ x: 1, y: 0, dash: true }); return [...f(s).happened, ...run(s, 0.3)]; };
	test('a dash has the door off whatever\'s behind one, and it\'s off for good', () => {
		const { s, e } = by(HOLDER), from = { x: e.x - 40, y: e.y };
		expect([guarded(sim(s), e, from), hit(sim(s), e, 1, { from })]).toEqual([true, false]);
		expect(did(past(s), 'pry')).toBe(1);
		expect([e.pried, e.stun > 0]).toEqual([true, true]);
		run(s, PRY.stuns + 1);
		for (const x of [-40, 40]) expect([guarded(sim(s), e, { x: e.x + x, y: e.y }), hit(sim(s), e, 1, { from: { x: e.x + x, y: e.y } })]).toEqual([false, true]);
		f(s).player.dashWait = 0;
		Object.assign(f(s).player, { x: e.x - 20, y: e.y });
		expect(did(past(s), 'pry')).toBe(0);
	});
	test.each([['without it', null, 24], ['with something else', Object.keys(fightContent.tools).find((id) => id !== TOOL)!, 24], ['from too far off', TOOL, 110]] as const)('%s, a dash is only a dash', (_, tool, far) => {
		const { s, e } = by(HOLDER, tool, far);
		expect([did(past(s), 'pry'), e.pried]).toEqual([0, undefined]);
	});
	test('it does nothing to anything that isn\'t holding one', () => {
		const { s, e } = by('crawler');
		expect([did(past(s), 'pry'), e.pried]).toEqual([0, undefined]);
	});
});

describe('twists', () => {
	const only = (s: Shift, twist: string) => { f(s).twists = { [twist]: 1 }; return s; };
	test('only what wears something here has one, and they never change what else happens', () => {
		const s = only(empty(), 'live'), seed = () => s.run.seed, of = (kind: string) => bring(sim(s), kind, 200, 100).twist;
		expect(of('crawler')).toBe('live');
		for (const kind of ['eel', 'nest', 'small-fry', 'pickpocket', 'straphanger']) expect([kind, of(kind)]).toEqual([kind, undefined]);
		const played = (twists: Record<string, number>) => { s.run.seed = 5; s.run.ids = 100; f(s).twists = twists; bring(sim(s), 'crawler', 90, 90); return seed(); };
		expect(played({ live: 1 })).toBe(played({}));
	});
	test('about as many have one as the line says', () => {
		const s = empty();
		f(s).twists = { leaky: 0.2, live: 0.1 };
		const all = Array.from({ length: 2000 }, () => bring(sim(s), 'crawler', 200, 100).twist), share = (id?: string) => all.filter((t) => t === id).length / 2000;
		expect(share('leaky')).toBeGreaterThan(0.16);
		expect(share('leaky')).toBeLessThan(0.24);
		expect(share('live')).toBeGreaterThan(0.07);
		expect(share(undefined)).toBeGreaterThan(0.65);
	});
	test('a leaky one leaves small puddles that dry up', () => {
		const s = empty();
		her(s, 60, 150, unarmed);
		wakes(s, 'crawler', 380, 90, { twist: 'leaky' });
		run(s, 6, { x: 0, y: 0 });
		const wet = f(s).things.filter((t) => t.kind === 'puddle');
		expect(wet.length).toBeGreaterThan(1);
		expect(wet.length).toBeLessThan(5);
		expect(wet.every((t) => t.left !== null)).toBe(true);
	});
	test('where a live one dies, the floor goes live after a warning, and it\'s counted apart', () => {
		const s = empty(), e = wakes(s, 'crawler', 200, 110, { twist: 'live' });
		her(s, 206, 110, unarmed);
		hit(sim(s), e, 99);
		expect(did(run(s, 1), 'hurt')).toBe(0);
		expect(did(run(s, 1), 'hurt')).toBe(1);
		expect(s.run.log.hurtBy).toEqual({ 'crawler/live': 1 });
		run(s, 1);
		expect(f(s).sparks).toEqual([]);
	});
	test('when one of two roommates dies the other climbs out, and that\'s all of them', () => {
		const s = start();
		// Packed, so it could have got another two.
		board(s, { load: 'packed' });
		Object.assign(only(s, 'roommates').run.fight!, { things: [], nextWave: 1e6, jolt: null, shorts: false });
		her(s, 60, 150, unarmed);
		const e = wakes(s, 'lamp-eater', 300, 100, { twist: 'roommates' });
		hit(sim(s), e, 99);
		const [other, ...more] = f(s).growth.filter((o) => o.health > 0);
		expect(more).toEqual([]);
		expect(other).toMatchObject({ kind: 'lamp-eater' });
		expect(other!.twist).toBeUndefined();
		expect(other!.health).toBeLessThan(e.full);
		hit(sim(s), other!, 99);
		expect(f(s).growth.filter((o) => o.health > 0)).toEqual([]);
	});
	test('there are roommates only when the real car is packed', () => {
		for (const load of ['quiet', 'busy', 'packed']) {
			const s = start();
			board(s, { load });
			f(s).twists = { roommates: 1 };
			expect([load, bring(sim(s), 'crawler', 200, 100).twist]).toEqual([load, load === 'packed' ? 'roommates' : undefined]);
		}
	});
	test('a retired one never turns up', () => {
		const content = structuredClone(fightContent);
		content.twists.live!.hidden = true;
		const s = empty(RIVET, content);
		f(s).twists = { live: 1 };
		expect(bring(sim(s), 'crawler', 200, 100).twist).toBeUndefined();
	});
});

describe('all of them', () => {
	test('every warning gives at least as long as the shortest there was before them', () => {
		const windup = (kind: string) => { const { behavior: b } = fightContent.enemies[kind]!; return 'windup' in b ? b.windup : Infinity; }, shortest = Math.min(...['crawler', 'eel', 'lamp-eater', 'nest'].map(windup));
		expect(shortest).toBe(0.55);
		for (const kind of Object.keys(fightContent.enemies)) expect([kind, windup(kind) >= shortest]).toEqual([kind, true]);
	});
	test('a room with all of them in it plays the same way twice, and always ends', () => {
		const play = (seed: number) => {
			const s = empty();
			Object.assign(s.run, { seed, health: 99, full: 99 });
			Object.assign(f(s), { left: 12, length: 12, twists: { leaky: 0.3, live: 0.3 } });
			for (const [i, kind] of Object.keys(fightContent.enemies).filter((id) => !fightContent.enemies[id]!.rooted).entries()) bring(sim(s), kind, 60 + i * 45, 90 + i % 3 * 20);
			let t = 0;
			const seen: number[] = [];
			for (; t < 90 && !f(s).over; t += STEP) { s.step(t % 1.6 < 0.7 ? { x: Math.cos(Math.floor(t / 1.6) * 2.4), y: Math.sin(Math.floor(t / 1.6) * 2.4), dash: t % 1.6 < STEP } : STILL); if (f(s)) seen.push(s.run.seed, f(s).player.x, f(s).growth.reduce((sum, e) => sum + e.x + e.y + e.health, 0)); }
			return { t, seen };
		};
		for (const seed of [1, 2, 3, 4]) { const one = play(seed); expect(one.t).toBeLessThan(90); expect(play(seed)).toEqual(one); }
	});
	test('retiring one is one line, and it never comes again', () => {
		const content = structuredClone(fightContent);
		content.enemies.pickpocket!.hidden = true;
		const s = empty(RIVET, content); away(s, 16);
		for (let i = 0; i < 300; i++) { f(s).coming = []; wave(sim(s), 9); expect(f(s).coming.some((m) => m.kind === 'pickpocket')).toBe(false); }
	});
});

describe('what\'s right on top of her', () => {
	const ALL = Object.keys(fightContent.enemies);
	test.each([RIVET, COIL])('the %s hits it, whatever it is and wherever it overlaps her', (weapon) => {
		const missed: string[] = [];
		for (const kind of ALL) for (const [dx, dy] of [[0, 0], [1, 0], [-3, 0], [0, 2], [-2, -3], [4, 1], [6, 0]] as const) {
			const s = empty(weapon), low = ALL.indexOf(kind);
			// Down on the floor and with its door out of the way, and hers to hit with steady fire.
			her(s, 200, 110, { fire: 0, charge: 0 });
			const e = put(s, kind, 200 + dx, 110 + dy, { stage: aloft(sim(s), { ...put(s, kind, 0, 0) }) ? 3 : 0, face: dx < 0 ? -1 : 1 });
			f(s).growth = [e];
			run(s, 0.6);
			if (e.health >= e.full) missed.push(`${kind} ${dx},${dy} ${low}`);
		}
		expect(missed).toEqual([]);
	});
	test.each([RIVET, COIL])('standing still where a straphanger comes down, she hits it with the %s every time', (weapon) => {
		let hits = 0;
		for (let seed = 1; seed <= 20; seed++) {
			const s = empty(weapon), { still, windup, climbs, down } = does('straphanger', 'hang');
			s.run.seed = seed;
			s.run.health = s.run.full = 1e6;
			her(s, 150 + seed * 5, 90 + seed * 3);
			const e = wakes(s, 'straphanger', 150 + seed * 5 + seed % 7, 92 + seed * 3, { timer: 0, health: 1e6, full: 1e6 });
			run(s, still + windup + climbs + down);
			if (e.health < e.full) hits++;
		}
		expect(hits).toBe(20);
	});
	test('a ring goes off around it, and only the half of it that goes that way hits', () => {
		for (const dx of [0, 3]) {
			const s = empty(RIVET), e = put(s, 'crawler', 200 + dx, 110, { health: 1e6, full: 1e6 }), { parts } = fightContent.weapons[RIVET]!.special, [part] = parts;
			her(s, 200, 110, { fire: 1e9, still: 0 });
			run(s, 0.3, (t) => ({ x: 0, y: 0, special: t < 0.01 }));
			if (part!.do !== 'around') throw new Error('It isn\'t a ring any more');
			const hits = (e.full - e.health) / part!.damage;
			expect([dx, hits > part!.shots * 0.3, hits < part!.shots * 0.6]).toEqual([dx, true, true]);
		}
	});
	test('nothing behind her is hit by a shot that goes the other way', () => {
		const s = empty(RIVET), behind = put(s, 'crawler', 195, 110), ahead = put(s, 'crawler', 203, 110);
		her(s, 200, 110, { fire: 0, charge: 0 });
		run(s, 0.1);
		expect([behind.health < behind.full, ahead.health < ahead.full]).toEqual([false, true]);
	});
});
