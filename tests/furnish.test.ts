import { describe, expect, test } from 'vitest';
import home from '../content/home.json' with { type: 'json' };
import { art } from '../src/art/index.ts';
import { fightContent, lines, rails } from '../src/content/index.ts';
import { load } from '../src/play/save.ts';
import { given, pieces, plans } from '../src/rules/builds.ts';
import { gatesOf, roomFor } from '../src/rules/home.ts';
import { f, run, start } from './rules.ts';

// The other lines' rooms at home have things to build in them too, and what she finds goes in there. These go through every one of them.

const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), FIRST = roomFor(fightContent, home.line);
const rooms = Object.entries(fightContent.rooms).filter(([id, r]) => id !== FIRST && r.kind === 'home' && r.builds);

describe.each(rooms)('%s', (id, room) => {
	const ALL = room.builds!.map((b) => b.id), finds = [...new Set(room.things.flatMap((t) => t.has ?? []))], ways = ALL.reduce<string[][]>((all, one) => all.flatMap((some) => [some, [...some, one]]), [[]]);
	const here = (built: string[], has = finds, more = {}) => start(undefined, { lights: true, lines: LINES, line: room.line!, home: home.station, lit: [home.station], won: [FIRST, id], opened: gatesOf(fightContent, FIRST), built, has, ready: ALL, ...more });
	const kinds = (s: ReturnType<typeof here>) => f(s).things.map((t) => `${t.kind} ${t.x} ${t.y}`).sort();
	test('all of it\'s marked out from the start, whatever she\'s built in the first room', () => {
		for (const first of [[], pieces(fightContent).map((b) => b.id).filter((b) => !ALL.includes(b))]) for (const built of ways) expect(plans(room, { built: [...first, ...built], ready: [] }).map((b) => b.id)).toEqual(ALL.filter((b) => !built.includes(b)));
	});
	test('nothing she\'s found is ever put away, whatever\'s built and whatever isn\'t', () => {
		for (const built of ways) for (const one of finds) { const s = here(built, [one]), there = new Set(room.things.filter((t) => t.has === one).map((t) => t.thing)); expect(f(s).things.some((t) => there.has(t.kind)), `${one} with ${built.join()}`).toBe(true); }
	});
	test('a stand-in goes when the real one\'s found, and never stands in for it before it\'s built', () => {
		for (const t of room.things) if (t.until && typeof t.until === 'string' && finds.includes(t.until)) {
			const has = (found: string[], built = ALL) => f(here(built, found)).things.some((o) => o.kind === t.thing);
			expect([has([]), has([t.until]), has([], [])], t.thing).toEqual([true, false, false]);
		}
	});
	test('she walks up and builds each, in any order, and it\'s the same room as if she\'d come back to it', () => {
		for (const [seed, order] of [ALL, ALL.toReversed()].entries()) {
			const s = here([], finds, { seed });
			for (const id of order) {
				const b = room.builds!.find((p) => p.id === id)!, p = f(s).player;
				Object.assign(p, { x: b.x + 4, y: b.y + 2 });
				expect([s.near?.does, s.near?.build]).toEqual(['build', id]);
				s.raise();
				run(s, 1.5);
				expect(s.run.built).toContain(id);
				expect(kinds(s)).toEqual(kinds(here([...s.run.built], finds, { seed })));
				// And she isn't in the middle of any of it.
				const at = { x: p.x, y: p.y };
				run(s, 0.3);
				expect(Math.hypot(p.x - at.x, p.y - at.y), id).toBeLessThan(1);
				run(s, 1.2, { x: 0, y: 1 });
				expect(p.y, id).toBeGreaterThan(room.bottom - 12);
			}
		}
	});
	test('she can walk from one end to the other along the front, with all of it there', () => { const s = here(ALL); Object.assign(f(s).player, { x: 20, y: room.bottom - 14 }); run(s, room.width / 60, () => (f(s).player.x < room.width - 30 ? { x: 1, y: 0 } : { x: 0, y: 0 })); expect(f(s).player.x).toBeGreaterThan(room.width - 40); });
	test('an outline she stands on is all of it as it\'s drawn', () => {
		for (const { id, chalk } of room.builds!) {
			const { frames, notes } = art.things[chalk!.thing]!, { rows } = frames.whole!, left = chalk!.x - Math.floor(rows[0]!.length / 2), bottom = chalk!.y + Number(notes.foot?.[0] ?? 0), [l, t, r, b] = chalk!.floor;
			expect([l <= left, t <= bottom - rows.length, r >= left + rows[0]!.length, b >= bottom], id).toEqual([true, true, true, true]);
		}
	});
	describe('a save from before any of it was something to build', () => {
		test('has all of it, if she\'d brought anything back to that room', () => {
			for (const one of finds) expect(given(fightContent, FIRST, { has: [one], knew: null })).toEqual(ALL);
		});
		test('has none of it if she hadn\'t', () => expect(given(fightContent, FIRST, { has: Object.keys(fightContent.keeps).filter((k) => !finds.includes(k)), knew: null })).toEqual([]));
		test('and that\'s only the once, so in a new game she builds it herself', () => expect(given(fightContent, FIRST, { has: finds, knew: pieces(fightContent).map((b) => b.id) })).toEqual([]));
	});
});

test('what there was to build when she last played is in the save, and nonsense isn\'t', () => {
	const read = (knew: unknown) => load({ getItem: () => JSON.stringify({ version: 2, knew }) }).knew;
	expect(read(['a', 7, 'a', 'b'])).toEqual(['a', 'b']);
	for (const nothing of [null, 7, 'a', undefined]) expect(read(nothing)).toBeNull();
});
