import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkArt } from '../src/art/check.ts';
import { contentProblems, fightContent, home, lines, published, rails } from '../src/content/index.ts';
import { beyondAt, goIn, inSight } from '../src/rules/beyond.ts';
import { Shift } from '../src/rules/shift.ts';
import { keepOut } from '../src/rules/surroundings.ts';
import { stand } from '../src/rules/track.ts';

// What there is to bring home. Where its room has a spot for it, it's been there all along and nothing points at it. Anywhere else it still turns up with the lights, with a sign on.

const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
const ALL = Object.entries(fightContent.keeps).flatMap(([id, k]) => {
	const line = Object.keys(LINES).find((l) => LINES[l]!.stations.includes(k.at!));
	return k.at && k.thing && !k.hidden && line ? [{ id, at: k.at, thing: k.thing, line }] : [];
});
type One = (typeof ALL)[number];
/** In the room it's in, with the station dark or lit, for somebody who has these at home. */
function inside({ at, line }: One, lit: boolean, has: string[] = []): Shift {
	const s = Shift.start(fightContent, { seed: 1, weapon: Object.keys(fightContent.weapons)[0]!, kind: 'day', lines: LINES, line: home.line, home: home.station, lit: lit ? [home.station, at] : [home.station], has, owns: [], tools: [], tool: null }), below = beyondAt(fightContent, at);
	Object.assign(s.run, { at: stand(s.run.lines, line, at), phase: 'fork' });
	s.getOff();
	if (below) { s.run.beyond = { place: at, seconds: 0, taken: [], rooms: {} }; goIn(fightContent, s.run, Object.keys(below.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === 'take'))!, null); }
	// Whatever's guarding it has been seen to.
	if (lit) s.run.fight!.boss = null;
	return s;
}
const roomOf = (s: Shift) => fightContent.rooms[s.run.fight!.room]!, take = (s: Shift) => roomOf(s).uses!.find((u) => u.does === 'take')!, sees = (s: Shift, { thing }: One) => s.run.fight!.things.filter((t) => t.kind === thing).map(({ x, y }) => [x, y]);
const by = (s: Shift, x: number, y: number) => { Object.assign(s.run.fight!.player, { x, y }); return s.near?.does; };
const SPOTTED = ALL.filter((one) => inSight(roomOf(inside(one, true))));

describe('what there is to bring home', () => {
	test.each(ALL)('$id is somewhere she can walk to and take it, once $at is lit', (one) => {
		const s = inside(one, true), sim = { content: fightContent, run: s.run, fight: s.run.fight! }, { player, width, top, bottom } = sim.fight, { x, y, reach } = take(s), from = { x: Math.round(player.x / 4) * 4, y: Math.round(player.y / 4) * 4 };
		const free = (at: { x: number; y: number }) => { const to = { ...at }; keepOut(sim, to, 4); return Math.hypot(to.x - at.x, to.y - at.y) < 0.5; }, been = new Set([`${from.x} ${from.y}`]), next = [from], ends: typeof next = [];
		for (const at of next) {
			if (Math.hypot(at.x - x, at.y - y) <= reach) ends.push(at);
			for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]] as const) { const to = { x: at.x + dx, y: at.y + dy }, id = `${to.x} ${to.y}`; if (!been.has(id) && to.x > 8 && to.x < width - 8 && to.y >= top && to.y <= bottom && free(to)) { been.add(id); next.push(to); } }
		}
		expect(ends.some((at) => by(s, at.x, at.y) === 'take')).toBe(true);
		expect(sees(s, one)).toHaveLength(1);
		expect(s.take()).toBe(one.id);
		expect(sees(s, one)).toEqual([]);
	});
	test.each(ALL)('$id isn\'t at $at for anybody who has it at home', (one) => {
		for (const lit of [false, true]) { const s = inside(one, lit, [one.id]), { x, y } = take(inside(one, true)); expect(sees(s, one)).toEqual([]); expect(by(s, x, y)).not.toBe('take'); }
	});
	test('some of it is part of the room by now', () => expect(SPOTTED.length).toBeGreaterThan(2));
	test.each(SPOTTED)('$id has been there all along, with nothing pointing at it', (one) => {
		const [dark, lit] = [inside(one, false), inside(one, true)], [spot] = sees(dark, one), { x, y } = take(lit), { notes, frames } = art.things[one.thing]!;
		expect(sees(dark, one)).toHaveLength(1);
		expect(sees(lit, one)).toEqual([spot]);
		// Not until the lights are on, and not from where she comes in, gets on a train or goes up.
		if (!beyondAt(fightContent, one.at) || beyondAt(fightContent, one.at)!.lights) expect(by(dark, x, y)).not.toBe('take');
		const { start, uses, doors } = roomOf(lit);
		for (const at of [...(start ? [start] : []), ...uses!.filter((u) => u.does !== 'take'), ...(doors ?? []).map((door) => ({ x: door, y: roomOf(lit).top + 8 }))]) expect(by(lit, at.x, at.y)).not.toBe('take');
		expect(Object.keys(fightContent.things[one.thing]!)).toEqual(['size']);
		expect([notes.sign, notes.light, notes.bright, frames.glint]).toEqual([undefined, undefined, undefined, undefined]);
		// No nest's on it, nor right in front of it.
		for (const n of roomOf(dark).nests?.at ?? []) expect(Math.hypot(n.x - spot![0]!, n.y - spot![1]!)).toBeGreaterThanOrEqual(30);
	});
	test('is back if she goes down before she gets it home', () => {
		for (const one of SPOTTED) { const s = inside(one, true), { x, y } = take(s); by(s, x, y); s.take(); expect(s.run.carrying).toEqual([one.id]); expect(s.run.has).toEqual([]); expect(sees(inside(one, true), one)).toHaveLength(1); }
	});
	test('is reported if it moves, gets in the way, gives itself away or has a sign on', () => {
		const wrong = (change: (c: typeof fightContent) => void) => { const own = structuredClone(published); change(own.content); return contentProblems(own).join('\n'); }, spots = (kind: string) => (c: typeof fightContent) => Object.values(c.rooms).find((r) => r.kind === kind && !r.hidden && inSight(r))!, { thing } = SPOTTED[0]!;
		expect(wrong((c) => { spots('station')(c).things.find((t) => t.role === 'keep')!.x += 1; })).toContain('what there is to take home has to be in the same place');
		expect(wrong((c) => { c.things[thing]!.solid = true; })).toContain(`things/${thing}: it's been there all along, so it can't stop anybody`);
		expect(wrong((c) => { spots('beyond')(c).uses!.find((u) => u.does === 'take')!.reach = 30; })).toContain('or the button gives it away');
		const own = structuredClone(art);
		own.things[thing]!.notes.sign = ['FREE'];
		expect(checkArt(own, fightContent).join('\n')).toContain(`art/things/${thing}: she has to spot it for herself`);
	});
});
