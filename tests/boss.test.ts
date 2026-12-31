import { describe, expect, test } from 'vitest';
import { owned } from '../src/play/trial.ts';
import { bout, HELD, meet } from '../src/bots/boss.ts';
import { Bot } from '../src/bots/bot.ts';
import { checkBeyond } from '../src/content/beyond.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent as published, lines, REAL } from '../src/content/index.ts';
import { withBosses } from '../src/play/trial.ts';
import { beaten, beyondAt, burnt, goIn, leaveRoom, spot } from '../src/rules/beyond.ts';
import { awake, body, bossIn, bossMark, bossOf, FLAT, seen, vigor, walk, worth } from '../src/rules/boss.ts';
import { by, isOut, leans, outOf } from '../src/rules/inside.ts';
import { checkGrowth } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { dress } from '../src/drawing/dress.ts';
import type { Where } from '../src/drawing/rooms.ts';
import { armsOf, type Arm } from '../src/art/arms.ts';
import type { Notes } from '../src/art/grids.ts';
import { type Pose, reach, STILL as AT_REST } from '../src/drawing/arms.ts';
import { beside, FACE } from '../src/drawing/aboard.ts';
import { armFor, type Blow, under } from '../src/drawing/boss.ts';
import { toEnd } from '../src/play/trial.ts';
import type { Behavior, Beyond, Door, FightContent, Room, Way } from '../src/rules/content.ts';
import { Shift } from '../src/rules/shift.ts';
import { fromWater, inside, rim } from '../src/rules/surroundings.ts';
import { Careful } from './careful.ts';
import { arrive } from './parts/there.ts';
import { did, f, LINES, RIVET, run, start, stations, STILL, WEAPONS, where } from './rules.ts';

// As on the test page, where every boss there is can be woken.
const fightContent = withBosses(published);
const [ID, PLACE] = Object.entries(fightContent.beyond).find(([id]) => bossOf(fightContent, id))!, END = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.fits === 'end')!, KIND = bossOf(fightContent, ID)!, MARK = bossMark(ID, KIND);
const { behavior, health: FULL } = fightContent.enemies[KIND]!, IT = behavior as Extract<Behavior, { do: 'boss' }>, STAGES = IT.stages.map((_, i) => i);
/** Each stage with a fire in it, and the turn it's in. */
const FIRES = STAGES.flatMap((stage) => IT.stages[stage]!.turns.flatMap((turn, n) => { const fire = turn.find((part) => part.do === 'fire'); return fire ? [{ stage, n, turn, fire }] : []; }));
const had = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), BOOTS = had.find((id) => fightContent.tools[id]!.gives.boots)!, TOOLS = [null, ...Object.keys(fightContent.tools).filter((id) => !fightContent.tools[id]!.hidden)];
const [WAY] = Object.entries(PLACE.rooms[END]!).find(([, d]) => d.to && !d.by)! as [Way, Door], PUSH = { x: WAY === 'left' ? -1 : 1, y: 0 };

type More = Partial<Parameters<typeof start>[1]>;
/** Just inside the room it's in, with every nest there and nothing else about. */
function there(more: More = {}, weapon = RIVET, content = fightContent): Shift {
	const s = start(weapon, { home: stations.find((id) => id !== ID)!, lit: [ID], tools: had, tool: BOOTS, ...more }, content);
	s.run.at = where(stations.indexOf(ID));
	s.run.been.push(ID);
	s.run.beyond = { place: ID, seconds: 0, taken: [], rooms: {} };
	goIn(content, s.run, END, WAY);
	f(s).growth = f(s).growth.filter((e) => e.nest);
	f(s).nextWave = 1e6;
	return s;
}
const nests = (s: Shift) => f(s).growth.filter((e) => e.nest);
const burn = (s: Shift) => { for (const e of nests(s)) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); return run(s, 1); };
/** Up and about, with the nests gone, and no further on than this stage. */
function up(stage = 0, more: More = {}, weapon?: string): Shift {
	const s = there({ opened: [ID], ...more }, weapon);
	Object.assign(f(s).player, { x: 300, y: 132 });
	for (let i = 0; i < 600 && !body(f(s)); i++) s.step(STILL);
	body(f(s))!.health = FULL * IT.stages[stage]!.from;
	return s;
}
const wake = (s: Shift, opened = s.run.opened) => Shift.wake(fightContent, JSON.parse(JSON.stringify(s.camp())), { kind: 'day', lines: LINES, lit: [ID], tools: had, tool: BOOTS, opened: [...opened] })!;

describe('waking it', () => {
	test('it sleeps while there are nests, whatever goes on around it', () => {
		const s = there(), at = f(s).boss!;
		Object.assign(f(s).player, { x: at.x, y: at.y + 60, safe: 1e6 });
		s.step({ ...STILL, overhead: true });
		run(s, 5);
		expect([awake(f(s)), seen(f(s)), vigor(f(s))]).toEqual([false, false, 0]);
	});
	test('the last nest wakes it, and nothing is cleared or paid until it\'s dead', () => {
		const s = there(), { found, skips } = structuredClone(s.run);
		s.run.health = 3;
		const happened = burn(s);
		expect([did(happened, 'stir'), did(happened, 'lit'), f(s).over, awake(f(s))]).toEqual([1, 0, null, true]);
		f(s).player.safe = 1e6;
		run(s, IT.wakes + 20);
		expect(body(f(s))).toBeDefined();
		expect([burnt(s.run), beaten(fightContent, s.run)]).toEqual([true, false]);
		expect(s.run).toMatchObject({ phase: 'fight', found, skips, opened: [ID] });
		expect(s.run.health).toBe(3);
		Object.assign(body(f(s))!, { health: 0.1, rust: 1, rusting: 1 });
		expect(did(run(s, 1), 'lit')).toBe(1);
		expect(f(s).over).toBe('cleared');
		expect(s.run).toMatchObject({ health: s.run.full, skips: skips + PLACE.pays!.skips, opened: [ID, MARK] });
		expect(s.run.found).toHaveLength(found.length + PLACE.pays!.finds + fightContent.enemies[KIND]!.pays!.also.length);
	});
	test('it has a name before it\'s up, and all its health by the time it is', () => {
		const s = there({ opened: [ID] });
		Object.assign(f(s).player, { x: 300, y: 132 });
		const seenAt: number[] = [], health: number[] = [];
		for (let i = 0; i < 60 * (IT.wakes + 0.1); i++) { s.step(STILL); if (seen(f(s))) seenAt.push(i); health.push(vigor(f(s))); }
		expect(seenAt[0]! / 60).toBeGreaterThan(0.5);
		expect(seenAt[0]! / 60).toBeLessThan(IT.wakes - 1);
		expect(health).toEqual([...health].sort((a, b) => a - b));
		expect(health.at(-1)).toBe(1);
	});
	test('coming back to it, it wakes when she\'s near, or when a train goes over', () => {
		const s = there({ opened: [ID] });
		expect(nests(s)).toEqual([]);
		Object.assign(f(s).player, { x: f(s).width - 30, y: 150 });
		run(s, 3);
		expect(awake(f(s))).toBe(false);
		s.step({ ...STILL, overhead: true });
		expect(awake(f(s))).toBe(true);
	});
});

describe('fighting it', () => {
	const hits = (s: Shift, seconds: number) => { const c = new Careful(0.3); let n = 0; for (let t = 0; t < seconds * 60; t++) { body(f(s))!.health = FULL * (IT.stages[f(s).boss!.stage]!.from - 0.001); s.run.health = s.run.full; s.step(c.input(s)); n += did(f(s).happened, 'hurt'); } return n; };
	// Once its water goes live, there's nowhere to be without the boots.
	test.each(STAGES.flatMap((stage) => [BOOTS, ...(IT.stages[stage]!.turns.flat().some((part) => part.do === 'surge') ? [] : [null])].map((tool) => [stage + 1, tool ? 'the boots' : 'nothing', stage, tool] as const)))('someone who only walks can get out of the way of everything in stage %i, with %s', (_, __, stage, tool) => {
		const s = up(stage, { tool, tools: tool ? had : [] });
		run(s, 0.1);
		expect(f(s).boss!.stage).toBe(stage);
		expect(hits(s, 14)).toBeLessThanOrEqual(1);
	}, 60_000);
	test('every mark is on the floor for a while before it hits, and hits only what\'s marked', () => {
		const s = up(STAGES.at(-1)), p = f(s).player;
		for (let i = 0; i < 60 * 40; i++) {
			const before = structuredClone(f(s).boss!.marks);
			body(f(s))!.health = FULL * 0.2;
			s.run.health = s.run.full;
			p.safe = 1e6;
			s.step(STILL);
			for (const m of f(s).boss!.marks.slice(before.length)) expect(m.left).toBeGreaterThan(0.6);
		}
	});
	test.each(STAGES)('there\'s a while to stand still in stage %i, at least every three turns', (stage) => {
		const s = up(stage);
		let turns = 0, last = '', stood = 0;
		f(s).player.safe = 1e6;
		for (let i = 0; i < 60 * 60; i++) {
			body(f(s))!.health = FULL * (IT.stages[stage]!.from - 0.001);
			s.step(STILL);
			const { doing, marks } = f(s).boss!;
			if (doing !== last) { if (doing === 'turn') turns++; if (doing === 'slumps') { stood++; turns = 0; expect(f(s).boss!.left).toBeGreaterThan(1.8); expect(marks.filter((m) => m.left > 0)).toEqual([]); } }
			expect(turns).toBeLessThanOrEqual(3);
			last = doing;
		}
		expect(stood).toBeGreaterThan(3);
	});
	// With each tool and what she's bought, all the weapons but one, and each of them's left out in turn.
	test.each(TOOLS.flatMap((tool, i) => ['nothing', 'everything'].flatMap((owns, j) => WEAPONS.filter((_, w) => w !== (i + j + 1) % WEAPONS.length).map((w) => [w, tool, owns] as const))))('it can be beaten with %s, %s and %s from the workbench', (weapon, tool, owns) => {
		const powers = Object.keys(fightContent.powers).filter((id) => !fightContent.powers[id]!.hidden && !fightContent.powers[id]!.riding && !fightContent.powers[id]!.needs), won = [1, 2, 3, 4, 5, 6].some((seed) => {
			const s = up(0, { seed, tool, owns: owned(fightContent, owns as 'nothing', weapon) }, weapon), bot = new Bot(seed, 1);
			for (let i = 0; i < 5; i++) s.run.powers[powers[(seed + i * 3) % powers.length]!] = 1;
			for (let i = 0; i < 60 * 200 && s.run.phase === 'fight' && !f(s).over; i++) s.step(bot.input(s));
			return f(s).over === 'cleared';
		});
		expect(won).toBe(true);
	}, 60_000);
	test('live water charges her with the boots on, and hurts without', () => {
		const wet = (tool: string | null) => {
			const [stage, turn] = STAGES.flatMap((i) => IT.stages[i]!.turns.flatMap((t, n): [number, number][] => (t.some((part) => part.do === 'surge') ? [[i, n]] : [])))[0]!, s = up(0, { tool, tools: tool ? had : [] }), pool = f(s).things.find((t) => fightContent.things[t.kind]!.wet)!;
			body(f(s))!.health = FULL * IT.stages[stage]!.from;
			Object.assign(f(s), { boss: { ...f(s).boss!, stage, doing: 'turn', turn, since: 0, done: 0 } });
			Object.assign(f(s).player, { x: pool.x, y: pool.y, charge: 0, safe: 0 });
			expect(inside(pool, f(s).player)).toBe(true);
			let hurt = 0, charged = false;
			for (let i = 0; i < 60 * 5 && !hurt; i++) { Object.assign(f(s).player, { x: pool.x, y: pool.y }); s.step(STILL); hurt = s.run.log.hurtBy[pool.kind] ?? 0; charged ||= f(s).player.charge === 1; }
			return [hurt > 0, charged];
		};
		expect(wet(BOOTS)[1]).toBe(true);
		expect(wet(null)).toEqual([true, false]);
	});
	test('it goes for her bait', () => {
		const s = up();
		f(s).player.safe = 1e6;
		f(s).bait = { x: 100, y: 150, left: 30 } as never;
		for (let i = 0; i < 600 && !f(s).boss!.marks.some((m) => m.do === 'strike'); i++) s.step(STILL);
		expect(f(s).boss!.marks.find((m) => m.do === 'strike')).toMatchObject({ x: 100, y: 150 });
	});
	test('it stops for a train going over', () => {
		const s = up();
		run(s, 2);
		s.step({ ...STILL, overhead: true });
		expect(f(s).boss).toMatchObject({ doing: 'feeds' });
		f(s).player.safe = 1e6;
		for (let i = 0; i < 60 * (IT.feeds! - 0.2); i++) { s.step(STILL); expect(f(s).boss!.marks.filter((m) => m.left > 0)).toEqual([]); }
	});
	test('it says when it\'s on to its next stage, and leaves something for her', () => {
		const s = up();
		f(s).player.safe = 1e6;
		body(f(s))!.health = FULL * IT.stages[1]!.from - 1;
		expect(did(run(s, 0.3), 'drink')).toBe(1);
		expect(f(s).boss).toMatchObject({ stage: 1, doing: 'drinks', marks: [] });
		expect(f(s).hearts).toHaveLength(IT.stages[1]!.drops!);
	});
	test('she can\'t walk through it, or stand where she can\'t get at it', () => {
		const s = up(), { x } = f(s).boss!;
		f(s).player.safe = 1e6;
		Object.assign(f(s).player, { x, y: 150 });
		run(s, 3, { x: 0, y: -1 });
		expect(f(s).player.y).toBeGreaterThan(f(s).boss!.y);
	});
	test('the same start always goes the same way', () => {
		const go = () => { const s = there({ seed: 9 }), bot = new Bot(4, 0.5); for (let i = 0; i < 60 * 60 && s.run.phase === 'fight'; i++) s.step(bot.input(s)); return structuredClone({ ...s.run }); };
		expect(go()).toEqual(go());
	});
});

describe('its fire', () => {
	/** Up, with a fire just starting, and her somewhere. */
	const lit = ({ stage, n }: typeof FIRES[number], at: { x: number; y: number }, more: More = {}) => {
		const s = up(0, more);
		body(f(s))!.health = FULL * IT.stages[stage]!.from;
		Object.assign(f(s).boss!, { stage, doing: 'turn', turn: n, since: 0, done: 0, marks: [], alone: false });
		Object.assign(f(s).player, { ...at, safe: 0 });
		return s;
	};
	const burning = (s: Shift) => f(s).boss!.marks.some((m) => m.do === 'fire' && m.left <= 0), dry = (s: Shift, at = f(s).player) => fromWater({ content: fightContent, fight: f(s) }, at) > 0;
	const spots = Array.from({ length: 11 }, (_, i) => 16 + i * 48).flatMap((x) => [72, 92, 112, 132, 152, 170].map((y) => ({ x, y })));
	test('burns wherever it\'s dry, up to the edge of the water and no further', () => {
		const got = { hurt: 0, safe: 0 };
		for (const at of [...spots, ...f(up()).things.filter((t) => fightContent.things[t.kind]!.wet).flatMap((t) => [...rim(t), ...rim({ ...t, size: t.size + 4 })].filter((_, i) => i % 6 === 0))].filter(({ y }) => y > 71 && y < 171)) {
			const s = lit(FIRES[0]!, at);
			for (let i = 0; i < 60 * 5 && !burning(s); i++) { Object.assign(f(s).player, { ...at, safe: 1 }); s.step(STILL); }
			Object.assign(f(s).player, { ...at, safe: 0 });
			s.step(STILL);
			const { player } = f(s);
			// She's been kept out of whatever's solid, so it goes by where she really is.
			expect([at, did(f(s).happened, 'hurt')]).toEqual([at, dry(s, player) ? 1 : 0]);
			expect(s.run.log.hurtBy).toEqual(dry(s, player) ? { [`${KIND}/fire`]: 1 } : {});
			got[dry(s, player) ? 'hurt' : 'safe']++;
		}
		expect(Math.min(got.hurt, got.safe)).toBeGreaterThan(20);
	}, 60_000);
	test('she can walk to the water from anywhere in the room, however late in the fight it is', () => {
		const soonest = FIRES.reduce((a, b) => (b.fire.warns < a.fire.warns ? b : a));
		for (const at of spots) {
			const s = lit(soonest, at), pool = f(s).things.filter((t) => fightContent.things[t.kind]!.wet).flatMap((t) => rim({ ...t, size: t.size - 2 }));
			// It takes her a moment to see it, and then she goes straight there.
			for (let i = 0; i < 60 * (soonest.fire.warns + soonest.fire.burns); i++) {
				const p = f(s).player, to = pool.reduce((a, b) => (walk(p, b) < walk(p, a) ? b : a)), d = Math.hypot(to.x - p.x, to.y - p.y) || 1;
				s.step(i < 20 || !dry(s) ? STILL : { x: (to.x - p.x) / d, y: (to.y - p.y) / d });
				expect([at, s.run.log.hurtBy]).toEqual([at, {}]);
			}
		}
	}, 60_000);
	test.each(FIRES.map((fire) => [fire.stage + 1, fire] as const))('from any puddle, she can get out of the way of what comes after it in stage %i', (_, fire) => {
		for (const t of f(up()).things.filter((t) => fightContent.things[t.kind]!.wet)) {
			const s = lit(fire, t), c = new Careful(0.3);
			for (let i = 0; i < 60 * 8 && f(s).boss!.doing === 'turn'; i++) s.step(c.input(s));
			expect([t.x, s.run.log.hurtBy]).toEqual([t.x, {}]);
		}
	}, 60_000);
	test('the first in a fight has a longer warning, with nothing else going on', () => {
		for (const stage of new Set(FIRES.map((fire) => fire.stage))) {
			const s = up(stage), all = FIRES.filter((fire) => fire.stage === stage);
			const next = () => { for (let i = 0; i < 60 * 90; i++) { body(f(s))!.health = FULL * (IT.stages[stage]!.from - 0.001); f(s).player.safe = 1e6; s.step(STILL); const mark = f(s).boss!.marks.find((m) => m.do === 'fire'); if (mark) return mark; } throw new Error('It never lit one.'); };
			const first = next(), { warns, first: longer } = all[0]!.fire;
			expect(first.of).toBe(longer);
			expect(longer).toBeGreaterThan(warns + 0.5);
			// Whatever the last blow set off is over in a moment.
			let live = false;
			for (let i = 0; i < 60 * 10 && f(s).boss!.doing === 'turn'; i++) { s.step(STILL); live ||= i > 30 && f(s).things.some((t) => t.live !== null); expect(f(s).boss!.marks.filter((m) => m.do !== 'fire')).toEqual([]); }
			expect(live).toBe(false);
			expect(next().of).toBe(warns);
		}
	}, 60_000);
	test('it\'s only fire in the first stage, and after that the water goes live a good while later', () => {
		expect(FIRES.map((fire) => fire.stage)).toEqual(STAGES);
		expect(FIRES[0]!.turn).toHaveLength(1);
		for (const { turn, fire } of FIRES.slice(1)) for (const part of turn) if (part.do === 'surge') expect(part.at + part.warns).toBeGreaterThan(fire.at + fire.warns + 0.9);
	});
	test('it burns growth too, unless that\'s in the water', () => {
		const s = lit(FIRES[0]!, { x: 100, y: 150 }), pool = f(s).things.find((t) => fightContent.things[t.kind]!.wet)!, kind = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'spit')!, from = f(s).growth[0]!;
		const [wet, not] = [{ x: pool.x, y: pool.y }, { x: 440, y: 150 }].map((at, i) => ({ ...structuredClone(from), id: 9000 + i, kind, ...at, health: 50, full: 50 }));
		f(s).growth.push(wet!, not!);
		for (let i = 0; i < 60 * 5 && !burning(s); i++) { f(s).player.safe = 1e6; f(s).shots = []; Object.assign(wet!, { x: pool.x, y: pool.y, stun: 1, health: 50 }); Object.assign(not!, { x: 440, y: 150, stun: 1, health: 50 }); s.step(STILL); }
		expect([wet!.health, not!.health < 50]).toEqual([50, true]);
	});
});

describe('its arms', () => {
	const { notes, rows } = art.places[fightContent.rooms[END]!.theme!]![KIND]!, arms = armsOf(notes), room = fightContent.rooms[END]!, at = { x: room.lair!.x - Number(notes.root![0]), y: room.lair!.y - Number(notes.root![1]) };
	const strike = (x: number): Blow => ({ do: 'strike', x, y: 140, reach: 28, left: 0.9, of: 0.9 }), sweep = (speed: number): Blow => ({ do: 'sweep', x: speed > 0 ? 0 : room.width, y: 140, deep: 40, speed, left: 0.9, of: 0.9 });
	test('go off the edge of any screen there is, at rest and while they\'re busy', () => {
		const poses: Pose[] = [AT_REST, { ...AT_REST, back: 1 }, { ...AT_REST, flung: 1 }, { ...AT_REST, aim: { x: 30, y: 150 }, flung: 1 }, { ...AT_REST, aim: { x: 490, y: 150 }, back: 1 }];
		// A small phone, the tallest there is, and the widest.
		for (const [width, height] of [[379, 174], [426, 196], [512, 384], [640, 180], [1280, 180]] as const) for (const x of [0, Math.max(0, room.width - width), (room.width - width) / 2]) for (const arm of arms) for (const pose of poses) {
			const screen = { x, y: (180 - height) / 2, width, height }, end = reach(arm, at, room.width, screen, pose)[3], { thick } = arm;
			expect(arm.off === 'top' ? end.y < screen.y - thick : arm.off === 'left' ? end.x < Math.min(0, screen.x) - thick : end.x > Math.max(room.width, screen.x + width) + thick).toBe(true);
		}
	});
	test('leave its body from where it\'s drawn', () => { for (const { x, y } of arms) expect(rows[y]!.slice(x - 2, x + 3)).toMatch(/[^.]/); });
	test('each do one thing at a time, and a sweep is the arm on the side it comes from', () => {
		const busy: number[] = [];
		for (const x of [300, 310, 100, 290]) busy.push(armFor(strike(x), arms, at.x, busy));
		expect(new Set(busy).size).toBe(4);
		expect(busy.every((i) => arms[i]!.off === 'top')).toBe(true);
		expect([sweep(300), sweep(-300)].map((m) => arms[armFor(m, arms, at.x, busy)]!.off)).toEqual(['left', 'right']);
	});
	test('mark only what they hit, and the lowest sweep leaves nothing under it that looks like a way out', () => {
		const at = (y: number) => under({ ...sweep(300), y } as Extract<Blow, { do: 'sweep' }>, room.bottom);
		expect(at(140)).toBe(160);
		expect(at(room.bottom - 21)).toBe(room.bottom - 1);
		expect(at(room.bottom - 20)).toBeGreaterThan(230);
	});
	test.each([2, 8])('work for one with %i of them', (n) => {
		const some: Arm[] = Array.from({ length: n }, (_, i) => ({ x: i, y: 1, off: 'top', at: i * 30, thick: 8 })), busy: number[] = [];
		for (const m of [strike(100), strike(110), sweep(300), sweep(-300)]) { const i = armFor(m, some, 0, busy); expect(some[i]).toBeDefined(); busy.push(i); }
		expect(new Set(busy).size).toBe(Math.min(n, 4));
	});
});

test('an attack it\'s started waits with everything else when she\'s down to her last cell and that stops it all', () => {
	const s = up(), p = f(s).player, freezes = Object.keys(fightContent.powers).find((id) => fightContent.powers[id]!.gives.freeze)!;
	s.run.powers = { [freezes]: 1 };
	s.run.health = 2;
	Object.assign(p, { safe: 0, fire: 1e6 });
	const hits = (left: number) => ({ do: 'strike' as const, x: p.x, y: p.y, reach: 30, left, of: 1 });
	f(s).boss!.marks = [hits(0.01), hits(1.5)];
	run(s, 4);
	expect(s.run.health).toBe(1);
	expect(f(s).boss!.marks).toHaveLength(2);
	run(s, 3);
	expect(s.run.health).toBe(0);
});

describe('leaving it', () => {
	test('isn\'t something she does with her last health gone, on the very step she\'d have been through', () => {
		const s = up(), at = spot({ content: fightContent, fight: f(s) }, WAY);
		Object.assign(f(s).player, { x: at.x, y: 150, safe: 0 });
		Object.assign(f(s).boss!, { leaving: 10, marks: [{ do: 'strike', x: at.x, y: 150, reach: 60, left: 0.001, of: 1 }] });
		s.run.health = 1;
		s.step(PUSH);
		expect([s.run.health, f(s).over]).toEqual([0, 'down']);
	});
	test('and the test page\'s way there gives whatever comes with its powers', () => {
		const cells = (id: string) => fightContent.powers[id]!.gives.health ?? 0, extra = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => {
			const s = start(RIVET, { home: stations.find((id) => id !== ID)!, lit: [ID], tools: had, tool: BOOTS, seed }, fightContent), { full } = s.run;
			s.run.at = where(stations.indexOf(ID));
			toEnd(s);
			const more = Object.keys(s.run.powers).reduce((sum, id) => sum + cells(id), 0);
			expect([s.run.full, s.run.health]).toEqual([full + more, full + more]);
			return more;
		});
		expect(Math.max(...extra)).toBeGreaterThan(0);
	});
	test('takes half a second\'s push at the way out', () => {
		const s = up(), at = spot({ content: fightContent, fight: f(s) }, WAY), way = { x: at.x, y: 150, safe: 1e6 };
		Object.assign(f(s).player, way);
		run(s, 0.3, PUSH);
		run(s, 0.1);
		expect(f(s).over).toBeNull();
		Object.assign(f(s).player, way);
		run(s, 0.4, PUSH);
		expect(f(s).room).toBe(END);
		run(s, 0.3, PUSH);
		expect(f(s).room).not.toBe(END);
	});
	test('puts it back to sleep with all its health, and the nests stay gone', () => {
		const s = up(1);
		run(s, 1);
		leaveRoom(s.run, f(s));
		goIn(fightContent, s.run, END, WAY);
		expect([nests(s), body(f(s)), awake(f(s)), f(s).nests]).toEqual([[], undefined, false, 0]);
		Object.assign(f(s).player, { x: 300, y: 132, safe: 1e6 });
		for (let i = 0; i < 600 && !body(f(s)); i++) s.step(STILL);
		expect([body(f(s))!.health, f(s).boss!.stage]).toEqual([FULL, 0]);
	});
	test('and so does closing the page, partway up or partway through', () => {
		for (const s of [there(), up(1)]) {
			if (nests(s).length) burn(s);
			const again = wake(s);
			expect([f(again).kind, burnt(again.run, ID), beaten(fightContent, again.run, ID)]).toEqual(['stop', true, false]);
			again.run.beyond = { place: ID, seconds: 0, taken: [], rooms: {} };
			goIn(fightContent, again.run, END, WAY);
			expect([nests(again).length, f(again).boss!.wakes]).toEqual([0, null]);
		}
	});
	test('someone who cleared the place before there was anything to wake still gets it, and it stays beaten', () => {
		expect(there({ opened: [ID] }).run.fight!.boss).toMatchObject({ kind: KIND, wakes: null });
		const s = there({ opened: [ID, MARK] });
		expect([f(s).boss, f(s).growth]).toEqual([null, []]);
		Object.assign(f(s).player, { x: 300, y: 132 });
		s.step({ ...STILL, overhead: true });
		run(s, 5);
		expect([f(s).growth, f(s).over, s.run.found]).toEqual([[], null, []]);
	});
});

describe('the check catches', () => {
	const say = (change: (c: FightContent, it: typeof IT, room: Room, place: Beyond) => void) => { const c = structuredClone(fightContent) as FightContent; change(c, c.enemies[KIND]!.behavior as typeof IT, c.rooms[END]!, c.beyond[ID]!); return [...checkFight(c, REAL), ...checkBeyond(c, [...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)))].join('\n'); };
	test.each<[string, Parameters<typeof say>[0], string]>([
		['a warning nobody could act on', (_, it) => { (it.stages[0]!.turns[0]![0] as { warns: number }).warns = 0.3; }, 'needs a longer warning'],
		['a fire she couldn\'t get to the water in time for', (_, it) => { for (const t of it.stages[0]!.turns.flat()) if (t.do === 'fire') t.warns = 2; }, 'needs a longer warning'],
		['a first one that\'s shorter than the rest', (_, it) => { for (const t of it.stages[0]!.turns.flat()) if (t.do === 'fire') t.first = t.warns - 0.1; }, 'and not a shorter one'],
		['a fire with no water to stand in', (_, __, room) => { room.things = room.things.filter((t) => !fightContent.things[t.thing!]?.wet); }, 'has no water to stand in'],
		['an arm that lands while she can\'t leave the water', (_, it) => { it.stages[0]!.turns.find((t) => t[0]!.do === 'fire')!.push({ do: 'strike', at: 2.4, warns: 0.9, reach: 28 }); }, 'with the floor on fire all round her'],
		['water that goes live as the floor catches', (_, it) => { it.stages[0]!.turns.find((t) => t[0]!.do === 'fire')!.push({ do: 'surge', at: 2.7, warns: 0.6 }); }, 'too soon after the floor catches fire'],
		['one with no name', (c) => { delete (c.enemies[KIND] as { name?: string }).name; }, 'needs a name'],
		['a name that\'s too long', (c) => { c.enemies[KIND]!.name = 'x'.repeat(20); }, '19 is the most'],
		['stages the wrong way round', (_, it) => { it.stages.reverse(); }, 'its stages start from 1'],
		['one in a room with no nests', (_, __, room) => { delete room.nests; }, 'a boss sleeps until the nests are gone'],
		['one nobody would ever meet', (_, __, ___, place) => { delete place.boss; }, 'never found anywhere'],
		['something small where a boss should be', (_, __, ___, place) => { place.boss = 'crawler'; }, 'isn\'t a boss'],
		['one there\'s no file for', (_, __, ___, place) => { place.boss = 'nobody'; }, 'no enemy called "nobody"'],
		['one with nowhere to be', (_, __, room) => { delete room.lair; }, 'needs a "lair"'],
		['one that\'s off the floor', (_, __, room) => { room.lair!.x = room.width + 1; }, 'its lair is outside it'],
		['pay that isn\'t anything', (c) => { c.enemies[KIND]!.pays!.also = [{ find: 'nothing-like-it', worth: 1 }]; }, 'nothing-like-it'],
		['pay for something small', (c) => { c.enemies.crawler!.pays = { powers: 1, also: [] }; }, 'only a boss']
	])('%s', (_, change, expected) => expect(say(change)).toContain(expected));
});

/** How the end of a place is drawn: what of its boss is on the wall, and what's part of the fight. */
const drawn = (content: FightContent, place = ID, all = art) => dress(all, { kind: 'beyond', theme: content.rooms[END]!.theme, ways: [], boss: bossIn(content, place, END) } as unknown as Where, there().run)!;
const walls = (content: FightContent, place = ID) => drawn(content, place).layout.also!.filter((a) => [KIND, content.beyond[place]!.boss].includes(a.draw)).length, looms = (content: FightContent, place = ID, all = art) => drawn(content, place, all).boss;

describe('until it\'s in the game', () => {
	/** The same content with it hidden, or not, whatever its file says today. */
	const with_ = (hidden: boolean) => ({ ...fightContent, enemies: { ...fightContent.enemies, [KIND]: { ...fightContent.enemies[KIND]!, hidden } } });
	const off = with_(true), on = with_(false);
	const here = (s: Shift) => ({ s, had: structuredClone({ found: s.run.found.length, skips: s.run.skips }) });
	const finish = (content: FightContent) => {
		const { s, had } = here(there({}, undefined, content));
		for (const e of nests(s)) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		const happened = run(s, 1);
		return { s, happened, got: { found: s.run.found.length - had.found, skips: s.run.skips - had.skips } };
	};
	test('the nests are the end of it: it pays what the place pays, and saves only the place', () => {
		const { s, happened, got } = finish(off), { powers, finds, skips } = PLACE.pays!;
		expect([did(happened, 'stir'), did(happened, 'lit'), f(s).over, f(s).boss]).toEqual([0, 1, 'cleared', null]);
		expect(got).toEqual({ found: finds, skips });
		expect(s.run.opened).toEqual([ID]);
		expect(beaten(off, s.run)).toBe(true);
		run(s, 2.5);
		expect(s.run).toMatchObject({ phase: 'choose', more: powers });
		expect([bossOf(off, ID), worth(off, ID)]).toEqual([undefined, { powers, finds, skips, also: [] }]);
	});
	test('and a place that\'s cleared stays cleared, however near she goes and whatever goes over', () => {
		const s = there({ opened: [ID] }, undefined, off);
		Object.assign(f(s).player, { x: 300, y: 132 });
		s.step({ ...STILL, overhead: true });
		run(s, 6);
		expect([f(s).boss, f(s).growth, f(s).over, s.run.opened, s.run.found]).toEqual([null, [], null, [ID], []]);
	});
	test('once it is, the nests wake it, it adds to the pay, and whoever had cleared the place gets it too', () => {
		const { s, happened, got } = finish(on), { pays } = on.enemies[KIND]!;
		expect([did(happened, 'stir'), did(happened, 'lit'), f(s).over, awake(f(s))]).toEqual([1, 0, null, true]);
		expect(got).toEqual({ found: 0, skips: 0 });
		expect(worth(on, ID)).toEqual({ ...PLACE.pays!, powers: PLACE.pays!.powers + pays!.powers, also: pays!.also });
		expect(f(there({ opened: [ID] }, undefined, on)).boss).toMatchObject({ kind: KIND, wakes: null });
	});
	test('either way the content is sound', () => { for (const c of [off, on]) expect([...checkFight(c, REAL), ...checkBeyond(c, [...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)))]).toEqual([]); });
	test('the wall has it as a drawing until then, and after that it\'s only drawn while it\'s alive', () => {
		expect([walls(off), looms(off)]).toEqual([1, undefined]);
		expect(walls(on)).toBe(0);
		expect(looms(on)).toMatchObject({ draw: KIND });
	});
});

describe('trouble at the station', () => {
	const LIVE = Object.keys(published.shifts.alerts).find((id) => published.shifts.alerts[id]!.shorts)!, all = Object.keys(published.beyond).filter((id) => bossOf(published, id)).flatMap((id) => { const place = published.beyond[id]!; return Object.keys({ ...place.rooms, ...place.turns?.rooms }).map((room) => [id, room] as const); });
	const calm = ([id, room]: readonly [string, string]) => !!published.rooms[room]!.quiet || !!bossIn(published, id, room), into = (id: string, room: string, opened: string[] = []) => {
		const s = arrive(id, published, { opened, alerts: [{ kind: LIVE, stations: [id] }] });
		s.run.beyond ??= { place: id, seconds: 0, taken: [], rooms: {} };
		goIn(s.content, s.run, room, Object.keys(published.beyond[id]!.rooms[room] ?? {})[0] as Way ?? 'right', f(s).player);
		return s;
	};
	test.each(all.filter(calm))('at %s puts no live patches in %s, before or after', (id, room) => {
		for (const opened of [[], [id, bossMark(id, bossOf(published, id)!)]]) {
			const s = into(id, room, opened);
			Object.assign(f(s), { growth: [], nextWave: 1e6 });
			s.run.health = s.run.full = 9;
			expect(f(s).shorts).toBe(false);
			if (opened.length) { run(s, 70); expect(s.run.health).toBe(9); }
		}
	});
	test.each(all.filter((one) => !calm(one)))('at %s still does in %s', (id, room) => expect(f(into(id, room)).shorts).toBe(true));
});

describe('a boss is its place\'s, and not its room\'s', () => {
	const OTHER = stations.find((id) => id !== ID && !beyondAt(fightContent, id))!, NEXT = 'another-boss';
	/** Another station with the very same rooms under it, and this in the end of them. */
	const also = (boss?: string): FightContent => ({
		...fightContent, enemies: { ...fightContent.enemies, [NEXT]: { ...fightContent.enemies[KIND]!, name: 'Another', pays: { powers: 2, also: [] } } },
		beyond: { ...fightContent.beyond, [OTHER]: { ...PLACE, boss } }
	});
	const at = (content: FightContent, place: string) => {
		const s = there({ lit: [ID, OTHER] }, undefined, content);
		s.run.at = where(stations.indexOf(place));
		s.run.beyond = { place, seconds: 0, taken: [], rooms: {} };
		goIn(content, s.run, END, WAY);
		return s;
	};
	test('two stations with the same rooms each have their own, with its own pay', () => {
		const c = also(NEXT);
		expect([at(c, ID), at(c, OTHER)].map((s) => f(s).boss!.kind)).toEqual([KIND, NEXT]);
		expect([worth(c, ID).powers, worth(c, OTHER).powers]).toEqual([PLACE.pays!.powers + 1, PLACE.pays!.powers + 2]);
	});
	test('and one with none has only its nests, with nothing on the wall that looks like more', () => {
		const c = also(), s = at(c, OTHER);
		expect([bossOf(c, OTHER), f(s).boss, bossOf(c, ID)]).toEqual([undefined, null, KIND]);
		expect([walls(c, OTHER), looms(c, OTHER)]).toEqual([0, undefined]);
		f(s).growth = f(s).growth.filter((e) => e.nest);
		f(s).nextWave = 1e6;
		expect(did(burn(s), 'lit')).toBe(1);
		expect(s.run.opened).toEqual([OTHER]);
	});
	test('each stands on the room\'s spot by its own drawing\'s notes', () => {
		const c = also(NEXT), theme = fightContent.rooms[END]!.theme!, lair = fightContent.rooms[END]!.lair!, theirs = { rows: ['kk', 'kk'], notes: { root: [1, 2], eyes: [0, 0], arm1: [0, 1, 'top', -3, 4], arm2: [1, 1, 'right', 2, 4], skin: ['k', 'd', 'p'], foot: [2], see: [40, 1, 1] } };
		expect([...checkGrowth(art, c, {})].join()).toContain(`[${NEXT}]: it's the boss at ${OTHER}, and there's no drawing of it`);
		const drawn = { ...art, places: { ...art.places, [theme]: { ...art.places[theme]!, [NEXT]: theirs } } };
		expect(checkGrowth(drawn, c, {})).toEqual([]);
		expect(looms(c, OTHER, drawn)).toEqual({ draw: NEXT, x: lair.x - 1, y: lair.y - 2 });
		const noted = (notes: Notes) => checkGrowth({ ...drawn, places: { ...drawn.places, [theme]: { ...drawn.places[theme]!, [NEXT]: { ...theirs, notes } } } }, c, {}).join(), { arm1, arm2: _, ...rest } = theirs.notes;
		expect(noted(rest)).toContain('needs an "arm1" note');
		for (const arm of [['top', 1, 1, 2, 4], [0, 1, 'under', 2, 4], [0, 1, 'top', 2]]) expect(noted({ ...rest, arm1: arm })).toContain('arm1 is a column and a row');
		expect(noted({ ...rest, arm1 })).toBe('');
	});
});

/** One that's holding a room at home, inside a train, as she meets it. */
describe.each(Object.entries(HELD))('the one in %s', (room) => {
	const kind = fightContent.rooms[room]!.boss!, { health: full, behavior: does } = fightContent.enemies[kind]!, its = does as typeof IT, inside = its.inside!, stages = its.stages.map((_, i) => i), all = its.stages.flatMap(({ turns }, stage) => turns.map((turn, n) => ({ stage, n, turn })));
	/** Awake, in the middle of the room, and at the start of this stage. */
	const facing = (stage = 0, seed = 3) => {
		const s = meet(room, seed, 'rivet-gun', 'nothing');
		Object.assign(f(s).player, { x: f(s).width / 2, y: 132, safe: 1e6 });
		for (let i = 0; i < 600 && !body(f(s)); i++) s.step(STILL);
		if (stage) { body(f(s))!.health = full * its.stages[stage]!.from - 0.01; while (f(s).boss!.stage !== stage || f(s).boss!.doing === 'drinks') s.step(STILL); while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); }
		return s;
	};
	/** As it is, but no nearer to its end. */
	const keep = (s: Shift, stage: number) => { body(f(s))!.health = full * its.stages[stage]!.from - 0.01; f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id); };
	const kill = (s: Shift) => { while (!isOut(f(s))) s.step(STILL); body(f(s))!.health = 0.01; Object.assign(body(f(s))!, { rust: 1, rusting: 1 }); };

	test('it waits at its window until she\'s well in, moves along one when it\'s seen her, and only then wakes', () => {
		const s = meet(room, 3, 'rivet-gun', 'nothing'), saw: string[] = [];
		run(s, 3);
		expect([f(s).boss!.within!.pane, awake(f(s)), f(s).over]).toEqual([inside.waits, false, null]);
		for (let i = 0; i < 600 && !awake(f(s)); i++) { s.step({ x: 1, y: 0 }); saw.push(...f(s).happened.filter((h) => ['looks', 'stir', 'voice'].includes(h.type)).map((h) => h.type)); }
		expect(saw).toEqual(['looks', 'stir', 'voice']);
	});
	test.each(stages)('someone who only walks can get out of the way of everything in stage %i', (stage) => {
		const s = facing(stage), careful = new Careful(0.3);
		let n = 0;
		f(s).player.safe = 0;
		for (let t = 0; t < 60 * 26; t++) { keep(s, stage); s.run.health = s.run.full; s.step(careful.input(s)); n += did(f(s).happened, 'hurt'); }
		expect(n).toBeLessThanOrEqual(1);
	}, 90_000);
	test('its eyes go one window at a time, and they\'re at the door that opens well before the chime\'s done', () => {
		const s = facing(), at: number[] = [f(s).boss!.within!.pane];
		let opened = 0, chimed = Infinity;
		for (let i = 0; i < 60 * 40; i++) {
			keep(s, 0);
			s.step(STILL);
			const { boss, happened } = f(s), w = boss!.within!;
			if (w.pane !== at.at(-1)) at.push(w.pane);
			if (did(happened, 'chime')) { chimed = f(s).time; expect(w.pane).toBe(by(inside, w.out!.x)); }
			if (happened.some((h) => h.type === 'opens')) { opened++; expect(f(s).time - chimed).toBeGreaterThan(1); }
		}
		for (const [i, to] of at.entries()) if (i) expect(Math.abs(to - at[i - 1]!)).toBe(1);
		expect(opened).toBeGreaterThan(3);
		expect(new Set(at).size).toBeGreaterThan(2);
	});
	test('it can only be hurt while it\'s leaning out', () => {
		const s = facing(), [out, away] = [{ steps: 0, lost: 0 }, { steps: 0, lost: 0 }];
		for (let i = 0; i < 60 * 30; i++) { const e = body(f(s))!, was = e.health, when = isOut(f(s)) ? out : away; f(s).player.charge = 1; s.step({ x: Math.floor(i / 20) % 4 ? 0 : i % 40 < 20 ? 1 : -1, y: 0, special: true }); when.steps++; when.lost += was - body(f(s))!.health; }
		expect(away.steps).toBeGreaterThan(300);
		expect(away.lost).toBe(0);
		expect(out.lost).toBeGreaterThan(20);
	});
	test('it leans out in every turn, and there\'s somewhere clear to stand and hit it from for a good while, away from her thumbs', () => {
		const { width, top, bottom, lair } = fightContent.rooms[room]!;
		for (const { stage, n, turn } of all) for (const x of leans(turn)!.wide ? [lair!.x] : outOf(inside, { width })) {
			const { warns, lasts } = leans(turn)!, way = x < width / 2 ? 1 : -1;
			let best = 0;
			for (let px = Math.max(20, x - 110); px <= Math.min(width - 20, x + 110); px += 6) for (let y = top + 34; y < bottom - 4; y += 6) {
				// Her thumbs have the bottom corners.
				if (y > bottom - 40 && (px < 110 || px > width - 130)) continue;
				const lands = turn.flatMap((part) => (part.do === 'strike' && part.on && Math.hypot(px - (x + part.on[0] * way), (y - top - part.on[1]) / FLAT) < part.reach + 4 ? [part.at + part.warns] : part.do === 'sweep' && part.down !== undefined && Math.abs(y - top - part.down) < part.deep / 2 + 4 ? [part.at + part.warns, part.at + part.warns + width / part.speed] : [])).filter((t) => t < warns + lasts).sort((a, b) => a - b), times = [warns, ...lands.filter((t) => t > warns), warns + lasts];
				best = Math.max(best, ...times.slice(1).map((t, i) => t - times[i]!));
			}
			expect([stage, n, x, best > 1.6]).toEqual([stage, n, x, true]);
		}
	});
	test('nothing it marks is on the floor for less than anybody can act on, and where there are more of them at once there\'s time to walk clear of them all', () => {
		const { width, top, bottom, lair } = fightContent.rooms[room]!, reacts = 0.35;
		for (const { stage, n, turn } of all) for (const x of leans(turn)!.wide ? [lair!.x] : outOf(inside, { width })) {
			const way = x < width / 2 ? 1 : -1, marks = turn.flatMap((part) => (part.do === 'strike' || part.do === 'sweep' ? [part] : []));
			for (const m of marks) expect(m.warns, `${stage} ${n}`).toBeGreaterThanOrEqual(0.9);
			const hits = (m: (typeof marks)[number], at: { x: number; y: number }) => (m.do === 'sweep' ? Math.abs(at.y - top - m.down!) < m.deep / 2 + 1 : !!m.on && Math.hypot(at.x - (x + m.on[0] * way), (at.y - top - m.on[1]) / FLAT) < m.reach + 1);
			const floor = Array.from({ length: Math.ceil((width - 20) / 6) }, (_, i) => Array.from({ length: Math.ceil((bottom - top - 5) / 6) }, (_, j) => ({ x: 10 + i * 6, y: top + 4 + j * 6 }))).flat();
			for (const m of marks) {
				const lands = m.at + m.warns, same = marks.filter((o) => Math.abs(o.at + o.warns - lands) < 0.3), clear = floor.filter((at) => !same.some((o) => hits(o, at)));
				for (const at of floor) if (hits(m, at)) expect(Math.min(...clear.map((to) => walk(at, to))) + reacts, `${stage} ${n} ${m.at} ${at.x} ${at.y}`).toBeLessThan(m.warns);
			}
		}
	});
	test('its arms go round its face and in under its chin, so there\'s always something to shoot at', () => {
		const { width, lair } = fightContent.rooms[room]!;
		for (const { turn } of all) for (const x of leans(turn)!.wide ? [lair!.x] : outOf(inside, { width })) for (const from of inside.doors) if (leans(turn)!.wide || from !== x) for (const to of [x - 60, x - 20, x, x + 20, x + 60, x + 120]) {
			const wide = leans(turn)!.wide ?? 0, { half } = wide ? FACE.whole : FACE.lean, down = beside({ x, wide }, to, from) ?? to;
			expect(Math.abs(down - x)).toBeGreaterThan(half + 8);
		}
	});
	test('she gets to choose a power after each stage but the last, and it goes on from where it was', () => {
		const s = facing(), chose: number[] = [];
		for (const stage of stages.slice(1)) {
			body(f(s))!.health = full * its.stages[stage]!.from - 0.01;
			for (let i = 0; i < 60 * 12 && s.run.phase === 'fight'; i++) s.step(STILL);
			expect([s.run.phase, f(s).boss!.stage, s.run.offers.length]).toEqual(['choose', stage, 3]);
			const before = body(f(s))!.health;
			s.choose(s.run.offers[0]!);
			expect([s.run.phase, body(f(s))!.health]).toEqual(['fight', before]);
			chose.push(Object.keys(s.run.powers).length);
		}
		expect(chose).toEqual(stages.slice(1).map((_, i) => i + 1));
	});
	test('what climbs out is never a crowd, and it brings a cell', () => {
		const s = facing(1);
		let most = 0, came = 0;
		for (let i = 0; i < 60 * 40; i++) { const small = [...f(s).growth.filter((e) => e.id !== f(s).boss!.id), ...f(s).coming]; most = Math.max(most, small.length); came += f(s).coming.some((c) => 'got' in c && c.got) ? 1 : 0; body(f(s))!.health = full * its.stages[1]!.from - 0.01; s.step(STILL); }
		expect(came).toBeGreaterThan(0);
		expect(most).toBeLessThanOrEqual(12);
	});
	test('once it\'s dead the lights come on, the chime goes, the doors shut, the train leaves, and the room\'s hers', () => {
		const s = facing(2), saw: string[] = [];
		kill(s);
		let dead = 0;
		for (let i = 0; i < 60 * 25 && f(s).room === room; i++) { s.step(STILL); if (f(s).boss?.gone !== undefined) dead += 1 / 60; saw.push(...f(s).happened.map((h) => h.type).filter((t) => ['gives', 'glows', 'chime', 'shuts', 'starts', 'lit', 'hurt'].includes(t))); }
		expect(saw).toEqual(['gives', 'glows', 'chime', 'shuts', 'starts', 'lit']);
		expect(dead).toBeGreaterThan(its.leaves!.gone - 0.1);
		expect(fightContent.rooms[f(s).room]!.before).toBe(room);
	});
	test('it goes on from where it was in a save, and the same start always goes the same way', () => {
		const s = facing(1), again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
		for (const one of [s, again]) { const bot = new Bot(4, 0.5); for (let i = 0; i < 60 * 20 && one.run.phase === 'fight'; i++) one.step(bot.input(one)); }
		expect(JSON.stringify(again.run)).toBe(JSON.stringify(s.run));
	});
	// Whatever's found on the line behind it, she hasn't got yet.
	const past = (weapon: string) => lines.get(HELD[room]!)!.line.stations.some((s) => s.id === published.weapons[weapon]!.from);
	test.each(['nothing', 'everything'].flatMap((owns, j) => WEAPONS.filter((id, w) => w !== 1 - j && !past(id)).map((w) => [w, owns] as const)))('it can be beaten with %s and %s from the workbench, and not in a moment', (weapon, owns) => {
		const won = [1, 2, 3, 4].map((seed) => bout(room, seed, weapon, owns, new Bot(seed, 1))).find((b) => b.won);
		expect(won).toBeDefined();
		expect(won!.seconds).toBeGreaterThan(55);
	}, 90_000);
	test.each<[string, (it: typeof IT, room: Room, c: FightContent) => void, string]>([
		['a turn it never leans out in', (it) => { it.stages[0]!.turns[0]!.shift(); }, 'never leans out'],
		['an arm that comes down off the floor', (it) => { (it.stages[0]!.turns[0]!.find((p) => p.do === 'strike') as { on: number[] }).on = [0, 400]; }, 'is off the floor'],
		['a window that isn\'t there', (it) => { it.inside!.waits = 9; }, 'there are only'],
		['a train that\'s gone before its doors are shut', (it) => { it.leaves!.gone = 1; }, 'in that order'],
		['one that\'s inside nothing', (it) => { delete it.inside; }, 'only a boss that\'s "inside" something'],
		['one with nowhere to be', (_, r) => { delete r.lair; }, 'needs a "lair"'],
		['something small', (_, r) => { r.boss = 'crawler'; }, 'isn\'t a boss']
	])('the check catches %s', (_, change, expected) => { const c = structuredClone(fightContent) as FightContent; change(c.enemies[kind]!.behavior as typeof IT, c.rooms[room]!, c); expect(checkFight(c, REAL).join('\n')).toContain(expected); });
	test('and a drawing that\'s missing', () => {
		const theme = fightContent.rooms[room]!.theme!, { lean: _, ...rest } = art.places[theme]!;
		expect(checkGrowth(art, fightContent, {}).join()).not.toContain(theme);
		expect(checkGrowth({ ...art, places: { ...art.places, [theme]: rest } }, fightContent, {}).join()).toContain(`${theme} [lean]`);
	});
});
