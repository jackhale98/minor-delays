import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, home, REAL } from '../../src/content/index.ts';
import { stage } from '../../src/play/look.ts';
import type { Room } from '../../src/rules/content.ts';
import { DASH } from '../../src/rules/fight.ts';
import { heavy } from '../../src/rules/heft.ts';
import { mix } from '../../src/rules/growth.ts';
import { hit, say } from '../../src/rules/hits.ts';
import { lockable } from '../../src/rules/key.ts';
import { helps, slows } from '../../src/rules/parts.ts';
import { type Rattles, wrong } from '../../src/rules/parts/rattles.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { away, did, f, put, RIVET, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, CRAWLER, hereOf, near, outAndBack, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'rattles'))! as [string, Room], PART = partOf(ROOM, 'rattles');
const [AT] = Object.entries(fightContent.beyond).find(([, b]) => b.rooms[ID])!, HAMMER = Object.entries(fightContent.weapons).find(([, w]) => w.from === AT)![0];
/** Covers in two rows wherever there's room for them, and nobody's own nests under them. */
everywhere((room): Rattles => ({ ...PART, nests: undefined, sleeps: undefined, gentle: undefined, at: Array.from({ length: 20 }, (_, i): [number, number] => [44 + i * 44, i % 2 ? room.bottom - 10 : room.top + 14]).filter(([x]) => x < room.width - 34) }));

describe('covers in the floor', () => {
	/** In the room they're in, with nothing about but what's under them, and nothing that hurts her. */
	function there(weapon = HAMMER, owns: string[] = []) {
		const s = stage(ALL, { seed: 3, weapon, kind: 'day', lines: near(AT).from.lines, lit: [AT], owns }, { line: home.line, station: home.station }, { room: ID, at: AT, hour: '', weapon: '', growth: '' });
		s.run.health = s.run.full = 1e6;
		Object.assign(f(s).player, { x: 24, y: ROOM.top + 20 });
		return { s, here: hereOf(s, 'rattles') };
	}
	type There = ReturnType<typeof there>;
	const nests = (s: Shift) => f(s).growth.filter((e) => e.nest);
	const until = ({ s, here }: There, is: string, most = 20) => { for (let t = 0; t < most && !here.now.up.some((o) => o.is === is); t += 1 / 60) run(s, 1 / 60); return here.now.up.find((o) => o.is === is)!; };
	const spot = (i: number) => ({ x: PART.at[i]![0], y: PART.at[i]![1] });
	/** Something heavy lands on that one. */
	const bangs = (s: Shift, i: number) => { say({ content: s.content, run: s.run, fight: f(s) }, { type: 'pound', ...spot(i), reach: 34, much: 1, on: 0 }); };

	test('nothing stirs until she has the hammer, and then it does', () => {
		const { s, here } = there(RIVET);
		run(s, 8);
		expect(here.now).toMatchObject({ asleep: true, up: [] });
		const { x, y } = ROOM.uses!.find((u) => u.does === 'swap')!;
		place(s, x, y);
		expect(s.swap()).toEqual({ id: HAMMER, first: true });
		run(s, PART.first + 0.2);
		expect(here.now.up).toHaveLength(1);
	});
	test('with the hammer at home already, it goes by itself', () => { const all = there(RIVET, [HAMMER]); run(all.s, PART.first + 0.2); expect(all.here.now.up).toHaveLength(1); });
	test('nothing touches the nests until one\'s looking out', () => {
		const all = there(), { s } = all;
		run(s, 0.1);
		expect(nests(s).length).toBeGreaterThan(3);
		for (const e of nests(s)) { const was = e.health; expect(hit({ content: s.content, run: s.run, fight: f(s) }, e, 5)).toBe(false); expect(e.health).toBe(was); }
		const o = until(all, 'looks'), e = nests(s).find((n) => n.id === o.nest)!;
		expect({ x: e.x, y: e.y }).toEqual(spot(o.at));
		expect(hit({ content: s.content, run: s.run, fight: f(s) }, e, 5)).toBe(true);
	});
	test('it rattles and looks out for longer than a dash takes to come back', () => {
		const all = there(), { s, here } = all;
		until(all, 'rattles');
		let t = 0;
		while (here.now.up[0] && here.now.up[0].is !== 'out') { run(s, 1 / 60); t += 1 / 60; }
		expect(t).toBeGreaterThan(DASH.lasts + 1);
	});
	test('hammered then, it goes back down hurt, and nothing gets out', () => {
		const all = there(), { s, here } = all, o = until(all, 'looks'), e = nests(s).find((n) => n.id === o.nest)!, was = e.health, before = f(s).growth.length + f(s).coming.length;
		// It's said by the hammer in the middle of a step, and the covers go after her.
		here.now.up[0]!.left = 0.5;
		f(s).since = [];
		bangs(s, o.at);
		f(s).since = f(s).happened; f(s).happened = [];
		const got = run(s, 1 / 60);
		expect(rang(got, PART.sounds!.shuts!)).toBe(1);
		expect(e.health).toBeCloseTo(was - e.full * PART.hurts, 5);
		expect(e.under).toBe(true);
		run(s, 0.5);
		expect(here.now.up.some((n) => n.at === o.at)).toBe(false);
		expect(f(s).growth.length + f(s).coming.length).toBe(before);
	});
	test('left alone it comes out with more, and goes back down after a while', () => {
		const all = there(), { s, here } = all, o = until(all, 'out'), e = nests(s).find((n) => n.id === o.nest)!;
		const got = run(s, 2.5);
		expect(did(got, 'spawn')).toBeGreaterThanOrEqual(PART.many);
		expect(e.under).toBeFalsy();
		run(s, PART.stays);
		expect(e.under || here.now.up.some((n) => n.nest === e.id)).toBeTruthy();
	});
	test('any weapon can finish it', () => {
		const all = there(RIVET, [HAMMER]), { s } = all;
		for (let i = 0; i < 200 && nests(s).length; i++) { const o = until(all, 'out', 30), e = nests(s).find((n) => n.id === o?.nest); if (e) hit({ content: s.content, run: s.run, fight: f(s) }, e, 1e6); for (const g of f(s).growth) if (!g.nest) g.health = 0; run(s, 0.2); }
		expect([nests(s).length, f(s).over]).toEqual([0, 'cleared']);
	});
	test('it goes easy on her until two nests are gone: nothing quick, and what comes takes its time', () => {
		const all = there(), { s } = all, sim = { content: s.content, run: s.run, fight: f(s) }, { quick, pace, gone } = PART.gentle!;
		run(s, 0.1);
		const fast = () => mix(sim).map(([id]) => s.content.enemies[id]!.behavior).filter((b) => 'speed' in b && b.speed > quick).length, bug = put(s, CRAWLER, 24, ROOM.top + 60);
		away(s, 10);
		expect(mix(sim).length).toBeGreaterThan(1);
		for (let i = 0; i < gone; i++) { expect([fast(), slows(sim, bug)]).toEqual([0, pace]); nests(s).find((e) => e.health > 0)!.health = 0; }
		expect([fast() > 0, slows(sim, bug)]).toEqual([true, 1]);
	});
	test('before anything stirs she holds on to what she\'s wound up, instead of firing at nothing', () => {
		const shots = (owns: string[]) => { const { s } = there(RIVET, owns); Object.assign(f(s).player, { charge: 1 }); run(s, 0.2, { x: 1, y: 0 }); return did(run(s, 0.6), 'volley'); };
		expect(shots([])).toBe(0);
		expect(shots([HAMMER])).toBeGreaterThan(3);
	});
	test('later two go at once, and sometimes nobody\'s under one', () => {
		const { s, here } = there();
		let most = 0, bluffs = 0, bad = 0;
		for (let t = 0; t < 120; t += 1 / 60) { run(s, 1 / 60); f(s).growth = f(s).growth.filter((e) => e.nest); most = Math.max(most, here.now.up.length); if (here.now.up.some((o) => o.bluff)) bluffs++; if (here.now.up.length && here.now.up.every((o) => o.bluff && o.is !== 'banged')) bad++; }
		expect([most, bluffs > 0]).toEqual([2, true]);
		// The real one goes first, so there's always something to go for.
		expect(bad).toBeLessThan(240);
	});
	test('out of the room and back, the nests are as hurt as they were and all of them are down', () => {
		const all = there(), { s } = all, o = until(all, 'out'), e = nests(s).find((n) => n.id === o.nest)!;
		e.health = 20;
		outAndBack(s);
		run(s, 0.1);
		const now = nests(s);
		expect([now.length, now.every((n) => n.under), Math.min(...now.map((n) => n.health))]).toEqual([5, true, 20]);
		expect(hereOf(s, 'rattles').now).toMatchObject({ asleep: false, up: [] });
	});
	test('her padlock\'s no good on one', () => { const all = there(), { s } = all, o = until(all, 'out'); s.run.powers = {}; s.run.tools = Object.keys(fightContent.tools); const { x, y } = spot(o.at); place(s, x + 20, y); expect(lockable({ content: s.content, run: s.run, fight: f(s) })).toBeNull(); });
	test('with something heavy, it\'s a dash from where she\'d go to the cover', () => {
		const all = there(), { s } = all; until(all, 'rattles');
		const sim = { content: s.content, run: s.run, fight: f(s) }, [to] = helps(sim), o = all.here.now.up[0]!;
		expect(heavy(sim)).toBeTruthy();
		expect(Math.abs(to!.x - spot(o.at).x)).toBeGreaterThan(50);
		s.run.weapon = RIVET;
		expect(helps(sim)).toEqual([]);
	});
	test('what\'s wrong with some gets said', () => {
		const bad = (more: Partial<Rattles>) => wrong(fightContent, { ...PART, ...more }, ROOM).join(' ');
		expect(bad({})).toBe('');
		expect(bad({ at: [[5, 130], [200, 130], [210, 130]] })).toMatch(/isn't on the floor.*too close to another.*more nests than covers/);
		expect(bad({ shakes: 0.2, looks: 0.2 })).toMatch(/too late/);
		expect(bad({ gentle: { gone: 5, quick: 40, pace: 0.7 } })).toMatch(/until every nest is gone/);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
		expect(checkFight(fightContent, REAL).filter((why) => why.includes(ID))).toEqual([]);
	});
});
