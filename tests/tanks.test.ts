import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { goIn } from '../src/rules/beyond.ts';
import type { Breaking, FightContent } from '../src/rules/content.ts';
import type { Shift } from '../src/rules/shift.ts';
import { crash, inside, shockAt, strikeThing } from '../src/rules/surroundings.ts';
import { did, empty, f, light, LINES, put, RIVET, run, start, stations, STILL, thing, where } from './rules.ts';

type Spill = Extract<Breaking, { do: 'spill' }>;
type Flood = Extract<Breaking, { do: 'gushes' }>;
const all = Object.entries(fightContent.things), kindOf = (what: Breaking['do']) => all.find(([, t]) => t.glass && t.breaks?.some((b) => b.do === what))![0];
const TANK = kindOf('spill'), WALL = kindOf('gushes'), SPILL = fightContent.things[TANK]!.breaks!.find((b): b is Spill => b.do === 'spill')!, FLOOD = fightContent.things[WALL]!.breaks!.find((b): b is Flood => b.do === 'gushes')!, WATER = SPILL.leaves, BOOTS = Object.keys(fightContent.powers).find((id) => fightContent.powers[id]!.gives.boots)!, SMALL = 'crawler';
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), pools = (s: Shift) => f(s).things.filter((t) => t.kind === WATER);
/** A car with one of them in the middle of it. */
function one(kind = TANK): Shift { const s = empty(); thing(s, kind, 220, 116, undefined, kind === WALL ? [160, 50, 280, 68] : undefined); Object.assign(f(s).player, { x: 60, y: 120 }); s.run.health = s.run.full = 100; return s; }
const hit = (s: Shift, how: 'strike' | 'shock' = 'strike', much = 1) => strikeThing(sim(s), f(s).things.find((t) => fightContent.things[t.kind]!.glass)!, how, much);

describe('a fish tank', () => {
	test('one hit cracks it and the next breaks it, however hard they are, and a shock will do', () => {
		for (const [how, much] of [['strike', 1], ['strike', 7], ['shock', 3]] as const) { const s = one(); expect([hit(s, how, much), pools(s).length, hit(s, how, much), pools(s).length]).toEqual([false, 0, true, 1]); }
	});
	test('her own shots do it', () => {
		const s = one(), p = f(s).player;
		put(s, SMALL, 290, 116, { health: 1e4, full: 1e4 });
		Object.assign(p, { x: 130, y: 116, charge: 1, still: 0, moved: 1 });
		const happened = run(s, 1.5);
		expect(did(happened, 'break')).toBe(1);
	});
	test('growth thrown into it goes straight through', () => {
		const s = one(), e = put(s, SMALL, 218, 116, { vx: 200 });
		expect(crash(sim(s), e)).toBe(true);
		expect(pools(s)).toHaveLength(1);
	});
	test('the fish are fine, and they\'re in the puddle', () => {
		const s = one();
		hit(s); hit(s);
		expect(pools(s)[0]).toMatchObject({ x: 220, y: 116, size: SPILL.size, fish: SPILL.fish });
		run(s, 5);
		expect(pools(s)[0]!.fish).toBe(SPILL.fish);
	});
	test('whatever kept it going is still plugged in, so the water goes live once, and says so well before', () => {
		const s = one(), e = put(s, SMALL, 230, 116, { health: 1e4, full: 1e4 });
		hit(s); hit(s);
		const [pool] = pools(s) as [ReturnType<typeof pools>[number]], live: number[] = [];
		expect(f(s).since.concat(f(s).happened).filter((h) => h.type === 'shorts')).toHaveLength(1);
		const was = e.health;
		for (let i = 0; i < 60 * 10; i++) { const now = pool.live !== null; s.step(STILL); if (pool.live !== null && !now) live.push(i / 60); }
		expect(live).toHaveLength(1);
		expect(live[0]).toBeGreaterThan(0.9);
		expect(live[0]).toBeCloseTo(SPILL.shorts!, 1);
		expect(e.health).toBeLessThan(was);
		expect(pool.shorts).toBeUndefined();
	});
	test('it hurts her if she\'s standing in it, and in rubber boots it charges her instead', () => {
		const stands = (boots: boolean) => {
			const s = one(), p = f(s).player;
			if (boots) s.run.powers[BOOTS] = 1;
			hit(s); hit(s);
			let charged = false;
			for (let i = 0; i < 60 * 3; i++) { Object.assign(p, { x: 232, y: 118 }); s.step(STILL); charged ||= p.charge === 1; }
			return [s.run.log.hurtBy[WATER] ?? 0, charged];
		};
		expect(stands(false)).toEqual([1, false]);
		expect(stands(true)).toEqual([0, true]);
	});
	test('it joins up with any water it runs into', () => {
		const s = one();
		thing(s, WATER, 220 + SPILL.size + 10, 116, 20);
		hit(s); hit(s);
		run(s, SPILL.shorts! + 0.2);
		expect(pools(s).map((t) => t.live !== null)).toEqual([true, true]);
	});
});

describe('the big one in the wall', () => {
	const [AT, ROOM] = Object.entries(fightContent.beyond).flatMap(([id, b]) => Object.keys(b.rooms).filter((r) => fightContent.rooms[r]!.things.some((t) => t.thing === WALL)).map((r) => [id, r] as const))[0]!, [WAY] = Object.keys(fightContent.beyond[AT]!.rooms[ROOM]!) as ['left' | 'right'];
	/** Off the train there and into its room. */
	const there = () => { const s = start(RIVET, { home: stations.find((id) => id !== AT)!, lit: [AT] }, fightContent); Object.assign(s.run, { at: where(stations.indexOf(AT)), been: [...s.run.been, AT], beyond: { place: AT, seconds: 0, taken: [], rooms: {} } }); return into(s); };
	const into = (s: Shift) => { goIn(s.content, s.run, ROOM, WAY); Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); return s; };
	const breaks = (s: Shift) => { while (!hit(s)); };
	test('it goes all over the middle of the floor, and knocks down the growth in front of it', () => {
		const s = there(), t = f(s).things.find((o) => o.kind === WALL)!, before = pools(s).length, e = put(s, SMALL, t.x + 10, 100, { stun: 0, health: 1e4, full: 1e4 }), off = put(s, SMALL, t.x + FLOOD.reach + 30, 100, { stun: 0, health: 1e4, full: 1e4 });
		breaks(s);
		expect([e.stun >= FLOOD.stun, e.health < 1e4, off.stun, off.health]).toEqual([true, true, 0, 1e4]);
		expect(pools(s)).toHaveLength(before + FLOOD.many);
		run(s, 0.3);
		expect(e.y).toBeGreaterThan(110);
		const more = pools(s).slice(before);
		expect(more.reduce((sum, w) => sum + (w.fish ?? 0), 0)).toBe(FLOOD.fish);
		for (const x of [-1, 0, 1]) expect(more.some((w) => inside(w, { x: t.x + x * FLOOD.size, y: (f(s).top + f(s).bottom) / 2 }))).toBe(true);
	});
	test('it breaks once: when she comes back the water\'s there, and it isn\'t going to go live', () => {
		const s = there(), before = pools(s).length;
		breaks(s);
		into(s);
		expect(f(s).things.some((t) => t.kind === WALL)).toBe(false);
		expect(pools(s)).toHaveLength(before + FLOOD.many);
		expect(pools(s).every((t) => t.shorts === undefined)).toBe(true);
		const camp = JSON.parse(JSON.stringify(s.run.beyond));
		expect(camp.taken).toHaveLength(1);
	});
	test('nobody\'s sent back into the wall by it', () => {
		const s = there(), t = f(s).things.find((o) => o.kind === WALL)!, e = put(s, SMALL, t.x, f(s).top + 4, { vy: -200, vx: 0 });
		run(s, 0.5);
		expect(e.y).toBeGreaterThanOrEqual(f(s).top + 3);
	});
});

describe('on a platform', () => {
	const [ID, DARK] = Object.entries(fightContent.rooms).filter(([, r]) => r.kind === 'station' && r.at && r.things.some((t) => t.thing === TANK)).map(([, r]) => [r.at!, r] as const)[0]!, at = stations.indexOf(ID);
	const off = () => { const s = start(RIVET, { home: stations[at ? at - 1 : 1]!, lit: [stations[at ? at - 1 : 1]!], lines: LINES }, fightContent); Object.assign(s.run, { at: where(at), phase: 'fork' }); s.getOff(); return s; };
	test('there\'s some to break, and one she\'s broken is still broken with the lights on', () => {
		const s = off(), many = DARK.things.filter((t) => t.thing === TANK).length, tanks = () => f(s).things.filter((t) => t.kind === TANK);
		expect([many > 1, tanks().length]).toEqual([true, many]);
		const [first] = tanks() as [ReturnType<typeof tanks>[number]], { x, y } = first;
		hit(s); hit(s);
		for (const e of f(s).growth) Object.assign(e, { stun: 1e6 });
		light(s);
		expect(f(s).kind).toBe('stop');
		expect(tanks()).toHaveLength(many - 1);
		expect(pools(s).filter((t) => t.x === x && t.y === y).map((t) => [t.fish, t.shorts])).toEqual([[SPILL.fish, undefined]]);
		s.run.phase = 'fork'; s.getOff();
		expect(tanks()).toHaveLength(many);
	});
});

test.each<[string, (c: FightContent) => void, string]>([
	['glass that can\'t break', (c) => { const t = c.things[TANK]!; delete t.health; delete t.hurtBy; delete t.breaks; }, 'nothing can break it'],
	['a sound that isn\'t there', (c) => { c.things[TANK]!.sounds = { breaks: 'crunch' }; }, 'crunch'],
	['a short in something dry', (c) => { (c.things[TANK]!.breaks!.find((b) => b.do === 'spill') as Spill).leaves = 'bench'; }, 'isn\'t water']
])('the check catches %s', (_, change, says) => { const c = structuredClone(fightContent); change(c); expect(checkFight(c, REAL).join('\n')).toContain(says); });
test('and current through water it touches is still what it was', () => { const s = empty(); thing(s, WATER, 220, 116, 30); shockAt(sim(s), 220, 116); expect(pools(s)[0]!.live).not.toBeNull(); });
