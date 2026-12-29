import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { arenasIn, getOffAt, withArenas } from '../src/play/trial.ts';
import { Course, rider } from '../src/rules/arena.ts';
import type { ArenaPart, FightContent, Room } from '../src/rules/content.ts';
import { STEP } from '../src/rules/fight.ts';
import { Shift } from '../src/rules/shift.ts';
import type { ArenaHere, Growth } from '../src/rules/state.ts';
import { TILT } from '../src/rules/surroundings.ts';
import { trackOf } from '../src/rules/track.ts';
import { did, f, light, LINES, put, RIVET, run, start, stations, STILL, thing } from './rules.ts';

// What the stations with a fight of their own do. They're only behind ?test for now.

type Part<K extends ArenaPart['do']> = Extract<ArenaPart, { do: K }>;
const shown = withArenas(fightContent), apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const CRAWLER = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'chase' && !fightContent.enemies[id]!.hidden)!;
/** Off a train at a dark station, and up or along to where its nests are, if that's somewhere else. */
function arrive(station: string, content: FightContent = shown, from: Partial<Parameters<typeof start>[1]> = {}): Shift {
	const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!], seed: 3, ...from }, content);
	getOffAt(s, station);
	return goOn(s);
}
/** By the only way on from a quiet platform, and through it. */
function goOn(s: Shift): Shift { if (!f(s).nests) { const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!; place(s, x, y + 16); s.goDown(); } return s; }
/** The room that does one of these things, off a train at it, with nothing coming up. */
function at<K extends ArenaPart['do']>(kind: K, content: FightContent = shown): { s: Shift; here: ArenaHere & { part: Part<K> }; room: Room } {
	const does = (r: Room) => !!r.arena?.some((p) => p.do === kind), own = Object.entries(content.beyond).find(([, b]) => does(content.rooms[b.in]!))?.[0], s = arrive(own ?? Object.values(content.rooms).find(does)!.at!, content), room = content.rooms[f(s).room]!;
	for (const e of f(s).growth) Object.assign(e, { timer: 1e6, second: 1e6 });
	Object.assign(f(s), { nextWave: 1e6, coming: [] });
	return { s, here: f(s).arena.find((a) => a.part.do === kind) as ArenaHere & { part: Part<K> }, room };
}
const place = (s: Shift, x: number, y: number) => Object.assign(f(s).player, { x, y });

test('there are none in the real game, and those stations are like any other', () => {
	expect(arenasIn(fightContent)).toEqual([]);
	const own = Object.entries(fightContent.beyond).filter(([, b]) => b.lights);
	expect(own.length).toBeGreaterThan(0);
	for (const [station, place] of own) {
		expect(place.hidden).toBe(true);
		const s = start(RIVET, { home: stations[0]!, lit: [stations[0]!] });
		getOffAt(s, station);
		expect(f(s)).toMatchObject({ kind: 'station', arena: [], lights: null });
		expect(f(s).nests).toBeGreaterThan(0);
		light(s);
		expect(f(s).kind).toBe('stop');
		expect(f(s).things.map((t) => t.kind)).not.toContain(place.door);
		const { x, y } = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		Object.assign(f(s).player, { x, y: y + 12 });
		expect(s.near).toBeNull();
	}
});

describe('a station whose nests are in a room of their own', () => {
	const own = Object.keys(fightContent.beyond).filter((id) => fightContent.beyond[id]!.lights), HOME = stations[0]!;
	/** Burns them out, and stays in there. */
	const done = (s: Shift) => { light(s); return s; };
	/** By the way back out, and through it. */
	const goBack = (s: Shift) => { const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!; place(s, x, y); s.goUp(); return s; };
	test.each(own)('%s: she gets off somewhere dark and quiet, with one way to go and a power for each stop on the way', (station) => {
		const s = start(RIVET, { home: HOME, lit: [HOME] }, shown);
		getOffAt(s, station);
		expect(s.run.at.station).toBe(station);
		expect(f(s)).toMatchObject({ kind: 'station', nests: 0, growth: [], arena: [] });
		expect(f(s).dark).toBeGreaterThan(0.3);
		expect(Object.values(s.run.powers).reduce((a, b) => a + b, 0)).toBe(stations.indexOf(station));
		expect(f(s).things.map((t) => t.kind)).toContain(shown.beyond[station]!.door);
		// Standing about doesn't light it, and nothing in there hurts her.
		s.run.health = s.run.full;
		run(s, 20);
		expect([f(s).over, s.run.health, f(s).growth, s.camp()]).toEqual([null, s.run.full, [], null]);
		const { x, y } = shown.rooms[f(s).room]!.uses![0]!;
		place(s, x, y + 16);
		expect(s.near?.does).toBe('down');
		s.goDown();
		expect(f(s)).toMatchObject({ kind: 'beyond', room: shown.beyond[station]!.in, lights: 'off' });
		expect(f(s).nests).toBeGreaterThan(1);
	});
	test.each(own)('%s: lighting it in there is worth what it is on a platform', (station) => {
		const lit = (content: FightContent) => { const s = arrive(station, content); s.run.powers = {}; s.run.paid = 0; s.run.health = 1; for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); run(s, 1); return s; }, there = lit(shown), here = lit(fightContent);
		expect([there, here].map((s) => f(s).over)).toEqual(['lit', 'lit']);
		// It counts from the moment they come on.
		expect(there.camp()).toMatchObject({ at: { station }, cleared: [station] });
		for (const s of [there, here]) run(s, 3);
		const of = ({ run: { phase, lit, cleared, offers, health, paid, found, skips } }: Shift) => ({ phase, lit, cleared, offers: offers.length, health, paid, found: found.length, skips });
		expect(of(there)).toEqual(of(here));
		expect(there.run.lit).toContain(station);
	});
	test.each(own)('%s: with the lights on it\'s safe in there, and she can walk out to a train', (station) => {
		const s = arrive(station), { x, y } = f(s).player;
		light(s);
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'on', dark: 0, nests: 0, growth: [], over: null });
		expect(f(s).player).toMatchObject({ x, y });
		expect(s.camp()).toMatchObject({ at: { station }, cleared: [station] });
		s.run.health = s.run.full;
		// Whatever's still moving in there goes by without hurting her.
		for (const at of f(s).arena.flatMap(({ part }) => (part.do === 'circles' ? [{ x: f(s).width / 2, y: part.around[3] }] : []))) place(s, at.x, at.y);
		run(s, 40, { ...STILL, overhead: true });
		expect([f(s).growth.length, f(s).coming.length, s.run.health]).toEqual([0, 0, s.run.full]);
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'stop', dark: 0 });
		expect(s.near?.does).toBe('down');
		s.goDown();
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'on', nests: 0, growth: [] });
		expect(f(s).arena.every((a) => a.part.do !== 'circles' || !a.going)).toBe(true);
	});
	test.each(own)('%s: what there is to read and take home is in there, and not until the lights are on', (station) => {
		const s = arrive(station), { page } = trackOf(s.run).places[station]!.madeOf, keep = Object.values(shown.keeps).find((k) => k.at === station && !k.hidden), things = () => f(s).things.map((t) => t.kind);
		expect(things()).not.toContain(page);
		if (keep) expect(things()).not.toContain(keep.thing);
		for (const u of shown.rooms[f(s).room]!.uses!) if (u.does !== 'up') { place(s, u.x, u.y); expect(s.near?.does ?? 'up').toBe('up'); }
		done(s);
		expect(things()).toContain(page);
		if (keep) expect(things()).toContain(keep.thing);
		for (const does of ['read', ...(keep ? ['take'] : [])]) { const u = shown.rooms[f(s).room]!.uses!.find((u) => u.does === does)!; place(s, u.x, u.y); expect(s.near?.does).toBe(does); }
		goBack(s);
		expect(things()).not.toContain(page);
	});
	test.each(own)('%s: she can leave in the middle, and it\'s as she left it when she goes back', (station) => {
		const s = arrive(station), { nests } = f(s), [first, second] = f(s).growth.filter((e) => e.nest);
		Object.assign(first!, { health: 0.1, rust: 1, rusting: 1 });
		run(s, 0.5);
		second!.health = 7;
		s.run.health = 3;
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'station', nests: 0, growth: [], over: null });
		expect([s.run.health, s.camp(), s.near?.does]).toEqual([3, null, 'down']);
		run(s, 5);
		expect([f(s).over, s.run.lit.includes(station)]).toEqual([null, false]);
		goOn(s);
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'off', nests: nests - 1 });
		expect(f(s).growth.filter((e) => e.nest).map((e) => e.health)).toContain(7);
		done(s);
		expect(s.run.lit).toContain(station);
	});
	test.each(own)('%s: going down in there ends the shift, and nothing\'s lit', (station) => {
		const s = arrive(station);
		s.run.health = 1;
		const e = f(s).growth.find((e) => e.nest)!;
		put(s, CRAWLER, 200, 120, { stun: 0 });
		for (let i = 0; i < 60 * 60 && s.run.phase === 'fight' && !f(s).over; i++) { const c = f(s).growth.find((g) => !g.nest && g.stun <= 0); if (c) place(s, c.x, c.y); s.step(STILL); if (e.health < 1) e.health = 1; }
		run(s, 5);
		expect([s.run.phase, s.run.lit.includes(station)]).toEqual(['over', false]);
	});
	test.each(own)('%s: waking up there is waking on the lit platform, whichever of the two she was in', (station) => {
		const s = done(arrive(station));
		for (const camp of [s.camp()!, goBack(s).camp()!]) {
			const again = Shift.wake(shown, JSON.parse(JSON.stringify(camp)), { kind: 'day', lines: LINES, lit: [HOME, station] })!;
			expect(again.run.fight).toMatchObject({ kind: 'stop' });
			goOn(again);
			expect(f(again)).toMatchObject({ kind: 'beyond', lights: 'on', growth: [] });
		}
	});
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
	/** The middle of the rails across the room. The way back is behind the wall. */
	const front = ({ part: { around: [l, , r, b] } }: ReturnType<typeof at<'circles'>>['here']) => ({ x: (l + r) / 2, y: b });
	test('hits her once as it goes by, and only if she\'s on them', () => {
		const { s, here } = at('circles'), on = front(here);
		place(s, on.x, on.y);
		s.run.health = s.run.full;
		run(s, due(here, on) + 1);
		expect(s.run.health).toBe(s.run.full - 1);
		for (const side of [-1, 1]) {
			const clear = at('circles'), { part } = clear.here;
			clear.s.run.health = clear.s.run.full;
			place(clear.s, on.x, on.y + side * (part.wide / 2 / TILT + 6));
			run(clear.s, Course.of(part.around).length / part.speed);
			expect(clear.s.run.health).toBe(clear.s.run.full);
		}
	});
	test('and she\'s off them afterward, so it can\'t drag her along', () => {
		const { s, here } = at('circles'), on = front(here), c = Course.of(here.part.around);
		place(s, on.x, on.y);
		run(s, due(here, on) + 0.6);
		expect(c.near(f(s).player).off).toBeGreaterThan(here.part.wide / 2);
	});
	test('it rings two seconds before it gets to her', () => {
		const { s, here } = at('circles'), on = front(here), before = due(here, on) - here.part.warns;
		expect(here.part.warns).toBeGreaterThanOrEqual(2);
		place(s, on.x, on.y);
		// It rings coming out of each end as well, so those don't count.
		run(s, before - 0.1);
		expect(here.told).toBe(false);
		expect(did(run(s, 0.3), 'gong')).toBe(1);
		expect(here.told).toBe(true);
	});
	test('it\'s going straight for as long as any of it can be seen, and it\'s out of sight the rest of the way', () => {
		const { s, here } = at('circles'), { part } = here, c = Course.of(part.around);
		for (here.at = 0; here.at < c.length - 5; here.at += 5) { const on = rider(here), inside = on.x > -part.long / 2 && on.x < f(s).width + part.long / 2; if (inside) expect(Math.min(Math.abs(on.y - part.around[1]), Math.abs(on.y - part.around[3]))).toBeLessThan(3); }
	});
	/** Growth on the rails, and how far down them the next nest is. Without one, both nests are behind it. */
	const fling = (nest = true) => {
		const { s, here } = at('circles'), { part } = here, spot = { x: f(s).width / 2, y: part.around[3] }, [into, other] = f(s).growth.filter((e) => e.nest);
		f(s).growth = [Object.assign(into!, { x: spot.x - part.way * (nest ? 70 : -70), y: spot.y + 40 }), ...(nest ? [] : [Object.assign(other!, { x: spot.x + part.way * 90, y: spot.y - 40 })])];
		const e = put(s, CRAWLER, spot.x, spot.y - 2), full = into!.health;
		place(s, 40, f(s).bottom - 6);
		// Moving, so she doesn't shoot.
		const happened = run(s, due(here, spot) + 0.9, (at) => ({ ...STILL, x: Math.sin(at * 20) }));
		return { s, e, lost: full - into!.health, happened, part };
	};
	test('it throws growth on ahead into a nest that\'s near, and that hurts the nest', () => {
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
		const { e, lost, happened, part } = fling(false);
		expect([did(happened, 'slam'), lost]).toEqual([1, 0]);
		expect(e.health).toBeCloseTo(50 - part.damage);
		expect(Course.of(part.around).near(e).off).toBeGreaterThan(part.wide / 2);
	});
	/** Growth on the far side of the rails from her, so many seconds before it's due. How far it's come after a moment. */
	const crosses = (soon: number, near: number, side = -1) => {
		const { s, here } = at('circles'), c = Course.of(here.part.around), on = front(here), y = on.y + side * (here.part.wide / 2 / TILT + 4);
		f(s).growth = f(s).growth.filter((e) => e.nest);
		here.at = c.wrap(c.near(on).far - here.part.way * here.part.speed * soon);
		const e = put(s, CRAWLER, on.x, y, { stun: 0 });
		place(s, on.x, y - side * near);
		run(s, 0.4, (n) => ({ ...STILL, x: Math.sin(n * 20) }));
		return Math.abs(e.y - y);
	};
	test('growth waits at the rails for it, unless it\'s on her heels', () => {
		expect(crosses(1.5, 62)).toBeLessThan(1);
		expect(crosses(1.5, 34)).toBeGreaterThan(3);
		expect(crosses(5, 62)).toBeGreaterThan(3);
	});
	test('growth is slow getting over the rails', () => {
		const across = (gone: boolean) => { const { s, here } = at('circles'), on = front(here); f(s).growth = []; if (gone) f(s).arena = []; else here.at = 0; const e = put(s, CRAWLER, on.x, on.y, { stun: 0 }); place(s, on.x, on.y + 40); run(s, 0.4, (n) => ({ ...STILL, x: Math.sin(n * 20) })); return e.y - on.y; };
		expect(across(false)).toBeLessThan(across(true) * 0.7);
	});
	test('once the nests are gone it rolls to a stop, out of her way', () => {
		const { s, here: before } = at('circles');
		before.at = Course.of(before.part.around).length / 2;
		light(s);
		const { arena: [here], width } = f(s), was = rider(here as ArenaHere & { part: Part<'circles'> });
		run(s, 30);
		const on = rider(here as ArenaHere & { part: Part<'circles'> });
		expect(here!.going).toBe(0);
		expect(apart(was, on)).toBeGreaterThan(1);
		expect(on.y).toBeLessThan(f(s).top);
		expect(on.x > 0 && on.x < width).toBe(true);
	});
	test('it\'s always somewhere on its way round', () => {
		const { s, here } = at('circles'), c = Course.of(here.part.around);
		for (let i = 0; i < 40; i++) { run(s, 0.1); expect(c.near(rider(here)).off).toBeLessThan(here.part.wide); }
	});
});

describe('a belt in the floor', () => {
	const middle = ({ part: { box: [l, t, r, b] } }: { part: Part<'carries'> }) => ({ x: (l + r) / 2, y: (t + b) / 2 });
	/** Off a belt, but as far along as it. */
	const beside = ({ s, here }: ReturnType<typeof at<'carries'>>) => { const { x } = middle(here), y = [...Array(200).keys()].map((n) => n / 2 + f(s).top + 4).find((y) => f(s).arena.every(({ part }) => part.do !== 'carries' || y < part.box[1] || y > part.box[3]))!; return { x, y }; };
	/** With nothing else about, but a nest a long way off, so it isn't over. */
	const alone = () => { const all = at('carries'); for (const e of f(all.s).growth) Object.assign(e, { x: 20, y: f(all.s).top + 4, health: 1e6 }); all.s.run.health = all.s.run.full; return all; };
	test('it carries her all the way, whichever part of it she stands on, and nothing in the room stops her', () => {
		const { s } = at('carries');
		light(s);
		for (const { part } of f(s).arena) if (part.do === 'carries') for (let y = part.box[1] + 1; y < part.box[3]; y += 3) {
			const [l, , r] = part.box;
			place(s, part.way > 0 ? l + 2 : r - 2, y);
			run(s, (r - l) / part.speed + 0.5);
			expect(part.way > 0 ? f(s).player.x - r : l - f(s).player.x).toBeGreaterThan(-1);
		}
	});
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
		run(s, c.length / here.part.speed * 1.2 + (here.part.gate?.holds ?? 0), (t) => { const { far, off } = c.near(e), by = c.wrap((far - was) * here.part.way); gone += by > c.length / 2 ? by - c.length : by; was = far; expect(off).toBeLessThan(here.part.wide / 2 + 3); return busy(t); });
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
	/** A gate that's shut, the only nest somewhere else, and her out of the way. */
	const gated = () => { const all = alone(), gate = all.here.part.gate!, g = all.c.near(gate).far, before = (n: number) => all.c.wrap(g - n * all.here.part.way); return { ...all, gate, g, before }; };
	test('growth waits at the gate, it rings two seconds before it opens, and then they\'re all off', () => {
		const all = gated(), { s, here, c, gate, before } = all, pack = [70, 84, 98, 112].map((n) => runner(all, before(n)));
		let rang = 0, opened = 0;
		for (let t = 0; t < 12 && !opened; t += STEP) { const h = run(s, STEP / 2, busy); if (did(h, 'gong')) rang = t; if (did(h, 'latch')) opened = t; if (!opened) for (const e of pack) expect(c.wrap((c.near(gate).far - c.near(e).far) * here.part.way)).toBeLessThan(c.length / 2); }
		expect(pack.every((e) => e.lap?.held)).toBe(true);
		expect(opened - rang).toBeCloseTo(here.part.warns, 1);
		expect(here.part.warns).toBeGreaterThanOrEqual(2);
		run(s, 1.2, busy);
		// They're past it, and near enough together to trip each other.
		const past = pack.map((e) => c.wrap((c.near(e).far - c.near(gate).far) * here.part.way));
		expect(past.every((n) => n > 0 && n < c.length / 2)).toBe(true);
		expect(Math.max(...past) - Math.min(...past)).toBeLessThan(90);
		run(s, 1.5, busy);
		expect(here.gate).toBe(0);
	});
	test('being hit while it waits there doesn\'t trip it', () => {
		const all = gated(), { s, before } = all, e = runner(all, before(30));
		run(s, 1, busy);
		e.health -= 1;
		expect(did(run(s, 0.3, busy), 'slam')).toBe(0);
		expect([e.down, e.lap?.held]).toEqual([false, true]);
	});
	test('she can\'t stand in the gate, and she can walk round either end of it', () => {
		const { s, here, gate } = gated();
		for (const y of [gate.y - 2, gate.y + 2]) { place(s, gate.x, y); run(s, 0.1); expect(Math.abs(f(s).player.y - gate.y)).toBeGreaterThanOrEqual(7); }
		for (const side of [-1, 1]) { const x = gate.x + side * (here.part.wide / 2 + 8); expect(x > 8 && x < f(s).width - 8).toBe(true); place(s, x, gate.y - 20); run(s, 1, { ...STILL, y: 1 }); expect(f(s).player.y).toBeGreaterThan(gate.y + 20); }
	});
	/** One that goes over with a nest this far straight ahead of it, or behind it. */
	const tumbles = (off: number) => { const all = alone(), { s, here, c } = all, at = c.straight / 2, on = c.at(at), [nest] = f(s).growth, e = runner(all, at); Object.assign(nest!, { x: on.x + here.part.way * off, y: on.y - 4, health: 500 }); run(s, 0.1, busy); e.health -= 1; run(s, 0.6, busy); return { lost: 500 - nest!.health, e, part: here.part }; };
	test('one that goes over with a nest straight ahead goes on into it', () => {
		const { lost, e, part } = tumbles(70);
		expect(lost).toBeCloseTo(part.harm);
		expect(e.health).toBeCloseTo(49 - part.damage);
	});
	test('but not if it\'s behind it, or too far off', () => { for (const off of [-50, 130]) expect(tumbles(off).lost).toBe(0); });
	const WET = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.wet)!;
	test.each(['water', 'bait'])('it goes over on %s in the way', (what) => {
		const all = alone(), { s, here, c } = all, there = c.at(100), e = runner(all, 100 - 40 * here.part.way);
		if (what === 'bait') f(s).bait = { ...there, left: 20 }; else thing(s, WET, there.x, there.y, here.part.wide / 2);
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
	const real = REAL, [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.arena?.[0]!.do === 'circles')!, up = room.uses!.find((u) => u.does === 'up')!, check = (more: Partial<Room>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, ...more } } }, real), part = room.arena![0] as Part<'circles'>;
	test('nothing, as they are', () => expect(checkFight(shown, real)).toEqual([]));
	test.each<[string, Partial<Room>, string]>([
		['it runs off the floor', { arena: [{ ...part, around: [part.around[0], part.around[1], part.around[2], room.bottom - 2] }] }, 'runs off the floor'],
		['it turns where it can be seen', { arena: [{ ...part, around: [-20, part.around[1], part.around[2], part.around[3]] }] }, 'runs off the floor'],
		['its corners are the wrong way round', { arena: [{ ...part, around: [300, 90, 100, 150] }] }, 'in that order'],
		['she\'d start on it', { start: { x: up.x, y: part.around[3] } }, 'where she starts is in the way'],
		['a nest is on it', { nests: { ...room.nests!, at: [{ x: 200, y: part.around[3] }, room.nests!.at![1]!] } }, 'a nest is in the way'],
		['she could walk round into it, on a platform', { kind: 'station' }, 'runs off the floor']
	])('%s', (_, more, says) => expect(check(more).join('\n')).toContain(says));
	const [there, other] = Object.entries(fightContent.rooms).find(([, r]) => r.arena?.some((p) => p.do === 'carries'))!, belt = other.arena!.find((p) => p.do === 'carries') as Part<'carries'>, checkBelt = (more: Partial<Room>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [there]: { ...other, ...more } } }, real), SOLID = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.solid)!;
	test.each<[string, Partial<Room>, string]>([
		['a belt that runs into the wall', { arena: [{ ...belt, box: [10, belt.box[1], belt.box[2], belt.box[3]] }] }, 'past each end'],
		['a nest on a belt', { nests: { ...other.nests!, at: other.nests!.at!.map(() => ({ x: belt.box[0] + 40, y: belt.box[1] + 9 })) } }, 'a nest is on its belt'],
		['something solid on a belt', { things: [{ thing: SOLID, x: belt.box[0] + 90, y: belt.box[1] + 9 }] }, 'in the way of its belt'],
		['something solid near enough to a belt to stop her on it', { things: [{ thing: SOLID, x: belt.box[0] + 90, y: belt.box[3] + fightContent.things[SOLID]!.size + 3 }] }, 'in the way of its belt']
	])('%s', (_, more, says) => expect(checkBelt(more).join('\n')).toContain(says));
	const [far, oval] = Object.entries(fightContent.rooms).find(([, r]) => r.arena?.some((p) => p.do === 'laps' && p.gate))!, laps = oval.arena!.find((p) => p.do === 'laps') as Part<'laps'>;
	test.each<[string, Partial<Part<'laps'>['gate']>, string]>([
		['a gate that isn\'t across the track', { x: 300, y: 140 }, 'its gate has to stand'],
		['one where they\'d come at it from the side', { x: 300, y: laps.around[3] }, 'its gate has to stand'],
		['one that isn\'t drawn', { thing: 'nothing' }, 'no thing called "nothing"']
	])('%s', (_, more, says) => expect(checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [far]: { ...oval, arena: [{ ...laps, gate: { ...laps.gate!, ...more } }] } } }, real).join('\n')).toContain(says));
	test('a shape that\'s wrong', () => expect(check({ arena: [{ ...part, way: 2 } as never] }).join('\n')).toContain('1 or -1'));
});
