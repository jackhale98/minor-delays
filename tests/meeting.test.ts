import { describe, expect, test } from 'vitest';
import { Bot, play } from '../src/bots/bot.ts';
import { fightContent } from '../src/content/index.ts';
import { goIn, leaveRoom } from '../src/rules/beyond.ts';
import { bring, mix, wave } from '../src/rules/growth.ts';
import { aloft } from '../src/rules/habits.ts';
import { hurt } from '../src/rules/hits.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Growth, Input, Sim } from '../src/rules/state.ts';
import { inside } from '../src/rules/surroundings.ts';
import { board, COIL, did, empty, f, HOME, OPEN, put, RIVET, run, start, stations, STILL, away } from './rules.ts';

// Where the odder growth meets what's under the stations, and what she's bought.

const { enemies, rooms, beyond, upgrades, tools } = fightContent, PLACE = Object.keys(beyond).find((id) => !beyond[id]!.lights), BELOW = Object.keys(beyond[PLACE!]!.rooms), BOOTS = Object.keys(tools).find((id) => tools[id]!.gives.boots)!;
/** The ones that turn up by themselves. What only a room makes has nowhere in its `found`. */
const ODD = Object.entries(enemies).filter(([, { behavior: b, found }]) => ['follow', 'steal', 'bash', 'mend', 'hang'].includes(b.do) && Object.keys(found).length).map(([id]) => id);
const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) }), her = (s: Shift, more: object) => Object.assign(f(s).player, more);
const awake = (s: Shift, kind: string, x: number, y: number, more: Partial<Growth> = {}) => { const { health } = enemies[kind]!; return put(s, kind, x, y, { stun: 0, timer: 0.1, second: 1, health, full: health, ...more }); };
/** In a room under a station, with nothing growing in it. */
function below(room: string, held: string[] = [], out = 1): Shift {
	const s = start(RIVET, { home: PLACE!, lit: [PLACE!], tools: held, tool: held[0] ?? null });
	s.run.beyond = { place: PLACE!, seconds: 0, taken: [], rooms: {} };
	away(s, out);
	goIn(s.content, s.run, room, null);
	Object.assign(f(s), { growth: [], coming: [], nests: 0, nextWave: 1e6 });
	return s;
}
const wade = (s: Shift) => f(s).things.find((t) => t.fills);
/** Walks about, but not out of the room. */
const pace = (s: Shift, input: Input): Input => { const p = f(s).player; s.run.health = s.run.full; return { ...input, x: p.x < 26 ? 1 : p.x > f(s).width - 26 ? -1 : input.x, y: p.y < f(s).top + 14 ? 1 : p.y > f(s).bottom - 12 ? -1 : input.y }; };
/** Somewhere to stand in the deep. */
const deep = (s: Shift) => { const [from, to] = wade(s)!.fills!; return { x: (Math.max(from, 12) + Math.min(to, f(s).width - 12)) / 2, y: (f(s).top + f(s).bottom) / 2 }; };
const WET = BELOW.filter((r) => wade(below(r))), SHUT = BELOW.filter((r) => f(below(r)).things.some((t) => Object.values(fightContent.barriers).some((b) => b.door === t.kind)));

describe('under a station', () => {
	test('nothing that needs a train\'s door or a rail turns up, however far out, and near home none of these do', () => {
		expect([WET.length > 0, SHUT.length > 0]).toEqual([true, true]);
		for (const room of BELOW) {
			const far = mix(sim(below(room, [], 60))).map(([id]) => id), near = mix(sim(below(room))).map(([id]) => id);
			expect([f(below(room)).exits, rooms[room]!.rail]).toEqual([[], undefined]);
			expect(far.filter((id) => ODD.includes(id)).sort()).toEqual(ODD.filter((id) => !enemies[id]!.needs).sort());
			expect(near.filter((id) => ODD.includes(id))).toEqual([]);
		}
	});
	test.each(ODD)('a %s gets about in deep water and by a shut door, stays in the room, and can be beaten there', (kind) => {
		for (const room of new Set([...WET, ...SHUT])) {
			const s = below(room, [BOOTS]), fight = f(s), fixed = () => fight.things.filter((t) => fightContent.things[t.kind]!.solid && t.health === null).map((t) => [t.kind, t.x, t.y]);
			const spots = [...(wade(s) ? [deep(s)] : []), ...fixed().map(([, x, y]) => ({ x: x as number, y: y as number + 20 }))], was = fixed();
			for (const { x, y } of spots) awake(s, kind, x, y);
			her(s, wade(s) ? deep(s) : { x: fight.width / 2, y: (fight.top + fight.bottom) / 2 });
			let out = 0;
			run(s, 25, (t) => {
				if (t > 1) for (const e of fight.growth) if (!(e.x > 0 && e.x < fight.width && e.y > fight.top - 12 && e.y < fight.bottom + 6)) out++;
				return pace(s, { x: Math.sin(t / 2), y: Math.cos(t * 0.9), dash: t % 4 < 0.02 });
			});
			// Whatever was knocked about, the doors are still there and still shut.
			expect([room, out, f(s) === fight, fixed()]).toEqual([room, 0, true, was]);
			run(s, 90, (t) => { her(s, { charge: 1 }); return t % 3 < 0.6 ? pace(s, { x: Math.sign(Math.sin(t)), y: 0, special: true, bait: true }) : { x: 0, y: 0 }; });
			expect([room, fight.growth.filter((e) => e.kind === kind && !aloft(sim(s), e)).length]).toEqual([room, 0]);
		}
	});
	test('a line that\'s asleep is all there, and it\'s still a line when she\'s been away', () => {
		const s = below(BELOW[0]!), small = ODD.find((id) => enemies[id]!.comes)!;
		bring(sim(s), small, 200, 120, { asleep: true });
		const twisted = Object.keys(fightContent.twists)[0]!, plain = Object.keys(enemies).find((id) => !enemies[id]!.plain && !enemies[id]!.rooted)!;
		put(s, plain, 90, 110, { twist: twisted });
		const all = () => f(s).growth.map((e) => [e.kind, e.x, e.y, e.asleep, e.twist, f(s).growth.findIndex((o) => o.id === e.after)]), was = all();
		expect(was).toHaveLength(enemies[small]!.comes! + 1);
		leaveRoom(s.run, f(s));
		s.run.beyond = structuredClone(s.run.beyond);
		goIn(s.content, s.run, BELOW[1]!, 'left');
		goIn(s.content, s.run, BELOW[0]!, 'left');
		expect(all()).toEqual(was);
	});
	test('a leaky one leaves puddles on the floor, and none where it\'s already up to its knees', () => {
		const s = below(WET[0]!, [BOOTS]), leaky = Object.entries(fightContent.twists).find(([, t]) => t.does.some((d) => d.do === 'leave'))![0], at = deep(s), puddles = () => f(s).things.filter((t) => t.left !== null).length;
		her(s, { x: at.x, y: at.y, fire: 1e9 });
		const e = put(s, 'crawler', at.x, at.y - 20, { twist: leaky });
		run(s, 5);
		expect([inside(wade(s)!, e), puddles()]).toEqual([true, 0]);
		e.x = f(s).width / 2;
		run(s, 5);
		expect(puddles()).toBeGreaterThan(0);
	});
});

describe('on platforms, in tunnels and at the nests', () => {
	/** As far out as it gets, on the way up the line. */
	const far = (weapon = RIVET, more = {}) => { const s = start(weapon, { kind: 'owl', ...more }); away(s, 16); return s; };
	const into = (s: Shift) => { run(s, 6, () => ({ x: f(s).kind === 'platform' ? 1 : 0, y: 0, tunnels: OPEN })); expect(f(s).kind).toBe('tunnel'); return s; };
	const here = (kind: 'platform' | 'tunnel' | 'station') => ODD.filter((id) => enemies[id]!.found[kind]?.length);
	test('only those that need neither a car\'s door nor its rail do turn up there', () => {
		for (const kind of ['platform', 'tunnel', 'station'] as const) expect([kind, here(kind)]).toEqual([kind, ODD.filter((id) => !enemies[id]!.needs)]);
		const seen = new Set<string>(), s = far();
		f(s).waited = 100;
		for (let i = 0; i < 300; i++) { f(s).coming = []; wave(sim(s), 5); f(s).coming.forEach((m) => seen.add(m.kind)); }
		expect(ODD.filter((id) => seen.has(id))).toEqual(here('platform'));
		const slept = new Set<string>();
		for (let seed = 1; seed < 60; seed++) for (const e of f(into(far(RIVET, { seed }))).growth) slept.add(e.kind);
		expect(ODD.filter((id) => slept.has(id))).toEqual(here('tunnel'));
	});
	test.each(here('platform'))('a %s on the platform can be beaten, and doesn\'t stop her getting on', (kind) => {
		for (const weapon of [RIVET, COIL]) {
			const s = far(weapon);
			Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 });
			for (const x of [150, 260, 340]) awake(s, kind, x, 100);
			run(s, 90, (t) => { her(s, { charge: 1 }); return t % 3 < 0.6 ? pace(s, { x: Math.sign(Math.sin(t)), y: Math.cos(t) * 0.5, special: true }) : STILL; });
			expect([weapon, f(s).growth.length, f(s).kind]).toEqual([weapon, 0, 'platform']);
			for (const x of [150, 260, 340]) awake(s, kind, x, 100);
			run(s, 1);
			board(s);
			expect([f(s).kind, f(s).growth.filter((e) => e.kind === kind).length]).toEqual(['car', 0]);
		}
	});
	test.each(here('tunnel'))('a tunnel full of %s, asleep or awake, can be walked out of', (kind) => {
		for (const wakeful of [false, true]) {
			const s = into(far());
			f(s).growth = [];
			for (let x = 140; x < f(s).width - 60; x += 70) bring(sim(s), kind, x, 90 + x % 50, { asleep: !wakeful });
			let done = false;
			for (let t = 0; t < 90 && !done; t += 1) { run(s, 1, () => { s.run.health = s.run.full; return { x: s.run.direction ? 1 : -1, y: 0 }; }); done = f(s)?.kind !== 'tunnel' || f(s).over === 'arrived'; }
			expect([wakeful, done]).toEqual([wakeful, true]);
		}
	});
	test.each(here('station'))('the lights come on with a %s still up', (kind) => {
		const s = start(RIVET, {}), target = HOME + 1, phase = (): string => s.run.phase;
		away(s, 16);
		s.run.phase = 'boarding';
		s.board({ trip: 'test', service: 'test', direction: 1, to: stations.at(-1)!, load: 'busy', cars: [] }, 1);
		for (let t = 0; t < 60 && phase() === 'fight' && f(s).kind === 'car'; t++) { s.run.health = s.run.full; f(s).growth = []; run(s, 1); }
		while (phase() === 'choose') s.choose(s.run.offers[0]!);
		if (phase() === 'fork') s.getOff();
		while (phase() === 'choose') s.choose(s.run.offers[0]!);
		expect([s.here, f(s).kind]).toEqual([stations[target], 'station']);
		for (const x of [150, 260]) bring(sim(s), kind, x, 110);
		for (const e of f(s).growth) if (e.nest) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		expect(did(run(s, 5, () => { s.run.health = s.run.full; return STILL; }), 'lit')).toBe(1);
		expect(s.run.cleared).toEqual([stations[target]]);
	});
	test('whole shifts on foot to the end of the line always end', () => {
		for (const weapon of [RIVET, COIL]) for (let seed = 1; seed <= 6; seed++) {
			const s = start(weapon, { seed, kind: 'owl' });
			s.run.health = s.run.full = 60;
			expect([weapon, seed, play(s, stations.length - 1, new Bot(seed, 1), 120, 'packed', true).stuck]).toEqual([weapon, seed, false]);
		}
	});
});

describe('what she\'s bought', () => {
	const having = (weapon: string, ...owns: string[]) => { const s = empty(weapon); s.run.owns = owns; return s; };
	/** The one thing for sale that gives this. */
	const sold = (gift: string) => Object.entries(upgrades).find(([, u]) => gift in u.gives)![0];
	const HUNG = ODD.find((id) => enemies[id]!.behavior.do === 'hang')!, DOOR = ODD.find((id) => enemies[id]!.guard)!, SMALL = ODD.find((id) => enemies[id]!.comes)!, MENDS = ODD.find((id) => enemies[id]!.behavior.do === 'mend')!;
	const trail = (x: number, y: number) => Array.from({ length: 8 }, (_, i) => ({ x: x - 28 + i * 8, y }));

	test.each(ODD)('all of it at once works on a %s, with either weapon', (kind) => {
		for (const weapon of [RIVET, COIL]) {
			const s = having(weapon, ...Object.keys(upgrades));
			for (const x of [110, 190, 300]) awake(s, kind, x, 90 + x % 40);
			her(s, { x: 230, y: 130 });
			run(s, 60, (t) => { s.run.health = s.run.full; return { x: t % 2.4 < 1.2 ? Math.sign(Math.sin(t * 0.7)) : 0, y: t % 2.4 < 1.2 ? Math.cos(t) * 0.5 : 0, dash: t % 3 < 0.3, special: t % 5 < 0.02, bait: t % 9 < 0.02 }; });
			expect([weapon, s.run.killed > 0]).toEqual([weapon, true]);
		}
	});
	test('a long rivet goes through a line of small ones, and stops at a door', () => {
		const s = having(RIVET, sold('pierce')), shot = () => f(s).shots.push({ x: 120, y: 100, vx: 270, vy: 0, left: 0.85, damage: 2, heavy: true, around: false, through: 1, keeps: 0.4, passed: [] });
		her(s, { x: 60, y: 100, fire: 1e9 });
		const small = [160, 180].map((x) => put(s, SMALL, x, 100, { health: 0.5, full: 0.5 }));
		shot();
		run(s, 0.5);
		expect(small.every((e) => e.health <= 0)).toBe(true);
		const door = put(s, DOOR, 160, 100, { face: -1, stun: 0 }), after = put(s, 'crawler', 190, 100);
		shot();
		expect(did(run(s, 0.6), 'block')).toBe(1);
		expect([door.health, after.health]).toEqual([50, 50]);
	});
	test('a bare patch stops a door on foot, and does nothing to somebody overhead', () => {
		const s = having(COIL, sold('snags')), up = awake(s, HUNG, 200, 120, { timer: 9, wait: 9 }), t = trail(200, 120);
		her(s, { x: 200, y: 150, trail: [...t], fire: 1e9 });
		run(s, 0.05, { x: 1, y: 0 });
		expect([aloft(sim(s), up), up.stun, f(s).player.trail.length >= t.length]).toEqual([true, 0, true]);
		f(s).growth = [];
		const door = awake(s, DOOR, 200, 120);
		her(s, { trail: [...t] });
		run(s, 0.05, { x: 1, y: 0 });
		expect(door.stun).toBeGreaterThan(0);
	});
	test('a second blast goes under a door too, and misses whoever\'s overhead', () => {
		const s = having(COIL, sold('again')), door = put(s, DOOR, 180, 100, { face: -1 }), up = awake(s, HUNG, 200, 100, { timer: 9, wait: 1e6 });
		her(s, { x: 60, y: 100, fire: 1e9, still: 0, again: [{ left: 0.1, damage: 2, reach: 16, trail: trail(190, 100) }] });
		const heard = run(s, 0.3, { x: 0.01, y: 0 });
		expect([door.health, did(heard, 'block'), up.health]).toEqual([48, 0, up.full]);
	});
	test('two dashes in a row cut two cords', () => {
		const s = having(RIVET, sold('dashes'));
		for (const y of [90, 140]) { const sick = put(s, 'crawler', 240, y, { health: 5 }); awake(s, MENDS, 160, y, { on: sick.id, stun: 0, timer: 1 }); }
		run(s, 0.1);
		expect(f(s).growth.filter((e) => e.on !== undefined)).toHaveLength(2);
		her(s, { x: 200, y: 76, fire: 1e9, dashWait: 0 });
		const heard = run(s, 0.8, (t) => ({ x: 0, y: 1, dash: Math.abs(t - 0.02) < 0.01 || Math.abs(t - 0.35) < 0.01 }));
		expect([did(heard, 'dash'), did(heard, 'cut')]).toEqual([2, 2]);
	});
	test('getting back up sends off whoever\'s around her, and not somebody out of reach', () => {
		const s = having(RIVET, sold('rises')), up = awake(s, HUNG, 210, 110, { timer: 9, wait: 1e6 }), near = put(s, DOOR, 180, 110, { stun: 0 });
		her(s, { x: 200, y: 110, safe: 0 });
		s.run.health = 1;
		hurt(sim(s), near, 'test');
		expect([s.run.risen, near.stun > 0, up.stun, up.vx]).toEqual([1, true, 0, 0]);
	});
});
