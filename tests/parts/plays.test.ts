import { describe, expect, test } from 'vitest';
import { fightContent, home, lines, rails } from '../../src/content/index.ts';
import { fits, stage } from '../../src/play/look.ts';
import { STEP } from '../../src/rules/fight.ts';
import { helps, soon, worth, wrong } from '../../src/rules/parts.ts';
import { lined, NEAR, type Plays } from '../../src/rules/parts/plays.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { f, light, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, arrive, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'beyond' && r.does?.some((p) => p.do === 'plays'))!, PART = partOf(ROOM, 'plays'), PIANO = ROOM.things.find((t) => t.thing === PART.thing)!;
// No room says this now, since the button shows it, but a part still can.
PART.hint = 'Here\'s what it does.';
const AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === ID)!;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
// Something flat, wherever there's room for it.
const flat = 'paper-her';
everywhere((): Plays => ({ ...PART, thing: flat }), (room) => ({ things: [...room.things, { thing: flat, x: Math.round(room.width * 0.4), y: Math.round((room.top + room.bottom) / 2) }] }));

describe('the piano', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6, stun: 1e6 }, KEYS = { x: PIANO.x, y: PIANO.y + 12 };
	/** Up in the showroom at the keys, with nothing else about but a nest that's asleep in the corner, so it isn't cleared. */
	const alone = () => { const { s, here } = at('plays'); f(s).growth = []; put(s, 'nest', ROOM.width - 16, ROOM.top + 4, { ...still, nest: true, asleep: true }); place(s, KEYS.x, KEYS.y); Object.assign(s.run, { health: 100, full: 100 }); return { s, here }; };
	type There = ReturnType<typeof alone>;
	const quiet = ({ s }: There, seconds: number): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds; t += 1 / 60) { Object.assign(f(s).player, { fire: 9 }); s.step(STILL); all.push(...f(s).happened); } return all; };
	/** A nest off to one side of it, and somebody between them, or as far off that line as this. */
	const between = (off = 0, more = {}) => { const all = alone(), { s } = all, nest = put(s, 'nest', PIANO.x + 130, PIANO.y, { ...still, nest: true }), e = put(s, CRAWLER, PIANO.x + 60, PIANO.y + off, { ...still, ...more }); return { ...all, nest, e }; };

	test('she can play it from anywhere along the front, and nowhere else', () => {
		const { s } = alone(), can = (dx: number, dy: number) => { place(s, PIANO.x + dx, PIANO.y + dy); return !!s.near; }, half = fightContent.things[PART.thing]!.size;
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
		expect([can(half + NEAR.wide - 1, 10), can(-half - NEAR.wide + 1, 10), can(half + NEAR.wide + 2, 10), can(0, NEAR.deep - 1), can(0, NEAR.deep + 2)]).toEqual([true, true, false, true, false]);
	});
	test('a note throws whatever has a nest behind it into that, and hurts them both', () => {
		const all = between(), { s, nest, e } = all;
		s.press();
		const heard = quiet(all, 0.8);
		expect([200 - nest.health, 200 - e.health]).toEqual([PART.slams, PART.slams]);
		expect([heard.filter((h) => h.type === 'slam').length, rang(heard, PART.sounds!.comes!)]).toEqual([1, 1]);
	});
	test('a nest that\'s had somebody thrown into it is jammed, and nothing comes out until that\'s over', () => {
		const all = between(), { s, nest, here } = all, out = () => f(s).growth.length + f(s).coming.length;
		Object.assign(nest, { stun: 0, timer: 0.9, second: 0.9 });
		s.press();
		quiet(all, 0.8);
		const were = out();
		expect([here.now.notes[0]!.jammed, nest.stun > PART.jams - 0.8]).toEqual([[nest.id], true]);
		expect([quiet(all, PART.jams - 1).filter((h) => h.type === 'spit').length, out()]).toEqual([0, were]);
		expect([quiet(all, 2).filter((h) => h.type === 'spit').length, out() > were]).toEqual([1, true]);
	});
	test('everybody it says would go into a nest does, wherever they are', () => {
		for (const nestX of [-150, -90, 90, 150]) for (const x of [-120, -70, -40, 40, 70, 120]) for (const y of [-40, 0, 44]) {
			const all = alone(), { s, here } = all, nest = put(s, 'nest', PIANO.x + nestX, PIANO.y + 10, { ...still, nest: true }), e = put(s, CRAWLER, PIANO.x + x, PIANO.y + y, still);
			quiet(all, 1 / 30);
			const says = lined(sim(s), here.part, PIANO).length;
			s.press();
			quiet(all, 1);
			expect([nestX, x, y, (200 - nest.health) / PART.slams, 200 - e.health > 0]).toEqual([nestX, x, y, says, says > 0]);
		}
	});
	test('with no nest behind it, it\'s only thrown back', () => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, PIANO.x + 50, PIANO.y + 20, still), was = apart(e, PIANO);
		s.press();
		quiet(all, 0.8);
		expect([e.health, apart(e, PIANO) > was + 40]).toEqual([200, true]);
	});
	test('it doesn\'t reach any further than it says, or move what\'s asleep, a nest or her', () => {
		const all = alone(), { s } = all, far = put(s, CRAWLER, PIANO.x + PART.reach + 12, PIANO.y, still), asleep = put(s, CRAWLER, PIANO.x - 60, PIANO.y, { ...still, asleep: true }), nest = put(s, 'nest', PIANO.x + 80, PIANO.y + 30, { ...still, nest: true }), were = [far, asleep, nest, f(s).player].map(({ x, y }) => [x, y]);
		s.press();
		quiet(all, 1);
		expect([[far, asleep, nest, f(s).player].map(({ x, y }) => [x, y]), s.run.health]).toEqual([were, 100]);
		expect(soon(sim(s), KEYS)).toEqual([]);
	});
	test('what\'s been spat at her goes back out', () => {
		const all = alone(), { s } = all;
		f(s).spits.push({ x: PIANO.x + 70, y: PIANO.y + 12, vx: -60, vy: 0, left: 9, by: 'nest' } as never);
		s.press();
		quiet(all, 0.5);
		expect(f(s).spits[0]!.vx).toBeGreaterThan(0);
	});
	test('it has to die away before she can play another, and says when it has', () => {
		const all = alone(), { s, here } = all;
		s.press();
		const heard = quiet(all, PART.rests - 0.1);
		expect([here.now.notes.length, s.near, rang(heard, PART.sounds!.over!)]).toEqual([1, null, 0]);
		expect(rang(quiet(all, 0.2), PART.sounds!.over!)).toBe(1);
		expect(s.near).toMatchObject({ does: 'press' });
	});
	test('going down the stairs and back up doesn\'t make it ready, or let a nest off', () => {
		const all = between(), { s, nest } = all;
		s.press();
		quiet(all, 1);
		const { age } = hereOf(s, 'plays').now.notes[0]!, { stun } = nest, up = ROOM.uses!.find((u) => u.does === 'up')!;
		place(s, up.x, up.y);
		s.goUp();
		expect(f(s).room).not.toBe(ID);
		for (let t = 0; t < 2; t += 1 / 60) s.step(STILL);
		const down = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		place(s, down.x, down.y + 10);
		s.goDown();
		const { notes } = hereOf(s, 'plays').now, back = f(s).growth.find((e) => e.id === notes[0]?.jammed[0]);
		expect([f(s).room, notes.length, back?.nest, back?.x]).toEqual([ID, 1, true, nest.x]);
		expect(notes[0]!.age).toBeCloseTo(age + 2, 1);
		expect(back!.stun).toBeCloseTo(stun - 2, 1);
		// If she's gone for long enough it's ready when she's back.
		place(s, up.x, up.y);
		s.goUp();
		for (let t = 0; t < PART.rests; t += 1 / 60) s.step(STILL);
		place(s, down.x, down.y + 10);
		s.goDown();
		expect(hereOf(s, 'plays').now.notes).toEqual([]);
	});
	test('once it\'s lit she can play it whenever she likes, and it\'s only a piano', () => {
		const all = alone(), { s, here } = all;
		light(s);
		Object.assign(f(s), { over: null });
		place(s, KEYS.x, KEYS.y);
		expect([f(s).lights, s.near]).toEqual(['on', expect.objectContaining({ does: 'press', says: PART.button })]);
		s.press();
		const heard = quiet(all, 2);
		expect([rang(heard, PART.sounds!.comes!), heard.some((h) => h.type === 'hint'), s.near?.does]).toEqual([1, false, 'press']);
		s.press();
		expect(rang(quiet(all, PART.rests + 1), PART.sounds!.over!)).toBe(0);
		expect([here.now.notes, s.run.health]).toEqual([[], 100]);
	});
	test('she\'s told how to use it the first time she does, and only then', () => {
		const { s } = alone();
		s.press();
		s.step(STILL);
		expect(f(s).happened).toContainEqual(expect.objectContaining({ type: 'hint', of: 'plays', says: PART.hint, once: true }));
	});
	test('a bot waits until there are a few of them, and nobody\'s asked to once it\'s lit', () => {
		const { s, here } = between(), ready = () => [helps(sim(s)).length > 0, worth(sim(s), here)];
		expect(ready()).toEqual([false, false]);
		put(s, CRAWLER, PIANO.x + 60, PIANO.y + 20, still);
		expect(ready()).toEqual([true, false]);
		put(s, CRAWLER, PIANO.x + 60, PIANO.y - 20, still);
		expect(ready()).toEqual([true, true]);
		light(s);
		expect([helps(sim(s)), worth(sim(s), here)]).toEqual([[], false]);
	});
});

describe('up in the showroom', () => {
	test('the piano\'s near enough to every nest to throw something into it, and in sight as she comes in on the smallest phone', () => {
		for (const nest of ROOM.nests!.at!) expect(apart(nest, PIANO)).toBeLessThan(PART.reach + 40);
		expect(PIANO.x - ROOM.start!.x).toBeLessThan(190);
	});
	test('no nest is behind it', () => { for (const { x, y } of ROOM.nests!.at!) expect(Math.abs(x - PIANO.x) > 52 || y > PIANO.y).toBe(true); });
	test('she comes in to nests that are going, and it\'s ready', () => { const s = arrive(AT), here = hereOf(s, 'plays'); expect([f(s).growth.filter((e) => e.nest).length, here.now.notes]).toEqual([ROOM.nests!.from.length, []]); });
});

describe('something to play at home', () => {
	const [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'home' && r.does?.some((p) => p.do === 'plays'))!, mine = partOf(room, 'plays'), it = room.things.find((t) => t.thing === mine.thing)!;
	/** At home, with it or without it. */
	const back = (has: string[]) => {
		const s = stage(fightContent, { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: Object.fromEntries([...lines].map(([l, folder]) => [l, rails(folder)])), lit: [home.station], has }, { line: home.line, station: home.station }, fits(fightContent, lines, home.station, { room: id, at: '', hour: '', weapon: '', growth: '' }));
		place(s, it.x, it.y + 12);
		s.step(STILL);
		return s;
	};
	test('she can play it as often as she likes', () => {
		const s = back([it.has!]);
		for (let i = 0; i < 2; i++) { expect(s.near?.does).toBe('press'); s.press(); s.step(STILL); expect(rang(f(s).happened, mine.sounds!.comes!)).toBe(1); for (let t = 0; t < 1.5; t += STEP) s.step(STILL); }
	});
	test('there\'s nothing there until she\'s brought it back', () => expect(back([]).near?.does).not.toBe('press'));
});

describe('one that\'s in the wrong place', () => {
	test('there\'s nothing to play', () => expect(wrong(fightContent, PART, { ...ROOM, things: [] }).join()).toMatch(/to play/));
	test('is out on the line', () => expect(wrong(fightContent, PART, null).join()).toMatch(/in a room/));
});
