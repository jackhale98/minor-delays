import { describe, expect, test } from 'vitest';
import { Bot } from '../../src/bots/bot.ts';
import { Explorer, press } from '../../src/bots/explorer.ts';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import { doorName, goIn, passable, waysFrom } from '../../src/rules/beyond.ts';
import { bossMark } from '../../src/rules/boss.ts';
import type { Box, Door, FightContent, Room, Way } from '../../src/rules/content.ts';
import { lands, type Swings, wrong } from '../../src/rules/parts/swings.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { did, f, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, partOf, rang } from './there.ts';

const swung = Object.entries(fightContent.rooms).filter(([, r]) => r.does?.some((p) => p.do === 'swings')), [STATION, PLACE] = Object.entries(fightContent.beyond).find(([, b]) => swung.some(([id]) => id in b.rooms))!;
/** Where the tool is, and the way down that takes it. */
const [TOP, FIRST] = swung.find(([, r]) => r.uses?.some((u) => u.does === 'tool'))!, [DOWN, REST] = swung.find(([id]) => id !== TOP)!, [TOOL] = Object.entries(fightContent.tools).find(([, t]) => t.from === STATION)!;
const HERS = Object.keys(fightContent.tools), OTHERS = HERS.filter((t) => t !== TOOL);
/** In one of the rooms, with nothing else about. */
function up(room: string, tools = HERS, by: Way = 'right'): { s: Shift; here: ReturnType<typeof hereOf<'swings'>>; part: Swings } {
	const s = arrive(STATION, undefined, { tools });
	goIn(s.content, s.run, room, by, f(s).player);
	Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 });
	return { s, here: hereOf(s, 'swings'), part: partOf(s.content.rooms[room]!, 'swings') };
}
const on = ([l, t, r, b]: Box, { x, y }: { x: number; y: number }) => x >= l && x <= r && y >= t && y <= b;
/** A dash that way, and however long it takes to get there. */
const dash = (s: Shift, x: number, y: number, seconds = 1) => { Object.assign(f(s).player, { charge: 1 }); s.step({ x, y, dash: true }); return [...f(s).happened, ...run(s, seconds)]; };

/** The floor in two, with a gap across it that nothing's standing in. */
everywhere((room) => {
	const { width, top, bottom } = room, part = partOf(FIRST, 'swings'), { drawn: _, ...rest } = part;
	for (let y = bottom - 14; y > top + 20; y -= 4) { const two: Swings = { ...rest, reach: bottom - top + 20, at: [[0, top - 4, width, y - 10], [0, y, width, bottom]] }; if (!wrong(fightContent, two, room).length) return two; }
	throw new Error(`There's nowhere to split ${JSON.stringify(room)}`);
});

describe('swinging across', () => {
	test('a dash toward the next one takes her over to it, and there\'s a noise at each end', () => {
		const { s, here, part } = up(DOWN), [first, second] = part.at as [Box, Box], sounds = Object.values(part.sounds!);
		run(s, 0.1);
		expect([here.now.on, on(first, f(s).player)]).toEqual([0, true]);
		const all = dash(s, -1, 0.1, part.takes + 0.1);
		expect([here.now.on, on(second, f(s).player), ...sounds.map((n) => rang(all, n!))]).toEqual([1, true, 1, 1]);
	});
	test('it takes as long as it says, and nobody\'s left standing in the air', () => {
		const { s, here, part } = up(DOWN);
		run(s, 0.1);
		dash(s, -1, 0.1, part.takes - 0.1);
		expect([here.now.on, here.now.to]).toEqual([0, 1]);
		run(s, 0.12);
		expect([here.now.on, here.now.to]).toEqual([1, -1]);
	});
	test('without the tool she stops at the edge', () => {
		const { s, here, part } = up(DOWN, OTHERS);
		run(s, 0.1);
		dash(s, -1, 0.1);
		expect([here.now.on, on(part.at[0]!, f(s).player)]).toEqual([0, true]);
	});
	test('and so she does if she walks, or dashes where there\'s nothing', () => {
		for (const [x, y] of [[-1, 0], [0, 1], [0, -1], [-0.7, 0.7]] as const) {
			const { s, here, part } = up(DOWN);
			run(s, 1.5, { x, y });
			expect([x, y, here.now.on, on(part.at[0]!, f(s).player)]).toEqual([x, y, 0, true]);
		}
		const { s, here } = up(DOWN);
		run(s, 0.1);
		dash(s, 0, -1);
		expect(here.now.on).toBe(0);
	});
	test('she can always go back the way she came', () => {
		const { s, here, part } = up(DOWN);
		run(s, 0.1);
		for (const [i, to] of [...part.at.keys(), ...[...part.at.keys()].reverse().slice(1)].entries()) {
			if (!i) continue;
			const p = f(s).player, next = lands(part.at[to]!, p), d = Math.hypot(next.x - p.x, next.y - p.y);
			dash(s, (next.x - p.x) / d, (next.y - p.y) / d);
			expect([i, here.now.on]).toEqual([i, to]);
		}
	});
	test('growth and cells stay on the one they\'re on', () => {
		const { s, part } = up(DOWN), [l, t, r, b] = part.at[1]!;
		run(s, 0.1);
		const e = put(s, CRAWLER, r - 8, (t + b) / 2, { stun: 0 });
		f(s).hearts.push({ x: l - 6, y: b + 6, left: 9 });
		run(s, 3);
		expect([on(part.at[1]!, e), on(part.at[1]!, f(s).hearts[0]!)]).toEqual([true, true]);
	});
	test('it comes back from a save halfway over', () => {
		const { s, here } = up(DOWN);
		run(s, 0.1);
		dash(s, -1, 0.1, 0.2);
		expect(here.now.to).toBe(1);
		expect(JSON.parse(JSON.stringify(f(s).does.find((h) => h.part.do === 'swings')!.now))).toEqual(here.now);
	});
	test.each<[string, (part: Swings, c: FightContent) => void, string]>([
		['only one of them', (p) => { p.at = [p.at[0]!]; }, 'two places to stand or more'],
		['one that\'s off the edge of the room', (p) => { p.at[1]![2] = 9999; }, 'two places to stand or more'],
		['one that\'s too far off', (p) => { p.reach = 40; }, 'can\'t swing to all of them'],
		['a tool nobody has', (p) => { p.by = 'ladder'; }, 'no tool called "ladder"'],
		['a noise there isn\'t', (p) => { p.sounds!.comes = 'whoosh'; }, 'whoosh']
	])('the check catches %s', (_, change, expected) => { const c = structuredClone(fightContent) as FightContent; change(partOf(c.rooms[DOWN]!, 'swings'), c); expect(checkFight(c, REAL).join('\n')).toContain(expected); });
	test('and something lying where there\'s no floor', () => { const c = structuredClone(fightContent) as FightContent, room = c.rooms[TOP]!; room.uses![0]!.x = 100; expect(checkFight(c, REAL).join('\n')).toContain('nothing to stand on'); });
});

describe('the way down', () => {
	const ways = (s: Shift, room: string) => Object.entries(waysFrom({ content: s.content, run: s.run }, room)) as [Way, Door][], open = (s: Shift, room: string) => ways(s, room).filter(([, d]) => d.to && passable({ content: s.content, run: s.run, fight: { ...f(s), room } }, d)).map(([, d]) => d.to!);
	/** Everywhere she can walk to from there. */
	const reach = (s: Shift, from: string) => { const all = new Set([from]); for (const room of all) for (const to of open(s, room)) all.add(to); return all; };
	/** Up there with everything beaten and every door opened on the way. */
	const won = (tools: string[]) => { const { s } = up(TOP, tools, 'front'); s.run.opened.push(STATION, bossMark(STATION, PLACE.boss!), ...Object.entries(PLACE.rooms).flatMap(([room, all]) => Object.values(all).map((d) => doorName(STATION, room, d)))); f(s).lights = 'on'; return s; };
	test('isn\'t there until the tool\'s hers, and she can go back the way she came', () => {
		const s = won(OTHERS);
		expect([reach(s, TOP).has(DOWN), reach(s, TOP).has(PLACE.in)]).toEqual([false, true]);
	});
	test('is the only way back once it is, and it isn\'t the way in', () => {
		const s = won(HERS);
		expect([ways(s, TOP).filter(([, d]) => d.to).map(([, d]) => d.to), reach(s, TOP).has(PLACE.in)]).toEqual([[DOWN], true]);
		const from = reach(s, PLACE.in);
		for (const room of Object.keys(PLACE.rooms)) expect([room, from.has(room)]).toEqual([room, true]);
	});
	test('a bot that\'s taken it finds her own way to the platform', () => {
		const s = won(OTHERS), who = new Explorer(new Bot(3, 1));
		let hurts = 0;
		for (let i = 60 * 120; i > 0 && f(s).room !== PLACE.in; i--) { const { use, ...input } = who.input(s); if (use) press(s); s.step(input); hurts += did(f(s).happened, 'hurt'); }
		expect([s.run.tools.includes(TOOL), who.been.has(DOWN), f(s).room, hurts]).toEqual([true, true, PLACE.in, 0]);
	}, 60_000);
	test('has nothing in it that hurts', () => { for (const room of [FIRST, REST] as Room[]) expect([room.quiet, room.nests ?? 0, room.does!.length]).toEqual([true, 0, 1]); });
});
