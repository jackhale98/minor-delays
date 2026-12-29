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
import { did, f, LINES, put, RIVET, run, start, stations, STILL, thing } from './rules.ts';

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

describe('a belt in the floor', () => {
	const middle = ({ part: { box: [l, t, r, b] } }: { part: Part<'carries'> }) => ({ x: (l + r) / 2, y: (t + b) / 2 });
	/** Off a belt, but as far along as it. */
	const beside = ({ s, here }: ReturnType<typeof at<'carries'>>) => { const { x } = middle(here), y = [...Array(200).keys()].map((n) => n / 2 + f(s).top + 4).find((y) => f(s).arena.every(({ part }) => part.do !== 'carries' || y < part.box[1] || y > part.box[3]))!; return { x, y }; };
	/** With nothing else about, but a nest a long way off, so it isn't over. */
	const alone = () => { const all = at('carries'); for (const e of f(all.s).growth) Object.assign(e, { x: 20, y: f(all.s).top + 4, health: 1e6 }); all.s.run.health = all.s.run.full; return all; };
	test('there\'s one each way', () => expect(at('carries').room.arena!.map((p) => p.do === 'carries' && p.way).sort()).toEqual([-1, 1]));
	test('carries her along at its own speed, and lets her stand still', () => {
		const all = alone(), { s, here } = all, { part } = here, on = middle(here);
		place(s, on.x, on.y);
		f(s).player.still = 0;
		run(s, 1);
		expect(f(s).player.x - on.x).toBeCloseTo(part.speed * part.way, 0);
		expect(f(s).player.still).toBeCloseTo(1, 1);
	});
	test('so she can fire all the way along it', () => {
		const { s, here } = alone(), on = middle(here);
		place(s, on.x, on.y);
		put(s, CRAWLER, on.x + 60, f(s).bottom - 2, { health: 1e4 });
		expect(did(run(s, 2), 'shoot')).toBeGreaterThan(1);
	});
	test('she can always walk off it, against it too', () => {
		const { s, here } = alone(), on = middle(here);
		place(s, on.x, on.y);
		run(s, 1, { ...STILL, x: -here.part.way });
		expect((f(s).player.x - on.x) * here.part.way).toBeLessThan(-20);
	});
	test('growth goes along with it, and can\'t find its feet for a moment off the end', () => {
		const { s, here } = alone(), { part } = here, end = part.way > 0 ? part.box[2] : part.box[0], e = put(s, CRAWLER, end - part.way * part.speed * 0.5, middle(here).y, { stun: 0.6 });
		place(s, middle(here).x, middle(here).y);
		run(s, 0.55);
		expect((e.x - end) * part.way).toBeGreaterThan(-0.01);
		expect(e.stun).toBeGreaterThan(part.trips - 0.2);
	});
	test('it leaves nests, and whatever\'s beside it, where they are', () => {
		const all = alone(), { s, here } = all, off = beside(all), nest = f(s).growth.find((e) => e.nest)!, e = put(s, CRAWLER, off.x, off.y, { stun: 1e6 });
		Object.assign(nest, middle(here));
		run(s, 1);
		expect([nest.x, e.x]).toEqual([middle(here).x, off.x]);
	});
	test('bait, hearts and a trail go with it', () => {
		const { s, here } = alone(), on = middle(here), { part } = here;
		place(s, 30, f(s).bottom - 2);
		f(s).bait = { ...on, left: 9 };
		f(s).hearts = [{ ...on, left: 9 }];
		f(s).player.trail = [{ ...on }];
		run(s, 0.5);
		for (const o of [f(s).bait!, f(s).hearts[0]!]) expect(Math.abs((o.x - on.x) * part.way - part.speed / 2)).toBeLessThan(2);
	});
	test('it ends well before the wall', () => { for (const p of at('carries').room.arena!) if (p.do === 'carries') { expect(p.box[0]).toBeGreaterThanOrEqual(40); expect(at('carries').room.width - p.box[2]).toBeGreaterThanOrEqual(40); } });
});

describe('growth that runs laps', () => {
	/** Nothing but nests that can't be hurt, and her well off the track. */
	const alone = () => { const all = at('laps'), { s, here } = all, [l, t, r, b] = here.part.around; for (const e of f(s).growth) Object.assign(e, { health: 1e6 }); f(s).growth = f(s).growth.filter((e) => e.nest).slice(0, 1); Object.assign(f(s).growth[0]!, { x: 20, y: f(s).top + 4 }); place(s, (l + r) / 2, (t + b) / 2); here.at = 1e6; s.run.health = s.run.full; return { ...all, c: Course.of(here.part.around) }; };
	/** One that's already running, so far round. */
	const runner = ({ s, c }: ReturnType<typeof alone>, far: number, more: Partial<Growth> = {}) => { const { x, y } = c.at(far); return put(s, CRAWLER, x, y, { stun: 0, lap: { far, health: more.health ?? 50, ran: 5 }, ...more }); };
	/** Moving on the spot, so she doesn't shoot. */
	const busy = (t: number) => ({ ...STILL, x: Math.sin(t * 20) });
	test('it goes round and round, whichever way it\'s meant to, and doesn\'t come at her', () => {
		const all = alone(), { s, here, c } = all, e = runner(all, 40);
		let gone = 0, was = 40;
		run(s, c.length / here.part.speed * 1.2, (t) => { const { far, off } = c.near(e), by = c.wrap((far - was) * here.part.way); gone += by > c.length / 2 ? by - c.length : by; was = far; expect(off).toBeLessThan(here.part.wide / 2 + 3); return busy(t); });
		expect(gone).toBeGreaterThan(c.length * 0.9);
		expect(s.run.health).toBe(s.run.full);
	});
	test('growth that\'s just come up goes to the track', () => {
		const all = alone(), { s, here, c } = all, [l, t, , b] = here.part.around, e = put(s, CRAWLER, l + 90, (t + b) / 2, { stun: 0 });
		run(s, 2, busy);
		expect(c.near(e).off).toBeLessThan(here.part.wide / 2 + 3);
	});
	test('one that\'s down trips the ones behind it, and they\'re all hurt', () => {
		const all = alone(), { s, here } = all, { part } = here, pack = [90, 74, 58].map((far) => runner(all, part.way > 0 ? far : 200 - far, { health: 50 }));
		run(s, 0.1, busy);
		pack[0]!.health -= 1;
		const happened = run(s, 0.8, busy);
		expect(did(happened, 'slam')).toBe(3);
		expect(pack.map((e) => 50 - e.health)).toEqual([part.damage + 1, part.damage, part.damage]);
		expect(pack.every((e) => e.stun > 0 && e.down)).toBe(true);
	});
	test('and it gets up and runs again', () => {
		const all = alone(), { s, here } = all, e = runner(all, 60);
		run(s, 0.1, busy);
		e.health -= 1;
		run(s, 0.1, busy);
		expect(e.lap).toBeUndefined();
		run(s, here.part.down + 0.5, busy);
		expect(e.lap).toBeDefined();
		expect(e.down).toBe(false);
	});
	test('nothing trips it before it\'s got going again, or a heap would never clear', () => {
		const all = alone(), { s, here } = all, e = runner(all, 60, { lap: undefined });
		run(s, 0.2, busy);
		e.health -= 1;
		run(s, 0.1, busy);
		expect(e.lap).toBeDefined();
		expect(e.health).toBe(49);
		expect(here.part.down).toBeGreaterThan(0.6);
	});
	const WET = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.wet)!;
	test.each(['water', 'bait'])('it goes over on %s in the way', (what) => {
		const all = alone(), { s, here, c } = all, there = c.at(100), e = runner(all, 100 - 40 * here.part.way);
		if (what === 'bait') f(s).bait = { ...there, left: 20 }; else thing(s, WET, there.x, there.y, 12);
		expect(did(run(s, 1, busy), 'slam')).toBeGreaterThan(0);
		expect(e.health).toBeLessThan(50);
	});
	test('it hits her if she\'s on the track, and she hears it about two seconds before', () => {
		const all = alone(), { s, here, c } = all, { part } = here, her = c.at(c.length * 0.1), e = runner(all, c.length * 0.1 - part.speed * 3 * part.way);
		place(s, her.x, her.y);
		let heard = 0, hurt = 0;
		// On the spot, but never still, so she isn't shooting at it.
		for (let t = 0; t < 5 && !hurt; t += STEP) { const h = run(s, STEP / 2, { ...STILL, x: Math.floor(t * 30) % 2 ? 0.5 : -0.5 }); if (!heard && did(h, 'drum')) heard = t; if (did(h, 'hurt')) hurt = t; }
		expect(e.health).toBe(50);
		expect(part.warns).toBeGreaterThanOrEqual(2);
		expect(hurt - heard).toBeGreaterThan(1.5);
		expect(hurt - heard).toBeLessThan(2.6);
	});
	test('now and then one leaves the track and comes for her, and then goes back', () => {
		const all = alone(), { s, here, c } = all, { part } = here, mid = (part.around[0] + part.around[2]) / 2, e = runner(all, c.near({ x: mid, y: part.around[1] }).far, { health: 1e4, full: 1e4 });
		here.at = 0;
		run(s, 0.1, busy);
		expect(e.loose).toBeGreaterThan(0);
		expect(e.lap).toBeUndefined();
		expect(here.at).toBeGreaterThan(part.peels - 0.2);
		here.at = 1e6;
		s.run.health = 1e6;
		const was = apart(e, f(s).player);
		run(s, 0.7, busy);
		expect(apart(e, f(s).player)).toBeLessThan(was);
		run(s, part.loose + 3, busy);
		expect(e.lap).toBeDefined();
	});
	test('no other station\'s growth does', () => { const { s } = at('carries'), e = put(s, CRAWLER, 200, 120, { stun: 0 }); run(s, 0.5, busy); expect(e.lap).toBeUndefined(); });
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
	const [there, other] = Object.entries(fightContent.rooms).find(([, r]) => r.arena?.some((p) => p.do === 'carries'))!, belt = other.arena!.find((p) => p.do === 'carries') as Part<'carries'>, checkBelt = (more: Partial<Room>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [there]: { ...other, ...more } } }, real), SOLID = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.solid)!;
	test.each<[string, Partial<Room>, string]>([
		['a belt that runs into the wall', { arena: [{ ...belt, box: [10, belt.box[1], belt.box[2], belt.box[3]] }] }, 'past each end'],
		['a nest on a belt', { nests: { ...other.nests!, at: other.nests!.at!.map(() => ({ x: belt.box[0] + 40, y: belt.box[1] + 9 })) } }, 'a nest is on its belt'],
		['something solid on a belt', { things: [{ thing: SOLID, x: belt.box[0] + 90, y: belt.box[1] + 9 }] }, 'in the way of its belt']
	])('%s', (_, more, says) => expect(checkBelt(more).join('\n')).toContain(says));
	test('a shape that\'s wrong', () => expect(check({ arena: [{ ...part, way: 2 } as never] }).join('\n')).toContain('1 or -1'));
});
