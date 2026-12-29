import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { arenasIn, getOffAt, withArenas } from '../src/play/trial.ts';
import { Course, rider } from '../src/rules/arena.ts';
import type { ArenaPart, FightContent, Room } from '../src/rules/content.ts';
import { STEP } from '../src/rules/fight.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { ArenaHere, Growth } from '../src/rules/state.ts';
import { TILT } from '../src/rules/surroundings.ts';
import { did, f, LINES, put, RIVET, run, start, stations, STILL } from './rules.ts';

// What the stations with a fight of their own do. They're only behind ?test for now.

type Part<K extends ArenaPart['do']> = Extract<ArenaPart, { do: K }>;
const shown = withArenas(fightContent), apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const CRAWLER = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'chase' && !fightContent.enemies[id]!.hidden)!;
/** The room that does one of these things, off a train at it, with nothing coming up. */
function at<K extends ArenaPart['do']>(kind: K, content: FightContent = shown): { s: Shift; here: ArenaHere & { part: Part<K> }; room: Room } {
	const room = Object.values(content.rooms).find((r) => r.arena?.some((p) => p.do === kind))!, s = start(RIVET, { home: stations[0]!, lit: [stations[0]!], seed: 3 }, content);
	getOffAt(s, room.at!);
	for (const e of f(s).growth) Object.assign(e, { timer: 1e6, second: 1e6 });
	Object.assign(f(s), { nextWave: 1e6, coming: [] });
	return { s, here: f(s).arena.find((a) => a.part.do === kind) as ArenaHere & { part: Part<K> }, room };
}
const place = (s: Shift, x: number, y: number) => Object.assign(f(s).player, { x, y });

test('there are none in the real game, and a room of its own doesn\'t change any other station', () => {
	expect(arenasIn(fightContent)).toEqual([]);
	const own = Object.values(fightContent.rooms).filter((r) => r.arena);
	expect(own.length).toBeGreaterThan(0);
	expect(own.every((r) => r.hidden && r.kind === 'station')).toBe(true);
	for (const { at: station } of own) {
		const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!] });
		getOffAt(s, station!);
		expect(fightContent.rooms[f(s).room]!.at).toBeUndefined();
		expect(f(s).arena).toEqual([]);
	}
	expect(Object.values(shown.rooms).filter((r) => r.hidden)).toEqual(Object.values(fightContent.rooms).filter((r) => r.hidden && !r.arena));
});
test('getting off at one of them is getting off in the dark, with a power for each stop on the way', () => {
	for (const station of arenasIn(shown)) {
		const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!], lines: LINES }, shown), stops = stations.indexOf(station);
		getOffAt(s, station);
		expect(s.run.at.station).toBe(station);
		expect(f(s).kind).toBe('station');
		expect(shown.rooms[f(s).room]!.at).toBe(station);
		expect(Object.values(s.run.powers).reduce((a, b) => a + b, 0)).toBe(stops);
		expect(f(s).growth.filter((e) => e.nest).length).toBeGreaterThan(1);
	}
});

describe('a way round', () => {
	const c = Course.of([100, 90, 300, 150]);
	test('ends where it starts, and never jumps', () => {
		for (let far = 0; far < c.length; far += 5) expect(apart(c.at(far), c.at(far + 5))).toBeLessThan(5.01);
		expect(apart(c.at(0), c.at(c.length))).toBeLessThan(0.01);
		expect(c.wrap(-10)).toBeCloseTo(c.length - 10);
	});
	test('knows how far round the nearest bit of it is', () => {
		for (let far = 3; far < c.length; far += 17) { const n = c.near(c.at(far)); expect(n.off).toBeLessThan(0.01); expect(Math.abs(n.far - far)).toBeLessThan(0.1); }
		expect(c.near({ x: 200, y: 120 }).off).toBeCloseTo(30 * TILT);
	});
});

describe('something that goes round on rails', () => {
	/** How long until its middle is at the nearest bit of rail to somewhere. */
	const due = (here: ReturnType<typeof at<'circles'>>['here'], to: { x: number; y: number }) => { const c = Course.of(here.part.around); return c.wrap((c.near(to).far - here.at) * here.part.way) / here.part.speed; };
	/** The middle of the top straight. */
	const top = ({ part: { around: [l, t, r] } }: ReturnType<typeof at<'circles'>>['here']) => ({ x: (l + r) / 2, y: t });
	test('hits her once as it goes by, and only if she\'s on them', () => {
		const { s, here } = at('circles'), on = top(here);
		place(s, on.x, on.y);
		s.run.health = s.run.full;
		run(s, due(here, on) + 1);
		expect(s.run.health).toBe(s.run.full - 1);
		const clear = at('circles'), { part } = clear.here;
		clear.s.run.health = clear.s.run.full;
		place(clear.s, on.x, on.y + part.wide / TILT + 6);
		run(clear.s, Course.of(part.around).length / part.speed);
		expect(clear.s.run.health).toBe(clear.s.run.full);
	});
	test('and she\'s off them afterward, so it can\'t drag her along', () => {
		const { s, here } = at('circles'), on = top(here), c = Course.of(here.part.around);
		place(s, on.x, on.y);
		run(s, due(here, on) + 0.6);
		expect(c.near(f(s).player).off).toBeGreaterThan(here.part.wide / 2);
	});
	test('it rings two seconds before it gets to her', () => {
		const { s, here } = at('circles'), on = top(here), before = due(here, on) - here.part.warns;
		expect(here.part.warns).toBeGreaterThanOrEqual(2);
		place(s, on.x, on.y);
		// It rings coming out of each end as well, so those don't count.
		run(s, before - 0.1);
		expect(here.told).toBe(false);
		expect(did(run(s, 0.3), 'gong')).toBe(1);
		expect(here.told).toBe(true);
	});
	const fling = (more: Partial<Growth> = {}, away = false) => {
		const { s, here } = at('circles'), { part } = here, [l, t, r, b] = part.around, nest = f(s).growth.find((e) => e.nest && e.x < l)!;
		if (away) f(s).growth = f(s).growth.filter((e) => e.nest && e.x > r);
		const spot = away ? { x: (l + r) / 2, y: t - 3 } : { x: l - 3, y: (t + b) / 2 }, e = put(s, CRAWLER, spot.x, spot.y, more), full = nest.health;
		place(s, (l + r) / 2, (t + b) / 2);
		// Moving, so she doesn't shoot.
		const happened = run(s, due(here, spot) + 0.9, (at) => ({ ...STILL, x: Math.sin(at * 20) }));
		return { s, e, nest, lost: full - nest.health, happened, part };
	};
	test('it throws growth into a nest that\'s near, and that hurts the nest', () => {
		const { e, lost, happened, part } = fling();
		expect(did(happened, 'slam')).toBe(1);
		expect(lost).toBeCloseTo(part.harm);
		expect(e.health).toBeCloseTo(50 - part.damage);
	});
	test('one of a swarm does less', () => {
		const small = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.counts && !fightContent.enemies[id]!.hidden && fightContent.enemies[id]!.behavior.do === 'chase');
		if (small) { const { s, here } = at('circles'), nest = f(s).growth.find((e) => e.nest)!, full = nest.health; put(s, small, nest.x + 3, nest.y, { flung: { damage: 1, harm: here.part.harm * fightContent.enemies[small]!.counts! } }); run(s, STEP * 2, { ...STILL, x: 1 }); expect(full - nest.health).toBeCloseTo(here.part.harm * fightContent.enemies[small]!.counts!); }
	});
	test('with no nest that way it goes flying, and lands clear of the rails', () => {
		const { e, happened, part } = fling({}, true);
		expect(did(happened, 'slam')).toBe(1);
		expect(e.health).toBeCloseTo(50 - part.damage);
		expect(Course.of(part.around).near(e).off).toBeGreaterThan(part.wide / 2);
	});
	test('growth is slow getting over the rails', () => {
		const across = (gone: boolean) => { const { s, here } = at('circles'), [l, t, r, b] = here.part.around; f(s).growth = []; if (gone) f(s).arena = []; else here.at = Course.of(here.part.around).length / 4; const e = put(s, CRAWLER, l, (t + b) / 2, { stun: 0 }); place(s, (l + r) / 2, (t + b) / 2); run(s, 0.4, (n) => ({ ...STILL, x: Math.sin(n * 20) })); return e.x - l; };
		expect(across(false)).toBeLessThan(across(true) * 0.7);
	});
	test('it\'s always somewhere on its way round', () => {
		const { s, here } = at('circles'), c = Course.of(here.part.around);
		for (let i = 0; i < 40; i++) { run(s, 0.1); expect(c.near(rider(here)).off).toBeLessThan(here.part.wide / 2); }
	});
});

describe('what\'s wrong with a file', () => {
	const real = REAL, [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.arena?.[0]!.do === 'circles')!, check = (more: Partial<Room>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, ...more } } }, real), part = room.arena![0] as Part<'circles'>;
	test('nothing, as they are', () => expect(checkFight(shown, real)).toEqual([]));
	test.each<[string, Partial<Room>, string]>([
		['it runs off the floor', { arena: [{ ...part, around: [part.around[0], 10, part.around[2], part.around[3]] }] }, 'runs off the floor'],
		['its corners are the wrong way round', { arena: [{ ...part, around: [300, 90, 100, 150] }] }, 'in that order'],
		['she\'d start on it', { start: { x: 260, y: part.around[1] } }, 'where she starts is in the way'],
		['a nest is on it', { nests: { ...room.nests!, at: [{ x: part.around[0], y: 120 }, room.nests!.at![1]!] } }, 'a nest is in the way'],
		['it\'s not a station', { kind: 'stop' }, 'only a dark station']
	])('%s', (_, more, says) => expect(check(more).join('\n')).toContain(says));
	test('a shape that\'s wrong', () => expect(check({ arena: [{ ...part, way: 2 } as never] }).join('\n')).toContain('1 or -1'));
});
