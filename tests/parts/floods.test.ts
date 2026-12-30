import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { SPEED, STEP } from '../../src/rules/fight.ts';
import { soon, wrong } from '../../src/rules/parts.ts';
import { deep, doing, edge, type Floods } from '../../src/rules/parts/floods.ts';
import type { ThingHere } from '../../src/rules/state.ts';
import { f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, arrive, at, CRAWLER, type Here, partOf, place, rang } from './there.ts';

const WATER = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.live && fightContent.things[id]!.wet)!, SWIMS = partOf(ALL.rooms[Object.values(ALL.beyond).find((b) => ALL.rooms[b.in]!.does?.some((p) => p.do === 'floods'))!.in]!, 'floods').brings!.enemy;

everywhere((room) => {
	for (const share of [0.6, 0.45, 0.3, 0.2, 0.1, 0.05]) for (const way of [1, -1] as const) {
		const low = way > 0 ? 0 : room.width, part: Floods = { do: 'floods', water: WATER, way, low, high: low + way * room.width * share, lean: 0.3, out: 1, warns: 2, comes: 3, stays: 1, goes: 2, slows: 0.5, strands: 0.3, brings: { enemy: SWIMS, many: 2 }, leaves: { cells: 2, find: 'fare-card', luck: 0.5 } };
		if (!wrong(fightContent, part, room).length) return part;
	}
	throw new Error(`There's nowhere for water to come in in ${JSON.stringify(room)}`);
});

describe('water that comes in over the floor', () => {
	type Tide = ReturnType<typeof at<'floods'>>;
	/** With nothing else about, but nests that never go. */
	const alone = (): Tide => { const all = at('floods'); for (const e of f(all.s).growth) e.health = 1e6; all.s.run.health = all.s.run.full = 50; return all; };
	/** As far into it as this, with whatever goes with that. */
	const now = ({ s, here }: Tide, is: ReturnType<typeof doing>, more = 0) => { const { out, warns, comes, stays } = here.part; here.now.time = { out: 0, turning: out, coming: out + warns, in: out + warns + comes, going: out + warns + comes + stays }[is] + more; run(s, STEP); return here; };
	/** So far into the water's reach, on the row in the middle. */
	const out = ({ s, here: { part } }: Tide, far: number) => { const y = (f(s).top + f(s).bottom) / 2; return { x: edge(part, f(s), far, y), y }; };
	const wet = ({ s, here }: Tide, on: { x: number; y: number }) => deep(here, f(s), on) > 0;
	const says = ({ s }: Tide, on: { x: number; y: number }) => soon({ content: s.content, run: s.run, fight: f(s) }, on)[0]?.left ?? Infinity;

	test('it hurts her a little at a time, and slows her, only once she\'s in it', () => {
		const all = alone(), { s } = all, on = out(all, 0.5);
		now(all, 'in');
		place(s, on.x, on.y);
		run(s, 3);
		const lost = s.run.full - s.run.health;
		expect(lost).toBeGreaterThan(0);
		expect(lost).toBeLessThan(5);
		const walks = (far: number) => { const all = alone(), { s } = all, on = out(all, far); now(all, 'in'); place(s, on.x, on.y); f(s).growth = f(s).growth.filter((e) => !e.nest || e.y < on.y - 40); run(s, 0.4, { x: 0, y: 1 }); return f(s).player.y - on.y; };
		expect(walks(0.5)).toBeLessThan(walks(1.2) * 0.85);
		const dry = alone(), clear = out(dry, 1.1);
		now(dry, 'in');
		place(dry.s, clear.x, clear.y);
		run(dry.s, 5);
		expect(dry.s.run.health).toBe(dry.s.run.full);
	});
	test('it gets to her when it was said to, and never where it wasn\'t', () => {
		for (const far of [0.15, 0.4, 0.7, 0.95, 1.1]) {
			const all = alone(), { s, here } = all, on = out(all, far), of = here.part.out + here.part.warns + here.part.comes;
			// Growth would hurt her too.
			f(s).growth.forEach((e) => { e.x = 30; });
			const was = says(all, on), beat = fightContent.things[WATER]!.live!;
			let hurt = Infinity;
			for (let t = 0; t < of + 4 && hurt === Infinity; t += STEP) { Object.assign(f(s).player, on); f(s).growth = f(s).growth.filter((e) => e.nest); f(s).coming = []; s.step(STILL); if (s.run.health < s.run.full) hurt = t; }
			if (far > 1) expect([was, hurt]).toEqual([Infinity, Infinity]); else { expect(hurt - was, `${far}`).toBeGreaterThan(-0.3); expect(hurt - was, `${far}`).toBeLessThan(beat); }
		}
	});
	test('she can walk away from it from anywhere on the sand, starting when it\'s already on its way in', () => {
		const all = alone(), on = out(all, 0.02), { part } = all.here;
		expect(Math.abs(part.high - part.low) / part.comes).toBeLessThan(SPEED.walk * 0.5);
		now(all, 'coming');
		place(all.s, on.x, on.y);
		run(all.s, part.comes * 0.8, { x: part.way, y: 0 });
		expect(wet(all, f(all.s).player)).toBe(false);
	});
	test('it never holds her, or carries her anywhere', () => {
		const all = alone(), { s } = all, on = out(all, 0.5);
		now(all, 'in');
		place(s, on.x, on.y);
		run(s, 2);
		expect(f(s).player).toMatchObject({ x: on.x, y: on.y, thrown: 0 });
	});
	test('it shows that it\'s turning and makes a sound, seconds before it moves', () => {
		const all = alone(), { s, here } = all, { part } = here;
		now(all, 'out', part.out - 0.2);
		expect(rang(run(s, 0.5), part.sounds!.warns!)).toBe(1);
		expect(part.warns).toBeGreaterThanOrEqual(3);
		run(s, part.warns - 1);
		expect([doing(here), here.now.at]).toEqual(['turning', 0]);
		expect(rang(run(s, 1.5), part.sounds!.comes!)).toBe(1);
		expect(here.now.at).toBeGreaterThan(0);
	});
	test('with boots on she can stand in it, and nowhere\'s dangerous', () => {
		const all = alone(), { s } = all, on = out(all, 0.5), BOOTS = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.boots)!;
		s.run.tools = [BOOTS];
		s.run.tool = BOOTS;
		now(all, 'in');
		place(s, on.x, on.y);
		run(s, 5);
		expect([s.run.health, says(all, on)]).toEqual([s.run.full, Infinity]);
	});
	test('a nest out on the flats can\'t be hurt, and doesn\'t grow anything, while it\'s covered', () => {
		const all = alone(), { s } = all, under = () => f(s).growth.filter((e) => e.nest && e.under), nests = f(s).growth.filter((e) => e.nest);
		expect(under()).toEqual([]);
		now(all, 'in');
		run(s, 0.1);
		const [low] = under();
		// At least one's always up on the dry sand, and one's out there.
		expect(under().length).toBeGreaterThan(0);
		expect(under().length).toBeLessThan(nests.length);
		const { health } = low!;
		place(s, low!.x + 40, low!.y);
		run(s, 3);
		expect(low!.health).toBe(health);
		now(all, 'out');
		run(s, 0.1);
		expect(under()).toEqual([]);
	});
	test('what swims comes in with it, and it\'s slow and harmless once it\'s stranded', () => {
		const all = alone(), { s, here } = all, { brings, comes } = here.part, eels = () => f(s).growth.filter((e) => e.kind === brings!.enemy);
		place(s, 40, f(s).bottom - 10);
		now(all, 'turning', here.part.warns - 0.1);
		run(s, 2);
		expect(eels().length).toBeGreaterThan(0);
		expect(eels().length).toBeLessThanOrEqual(brings!.many);
		run(s, comes);
		now(all, 'out');
		f(s).growth = f(s).growth.filter((e) => e.nest);
		const on = out(all, 0.6), e = put(s, brings!.enemy, on.x, on.y, { stun: 0, timer: 1, health: 1e6 });
		place(s, on.x - 90, on.y);
		// Moving, so she doesn't shoot.
		run(s, 2, (t) => ({ x: 0, y: Math.sin(t * 20) }));
		const far = Math.hypot(e.x - on.x, e.y - on.y);
		expect(far).toBeLessThan(30);
		expect(e.timer).toBeGreaterThan(0);
	});
	test('growth that\'s caught by it is slowed and hurt', () => {
		const pace = (far: number) => { const all = alone(), { s } = all, on = out(all, far); now(all, 'in'); f(s).growth = f(s).growth.filter((e) => e.nest && e.x < on.x - 60); const e = put(s, CRAWLER, on.x, on.y, { stun: 0 }); place(s, on.x - 120, on.y); run(s, 0.6); return { far: on.x - e.x, health: e.health }; };
		const [sea, dry] = [pace(0.4), pace(1.15)];
		expect(sea.far).toBeLessThan(dry.far * 0.8);
		expect(sea.health).toBeLessThan(50);
	});
	test('it carries cells up ahead of it, and leaves some behind on the sand for her', () => {
		const all = alone(), { s, here } = all, { part } = here, on = out(all, 0.5);
		place(s, 40, f(s).bottom - 10);
		now(all, 'coming');
		f(s).hearts = [{ ...on, left: part.comes }];
		run(s, part.comes);
		const [h] = f(s).hearts;
		expect(h).toBeDefined();
		expect(Math.abs(deep(here, f(s), h!))).toBeLessThan(25);
		f(s).hearts = [];
		now(all, 'in', part.stays - 0.1);
		run(s, part.goes + 0.5);
		expect(f(s).hearts.length).toBeGreaterThanOrEqual(part.leaves!.cells);
		// They're there for the whole time it's out.
		const { length } = f(s).hearts;
		run(s, part.out - 1);
		expect(f(s).hearts.length).toBe(length);
	});
	test('now and then it leaves something better, which goes home with her, or out again with the next one', () => {
		for (const takes of [true, false]) {
			const all = alone(), { s, here } = all, { part } = here;
			here.part = { ...part, leaves: { ...part.leaves!, luck: 1 } };
			place(s, 40, f(s).bottom - 10);
			now(all, 'in', part.stays - 0.1);
			run(s, part.goes + 0.5);
			const { length } = s.run.found, find = f(s).things.find((t) => here.now.left.includes(t.id))!;
			expect(find.kind).toBe(fightContent.finds[part.leaves!.find]!.thing);
			if (takes) { place(s, find.x, find.y); run(s, 0.1); expect(s.run.found).toHaveLength(length + 1); }
			else { run(s, part.out + part.warns + part.comes); expect(s.run.found).toHaveLength(length); }
			expect(here.now.left).toEqual([]);
			expect(f(s).things.map((t) => t.id)).not.toContain(find.id);
		}
	});
	test('once the nests are gone it goes out and stays out, and it\'s only water', () => {
		const all = alone(), { s } = all;
		now(all, 'in');
		light(s);
		const after = f(s).does.find((h) => h.part.do === 'floods') as Here<'floods'>, on = out({ ...all, here: after }, 0.2);
		s.run.health = s.run.full;
		place(s, on.x, on.y);
		run(s, 90);
		expect([after.now.at, s.run.health, s.run.lit.length]).toEqual([0, s.run.full, 2]);
	});
	test('its water is one thing, as far in as the part says, and it isn\'t there twice', () => {
		const all = alone(), { s, here } = all;
		for (const is of ['out', 'coming', 'in', 'going'] as const) {
			now(all, is, 1);
			const water = f(s).things.filter((t: ThingHere) => t.lean !== undefined), mid = (f(s).top + f(s).bottom) / 2;
			expect(water).toHaveLength(1);
			expect(water[0]!.fills!.some((x) => Math.abs(x - edge(here.part, f(s), here.now.at, mid)) < 0.5)).toBe(true);
		}
	});
	test('everywhere she has to be is above its line, and so is somewhere to stand on every row', () => {
		const { s, here: { part }, room } = at('floods');
		for (let y = room.top; y <= room.bottom; y += 4) { const x = edge(part, f(s), 1, y); expect(part.way > 0 ? room.width - x : x).toBeGreaterThan(40); }
		for (const u of room.uses!) expect((edge(part, room, 1, u.y) - u.x) * part.way).toBeLessThan(0);
	});
});

describe('what\'s wrong with a file', () => {
	const [id, room] = Object.entries(ALL.rooms).find(([, r]) => r.does?.some((p) => p.do === 'floods'))!, part = partOf(room, 'floods');
	const check = (more: Partial<Floods>, others: Partial<Room> = {}) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, does: [{ ...part, ...more }], ...others } } }, REAL).join('\n');
	const DRY = Object.keys(fightContent.things).find((id) => !fightContent.things[id]!.wet)!, WALKS = CRAWLER;
	test('there\'s nothing wrong with this one', () => expect(check({})).toBe(''));
	test.each<[string, Partial<Floods>, string]>([
		['water that isn\'t wet', { water: DRY }, 'nothing wet called that'],
		['it goes the wrong way', { low: part.high, high: part.low }, 'farther in from its own end'],
		['it leaves nowhere to stand', { high: 60 }, 'pixels dry on some rows'],
		['it gets to where she starts', { high: 170 }, 'its water gets to where she starts'],
		['it brings something that can\'t swim', { brings: { enemy: WALKS, many: 2 } }, 'can\'t swim'],
		['it leaves something nobody could see', { leaves: { cells: 1, find: 'zone-ticket', luck: 1 } }, 'nobody could see']
	])('%s', (_, more, says) => expect(check(more)).toContain(says));
	test('along a stretch of line', () => expect(wrong(fightContent, part, null).join()).toContain('over a room'));
});

test('she gets there from a quiet platform, and that\'s somewhere dry', () => {
	const [station] = Object.entries(ALL.beyond).find(([, b]) => ALL.rooms[b.in]!.does?.some((p) => p.do === 'floods'))!, s = arrive(station), here = f(s).does[0] as Here<'floods'>;
	expect(f(s).nests).toBe(f(s).growth.filter((e) => e.nest).length);
	expect(deep(here, f(s), f(s).player)).toBeLessThan(-100);
});
