import { describe, expect, test } from 'vitest';
import { fightContent, home, lines, rails } from '../src/content/index.ts';
import { wonFor } from '../src/play/trial.ts';
import type { FightContent } from '../src/rules/content.ts';
import { farOut } from '../src/rules/growth.ts';
import { roomFor } from '../src/rules/home.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { joins, stand } from '../src/rules/track.ts';
import { approach, beat, f, run } from './rules.ts';

// Home is every platform she's won, and a station's as hard as it is far from the nearest of them.
const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), FIRST = roomFor(fightContent, home.line), { change } = fightContent.shifts.far;
/** Her rooms at home that are somewhere else, and one at a station that hasn't any. */
const [OTHER] = Object.keys(fightContent.rooms).filter((id) => fightContent.rooms[id]!.kind === 'home' && fightContent.rooms[id]!.at) as [string], { at: THERE, line: LINE } = fightContent.rooms[OTHER]! as { at: string; line: string };
const THIRD = LINES[LINE]!.stations[LINES[LINE]!.stations.indexOf(THERE) + 1]!, WITH: FightContent = { ...fightContent, rooms: { ...fightContent.rooms, third: { ...fightContent.rooms[OTHER]!, at: THIRD, line: 'another' } } };
const day = (won: string[] | undefined, more: object = {}) => ({ kind: 'day', lines: LINES, lit: [home.station], won, ...more }), start = (won?: string[], more: object = {}, content = WITH) => Shift.start(content, { seed: 1, weapon: 'rivet-gun', line: home.line, home: home.station, ...day(won), ...more });
/** How long it is along the line from one station to another. */
const along = (line: string, a: string, b: string) => { const { stations, minutes } = LINES[line]!; return Math.abs(minutes[stations.indexOf(a)]! - minutes[stations.indexOf(b)]!); };
const ends = LINES[LINE]!.stations.filter((id) => !Object.entries(LINES).some(([other, l]) => other !== LINE && l.stations.includes(id)));

describe('how far out it is goes by the nearest platform she\'s won', () => {
	test('with only the first, it\'s from there, and the change is on top', () => {
		const { run } = start();
		expect(run.out[THERE]).toBeGreaterThan(0);
		for (const id of ends.filter((id) => along(LINE, THERE, id) < along(LINE, THIRD, id))) expect(run.out[id]).toBeCloseTo(run.out[THERE]! + change + along(LINE, THERE, id));
	});
	test('a save with another has it from that one, and nowhere\'s any farther', () => {
		const was = start().run.out, { run } = start([FIRST, OTHER]);
		expect(run.homes).toEqual([home.station, THERE]);
		for (const id of ends) expect(run.out[id]).toBeCloseTo(along(LINE, THERE, id));
		for (const id in was) expect(run.out[id]!, id).toBeLessThanOrEqual(was[id]! + 1e-9);
		// Nothing on home's own line is nearer to it.
		for (const id of LINES[home.line]!.stations) expect(run.out[id], id).toBe(was[id]);
		expect([joins(run, LINE), joins(run, home.line)]).toEqual([THERE, home.station]);
	});
	test('a third one comes along by itself', () => {
		const { out } = start([FIRST, OTHER, 'third']).run;
		for (const id of ends) expect(out[id]).toBeCloseTo(Math.min(along(LINE, THERE, id), along(LINE, THIRD, id)));
		expect(out[THIRD]).toBe(0);
	});
	test('on every line she gets on where home is, whichever of her platforms are on it too', () => {
		const { run } = start([FIRST, OTHER, 'third']);
		for (const [id, { stations }] of Object.entries(LINES)) if (stations.includes(home.station)) expect([id, joins(run, id)]).toEqual([id, home.station]);
	});
	test('it\'s the same for everybody who has the same ones, whatever else they have', () => {
		const won = [FIRST, OTHER], weak = start(won), strong = start(won, { owns: Object.keys(fightContent.upgrades), tools: Object.keys(fightContent.tools), lit: Object.values(LINES).flatMap((l) => l.stations), held: { powers: { 'arc-weld': 1 }, paid: 3 } });
		expect(strong.run.out).toEqual(weak.run.out);
	});
	test('a camp on the way wakes with today\'s, so a platform won since then counts', () => {
		const at = ends[0]!, s = start();
		Object.assign(s.run, { at: stand(s.run.lines, LINE, at), phase: 'fork' });
		s.run.lit.push(at);
		s.getOff();
		const camp = JSON.parse(JSON.stringify(s.camp())), wakes = (won: string[]) => Shift.wake(WITH, camp, day(won, { lit: [home.station, at] }))!.run.out;
		expect(camp).not.toHaveProperty('out');
		expect(wakes([FIRST])).toEqual(s.run.out);
		expect(wakes([FIRST, OTHER])).toEqual(start([FIRST, OTHER]).run.out);
		// Nobody camps at home.
		expect(Shift.wake(WITH, { ...camp, at: stand(s.run.lines, LINE, THERE) }, day([FIRST, OTHER], { lit: [home.station, THERE] }))).toBeNull();
	});
	test.todo('a camp at a platform that\'s hers by the next morning isn\'t lost: what she\'d found comes home');
	test('a trip that\'s under way when she wins one is nearer home from then on', () => {
		// Home's other room, moved to where this one is, with what has it still in there.
		const room = Object.keys(fightContent.rooms).find((id) => fightContent.rooms[id]!.kind === 'home' && id !== FIRST && fightContent.rooms[id]!.before)!, gates = Object.keys(fightContent.rooms).filter((id) => fightContent.rooms[id]!.kind === 'passage'), line = fightContent.rooms[room]!.line!;
		const content: FightContent = { ...fightContent, rooms: { ...fightContent.rooms, [room]: { ...fightContent.rooms[room]!, at: THERE } } }, s = start([FIRST], { lights: true, opened: gates }, content), was = s.run.out, far = LINES[line]!.stations.reduce((a, b) => (was[b]! > was[a]! ? b : a));
		const way = Object.entries(content.rooms[gates.find((id) => Object.values(content.rooms[id]!.leads!).some((l) => l.room === room))!]!.leads!), near = way.find(([, l]) => l.room === FIRST)![1];
		const to = approach(f(s), near);
		run(s, 1 + (near.takes ?? 0), to);
		expect(f(s).kind).toBe('passage');
		for (let i = 0; i < 20 && f(s).room !== content.rooms[room]!.before; i++) run(s, 1, { x: way.find(([, l]) => l.room === room)![0] === 'left' ? -1 : 1, y: 0 });
		expect([f(s).room, s.run.out]).toEqual([content.rooms[room]!.before, was]);
		beat(f(s));
		for (let i = 0; i < 20 && !s.run.won.includes(room); i++) run(s, 1);
		expect([s.run.won, s.run.homes]).toEqual([[FIRST, room], [home.station, THERE]]);
		expect(s.run.out).toEqual(start([FIRST, room], {}, content).run.out);
		// A trip from here is from here, and its train going hasn't everything worked out again.
		const { out: now } = s.run;
		run(s, 1);
		expect([s.run.been, s.run.out === now]).toEqual([[THERE], true]);
		s.giveUp();
		expect(report(s.run, 'test').from).toBe(THERE);
		expect(s.run.out[far]).toBeLessThanOrEqual(was[far]!);
		expect(Object.keys(was).some((id) => s.run.out[id]! < was[id]! - 1)).toBe(true);
		// And so is what she meets.
		const at = LINES[LINE]!.stations.at(-1)!, out = (o: typeof was) => farOut({ content, run: { ...s.run, out: o, at: stand(s.run.lines, LINE, at) }, fight: { ...f(s), kind: 'station' } });
		expect(out(s.run.out)).toBeLessThan(out(was));
	});
	test('out on a line there\'s no getting to without its platform, somebody testing it has that, built or not', () => {
		expect(wonFor(fightContent, home.line, LINE)).toEqual([FIRST, OTHER]);
		expect(wonFor(fightContent, home.line, home.line)).toEqual([FIRST]);
	});
});
