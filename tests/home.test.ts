import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { report } from '../src/rules/report.ts';
import { pieces, stands } from '../src/rules/builds.ts';
import { COIL, did, f, run, start, STILL, OPEN } from './rules.ts';

const [ID, HOME] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'home')!;
/** Every piece of it there is, and what she can use with some of them up. Stairs that go somewhere else as well as to the bus ask her, so there's nothing to use. */
const ALL = pieces(fightContent).map((b) => b.id), uses = (built: string[]) => HOME.uses!.filter((u) => stands(u, built) && !u.shares);
const at = (does: string) => { const { x, y } = uses(ALL).find((u) => u.does === does)!; return { x, y }; };
/** Somebody's home from everywhere that has a tool, so there's one to pick up, and there are buses, so there's a way up. */
const home = (more: { seed?: number; has?: string[]; built?: string[] } = {}) => start(undefined, { built: ALL, ...more, lights: true, buses: [[]], lit: [start().here, ...Object.values(fightContent.tools).flatMap((t) => t.from ?? [])] });
const to = (s: ReturnType<typeof home>, does: string) => { Object.assign(f(s).player, at(does)); return s; };

describe('home', () => {
	test('nothing grows with the lights on, however long you stand there, and it never pays', () => {
		const s = home();
		run(s, 200, (t) => ({ x: Math.sin(t), y: 0, special: true, bait: true }));
		expect(f(s)).toMatchObject({ kind: 'home', growth: [], coming: [], shots: [], bait: null });
		expect(s.run).toMatchObject({ phase: 'fight', paid: 0, powers: {}, health: s.run.full });
		expect(f(s).player).toMatchObject({ charge: 0, trail: [] });
	});
	test('an alert doesn\'t reach it', () => {
		for (const kind of Object.keys(fightContent.shifts.alerts)) expect(f(start(undefined, { lights: true, alerts: [{ kind, stations: [] }] })), kind).toMatchObject({ shorts: false, dark: HOME.dark });
		// Nor on the first night, or with the lights off.
		for (const kind of Object.keys(fightContent.shifts.alerts)) expect(f(start(undefined, { alerts: [{ kind, stations: [] }] })), kind).toMatchObject({ shorts: false, dark: f(start()).dark });
	});
	test('you can use what you\'re standing by', () => {
		const s = home();
		expect(s.near).toBeNull();
		for (const { does } of uses(ALL)) expect(to(s, does).near?.does).toBe(does);
	});
	test('everything in it can be walked to', () => {
		for (const built of [[], ALL]) for (const { does, x, y } of uses(built)) {
			const s = home({ built }), p = f(s).player;
			// Around whatever's in the way: along the front of the platform, then up.
			run(s, 1.5, () => ({ x: 0, y: 1 }));
			run(s, 8, () => ({ x: Math.abs(x - p.x) < 2 ? 0 : Math.sign(x - p.x), y: 0 }));
			run(s, 3, () => ({ x: 0, y: s.near?.does === does ? 0 : Math.sign(y - p.y) }));
			expect(s.near?.does, does).toBe(does);
		}
	});
	test('the way up to the buses is offered on its own, wherever she stands', () => {
		const up = HOME.uses!.find((u) => u.does === 'bus')!;
		for (const u of [...HOME.uses!.filter((u) => u !== up), ...HOME.builds!]) expect(Math.hypot(u.x - up.x, u.y - up.y), 'does' in u ? u.does : u.id).toBeGreaterThanOrEqual(u.reach + up.reach);
		// And it stands in front of nothing. It's flat on the side of some stairs.
		const { x, y } = up.way!;
		expect(HOME.things.some(({ box, up, until }) => box && !up && !until && x > box[0] && x < box[2] && y > box[1] && y <= box[3])).toBe(true);
	});
	test('and so it can with everything brought back, wherever the cat is', () => {
		const roams = new Set<number | null>();
		for (let seed = 1; seed < 14; seed++) for (const { does, x, y } of [...uses(ALL), ...HOME.doors!.map((x) => ({ does: 'door', x, y: HOME.top + 3 }))]) for (const from of [20, HOME.width - 20]) {
			const s = home({ seed, has: Object.keys(fightContent.keeps) }), p = f(s).player;
			roams.add(f(s).roam);
			Object.assign(p, { x: from, y: 136 });
			run(s, 11, () => ({ x: Math.abs(x - p.x) < 2 ? 0 : Math.sign(x - p.x), y: 0 }));
			run(s, 2, () => ({ x: 0, y: Math.abs(y - p.y) < 2 ? 0 : Math.sign(y - p.y) }));
			if (does === 'door') expect(p.y, `${seed}, ${x}`).toBeLessThan(HOME.top + 6); else expect(s.near?.does, `${seed}, from ${from}`).toBe(does);
		}
		expect(roams.size).toBe(HOME.roams!.filter((r) => stands(r, ALL)).length);
	});
	test('the front of the platform is clear from end to end, and so is the edge at the doors', () => {
		for (const [from, to, y] of [[12, HOME.width - 20, HOME.bottom - 4], ...HOME.doors!.map((x) => [x - 13, x + 16, HOME.top + 3] as const)] as const) {
			const s = home();
			Object.assign(f(s).player, { x: from, y });
			run(s, 12, () => ({ x: f(s).player.x < to ? 1 : 0, y: 0 }));
			expect(f(s).player.x).toBeGreaterThan(to - 1);
			expect(Math.abs(f(s).player.y - y)).toBeLessThan(2);
		}
	});
	test('the switch leaves her where she is', () => {
		const s = to(home(), 'lights'), { x, y } = f(s).player;
		const furniture = f(s).things.map((t) => t.kind);
		s.throwSwitch();
		expect(f(s)).toMatchObject({ kind: 'platform', player: { x, y } });
		expect(f(s).things.map((t) => t.kind)).toEqual(furniture);
		expect(s.near?.does).toBe('lights');
		for (const does of ['map', 'weapons']) expect(to(s, does).near).toBeNull();
		s.throwSwitch();
		expect(f(s).kind).toBe('platform');
		to(s, 'lights').throwSwitch();
		expect(f(s)).toMatchObject({ kind: 'home', player: at('lights') });
	});
	test('a second tap on the switch isn\'t her special', () => {
		const s = to(home(), 'lights');
		s.throwSwitch();
		run(s, 0.4, { x: 0, y: 0, special: true });
		expect(s.run.log.specials + f(s).shots.length).toBe(0);
		expect(f(s).player.specialWait).toBeLessThan(0.3);
	});
	test('the lights going off and on is one wait in the report', () => {
		const s = to(home(), 'lights');
		for (let i = 0; i < 6; i++) { to(s, 'lights').throwSwitch(); run(s, 1); }
		expect(s.run.log.rooms).toHaveLength(1);
		expect(s.run.log.rooms[0]!.seconds).toBeCloseTo(3, 0);
	});
	test('turning the lights on and off doesn\'t add up to a power', () => {
		const s = to(home(), 'lights');
		for (let i = 0; i < 40; i++) { s.throwSwitch(); s.run.health = 5; run(s, 4); to(s, 'lights').throwSwitch(); expect(f(s).kind).toBe('home'); }
		expect(s.run).toMatchObject({ paid: 0, phase: 'fight' });
	});
	test('holding out in the dark does', () => {
		const s = to(home(), 'lights');
		s.throwSwitch();
		const hold = (seconds: number) => { for (let t = 0; t < seconds && s.run.phase === 'fight'; t++) { s.run.health = 5; f(s).growth = []; run(s, 1); } };
		hold(59);
		expect(s.run.phase).toBe('fight');
		hold(3);
		expect(s.run).toMatchObject({ phase: 'choose', from: 'wait', paid: 1 });
		s.choose(s.run.offers[0]!);
		// The second takes a full minute as well, even with the lights on in between.
		to(s, 'lights').throwSwitch(); to(s, 'lights').throwSwitch();
		hold(58);
		expect(s.run).toMatchObject({ phase: 'fight', paid: 1 });
		hold(4);
		expect(s.run).toMatchObject({ phase: 'choose', paid: 2 });
	});
	test('a weapon can only be changed there', () => {
		const other = COIL!, s = home(), dark = start();
		s.getReady({ weapon: other }); dark.getReady({ weapon: other });
		expect(s.run.weapon).toBe(other);
		expect(dark.run.weapon).not.toBe(other);
	});
	test('trains and tunnels leave from it', () => {
		const boards = home(), p = f(boards).player;
		p.x = HOME.doors![1]!;
		run(boards, 3, { x: 0, y: -1, doors: 2 });
		expect(boards.run.phase).toBe('boarding');
		const walks = home();
		// Along the front, past the stairs.
		f(walks).player.y = HOME.bottom - 8;
		run(walks, 9, { x: 1, y: 0, tunnels: OPEN });
		expect(f(walks).kind).toBe('tunnel');
		expect(walks.run.direction).toBe(1);
	});
	test('time at home isn\'t in the report', () => {
		const s = home();
		run(s, 30);
		expect(s.run.log.rooms).toEqual([]);
		to(s, 'lights').throwSwitch();
		run(s, 2);
		Object.assign(s.run, { health: 0, end: 'down', phase: 'over' });
		expect(report(s.run, 'x')).toMatchObject({ direction: null, end: 'down', rooms: [{ room: f(s).room, seconds: 2 }] });
	});
	test('nothing happens there that a fight would make a sound for', () => {
		const s = home(), all = run(s, 5, (t) => (t % 1 < 0.5 ? { x: 1, y: 0 } : STILL));
		for (const type of ['shoot', 'volley', 'full', 'special', 'bait'] as const) expect(did(all, type), type).toBe(0);
	});
});

describe('a home is checked', () => {
	const broken = (spoil: (r: typeof HOME) => void) => { const c = structuredClone(fightContent); spoil(c.rooms[ID]!); return checkFight(c, REAL).join('\n'); };
	test('it needs one of each thing to do', () => {
		for (const does of ['map', 'weapons', 'machine', 'lights', 'books'] as const) expect(broken((r) => { r.uses = r.uses!.filter((u) => u.does !== does); })).toContain(`exactly one spot for ${does}`);
		expect(broken((r) => r.uses!.push({ ...r.uses![0]! }))).toContain('exactly one spot for map');
	});
	test('it\'s the size of the platform', () => expect(broken((r) => { r.width += 20; })).toContain('size of the platform'));
	test('you can get to everything', () => expect(broken((r) => { r.uses![0]!.y = 20; })).toContain('can\'t get to its map'));
	test('nothing stands by the tracks', () => expect(broken((r) => { r.things.find((t) => t.thing === 'column')!.y = 70; })).toContain('too close to the edge'));
	test('only a home has things to do', () => expect(broken((r) => { r.kind = 'car'; })).toContain('only a home or a stop has things to do'));
});
