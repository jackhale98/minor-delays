import { describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkArt } from '../src/art/check.ts';
import { contentProblems, fightContent, home, lines, published, rails } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { Sprites } from '../src/drawing/sprites.ts';
import { toTool } from '../src/play/trial.ts';
import { beyondAt, goIn, inSight, tucked } from '../src/rules/beyond.ts';
import { Shift } from '../src/rules/shift.ts';
import { bossMark } from '../src/rules/boss.ts';
import { keepOut } from '../src/rules/surroundings.ts';
import { stand } from '../src/rules/track.ts';

// What there is to bring home. Where its room has a spot for it, it's been there all along and nothing points at it. Anywhere else it still turns up with the lights, with a sign on.

const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
const ALL = Object.entries(fightContent.keeps).flatMap(([id, k]) => {
	const line = Object.keys(LINES).find((l) => LINES[l]!.stations.includes(k.at!));
	return k.at && k.thing && !k.hidden && line ? [{ id, at: k.at, thing: k.thing, line }] : [];
});
type One = (typeof ALL)[number];
/** The place it's in, if it isn't on the platform. It is where there's something in the way of the place. */
const down = (id: string) => { const place = beyondAt(fightContent, id); return place?.by ? undefined : place; };
/** In the room it's in, with the station dark or lit, for somebody who has these at home. */
function inside({ at, line }: One, lit: boolean, has: string[] = []): Shift {
	const s = Shift.start(fightContent, { seed: 1, weapon: Object.keys(fightContent.weapons)[0]!, kind: 'day', lines: LINES, line: home.line, home: home.station, lit: lit ? [home.station, at] : [home.station], has, owns: [], tools: [], tool: null }), below = down(at);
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
		if (!down(one.at) || down(one.at)!.lights) expect(by(dark, x, y)).not.toBe('take');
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

describe('a tool she has to spot', () => {
	const OUT = Object.entries(fightContent.tools).flatMap(([id, t]) => (t.from && !t.hidden && down(t.from) ? [{ id, at: t.from, thing: t.thing!, leaves: t.leaves! }] : [])), line = (at: string) => Object.keys(LINES).find((l) => LINES[l]!.stations.includes(at))!;
	/** Beside where it is, with the place cleared. */
	const beside = (at: string, tools: string[] = []): Shift => { const s = Shift.start(fightContent, { seed: 1, weapon: Object.keys(fightContent.weapons)[0]!, kind: 'day', lines: LINES, line: home.line, home: home.station, lit: [home.station, at], has: [], owns: [], tools, tool: null }); s.run.at = stand(s.run.lines, line(at), at); s.run.phase = 'fight'; const { boss } = down(at)!; if (boss) s.run.opened.push(bossMark(at, boss)); toTool(s, {}); return s; };
	const HID = OUT.filter(({ at }) => tucked(roomOf(beside(at)))), use = (s: Shift) => roomOf(s).uses!.find((u) => u.does === 'tool')!, lying = (s: Shift, thing: string) => s.run.fight!.things.filter((t) => t.kind === thing).map(({ x, y }) => ({ x, y }));
	test('there is one', () => expect(HID.length).toBeGreaterThan(0));
	test.each(HID)('$id has its case where it\'s always been, open and empty once she has it, and starts nothing', ({ id, at, thing, leaves }) => {
		const s = beside(at), { x, y } = tucked(roomOf(s))!, { x: byX, y: byY } = use(s);
		expect([lying(s, thing), lying(s, leaves)]).toEqual([[{ x, y }], []]);
		expect(by(s, byX + 30, byY + 14)).not.toBe('tool');
		expect(by(s, byX, byY)).toBe('tool');
		expect(s.takeTool()).toBe(id);
		expect([lying(s, thing), lying(s, leaves), s.run.loan]).toEqual([[], [{ x, y }], undefined]);
		expect(lying(beside(at, [id]), leaves)).toEqual([{ x, y }]);
	});
	test('its case has no lamp on, and every other one has', () => {
		const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' || name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : name === 'createImageData' || name === 'getImageData' ? (a: number, b: number, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true }), canvas = () => ({ width: 0, height: 0, getContext: () => pen });
		vi.stubGlobal('document', { createElement: canvas });
		const cased = vi.spyOn(Sprites.prototype, 'cased');
		for (const { at, thing } of OUT) {
			cased.mockClear();
			// Somebody who's asked for less movement has the lamp on all the time.
			const scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, fightContent, true);
			scene.resize(852, 393);
			scene.draw(beside(at).run, { name: '', color: '#123456', read: 0 }, { train: null, stick: null, exits: { down: false, up: false }, name: (id) => id });
			expect([thing, cased.mock.calls.length > 0, cased.mock.calls.some(([, lit]) => lit)]).toEqual([thing, true, !HID.some((h) => h.thing === thing)]);
		}
		vi.restoreAllMocks(); vi.unstubAllGlobals();
	});
	test('is reported if it has a light, no case, a button that gives it away, or something to fight for it', () => {
		const wrong = (change: (c: typeof fightContent) => void) => { const own = structuredClone(published); change(own.content); return contentProblems(own).join('\n'); }, { id, at, thing } = HID[0]!, room = Object.keys(fightContent.beyond[at]!.rooms).find((r) => tucked(fightContent.rooms[r]!))!;
		expect(wrong((c) => { delete c.tools[id]!.leaves; })).toContain('"leaves" its case behind');
		expect(wrong((c) => { c.rooms[room]!.uses!.find((u) => u.does === 'tool')!.reach = 30; })).toContain('or the button gives it away');
		expect(wrong((c) => { c.rooms[room]!.lair = { x: 100, y: 110 }; })).toContain('stays in plain view');
		expect(wrong((c) => { delete c.beyond[at]!.boss; })).toContain('taking the tool starts something');
		for (const note of ['light', 'bright']) { const own = structuredClone(art); own.things[thing]!.notes[note] = [1]; expect(checkArt(own, fightContent).join('\n')).toContain(`art/things/${thing}: she has to spot it for herself`); }
		const own = structuredClone(art); delete own.tools.case;
		expect(checkArt(own, fightContent).join('\n')).toContain('There\'s no art/tools/case.txt');
	});
});
