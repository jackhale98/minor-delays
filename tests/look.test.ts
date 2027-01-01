import { expect, test } from 'vitest';
import { fightContent as content, lines, rails } from '../src/content/index.ts';
import home from '../content/home.json' with { type: 'json' };
import { addressOf, asked, fits, type Look, Looking, HOME as AT_HOME, NONE, powersIn, roomsIn, roomsWhere, SPARE, stationsFor, USUAL, WAY, whereIs } from '../src/play/look.ts';
import { bouts, kitFor } from '../src/bots/fights.ts';
import { owned } from '../src/play/trial.ts';
import { STEP } from '../src/rules/fight.ts';
import { homeRooms, roomFor, unlockable } from '../src/rules/home.ts';

const HOME = home.station, own = { line: home.line, station: HOME };
const from = { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), lit: [HOME], tools: Object.keys(content.tools) };
const look = (change: Partial<Look>): Look => fits(content, lines, HOME, { room: 'car-benches', at: '', hour: '', weapon: '', growth: '', ...change });
const go = (l: Look, steps = 90) => { const it = new Looking(content, from, own, l); for (let i = 0; i < steps; i++) { it.shift.step({ x: 0, y: 0 }); it.step(); } return it.shift.run; };

test('every room there is can be looked at, at every station it could be at', () => {
	const all = roomsIn(content, lines, HOME).flatMap((k) => k.rooms.map((r) => r.id));
	expect(all.toSorted()).toEqual(Object.keys(content.rooms).toSorted());
	for (const room of all) for (const { id } of [...stationsFor(content, lines, HOME, room), ...(stationsFor(content, lines, HOME, room).length ? [] : [{ id: HOME }])]) {
		const run = go(look({ room, at: id }), 2);
		const r = content.rooms[room]!;
		expect([room, run.fight!.room, run.at.station]).toEqual([room, room, (r.kind === 'home' && r.at) || id]);
	}
});
test('every room can be found from a station, or from home or the way there, and it starts with the fight', () => {
	const stations = [...new Set([...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)))].filter((id) => id !== HOME), found = new Set<string>();
	for (const where of [...stations, AT_HOME, WAY, SPARE]) for (const { id } of roomsWhere(content, lines, HOME, where)) {
		found.add(id);
		expect([id, whereIs(content, look({ room: id, at: where }))]).toEqual([id, where]);
	}
	expect([...found].toSorted()).toEqual(Object.keys(content.rooms).toSorted());
	const first = (id: string) => roomsWhere(content, lines, HOME, id)[0]!.id;
	expect([first('place-forhl'), first('place-welln'), first('place-tumnl'), first('place-sdmnl')]).toEqual(['glass-hall', 'dump', 'half-wired', 'racetrack']);
	for (const at of stations) expect(go(look({ room: first(at), at }), 2).fight!.lights).not.toBe('on');
});
test('a room on the far side of a gate has the gate open behind her', () => {
	// With the gate still shut she'd be told her key opens it, from the wrong side.
	for (const room of homeRooms(content).filter((id) => id !== roomFor(content, home.line))) {
		const run = go(look({ room }), 2);
		expect([room, unlockable({ content, run, fight: run.fight! })]).toEqual([room, []]);
	}
	const run = go(look({ room: 'home' }), 2);
	expect(unlockable({ content, run, fight: run.fight! })).toEqual(['gallery']);
});
test('an address opens what it says, and anything it gets wrong is as it is in the game', () => {
	const one = look({ room: 'car-beach', at: 'place-rbmnl', hour: 'night', weapon: 'third-rail-coil', growth: 'crawler', power: 'grudge' });
	expect(asked(content, lines, HOME, addressOf(one))).toEqual(one);
	expect(addressOf(one)).toMatch(/^\?test&/);
	expect(asked(content, lines, HOME, '?test')).toBeNull();
	expect(asked(content, lines, HOME, '?test&room=constructor')).toBeNull();
	expect(asked(content, lines, HOME, '?test&room=station&at=nowhere&hour=noon&weapon=spoon&growth=moss&power=flight')).toEqual({ room: 'station', at: look({ room: 'station' }).at, hour: '', weapon: '', growth: '' });
});
test('where only some things are loose at a time, a link can say which', () => {
	const one = look({ room: 'car-aisle', at: 'place-sstat', growth: NONE }), at = (over: Partial<Look>) => new Looking(content, from, own, { ...one, ...over }), { lots } = at({});
	expect(lots.length).toBeGreaterThan(1);
	for (const { id } of lots) {
		const its = at({ loose: id }), link = { ...one, loose: id };
		expect(asked(content, lines, HOME, addressOf(link))).toEqual(link);
		expect(its.lots).toEqual(lots);
		its.shift.step({ x: 0, y: 0 });
		expect(its.shift.run.fight!.things.map((t) => t.kind).filter((kind) => lots.some((l) => l.id.split(',').includes(kind))).sort()).toEqual(id.split(',').sort());
	}
	expect(asked(content, lines, HOME, `${addressOf(one)}&loose=spoon`)).toEqual(one);
	expect(at({ loose: 'bench' }).shift.run.fight!.does).toEqual(at({}).shift.run.fight!.does);
});
test('she can have a power to try, with whatever it needs', () => {
	const plain = go(look({}), 1), having = (power: string) => { const run = go(look({ power }), 1); return [run.powers, run.full - plain.full, run.health - plain.health]; };
	for (const { id } of powersIn(content)) { const all = [...content.powers[id]!.needs ?? [], id], more = all.reduce((sum, id) => sum + (content.powers[id]!.gives.health ?? 0), 0); expect(having(id)).toEqual([Object.fromEntries(all.map((id) => [id, 1])), more, more]); }
});
test('with nothing in it, nothing comes, and one kind keeps coming', () => {
	const kinds = (growth: string) => go(look({ room: 'car-benches', growth }), 10 / STEP).fight!.growth.map((e) => e.kind);
	expect(kinds(NONE)).toEqual([]);
	expect(new Set(kinds('crawler'))).toEqual(new Set(['crawler']));
	// The nests stay, or a station would light up as she walked in.
	const { fight } = go(look({ room: 'station', growth: NONE }));
	expect([fight!.growth.length > 0, fight!.growth.every((e) => e.nest), fight!.over]).toEqual([true, true, null]);
});
test('the usual is what the balance bots would have by that station with that weapon', () => {
	const far = look({ room: 'both-tracks', at: 'place-ogmnl', power: USUAL });
	expect(addressOf(far)).toContain('power=usual');
	for (const weapon of ['rivet-gun', 'third-rail-coil', 'fire-hose']) {
		const one = { ...far, weapon }, b = bouts().find((o) => o.id === 'place-ogmnl')!, kit = kitFor(b, weapon), bought = owned(content, kit.bought, weapon);
		// Going back to the page and looking again keeps it, and so does the link.
		expect([fits(content, lines, HOME, one), asked(content, lines, HOME, addressOf(one))]).toEqual([one, one]);
		const run = go(one, 1), without = go({ ...one, power: undefined }, 1);
		expect([run.powers, run.owns]).toEqual([kit.powers, bought]);
		const cells = Object.keys(kit.powers).reduce((n, id) => n + (content.powers[id]!.gives.health ?? 0), 0) + bought.reduce((n, id) => n + (content.upgrades[id]!.gives.health ?? 0), 0);
		expect([run.full - without.full, run.health]).toEqual([cells, run.full]);
		expect([without.powers, without.owns]).toEqual([{}, []]);
	}
});
test('at home the usual is nothing, unless something is holding the room', () => {
	const at = (room: string) => go(look({ room, power: USUAL }), 1);
	for (const room of ['home', 'home-overrun']) expect([at(room).powers, at(room).owns]).toEqual([{}, []]);
	const held = bouts().find((b) => b.kind === 'held')!, kit = kitFor(held, 'rivet-gun');
	expect([at(held.id).powers, at(held.id).owns]).toEqual([kit.powers, owned(content, kit.bought, 'rivet-gun')]);
});
