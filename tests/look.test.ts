import { expect, test } from 'vitest';
import { fightContent as content, lines, rails } from '../src/content/index.ts';
import home from '../content/home.json' with { type: 'json' };
import { addressOf, asked, fits, type Look, Looking, NONE, powersIn, roomsIn, stationsFor } from '../src/play/look.ts';
import { STEP } from '../src/rules/fight.ts';

const HOME = home.station, own = { line: home.line, station: HOME };
const from = { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), lit: [HOME], tools: Object.keys(content.tools) };
const look = (change: Partial<Look>): Look => fits(content, lines, HOME, { room: 'car-benches', at: '', hour: '', weapon: '', growth: '', ...change });
const go = (l: Look, steps = 90) => { const it = new Looking(content, from, own, l); for (let i = 0; i < steps; i++) { it.shift.step({ x: 0, y: 0 }); it.step(); } return it.shift.run; };

test('every room there is can be looked at, at every station it could be at', () => {
	const all = roomsIn(content, lines, HOME).flatMap((k) => k.rooms.map((r) => r.id));
	expect(all.toSorted()).toEqual(Object.keys(content.rooms).toSorted());
	for (const room of all) for (const { id } of [...stationsFor(content, lines, HOME, room), ...(stationsFor(content, lines, HOME, room).length ? [] : [{ id: HOME }])]) {
		const run = go(look({ room, at: id }), 2);
		expect([room, run.fight!.room, run.at.station]).toEqual([room, room, id]);
	}
});
test('an address opens what it says, and anything it gets wrong is as it is in the game', () => {
	const one = look({ room: 'car-beach', at: 'place-rbmnl', hour: 'night', weapon: 'third-rail-coil', growth: 'crawler', power: 'grudge' });
	expect(asked(content, lines, HOME, addressOf(one))).toEqual(one);
	expect(addressOf(one)).toMatch(/^\?test&/);
	expect(asked(content, lines, HOME, '?test')).toBeNull();
	expect(asked(content, lines, HOME, '?test&room=constructor')).toBeNull();
	expect(asked(content, lines, HOME, '?test&room=station&at=nowhere&hour=noon&weapon=spoon&growth=moss&power=flight')).toEqual({ room: 'station', at: look({ room: 'station' }).at, hour: '', weapon: '', growth: '' });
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
