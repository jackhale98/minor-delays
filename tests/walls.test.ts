import { describe, expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import type { Box } from '../src/rules/content.ts';
import { STEP } from '../src/rules/fight.ts';
import { bring, spawn, wave } from '../src/rules/growth.ts';
import { aloft } from '../src/rules/habits.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Growth, Input, Sim } from '../src/rules/state.ts';
import { throwBait } from '../src/rules/weapons.ts';
import { COIL, did, f, put, RIVET, run, start, STILL } from './rules.ts';

// A wall is something solid with a box: a rectangle, up to the tracks, that nothing gets into. These are two of them with a gap between, like the doors at home.

const having = { ...fightContent, things: { ...fightContent.things, wall: { size: 8, solid: true, stops: ['shots' as const, 'spit' as const] } } };
/** Home's the length of any other platform here, so the walls are where a door is and an end isn't far off. */
const content = { ...having, rooms: { ...having.rooms, platform: { ...having.rooms.platform!, width: 460, doors: [137, 323], things: [], uses: [] } } };
const LEFT: Box = [0, 0, 121, 108], MIDDLE: Box = [166, 0, 306, 114], ALL = [LEFT, MIDDLE];
const wall = (s: Shift, box: Box) => void f(s).things.push({ id: s.run.ids++, kind: 'wall', x: (box[0] + box[2]) / 2, y: box[3] - 4, size: 8, health: null, left: null, live: null, spent: 0, box });
/** A dark platform with nothing on it but walls, and nothing coming. */
function walled(weapon = RIVET, boxes = ALL): Shift {
	const s = start(weapon, {}, content);
	Object.assign(f(s), { things: [], nextWave: 1e6, shorts: false });
	for (const box of boxes) wall(s, box);
	return s;
}
const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) });
/** How far into a wall somewhere is. Less than 0 is how far from the nearest one. */
const into = (at: { x: number; y: number }, boxes = ALL) => Math.max(...boxes.map(([l, t, r, b]) => { const x = Math.max(l - at.x, at.x - r), y = Math.max(t - at.y, at.y - b); return x > 0 && y > 0 ? -Math.hypot(x, y) : -Math.max(x, y); }));
const her = (s: Shift, x: number, y: number) => Object.assign(f(s).player, { x, y, safe: 1e6 });
const awake = { stun: 0, timer: 0.5, second: 1 };
const KINDS = Object.entries(content.enemies).filter(([, e]) => !e.rooted).map(([id]) => id);

describe('a wall', () => {
	const ways = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i / 8 * Math.PI), y: Math.sin(i / 8 * Math.PI) }));
	const spots = [[140, 80], [140, 118], [180, 119], [236, 119], [300, 122], [312, 90], [60, 113], [125, 72]] as const;
	test.each([['walking', false], ['dashing', true]] as const)('can\'t be got into %s', (_, dash) => {
		for (const [x, y] of spots) for (const way of ways) {
			const s = walled();
			her(s, x, y);
			run(s, dash ? 0.5 : 1.5, () => { expect(into(f(s).player)).toBeLessThan(-3.5); f(s).player.dashWait = 0; return { ...way, dash }; });
		}
	});
	test('doesn\'t let her out at the front when she dashes into the side of it, right at the back of the room', () => {
		for (const at of [0, 1, 2, 3, 4]) for (let way = -0.6; way < 0.1; way += 0.03) {
			const s = walled(RIVET, [[200, 0, 260, 130]]);
			her(s, 170 + at, f(s).top + 4);
			run(s, 0.6, (t) => { expect(f(s).player.x).toBeLessThan(200); return { x: Math.cos(way), y: Math.sin(way), dash: t < 0.05 }; });
		}
	});
	test('can\'t be got through by being thrown at it', () => {
		for (const [x, y] of spots) for (const way of ways) {
			const s = walled();
			Object.assign(her(s, x, y), { vx: way.x * 500, vy: way.y * 500, thrown: 0.5 });
			run(s, 1, () => { expect(into(f(s).player)).toBeLessThan(-3.5); return STILL; });
		}
	});
	test('lets her slide along it and around its corner', () => {
		const s = walled();
		her(s, 236, 119);
		run(s, 3, { x: -0.8, y: -0.6 });
		expect(f(s).player.x).toBeLessThan(166);
		expect(f(s).player.y).toBeLessThan(80);
	});
	test('leaves the way to the doors open', () => {
		const s = walled();
		her(s, 137, 140);
		run(s, 3, { x: 0, y: -1, doors: 2 });
		expect(s.run.phase).toBe('boarding');
	});
});

describe('growth and a wall', () => {
	// One that hangs from the ceiling is over a wall, not in it, and it comes down where she was.
	const roomy = (e: Growth) => (content.enemies[e.kind]!.behavior.do === 'hang' ? 0 : content.enemies[e.kind]!.size * 0.6 - 0.01);
	test.each(KINDS)('a %s never gets into one, whatever it does or whatever throws it', (kind) => {
		for (const [x, y] of [[140, 80], [320, 80], [236, 130], [150, 112]] as const) for (const [px, py] of [[320, 78], [140, 78], [236, 119], [60, 140]] as const) {
			const s = walled(), e = put(s, kind, x, y, { ...awake, vx: (px - x) * 3, vy: (py - y) * 3 });
			her(s, px, py);
			run(s, 9, (t) => { if (e.health > 0 && !aloft(s, e)) expect(into(e)).toBeLessThan(-roomy(e)); if (Math.abs(t - 4) < STEP / 2) Object.assign(e, { vx: 330, vy: -200, thrown: true }); e.health = 50; return STILL; });
		}
	});
	test('it finds its way out of one gap and into the next, going the open way first', () => {
		for (const [from, to] of [[140, 320], [320, 140]] as const) {
			const s = walled(), e = put(s, 'crawler', from, 78, awake);
			her(s, to, 74);
			let there = 0;
			run(s, 14, (t) => { e.health = 50; if (!there && Math.hypot(e.x - to, e.y - 74) < 16) there = t; return STILL; });
			expect(there).toBeGreaterThan(0);
		}
	});
	/** Something round at the foot of a wall, like the kettle at home. */
	const foot = (s: Shift, x: number, y: number, size = 4) => void f(s).things.push({ id: s.run.ids++, kind: 'column', x, y, size, health: null, left: null, live: null, spent: 0 });
	/** She stays put and never fires, so nothing is knocked off its way. */
	const waits = (s: Shift, x: number, y: number) => { Object.assign(f(s).player, { x, y, charge: 0 }); f(s).shots = []; };
	/** How long one takes to get to her, out of 40 seconds. */
	const reaches = (s: Shift, kind: string, x: number, y: number) => {
		const e = put(s, kind, x, y, awake), { x: px, y: py } = f(s).player;
		let there = 40;
		run(s, 40, (t) => { waits(s, px, py); if (there === 40 && Math.hypot(e.x - px, e.y - py) < 16) there = t; return STILL; });
		return there;
	};
	const line = Object.entries(content.enemies).find(([, e]) => (e.comes ?? 1) > 2)![0];
	/** How far it ever gets from where it set out, each way, in its first seconds. */
	const wanders = (kind: string, box: Box, [x, y]: readonly [number, number], [px, py]: readonly [number, number]) => {
		const s = walled(RIVET, [box]), e = put(s, kind, x, y, awake), off = { left: 0, right: 0, up: 0 };
		her(s, px, py);
		run(s, 2.5, () => {
			waits(s, px, py);
			for (const [way, by] of [['left', x - e.x], ['right', e.x - x], ['up', y - e.y]] as const) off[way] = Math.max(off[way], by);
			return STILL;
		});
		return off;
	};
	test.each(['crawler', line])('a %s goes by the nearer end, even if that\'s away from her at first', (kind) => {
		expect(wanders(kind, [160, 100, 300, 116], [200, 124], [205, 78]).right).toBeLessThan(12);
		expect(wanders(kind, [160, 100, 300, 116], [260, 124], [255, 78]).left).toBeLessThan(12);
	});
	test.each(['crawler', line])('a %s doesn\'t try an end that\'s shut', (kind) => {
		expect(wanders(kind, [0, 100, 121, 116], [50, 124], [45, 78]).left).toBeLessThan(12);
		expect(wanders(kind, [343, 100, 460, 116], [410, 124], [415, 78]).right).toBeLessThan(12);
		expect(wanders(kind, MIDDLE, [156, 96], [320, 72]).up).toBeLessThan(6);
	});
	test.each(['crawler', line])('a %s that meets something at the foot of one still goes the shorter way', (kind) => {
		// The booth at home: the fare machine and the kettle at its foot, and a column at each corner.
		const cluttered = () => { const s = walled(); for (const [x, y, size] of [[185, 111, 4], [285, 113, 4], [160, 112, 5], [300, 112, 5]] as const) foot(s, x, y, size); return s; };
		for (const [x, y, px, py] of [[30, 160, 318, 85], [60, 130, 318, 82], [130, 122, 330, 80], [430, 140, 140, 82], [380, 122, 137, 85], [330, 122, 145, 80]] as const) {
			const bare = walled(), full = cluttered();
			her(bare, px, py);
			her(full, px, py);
			const quick = reaches(bare, kind, x, y);
			expect(quick, `${x}, ${y} with nothing there`).toBeLessThan(12);
			expect(reaches(full, kind, x, y), `${x}, ${y}`).toBeLessThan(quick + 4);
		}
	});
	test('it never climbs over one, however long it\'s shut in, and climbs what it can', () => {
		const s = walled(), e = put(s, 'crawler', 140, 80, awake);
		// The gap is stopped up with something round.
		for (const x of [130, 145, 160]) f(s).things.push({ id: s.run.ids++, kind: 'column', x, y: 112, size: 10, health: null, left: null, live: null, spent: 0 });
		her(s, 236, 119);
		let near = 999;
		run(s, 40, () => { e.health = 50; expect(into(e)).toBeLessThan(-roomy(e)); near = Math.min(near, Math.hypot(e.x - 236, e.y - 119)); return STILL; });
		expect(near).toBeLessThan(20);
	});
	test('it never comes up in one', () => {
		for (let seed = 1; seed < 40; seed++) {
			const s = start(RIVET, { seed }, content);
			Object.assign(f(s), { things: [], growth: [], coming: [] });
			for (const box of [...ALL, [343, 0, 460, 108] as Box]) wall(s, box);
			her(s, 140, 80);
			wave(sim(s), 8);
			expect(f(s).coming.length).toBeGreaterThan(3);
			// Any closer and it was put in one, and then pushed out to its foot with all the others.
			for (const m of f(s).coming) expect(into(m, [...ALL, [343, 0, 460, 108]]), `${seed}`).toBeLessThan(-10.001);
		}
	});
	test('nor when there\'s hardly any floor left to come up on', () => {
		const wide: Box = [0, 0, 460, 150];
		for (let seed = 1; seed < 40; seed++) {
			const s = start(RIVET, { seed }, content);
			Object.assign(f(s), { things: [], growth: [], coming: [] });
			wall(s, wide);
			her(s, 230, 165);
			wave(sim(s), 8);
			expect(f(s).coming.length).toBeGreaterThan(3);
			for (const m of f(s).coming) expect(into(m, [wide]), `${seed}`).toBeLessThan(-9.99);
		}
	});
	test('and what would have is put beside it, on the side there\'s room', () => {
		const s = walled();
		for (const [x, y] of [[60, 80], [2, 70], [236, 70], [170, 90], [300, 100], [236, 113]] as const) {
			const e = spawn(sim(s), 'crawler', x, y);
			expect(into(e)).toBeLessThan(0);
			expect(e.y).toBeGreaterThan(f(s).top);
			expect(e.x).toBeGreaterThan(14);
		}
	});
	test('a line of them comes up beside one, every last one', () => {
		const [kind] = Object.entries(content.enemies).find(([, e]) => (e.comes ?? 1) > 2)!;
		for (const [x, y] of [[166, 90], [236, 100], [121, 80]] as const) {
			const s = walled();
			her(s, 60, 150);
			bring(sim(s), kind, x, y);
			run(s, 2.5, () => { for (const o of f(s).growth) o.health = 50; for (const o of [...f(s).coming, ...f(s).growth]) expect(into(o)).toBeLessThan(0); return STILL; });
			expect(f(s).growth.length).toBe(content.enemies[kind]!.comes);
		}
	});
	test('nobody is plugged in through one, and nothing swings through its corner', () => {
		const [kind, { behavior }] = Object.entries(content.enemies).find(([, e]) => e.behavior.do === 'mend')!, wide: Box = [200, 0, 220, 172], cord = behavior.do === 'mend' ? behavior.cord : 0;
		for (const box of [[], [wide]]) {
			const s = walled(RIVET, box), e = put(s, kind, 192, 120, awake), other = put(s, 'crawler', 228, 120, { ...awake, health: 10, full: 50 });
			her(s, 60, 120);
			expect(cord).toBeGreaterThan(36);
			let fed = false;
			run(s, 3, () => { Object.assign(e, { x: 192, y: 120 }); Object.assign(other, { x: 228, y: 120, stun: 1 }); fed ||= e.on === other.id; return STILL; });
			expect(fed).toBe(!box.length);
			const t = walled(RIVET, box), feeder = put(t, kind, 192, 120, awake);
			her(t, 228, 120);
			f(t).player.safe = 0;
			run(t, 5, () => { Object.assign(feeder, { x: 192, y: 120 }); Object.assign(f(t).player, { x: 228, y: 120 }); return STILL; });
			expect(t.run.health < t.run.full).toBe(!box.length);
		}
	});
	test('bait thrown at one lands beside it', () => {
		const s = walled();
		Object.assign(her(s, 236, 119), { dx: 0, dy: -1 });
		throwBait(sim(s));
		expect(into(f(s).bait!)).toBeLessThan(0);
	});
	test('a live patch of floor is never under one', () => {
		const s = walled();
		her(s, 236, 120);
		f(s).shorts = true;
		run(s, 30, () => { for (const spark of f(s).sparks) expect(into(spark)).toBeLessThan(0); return STILL; });
	});
});

describe('weapons and a wall', () => {
	/** She's in one gap and it's in the next. */
	const across = (weapon: string) => { const s = walled(weapon), e = put(s, 'crawler', 320, 84); her(s, 140, 84); return [s, e] as const; };
	test('spit stops at it', () => {
		const s = walled();
		her(s, 140, 84);
		f(s).player.safe = 0;
		f(s).spits.push({ x: 320, y: 84, vx: -120, vy: 0, left: 4, by: 'spitter' });
		run(s, 3);
		expect([f(s).spits.length, s.run.health]).toEqual([0, s.run.full]);
	});
	test('rivets stop at it', () => {
		const [s, e] = across(RIVET);
		f(s).shots.push({ x: 150, y: 84, vx: 270, vy: 0, left: 0.85, damage: 5, heavy: false, around: false, through: 0, keeps: 1, passed: [] });
		run(s, 0.8, () => { for (const shot of f(s).shots) expect(into(shot)).toBeLessThan(3); return STILL; });
		expect(e.health).toBe(50);
	});
	test.each([RIVET, COIL])('a %s doesn\'t aim through it, whatever she does', (weapon) => {
		const [s, e] = across(weapon);
		const all = run(s, 6, (t) => ({ x: 0, y: t % 1 < 0.5 ? Math.sign(Math.sin(t * 6)) : 0, special: t % 2 < 0.1 }));
		expect(e.health).toBe(50);
		expect(did(all, 'shoot')).toBe(0);
	});
	test.each([RIVET, COIL])('a %s still hits what\'s on her side of it', (weapon) => {
		const [s, far] = across(weapon), near = put(s, 'crawler', 140, 140);
		run(s, 4);
		expect(near.health).toBeLessThan(50);
		expect(far.health).toBe(50);
	});
	test('current doesn\'t jump through it', () => {
		const s = start(COIL, {}, { ...content, powers: { ...content.powers, jumpy: { ...Object.values(content.powers)[0]!, gives: { jumps: 3 } } } });
		Object.assign(f(s), { things: [], nextWave: 1e6 });
		wall(s, [200, 0, 220, 172]);
		s.run.powers = { jumpy: 1 };
		const near = put(s, 'crawler', 190, 120), far = put(s, 'crawler', 230, 120);
		her(s, 160, 120);
		run(s, 4);
		expect(near.health).toBeLessThan(50);
		expect(far.health).toBe(50);
	});
});

test.each([RIVET, COIL])('a bot with a %s fights around walls without getting stuck on one', (weapon) => {
	for (let seed = 1; seed < 7; seed++) {
		const s = walled(weapon, [...ALL, [343, 0, 460, 108]]), bot = new Bot(seed);
		Object.assign(f(s), { nextWave: 1 });
		her(s, 137, 80);
		let killed = 0, wedged = 0, was = { x: 0, y: 0 }, last: Input = STILL;
		for (let i = 0; i < 60 * 55; i++) {
			if (s.run.phase === 'choose') { s.choose(s.run.offers[0]!); continue; }
			s.step((last = bot.input(s)));
			const p = f(s).player;
			wedged = Math.hypot(last.x, last.y) > 0.5 && Math.hypot(p.x - was.x, p.y - was.y) < 0.05 && !f(s).pause ? wedged + 1 : 0;
			expect(wedged, `${seed} at ${p.x}, ${p.y}`).toBeLessThan(90);
			was = { x: p.x, y: p.y };
			killed = s.run.killed;
		}
		expect(killed, `${seed}`).toBeGreaterThan(6);
	}
});

describe('walls are checked', () => {
	const [ID, HOME] = Object.entries(fightContent.rooms).find(([, r]) => r.kind === 'home')!, STOP = Object.keys(fightContent.rooms).find((id) => fightContent.rooms[id]!.kind === 'stop')!, was = HOME.before!;
	const broken = (id: string, spoil: (r: typeof HOME) => void) => { const c = structuredClone(having); spoil(c.rooms[id]!); return checkFight(c, REAL).join('\n'); };
	const at = (box: Box) => ({ thing: 'wall', x: (box[0] + box[2]) / 2, y: box[3] - 2, box });
	test('they only run up to the tracks at home, and only because its file says so', () => {
		expect(HOME.toTheTracks).toBe(true);
		expect(broken(ID, () => {})).toBe('');
		expect(broken(ID, (r) => { delete r.toTheTracks; })).toContain('too close to the edge of the platform');
		expect(broken(STOP, (r) => { r.things.push(at([200, 60, 260, 100])); })).toContain('too close to the edge of the platform');
		expect(broken(STOP, (r) => { r.toTheTracks = true; r.things.push(at([200, 60, 260, 100])); })).toContain('only home can have walls up to the tracks');
		expect(broken(ID, (r) => { r.things.push({ thing: 'wire-hook', x: 137, y: 80 }, { thing: 'column', x: 320, y: 76 }); })).toContain('its column is too close to the edge');
	});
	test('they keep clear of the doors, of what she uses and of each other\'s way out', () => {
		expect(broken(ID, (r) => { r.things.push(at([r.doors![0]! - 37, 66, r.doors![0]! + 3, 90])); })).toContain('shuts the door');
		const { x, y } = HOME.uses![0]!;
		expect(broken(ID, (r) => { r.things.push(at([x - 20, y - 20, x + 20, y + 20])); })).toContain(`can't get to its ${HOME.uses![0]!.does}`);
	});
	test('they\'re thick enough that nothing gets through, and the right way round', () => {
		expect(broken(ID, (r) => { r.things.push(at([200, 140, 260, 146])); })).toContain('too thin');
		expect(broken(ID, (r) => { r.things.push(at([260, 130, 200, 150])); })).toContain('too thin');
		const soft = Object.keys(fightContent.things).find((id) => !fightContent.things[id]!.solid)!;
		expect(broken(ID, (r) => { r.things.push({ ...at([200, 130, 260, 150]), thing: soft }); })).toContain('isn\'t solid');
	});
	test('home before she took it back has the same ones, or she could be left standing in one', () => {
		expect(broken(was, (r) => { r.things = r.things.filter((t) => !t.box); })).toContain('walls');
	});
});
