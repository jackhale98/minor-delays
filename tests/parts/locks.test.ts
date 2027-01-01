import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { goIn } from '../../src/rules/beyond.ts';
import type { FightContent, Way } from '../../src/rules/content.ts';
import { type Locks, locks, NEAR } from '../../src/rules/parts/locks.ts';
import { wrong } from '../../src/rules/parts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { REACH } from '../../src/rules/key.ts';
import { f, light, put, run, settle, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, arrive, CRAWLER, partOf, place } from './there.ts';

everywhere(({ width }): Locks => ({ do: 'locks', ways: [width * 0.2, width * 0.8], comes: 4 }));

const [ID] = Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === 'locks'))!, ROOM = fightContent.rooms[fightContent.beyond[ID]!.in]!, PART = partOf(ROOM, 'locks'), [KEY, { thing }] = Object.entries(fightContent.tools).find(([, t]) => t.gives.locks)! as [string, { thing: string }];
const use = (does: string) => ROOM.uses!.find((u) => u.does === does)!, ways = (s: Shift) => locks(f(s))!.now.ways;
/** Off the train and in there, with nothing of its own coming out of the nests. */
const inside = (content: FightContent = fightContent) => { const s = arrive(ID, content); for (const e of f(s).growth) Object.assign(e, { timer: 1e6, second: 1e6 }); f(s).nextWave = 1e6; s.run.health = s.run.full = 1e6; return s; };
/** The same, with the lights on. */
const lit = (): Shift => { const s = inside(); light(s); s.run.health = s.run.full = 5; return s; };
const go = (s: Shift, does: string) => { const { x, y } = use(does); place(s, x, y); if (does === 'up') settle(s); expect(s.near?.does).toBe(does); };
/** The door in the back of it, and back in through that, from wherever the key is. */
const [BACK] = Object.entries(fightContent.beyond[ID]!.rooms[fightContent.beyond[ID]!.in]!).find(([, d]) => d.to)! as [Way, unknown];
const comes = (s: Shift, ...tools: string[]) => { s.run.tools.push(...tools); goIn(s.content, s.run, f(s).room, BACK); return s; };
/** She comes back in with the key, and the doors have just been thrown open. */
const taken = (): Shift => { const s = comes(lit(), KEY); s.run.health = s.run.full = 1e6; for (let i = 0; i < 600 && !f(s).rush; i++) s.step(STILL); expect(f(s).rush).toBeDefined(); return s; };
/** Sees off everything, as it comes. */
const finish = (s: Shift): void => { for (let i = 0; i < 60 * 120 && f(s).rush; i++) { f(s).growth = []; s.step(STILL); } };

describe('while the station is dark', () => {
	test('growth comes in at every one of its doors, and she can\'t do anything about it yet', () => {
		const s = inside(), seen = new Set<number>();
		for (let t = 0; t < PART.comes * 2; t += 1 / 60) { s.step(STILL); for (const m of f(s).coming) if (m.y < ROOM.top + 14) seen.add(PART.ways.find((x) => Math.abs(m.x - x) < 24)!); }
		expect([...seen].sort((a, b) => a - b)).toEqual(PART.ways);
		place(s, PART.ways[0]!, ROOM.top + 20);
		run(s, 2);
		expect(f(s).key).toBeUndefined();
	});
	test('they shut once the nests are gone, and nothing more comes', () => {
		const s = lit();
		expect(ways(s).every((w) => !w.open)).toBe(true);
		run(s, PART.comes * 2);
		expect([f(s).growth.length, f(s).coming.length, f(s).lights, s.run.lit.includes(ID)]).toEqual([0, 0, 'on', true]);
	});
});

describe('coming back in with the key', () => {
	test('it\'s a moment before anything happens, and then they\'re all open', () => {
		const s = comes(lit(), KEY);
		expect([f(s).rush, f(s).turning! > 0, s.near]).toEqual([undefined, true, null]);
		expect(run(s, 2).map((h) => h.type)).toContain('turned');
		expect(ways(s).every((w) => w.open)).toBe(true);
		// The station's hers whatever happens now.
		expect([f(s).lights, s.run.lit.includes(ID)]).toEqual(['on', true]);
	});
	test('with everything stopped nobody else comes, and they don\'t come in together afterwards', () => {
		const came = (stops: number) => {
			const s = taken(), all: number[] = [], some = () => { for (let i = 0; i < 60 * 3; i++) { s.step(STILL); f(s).growth = []; } all.push(f(s).rush!.came); };
			some();
			f(s).froze = f(s).time + stops;
			run(s, stops);
			all.push(f(s).rush!.came);
			some();
			return all;
		};
		const [first, , then] = came(0) as [number, number, number];
		expect(then).toBeGreaterThan(first + 2);
		expect(came(5)).toEqual([first, first, then]);
	});
	test('only that does it: she can go out the back and in again without it, read, take what else is there and leave', () => {
		const s = comes(lit());
		run(s, 3);
		expect([f(s).turning, f(s).rush]).toEqual([undefined, undefined]);
		for (const does of ['read', 'take']) { go(s, does); if (does === 'take') s.take(); run(s, 3); expect([f(s).turning, f(s).rush]).toEqual([undefined, undefined]); }
		go(s, 'up');
		s.goUp();
		expect(f(s).kind).toBe('stop');
	});
	test('she can\'t walk out in the middle of it, and nothing else in there is any use', () => { const s = taken(); for (const { x, y } of ROOM.uses!) { place(s, x, y); expect(s.near).toBeNull(); } });
	test('once she\'s seen to all of them she\'s paid, once, and the doors are shut', () => {
		const s = taken(), found = s.run.found.length, { powers, finds } = fightContent.beyond[ID]!.pays!;
		finish(s);
		expect(s.run.opened).toEqual([ID]);
		run(s, 4);
		expect([s.run.phase, s.run.found.length - found]).toEqual([powers ? 'choose' : 'fight', finds]);
		for (let i = 0; i < powers; i++) s.choose(s.run.offers[0]!);
		run(s, 5);
		expect([s.run.phase, f(s).rush, f(s).key, ways(s).some((w) => w.open)]).toEqual(['fight', undefined, undefined, false]);
		go(s, 'up');
		s.goUp();
		s.goDown();
		place(s, use('unbar').x, use('unbar').y);
		expect(s.near?.does).not.toBe('unbar');
	});
	test('it\'s as many as it says, and one of them isn\'t waited out from beside the locked door', () => {
		const s = taken(), { many, brings } = PART.rush!, kinds: string[] = [], met = new Set<object>();
		for (let i = 0; i < 60 * 120 && f(s).rush; i++) { for (const m of f(s).coming) if (!met.has(m)) { met.add(m); kinds.push(m.kind); } f(s).growth = []; s.step(STILL); }
		expect(kinds.length).toBeGreaterThanOrEqual(many);
		expect(kinds.filter((k) => k === brings.enemy).length).toBeGreaterThanOrEqual(Math.floor(many / brings.every));
	});
});

describe('if she goes down in it', () => {
	test('she keeps the key and the station, and what was behind the door is still to come', () => {
		const s = taken();
		s.run.health = 0.1;
		s.run.risen = 99;
		put(s, CRAWLER, f(s).player.x, f(s).player.y, { stun: 0, timer: 0 });
		for (let i = 0; i < 1200 && s.run.phase !== 'over'; i++) s.step(STILL);
		expect([s.run.end, s.run.tools.includes(KEY), s.run.lit.includes(ID), s.run.opened]).toEqual(['down', true, true, []]);
	});
	/** Back another day, with the key. */
	const back = () => { const s = arrive(ID, fightContent, { lit: [ID], tools: [KEY], tool: KEY }); if (f(s).kind === 'stop') { const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!; place(s, x, y); s.goDown(); } return s; };
	test('she has to walk away from the door she\'s taken the bar off before she can lock it again', () => {
		const s = back(), { x } = use('unbar'), still = (t: number) => { for (let i = 0; i < t * 60; i++) { f(s).growth = []; s.step(STILL); } };
		go(s, 'unbar');
		s.unbar();
		s.run.health = s.run.full = 1e6;
		still(8);
		expect([!!f(s).rush, f(s).key]).toEqual([true, undefined]);
		place(s, x - NEAR.wide - 10, ROOM.top + 20); still(0.1);
		place(s, x, ROOM.top + 20); still(REACH.still + 0.1);
		expect(f(s).key).toEqual({ on: 'way', x });
	});
	test('nothing comes until she takes the bar off, and then it\'s the same again', () => {
		const s = back();
		expect(f(s).lights).toBe('on');
		run(s, 10);
		expect([f(s).growth.length, f(s).rush]).toEqual([0, undefined]);
		expect(f(s).things.map((t) => t.kind)).not.toContain(thing);
		go(s, 'unbar');
		expect(s.unbar()).toBe(true);
		run(s, 2);
		expect(f(s).rush!.left + f(s).rush!.came).toBeGreaterThanOrEqual(PART.rush!.many);
		s.run.health = s.run.full = 1e6;
		finish(s);
		expect(s.run.opened).toEqual([ID]);
	});
	test('she can leave it barred and go', () => { const s = back(); go(s, 'up'); expect(s.goUp()).not.toBe(false); expect(f(s).kind).toBe('stop'); });
});

describe('locking one', () => {
	const by = (s: Shift, i = 0) => { place(s, PART.ways[i]!, ROOM.top + 20); f(s).growth = []; };
	test('takes standing still by it for a moment, and walking past isn\'t enough', () => {
		const s = taken();
		by(s);
		for (let t = 0; t < 2; t += 1 / 60) { s.step({ x: Math.sin(t * 9), y: 0 }); f(s).growth = []; }
		expect(f(s).key).toBeUndefined();
		by(s);
		for (let t = 0; t < REACH.still + 0.1; t += 1 / 60) { s.step(STILL); f(s).growth = []; }
		expect(f(s).key).toEqual({ on: 'way', x: PART.ways[0] });
	});
	test('from then on it\'s only the others, and as many come in all', () => {
		const s = taken();
		by(s);
		const total = f(s).rush!.left + f(s).rush!.came;
		run(s, REACH.still + 0.1);
		const near = new Set<number>();
		for (let i = 0; i < 60 * 90 && f(s).rush; i++) { for (const m of f(s).coming) if (m.y < ROOM.top + 14) near.add(PART.ways.findIndex((x) => Math.abs(m.x - x) < 24)); f(s).growth = []; s.step(STILL); if (f(s).rush) expect(f(s).rush!.left + f(s).rush!.came).toBe(total); }
		expect([...near]).toEqual([1]);
	});
	test('locking the other lets the first one go', () => {
		const s = taken();
		by(s);
		run(s, REACH.still + 0.1);
		by(s, 1);
		run(s, REACH.still + 0.1);
		expect(f(s).key).toEqual({ on: 'way', x: PART.ways[1] });
		run(s, 0.1);
		expect(ways(s).map((w) => w.open)).toEqual([true, false]);
	});
	test('she can walk away from it, and it never moves or hurts her', () => { const s = taken(); by(s); run(s, REACH.still + 0.1); const { x, y } = f(s).player, { health } = s.run; for (let i = 0; i < 20; i++) s.step(STILL); expect([f(s).player.x, f(s).player.y, s.run.health]).toEqual([x, y, health]); for (let i = 0; i < 90; i++) { f(s).growth = []; s.step({ x: 1, y: 0.4 }); } expect(apart(f(s).player, { x, y })).toBeGreaterThan(60); });
});

test('it says what\'s wrong with one', () => {
	const says = (more: object, room = ROOM) => wrong(fightContent, { ...PART, ...more }, room).join();
	expect(says({})).toBe('');
	expect(says({ ways: [2, 200] })).toContain('outside');
	expect(says({ joins: [{ enemy: 'nobody', share: 1 }] })).toContain('nobody');
	expect(says({ rush: { ...PART.rush!, brings: { enemy: 'nobody', every: 4 } } })).toContain('nobody');
	expect(says({}, { ...ROOM, uses: ROOM.uses!.filter((u) => u.does !== 'unbar') })).toContain('unbar');
});
