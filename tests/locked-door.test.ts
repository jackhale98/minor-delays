import { describe, expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { explore } from '../src/bots/explorer.ts';
import { fightContent } from '../src/content/index.ts';
import { openings } from '../src/drawing/beyond.ts';
import { beaten, spot, waysFrom } from '../src/rules/beyond.ts';
import { worth } from '../src/rules/boss.ts';
import type { Way } from '../src/rules/content.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Sim } from '../src/rules/state.ts';
import { f, light, run, settle, WEAPONS } from './rules.ts';
import { arrive, place } from './parts/there.ts';

// A station with its nests in one room off it, and a locked door at the back of that to somewhere with nests of its own.

const { beyond, rooms, barriers } = fightContent, KEY = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.locks)!;
const [ID, PLACE] = Object.entries(beyond).find(([, b]) => b.lights && Object.keys(b.rooms).some((r) => rooms[r]!.fits === 'end'))!, FIRST = PLACE.in, END = Object.keys(PLACE.rooms).find((r) => rooms[r]!.fits === 'end')!;
const [WAY, DOOR] = Object.entries(PLACE.rooms[FIRST]!).find(([, d]) => d.to === END) as [Way, { by: string }], BARRIER = barriers[DOOR.by]!;
const sim = ({ content, run }: Shift): Sim => ({ content, run, fight: run.fight! });
const shut = (s: Shift) => f(s).things.some((t) => t.kind === BARRIER.door), at = (s: Shift) => { const { x, y } = spot(sim(s), WAY); place(s, x, y + 14); };
const give = (s: Shift) => { s.run.tools = [KEY]; s.run.tool = KEY; return s; };
/** In the first room, with its nests gone and the lights on. */
const lit = (): Shift => { const s = arrive(ID); light(s); return s; };
/** To the stairs or whatever goes the other way, and through. */
const use = (s: Shift, does: 'up' | 'down') => { const { x, y } = rooms[f(s).room]!.uses!.find((u) => u.does === does)!; place(s, x, y + 14); if (does === 'up') settle(s).goUp(); else s.goDown(); return s; };
/** Through the door, with whatever's in there. */
const through = (): Shift => { const s = give(lit()); at(s); s.open(); for (let i = 0; i < 300 && f(s).room !== END; i++) s.step({ x: 0, y: -1 }); expect(f(s).room).toBe(END); s.run.health = s.run.full = 1e6; return s; };

describe('the door', () => {
	test('is there to be seen in the dark, and nothing opens it until the lights are on', () => {
		const s = give(arrive(ID));
		expect([f(s).lights, shut(s)]).toEqual(['off', true]);
		expect(openings(fightContent, s.run)).toMatchObject([{ way: WAY, clear: false, to: true, barrier: BARRIER }]);
		f(s).growth = f(s).growth.filter((e) => e.nest).map((e) => Object.assign(e, { timer: 1e6, second: 1e6, x: 20, y: rooms[FIRST]!.bottom }));
		at(s);
		expect([s.near?.does, s.open()]).toEqual([undefined, false]);
	});
	test('without the key it only says so', () => {
		const s = lit();
		at(s);
		expect(s.near?.does).not.toBe('open');
		expect(run(s, 1, { x: 0, y: -1 }).filter((h) => h.type === 'shut')).toMatchObject([{ barrier: DOOR.by }]);
		expect([f(s).room, shut(s)]).toEqual([FIRST, true]);
	});
	test('the key opens it for good, from both sides, on this trip and the next', () => {
		const s = through();
		expect(s.run.opened).toHaveLength(1);
		const back = Object.entries(waysFrom(sim(s), END)).find(([, d]) => d.to === FIRST)![0] as Way, later = arrive(ID);
		expect(openings(fightContent, s.run).find((o) => o.way === back)).toMatchObject({ clear: true });
		light(later);
		later.run.opened = [...s.run.opened];
		use(use(later, 'up'), 'down');
		expect([shut(later), openings(fightContent, later.run)[0]!.clear]).toEqual([false, true]);
	});
});

/** Doors with nothing built behind them yet, and something else to say about it once she has everything they need. */
const NOWHERE = Object.entries(beyond).flatMap(([id, p]) => Object.entries(p.rooms).flatMap(([room, ways]) => Object.entries(ways).filter(([, d]) => !d.to && d.by && barriers[d.by]!.then).map(([way, d]) => [id, room, way as Way, d.by!] as const)));
test.each(NOWHERE)('at %s, the door out of %s isn\'t said to be locked by somebody with everything it needs', (id, _room, way, by) => {
	const all = barriers[by]!.needs, said = (tools: string[]) => {
		const s = arrive(id);
		light(s);
		Object.assign(s.run, { tools, tool: tools[0] ?? null });
		const { x, y } = spot(sim(s), way);
		place(s, x, y + 14);
		expect(s.near?.does).not.toBe('open');
		return run(s, 1, { x: 0, y: -1 }).flatMap((h) => (h.type === 'shut' ? [h.barrier] : []));
	};
	expect([said([]), said(all.slice(1)), said([...all])]).toEqual([[by], [by], [barriers[by]!.then]]);
});

describe('what\'s behind it', () => {
	test('pays once, and leaves the station as it was', () => {
		const s = through(), pays = worth(fightContent, ID), had = s.run.found.length;
		expect([f(s).nests > 0, beaten(fightContent, s.run)]).toEqual([true, false]);
		f(s).growth = [];
		run(s, 4);
		expect([beaten(fightContent, s.run), s.run.found.length - had, s.run.lit.includes(ID)]).toEqual([true, pays.finds, true]);
		for (let i = 0; i < pays.powers; i++) { expect(s.run).toMatchObject({ phase: 'choose', from: 'beyond' }); s.choose(s.run.offers[0]!); }
		run(s, 20);
		expect([s.run.phase, f(s).growth.length, f(s).coming.length]).toEqual(['fight', 0, 0]);
	});
	test('someone who\'s just got the key can do it, whatever she\'s holding, and get back out', () => {
		const trips = [1, 2, 3, 4, 5, 6].map((seed) => {
			const s = arrive(ID, fightContent, { weapon: WEAPONS[seed % WEAPONS.length]!, seed });
			light(s); use(give(s), 'up');
			s.run.health = s.run.full = 14;
			return explore(s, new Bot(seed));
		});
		expect(trips.filter((t) => t.cleared !== null && t.up !== null)).toHaveLength(trips.length);
	});
});
