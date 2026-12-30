import { describe, expect, test } from 'vitest';
import { bouts, fight as bout, kitFor } from '../../src/bots/fights.ts';
import { fightContent, lines } from '../../src/content/index.ts';
import { enter, SPEED } from '../../src/rules/fight.ts';
import { fills } from '../../src/rules/parts.ts';
import { both, comesAt, crowded, DOOR, type Ends, ends, middle, NEAR, wrong } from '../../src/rules/parts/ends.ts';
import { Shift } from '../../src/rules/shift.ts';
import { did, f, put, run, STILL } from '../rules.ts';
import { car, everywhere } from './everywhere.ts';
import { apart, CRAWLER, place, rang } from './there.ts';

const ENDS: Ends = { do: 'ends', first: 3, every: 6, knocks: 2, each: 3, comes: 0.4, inside: 0.25, says: 'Move in.', sounds: { warns: 'ends-thump', comes: 'ends-open', over: 'ends-shut' } };
const KEY = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.locks)!;
/** A car with them in it, and nothing coming up from the floor. She's in the middle of it, with the key if she's `locks`. */
const packed = (locks = false) => { const s = car(ENDS), fight = f(s); fight.nextWave = 1e6; if (locks) { s.run.tools = [KEY]; s.run.tool = KEY; } s.run.health = s.run.full = 1e3; return s; };
/** Which end each of them that came in did it by, over so many seconds. Each is gone as soon as it's in. */
function lot(s: Shift, seconds: number): number[] {
	const came: number[] = [], { width } = f(s);
	for (let t = 0; t < seconds; t += 1 / 60) { s.step(STILL); came.push(...f(s).growth.map((e) => (e.x < width / 2 ? 0 : width))); f(s).growth = []; }
	return came;
}

everywhere(() => ENDS);

describe('the doors at both ends of a packed car', () => {
	test('they\'re thumped on, and then as many as it says come in at each end, and they shut', () => {
		const s = packed(), all = run(s, 2.9), { now } = ends(f(s))!, { width } = f(s);
		expect([now.told, now.open, rang(all, 'ends-thump'), rang(all, 'ends-open'), did(all, 'voice')]).toEqual([true, false, 1, 0, 1]);
		const more = lot(s, 4);
		expect(more.filter((x) => x === 0)).toHaveLength(ENDS.each);
		expect(more.filter((x) => x === width)).toHaveLength(ENDS.each);
		expect([now.told, now.open]).toEqual([false, false]);
	});
	test('they come in through the doorway, and nothing that comes up through the floor does', () => {
		const s = packed(), fight = f(s), seen = new Set<number | undefined>();
		for (let t = 0; t < 6; t += 1 / 60) { s.step(STILL); for (const m of fight.coming) { seen.add(comesAt(fight, m)); expect(Math.abs(m.y - middle(fight))).toBeLessThan(DOOR.half); } }
		expect([...seen].sort()).toEqual([0, fight.width]);
		for (const x of [DOOR.deep, fight.width / 2, fight.width - DOOR.deep]) expect(comesAt(fight, { x, y: middle(fight) })).toBeUndefined();
	});
	test('the train says so once a ride, and it goes on happening', () => {
		const all = run(packed(), 25);
		expect(did(all, 'voice')).toBe(1);
		expect(rang(all, 'ends-open')).toBeGreaterThan(2);
		expect(Math.abs(rang(all, 'ends-open') - rang(all, 'ends-shut'))).toBeLessThan(2);
	});
	test('fewer come up through the floor meanwhile', () => {
		const many = (s: Shift) => { let up = 0; for (let i = 0; i < 400; i++) { f(s).growth = []; f(s).coming = []; f(s).nextWave = 0; f(s).left = 60; s.step(STILL); up += f(s).coming.filter((m) => comesAt(f(s), m) === undefined).length; } return up; };
		const usual = many(car());
		expect([usual > 400, many(packed()) / usual < 0.5]).toEqual([true, true]);
	});
	test.each([['while they\'re thumped on', 2], ['while they\'re open', 3.2]])('with everything stopped %s, nothing comes until it starts again, and it isn\'t all at once', (_, at) => {
		const came = (stops: number) => { const s = packed(), before = lot(s, at).length; f(s).froze = f(s).time + stops; return { before, meanwhile: lot(s, stops).length, first: lot(s, 1.2).length, rest: lot(s, 3).length }; };
		const usual = came(0);
		expect(usual.first + usual.rest + usual.before).toBe(ENDS.each * 2);
		expect(came(5)).toEqual(usual);
	});
	test('nothing new starts when there isn\'t time for it before the station', () => {
		const s = packed();
		f(s).left = f(s).length = 4;
		expect(rang(run(s, 3.9), 'ends-thump')).toBe(0);
	});
	test('it only happens in a car that\'s as full as it says', () => {
		expect([fills({ ...ENDS, loads: ['packed'] }, 'packed'), fills({ ...ENDS, loads: ['packed'] }, 'busy'), fills({ ...ENDS, loads: ['packed'] }), fills(ENDS)]).toEqual([true, false, false, true]);
		expect(wrong(fightContent, { ...ENDS, loads: ['heaving'] })).toHaveLength(1);
		expect(wrong(fightContent, { ...ENDS, every: 2 })).toHaveLength(1);
	});
});

describe('with the crew key', () => {
	const locked = () => { const s = packed(true); place(s, NEAR - 10, middle(f(s))); expect(s.near?.does).toBe('lock'); expect(s.lock()).toBe(true); place(s, f(s).width / 2, 100); return s; };
	test('she can lock either end from beside it and nowhere else, and only with the key', () => {
		for (const [has, x, does] of [[true, 20, 'lock'], [true, 428, 'lock'], [true, 224, undefined], [false, 20, undefined]] as const) { const s = packed(has); place(s, x, middle(f(s))); expect([has, x, s.near?.does]).toEqual([has, x, does]); }
	});
	test('she\'s told in time to do it', () => {
		const s = packed(true);
		place(s, 80, middle(f(s)));
		expect(s.near?.does).toBe('lock');
		expect(NEAR / SPEED.walk).toBeGreaterThan(0.9);
	});
	test('nothing gets in at that end until she wants the padlock back, and the other goes on as it was', () => {
		const s = locked(), { width } = f(s);
		expect(both(f(s))).toEqual([{ x: 0, shut: true }, { x: width, shut: false }]);
		const came = lot(s, 12);
		expect(came.length).toBeGreaterThan(ENDS.each);
		expect(new Set(came)).toEqual(new Set([width]));
		place(s, width - 20, middle(f(s)));
		s.lock();
		expect(both(f(s)).map(({ shut }) => shut)).toEqual([false, true]);
		place(s, width / 2, 100);
		expect(new Set(lot(s, 12))).toEqual(new Set([0]));
	});
	test('it shuts on whatever was still on its way in, and what\'s in stays in', () => {
		const s = packed(true), fight = f(s);
		place(s, 20, middle(fight));
		for (let i = 0; i < 400 && !fight.coming.length; i++) s.step(STILL);
		expect(fight.coming.map((m) => comesAt(fight, m)).sort()).toEqual([0, fight.width]);
		const { length } = fight.growth;
		s.lock();
		s.step(STILL);
		expect(fight.coming.map((m) => comesAt(fight, m))).toEqual([fight.width]);
		expect(fight.growth.length).toBeGreaterThanOrEqual(length);
		expect(crowded(fight)).toEqual([fight.width]);
	});
	test('it\'s still locked in a save', () => {
		const s = locked(), again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
		expect(both(f(again))[0]!.shut).toBe(true);
		expect(new Set(lot(again, 8))).toEqual(new Set([f(s).width]));
	});
});

describe('on the line', () => {
	const own = [...lines].flatMap(([line, { places }]) => places.flatMap((p) => (p.does ?? []).filter((part): part is Ends => part.do === 'ends').map((part) => ({ line, from: p.from, part }))));
	test('it\'s somewhere, on trains that can be that full, and the bots ride there', () => {
		expect(own.length).toBeGreaterThan(0);
		for (const { line, from, part } of own) for (const load of part.loads!) expect(bouts().filter((b) => b.line === line && b.load === load && b.from === from)).toHaveLength(1);
	});
	test('whatever comes in at either end gets clear of it and down to the middle, in any car there is', () => {
		for (const { line, part } of own) {
			const { ordinary, special, own: numbered } = fightContent.fleets[line]!;
			for (const room of new Set([...ordinary, ...Object.keys(special), ...Object.values(numbered)])) for (const end of [0, 1]) for (const side of [-1, 1]) {
				const s = car(part);
				enter(s.content, s.run, room, s.run.at.station, { length: 1e6, left: 1e6, nextWave: 1e6 });
				const fight = f(s), x = Math.abs(end * fight.width - DOOR.steps), e = put(s, CRAWLER, x, middle(fight) + side * DOOR.half / 3, { stun: 0, health: 1e6, full: 1e6 });
				Object.assign(fight, { growth: [e], coming: [], does: [], sparks: [], wires: [], nextSpark: 1e6 });
				s.run.health = s.run.full = 1e6;
				let near = Infinity;
				for (let i = 0; i < 60 * 25 && near > 60; i++) { Object.assign(fight.player, { x: fight.width / 2, y: fight.bottom - 20 }); s.step({ x: 0.01, y: 0 }); near = Math.min(near, apart(e, fight.player)); }
				expect([room, end, side, near <= 60]).toEqual([room, end, side, true]);
			}
		}
	});
	test('a car has them if it\'s that full, and hasn\'t if it isn\'t', () => {
		const b = bouts().find((o) => o.load)!, kit = { weapon: 'rivet-gun', skill: 1, ...kitFor(b, 'rivet-gun') }, was = Shift.prototype.step, seen: string[] = [];
		Shift.prototype.step = function (input) { was.call(this, input); const { fight, train } = this.run; if (fight?.kind === 'car') seen.push(`${train!.load} ${!!ends(fight)}`); };
		try { for (const load of [b.load!, 'busy']) bout({ ...b, load }, 2, kit); } finally { Shift.prototype.step = was; }
		expect([...new Set(seen)].sort()).toEqual(['busy false', `${b.load} true`]);
	});
});
