import { describe, expect, test } from 'vitest';
import { checkGrowth } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { checkBeyond } from '../src/content/beyond.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, lines, REAL } from '../src/content/index.ts';
import { signs } from '../src/drawing/beyond.ts';
import { leans } from '../src/drawing/runaway.ts';
import { camera, fit } from '../src/drawing/view.ts';
import { BEAT, BEATS } from '../src/drawing/waking.ts';
import { beaten, burnt, goIn } from '../src/rules/beyond.ts';
import { awake, body, bossMark } from '../src/rules/boss.ts';
import type { Behavior, FightContent, Way } from '../src/rules/content.ts';
import { wanted } from '../src/rules/parts/loops.ts';
import { BEHIND, brakes, drumOf, ramp } from '../src/rules/runaway.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Input } from '../src/rules/state.ts';
import { WALL } from '../src/rules/surroundings.ts';
import { Careful } from './careful.ts';
import { arrive, CRAWLER, place } from './parts/there.ts';
import { did, f, light, LINES, put, run, stations, STILL } from './rules.ts';

// The train she rides on the back of, with the boss at the front of it.
const ridden = (id: string) => (fightContent.enemies[id]!.behavior as Extract<Behavior, { do: 'boss' }>).rides;
const [ID, PLACE] = Object.entries(fightContent.beyond).find(([, b]) => b.boss && ridden(b.boss))!, KIND = PLACE.boss!, MARK = bossMark(ID, KIND), ROOM = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.lair)!, DECK = fightContent.rooms[ROOM]!;
const { health: FULL, behavior } = fightContent.enemies[KIND]!, IT = behavior as Extract<Behavior, { do: 'boss' }>, RIDES = IT.rides!, STAGES = IT.stages.map((_, i) => i);
const [WAY, OFF] = Object.entries(PLACE.rooms[ROOM]!)[0]! as [Way, { to: string }], ALIGHT = DECK.uses!.find((u) => u.does === 'alight')!, SPOT = DECK.uses!.find((u) => u.does === 'tool')!;
const BOOTS = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.boots)!, [KEY, { thing: LIES }] = Object.entries(fightContent.tools).find(([, t]) => t.from === ID)!;

/** On the deck, with the station lit behind her and nothing else about. */
function aboard(tools = [BOOTS], opened: string[] = [], seed = 3): Shift {
	const s = arrive(ID, fightContent, { tools, tool: BOOTS, seed });
	light(s);
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	s.run.opened.push(...opened);
	goIn(s.content, s.run, ROOM, WAY);
	s.run.powers = {};
	s.run.health = s.run.full = 5;
	return s;
}
const it = (s: Shift) => body(f(s))!, riding = (s: Shift) => f(s).boss!.riding!, lane = (s: Shift) => f(s).top + RIDES.lanes[riding(s).lane]!;
/** Awake, and no further on than this stage. It does nothing of its own until a test has it do something. */
function up(stage = 0, seed = 3): Shift {
	const s = aboard(undefined, undefined, seed);
	f(s).player.safe = 1e6;
	for (let i = 0; i < 600 && !body(f(s)); i++) s.step(STILL);
	it(s).health = FULL * IT.stages[stage]!.from - (stage ? 0.01 : 0);
	for (let i = 0; i < 1200 && (f(s).boss!.stage !== stage || f(s).boss!.doing === 'drinks'); i++) s.step(STILL);
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	f(s).player.safe = 0;
	return s;
}
/** It never gets round to its next turn. */
const idle = (s: Shift): void => { Object.assign(f(s).boss!, { doing: 'rests', left: 1e6, marks: [] }); f(s).coming = []; f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id); };
/** The brakes come on this soon, as if it had just said so. */
const brake = (s: Shift, left = 0.5, holds = 1, throws = 100): void => { f(s).boss!.marks = [{ do: 'brakes', x: DECK.width, y: lane(s), holds, throws, left, of: 2 }]; };
const drum = (s: Shift) => drumOf({ content: s.content, fight: f(s) })!;
/** Right behind the drum, and pushing it. */
const push = (s: Shift): boolean => { place(s, RIDES.rests - 25, lane(s)); return s.press(); };
/** Until something's happened, or it's been this long. Returns everything that has. */
const until = (s: Shift, done: () => boolean, most = 8, input = STILL) => { const all: ReturnType<typeof run> = []; for (let i = 0; i < 60 * most && !done(); i++) all.push(...run(s, 1 / 60, input)); return all; };
/** Out of the drum's lane, on the side with more room. */
const clear = (s: Shift): number => (riding(s).lane ? f(s).top + 6 : f(s).bottom - 3);
const idleUp = (stage = 0) => { const s = up(stage); idle(s); place(s, 150, clear(s)); run(s, 0.3); return s; };

describe('getting on', () => {
	test('it wakes when she\'s aboard, and says what it\'s going to do before it moves', () => {
		const s = aboard(), all = run(s, IT.wakes + 0.2);
		expect([did(all, 'stir'), all.some((h) => h.type === 'voice' && h.says === IT.says), did(all, 'starts')]).toEqual([1, true, 1]);
		expect(awake(f(s))).toBe(true);
		expect(riding(s)).toMatchObject({ drum: 'rests', open: 0 });
	});
	test('there\'s no getting off while it\'s going, and no key to be seen', () => {
		const s = up();
		run(s, 4);
		expect(ramp(f(s))).toBeLessThan(-2);
		place(s, ALIGHT.x, ALIGHT.y);
		expect(s.near).toBeNull();
		expect(f(s).things.map((t) => t.kind)).not.toContain(LIES!);
	});
});

describe('the brakes', () => {
	test('on their own they leave the drum where it is', () => {
		const s = idleUp(), { x, y } = drum(s);
		brake(s);
		const all = run(s, 3);
		expect([did(all, 'brake'), did(all, 'bangs'), drum(s).x, drum(s).y, riding(s).drum]).toEqual([1, 0, x, y, 'rests']);
	});
	test('with everything stopped, it stays open', () => {
		const s = idleUp(), shut = () => { let t = 0; for (; riding(s).open > 0 && t < 60 * 20; t++) s.step(STILL); return t / 60; };
		riding(s).open = 2;
		expect(shut()).toBeCloseTo(2, 1);
		riding(s).open = 2;
		f(s).froze = f(s).time + 3;
		expect(shut()).toBeCloseTo(5, 1);
	});
	test('standing still is all she has to do', () => {
		const s = idleUp(), { x, y } = f(s).player;
		brake(s);
		run(s, 2);
		expect([f(s).player.x, f(s).player.y, s.run.health]).toEqual([x, y, s.run.full]);
	});
	test('someone who\'s walking is thrown into the front of it, and that hurts', () => {
		const s = idleUp();
		place(s, 230, clear(s));
		brake(s, 0.2);
		run(s, 1.2, (t) => (t < 0.3 ? { x: 0.4, y: 0 } : STILL));
		expect(s.run.log.hurtBy).toEqual({ [`${KIND}/brakes`]: 1 });
	});
	test('and someone a long way back is only thrown', () => {
		const s = idleUp();
		place(s, 60, clear(s));
		brake(s, 0.2);
		run(s, 1.2, (t) => (t < 0.3 ? { x: 0.4, y: 0 } : STILL));
		expect(f(s).player.x).toBeGreaterThan(150);
		expect(f(s).player.x).toBeLessThan(200);
		expect(s.run.health).toBe(s.run.full);
		// The harder it brakes, the farther that is.
		place(s, 60, clear(s));
		brake(s, 0.2, 1.2, DECK.width);
		run(s, 1.4, (t) => (t < 0.3 ? { x: 0.4, y: 0 } : STILL));
		expect(s.run.log.hurtBy).toEqual({ [`${KIND}/brakes`]: 1 });
	});
	test('nothing happens to anybody who hasn\'t moved since she got on, and in the end she\'s told what the drum\'s for', () => {
		const s = aboard(), { x, y } = f(s).player, all = run(s, IT.wakes + 14);
		expect([did(all, 'brake') > 0, did(all, 'hurt'), all.flatMap((h) => (h.type === 'hint' ? [h.says] : []))]).toEqual([true, 0, [RIDES.push.hint]]);
		expect([f(s).player.x, f(s).player.y]).toEqual([x, y]);
	});
	test('growth that\'s thrown into it gets it open too, for half as long', () => {
		const s = idleUp();
		put(s, CRAWLER, 245, clear(s), { stun: 0, health: 1e4 });
		brake(s, 0.1, 3);
		const all = run(s, 0.8);
		expect([did(all, 'bangs'), drum(s).x]).toEqual([1, RIDES.rests]);
		expect(it(s).health).toBeLessThanOrEqual(FULL - RIDES.thrown);
		expect(riding(s).open).toBeLessThanOrEqual(RIDES.opens / 2);
	});
});

describe('the drum', () => {
	test('nothing gets through the doors until it\'s hit them', () => {
		const s = idleUp();
		place(s, 230, 112);
		run(s, 4, (t) => (t % 1 < 0.1 ? { x: Math.sin(t * 30), y: 0 } : { ...STILL, special: true }));
		expect(it(s).health).toBe(FULL);
	});
	test('the button comes up anywhere near behind it, in every lane, and nowhere in front of it', () => {
		const s = idleUp(), { top, bottom } = f(s), size = drum(s).size;
		for (const [i, down] of RIDES.lanes.entries()) {
			riding(s).lane = i;
			drum(s).y = top + down;
			let spots = 0;
			for (let x = WALL; x < DECK.width - WALL; x += 4) for (let y = top + 4; y < bottom; y += 4) {
				if (Math.hypot(x - RIDES.rests, y - top - down) < size + 4) continue;
				place(s, x, y);
				const near = x < RIDES.rests && RIDES.rests - x < BEHIND.far && Math.abs(y - top - down) < BEHIND.across;
				expect(s.near?.does === 'press' ? s.near.says : null, `${x}, ${y}, lane ${i}`).toBe(near ? RIDES.push.button : null);
				spots += +near;
			}
			// More than a thumb's worth of places to stand.
			expect(spots).toBeGreaterThan(80);
		}
	});
	test('she steps up to it and it rolls into the doors, and that hurts it and gets it open for as long as it says', () => {
		for (const across of [-20, 0, 20]) {
			const s = idleUp();
			place(s, RIDES.rests - BEHIND.far + 3, lane(s) + across);
			expect(s.press()).toBe(true);
			const all = until(s, () => riding(s).drum === 'front', 3);
			expect([did(all, 'pushes'), did(all, 'bangs'), did(all, 'opens'), did(all, 'hurt')]).toEqual([1, 1, 1, 0]);
			expect(it(s).health).toBeCloseTo(FULL - RIDES.hit, 0);
			expect(riding(s).open).toBeCloseTo(RIDES.opens, 1);
			expect(did(run(s, RIDES.opens), 'shuts')).toBe(1);
			// She was right up against it.
			expect(RIDES.rests - f(s).player.x).toBeLessThan(drum(s).size + 22);
		}
	});
	test('she can walk away from it, or go on walking once she has pushed it', () => {
		const s = idleUp();
		place(s, RIDES.rests - 25, lane(s));
		run(s, 0.5, { x: -1, y: 0 });
		expect([s.near, riding(s).drum]).toEqual([null, 'rests']);
		push(s);
		run(s, 0.5, { x: 0, y: -1 });
		expect(f(s).player.y).toBeLessThan(lane(s) - 15);
		expect(riding(s).drum).toBe('rolls');
	});
	test('if the brakes hit while it\'s rolling it goes in harder, and she isn\'t thrown for having pushed it', () => {
		for (const left of [0.2, 0.35, 0.5]) {
			const s = idleUp();
			push(s);
			brake(s, left, 1, DECK.width);
			run(s, 1.5);
			expect(Math.abs(it(s).health - FULL + RIDES.hard.hit), `${left}`).toBeLessThan(12);
			expect(riding(s).open).toBeGreaterThan(RIDES.opens);
			expect(s.run.log.hurtBy).toEqual({});
		}
		// Too early, or still in her hands, and it's only a push. She isn't thrown for that either.
		for (const left of [0.08, 1.6]) {
			const s = idleUp();
			push(s);
			brake(s, left, 1, DECK.width);
			run(s, 2.4);
			expect(Math.abs(it(s).health - FULL + RIDES.hit), `${left}`).toBeLessThan(12);
			expect(s.run.log.hurtBy).toEqual({});
		}
	});
	test('the one she pushed never hurts her, wherever she is and whatever the train does', () => {
		for (let x = WALL + 4; x < DECK.width - WALL; x += 14) for (const across of [-12, 0, 12]) for (const left of [0.2, 0.5, 9]) {
			const s = idleUp();
			push(s);
			run(s, 0.2);
			// Holding on, or she'd be thrown into the front of it herself.
			place(s, x, lane(s) + across);
			f(s).player.still = 1;
			brake(s, left);
			until(s, () => riding(s).drum !== 'rolls');
			expect(s.run.log.hurtBy, `${x}, ${across}, ${left}`).toEqual({});
		}
	});
	/** With the doors open, and about to shut. */
	const shutting = (stage: number, seed = 3) => { const s = up(stage, seed); idle(s); push(s); until(s, () => riding(s).drum === 'front'); f(s).player.x = 150; f(s).player.y = f(s).top + 6; riding(s).open = IT.stages[stage]!.shoves!.warns + 0.1; return s; };
	test.each(STAGES)('as the doors shut it\'s shoved back down the lane that was lit, over to where she can push it, in stage %i', (stage) => {
		const seen = new Set<number>(), { warns } = IT.stages[stage]!.shoves!;
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			const s = shutting(stage, seed), was = riding(s).lane;
			let lit = 0;
			const all = until(s, () => riding(s).drum === 'back', 4), mark = () => f(s).boss!.marks.find((m) => m.do === 'shoves');
			expect([did(all, 'grips'), did(all, 'shoves'), riding(s).open <= 0.02]).toEqual([1, 1, true]);
			const again = shutting(stage, seed);
			for (; riding(again).drum !== 'back' && lit < 600; lit++) again.step(STILL);
			expect(lit / 60).toBeGreaterThan(warns - 0.05);
			expect(mark()).toBeUndefined();
			const { y } = drum(s);
			until(s, () => { expect(drum(s).y).toBe(y); return riding(s).drum === 'rests'; }, 3);
			expect([riding(s).drum, riding(s).lane === was, drum(s).x, drum(s).y]).toEqual(['rests', false, RIDES.rests, lane(s)]);
			seen.add(riding(s).lane);
			expect(push(s)).toBe(true);
		}
		expect(seen.size).toBeGreaterThan(1);
	});
	test('for as long as her weapon does at least, and it gets quicker in each stage', () => {
		const all = IT.stages.map(({ shoves }) => shoves!), arms = Math.max(...IT.stages.flatMap(({ turns }) => turns.flat()).flatMap((part) => (part.do === 'strike' ? [part.warns] : [])));
		for (const [i, { warns, speed }] of all.entries()) { expect(warns).toBeGreaterThanOrEqual(arms); if (i) expect(speed).toBeGreaterThan(all[i - 1]!.speed); }
	});
	test('standing in its way gets her hit, once, and out of its lane, and never stuck behind it', () => {
		for (const stage of STAGES) for (let x = WALL + 1; x < DECK.width - WALL - 30; x += 12) for (const across of [-9, 0, 9]) {
			const s = shutting(stage);
			until(s, () => !!f(s).boss!.marks.length);
			const to = lane(s);
			until(s, () => riding(s).drum === 'back', 3);
			place(s, x, to + across);
			until(s, () => riding(s).drum === 'rests', 3);
			// It stops short of whoever's behind where it rests.
			expect(s.run.log.hurtBy, `${x}, ${across}`).toEqual(x < RIDES.rests - drum(s).size - 7 ? {} : { [`${KIND}/drum`]: 1 });
			const was = f(s).player.y, way = was < (f(s).top + f(s).bottom) / 2 ? 1 : -1;
			run(s, 0.4, { x: 0, y: way });
			expect(Math.abs(f(s).player.y - was) > 12 || Math.abs(f(s).player.x - x) > 12, `${x}, ${across} stuck`).toBe(true);
		}
	});
	test.each(STAGES)('she can walk out of its way from anywhere on the deck, a quarter of a second late, in stage %i', (stage) => {
		for (const seed of [1, 2, 3]) for (let x = WALL + 2; x < DECK.width - WALL; x += 20) for (let y = f(aboard()).top + 4; y < DECK.bottom; y += 6) {
			const s = shutting(stage, seed);
			until(s, () => !!f(s).boss!.marks.length);
			place(s, x, y);
			run(s, 0.25);
			const to = lane(s), wide = drum(s).size + 8, away = to - wide < f(s).top + 5 ? 1 : to + wide > f(s).bottom - 2 ? -1 : y < to ? -1 : 1;
			until(s, () => riding(s).drum === 'rests', 5, { x: 0, y: away });
			expect(s.run.log.hurtBy, `${x}, ${y}, lane ${to}`).toEqual({});
		}
	}, 60_000);
	test('it\'s never on its way back while she has to stand still for the train', () => {
		for (const stage of STAGES) for (const seed of [1, 2, 3, 4]) {
			const s = up(stage, seed);
			f(s).player.safe = 1e6;
			for (let i = 0; i < 60 * 40; i++) {
				it(s).health = FULL * IT.stages[stage]!.from - 0.01;
				if (s.near?.does === 'press') s.press(); else if (riding(s).drum === 'rests') place(s, RIDES.rests - 25, lane(s));
				s.step(STILL);
				const on = f(s).boss!.marks.some((m) => m.do === 'brakes' || m.do === 'swerves');
				expect(on && (riding(s).drum === 'back' || f(s).boss!.marks.some((m) => m.do === 'shoves')), `stage ${stage}, ${i}`).toBe(false);
			}
		}
	});
	test('wherever it ends up it comes back, so there\'s always a way in', () => {
		for (const x of [WALL, 60, 150, 200, 260, DECK.width - WALL]) {
			const s = idleUp();
			drum(s).x = x;
			riding(s).drum = 'front';
			until(s, () => riding(s).drum === 'rests', 5);
			expect([riding(s).drum, drum(s).x, push(s)], `${x}`).toEqual(['rests', RIDES.rests, true]);
			until(s, () => riding(s).drum === 'front', 3);
			expect(riding(s).open).toBeGreaterThan(0);
		}
	});
	test('it can\'t finish it. Somebody whose gun does nothing pushes it as long as she likes, and it\'s still there', () => {
		const s = up();
		f(s).player.safe = 1e6;
		let pushed = 0, least = FULL;
		for (let i = 0; i < 60 * 400 && !f(s).over; i++) {
			while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
			f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id);
			if (s.near?.does === 'press') { s.press(); pushed++; } else if (riding(s).drum === 'rests') place(s, RIDES.rests - 25, lane(s));
			// What she fires never gets there.
			f(s).shots = [];
			const { health } = it(s);
			s.step({ x: 0.3 * (i % 2 ? 1 : -1), y: 0 });
			if (!did(f(s).happened, 'bangs')) it(s).health = Math.min(health, FULL);
			least = Math.min(least, it(s).health);
		}
		expect(pushed).toBeGreaterThan(25);
		expect(least).toBeCloseTo(FULL * 0.1, 0);
	}, 120_000);
	test('she\'s told what it\'s for if she doesn\'t find out, and not if she does', () => {
		const told = (s: Shift, seconds: number) => did(until(s, () => false, seconds), 'hint'), s = idleUp(), other = idleUp();
		expect([told(s, 8), told(s, 4), told(s, 20)]).toEqual([0, 1, 0]);
		push(other);
		expect(told(other, 40)).toBe(0);
	});
});

describe('the yard', () => {
	test.each([1, -1] as const)('at a switch the drum goes over a lane, the way the signal said, and so does anyone who\'s walking (%i)', (way) => {
		const s = idleUp(), was = riding(s).lane, y = (f(s).top + f(s).bottom) / 2;
		const swerve = (walks: Input) => { place(s, 150, y); f(s).boss!.marks = [{ do: 'swerves', x: 0, y: 0, way, left: 0.3, of: 1.4 }]; run(s, 0.8, (t) => (t < 0.4 ? walks : STILL)); return (f(s).player.y - y) * way; };
		expect(swerve({ x: 0.3, y: 0 })).toBeGreaterThan(12);
		expect(riding(s).lane).toBe(was + way);
		run(s, 0.6);
		expect(swerve(STILL)).toBeCloseTo(0);
		expect(drumOf({ content: s.content, fight: f(s) })!.y).toBe(lane(s));
		expect(s.run.health).toBe(s.run.full);
	});
	test('growth reaching out of parked cars goes by with the ground, on one side and not the other', () => {
		const s = idleUp(), { top, bottom } = f(s), warns = 1.4, deep = 28;
		run(s, 3);
		const row = () => { f(s).boss!.marks = [{ do: 'crowds', x: DECK.width + RIDES.pace * warns, y: bottom, side: 1, deep, long: RIDES.pace * 2, left: warns, of: warns }]; };
		row();
		place(s, 150, top + 6);
		run(s, 6);
		expect([s.run.health, f(s).boss!.marks]).toEqual([s.run.full, []]);
		row();
		place(s, 150, bottom - 4);
		run(s, warns);
		// They're level with the front of the deck as the warning runs out, and not with her yet.
		expect(s.run.health).toBe(s.run.full);
		run(s, 1.2);
		expect(s.run.log.hurtBy).toEqual({ [`${KIND}/crowds`]: 1 });
	});
	test('it goes round in every stage and nothing but its brakes ever stops it', () => {
		for (const stage of STAGES) {
			const s = up(stage);
			let was = riding(s).gone;
			for (let i = 0; i < 60 * 20; i++) {
				it(s).health = FULL * IT.stages[stage]!.from - 0.01;
				s.run.health = s.run.full;
				s.step(STILL);
				const { gone, speed } = riding(s);
				expect(gone).toBeGreaterThanOrEqual(was);
				if (speed < 0.05) expect(brakes(f(s)) ?? f(s).boss!.stage).toBeDefined();
				was = gone;
			}
			expect(was).toBeGreaterThan(8);
		}
	});
});

test.each(STAGES)('someone who only walks can get out of the way of everything in stage %i', (stage) => {
	const s = up(stage), careful = new Careful(0.3);
	let n = 0;
	for (let i = 0; i < 60 * 30; i++) {
		it(s).health = FULL * IT.stages[stage]!.from - 0.01;
		f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id);
		s.run.health = s.run.full;
		s.step(careful.input(s));
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		n += did(f(s).happened, 'hurt');
	}
	expect(n, JSON.stringify(s.run.log.hurtBy)).toBeLessThanOrEqual(1);
}, 120_000);

describe('as it wakes', () => {
	const ENDS = DECK.width + 219, FRAME = 1 / 60 / BEAT, PHONES = [[568, 260, 0], [852, 393, 0], [852, 393, 47]] as const;
	const at = (x: number, columns: number, beats: number, left: number) => { const anyway = camera(x, DECK.width + 92, columns, left, left, 100); return [leans(anyway, x, columns, beats, ENDS, left), anyway] as const; };
	test.each(PHONES)('at %i by %i the picture leans over to the engine, and she\'s never lost off the end of it', (width, height, notch) => {
		const { scale, columns } = fit(width * 2, height * 2), left = Math.round(notch * 2 / scale);
		for (let x = 14; x <= DECK.width - 14; x += 2) for (let beats = 0; beats < BEATS; beats += 0.1) {
			const [shown, anyway] = at(x, columns, beats, left);
			expect(shown).toBeGreaterThanOrEqual(anyway);
			if (beats < 0.5 || beats >= 8) expect(shown).toBe(anyway);
			if (shown !== anyway) expect(x - shown - left).toBeGreaterThanOrEqual(24);
		}
		const [shown, anyway] = at(DECK.width / 2, columns, 4, left);
		expect(shown - anyway).toBeGreaterThan(40);
	});
	test.each(PHONES)('at %i by %i it never jumps, whether she stands, walks or dashes', (width, height, notch) => {
		const { scale, columns } = fit(width * 2, height * 2), left = Math.round(notch * 2 / scale);
		for (const step of [0, 1.5, 6]) for (const way of [-1, 1]) for (let from = 14; from <= DECK.width - 14; from += 20) {
			let x = from, was: number | null = null;
			for (let beats = 0; beats < BEATS; beats += FRAME) {
				x = Math.min(DECK.width - 14, Math.max(14, x + step * way));
				const [shown] = at(x, columns, beats, left);
				if (was !== null) expect(Math.abs(shown - was)).toBeLessThanOrEqual(step + 4);
				was = shown;
			}
		}
	});
});

describe('the end of it', () => {
	/** It's just died. */
	const dead = () => { const s = up(); run(s, 3); idle(s); riding(s).open = 1; Object.assign(it(s), { health: 0.01, rust: 1, rusting: 1 }); for (let i = 0; i < 300 && f(s).boss!.gone === undefined; i++) s.step(STILL); return s; };
	test('it rolls to a stand at the ramp all by itself, and that\'s when it\'s over', () => {
		const s = dead(), at: number[] = [], all = [...f(s).happened];
		expect([f(s).growth, f(s).over]).toEqual([[], null]);
		for (let i = 0; i < 60 * 20 && !f(s).over; i++) { all.push(...run(s, 1 / 120)); at.push(ramp(f(s))); }
		for (const [i, far] of at.entries()) if (i) expect(far).toBeLessThanOrEqual(at[i - 1]!);
		expect([at.at(-1), riding(s).speed, did(all, 'chime'), did(all, 'hurt')]).toEqual([0, 0, 1, 0]);
		expect(at.length / 60).toBeLessThan(10);
		expect([did(all, 'lit'), s.run.opened, beaten(fightContent, s.run)]).toEqual([1, expect.arrayContaining([MARK]), true]);
	});
	test('she\'s paid for it, the key\'s hanging in the cab, and she can get off with it', () => {
		const s = dead(), found = s.run.found.length;
		for (let i = 0; i < 60 * 30 && s.run.phase !== 'choose'; i++) s.step(STILL);
		for (let i = 0; i < fightContent.enemies[KIND]!.pays!.powers; i++) s.choose(s.run.offers[0]!);
		run(s, 1);
		expect([s.run.phase, s.run.found.length - found]).toEqual(['fight', fightContent.enemies[KIND]!.pays!.also.length]);
		expect(f(s).things.map((t) => t.kind)).toContain(LIES!);
		place(s, SPOT.x, SPOT.y);
		expect(s.near?.does).toBe('tool');
		expect(s.takeTool()).toBe(KEY);
		run(s, 3);
		// Nothing happens until she's back in with it.
		expect([f(s).rush, f(s).growth, s.run.tools.includes(KEY), burnt(s.run)]).toEqual([undefined, [], true, false]);
		place(s, ALIGHT.x, ALIGHT.y);
		expect(s.getOn()).toBe(true);
		run(s, 0.2);
		expect(f(s).room).toBe(OFF.to);
	});
	test('it\'s beaten from the moment it dies, and what it pays is owed until she\'s had it, once', () => {
		const s = dead(), powers = fightContent.enemies[KIND]!.pays!.powers, marks = () => s.run.opened.filter((id) => id === MARK).length, camp = () => JSON.parse(JSON.stringify(s.camp())) as { owed?: number };
		expect([marks(), camp().owed, f(s).over]).toEqual([1, powers, null]);
		const again = Shift.wake(fightContent, camp() as never, { kind: 'day', lines: LINES, lit: [stations[0]!, ID], tools: [BOOTS], tool: BOOTS, opened: [...s.run.opened] })!;
		expect([again.run.phase, again.run.more]).toEqual(['choose', powers]);
		while (again.run.phase === 'choose') again.choose(again.run.offers[0]!);
		expect(again.camp()!.owed).toBeUndefined();
		// It's the same if she stays to see it stop.
		for (let i = 0; i < 60 * 30 && s.run.phase !== 'choose'; i++) s.step(STILL);
		expect([marks(), camp().owed]).toEqual([1, powers]);
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		run(s, 1);
		expect([marks(), camp().owed, s.run.phase]).toEqual([1, undefined, 'fight']);
	});
	test('she\'s never behind the drum when she gets on, from wherever she was in the yard', () => {
		const s = aboard(), { top, bottom } = f(s), was = { ...f(s).player };
		for (let y = top; y <= bottom; y += 4) for (const way of [WAY, null] as const) for (const lane of RIDES.lanes) {
			goIn(s.content, s.run, ROOM, way, { ...was, y });
			drum(s).y = top + lane;
			// Its rim's 14 to a side, and hers is about 18 with the lantern out.
			expect(Math.abs(f(s).player.x - drum(s).x), `${way}, ${y}`).toBeGreaterThan(32);
		}
	});
	test('the drum\'s still on its blocks when she gets on again', () => {
		const s = aboard([BOOTS], [MARK]), drums = () => f(s).things.filter((t) => t.kind === RIDES.drum);
		expect(drums()).toHaveLength(1);
		expect(drums()[0]!.x).toBe(RIDES.rests);
		expect(did(run(s, 3), 'hurt')).toBe(0);
		expect(drums()).toHaveLength(1);
	});
	test('it\'s dead for good, and if she left the key it\'s still there', () => {
		const s = aboard([BOOTS], [MARK]);
		expect([f(s).boss, f(s).things.some((t) => t.kind === LIES)]).toEqual([null, true]);
		place(s, ALIGHT.x, ALIGHT.y);
		expect(s.near?.does).toBe('alight');
	});
});

test('someone who already had the key keeps it, still has it to fight, and finds no other', () => {
	const s = aboard([BOOTS, KEY]);
	expect([f(s).boss!.kind, s.run.tools]).toEqual([KIND, [BOOTS, KEY]]);
	const after = aboard([BOOTS, KEY], [ID, MARK]);
	expect(after.near?.does).not.toBe('tool');
	expect(f(after).things.map((t) => t.kind)).not.toContain(LIES!);
});
test('the arrows point her at it until she\'s been, and home once there\'s nothing left to do', () => {
	const at = (room: string, tools: string[], opened: string[]) => { const s = aboard(tools, opened); goIn(s.content, s.run, room, null); delete f(s).turning; delete f(s).rush; return { ways: signs(fightContent, s.run).map((o) => o.way), wanted: wanted({ content: s.content, run: s.run }), up: signs(fightContent, s.run).some((o) => fightContent.rooms[room]!.uses!.some((u) => u.does === 'up' && u.x === o.x)) }; };
	const way = (from: string, to: string) => Object.entries(PLACE.rooms[from]!).find(([, d]) => d.to === to)![0], [first, yard] = [PLACE.in, OFF.to];
	// On her way there.
	expect(at(first, [BOOTS], [])).toEqual({ ways: [way(first, yard)], wanted: true, up: false });
	expect(at(yard, [BOOTS], [])).toMatchObject({ ways: [way(yard, first)], wanted: true });
	// It's dead, and the key's still aboard.
	expect(at(first, [BOOTS], [MARK])).toMatchObject({ ways: [way(first, yard)], wanted: true });
	// She has it, and there's nothing on the train any more.
	expect(at(yard, [BOOTS, KEY], [MARK])).toMatchObject({ ways: [way(yard, first)], wanted: false });
	// That's everything.
	expect(at(yard, [BOOTS, KEY], [MARK, ID])).toMatchObject({ ways: [way(yard, first)], wanted: false });
	expect(at(first, [BOOTS, KEY], [MARK, ID])).toEqual({ ways: ['back'], wanted: false, up: true });
});
test.each(STAGES)('nobody can take what it has while it\'s alive, in stage %i either', (stage) => {
	const s = up(stage);
	idle(s);
	place(s, SPOT.x, SPOT.y);
	expect([s.near, s.takeTool(), s.run.tools]).toEqual([null, null, [BOOTS]]);
});
test('a power she picks on the way through it only comes once a trip, however often she goes back in', () => {
	const s = up(), picks = (s: Shift) => { it(s).health = FULL * IT.stages[1]!.from - 0.01; f(s).player.safe = 1e6; for (let i = 0; i < 1200 && f(s).boss!.doing !== 'rests' && s.run.phase === 'fight' || i < 5; i++) s.step(STILL); const { phase } = s.run; while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); return phase; };
	expect(picks(s)).toBe('choose');
	const saved = JSON.parse(JSON.stringify(s.camp())), again = Shift.wake(fightContent, saved, { kind: 'day', lines: LINES, lit: [stations[0]!, ID], tools: [BOOTS], tool: BOOTS, opened: [] })!;
	expect(again.run.powers).toEqual(s.run.powers);
	goIn(again.content, again.run, ROOM, WAY);
	f(again).player.safe = 1e6;
	for (let i = 0; i < 600 && !body(f(again)); i++) again.step(STILL);
	expect(picks(again)).toBe('fight');
	expect(f(again).boss!.stage).toBe(1);
});
test('a save in the middle of it goes on from the station, with it still to beat', () => {
	const s = up(1), saved = JSON.parse(JSON.stringify(s.camp()));
	const again = Shift.wake(fightContent, saved, { kind: 'day', lines: LINES, lit: [stations[0]!, ID], tools: [BOOTS], tool: BOOTS, opened: [] });
	expect(again === null || !again.run.opened.includes(MARK)).toBe(true);
});

describe('the check catches', () => {
	const say = (change: (c: FightContent, its: typeof IT) => void) => { const c = structuredClone(fightContent) as FightContent; change(c, c.enemies[KIND]!.behavior as typeof IT); return [...checkFight(c, REAL), ...checkBeyond(c, [...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)))].join('\n'); };
	test('nothing wrong with it as it is', () => expect(say(() => {})).toBe(''));
	test.each<[string, Parameters<typeof say>[0], string]>([
		['a drum that isn\'t anything', (_, its) => { its.rides!.drum = 'nothing-like-it'; }, 'nothing-like-it'],
		['a drum that doesn\'t roll', (c) => { delete (c.things[RIDES.drum] as { rolls?: object }).rolls; }, 'doesn\'t roll'],
		['a stage that never shoves it back', (_, its) => { delete its.stages[1]!.shoves; }, 'stage 2: it never shoves'],
		['a shove nobody could get out of the way of', (_, its) => { its.stages[2]!.shoves!.warns = 0.4; }, 'needs a longer warning'],
		['a drum she couldn\'t get behind', (_, its) => { its.rides!.rests = 40; }, 'behind it'],
		['a shove from something that isn\'t a train', (c) => { const [, boss] = Object.entries(c.enemies).find(([id, e]) => id !== KIND && e.behavior.do === 'boss')!; (boss.behavior as typeof IT).stages[0]!.shoves = { warns: 2, speed: 100 }; }, 'has anything to shove'],
		['a stage that never brakes', (_, its) => { its.stages[1]!.turns = its.stages[1]!.turns.map((t) => t.filter((part) => part.do !== 'brakes')); }, 'stage 2 never brakes'],
		['brakes on something that isn\'t a train', (_, its) => { delete its.rides; }, 'only a boss that "rides" a train'],
		['brakes nobody could stop for', (_, its) => { for (const part of its.stages[0]!.turns.flat()) if (part.do === 'brakes') part.warns = 0.3; }, 'needs a longer warning'],
		['growth that jumps on and isn\'t anything', (_, its) => { for (const part of its.stages.flatMap((stage) => stage.turns.flat())) if (part.do === 'boards') part.kinds = ['nobody']; }, 'nobody'],
		['a train that\'s only one from this side', (c) => { delete c.beyond[ID]!.rooms[OFF.to]!.right!.train; }, 'to be one from both sides'],
		['nowhere to get off', (c) => { c.rooms[ROOM]!.uses = c.rooms[ROOM]!.uses!.filter((u) => u.does !== 'alight'); }, 'somewhere to get on and off']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
	test('a piece of it that hasn\'t been drawn', () => {
		const theme = DECK.theme!, its = art.places[theme]!, drum = art.things[RIDES.drum]!, wrong = (places: object, things: object = {}) => checkGrowth({ ...art, places: { ...art.places, [theme]: { ...its, ...places } }, things: { ...art.things, ...things } } as typeof art, fightContent, {}).join('\n');
		expect(wrong({})).toBe('');
		expect(wrong({ 'brake-lamp-on': undefined })).toContain('[brake-lamp-on]: it\'s part of the boss');
		expect(wrong({ body: { ...its.body!, notes: {} } })).toContain('needs a "root" note');
		expect(wrong({ glass: { ...its.glass!, notes: {} } })).toContain('needs an "eyes" note');
		expect(wrong({}, { [RIDES.drum]: { ...drum, notes: { ...drum.notes, turns: undefined } } })).toContain('needs a "turns" note');
	});
});
