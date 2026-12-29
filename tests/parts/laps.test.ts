import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { Course } from '../../src/rules/course.ts';
import { STEP } from '../../src/rules/fight.ts';
import type { Gate, Laps } from '../../src/rules/parts/laps.ts';
import type { Growth } from '../../src/rules/state.ts';
import { did, f, put, run, STILL, thing } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, at, CRAWLER, partOf, place, rang } from './there.ts';

everywhere((room) => fitted(room, (left, top, right, bottom): Laps => ({ do: 'laps', around: [left, top, right, bottom], way: 1, speed: 110, wide: 16, warns: 2, damage: 3, down: 1.6, flings: 100, harm: 20, peels: 4, loose: 5, sounds: { warns: 'hooves' } })));

describe('growth that runs laps', () => {
	/** Nothing but nests that can't be hurt, and her well off the track. */
	const alone = () => { const all = at('laps'), { s, here } = all, [l, t, r, b] = here.part.around; for (const e of f(s).growth) Object.assign(e, { health: 1e6 }); f(s).growth = f(s).growth.filter((e) => e.nest).slice(0, 1); Object.assign(f(s).growth[0]!, { x: 20, y: f(s).top + 4 }); place(s, (l + r) / 2, (t + b) / 2); here.now.peels = 1e6; s.run.health = s.run.full; return { ...all, c: Course.of(here.part.around) }; };
	/** One that's already running, so far round. */
	const runner = ({ s, c }: ReturnType<typeof alone>, far: number, more: Partial<Growth> = {}) => { const { x, y } = c.at(far); return put(s, CRAWLER, x, y, { stun: 0, lap: { far, health: more.health ?? 50, ran: 5 }, ...more }); };
	/** Moving on the spot, so she doesn't shoot. */
	const busy = (t: number) => ({ ...STILL, x: Math.sin(t * 20) });
	test('it goes round and round, whichever way it\'s meant to, and doesn\'t come at her', () => {
		const all = alone(), { s, here, c } = all, e = runner(all, 40);
		let gone = 0, was = 40;
		run(s, c.length / here.part.speed * 1.2 + (here.part.gate?.holds ?? 0), (t) => { const { far, off } = c.near(e), by = c.wrap((far - was) * here.part.way); gone += by > c.length / 2 ? by - c.length : by; was = far; expect(off).toBeLessThan(here.part.wide / 2 + 3); return busy(t); });
		expect(gone).toBeGreaterThan(c.length * 0.9);
		expect(s.run.health).toBe(s.run.full);
	});
	test('growth that\'s just come up goes to the track', () => {
		const all = alone(), { s, here, c } = all, [l, t, , b] = here.part.around, e = put(s, CRAWLER, l + 90, (t + b) / 2, { stun: 0 });
		run(s, 2, busy);
		expect(c.near(e).off).toBeLessThan(here.part.wide / 2 + 3);
	});
	test('one that\'s down trips the ones behind it, and they\'re all hurt', () => {
		const all = alone(), { s, here } = all, { part } = here, pack = [90, 74, 58].map((far) => runner(all, part.way > 0 ? far : 200 - far, { health: 50 }));
		run(s, 0.1, busy);
		pack[0]!.health -= 1;
		const happened = run(s, 0.8, busy);
		expect(did(happened, 'slam')).toBe(3);
		expect(pack.map((e) => 50 - e.health)).toEqual([part.damage + 1, part.damage, part.damage]);
		expect(pack.every((e) => e.stun > 0 && e.down)).toBe(true);
	});
	test('and it gets up and runs again', () => {
		const all = alone(), { s, here } = all, e = runner(all, 60);
		run(s, 0.1, busy);
		e.health -= 1;
		run(s, 0.1, busy);
		expect(e.lap).toBeUndefined();
		run(s, here.part.down + 0.5, busy);
		expect(e.lap).toBeDefined();
		expect(e.down).toBe(false);
	});
	test('nothing trips it before it\'s got going again, or a heap would never clear', () => {
		const all = alone(), { s, here } = all, e = runner(all, 60, { lap: undefined });
		run(s, 0.2, busy);
		e.health -= 1;
		run(s, 0.1, busy);
		expect(e.lap).toBeDefined();
		expect(e.health).toBe(49);
		expect(here.part.down).toBeGreaterThan(0.6);
	});
	/** A gate that's shut, the only nest somewhere else, and her out of the way. */
	const gated = () => { const all = alone(), gate = all.here.part.gate!, g = all.c.near(gate).far, before = (n: number) => all.c.wrap(g - n * all.here.part.way); return { ...all, gate, g, before }; };
	test('growth waits at the gate, it rings two seconds before it opens, and then they\'re all off', () => {
		const all = gated(), { s, here, c, gate, before } = all, pack = [70, 84, 98, 112].map((n) => runner(all, before(n)));
		let told = 0, opened = 0;
		for (let t = 0; t < 12 && !opened; t += STEP) { const h = run(s, STEP / 2, busy); if (rang(h, gate.sounds!.warns!)) told = t; if (rang(h, gate.sounds!.comes!)) opened = t; if (!opened) for (const e of pack) expect(c.wrap((c.near(gate).far - c.near(e).far) * here.part.way)).toBeLessThan(c.length / 2); }
		expect(pack.every((e) => e.lap?.held)).toBe(true);
		expect(opened - told).toBeCloseTo(here.part.warns, 1);
		expect(here.part.warns).toBeGreaterThanOrEqual(2);
		run(s, 1.2, busy);
		// They're past it, and near enough together to trip each other.
		const past = pack.map((e) => c.wrap((c.near(e).far - c.near(gate).far) * here.part.way));
		expect(past.every((n) => n > 0 && n < c.length / 2)).toBe(true);
		expect(Math.max(...past) - Math.min(...past)).toBeLessThan(90);
		run(s, 1.5, busy);
		expect(here.now.gate).toBe(0);
	});
	test('being hit while it waits there doesn\'t trip it', () => {
		const all = gated(), { s, before } = all, e = runner(all, before(30));
		run(s, 1, busy);
		e.health -= 1;
		expect(did(run(s, 0.3, busy), 'slam')).toBe(0);
		expect([e.down, e.lap?.held]).toEqual([false, true]);
	});
	test('she can\'t stand in the gate, and she can walk round either end of it', () => {
		const { s, here, gate } = gated();
		for (const y of [gate.y - 2, gate.y + 2]) { place(s, gate.x, y); run(s, 0.1); expect(Math.abs(f(s).player.y - gate.y)).toBeGreaterThanOrEqual(7); }
		for (const side of [-1, 1]) { const x = gate.x + side * (here.part.wide / 2 + 8); expect(x > 8 && x < f(s).width - 8).toBe(true); place(s, x, gate.y - 20); run(s, 1, { ...STILL, y: 1 }); expect(f(s).player.y).toBeGreaterThan(gate.y + 20); }
	});
	/** One that goes over with a nest this far straight ahead of it, or behind it. */
	const tumbles = (off: number) => { const all = alone(), { s, here, c } = all, at = c.straight / 2, on = c.at(at), [nest] = f(s).growth, e = runner(all, at); Object.assign(nest!, { x: on.x + here.part.way * off, y: on.y - 4, health: 500 }); run(s, 0.1, busy); e.health -= 1; run(s, 0.6, busy); return { lost: 500 - nest!.health, e, part: here.part }; };
	test('one that goes over with a nest straight ahead goes on into it', () => {
		const { lost, e, part } = tumbles(70);
		expect(lost).toBeCloseTo(part.harm);
		expect(e.health).toBeCloseTo(49 - part.damage);
	});
	test('but not if it\'s behind it, or too far off', () => { for (const off of [-50, 130]) expect(tumbles(off).lost).toBe(0); });
	const WET = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.wet)!;
	test.each(['water', 'bait'])('it goes over on %s in the way', (what) => {
		const all = alone(), { s, here, c } = all, there = c.at(100), e = runner(all, 100 - 40 * here.part.way);
		if (what === 'bait') f(s).bait = { ...there, left: 20 }; else thing(s, WET, there.x, there.y, here.part.wide / 2);
		expect(did(run(s, 1, busy), 'slam')).toBeGreaterThan(0);
		expect(e.health).toBeLessThan(50);
	});
	test('it hits her if she\'s on the track, and she hears it about two seconds before', () => {
		const all = alone(), { s, here, c } = all, { part } = here, her = c.at(c.length * 0.1), e = runner(all, c.length * 0.1 - part.speed * 3 * part.way);
		place(s, her.x, her.y);
		let heard = 0, hurt = 0;
		// On the spot, but never still, so she isn't shooting at it.
		for (let t = 0; t < 5 && !hurt; t += STEP) { const h = run(s, STEP / 2, { ...STILL, x: Math.floor(t * 30) % 2 ? 0.5 : -0.5 }); if (!heard && rang(h, part.sounds!.warns!)) heard = t; if (did(h, 'hurt')) hurt = t; }
		expect(e.health).toBe(50);
		expect(part.warns).toBeGreaterThanOrEqual(2);
		expect(hurt - heard).toBeGreaterThan(1.5);
		expect(hurt - heard).toBeLessThan(2.6);
	});
	test('now and then one leaves the track and comes for her, and then goes back', () => {
		const all = alone(), { s, here, c } = all, { part } = here, mid = (part.around[0] + part.around[2]) / 2, e = runner(all, c.near({ x: mid, y: part.around[1] }).far, { health: 1e4, full: 1e4 });
		here.now.peels = 0;
		run(s, 0.1, busy);
		expect(e.loose).toBeGreaterThan(0);
		expect(e.lap).toBeUndefined();
		expect(here.now.peels).toBeGreaterThan(part.peels - 0.2);
		here.now.peels = 1e6;
		s.run.health = 1e6;
		const was = apart(e, f(s).player);
		run(s, 0.7, busy);
		expect(apart(e, f(s).player)).toBeLessThan(was);
		run(s, part.loose + 3, busy);
		expect(e.lap).toBeDefined();
	});
	test('no other station\'s growth does', () => { const { s } = at('carries'), e = put(s, CRAWLER, 200, 120, { stun: 0 }); run(s, 0.5, busy); expect(e.lap).toBeUndefined(); });
});

describe('what\'s wrong with a file', () => {
	const [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'laps' && p.gate))!, laps = partOf(room, 'laps');
	test.each<[string, Partial<Gate>, string]>([
		['a gate that isn\'t across the track', { x: 300, y: 140 }, 'its gate has to stand'],
		['one where they\'d come at it from the side', { x: 300, y: laps.around[3] }, 'its gate has to stand'],
		['one that isn\'t drawn', { thing: 'nothing' }, 'no thing called "nothing"']
	])('%s', (_, more, says) => expect(checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, does: [{ ...laps, gate: { ...laps.gate!, ...more } }] } } }, REAL).join('\n')).toContain(says));
});
