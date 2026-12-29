import { describe, expect, test } from 'vitest';
import words from '../content/alerts.json' with { type: 'json' };
import { art } from '../src/art/index.ts';
import { Bot } from '../src/bots/bot.ts';
import { fightContent, lines } from '../src/content/index.ts';
import { about, parts, short, SWAPS, told } from '../src/play/notice.ts';
import { load } from '../src/play/save.ts';
import { fixing } from '../src/rules/finds.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Trouble } from '../src/rules/state.ts';
import { liveAlert, type RawAlert } from '../src/trains/alerts.ts';
import all from './recorded/alerts.json' with { type: 'json' };
import both from './recorded/alerts-blue-new-and-old.json' with { type: 'json' };
import blue from './recorded/alerts-blue.json' with { type: 'json' };
import { away, board, did, f, HOME, ids, LINES, RIVET, run, start, stations, where } from './rules.ts';

// Real alerts: what she's told, and what happens at a lit station that has one.

const { line } = lines.get('Blue')!, raw = [...both.data, ...blue.data, ...all.data] as unknown as RawAlert[];

describe('in the game\'s words', () => {
	/** As it was in its first few days. The older recording doesn't say. */
	const recorded = (id: string) => { const { attributes } = raw.find((a) => a.id === id)!; return liveAlert(line, { id, attributes: { ...attributes, lifecycle: 'NEW' } })!; };
	test.each([
		['1052877', 'Wood Island Elevator 890 (Wonderland platform to pedestrian bridge) is occupied.'],
		['1053215', 'Wonderland Elevator 703 (Main lobby to garage) is unavailable due to nesting.'],
		['1052938', 'Revere Beach Elevator 884 (Bowdoin platform to lobby) is unavailable due to nesting.'],
		['1001817', 'Bowdoin Escalator 125 (Lobby to street) is unavailable until further notice, pending hatching.'],
		['1052949', 'Blue Line: Delays of about 10 minutes due to a growth between Airport and Aquarium. Trains may stand by at stations.']
	])('alert %s', (id, text) => expect(told({ kind: 'live', stations: [], header: raw.find((a) => a.id === id)!.attributes.header! })).toBe(text));
	test('every one recorded, on any line, has exactly one thing wrong, or it\'s only the plain facts, and it always fits', () => {
		let swapped = 0;
		for (const header of raw.flatMap((a) => a.attributes.header ?? [])) for (const stations of [[], [3]]) for (const kind of ['held', 'dark', 'live'] as const) {
			const text = told({ header, kind, stations }), plain = stations.length ? words.plain.station : words.plain[kind];
			expect(text.length, text).toBeLessThanOrEqual(130);
			if (text === plain) continue;
			swapped++;
			// The rest of it is the MBTA's own, word for word.
			const said = SWAPS.find((s) => s.find.test(header) && (header.trim().replace(s.find, s.say) === text || header.trim().replace(s.find, s.say).startsWith(text)));
			expect(said, `${header} / ${text}`).toBeDefined();
			expect(header).not.toContain(text);
		}
		expect(swapped).toBeGreaterThan(20);
	});
	test('nothing\'s swapped beside a reason nobody knows, or inside one', () => {
		for (const why of ['is closed due to police activity', 'is unavailable due to a medical emergency', 'is closed following an earlier incident', 'is closed for an investigation']) expect(told({ header: `Airport ${why}.`, kind: 'live', stations: [3] }), why).toBe(words.plain.station);
		for (const [was, now] of [['is closed until further notice', 'is occupied until further notice'], ['is unavailable at this time', 'is occupied at this time'], ['is currently closed', 'is occupied'], ['is closed for major accessibility upgrades', 'is closed for nesting'], ['is late due to an earlier signal problem', 'is late due to a growth']]) expect(told({ header: `Airport ${was}.`, kind: 'live', stations: [3] })).toBe(`Airport ${now}.`);
	});
	test('words nobody has a swap for, and long ones, are only the plain facts', () => {
		expect(told({ header: 'Something nobody expected.', kind: 'live', stations: [3] })).toBe(words.plain.station);
		expect(told({ header: 'Something nobody expected.', kind: 'dark', stations: [] })).toBe(words.plain.dark);
		expect(told({ header: `Elevator 1 ${'and then on '.repeat(20)}is unavailable.`, kind: 'live', stations: [3] })).toBe(words.plain.station);
		// Only the first sentence, if that's what fits.
		expect(told({ header: `Elevator 1 is unavailable. ${'Go around by the street. '.repeat(20)}`, kind: 'live', stations: [3] })).toBe('Elevator 1 is occupied.');
	});
	test('under the station\'s own sign it\'s shorter', () => {
		expect(short(told(recorded('1052877')), 'Wood Island')).toBe('Elevator 890 is occupied.');
		expect(short('Service at Airport is out.', 'Nowhere')).toBe('Service at Airport is out.');
	});
	test('the station stands out, or the line if it\'s about all of it', () => {
		expect(parts({ text: 'Wood Island Elevator 890 is occupied.', station: 'Wood Island' }, 'Blue Line').filter((p) => p.strong).map((p) => p.words)).toEqual(['Wood Island']);
		expect(parts({ text: words.plain.station, station: 'Airport' }, 'Blue Line').map((p) => p.words).join('')).toBe(`Airport: ${words.plain.station}`);
	});
	test('everything content/alerts.json names is there', () => {
		const signs = Object.keys(art.things['alert-signs']!.frames), { plain, about: kinds } = words;
		expect(signs).toContain(about({ header: '', stations: [] }).sign);
		for (const a of kinds) {
			expect(signs, a.find).toContain(a.sign);
			if (!a.thing) continue;
			expect(Object.keys(fightContent.things), a.find).toContain(a.thing);
			expect(Object.keys(art.things[a.thing]!.frames), a.thing).toEqual(expect.arrayContaining(['whole', 'grown']));
		}
		for (const s of kinds) expect(() => new RegExp(s.find, 'i')).not.toThrow();
		expect(SWAPS.map((s) => String(s.find)).join()).not.toMatch(/undefined|\{[a-z]/);
		expect(Object.keys(plain).sort()).toEqual(['station', ...new Set(Object.keys(fightContent.shifts.alerts))].sort());
		for (const text of Object.values(plain)) expect(text.length).toBeLessThanOrEqual(130);
	});
});

describe('at a lit station that has one', () => {
	const KIND = 'live', LIT = ids(HOME, HOME + 1, HOME + 2), lift: Trouble = { kind: KIND, stations: ids(HOME + 1), thing: 'elevator' };
	/** How full a train is that stops everywhere. */
	const EACH = Object.keys(fightContent.shifts.loads).find((id) => fightContent.shifts.loads[id]!.lit === 'each')!;
	/** Rides to the next station, and gets off. */
	const arrive = (s: Shift) => { board(s, { load: EACH }); Object.assign(f(s), { growth: [], coming: [], left: 0.01, jolt: null, nextWave: 1e6 }); for (let i = 0; i < 60 && s.run.phase === 'fight'; i++) run(s, 0.1); while (s.run.phase === 'choose') s.choose(s.run.offers[0]!); expect(s.run).toMatchObject({ phase: 'fork', at: where(HOME + 1) }); s.getOff(); return s; };
	const out = (alerts: Trouble[], more: Parameters<typeof start>[1] = {}) => arrive(start(RIVET, { lit: LIT, alerts, ...more })), goes = (s: Shift) => { s.fix(); return s; };
	const win = (s: Shift) => { for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); s.run.health = s.run.full; return run(s, 4); };
	test('she gets off onto a lit platform, and it\'s there if she wants it', () => {
		const s = out([lift]), { health, found } = s.run;
		expect(f(s)).toMatchObject({ kind: 'stop', growth: [], coming: [], back: { thing: 'elevator' } });
		run(s, 30);
		expect(f(s)).toMatchObject({ kind: 'stop', growth: [], coming: [], back: { thing: 'elevator' } });
		expect(s.run).toMatchObject({ health, found, phase: 'fight', alerts: [lift] });
		// She can sleep there, or be on the next train.
		expect(s.camp()).not.toBeNull();
		board(s, { load: EACH });
		expect(f(s).kind).toBe('car');
	});
	test('going for it is a fight, with one nest, in what\'s broken', () => {
		const s = goes(out([lift]));
		expect(f(s)).toMatchObject({ kind: 'station', over: null, back: { thing: 'elevator' } });
		expect(f(s).growth.filter((e) => e.nest)).toMatchObject([{ x: f(s).back!.x, y: f(s).back!.y }]);
		// Afterwards it's just an elevator.
		win(s);
		expect(f(s).things.filter((t) => t.kind === 'elevator')).toHaveLength(1);
	});
	test('as many come up with it as on a ride there, and more the farther out it is', () => {
		const up = [HOME + 1, HOME + 4].map((i) => { const s = Shift.start(fightContent, { seed: 1, weapon: RIVET, kind: 'day', lines: LINES, line: 'Blue', home: stations[HOME]!, lit: ids(HOME, i), alerts: [{ kind: KIND, stations: ids(i) }] }); s.run.phase = 'fork'; s.run.at = where(i); s.getOff(); s.fix(); return f(s).coming.reduce((sum, { kind, more = 0 }) => sum + (fightContent.enemies[kind]!.counts ?? 1) * (1 + more), 0); });
		expect(up[0]).toBeGreaterThanOrEqual(3);
		expect(up[1]).toBeGreaterThan(up[0]!);
	});
	test('it\'s easier than lighting the station was, and it isn\'t nothing', () => {
		/** Someone middling gets off four stations out with two powers and all her health. How much of it goes, and how often she's done for. */
		const fight = (dark: boolean) => Array.from({ length: 12 }, (_, seed) => {
			const i = HOME + 4, s = Shift.start(fightContent, { seed, weapon: RIVET, kind: 'day', lines: LINES, line: 'Blue', home: stations[HOME]!, lit: stations.slice(HOME, dark ? i : i + 1), alerts: dark ? [] : [{ kind: KIND, stations: ids(i) }] }), bot = new Bot(seed + 7), { run: r } = s, was = Object.keys(fightContent.powers);
			Object.assign(r, { phase: 'fork', at: where(i), powers: { [was[seed % was.length]!]: 1, [was[(seed + 5) % was.length]!]: 1 } });
			s.getOff();
			s.fix();
			let hurt = 0;
			for (let n = 0; n < 60 * 200 && f(s).kind === 'station' && r.phase === 'fight'; n++) { const before = r.health; s.step(bot.input(s)); hurt += Math.max(0, before - r.health); }
			return { hurt, lost: +(r.phase === 'over') };
		}).reduce((a, b) => ({ hurt: a.hurt + b.hurt, lost: a.lost + b.lost }));
		const again = fight(false), first = fight(true);
		expect(again.hurt).toBeGreaterThan(3);
		expect(again.hurt).toBeLessThan(first.hurt * 0.7);
		expect(again.lost).toBeLessThan(first.lost);
	});
	test('it\'s on the platform, clear of both tracks and of everything that stands there, and nowhere she\'d board', () => {
		for (const { nests, things, top, bottom, doors, kind } of Object.values(fightContent.rooms)) if (kind === 'stop') for (const at of [nests!.at![0]!, nests!.or!]) {
			expect([at.y > top + 30, at.y < bottom - 30]).toEqual([true, true]);
			for (const t of things) if (t.thing) expect(Math.hypot(t.x - at.x, t.y - at.y)).toBeGreaterThan(40);
			for (const x of doors!) for (const y of [top, bottom]) expect(Math.hypot(Math.max(0, Math.abs(x - at.x) - 13), y - at.y)).toBeGreaterThan(44);
		}
	});
	test('walking to a train at either edge, right past it, never starts the fight', () => {
		for (const edge of ['doors', 'below'] as const) {
			const s = out([lift]), { back } = s.run.fight!, door = [...fightContent.rooms[s.run.fight!.room]!.doors!].sort((a, b) => Math.abs(a - back!.x) - Math.abs(b - back!.x))[0]!;
			// From the far side of it, and round the front.
			Object.assign(s.run.fight!.player, { x: back!.x + Math.sign(back!.x - door) * 20, y: back!.y + 24 });
			for (let i = 0; i < 600 && s.run.phase === 'fight'; i++) {
				const p = s.run.fight!.player, across = Math.abs(p.x - door) > 4;
				expect(s.run.fight!.kind).toBe('stop');
				s.step({ x: across ? Math.sign(door - p.x) : 0, y: across ? 0 : edge === 'below' ? 1 : -1, [edge]: 2 });
			}
			expect(s.run).toMatchObject({ phase: 'boarding', alerts: [lift] });
			expect(!!s.run.fight!.below).toBe(edge === 'below');
		}
	});
	test('winning pays once and leaves the station as it was', () => {
		const s = goes(out([lift])), before = s.run.found.length;
		away(s, 7.6);
		const happened = win(s);
		expect([did(happened, 'steady'), did(happened, 'lit')]).toEqual([1, 0]);
		expect(s.run.found.slice(before)).toEqual([{ find: 'fare-card', worth: 300 }]);
		expect(s.run).toMatchObject({ cleared: [], lit: LIT, alerts: [], log: { fixed: ids(HOME + 1) }, fight: { kind: 'stop', back: null } });
		expect(f(s).hearts.length).toBeGreaterThanOrEqual(2);
		// Nothing left to press.
		s.fix();
		expect(f(s).kind).toBe('stop');
	});
	test('however many are posted there, it\'s one visit', () => {
		const s = goes(out([lift, { kind: KIND, stations: ids(HOME + 1) }, { kind: KIND, stations: ids(HOME + 1, HOME + 2) }])), before = s.run.found.length;
		win(s);
		expect(s.run.found).toHaveLength(before + 1);
		expect(s.run.alerts).toEqual([{ kind: KIND, stations: ids(HOME + 2) }]);
		expect(f(s).back).toBeNull();
	});
	test('trouble on the whole line isn\'t anywhere to be cleared out', () => {
		const s = out([{ kind: KIND, stations: [] }]);
		expect(f(s)).toMatchObject({ kind: 'stop', back: null });
		s.fix();
		expect(f(s).kind).toBe('stop');
	});
	test('it\'s never at home', () => {
		const s = start(RIVET, { lit: LIT, alerts: [{ kind: KIND, stations: ids(HOME) }] });
		expect(f(s)).toMatchObject({ back: null });
		s.fix();
		expect(f(s).back).toBeNull();
	});
	test('one that\'s posted while she\'s standing there waits for her to go to it', () => {
		const s = out([]);
		expect(f(s)).toMatchObject({ kind: 'stop', back: null });
		s.getReady({ alerts: [lift] });
		const { back, player } = f(s);
		expect(back).toMatchObject({ thing: 'elevator' });
		expect(f(s).growth).toEqual([]);
		Object.assign(player, { x: back!.x + 200, y: back!.y + 20 });
		run(s, 2);
		expect(s.near?.does).not.toBe('fix');
		Object.assign(player, { x: back!.x + 30, y: back!.y + 8 });
		expect(s.near?.does).toBe('fix');
		s.fix();
		expect(f(s)).toMatchObject({ kind: 'station', back: { thing: 'elevator' } });
		// It's gone again if it's taken down first.
		const t = out([]);
		t.getReady({ alerts: [lift] });
		t.getReady({ alerts: [] });
		expect(f(t).back).toBeNull();
	});
	test('a camp wakes to today\'s, and a trip that\'s sorted one out has its pay and says so in the report', () => {
		const s = goes(out([lift]));
		expect(s.camp()).toBeNull();
		win(s);
		const camp = s.camp()!, now = { kind: 'day', lines: LINES, lit: LIT };
		expect(camp.found.some((x) => x.worth === fixing(fightContent, s.run.out[stations[HOME + 1]!]!).worth)).toBe(true);
		const again = Shift.wake(fightContent, camp, { ...now, alerts: [] })!;
		expect(again.run).toMatchObject({ found: s.run.found, log: { fixed: ids(HOME + 1) }, fight: { back: null } });
		again.run.phase = 'over';
		expect(report(again.run, 'x').fixed).toEqual(ids(HOME + 1));
		expect(Shift.wake(fightContent, camp, { ...now, alerts: [lift] })!.run.fight!.back).toMatchObject({ thing: 'elevator' });
	});
	test('without one, everything comes out the same as it always did', () => {
		const plain = arrive(start(RIVET, { lit: LIT })), none = out([]), dark = [{ kind: KIND, stations: ids(HOME - 1) }], other = out(dark);
		expect(JSON.stringify(none.run)).toBe(JSON.stringify(plain.run));
		expect({ ...other.run, alerts: [] }).toEqual({ ...plain.run, alerts: [] });
		expect(plain.run.log.fixed).toEqual([]);
	});
	test('it pays more the farther out it is, and always something', () => {
		const pay = [0, 2, 4, 7.6, 15, 40].map((m) => fixing(fightContent, m).worth);
		expect(pay).toEqual([...pay].sort((a, b) => a - b));
		expect(pay[0]).toBeGreaterThan(0);
		expect(pay[3]).toBe(300);
	});
});

test('a save from before any of this, or with something else in it, still loads', () => {
	const read = (v: unknown) => load({ getItem: () => JSON.stringify(v) }).alerts;
	expect(read({ version: 2, lit: [] })).toEqual({ told: [], fixed: [] });
	expect(read({ version: 2, lit: [], alerts: 4 })).toEqual({ told: [], fixed: [] });
	expect(read({ version: 2, lit: [], alerts: { told: ['1', 2, '1'], fixed: null } })).toEqual({ told: ['1'], fixed: [] });
});
