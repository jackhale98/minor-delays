import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { type Hauls, left, placeIn, pulling } from '../../src/rules/parts/hauls.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { did, f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, at, hereOf, outAndBack, partOf, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const THING = 'street-barrier', HAULS: Hauls = { do: 'hauls', thing: THING, enemy: 'hauler', to: 0, pace: 10, inside: 2, again: 2 };
type Spot = Room['things'][number];
const barrier = (x: number, y: number): Spot => ({ thing: THING, x, y, box: [x - 20, y - 16, x + 20, y] });
/** Wherever in the room there's a bit of floor for it. If there's none, what she's brought home makes way, then the rest of the room, and then a shallow one gets deeper. */
const fits = (room: Room): { part: Hauls; more: Pick<Room, 'things' | 'top'> } => {
	for (const [things, top] of [[room.things, room.top], [room.things.filter((t) => !t.has), room.top], [[], room.top], [[], room.top - 30]] as const) for (let y = top + 44; y < room.bottom - 26; y += 2) for (let x = room.width - 130; x >= 70; x -= 20) {
			if (room.doors?.some((door) => Math.abs(door - x) < 50)) continue;
		const all = [...things.filter((t) => t.thing !== THING), barrier(x, y)], part = { ...HAULS, to: x + 40 };
		if (!wrong(fightContent, part, { ...room, things: all, top }).length) return { part, more: { things: all, top } };
	}
	throw new Error(`There's nowhere for it in ${JSON.stringify(room)}`);
};
everywhere((room) => fits(room).part, (room) => fits(room).more);

describe('a coach that\'s hauled across the street', () => {
	/** With no barrels and nothing else about, and one nest that won't stop her. */
	const alone = () => {
		const { s, here } = at('hauls');
		Object.assign(f(s), { growth: [], does: [here] });
		put(s, 'nest', 30, f(s).bottom - 6, { health: 1e6, nest: true, timer: 1e6, second: 1e6 });
		s.run.health = s.run.full = 1e3;
		// Back up the stairs, where nobody's in anybody's way.
		place(s, 40, 170);
		run(s, 1 / 60);
		const t = f(s).things.find((t) => t.kind === here.part.thing)!;
		return { s, here, t, team: () => f(s).growth.filter((e) => here.now.team.includes(e.id)) };
	};
	/** Only on her feet, so she isn't firing at them. */
	const paces = (t: number) => ({ x: 0, y: Math.sin(t * 9) / 2 });

	test('the two in the yoke pull it along, and its wall goes with it', () => {
		const { s, here, t, team } = alone(), { x } = t, box = [...t.box!], was = [...fightContent.rooms.causeway!.things.find((o) => o.thing === 'old-coach')!.box!];
		expect([team().length, pulling(sim(s), here).length]).toEqual([2, 2]);
		run(s, 5, paces);
		expect(t.x - x).toBeCloseTo(here.part.pace * 5, 0);
		expect(t.box!.map((n, i) => n - box[i]!)).toEqual([t.x - x, 0, t.x - x, 0].map((n) => expect.closeTo(n, 5)));
		for (const [i, e] of team().entries()) expect(Math.hypot(e.x - placeIn(t, i).x, e.y - placeIn(t, i).y)).toBeLessThan(2);
		// The room's own file is where it always was.
		expect(fightContent.rooms.causeway!.things.find((o) => o.thing === 'old-coach')!.box).toEqual(was);
	});
	test('one alone goes half as fast, and with nobody in it, it stops until two more have walked in', () => {
		const { s, here, t, team } = alone();
		team()[0]!.health = 0.1;
		Object.assign(team()[0]!, { rust: 1, rusting: 1 });
		run(s, 1.5, paces);
		const { x } = t;
		run(s, 2, paces);
		expect(t.x - x).toBeCloseTo(here.part.pace, 0);
		for (const e of team()) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		run(s, 1, paces);
		const at = t.x;
		run(s, here.part.again - 1.5, paces);
		expect([t.x, team().length]).toEqual([at, 0]);
		run(s, 2, paces);
		expect(team()).toHaveLength(2);
		expect(team().every((e) => e.x > t.box![2])).toBe(true);
		run(s, 9, paces);
		expect(t.x).toBeGreaterThan(at + 5);
	});
	test('one that\'s knocked out of it gets back in', () => { const { s, here, team } = alone(); Object.assign(team()[0]!, { y: 200, stun: 0.5 }); run(s, 0.2, paces); expect(pulling(sim(s), here)).toHaveLength(1); run(s, 4, paces); expect(pulling(sim(s), here)).toHaveLength(2); });
	test('nothing she fires goes through it, and nor does anything that\'s spat', () => {
		const { s, t } = alone(), e = put(s, 'crawler', t.x, t.box![1] - 14, { health: 50, stun: 1e6 }), { health } = s.run;
		place(s, t.x, t.box![3] + 14);
		f(s).player.safe = 0;
		f(s).spits.push({ x: t.x, y: t.box![1] - 10, vx: 0, vy: 90, left: 5, by: 'nest' });
		run(s, 2);
		expect([e.health, s.run.health]).toEqual([50, health]);
	});
	test('it never holds her, drags her or hurts her, wherever she stands', () => {
		for (const [dx, dy] of [[1, -8], [6, -14], [6, -4], [-20, -20], [10, 4]] as const) {
			const { s, t } = alone();
			place(s, t.box![2] + dx, t.box![3] + dy);
			const all = run(s, 4, (n) => ({ x: Math.sin(n * 9) / 4, y: 0 }));
			const p = f(s).player, inside = p.x > t.box![0] && p.x < t.box![2] && p.y > t.box![1] && p.y < t.box![3], from = { x: p.x, y: p.y };
			expect([inside, did(all, 'hurt')], `${dx}, ${dy}`).toEqual([false, 0]);
			const way = p.y > t.box![1] ? 1 : -1;
			run(s, 0.5, { ...STILL, y: way });
			expect((p.y - from.y) * way, `${dx}, ${dy}`).toBeGreaterThan(10);
		}
	});
	/** This many seconds from the end, with the two of them in the yoke. */
	const nearly = (seconds: number) => {
		const all = alone(), { here: { part, now }, t, s } = all, by = part.to - t.x - part.pace * seconds;
		t.x += by;
		for (const i of [0, 2]) t.box![i]! += by;
		for (const [i, e] of f(s).growth.filter((e) => now.team.includes(e.id)).entries()) Object.assign(e, placeIn(t, i));
		return all;
	};
	test('whoever\'s in there throws themselves at the doors, more and more often the nearer it gets, and never a long way off', () => {
		const thumps = (from: number) => { const { s, here: { part } } = nearly(from); return rang(run(s, 9, paces), part.sounds!.comes!); };
		const [far, some, more] = [thumps(60), thumps(38), thumps(10)];
		expect(far).toBe(0);
		expect(some).toBeGreaterThan(1);
		expect(more).toBeGreaterThan(some! * 2);
	});
	test('with nobody in the yoke it creaks to a stop, once, and it all goes quiet in there', () => {
		const { s, here, team } = nearly(12), { part, now } = here;
		run(s, 1, paces);
		for (const e of team()) e.health = 0;
		const all = run(s, part.again - 0.1, paces);
		expect([rang(all, part.sounds!.stops!), rang(all, part.sounds!.comes!)]).toEqual([1, 0]);
		expect(now.still).toBeGreaterThan(1);
	});
	test('she hears it\'s nearly there, the doors fly open, and then they come out of them one after another', () => {
		const { s, here, t } = nearly(5), { part, now } = here, told = run(s, 2, paces);
		expect([rang(told, part.sounds!.warns!), now.near, now.there]).toEqual([1, true, false]);
		const before = f(s).growth.length, all = run(s, 3.3, paces);
		expect([rang(all, part.sounds!.over!), now.there, f(s).growth.length - before, now.left, left(sim(s), here)]).toEqual([1, true, 0, part.inside, expect.closeTo(0, 1)]);
		const came: number[] = [];
		for (let was = f(s).growth.length, n = 0; n < 60 * 4; n++) {
			run(s, 1 / 60, paces);
			const { growth } = f(s);
			if (growth.length > was) { const e = growth.at(-1)!; came.push(n); expect([e.y > t.box![3], Math.abs(e.x - t.x) < 16]).toEqual([true, true]); }
			was = growth.length;
		}
		expect([came.length, now.left]).toEqual([part.inside, 0]);
		for (const [i, n] of came.slice(1).entries()) expect(n - came[i]!).toBeGreaterThan(15);
		const { x } = t;
		run(s, 3, paces);
		expect(t.x).toBe(x);
	});
	test('with everything stopped it stays put, and so does whoever\'s in it', () => {
		const { s, here, t } = nearly(0.5);
		run(s, 0.8, paces);
		f(s).froze = f(s).time + 5;
		const { left } = here.now, { x } = t;
		expect(left).toBeGreaterThan(0);
		const got = run(s, 4, paces);
		expect([did(got, 'spawn'), here.now.left, t.x]).toEqual([0, left, x]);
		run(s, 4, paces);
		expect(here.now.left).toBeLessThan(left);
	});
	test('nobody more comes out of it once the lights are on', () => { const { s, here } = nearly(0.5); run(s, 0.8, paces); light(s); const all = f(s).growth.length; run(s, 3); expect([here.now.there, f(s).growth.length]).toEqual([true, all]); });
	test('bots stand clear of the doors when they\'re about to open', () => { const { s, t } = nearly(2); put(s, 'nest', t.x, 198, { nest: true, timer: 1e6, second: 1e6 }); run(s, 0.1, paces); place(s, t.x + 5, t.box![3] + 14); const [to] = helps(sim(s)); expect(to!.x - t.x).toBeGreaterThan(30); });
	test('it has nothing to warn her of, and bots know to keep behind it', () => {
		const { s, t } = alone();
		put(s, 'nest', t.x, 198, { nest: true, timer: 1e6, second: 1e6 });
		place(s, t.x, t.box![1] - 14);
		expect(soon(sim(s), f(s).player)).toEqual([]);
		const [to] = helps(sim(s));
		expect(to!.y).toBeGreaterThan(t.box![3]);
		expect([to!.x > t.box![0], to!.x < t.box![2]]).toEqual([true, true]);
		place(s, to!.x, to!.y);
		expect(helps(sim(s))).toEqual([]);
	});
	test('with the lights on, it got there a while ago', () => {
		const s = arrive('place-north'), here = hereOf(s, 'hauls');
		light(s);
		const t = f(s).things.find((t) => t.kind === here.part.thing)!, { x } = t;
		run(s, 3);
		expect(t.x).toBe(x);
		s.goDown();
		const again = f(s);
		expect(again).toBeDefined();
	});
});

describe('out on Causeway Street', () => {
	const room = fightContent.rooms[fightContent.beyond['place-north']!.in]!, part = partOf(room, 'hauls'), coach = room.things.find((t) => t.thing === part.thing)!;
	test('she comes up behind it, with the first nest in sight and in reach from there', () => {
		// With something heavy she has to go to them, wherever it is.
		const { x, y } = room.start!, [first] = room.nests!.at!, reach = Math.min(...Object.values(fightContent.weapons).filter((w) => !w.lands).flatMap((w) => (w.standing ?? []).flatMap((p) => ('range' in p ? [p.range as number] : []))));
		expect(reach).toBeLessThan(Infinity);
		expect([x > coach.box![0], x < coach.box![2], y > coach.box![3]]).toEqual([true, true, true]);
		expect(first!.x).toBeLessThan(310);
		expect(first!.x - coach.box![2]).toBeLessThan(reach / 2);
	});
	test('every nest is ahead of it for a while, so running on means going without it', () => {
		const [first, ...rest] = room.nests!.at!;
		expect(first!.x).toBeGreaterThan(coach.box![2]);
		for (const [i, nest] of rest.entries()) expect(nest.x - room.nests!.at![i]!.x).toBeGreaterThan(100);
	});
	test('it goes past every nest there is, on the side they\'re on', () => {
		const far = part.to - coach.x;
		for (const nest of room.nests!.at!) expect([nest.y > coach.box![3], nest.x > coach.box![0], nest.x < coach.box![2] + far]).toEqual([true, true, true]);
	});
	test('barrels go by either end of it before she\'s taken a step, and none gets to her', () => {
		const s = arrive('place-north'), here = hereOf(s, 'tumbles'), { health } = s.run;
		for (const e of f(s).growth) Object.assign(e, { timer: 1e6, second: 1e6 });
		const all = run(s, 4);
		expect(rang(all, here.part.sounds!.over!)).toBeGreaterThan(0);
		expect(s.run.health).toBe(health);
	});
});

describe('one that\'s in the wrong place', () => {
	const causeway = fightContent.rooms.causeway!, part = partOf(causeway, 'hauls');
	const why = (more: Partial<Hauls>, room: Partial<Room> = {}) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, causeway: { ...causeway, ...room, does: [{ ...part, ...more }] } } }, REAL).join('\n');
	test('goes the wrong way, or off the end', () => { expect(why({ to: 120 })).toMatch(/hauled to the right/); expect(why({ to: causeway.width - 60 })).toMatch(/no floor past one end/); });
	test('has something in its way', () => { expect(why({}, { nests: { ...causeway.nests!, at: [{ x: 345, y: 130 }] } })).toMatch(/is in the way of its/); expect(why({}, { things: [...causeway.things, { thing: 'street-barrier', x: 400, y: 134, box: [380, 118, 420, 134] }] })).toMatch(/street-barrier is in the way/); });
	test('is nothing the room has, or has nobody to haul it', () => { expect(why({ thing: 'bumper' })).toMatch(/one of the room's things, with a box/); expect(why({ enemy: 'horse' })).toMatch(/horse/); });
	test('is out on the line', () => expect(wrong(fightContent, part, null).join()).toMatch(/goes in a room/));
});

test('the same two take it up again when she\'s been out and come back, however often', () => {
	const { s } = at('hauls');
	s.run.health = s.run.full = 1e6;
	run(s, 1);
	for (let i = 0; i < 5; i++) {
		const { part, now } = hereOf(outAndBack(s), 'hauls');
		f(s).player.fire = 1e6;
		run(s, 2);
		const them = f(s).growth.filter((e) => e.kind === part.enemy);
		expect(them.map((e) => e.id).sort()).toEqual([...now.team].sort());
		expect(them.length).toBe(2);
	}
});
