import { describe, expect, test } from 'vitest';
import { checkGrowth } from '../src/art/check.ts';
import { art } from '../src/art/index.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, lines, rails, REAL } from '../src/content/index.ts';
import home from '../content/home.json' with { type: 'json' };
import type { FightContent, Room } from '../src/rules/content.ts';
import { dress } from '../src/drawing/dress.ts';
import { bossIn } from '../src/rules/boss.ts';
import { overrun } from '../src/rules/fight.ts';
import { homeRooms, openPassage, passagesOf, roomFor } from '../src/rules/home.ts';
import type { Shift } from '../src/rules/shift.ts';
import { load } from '../src/play/save.ts';
import { board, did, f, light, run, start, STILL } from './rules.ts';

// Home has a room for each line she's brought home, and passages between them. These go through every passage there is.

const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), FIRST = roomFor(fightContent, home.line);
const at = (line = home.line, more: Parameters<typeof start>[1] = {}, content = fightContent) => start(undefined, { lights: true, lines: LINES, line, home: home.station, lit: [home.station], ...more }, content);
const open = (s: Shift, id: string) => openPassage({ content: s.content, run: s.run, fight: f(s) }, id);
/** Stands her at the foot of an arch and walks her in. */
const into = (s: Shift, { x, y }: { x: number; y: number }) => { Object.assign(f(s).player, { x, y: y + 14 }); run(s, 1, { x: 0, y: -1 }); run(s, 0.1); };
/** Out of a passage at one of its ends. */
const out = (s: Shift, way: string) => { const p = f(s).player, left = way === 'left'; Object.assign(p, way === 'back' ? { x: s.content.rooms[f(s).room]!.back, y: f(s).top + 12 } : { x: left ? 14 : f(s).width - 14 }); run(s, 1, way === 'back' ? { x: 0, y: -1 } : { x: left ? -1 : 1, y: 0 }); run(s, 0.1); };
const change = (id: string, more: Partial<Room>): FightContent => ({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...fightContent.rooms[id]!, ...more } } });

for (const passage of passagesOf(fightContent, FIRST)) {
	const ends = Object.entries(fightContent.rooms[passage]!.leads!), [near, here] = ends.find(([, l]) => l.room === FIRST)!, [far, there] = ends.find(([, l]) => l.room !== FIRST)!;
	const room = fightContent.rooms[there.room]!, before = room.before!, line = room.line!, won = [FIRST, there.room], opened = [passage];
	/** Through the passage and out at the other end. */
	const across = (more = {}, content = fightContent) => { const s = at(home.line, { opened, ...more }, content); into(s, here); out(s, far); return s; };

	describe(passage, () => {
		test('it\'s shut until something opens it, and then it\'s open for good', () => {
			const s = at(), things = f(s).things.map((t) => t.kind);
			into(s, here);
			expect(f(s).room).toBe(FIRST);
			expect([open(s, passage), open(s, passage), open(s, FIRST)]).toEqual([true, false, false]);
			expect(s.run.opened).toEqual([passage]);
			// Opening it there and then leaves the room as it is whenever she comes back to it.
			expect(f(s).things.map((t) => t.kind).toSorted()).toEqual(f(at(home.line, { opened })).things.map((t) => t.kind).toSorted());
			expect(f(s).things.map((t) => t.kind).toSorted()).not.toEqual(things.toSorted());
			into(s, here);
			expect(f(s)).toMatchObject({ room: passage, kind: 'passage', growth: [] });
		});
		test('she can use the map with it open or shut', () => {
			for (const so of [[], opened]) for (const built of [[], ['map-room']]) {
				const s = at(home.line, { opened: so, built }), all = Array.from({ length: 24 * 22 }, (_, i) => ({ x: 10 + (i % 24) * 19, y: 70 + Math.floor(i / 24) * 4.5 }));
				expect(all.some((p) => { Object.assign(f(s).player, p); return s.near?.does === 'map'; }), `${so} ${built}`).toBe(true);
			}
		});
		test('she walks through it both ways, and holding the stick never takes her back', () => {
			const s = at(home.line, { opened, won });
			into(s, here);
			expect([f(s).room, s.run.at.line]).toEqual([passage, home.line]);
			Object.assign(f(s).player, far === 'back' ? { x: s.content.rooms[passage]!.back, y: f(s).top + 12 } : {});
			run(s, 6, { x: 0, y: -1 });
			expect([f(s).room, f(s).kind, s.run.at]).toMatchObject([there.room, 'home', { line, station: room.at ?? home.station }]);
			// She's in front of the arch she came out of, and on the floor.
			expect(Math.abs(f(s).player.x - there.x)).toBeLessThan(4);
			run(s, 0.1);
			into(s, there);
			expect(f(s).room).toBe(passage);
			out(s, near);
			expect([f(s).room, s.run.at.line, s.run.end, s.run.stops]).toEqual([FIRST, home.line, null, 0]);
		});
		// The gate at home, the arch in the room on the far side, and the one in the passage's own back wall.
		const beside = ([[FIRST, home.line, here], [there.room, line, there], [passage, home.line, null]] as const).filter(([id]) => id !== passage || far === 'back').map(([id, on, arch]) => {
			const stands = (off: number) => { const s = at(on, { opened, won }), p = () => f(s).player; if (!arch) { into(s, here); run(s, 0.1); } const { x, y } = arch ?? { x: s.content.rooms[passage]!.back!, y: f(s).top }; Object.assign(p(), { x: Math.min(f(s).width - 14, Math.max(14, x + off)), y: y + 14 }); return s; };
			return [id, stands] as const;
		});
		test.each(beside)('in %s, pushing at the wall right beside the arch takes her through it, all the way into the corner', (id, stands) => {
			for (const off of [-60, -20, -14, 0, 14, 20, 60]) {
				const s = stands(off), { x } = f(s).player, wide = f(s).width, middle = x - off, near = Math.abs(off) < 26 || x === 14 || x === wide - 14;
				run(s, 0.7, { x: 0, y: -1 });
				expect(f(s).room !== id, `${off}`).toBe(near);
				// In the corner it's the same with the stick still leaning at the end wall.
				if (x !== 14 && x !== wide - 14) continue;
				const again = stands(off);
				run(again, 0.7, { x: x === 14 ? -0.7 : 0.7, y: -0.7 });
				expect(f(again).room !== id, `${off} from ${middle}`).toBe(true);
			}
		});
		test.each(beside)('in %s, walking past the arch never takes her in', (id, stands) => {
			for (const way of [-1, 1]) {
				// Close along the wall, and off at a slant from beside it, unless that's into the corner.
				for (const [off, y] of [[-way * 90, -0.35], [way * 16, -0.7]] as const) {
					const s = stands(off), { x } = f(s).player;
					if (Math.min(x, f(s).width - x) < 26 && off * way > 0) continue;
					run(s, 1, { x: way * Math.sqrt(1 - y * y), y });
					expect(f(s).room, `${way} ${off}`).toBe(id);
				}
			}
		});
		test('a stick held at a slant doesn\'t take her back out either, and she can keep it held all the way', () => {
			const s = at(home.line, { opened, won });
			into(s, here);
			const left = near === 'left', p = f(s).player;
			// In at a slant, toward the end she comes out at.
			const again = at(home.line, { opened, won });
			Object.assign(f(again).player, { x: here.x, y: here.y + 14 });
			run(again, 3, { x: left ? -0.7 : 0.7, y: -0.7 });
			expect([f(again).room, p.x > 0]).toEqual([passage, true]);
			// The other way it takes her the whole length, and out at the far end.
			if (far === 'back') { run(again, 0.1); run(again, 12, { x: left ? 0.7 : -0.7, y: -0.7 }); expect(f(again).room).toBe(there.room); }
			const held = at(home.line, { opened, won });
			Object.assign(f(held).player, { x: here.x, y: here.y + 14 });
			run(held, 0.6, { x: 0, y: -1 });
			run(held, 12, { x: left ? 0.7 : -0.7, y: -0.7 });
			expect(f(held).room).toBe(there.room);
		});
		test('it\'s dark in there until she takes it back, with no trains and no way to be stuck', () => {
			const s = across();
			expect(f(s)).toMatchObject({ room: before, kind: 'station', over: null });
			expect([overrun(f(s)), s.run.at.line, s.run.won]).toEqual([true, line, [FIRST]]);
			s.run.health = 1;
			into(s, there);
			expect([f(s).room, s.run.health]).toEqual([passage, s.run.full]);
			out(s, far);
			expect([f(s).room, overrun(f(s))]).toEqual([before, true]);
		});
		test('going down in there loses nothing but the fight', () => {
			const s = across({ has: ['a'], tools: Object.keys(fightContent.tools).slice(0, 1) }), was = structuredClone({ has: s.run.has, tools: s.run.tools, opened: s.run.opened, skips: s.run.skips, won: s.run.won });
			s.run.health = 0.1;
			f(s).player.safe = 0;
			for (let i = 0; i < 400 && s.run.end === null; i++) { for (const e of f(s).growth) if (!e.nest) Object.assign(e, { x: f(s).player.x, y: f(s).player.y, stun: 0 }); f(s).player.safe = 0; run(s, 0.25); }
			expect(s.run).toMatchObject({ end: 'down', stops: 0, found: [], ...was });
		});
		test('once the nests are gone it\'s hers, and it\'s home from then on', () => {
			const s = across();
			light(s);
			expect([f(s).room, f(s).kind, s.run.phase, s.run.end]).toEqual([there.room, 'home', 'fight', null]);
			expect(s.run.won).toEqual(won);
			// It isn't a camp, or a station she's cleared out on a trip.
			expect([s.camp(), s.run.stops]).toEqual([null, 0]);
			into(s, there); out(s, near); into(s, here); out(s, far);
			expect(f(s).kind).toBe('home');
		});
		test('a train from there comes back there', () => {
			const s = at(line, { opened, won });
			expect([f(s).room, s.run.at.line]).toEqual([there.room, line]);
			board(s, { to: LINES[line]!.stations.at(-1)! });
			expect(s.run.going[0]).toBe(LINES[line]!.stations[LINES[line]!.stations.indexOf(s.run.at.station) + 1]);
			s.run.phase = 'fork';
			s.getOff();
			expect([s.run.end, s.run.at.line]).toEqual(['home', line]);
		});
	});

	describe(`a boss in ${before}`, () => {
		const kind = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'boss' && !fightContent.enemies[id]!.hidden)!, held = change(before, { boss: kind, lair: { x: 230, y: 74 } });
		test('naming one in the file is all it takes: it wakes as the last nest goes, and the lights wait for it', () => {
			const s = across({}, held);
			expect(f(s).boss).toMatchObject({ kind, wakes: null });
			for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
			const happened = run(s, 2);
			expect([did(happened, 'stir'), did(happened, 'lit'), f(s).over]).toEqual([1, 0, null]);
			for (let i = 0; i < 40 && f(s).boss!.id === null; i++) { s.run.health = s.run.full; run(s, 0.25); }
			expect(f(s).growth.some((e) => e.id === f(s).boss!.id)).toBe(true);
			run(s, 3, () => { s.run.health = s.run.full; return STILL; });
			expect(f(s).over).toBeNull();
			f(s).growth.find((e) => e.id === f(s).boss!.id)!.health = 0;
			expect(did(run(s, 5), 'lit')).toBe(1);
			expect([f(s).room, f(s).kind, s.run.won]).toEqual([there.room, 'home', won]);
		});
		test('she can always leave it, if she means to, and it starts over', () => {
			const s = across({}, held);
			f(s).growth = [];
			run(s, 0.2);
			Object.assign(f(s).player, { x: there.x, y: there.y + 5, safe: 99 });
			run(s, 0.2, { x: 0, y: -1 });
			expect(f(s).room).toBe(before);
			run(s, 0.6, { x: 0, y: -1 });
			expect(f(s).room).toBe(passage);
			run(s, 0.1);
			out(s, far);
			expect([f(s).room, overrun(f(s)), f(s).boss!.wakes]).toEqual([before, true, null]);
		});
		test('the checks want somewhere for it to be, and only where it can be', () => {
			const says = (c: FightContent) => checkFight(c, REAL).join('\n');
			expect(says(change(before, { boss: 'nobody' }))).toMatch('no enemy called "nobody"');
			expect(says(change(before, { boss: kind }))).toMatch('needs a "lair"');
			expect(says(change('station', { boss: kind, lair: { x: 230, y: 74 } }))).toMatch('only a room at home before she takes it back names a boss');
		});
		test('it needs a drawing in the room\'s own folder, and it\'s drawn as part of the room', () => {
			const theme = room.theme!, place = Object.values(fightContent.beyond).find((b) => b.boss === kind)!, from = fightContent.rooms[Object.keys(place.rooms).find((r) => fightContent.rooms[r]!.fits === 'end')!]!.theme!;
			const says = (a: typeof art) => checkGrowth(a, held, {}).filter((p) => p.includes(`${theme} [`));
			const drawn = { ...art, places: { ...art.places, [theme]: { ...art.places[theme]!, [kind]: art.places[from]![kind]! } } };
			expect([says(art).length, says(drawn)]).toEqual([1, []]);
			const s = across({}, held), where = { kind: 'station' as const, width: f(s).width, top: f(s).top, bottom: f(s).bottom, open: false, name: '', color: '', doors: [], theme, then: there.room };
			expect(dress(drawn, { ...where, boss: bossIn(held, undefined, before) }, s.run)!.boss).toMatchObject({ draw: kind });
			expect(dress(drawn, { ...where, boss: bossIn(fightContent, undefined, before) }, s.run)!.boss).toBeUndefined();
		});
	});
}

test('home has one room for each line, and a line without one uses the first', () => {
	expect(new Set(homeRooms(fightContent).map((id) => fightContent.rooms[id]!.line)).size).toBe(homeRooms(fightContent).length);
	expect(roomFor(fightContent, 'a line there isn\'t')).toBe(FIRST);
});
test('a room can be at another station, and getting off there on any line is coming home', () => {
	const other = homeRooms(fightContent).find((id) => id !== FIRST)!, line = fightContent.rooms[other]!.line!, station = LINES[line]!.stations.find((id) => id !== home.station)!, content = change(other, { at: station });
	const ends = (won: string[]) => { const s = at(line, { won, opened: ['gallery'], lit: [home.station, station] }, content); s.run.at = { line, station, platform: 'both' }; s.run.phase = 'fork'; s.getOff(); return s.run.end; };
	expect([ends([FIRST]), ends([FIRST, other])]).toEqual([null, 'home']);
});
test('the checks catch a passage that goes nowhere', () => {
	const says = (id: string, more: Partial<Room>) => checkFight(change(id, more), REAL).join('\n');
	expect(says('gallery', { leads: undefined })).toMatch('a passage needs "leads"');
	expect(says('gallery', { leads: { left: { room: 'tunnel', x: 32, y: 110 } } })).toMatch('isn\'t a room at home with a "line"');
	expect(says('gallery', { leads: { left: { room: FIRST, x: 200, y: 110 } } })).toMatch('no arch with its foot there');
	expect(says('home-orange', { line: home.line })).toMatch('two rooms at home');
	expect(says('home-orange', { before: undefined })).toMatch('needs a "before"');
});
test('a save from when home was one room still opens', () => {
	const old = { getItem: () => JSON.stringify({ version: 2, lit: [home.station], built: [], opened: ['x'] }) };
	expect(load(old)).toMatchObject({ lit: [home.station], opened: ['x'], won: [] });
	expect(load({ getItem: () => JSON.stringify({ version: 2, won: 'everything' }) }).won).toEqual([]);
});
