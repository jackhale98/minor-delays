import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, lines, rails, REAL } from '../src/content/index.ts';
import home from '../content/home.json' with { type: 'json' };
import type { FightContent, Room, Way } from '../src/rules/content.ts';
import { overrun } from '../src/rules/fight.ts';
import { homeRooms, openPassage, gatesOf, roomFor } from '../src/rules/home.ts';
import type { Shift } from '../src/rules/shift.ts';
import { load } from '../src/play/save.ts';
import { approach, beat, board, f, light, run, start } from './rules.ts';

// Home has a room for each line she's brought home, and passages between them. These go through every passage there is.

type Lead = NonNullable<NonNullable<Room['leads']>[Way]>;
const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), FIRST = roomFor(fightContent, home.line);
const at = (line = home.line, more: Parameters<typeof start>[1] = {}, content = fightContent) => start(undefined, { lights: true, lines: LINES, line, home: home.station, lit: [home.station], ...more }, content);
const open = (s: Shift, id: string) => openPassage({ content: s.content, run: s.run, fight: f(s) }, id);
/** Stands her at the foot of an arch, or by the bottom step. */
const stand = (s: Shift, l: Pick<Lead, 'x' | 'y' | 'way'>) => approach(f(s), l);
/** Stands her there and walks her in. */
const into = (s: Shift, l: Lead) => { const d = stand(s, l); run(s, 1 + (l.takes ?? 0), d); run(s, 0.1); };
/** Out of a passage at one of its ends. */
const out = (s: Shift, way: string) => { const p = f(s).player, left = way === 'left'; Object.assign(p, way === 'back' ? { x: s.content.rooms[f(s).room]!.back, y: f(s).top + 12 } : { x: left ? 14 : f(s).width - 14 }); run(s, 1, way === 'back' ? { x: 0, y: -1 } : { x: left ? -1 : 1, y: 0 }); run(s, 0.1); };
/** Whether something still has the place, be it nests or something bigger. */
const held = (s: Shift) => overrun(f(s)) || !!f(s).boss;
const change = (id: string, more: Partial<Room>): FightContent => ({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...fightContent.rooms[id]!, ...more } } });

for (const passage of gatesOf(fightContent, FIRST)) {
	const ends = Object.entries(fightContent.rooms[passage]!.leads!), [near, here] = ends.find(([, l]) => l.room === FIRST)!, [far, there] = ends.find(([, l]) => l.room !== FIRST)!;
	const room = fightContent.rooms[there.room]!, before = room.before!, line = room.line!, won = [FIRST, there.room], opened = [passage];
	/** Where the way out is while something else has the room. If it's only part of the room, that says. */
	const back: Lead = fightContent.rooms[before]!.by ? { room: before, ...fightContent.rooms[before]!.by! } : there, leave = { x: back.way === 'left' ? -1 : back.way === 'right' ? 1 : 0, y: back.way ? 0 : -1 };
	/** Close enough to the way out to be on it, and this far along from the middle of it. */
	const by = (off = 0, away = 5) => (back.way ? { x: back.x - leave.x * away, y: back.y + off } : { x: back.x + off, y: back.y + away });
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
				const s = at(home.line, { opened: so, built }), all = Array.from({ length: 24 * 22 }, (_, i) => ({ x: 10 + (i % 24) * (fightContent.rooms[f(s).room]!.width - 20) / 23, y: 70 + Math.floor(i / 24) * 4.5 }));
				expect(all.some((p) => { Object.assign(f(s).player, p); return s.near?.does === 'map'; }), `${so} ${built}`).toBe(true);
			}
		});
		test('she walks through it both ways, and holding the stick never takes her back', () => {
			const s = at(home.line, { opened, won });
			into(s, here);
			expect([f(s).room, s.run.at.line]).toEqual([passage, home.line]);
			Object.assign(f(s).player, far === 'back' ? { x: s.content.rooms[passage]!.back, y: f(s).top + 12 } : {});
			run(s, 6, far === 'back' ? { x: 0, y: -1 } : { x: far === 'left' ? -1 : 1, y: 0 });
			expect([f(s).room, f(s).kind, s.run.at]).toMatchObject([there.room, 'home', { line, station: room.at ?? home.station }]);
			// She's in front of the arch she came out of, or by the bottom step, and on the floor.
			expect(Math.abs(f(s).player.x - there.x)).toBeLessThan(there.way ? 24 : 4);
			run(s, 0.1);
			into(s, there);
			expect(f(s).room).toBe(passage);
			out(s, near);
			expect([f(s).room, s.run.at.line, s.run.end, s.run.stops]).toEqual([FIRST, home.line, null, 0]);
		});
		test('coming up with the stick still held, a thumb that wanders or a dash doesn\'t take her back down, and letting go does', () => {
			const s = at(home.line, { opened, won }), way = here.way === 'left' ? -1 : 1;
			if (here.way !== near) return;
			run(s, 1 + (here.takes ?? 0), stand(s, here));
			expect(f(s).room).toBe(passage);
			const wanders = (t: number) => (Math.floor(t * 3) % 2 ? { x: way * 0.1, y: Math.floor(t * 1.5) % 2 ? 0.9 : -0.9 } : { x: way, y: 0.2 });
			run(s, 3, wanders);
			run(s, 1, (t) => ({ x: way, y: 0, dash: t < 0.05 }));
			expect(f(s).room).toBe(passage);
			run(s, 0.1);
			run(s, 1, { x: way, y: 0 });
			expect(f(s).room).toBe(FIRST);
			// Or she's walked clear of them, and come back.
			const t = at(home.line, { opened, won });
			into(t, here); run(t, 1.2, { x: -way, y: 0.1 }); run(t, 2, { x: way, y: 0 });
			expect(f(t).room).toBe(FIRST);
		});
		// The gate at home, the arch in the room on the far side, and the one in the passage's own back wall.
		const beside = ([[FIRST, home.line, here], [there.room, line, there], [passage, home.line, null]] as const).filter(([id, , arch]) => (id === passage ? far === 'back' : !arch!.way)).map(([id, on, arch]) => {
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
		test('from behind an arch, along the edge of the platform, there\'s no way through it', () => {
			for (const [on, arch] of ([[home.line, here], [line, there]] as const).filter(([, { way }]) => !way)) for (const off of [-8, 0, 8, 20]) {
				const s = at(on, { opened, won }), { room, top } = f(s);
				Object.assign(f(s).player, { x: Math.max(14, arch.x + off), y: top + 10 });
				run(s, 1.5, { x: 0, y: -1 });
				expect(f(s), `${room} ${off}`).toMatchObject({ room, player: { x: Math.max(14, arch.x + off), y: top + 4 } });
			}
		});
		test('a stick held at a slant doesn\'t take her back out either, and she can keep it held all the way', () => {
			const s = at(home.line, { opened, won });
			into(s, here);
			const left = near === 'left', p = f(s).player, on = { x: left ? 0.7 : -0.7, y: far === 'back' ? -0.7 : 0 };
			// In at a slant, toward the end she comes out at.
			const again = at(home.line, { opened, won }), d = stand(again, here);
			run(again, 3 + (here.takes ?? 0), { x: d.x || (left ? -0.7 : 0.7), y: d.y || -0.4 });
			expect([f(again).room, p.x > 0]).toEqual([passage, true]);
			// The other way it takes her the whole length, and out at the far end.
			if (far === 'back') { run(again, 0.1); run(again, 12, on); expect(f(again).room).toBe(there.room); }
			const held = at(home.line, { opened, won });
			run(held, 0.6 + (here.takes ?? 0), stand(held, here));
			run(held, 12, on);
			expect(f(held).room).toBe(there.room);
		});
		test('it\'s dark in there until she takes it back, with no trains and no way to be stuck', () => {
			const s = across();
			expect(f(s)).toMatchObject({ room: before, kind: 'station', over: null });
			expect([held(s), s.run.at.line, s.run.won]).toEqual([true, line, [FIRST]]);
			s.run.health = 1;
			into(s, back);
			expect([f(s).room, s.run.health]).toEqual([passage, s.run.full]);
			out(s, far);
			expect([f(s).room, held(s)]).toEqual([before, true]);
		});
		test('going down in there loses nothing but the fight', () => {
			const s = across({ has: ['a'], tools: Object.keys(fightContent.tools).slice(0, 1) }), was = structuredClone({ has: s.run.has, tools: s.run.tools, opened: s.run.opened, skips: s.run.skips, won: s.run.won });
			s.run.health = 0.1;
			Object.assign(f(s).player, { x: f(s).width / 2, y: f(s).bottom - 20, safe: 0 });
			for (let i = 0; i < 400 && s.run.end === null; i++) { for (const e of f(s).growth) if (!e.nest) Object.assign(e, { x: f(s).player.x, y: f(s).player.y, stun: 0 }); f(s).player.safe = 0; run(s, 0.25); }
			expect(s.run).toMatchObject({ end: 'down', stops: 0, found: [], ...was });
		});
		test('once it\'s cleared it\'s hers, and it\'s home from then on', () => {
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

	const { boss: kind, nests } = fightContent.rooms[before]!, does = kind === undefined ? undefined : fightContent.enemies[kind]!.behavior;
	describe.runIf(does?.do === 'boss')(`what's in ${before}`, () => {
		const { gone } = (does as Extract<typeof does, { do: 'boss' }>)?.leaves ?? { gone: 0 };
		test('it leaves her alone by the arch, and wakes when she goes in, or once any nests are gone', () => {
			const s = across();
			run(s, 5);
			expect(f(s).boss).toMatchObject({ kind, wakes: null });
			expect(f(s).growth.length > 0).toBe(!!nests);
			f(s).growth = [];
			for (let i = 0; i < 60 * 8 && f(s).boss!.wakes === null; i++) run(s, 1 / 60, { x: 1, y: 0 });
			expect([f(s).room, f(s).boss!.wakes]).toEqual([before, expect.any(Number)]);
		});
		test('she can always leave it, if she means to, and it starts over, without what she chose in there', () => {
			const s = across(), full = s.run.full, more = Object.keys(fightContent.powers).filter((id) => fightContent.powers[id]!.gives.health).slice(0, 1);
			for (let i = 0; i < 60 * 8 && f(s).boss!.wakes === null; i++) run(s, 1 / 60, { x: 1, y: 0 });
			for (const id of more) { s.run.powers[id] = 1; s.run.full += fightContent.powers[id]!.gives.health!; }
			Object.assign(f(s).player, by(), { safe: 99 });
			run(s, 0.2, leave);
			expect(f(s).room).toBe(before);
			run(s, 0.6, leave);
			expect(f(s).room).toBe(passage);
			expect([s.run.powers, s.run.full, s.run.health]).toEqual([{}, full, full]);
			run(s, 0.1);
			out(s, far);
			expect([f(s).room, held(s), f(s).boss!.wakes]).toEqual([before, true, null]);
		});
		describe('she goes in without the powers she got at home', () => {
			const { powers: all } = fightContent, [cell] = Object.keys(all).filter((id) => all[id]!.gives.health), [some, other] = Object.keys(all).filter((id) => !all[id]!.gives.health && !all[id]!.needs && !all[id]!.hidden) as [string, string], had = { [cell!]: 1, [some]: 1 }, cells = all[cell!]!.gives.health!;
			/** In there, from holding the platform twice, with what a few hits left her. */
			const inside = () => { const s = at(home.line, { opened, held: { powers: had, paid: 2 } }), { full } = s.run; s.run.health = full - 2; into(s, here); expect(s.run.powers).toEqual(had); out(s, far); return { s, full }; };
			test('and they\'re back if she only has a look', () => {
				const { s, full } = inside();
				expect(s.run).toMatchObject({ powers: {}, full: full - cells, health: full - 2 });
				s.run.powers = { [other]: 1 };
				Object.assign(f(s).player, by());
				run(s, 0.7, leave);
				expect([f(s).room, s.run.powers, s.run.full, s.run.health, s.run.paid, s.run.aside]).toEqual([passage, had, full, full, 2, undefined]);
				// And in again, the same.
				run(s, 0.1); out(s, far);
				expect([f(s).room, s.run.powers, s.run.full]).toEqual([before, {}, full - cells]);
			});
			test('and once the room\'s hers she has them and what she chose in there, up to the most there is of each', () => {
				const { s, full } = inside(), { max } = all[some]!;
				s.run.powers = { [some]: max, [other]: 1 };
				light(s);
				expect([f(s).kind, s.run.powers, s.run.full, s.run.health, s.run.aside]).toEqual(['home', { ...had, [some]: max, [other]: 1 }, full, full, undefined]);
			});
			test('and nothing\'s set aside where she has none, or where there\'s nothing to fight', () => {
				const s = at(home.line, { opened, won, held: { powers: had, paid: 2 } });
				into(s, here); out(s, far);
				expect([f(s).kind, s.run.powers, s.run.aside]).toEqual(['home', had, undefined]);
				const none = across();
				light(none);
				expect([f(none).kind, none.run.powers, none.run.aside]).toEqual(['home', {}, undefined]);
			});
		});
		test('with it awake, the wall beside the arch is only a wall, and leaning into the corner isn\'t leaving', () => {
			const woken = () => { const s = across(); for (let i = 0; i < 60 * 8 && f(s).boss!.wakes === null; i++) run(s, 1 / 60, { x: 1, y: 0 }); return s; };
			const push = (off: number, slant: number, seconds: number) => { const s = woken(), much = Math.sqrt(1 - slant * slant); Object.assign(f(s).player, by(off, 6), { safe: 99 }); run(s, seconds, leave.x ? { x: leave.x * much, y: slant } : { x: slant, y: leave.y * much }); return s; };
			// Straight at the wall beside it never moves her along. Before it wakes, or with nothing in there, it does.
			for (const off of [15, 20, 25]) expect(f(push(off, 0, 2)), `${off}`).toMatchObject({ room: before, player: back.way ? { y: back.y + off } : { x: back.x + off } });
			for (const slant of [-0.7, 0.7]) expect(f(push(0, slant, 2)).room, `${slant}`).toBe(before);
			// Nor is getting away along the train as far as the back of it, or into the corner by it.
			const far = woken();
			Object.assign(f(far).player, { x: back.x, y: f(far).top + 6 }, { safe: 99 });
			run(far, 2, leave);
			expect(f(far).room).toBe(before);
			// In front of it, straight at it, half a second does it, and not a dash or anything shorter.
			expect(f(push(0, 0, 0.4)).room).toBe(before);
			expect(f(push(0, 0, 0.7)).room).toBe(passage);
			const s = woken();
			Object.assign(f(s).player, by(0, 12), { safe: 99 });
			s.step({ ...leave, dash: true });
			run(s, 0.3, leave);
			run(s, 0.1);
			expect(f(s).room).toBe(before);
		});
		test('she can\'t leave from the moment it\'s dead until the train has gone, however hard she pushes, and she\'s still there when the lights are on', () => {
			for (const off of [0, 20]) {
				const s = across();
				beat(f(s));
				Object.assign(f(s).player, by(off));
				run(s, gone - 1, leave);
				for (let i = 0; i < 60 * 6 && f(s).kind !== 'home'; i++) run(s, 1 / 60, leave);
				expect([f(s).room, f(s).kind, s.run.won], `${off}`).toEqual([there.room, 'home', won]);
				// And then it's an arch like any other.
				run(s, 0.1);
				into(s, there);
				expect(f(s).room).toBe(passage);
			}
		});
		test('the room\'s hers from the moment it\'s dead, and she sees its train off before the lights come on', () => {
			const s = across();
			run(s, 0.1);
			expect(s.run.won).toEqual([FIRST]);
			beat(f(s));
			run(s, 1 / 60);
			expect([f(s).room, s.run.won]).toEqual([before, won]);
			run(s, gone - 1, leave);
			Object.assign(f(s).player, by());
			run(s, 0.8, leave);
			expect([f(s).room, s.run.won]).toEqual([before, won]);
			run(s, 4);
			expect([f(s).room, f(s).kind, s.run.won]).toEqual([there.room, 'home', won]);
		});
	});
	test('the checks want somewhere for a boss to be, only one that\'s in the game, and only where it can be', () => {
		const says = (c: FightContent) => checkFight(c, REAL).join('\n'), big = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'boss')!;
		expect(says(change(before, { boss: 'nobody' }))).toMatch('no enemy called "nobody"');
		expect(says(change(before, { boss: big, lair: undefined }))).toMatch('needs a "lair"');
		expect(says(change('station', { boss: big, lair: { x: 230, y: 74 } }))).toMatch('only a room at home before she takes it back names a boss');
		expect(says({ ...change(before, { boss: big, nests: undefined }), enemies: { ...fightContent.enemies, [big]: { ...fightContent.enemies[big]!, hidden: true } } })).toMatch('nothing to clear');
	});
}

test('a gate that needs a tool says so in the passage\'s own file, and only she who has it, standing there, can open it', () => {
	const id = gatesOf(fightContent, FIRST)[0]!, [tool] = Object.keys(fightContent.tools).filter((t) => fightContent.tools[t]!.from) as [string], shut = change(id, { needs: [tool] }), { x, y } = Object.values(shut.rooms[id]!.leads!).find((l) => l.room === FIRST)!;
	const by = (tools: string[], more: object = {}, content = shut) => { const s = at(home.line, { tools, ...more }, content); Object.assign(f(s).player, { x, y: y + 8 }); return s; };
	for (const s of [by([]), by([tool], { opened: [id] }), by([tool], {}, change(id, { needs: undefined }))]) expect(s.near?.does).not.toBe('open');
	const s = by([tool]);
	expect(s.near).toMatchObject({ does: 'open', passage: id });
	f(s).player.x = x + 60;
	expect(s.near?.does).not.toBe('open');
	const says = (more: Partial<Room>, room = id) => checkFight(change(room, more), REAL).join('\n'), nowhere = Object.keys(fightContent.tools).find((t) => !fightContent.tools[t]!.from)!;
	expect(says({ needs: [tool] })).toBe('');
	expect(says({ needs: ['nothing'] })).toMatch('no tool called "nothing"');
	expect(says({ needs: [nowhere] })).toMatch('nobody could open it');
	expect(says({ needs: [] })).toMatch('is empty');
	expect(says({ needs: [tool] }, FIRST)).toMatch('only a passage');
});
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
