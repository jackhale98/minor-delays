import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { atPlatform, safe } from '../src/rules/fight.ts';
import { bring, farOut, wave } from '../src/rules/growth.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { board, f, HOME, light, OPEN, RIVET, run, start, stations, STILL, LINES, where, ids, alongFront } from './rules.ts';

// A trip: out from home to light a station, and back again.

const arrive = (s: Shift) => { Object.assign(f(s), { growth: [], left: 0.01, jolt: null, nextWave: 1e6 }); run(s, 2); while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); };
const THIEF = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'steal')!;
const BACK = { trip: 'back', direction: 0 as const, to: stations[0]! };
/** On the lit platform one stop out. */
const lit = (more = {}) => { const s = start(RIVET, more); board(s); arrive(s); s.getOff(); light(s); expect(f(s).kind).toBe('stop'); return s; };
const today = (more = {}) => ({ kind: 'day', lines: LINES, lit: [stations[HOME]!, stations[HOME + 1]!], ...more });

describe('a lit platform', () => {
	test('is safe, however long you stay, and pays nothing', () => {
		const s = lit(), { powers, paid } = structuredClone(s.run);
		expect(safe(f(s))).toBe(true);
		expect(atPlatform(f(s))).toBe(true);
		run(s, 200, (t) => ({ x: Math.sin(t), y: Math.cos(t), special: true, bait: true }));
		expect(f(s)).toMatchObject({ growth: [], coming: [] });
		expect(s.run).toMatchObject({ phase: 'fight', powers, paid });
	});
	test('is the same place as it was in the dark, and she stays where she is', () => {
		const { width, top, bottom, things } = fightContent.rooms['lit-platform']!, solid = things.filter((t) => t.thing && fightContent.things[t.thing]!.solid);
		for (let x = 20; x <= width - 20; x += 26) for (const y of [top + 6, top + 40, (top + bottom) / 2, bottom - 4]) for (const face of [1, -1] as const) {
			const s = start();
			board(s); arrive(s); s.getOff();
			for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
			for (let i = 0; i < 300 && f(s).over !== 'lit'; i++) run(s, 0.1);
			Object.assign(f(s).player, { x, y, face });
			const was = f(s), kept = { ...was.player };
			for (let i = 0; i < 300 && f(s) === was; i++) { Object.assign(kept, { x: was.player.x, y: was.player.y, face: was.player.face }); s.step(STILL); }
			const { player } = f(s), clear = solid.every((t) => Math.hypot(t.x - kept.x, t.y - kept.y) >= (t.size ?? fightContent.things[t.thing!]!.size) + 4);
			expect([f(s).kind, f(s).width, player.face]).toEqual(['stop', was.width, kept.face]);
			// At most she's moved out of her own way to where a tent has gone up.
			expect(Math.hypot(player.x - kept.x, player.y - kept.y), `${x} ${y}`).toBeLessThan(clear ? 0.01 : 18);
			s.step(STILL);
			expect(Math.hypot(f(s).player.x - player.x, f(s).player.y - player.y)).toBeLessThan(0.01);
		}
	});
	test('still has every cell on the floor that was there in the dark, for as long as she\'s about, and they heal her', () => {
		const s = start();
		board(s); arrive(s); s.getOff();
		const nests = f(s).growth.filter((e) => e.nest), was = f(s);
		Object.assign(was, { nextWave: 1e6, coming: [], growth: [...nests] });
		// Somebody's going through her things, and has two of hers on it when the lights come on.
		bring({ content: fightContent, run: s.run, fight: was }, THIEF, was.width / 2, was.bottom - 10, { got: { hearts: 2, charge: 0 } });
		for (const e of nests) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		s.run.health = 1;
		for (let i = 0; i < 300 && f(s) === was; i++) { Object.assign(was.player, { x: 20, y: was.top + 4, safe: 99 }); s.step(STILL); }
		const lying = f(s).hearts.length;
		expect([f(s).kind, lying]).toEqual(['stop', nests.length * 2 + 2]);
		run(s, 60);
		expect(f(s).hearts).toHaveLength(lying);
		// All of them can be got to, and picking one up is all it takes.
		for (const { x, y } of [...f(s).hearts]) {
			for (let i = 0; i < 1200 && f(s).hearts.some((h) => h.x === x && h.y === y); i++) { const { player: p } = f(s), d = Math.hypot(x - p.x, y - p.y) || 1, round = i % 90 > 60 ? 1 : 0; s.step({ x: (x - p.x) / d + round, y: (y - p.y) / d - round }); }
			expect(f(s).hearts.some((h) => h.x === x && h.y === y), `${x} ${y}`).toBe(false);
		}
		expect(s.run.health).toBe(Math.min(s.run.full, 1 + lying));
	});
	test('has trains both ways', () => {
		for (const direction of [0, 1] as const) {
			const s = lit();
			expect(board(s, { direction, to: stations.at(-direction)! })).toBe(true);
			expect([s.run.direction, s.next]).toEqual([direction, stations[HOME + (direction ? 2 : 0)]]);
		}
	});
	test('has a tunnel only where nothing\'s coming, and never off the end of the line', () => {
		const walks = (x: number, tunnels: { down: boolean; up: boolean }) => { const s = lit(); run(s, 8, () => alongFront(s, x, tunnels)); return f(s).kind; };
		expect([walks(1, { down: true, up: false }), walks(1, { down: false, up: true }), walks(-1, { down: true, up: false }), walks(-1, { down: false, up: true })]).toEqual(['stop', 'tunnel', 'tunnel', 'stop']);
		const end = start(RIVET, { home: stations.at(-1)!, lit: [stations.at(-1)!], lights: true });
		run(end, 6, () => alongFront(end));
		expect(f(end).kind).toBe('home');
	});
});

describe('going back', () => {
	test('getting off at home ends the shift, with what was lit on the way', () => {
		const s = lit();
		board(s, BACK);
		arrive(s);
		expect(s.run).toMatchObject({ phase: 'fork', at: where(HOME) });
		s.getOff();
		expect(s.run).toMatchObject({ phase: 'over', end: 'home' });
		expect(report(s.run, 'x')).toMatchObject({ end: 'home', cleared: [stations[HOME + 1]], from: stations[HOME], to: stations[HOME] });
	});
	test('you can ride on past home', () => {
		const s = lit();
		board(s, BACK);
		arrive(s);
		s.ride(120);
		expect(s.next).toBe(stations[HOME - 1]);
		arrive(s);
		s.getOff();
		expect(f(s).kind).toBe('station');
	});
	test('a station pays once a trip, so going back and forth earns nothing', () => {
		const s = lit(), { powers } = structuredClone(s.run);
		s.run.health = 1;
		for (let i = 0; i < 6; i++) { board(s, i % 2 ? {} : BACK); arrive(s); expect(s.run.phase).toBe('fork'); if (i % 2) s.getOff(); else { s.run.phase = 'fight'; } }
		expect(s.run).toMatchObject({ powers, health: 1 });
	});
	test('getting off where it\'s lit is a rest, not the end', () => {
		const s = start(RIVET, { lit: [stations[HOME]!, stations[HOME + 1]!] });
		board(s);
		arrive(s);
		s.getOff();
		expect(s.run).toMatchObject({ phase: 'fight', end: null, cleared: [] });
		expect(f(s).kind).toBe('stop');
	});
	test('growth is toughest far from home, and eases off on the way back', () => {
		const timed = (minutes: number[]) => ({ lines: { Blue: { ...LINES.Blue!, minutes } } }), EVEN = timed(stations.map((_, i) => i * 2)), far = (at: number, direction: 0 | 1) => { const s = start(RIVET, EVEN); board(s, { direction, to: stations.at(-direction)! }); Object.assign(s.run, { at: where(at), going: [] }); return farOut({ content: s.content, run: s.run, fight: f(s) }); };
		expect([far(HOME, 1), far(HOME + 1, 1), far(HOME + 3, 1), far(HOME + 3, 0), far(HOME + 1, 0)]).toEqual([0, 2, 6, 4, 0]);
		expect(far(HOME - 2, 0)).toBe(4);
		// On foot too, whichever way she's walking.
		const walk = (at: number, direction: 0 | 1) => { const s = start(RIVET, EVEN); Object.assign(s.run, { at: where(at), direction }); return farOut({ content: s.content, run: s.run, fight: { ...f(s), kind: 'tunnel' } }); };
		expect([walk(HOME + 3, 1), walk(HOME + 3, 0), walk(HOME + 1, 0)]).toEqual([6, 4, 0]);
		// A ride past several is as hard as the middle of it, there and back.
		const past = (at: number, going: number[]) => { const s = start(RIVET, EVEN); board(s); Object.assign(s.run, { at: where(at), going: ids(...going), direction: going[0]! > at ? 1 : 0 }); return farOut({ content: s.content, run: s.run, fight: f(s) }); };
		expect([past(HOME, [HOME + 1, HOME + 2, HOME + 3]), past(HOME + 3, [HOME + 2, HOME + 1, HOME])]).toEqual([2, 2]);
	});
	test('a long way out each minute counts for less, and it still gets harder with every stop', () => {
		const { after, counts } = fightContent.shifts.far.eases, step = 4, minutes = stations.map((_, i) => Math.abs(i - HOME) * step), s = start(RIVET, { lines: { Blue: { ...LINES.Blue!, minutes: stations.map((_, i) => i * step) } } });
		const out = stations.slice(HOME).map((_, i) => farOut({ content: s.content, run: { ...s.run, at: where(HOME + i) }, fight: { ...f(s), kind: 'station' } })), real = minutes.slice(HOME);
		expect(real.at(-1)).toBeGreaterThan(after);
		real.forEach((m, i) => expect(out[i]).toBeCloseTo(m <= after ? m : after + (m - after) * counts));
		out.slice(1).forEach((m, i) => expect(m).toBeGreaterThan(out[i]!));
	});
	test('counts real minutes, so a long gap between two stations is harder than a short one', () => {
		const { out } = start(RIVET, { lines: { Blue: { ...LINES.Blue!, minutes: stations.map((_, i) => (i > HOME ? i * 2 + 9 : i * 2)) } } }).run;
		expect(ids(HOME - 1, HOME, HOME + 1).map((id) => out[id])).toEqual([2, 0, 11]);
	});
	test('and there\'s more of it out there', () => {
		const most = (at: number) => { const s = start(); board(s); Object.assign(s.run, { at: where(at), going: [] }); for (let i = 0; i < 40; i++) wave({ content: fightContent, run: s.run, fight: f(s) }, 5); return f(s).coming.length; };
		expect(most(HOME + 6)).toBeGreaterThan(most(HOME) + 5);
	});
	test('holding a dark platform pays while trains are still due, tunnels open or not', () => {
		const waited = (closed: boolean) => { const s = start(); run(s, 20, () => { s.run.health = s.run.full; return { ...STILL, tunnels: OPEN, closed }; }); return f(s).waited; };
		expect(waited(false)).toBeGreaterThan(19);
		expect(waited(true)).toBe(0);
	});
});

describe('camp', () => {
	test('can only be made on a lit platform', () => {
		const s = start(RIVET, { lights: true });
		expect(s.camp()).toBeNull();
		run(s, 0.1);
		const out = start();
		expect(out.camp()).toBeNull();
		board(out);
		expect(out.camp()).toBeNull();
	});
	test('picks up where you left off, through a save', () => {
		const s = lit();
		s.run.health = 3;
		const camp = JSON.parse(JSON.stringify(s.camp())), again = Shift.wake(fightContent, camp, today({ kind: 'late' }))!;
		const { powers, weapon, health, been, cleared, stops, at, log, seed } = s.run;
		expect(again.run).toMatchObject({ phase: 'fight', kind: 'late', powers, weapon, health, been, cleared, stops, at, log, seed });
		expect(f(again)).toMatchObject({ kind: 'stop', growth: [], player: fightContent.rooms['lit-platform']!.wakes });
		expect(f(s).player.x).not.toBe(f(again).player.x);
		expect(again.camp()).toEqual({ ...camp, ids: expect.any(Number), seed: expect.any(Number) });
		board(again, BACK);
		arrive(again);
		again.getOff();
		expect(again.run).toMatchObject({ end: 'home', cleared: [stations[HOME + 1]] });
	});
	test('the same camp plays out the same way', () => {
		const camp = lit().camp()!, plays = () => { const s = Shift.wake(fightContent, camp, today())!; board(s); run(s, 20, (t) => (t % 2 < 1 ? { x: 1, y: 0 } : STILL)); return JSON.stringify(s.run); };
		expect(plays()).toBe(plays());
	});
	test('one that doesn\'t fit any more is let go', () => {
		const camp = lit().camp()!, wakes = (more: object, now = {}) => Shift.wake(fightContent, { ...camp, ...more }, today(now));
		expect(wakes({})).not.toBeNull();
		for (const spoiled of [{ weapon: 'constructor' }, { version: 9 }, { version: 1 }, { at: stations[HOME + 1] }, { at: null }, ...[{ line: 'Purple' }, { line: 'constructor' }, { station: 'place-nowhere' }, { station: stations[HOME] }, { platform: 'the-roof' }].map((wrong) => ({ at: { ...camp.at, ...wrong } })), { home: 'place-nowhere' }, { weapon: 'spoon' }, { health: 0 }, { health: 'x' }, { full: undefined }, { full: '5' }, { cleared: 'x' }, { cleared: null }, { cleared: ['nowhere'] }, { been: [7] }, { stops: null }, { killed: -1 }, { paid: 0.5 }, { ids: 0 }]) expect(wakes(spoiled), JSON.stringify(spoiled)).toBeNull();
		expect(wakes({}, { lit: [stations[HOME]!] })).toBeNull();
		expect(wakes({ powers: { ...camp.powers, 'long-gone': 2, 'third-hand': -1, constructor: 1 } })!.run.powers).toEqual(camp.powers);
		expect(wakes({ powers: null })!.run.powers).toEqual({});
	});
	test('half a log is mended, and doesn\'t stop the game', () => {
		const camp = lit().camp()!;
		for (const log of [undefined, null, 7, {}, { hurtBy: null, rooms: {} }, { ...camp.log, choices: undefined }]) {
			const s = Shift.wake(fightContent, { ...camp, log } as never, today())!;
			board(s);
			f(s).player.safe = 0;
			run(s, 30);
			expect(Object.keys(s.run.log).sort(), JSON.stringify(log)).toEqual(Object.keys(camp.log).sort());
			Object.assign(s.run, { end: 'down', phase: 'over' });
			expect(report(s.run, 'x').end).toBe('down');
		}
	});
	test('counts from the moment the lights come on', () => {
		const s = start();
		board(s);
		arrive(s);
		s.getOff();
		for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 });
		for (let i = 0; i < 300 && f(s).over !== 'lit'; i++) run(s, 0.1);
		expect(f(s).ending).toBeGreaterThan(0);
		const again = Shift.wake(fightContent, s.camp()!, today())!;
		expect(again.run).toMatchObject({ at: where(HOME + 1), cleared: [stations[HOME + 1]] });
		expect(f(again).kind).toBe('stop');
	});
});

describe('a lit platform is checked', () => {
	const ID = Object.keys(fightContent.rooms).find((id) => fightContent.rooms[id]!.kind === 'stop')!;
	test('there\'s one, with somewhere to camp, something to read, room for something to take and a tool, a way down, and one up', () => expect(fightContent.rooms[ID]!.uses!.map((u) => u.does)).toEqual(['camp', 'read', 'take', 'tool', 'down', 'bus']));
});
