import { describe, expect, test } from 'vitest';
import { bouts, fight, kitFor } from '../src/bots/fights.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { goIn } from '../src/rules/beyond.ts';
import { awake, body, bossOf } from '../src/rules/boss.ts';
import type { Behavior, FightContent, Way } from '../src/rules/content.ts';
import { SPEED } from '../src/rules/fight.ts';
import { frozen, hit } from '../src/rules/hits.ts';
import { pressure } from '../src/rules/hose.ts';
import { fed, helps, switchAt } from '../src/rules/powered.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Sim } from '../src/rules/state.ts';
import { Careful } from './careful.ts';
import { arrive } from './parts/there.ts';
import { did, f, run, STILL } from './rules.ts';

type Its = Extract<Behavior, { do: 'boss' }>;
const [KIND, { behavior, health: FULL }] = Object.entries(fightContent.enemies).find(([, { behavior: b }]) => b.do === 'boss' && b.powered)!, IT = behavior as Its, POWERED = IT.powered!, STAGES = IT.stages.map((_, i) => i), RIDES = Object.keys(POWERED.switches);
const ID = Object.keys(fightContent.beyond).find((id) => bossOf(fightContent, id) === KIND)!, ROOM = Object.keys(fightContent.beyond[ID]!.rooms).find((r) => fightContent.rooms[r]!.lair)!, { lair, width } = fightContent.rooms[ROOM]!;
const WAY = Object.entries(fightContent.beyond[ID]!.rooms[ROOM]!).find(([, d]) => d.to && !d.won)![0] as Way;

const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) }), stand = (s: Shift, ride: string) => Object.assign(f(s).player, switchAt(POWERED, ride));
/** Just inside, with it asleep, and health to spare. */
function there(): Shift {
	const s = arrive(ID, undefined, { tools: Object.keys(fightContent.tools).filter((t) => fightContent.tools[t]!.from !== ID) });
	goIn(s.content, s.run, ROOM, WAY, f(s).player);
	s.run.health = s.run.full = 1e3;
	Object.assign(f(s).player, { fire: 1e9 });
	return s;
}
/** With it up, as far on as this stage, and everything it has running. */
function up(stage = 0): Shift {
	const s = there();
	for (let i = 0; i < 900 && !body(f(s)); i++) { Object.assign(f(s).player, { x: lair!.x - 60, y: lair!.y + 34 }); s.step(STILL); }
	const it = body(f(s))!;
	it.health = FULL * IT.stages[stage]!.from;
	for (let i = 0; i < 900 && f(s).boss!.stage < stage || f(s).boss!.doing !== 'turn'; i++) { f(s).player.safe = 1; s.step(STILL); }
	return s;
}
/** She stops this one, and nothing gets in her way. */
function stop(s: Shift, ride: string): void { for (let t = 0; t < POWERED.needs + 0.1; t += 1 / 60) { Object.assign(f(s).player, switchAt(POWERED, ride), { safe: 1, thrown: 0 }); s.step(STILL); } }
const rides = (s: Shift) => f(s).boss!.power!.rides, off = (s: Shift) => rides(s).filter((r) => r.off > 0).map((r) => r.id);
const strike = (s: Shift) => { const e = body(f(s))!, was = e.health; hit(sim(s), e, 10); return was - e.health; };

describe('waking it', () => {
	test('there are no nests to burn out first, so it\'s up once she\'s near', () => {
		const s = there();
		f(s).player.x = WAY === 'left' ? 14 : width - 14;
		run(s, 3);
		expect([f(s).nests, awake(f(s))]).toEqual([0, false]);
		f(s).player.x = lair!.x - POWERED.wakes + 10;
		run(s, IT.wakes + 0.2);
		expect(body(f(s))).toBeDefined();
	});
	test('a later stage has everything the one before had, and more', () => { for (const i of STAGES.slice(1)) { const at = (n: number) => IT.stages[n]!.runs!.map((r) => r.ride); expect(at(i)).toEqual(expect.arrayContaining(at(i - 1))); expect(at(i).length).toBeGreaterThan(at(i - 1).length); } });
});

describe('its mirrors', () => {
	test.each(STAGES)('open once everything\'s stopped at the same time, and not before, in stage %i', (stage) => {
		const s = up(stage), all = rides(s).map((r) => r.id);
		for (const [i, ride] of all.entries()) {
			expect([i, strike(s), f(s).boss!.doing]).toEqual([i, 0, 'turn']);
			stop(s, ride);
			if (i < all.length - 1) expect(off(s)).toEqual(all.slice(0, i + 1));
		}
		expect([strike(s), f(s).boss!.doing]).toEqual([10, 'slumps']);
	});
	test('a hose keeps its pressure until they\'re open', () => {
		const s = up(), { player } = f(s), hose = Object.keys(fightContent.weapons).find((w) => fightContent.weapons[w]!.stop?.some((p) => p.do === 'jet'))!;
		s.run.weapon = hose;
		// Close enough to spray it, with nothing else about.
		const by = () => { f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id); Object.assign(player, { x: lair!.x - 40, y: lair!.y + 30, safe: 1, thrown: 0, dashing: 0 }); s.step(STILL); };
		Object.assign(player, { charge: 1, moved: 1, still: 0 });
		for (let i = 0; i < 30; i++) by();
		expect(pressure(player)).toBe(1);
		Object.assign(f(s).boss!, { doing: 'slumps', left: 9 });
		for (let i = 0; i < 30; i++) by();
		expect(pressure(player)).toBeLessThan(0.8);
	});
	test('shut again after a while, and it all starts back up', () => {
		const s = up();
		stop(s, rides(s)[0]!.id);
		expect(f(s).boss!.doing).toBe('slumps');
		run(s, POWERED.opens - 0.3);
		expect(strike(s)).toBe(10);
		run(s, 0.4);
		expect([strike(s), off(s), f(s).boss!.doing]).toEqual([0, [], 'turn']);
	});
	test('stop anything new getting on it, but what it has on it already carries on', () => {
		const s = up(), it = body(f(s))!, was = it.health;
		s.run.powers = { [Object.keys(fightContent.powers).find((id) => fightContent.powers[id]!.gives.rust)!]: 1 };
		hit(sim(s), it, 1);
		run(s, 1);
		expect([it.health, it.rust]).toEqual([was, 0]);
		Object.assign(it, { rust: 6, rusting: 3 });
		run(s, 1);
		expect(it.health).toBeLessThan(was);
	});
});

describe('a switch', () => {
	test('takes her a moment, goes back slower if she steps off it, and isn\'t anything a dash can do', () => {
		const s = up(), [ride] = rides(s) as [ReturnType<typeof rides>[0]];
		stand(s, ride.id);
		for (let t = 0; t < POWERED.needs / 2; t += 1 / 60) { f(s).player.safe = 1; s.step(STILL); }
		expect([ride.off, ride.pulled > 0.45 && ride.pulled < 0.6]).toEqual([0, true]);
		const was = ride.pulled;
		f(s).player.x += POWERED.near + 10;
		run(s, POWERED.needs / 2);
		expect(ride.pulled).toBeGreaterThan(was / 2);
		Object.assign(f(s).player, switchAt(POWERED, ride.id), { dashing: 0.1 });
		const now = ride.pulled;
		s.step(STILL);
		expect(ride.pulled).toBeLessThan(now);
	});
	test('counts from when it\'s up, and while it\'s on its way to its next stage', () => {
		for (const stage of [0, 1]) {
			const s = up(), { boss } = f(s);
			if (stage) body(f(s))!.health = FULL * IT.stages[stage]!.from; else Object.assign(boss!, { doing: 'rests', left: 1 });
			s.step(STILL);
			expect(boss!.doing).toBe(stage ? 'drinks' : 'rests');
			stand(s, rides(s)[0]!.id);
			for (let t = 0; t < 0.8; t += 1 / 60) { f(s).player.safe = 1; s.step(STILL); }
			expect([boss!.doing, rides(s)[0]!.pulled > 0.6 / POWERED.needs]).toEqual([stage ? 'drinks' : 'rests', true]);
		}
	});
	test('still goes over while everything\'s stopped, and nothing starts up again until it\'s over', () => {
		const s = up(STAGES.at(-1)), p = f(s).player, freezes = Object.keys(fightContent.powers).find((id) => fightContent.powers[id]!.gives.freeze)!;
		s.run.powers = { [freezes]: 1 };
		run(s, 2.2);
		s.run.health = 2;
		p.safe = 0;
		f(s).spits.push({ x: p.x, y: p.y, vx: 0, vy: 0, left: 1, by: 'eel' });
		s.step(STILL);
		expect([s.run.health, frozen(f(s))]).toEqual([1, true]);
		const was = rides(s).map((r) => r.since);
		for (const id of RIDES.slice(1)) stop(s, id);
		expect([frozen(f(s)), rides(s).map((r) => [r.since, r.off])]).toEqual([true, was.map((since, i) => [since, rides(s)[i]!.id === RIDES[0] ? 0 : POWERED.stays])]);
		stop(s, RIDES[0]!);
		expect([f(s).boss!.doing, strike(s)]).toEqual(['slumps', 10]);
	});
	test('starts its ride again after a while, and the lights say how long that is', () => {
		const s = up(1), [first] = rides(s) as [ReturnType<typeof rides>[0]];
		stop(s, first.id);
		// Standing there, she'd only stop it again.
		f(s).player.x += POWERED.near + 20;
		const early = fed(POWERED, first);
		run(s, 3);
		expect([first.off > 0, fed(POWERED, first) > early]).toEqual([true, true]);
		run(s, POWERED.stays);
		expect([first.off <= 0, fed(POWERED, first)]).toEqual([true, 1]);
	});
	test('takes back whatever that ride was about to do, and nothing of the others\'', () => {
		const s = up(STAGES.at(-1)), all = rides(s).map((r) => r.id);
		f(s).boss!.marks = all.map((by) => ({ do: 'strike' as const, x: 20, y: 160, reach: 10, left: 5, of: 6, by }));
		stop(s, all[0]!);
		const left = new Set(f(s).boss!.marks.filter((m) => m.left > 3 && m.left < 4.2).map((m) => m.by));
		expect([...left].sort()).toEqual(all.slice(1).sort());
	});
	test('there\'s time to get round them all, with a good bit to spare for staying out of the way', () => {
		const at = RIDES.map((r) => switchAt(POWERED, r)), far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(0, Math.hypot(a.x - b.x, (a.y - b.y) / SPEED.deep) - POWERED.near) / SPEED.walk;
		const round = (from: { x: number; y: number }, left: typeof at): number => (left.length ? Math.min(...left.map((n) => far(from, n) + POWERED.needs + round(n, left.filter((o) => o !== n)))) : 0);
		const all = at.map((first) => round(first, at.filter((o) => o !== first)));
		expect(Math.max(...all)).toBeLessThan(POWERED.stays - 1.2);
		// It's quicker to start from an end.
		expect(Math.min(...all)).toBeLessThan(Math.max(...all) - 1);
	});
	test('the next one is where anybody\'s told to go, and nowhere once they\'re all off', () => {
		const s = up(STAGES.at(-1)), seen: string[] = [];
		for (const _ of RIDES) { const [next] = helps(sim(s)), ride = RIDES.find((r) => switchAt(POWERED, r).x === next!.x)!; seen.push(ride); stop(s, ride); }
		expect([seen.sort(), helps(sim(s))]).toEqual([[...RIDES].sort(), []]);
	});
});

describe('its rides', () => {
	test('come and go one at a time, so there\'s never a second boat out over the yard', () => {
		for (const stage of STAGES) {
			const s = up(stage), boats = IT.stages[stage]!.runs![0]!.ride;
			let most = 0;
			Object.assign(f(s).player, { x: width - 14, y: 172 });
			for (let i = 0; i < 60 * 20; i++) { f(s).player.safe = 1; s.step(STILL); most = Math.max(most, f(s).boss!.marks.filter((m) => m.do === 'sweep' && m.by === boats && m.left <= 0).length); }
			expect([stage, most]).toEqual([stage, 1]);
		}
	});
	test('wait with everything else when it all stops', () => {
		const s = up(STAGES.at(-1)), it = body(f(s))!;
		run(s, 2);
		it.stun = 3;
		f(s).growth = [it];
		const was = JSON.stringify(rides(s));
		Object.assign(f(s).player, { x: width - 14, y: 172 });
		run(s, 1);
		expect(JSON.stringify(rides(s))).toBe(was);
	});
	test('never fill the yard: there are only ever a few that got off, and a few marks', () => {
		const s = up(STAGES.at(-1)), c = new Careful(0.3);
		let small = 0, marks = 0;
		for (let i = 0; i < 60 * 45; i++) { s.step(c.input(s)); s.run.health = 1e3; small = Math.max(small, f(s).growth.length - 1); marks = Math.max(marks, f(s).boss!.marks.filter((m) => m.left > 0).length); }
		const most = Math.max(...IT.stages.flatMap(({ runs }) => runs!.flatMap(({ turns }) => turns.flat().map((p) => (p.do === 'strike' ? p.most ?? 0 : 0)))));
		expect(small).toBeGreaterThan(0);
		expect(small).toBeLessThanOrEqual(most);
		expect(marks).toBeLessThanOrEqual(7);
	}, 60_000);
	test.each(STAGES)('can be kept clear of on foot, for somebody who does nothing else, in stage %i', (stage) => {
		// Each ride sets off on either of its two turns, so this is every way it can start. In the last one it takes a dash now and then, and without any it's a hit every 15 seconds or so.
		const ways = 2 ** (stage + 1), hurts = Array.from({ length: ways }, (_, way) => {
			const s = up(stage), c = new Careful(0.3);
			f(s).boss!.power!.rides.forEach((r, n) => { r.turn = (way >> n) & 1; });
			Object.assign(f(s).player, { x: 80 * (1 + way % 4), y: 150, safe: 1 });
			for (let i = 0; i < 60 * 30; i++) { f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id); s.step(c.input(s)); }
			return Object.values(s.run.log.hurtBy).reduce((a, b) => a + b, 0);
		});
		expect(hurts.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(stage < STAGES.length - 1 ? 0 : ways * 2.5);
	}, 60_000);
	test('go the same way from the same start', () => {
		const go = () => { const s = up(1); run(s, 12); return JSON.stringify(s.run); };
		expect(go()).toBe(go());
	});
	test('once it\'s dead they\'re done, and she\'s on her own', () => {
		const s = up(), it = body(f(s))!;
		stop(s, rides(s)[0]!.id);
		it.health = 0.1;
		hit(sim(s), it, 10);
		const all = run(s, 4);
		expect([did(all, 'lit') > 0, f(s).boss?.marks ?? [], f(s).growth]).toEqual([true, [], []]);
	});
});

test.each(Object.keys(fightContent.weapons).filter((w) => !fightContent.weapons[w]!.hidden))('it can be beaten with the %s, and not in a moment', (weapon) => {
	const at = bouts(fightContent).find((b) => b.id === `${ID}-end`)!, all = [100, 101, 102, 103, 104, 105].map((seed) => fight(at, seed, { weapon, skill: 1, ...kitFor(at, weapon, fightContent) }, fightContent)).filter((r) => r.won);
	expect(all.length).toBeGreaterThan(0);
	for (const { seconds } of all) expect(seconds).toBeGreaterThan(40);
}, 120_000);

test.each<[string, (it: Its) => void, string]>([
	['a ride with no switch', (it) => { it.stages[0]!.runs![0]!.ride = 'teacups'; }, 'teacups'],
	['a switch she can\'t stand by', (it) => { it.powered!.switches[RIDES[0]!] = [2, 108]; }, 'can\'t stand by the switch'],
	['nothing running', (it) => { delete it.stages[1]!.runs; }, 'its mirrors never shut'],
	['rides on one that isn\'t fed by any', (it) => { delete it.powered; }, 'only a boss that\'s "powered"'],
	['a part that starts after the next turn does', (it) => { const [r] = it.stages[0]!.runs!; r!.turns[0]!.at(-1)!.at = r!.every + 1; }, 'the next turn comes after'],
	['something dropped that isn\'t growth', (it) => { for (const r of it.stages.at(-1)!.runs!) for (const p of r.turns.flat()) if (p.do === 'strike' && p.drops) p.drops = 'umbrella'; }, 'umbrella'],
	['a warning nobody could act on', (it) => { for (const r of it.stages.at(-1)!.runs!) for (const p of r.turns.flat()) if (p.do === 'strike') p.warns = 0.3; }, 'needs a longer warning']
])('the check catches %s', (_, change, expected) => { const c = structuredClone(fightContent) as FightContent; change(c.enemies[KIND]!.behavior as Its); expect(checkFight(c, REAL).join('\n')).toContain(expected); });
