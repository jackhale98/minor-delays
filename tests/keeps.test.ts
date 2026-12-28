import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { settle } from '../src/art/places.ts';
import { checkFight, checkKeeps } from '../src/content/fight.ts';
import { fightContent, lines } from '../src/content/index.ts';
import type { FightContent } from '../src/rules/content.ts';
import { Shift } from '../src/rules/shift.ts';
import { f, HOME, light, line, board, places, RIVET, run, start, stations } from './rules.ts';

// Two made-up things to bring home, whatever the real ones are.
const THERE = stations[HOME + 1]!, NEXT = stations[HOME + 2]!;
const content: FightContent = { ...fightContent, things: { ...fightContent.things, parcel: { size: 6, solid: true }, crate: { size: 6 } }, keeps: { clock: { name: 'the clock', at: THERE, thing: 'parcel' }, radio: { name: 'the radio', at: NEXT, thing: 'crate' } } };
const begin = (more = {}) => start(RIVET, more, content);
/** Out to the next station, with its lights on by the end of it. */
function out(s: Shift): Shift {
	board(s);
	run(s, 90, () => { s.run.health = s.run.full; return { x: 0, y: 0 }; });
	while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
	s.getOff();
	if (f(s).kind === 'station') light(s);
	return s;
}
const reach = (s: Shift) => { const { x, y } = content.rooms[f(s).room]!.uses!.find((u) => u.does === 'take')!; Object.assign(f(s).player, { x, y }); return s; };
const kinds = (s: Shift) => f(s).things.map((t) => t.kind);

describe('things to bring home', () => {
	test('are on the platform once it\'s lit, and picked up by hand', () => {
		const s = out(begin());
		expect(f(s).kind).toBe('stop');
		expect(kinds(s)).toContain('parcel');
		expect(s.take()).toBeNull();
		expect(reach(s).near?.does).toBe('take');
		expect(s.take()).toBe('clock');
		expect(kinds(s)).not.toContain('parcel');
		expect(s.near?.does).not.toBe('take');
		expect(s.take()).toBeNull();
		expect(s.run.carrying).toEqual(['clock']);
	});
	test('are hers when she gets home, and back where they were if she doesn\'t', () => {
		for (const [end, brought] of [['home', ['clock']], ['down', []], ['gave-up', []]] as const) {
			const s = reach(out(begin()));
			s.take();
			expect(s.brought).toEqual([]);
			s.run.end = end;
			expect(s.brought, end).toEqual(brought);
		}
	});
	test('aren\'t there any more once they\'re at home', () => {
		const s = out(begin({ has: ['clock'] }));
		expect(kinds(s)).not.toContain('parcel');
		expect(reach(s).near).toBeNull();
	});
	test('come along when she camps, and only the ones that exist', () => {
		const s = reach(out(begin()));
		s.take();
		const camp = s.camp()!, now = { kind: 'day', line: line.id, stations, places, lit: [...s.run.lit] }, wake = (carrying: unknown, has: string[] = []) => Shift.wake(content, { ...camp, carrying: carrying as string[] }, { ...now, has })!.run.carrying;
		expect(wake(camp.carrying)).toEqual(['clock']);
		expect(kinds(Shift.wake(content, camp, now)!)).not.toContain('parcel');
		expect(wake(['gone', 7, 'radio', 'radio'])).toEqual(['radio']);
		expect(wake(undefined)).toEqual([]);
		expect(wake(['clock'], ['clock'])).toEqual([]);
	});
	test('one that\'s retired doesn\'t turn up', () => {
		const s = out(start(RIVET, {}, { ...content, keeps: { clock: { ...content.keeps.clock!, hidden: true } } }));
		expect(kinds(s)).not.toContain('parcel');
	});
	test('each has a station of its own that\'s really there, and a drawing', () => {
		const wrong = (change: (c: FightContent) => void) => { const c = structuredClone(content); change(c); return checkKeeps(c, stations).join('\n'); };
		expect(wrong(() => {})).toBe('');
		expect(wrong((c) => { c.keeps.clock!.at = 'place-gone'; })).toContain('no station called "place-gone"');
		expect(wrong((c) => { c.keeps.clock!.thing = 'gone'; })).toContain('no thing called "gone"');
		expect(wrong((c) => { c.keeps.radio!.at = THERE; })).toContain('only room for one');
		for (const { thing } of Object.values(fightContent.keeps)) expect(art.things[thing], thing).toBeDefined();
		expect(checkKeeps(fightContent, [...lines.values()].flatMap((l) => l.line.stations.map((s) => s.id)))).toEqual([]);
	});
	test('stand at home only once she has them', () => {
		const home = { ...fightContent.rooms.home!, things: [{ thing: 'crate', x: 200, y: 140, has: 'clock' }, { thing: 'parcel', x: 240, y: 140 }] }, here = { ...content, rooms: { ...content.rooms, home } };
		expect(kinds(start(RIVET, { lights: true }, here))).toEqual(['parcel']);
		expect(kinds(start(RIVET, { lights: true, has: ['clock'] }, here))).toEqual(['crate', 'parcel']);
		home.things[0]!.has = 'gone';
		expect(checkFight(here, { kinds: [], loads: [], alerts: [] }).join('\n')).toContain('no thing to bring home called "gone"');
	});
	test('all have a place at home', () => {
		const { pieces, looks } = art.home.camp, used = new Set([...pieces, ...looks, ...Object.values(fightContent.rooms).flatMap((r) => r.things)].map((p) => p.has));
		expect(Object.keys(fightContent.keeps).filter((id) => !used.has(id))).toEqual([]);
	});
	test('show up at home when she has them, and people when their stations are lit', () => {
		const sheet = art.home.sheet, [a, b] = Object.keys(sheet) as [string, string], camp = { pieces: [{ draw: a, x: 0, y: 0, has: 'clock' }, { draw: b, x: 9, y: 0, lit: 2 }], looks: [{ thing: 'kettle', draw: 'kettle-home', has: 'radio' }] };
		const drawn = (lit: number, has: string[]) => { const { also, looks } = settle({ width: 460, floor: [], bays: [] }, camp, sheet, lit, has); return [...also!.map((p) => p.draw), ...Object.values(looks!)]; };
		expect(drawn(0, [])).toEqual([]);
		expect(drawn(0, ['clock'])).toEqual([a]);
		expect(drawn(2, ['radio'])).toEqual([b, 'kettle-home']);
	});
});
