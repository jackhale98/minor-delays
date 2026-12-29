import { describe, expect, test } from 'vitest';
import { owned } from '../src/bots/balance.ts';
import { Bot } from '../src/bots/bot.ts';
import { checkBeyond } from '../src/content/beyond.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent as published, REAL } from '../src/content/index.ts';
import { withBosses } from '../src/play/trial.ts';
import { beaten, burnt, goIn, leaveRoom, spot } from '../src/rules/beyond.ts';
import { awake, body, bossIn, bossMark, bossOf, seen, vigor, worth } from '../src/rules/boss.ts';
import { checkGrowth } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { dress } from '../src/drawing/dress.ts';
import type { Where } from '../src/drawing/rooms.ts';
import type { Behavior, Beyond, Door, FightContent, Room, Way } from '../src/rules/content.ts';
import { Shift } from '../src/rules/shift.ts';
import { inside } from '../src/rules/surroundings.ts';
import { Careful } from './careful.ts';
import { did, f, line, places, run, start, stations, STILL } from './rules.ts';

// As on the test page, where every boss there is can be woken.
const fightContent = withBosses(published);
const [ID, PLACE] = Object.entries(fightContent.beyond).find(([id]) => bossOf(fightContent, id))!, END = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.fits === 'end')!, KIND = bossOf(fightContent, ID)!, MARK = bossMark(ID, KIND);
const { behavior, health: FULL } = fightContent.enemies[KIND]!, IT = behavior as Extract<Behavior, { do: 'boss' }>, STAGES = IT.stages.map((_, i) => i);
const had = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), BOOTS = had.find((id) => fightContent.tools[id]!.gives.boots)!, TOOLS = [null, ...Object.keys(fightContent.tools).filter((id) => !fightContent.tools[id]!.hidden)];
const [WAY] = Object.entries(PLACE.rooms[END]!).find(([, d]) => d.to && !d.by)! as [Way, Door], PUSH = { x: WAY === 'left' ? -1 : 1, y: 0 };

type More = Partial<Parameters<typeof start>[1]>;
/** Just inside the room it's in, with every nest there and nothing else about. */
function there(more: More = {}, weapon = Object.keys(fightContent.weapons)[0]!, content = fightContent): Shift {
	const s = start(weapon, { home: stations.find((id) => id !== ID)!, lit: [ID], tools: had, tool: BOOTS, ...more }, content);
	s.run.at = stations.indexOf(ID);
	s.run.been.push(s.run.at);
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
const wake = (s: Shift, opened = s.run.opened) => Shift.wake(fightContent, JSON.parse(JSON.stringify(s.camp())), { kind: 'day', line: line.id, stations, minutes: line.minutes, places, lit: [ID], tools: had, tool: BOOTS, opened: [...opened] })!;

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
		expect(s.run).toMatchObject({ health: s.run.full, skips: skips + PLACE.pays.skips, opened: [ID, MARK] });
		expect(s.run.found).toHaveLength(found.length + PLACE.pays.finds + fightContent.enemies[KIND]!.pays!.also.length);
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
	test.each(STAGES.flatMap((stage) => [BOOTS, null].map((tool) => [stage + 1, tool ? 'the boots' : 'nothing', stage, tool] as const)))('someone who only walks can get out of the way of everything in stage %i, with %s', (_, __, stage, tool) => {
		const s = up(stage, { tool });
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
	test.each(Object.keys(fightContent.weapons).flatMap((w) => TOOLS.flatMap((tool) => ['nothing', 'everything'].map((owns) => [w, tool, owns] as const))))('it can be beaten with %s, %s and %s from the workbench', (weapon, tool, owns) => {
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
			const s = up(0, { tool }), pool = f(s).things.find((t) => fightContent.things[t.kind]!.wet)!;
			Object.assign(f(s), { boss: { ...f(s).boss!, doing: 'turn', turn: IT.stages[0]!.turns.findIndex((t) => t[0]!.do === 'surge'), since: 0, done: 0 } });
			Object.assign(f(s).player, { x: pool.x, y: pool.y, charge: 0, safe: 0 });
			expect(inside(pool, f(s).player)).toBe(true);
			let hurt = 0, charged = false;
			for (let i = 0; i < 60 * 2 && !hurt; i++) { Object.assign(f(s).player, { x: pool.x, y: pool.y }); s.step(STILL); hurt = s.run.log.hurtBy[pool.kind] ?? 0; charged ||= f(s).player.charge === 1; }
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
		for (let i = 0; i < 60 * (IT.feeds - 0.2); i++) { s.step(STILL); expect(f(s).boss!.marks.filter((m) => m.left > 0)).toEqual([]); }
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

describe('leaving it', () => {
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
	const say = (change: (c: FightContent, it: typeof IT, room: Room, place: Beyond) => void) => { const c = structuredClone(fightContent) as FightContent; change(c, c.enemies[KIND]!.behavior as typeof IT, c.rooms[END]!, c.beyond[ID]!); return [...checkFight(c, REAL), ...checkBeyond(c, stations)].join('\n'); };
	test.each<[string, Parameters<typeof say>[0], string]>([
		['a warning nobody could act on', (_, it) => { (it.stages[0]!.turns[0]![0] as { warns: number }).warns = 0.3; }, 'needs a longer warning'],
		['one with no name', (c) => { delete (c.enemies[KIND] as { name?: string }).name; }, 'needs a name'],
		['a name that\'s too long', (c) => { c.enemies[KIND]!.name = 'x'.repeat(19); }, '18 is the most'],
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
		const { s, happened, got } = finish(off), { powers, finds, skips } = PLACE.pays;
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
		expect(worth(on, ID)).toEqual({ ...PLACE.pays, powers: PLACE.pays.powers + pays!.powers, also: pays!.also });
		expect(f(there({ opened: [ID] }, undefined, on)).boss).toMatchObject({ kind: KIND, wakes: null });
	});
	test('either way the content is sound', () => { for (const c of [off, on]) expect([...checkFight(c, REAL), ...checkBeyond(c, stations)]).toEqual([]); });
	test('the wall has it as a drawing until then, and after that it\'s only drawn while it\'s alive', () => {
		expect([walls(off), looms(off)]).toEqual([1, undefined]);
		expect(walls(on)).toBe(0);
		expect(looms(on)).toMatchObject({ draw: KIND });
	});
});

describe('a boss is its place\'s, and not its room\'s', () => {
	const OTHER = stations.find((id) => id !== ID && !fightContent.beyond[id])!, NEXT = 'another-boss';
	/** Another station with the very same rooms under it, and this in the end of them. */
	const also = (boss?: string): FightContent => ({
		...fightContent, enemies: { ...fightContent.enemies, [NEXT]: { ...fightContent.enemies[KIND]!, name: 'Another', pays: { powers: 2, also: [] } } },
		beyond: { ...fightContent.beyond, [OTHER]: { ...PLACE, boss } }
	});
	const at = (content: FightContent, place: string) => {
		const s = there({ lit: [ID, OTHER] }, undefined, content);
		s.run.at = stations.indexOf(place);
		s.run.beyond = { place, seconds: 0, taken: [], rooms: {} };
		goIn(content, s.run, END, WAY);
		return s;
	};
	test('two stations with the same rooms each have their own, with its own pay', () => {
		const c = also(NEXT);
		expect([at(c, ID), at(c, OTHER)].map((s) => f(s).boss!.kind)).toEqual([KIND, NEXT]);
		expect([worth(c, ID).powers, worth(c, OTHER).powers]).toEqual([PLACE.pays.powers + 1, PLACE.pays.powers + 2]);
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
		const c = also(NEXT), theme = fightContent.rooms[END]!.theme!, lair = fightContent.rooms[END]!.lair!, theirs = { rows: ['kk', 'kk'], notes: { root: [1, 2], eyes: [0, 0], hands: [0, 1, 1, 1], foot: [2], see: [40, 1, 1] } };
		expect([...checkGrowth(art, c, {})].join()).toContain(`[${NEXT}]: it's the boss at ${OTHER}, and there's no drawing of it`);
		const drawn = { ...art, places: { ...art.places, [theme]: { ...art.places[theme]!, [NEXT]: theirs } } };
		expect(checkGrowth(drawn, c, {})).toEqual([]);
		expect(looms(c, OTHER, drawn)).toEqual({ draw: NEXT, x: lair.x - 1, y: lair.y - 2 });
		const { hands: _, ...rest } = theirs.notes;
		expect(checkGrowth({ ...drawn, places: { ...drawn.places, [theme]: { ...drawn.places[theme]!, [NEXT]: { ...theirs, notes: rest } } } }, c, {}).join()).toContain('needs a "hands" note');
	});
});
