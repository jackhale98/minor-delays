import { describe, expect, test } from 'vitest';
import { fightContent, lines, rails } from '../src/content/index.ts';
import { REACH } from '../src/rules/key.ts';
import { doorways } from '../src/rules/parts/doors.ts';
import { begin, type Part } from '../src/rules/parts.ts';
import type { Shift } from '../src/rules/shift.ts';
import { board, empty, f, put, RIVET, run, start, STILL } from './rules.ts';
import { arrive, place } from './parts/there.ts';

// The tool that locks things, in any fight. A room with doors of its own for it is in parts/locks.test.ts.

const { tools, enemies, things } = fightContent, [KEY] = Object.entries(tools).find(([, t]) => t.gives.locks)!, NEST = Object.keys(enemies).find((id) => enemies[id]!.behavior.do === 'breed')!;
const DOORS = { do: 'doors', at: [120, 300], first: 1, every: 5, warns: 1, open: 3, comes: 0.5, held: '' } as Part;
/** In a car, with it in her hand or not. */
const car = (tool: string | null = KEY): Shift => { const s = empty(); Object.assign(s.run, { tools: [KEY], tool }); s.run.health = s.run.full = 1e6; return s; };
/** By a nest that's about to let something out. */
const by = (s: Shift, more = {}) => { const e = put(s, NEST, 200, 110, { nest: true, stun: 0, timer: 0.2, second: 1e6, health: 100, full: 100, ...more }); place(s, 200 + REACH.nest - 10, 112); return e; };

describe('a nest', () => {
	test('she can lock one from beside it, with a button, and only with the key along', () => {
		const s = car(), e = by(s);
		expect(s.near?.does).toBe('lock');
		run(s, 0.02);
		expect(f(s).key).toBeUndefined();
		expect(s.lock()).toBe(true);
		expect(f(s).key).toMatchObject({ on: 'cabinet', id: e.id });
		expect(s.near).toBeNull();
		const without = car(null);
		by(without);
		expect([without.near, without.lock()]).toEqual([null, false]);
	});
	test('standing still by one never does, however long, since that\'s how she fires', () => { const s = car(); by(s, { timer: 1e6, health: 1e6, full: 1e6 }); run(s, 5); expect(f(s).key).toBeUndefined(); });
	test('nothing gets out of it, and nothing she fires gets in, until it works its way out', () => {
		const s = car(), e = by(s);
		s.lock();
		const { left } = f(s).key as { left: number };
		run(s, left - 0.5);
		expect([f(s).growth.length, e.health]).toEqual([1, 100]);
		const heard = run(s, 3).map((h) => h.type);
		expect(heard).toContain('unlocks');
		expect(f(s).key).toBeUndefined();
		expect(f(s).growth.length > 1 || e.health < 100).toBe(true);
	});
	test('where the room has a button of its own within reach too, it\'s for the nearer of the two', () => {
		const s = arrive('place-rugg', fightContent, { tools: [KEY], tool: KEY }), heater = f(s).things.find((o) => o.kind === 'road-heater')!, e = f(s).growth.find((g) => g.nest)!;
		Object.assign(e, { x: heater.x + 30, y: heater.y + 44 });
		place(s, heater.x + 6, heater.y + 14);
		expect(s.near?.does).toBe('press');
		place(s, e.x - 4, e.y - 16);
		expect(s.near?.does).toBe('lock');
	});
	test('one that\'s lost its door has nothing to lock', () => { const s = car(); by(s, { health: 49 }); expect(s.near).toBeNull(); });
	test('there\'s one padlock, so another one lets the first go', () => { const s = car(), a = by(s); s.lock(); f(s).growth = [a]; const b = put(s, NEST, 340, 110, { nest: true, stun: 0, health: 100, full: 100 }); place(s, 340 + 20, 112); expect(s.lock()).toBe(true); expect(f(s).key).toMatchObject({ id: b.id }); expect(f(s).since.map((h) => h.type)).toEqual(expect.arrayContaining(['unlocks', 'locks'])); });
	test('the station still lights with it on one', () => { const s = arrive('place-aport', fightContent, { tools: [KEY], tool: KEY }), e = f(s).growth.find((g) => g.nest)!; f(s).growth = [e]; place(s, e.x + 20, e.y + 6); s.lock(); s.run.health = s.run.full = 1e6; for (let i = 0; i < 60 * 40 && f(s).lights === 'off'; i++) { f(s).growth = f(s).growth.filter((g) => g.nest); if (!f(s).key) for (const g of f(s).growth) Object.assign(g, { health: 0.1, rust: 1, rusting: 1 }); s.step(STILL); } expect(s.run.lit).toContain('place-aport'); });
});

describe('a train\'s doors', () => {
	/** They've opened, and she's at the first pair. */
	const open = () => { const s = car(); Object.assign(f(s), { does: begin([DOORS]), exits: [120, 300] }); for (let i = 0; i < 600 && !doorways(f(s)).some((d) => d.left <= 0); i++) { f(s).growth = []; s.step(STILL); } const { x } = doorways(f(s))[0]!.now; f(s).growth = []; place(s, x, f(s).top + 20); return { s, x }; };
	test('she can lock a pair while it\'s open, and it shuts and stays shut', () => {
		const { s, x } = open();
		expect(s.near?.does).toBe('lock');
		s.lock();
		expect([f(s).key, f(s).exits.includes(x)]).toEqual([{ on: 'doors', x }, false]);
		let chimes = 0;
		for (let t = 0; t < 25; t += 1 / 60) { f(s).growth = []; s.step(STILL); chimes += f(s).happened.filter((h) => h.type === 'chime').length; if (t > 1) for (const d of doorways(f(s))) expect(d.now.x).not.toBe(x); }
		expect(chimes).toBeGreaterThan(1);
	});
	test('locking something else lets them open again', () => { const { s, x } = open(); s.lock(); by(s); s.lock(); expect(f(s).exits).toContain(x); });
	test('there are some to lock on every stretch where they open on the way, and it\'s those that stay shut', () => {
		const rides = [...lines].flatMap(([id, folder]) => folder.places.filter((p) => p.does?.some((d) => d.do === 'doors')).map((p) => ({ id, folder, p })));
		expect(rides.length).toBeGreaterThan(0);
		for (const { id, folder, p } of rides) {
			const from = folder.line.stations.findIndex((x) => x.id === p.from), s = start(RIVET, { lines: { [id]: rails(folder) }, line: id, home: p.from, tools: [KEY], tool: KEY }, fightContent), way = p.from === folder.line.stations.at(-1)!.id ? 0 : 1;
			board(s, { direction: way, to: folder.line.stations.at(way ? -1 : 0)!.id });
			s.run.health = s.run.full = 1e6;
			for (let t = 0; t < 60 * 60 && !f(s).key; t++) { f(s).growth = []; f(s).coming = []; const d = doorways(f(s)).find((o) => o.left <= 0); if (d) { place(s, d.now.x, f(s).top + 20); if (s.near?.does === 'lock') s.lock(); } s.step(STILL); }
			expect(f(s).key, `${id} from ${from}`).toMatchObject({ on: 'doors' });
		}
	});
	test('she can\'t while they\'re shut', () => { const s = car(); Object.assign(f(s), { does: begin([DOORS]), exits: [120, 300] }); place(s, 120, f(s).top + 20); expect(s.near).toBeNull(); });
});

test('it does something in a fight, like every tool, and she keeps it if she goes down', () => {
	const s = start(RIVET, { tools: [KEY], tool: KEY });
	s.run.health = 0;
	run(s, 0.1);
	expect(s.run.tools).toContain(KEY);
	expect(tools[KEY]!.text.length).toBeLessThanOrEqual(60);
});

describe('lockers she dashes into', () => {
	const breaks = (does: string) => Object.keys(things).find((id) => things[id]!.breaks?.some((b) => b.do === does) && fightContent.rooms['crew-room']!.things.some((t) => t.thing === id))!;
	/** Dashes into the first of these there is in the crew room, and what's in there has a moment to come of it. */
	const shoot = (kind: string) => { const s = arrive('place-orhte', fightContent), t = f(s).things.find((o) => o.kind === kind)!; Object.assign(f(s), { growth: f(s).growth.filter((g) => g.nest), coming: [] }); s.run.full = 10; s.run.health = 5; place(s, t.x, t.y + 14); s.step({ x: 0, y: -1, dash: true }); run(s, 0.2); expect(f(s).things.includes(t)).toBe(false); return s; };
	test('something\'s been living in one', () => { const s = shoot(breaks('lets-out')); expect(f(s).growth.filter((g) => !g.nest).length).toBeGreaterThan(0); });
	test('one has something in it for her', () => { const s = shoot(breaks('heals')); expect(f(s).hearts.length > 0 || s.run.health > 5).toBe(true); });
	test('one she\'s beside rattles now and then, and none do from across the room', () => {
		const s = arrive('place-orhte', fightContent), t = f(s).things.find((o) => things[o.kind]!.opens)!, rattles = (secs: number) => { let n = 0; for (let i = 0; i < secs * 60; i++) { f(s).growth = f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { timer: 1e6, second: 1e6 })); f(s).coming = []; s.step(STILL); n += f(s).happened.filter((h) => h.type === 'rattles').length; } return n; };
		s.run.health = s.run.full = 1e6;
		place(s, f(s).width - 60, f(s).bottom - 10);
		expect(rattles(6)).toBe(0);
		place(s, t.x, f(s).top + 14);
		expect(rattles(6)).toBeGreaterThanOrEqual(2);
	});
	test('and one draws whatever\'s about, for a while', () => { const s = shoot(breaks('draws')); expect(f(s).lure).toBeDefined(); });
});
