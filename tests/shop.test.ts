import { describe, expect, test } from 'vitest';
import { checkFight, fightContent } from '../src/content/fight.ts';
import { REAL } from '../src/content/index.ts';
import { owned } from '../src/play/trial.ts';
import { career } from '../src/bots/career.ts';
import type { FightContent, Gift, Upgrade } from '../src/rules/content.ts';
import { dashes } from '../src/rules/fight.ts';
import { heavy, lands } from '../src/rules/heft.ts';
import { gift } from '../src/rules/hits.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { affords, armed, buy, shelf, takes } from '../src/rules/shop.ts';
import type { Growth } from '../src/rules/state.ts';
import { board, COIL, did, f, HOME, plain, put, RIVET, run, start, stations, STILL, LINES, ids, where } from './rules.ts';

/** The game with one thing for sale that gives this, on top of what there is. */
const selling = (gives: Partial<Record<Gift, number>>, more: Partial<Upgrade> = {}): FightContent => ({ ...plain, upgrades: { ...fightContent.upgrades, thing: { name: 'Thing', text: 'Does it.', price: { tickets: 1, zone: '1' }, gives, ...more } } });
/** Two shifts that are the same but for one that has it, in an empty car. */
const both = (gives: Partial<Record<Gift, number>>, weapon = RIVET): [without: Shift, having: Shift] => { const content = selling(gives); return [[], ['thing']].map((owns) => { const s = start(weapon, { owns }, content); board(s); Object.assign(f(s), { things: [], growth: [], nextWave: 1e6, jolt: null, shorts: false }); f(s).player.safe = 0; return s; }) as [Shift, Shift]; };
const purse = (cents: number, tickets: Record<string, number> = {}) => ({ cents, tickets });

describe('paying', () => {
	const two = { tickets: 2, zone: '3' };
	test('takes the lowest tickets that will do', () => {
		expect(takes(fightContent, purse(0, { 10: 1, '1A': 5, 2: 1, 4: 1, 3: 1 }), two)).toEqual(['3', '4']);
		expect(takes(fightContent, purse(0, { 10: 3, 4: 1 }), two)).toEqual(['4', '10']);
		expect(takes(fightContent, purse(0, { 3: 7 }), two)).toEqual(['3', '3']);
		expect(takes(fightContent, purse(0, { '1A': 9, 1: 9, 2: 9, 5: 1 }), two)).toEqual(['5']);
		expect(takes(fightContent, purse(0, { 11: 4, x: 2 }), two)).toEqual([]);
	});
	test('a ticket from too near doesn\'t count, and neither does one too few', () => {
		expect(affords(fightContent, purse(9999, { 2: 9, 3: 1 }), two)).toBe(false);
		expect(affords(fightContent, purse(0, { 3: 1, 9: 1 }), two)).toBe(true);
		expect([399, 400, 401].map((cents) => affords(fightContent, purse(cents), { cents: 400 }))).toEqual([false, true, true]);
	});
	test('what\'s spent goes, what\'s left stays, and nothing else moves', () => {
		const content = selling({ jumps: 1 }, { price: two }), has = { purse: purse(250, { 1: 2, 3: 1, 5: 3 }), owns: ['x'] }, was = structuredClone(has), deal = buy(content, has, 'thing')!;
		expect(deal).toEqual({ purse: purse(250, { 1: 2, 5: 2 }), owns: ['x', 'thing'] });
		expect(has).toEqual(was);
		const cash = buy(selling({ jumps: 1 }, { price: { cents: 100 } }), has, 'thing')!;
		expect(cash.purse).toEqual(purse(150, { 1: 2, 3: 1, 5: 3 }));
	});
	test('she can\'t buy it twice, without enough, once it\'s retired, or for a weapon she hasn\'t got', () => {
		const rich = purse(1e6, { 10: 50 }), price = { cents: 100 }, tries = (more: Partial<Upgrade>, owns: string[] = [], money = rich) => buy(selling({ jumps: 1 }, { price, ...more }), { purse: money, owns }, 'thing');
		expect(tries({})).not.toBeNull();
		expect(tries({}, ['thing'])).toBeNull();
		expect(tries({}, [], purse(99))).toBeNull();
		expect(tries({ hidden: true })).toBeNull();
		expect(tries({ weapon: COIL })).toBeNull();
		expect(tries({ weapon: COIL }, [COIL])).not.toBeNull();
		for (const id of ['nothing', 'constructor', RIVET]) expect(buy(fightContent, { purse: rich, owns: [] }, id), id).toBeNull();
	});
});

describe('what she owns', () => {
	const priced = (weapon: string, hidden = false): FightContent => ({ ...fightContent, weapons: { ...fightContent.weapons, [weapon]: { ...fightContent.weapons[weapon]!, price: { cents: 300 }, hidden } } });
	test('a weapon with a price has to be paid for, and one without is hers', () => {
		expect([armed(fightContent, [], RIVET), armed(fightContent, [], COIL), armed(fightContent, [COIL], COIL)]).toEqual([true, false, true]);
		expect(armed(fightContent, ['constructor'], 'constructor')).toBe(false);
	});
	test('something retired isn\'t for sale, and whoever paid for it keeps it', () => {
		const gone = priced(COIL, true), old = selling({ jumps: 1 }, { hidden: true });
		expect([armed(gone, [], COIL), armed(gone, [COIL], COIL)]).toEqual([false, true]);
		expect([shelf(gone, []), shelf(gone, [COIL])].map((all) => all.some((s) => s.id === COIL))).toEqual([false, true]);
		expect([shelf(old, []), shelf(old, ['thing'])].map((all) => all.some((s) => s.id === 'thing'))).toEqual([false, true]);
		expect(gift(start(RIVET, { owns: ['thing'] }, old), 'jumps')).toBe(1);
	});
	test('ids nobody knows any more do nothing', () => {
		const s = start(RIVET, { owns: ['long-gone', 'constructor', 'thing', 'thing'] }, selling({ health: 1 }));
		expect(s.run.owns).toEqual(['thing']);
		expect(s.run).toMatchObject({ health: 6, full: 6 });
	});
	test('it adds to the powers she takes, and only counts for the weapon in her hand', () => {
		const content = selling({ jumps: 2 }, { weapon: COIL }), power = Object.keys(content.powers).find((id) => content.powers[id]!.gives.jumps)!;
		expect([RIVET, COIL].map((w) => gift(start(w, { owns: ['thing'] }, content), 'jumps'))).toEqual([0, 2]);
		const s = start(COIL, { owns: ['thing'] }, content);
		s.run.powers[power] = 1;
		expect(gift(s, 'jumps')).toBe(2 + content.powers[power]!.gives.jumps!);
	});
	test('a shift plays out the same way each time, whatever she owns, and never touches the list it was given', () => {
		const owns = Object.keys(fightContent.upgrades), plays = () => { const s = start(COIL, { owns }); board(s); run(s, 15, (t) => ({ x: Math.cos(t), y: Math.sin(t), dash: t % 2 < 0.02 })); return JSON.stringify(s.run); }, was = [...owns];
		expect(plays()).toBe(plays());
		expect(owns).toEqual(was);
	});
	test('what\'s bought at home counts straight away', () => {
		const s = start(RIVET, { lights: true }, selling({ health: 2 }));
		s.run.health = 3;
		s.getReady({ owns: ['thing'] });
		expect(s.run).toMatchObject({ owns: ['thing'], health: 5, full: 7 });
		s.getReady({ owns: ['thing'] });
		expect(s.run).toMatchObject({ health: 5, full: 7 });
		// Out on a trip there's nowhere to buy anything.
		board(s);
		s.getReady({ owns: [] });
		expect(s.run.owns).toEqual(['thing']);
		// A lit stop is as safe as home, and still isn't home.
		Object.assign(s.run, { phase: 'fork', at: where(HOME + 1) });
		s.run.lit.push(stations[HOME + 1]!);
		s.getOff();
		expect(f(s).kind).toBe('stop');
		s.getReady({ owns: [] });
		expect(s.run.owns).toEqual(['thing']);
	});
	test('how hard a station is doesn\'t depend on it', () => {
		const all = Object.keys(fightContent.upgrades), end = stations.length - 1;
		const to: Record<string, (s: Shift) => void> = {
			'a car': (s) => board(s),
			'the tunnel': (s) => { Object.assign(f(s), { over: 'walked-up', ending: 0 }); s.step(STILL); },
			'the next station': (s) => { Object.assign(s.run, { phase: 'fork', at: where(HOME + 1) }); s.getOff(); },
			'the last one': (s) => { Object.assign(s.run, { phase: 'fork', at: where(end) }); s.getOff(); }
		};
		for (const [room, go] of Object.entries(to)) {
			// She stands there and does nothing, so what the growth is and does is all its own.
			const [nothing, everything] = [[], all].map((owns) => { const s = start(RIVET, { owns }), seen: Growth[] = []; go(s); Object.assign(f(s).player, { safe: 1e6, fire: 1e6 }); for (let i = 0; i < 600; i++) { s.step(STILL); for (const e of f(s).growth) if (!seen.some((o) => o.id === e.id)) seen.push(structuredClone(e)); } return { seen, now: f(s).growth, spits: f(s).spits, length: f(s).length, load: f(s).load }; });
			expect(nothing!.seen.length, room).toBeGreaterThan(3);
			expect(everything, room).toEqual(nothing);
		}
	});
	test('a report says what she had', () => { const s = start(RIVET, { owns: [COIL] }); Object.assign(s.run, { end: 'down', phase: 'over' }); expect(report(s.run, 'x').owns).toEqual([COIL]); });
});

describe('a camp', () => {
	const today = (owns: string[]) => ({ kind: 'day', lines: LINES, lit: stations.slice(HOME, HOME + 2), owns });
	const camping = (owns: string[], content: FightContent) => { const s = start(RIVET, { owns }, content); s.run.phase = 'boarding'; board(s); s.run.stops = 1; s.run.at = where(HOME + 1); s.run.been = ids(HOME, HOME + 1); s.run.phase = 'fork'; s.run.lit.push(stations[HOME + 1]!); s.getOff(); return s; };
	test('goes on with what she owns now, health and all', () => {
		const content = selling({ health: 1 }), camp = JSON.parse(JSON.stringify(camping([], content).camp()));
		expect([[], ['thing']].map((owns) => Shift.wake(content, camp, today(owns))!.run.full)).toEqual([5, 6]);
		// Never more health than there's room for.
		expect(Shift.wake(content, { ...camp, health: 99, full: 99 }, today([]))!.run).toMatchObject({ health: 5, full: 5 });
	});
	test('remembers that she\'s been up once already', () => {
		const content = selling({ rises: 1 }), s = camping(['thing'], content);
		s.run.risen = 1;
		const camp = JSON.parse(JSON.stringify(s.camp())), wakes = (more: object) => Shift.wake(content, { ...camp, ...more }, today(['thing']))!.run.risen;
		expect(wakes({})).toBe(1);
		// From before there was any such thing, or damaged.
		for (const risen of [undefined, null, -1, 'x']) expect(wakes({ risen })).toBe(0);
	});
});

describe('what each thing does', () => {
	test('more health', () => expect(both({ health: 2 }).map((s) => [s.run.health, s.run.full])).toEqual([[5, 5], [7, 7]]));
	test('a second dash, and each takes a second to come back', () => {
		const dash = { x: 1, y: 0, dash: true }, taps = (s: Shift, n: number) => { let done = 0; for (let i = 0; i < n; i++) { done += did(run(s, 0.02, dash), 'dash'); run(s, 0.2); } return done; };
		const [without, having] = both({ dashes: 1 }), left = (s: Shift) => dashes({ content: s.content, run: s.run, fight: f(s) });
		expect([left(without), left(having)]).toEqual([1, 2]);
		expect([taps(without, 3), taps(having, 3)]).toEqual([1, 2]);
		expect([left(without), left(having)]).toEqual([0, 0]);
		run(having, 0.75);
		expect(left(having)).toBe(1);
		run(having, 1);
		expect(left(having)).toBe(2);
	});
	test('a faster charge, and more of one from a dash', () => {
		const charged = (gives: Partial<Record<Gift, number>>, seconds: number, dash = false) => both(gives).map((s) => { s.step({ x: 1, y: 0, dash }); run(s, seconds, { x: 1, y: 0 }); return f(s).player.charge; });
		const [slow, fast] = charged({ charging: 0.5 }, 0.5);
		expect(fast! / slow!).toBeCloseTo(1.5, 1);
		const [plain, loaded] = charged({ dashCharge: 0.45 }, 0, true);
		expect(loaded! - plain!).toBeCloseTo(0.45, 1);
	});
	describe('getting up again', () => {
		const down = (s: Shift) => { s.run.health = 1; f(s).player.safe = 0; put(s, 'crawler', f(s).player.x + 6, f(s).player.y, { stun: 0 }); return run(s, 0.4); };
		test('once a trip, with some health and room to breathe', () => {
			const [without, having] = both({ rises: 1 });
			expect(did(down(without), 'down')).toBe(1);
			const happened = down(having);
			expect([did(happened, 'rise'), did(happened, 'down')]).toEqual([1, 0]);
			expect(having.run).toMatchObject({ risen: 1, health: 2, phase: 'fight' });
			expect(f(having).over).toBeNull();
			expect(f(having).player.safe).toBeGreaterThan(1.5);
			expect(f(having).growth[0]!.x - f(having).player.x).toBeGreaterThan(12);
			expect(f(having).growth[0]!.stun).toBeGreaterThan(0.3);
			// The second time is the end of it.
			f(having).growth = [];
			expect(did(down(having), 'down')).toBe(1);
		});
	});
	test('health back when a station\'s lit, and no more than there\'s room for', () => {
		const healed = (health: number) => both({ mends: 3 }).map((s) => { Object.assign(s.run, { phase: 'fork', at: where(HOME + 1) }); s.getOff(); for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); for (let i = 0; i < 300 && f(s).over !== 'lit'; i++) { s.run.health = health; run(s, 0.05); } return s.run.health - health; });
		const [without, having] = healed(1);
		expect(having! - without!).toBe(3);
		expect(Math.max(...healed(4))).toBeLessThanOrEqual(1);
	});
	test('another power to pick from', () => {
		const offers = both({ offers: 1 }).map((s) => { Object.assign(f(s), { left: 0.01, growth: [] }); run(s, 2); expect(s.run.phase).toBe('choose'); return s.run.offers; });
		expect(offers.map((o) => o.length)).toEqual([3, 4]);
		expect(offers[1]!.slice(0, 3)).toEqual(offers[0]);
		expect(new Set(offers[1]).size).toBe(4);
	});
	test('bait sooner', () => expect(both({ baitSooner: 0.5 }).map((s) => { s.step({ x: 0, y: 0, bait: true }); return Math.round(f(s).player.baitWait * 2) / 2; })).toEqual([13, 6.5]));

	describe('for the rivet gun', () => {
		const fire = (s: Shift) => { f(s).player.charge = 1; Object.assign(f(s).player, { still: 0, moved: 1 }); return run(s, 0.8); };
		test('loaded rivets carry on into the next one, with less behind them', () => {
			const [plain, half, whole] = [both({ pierce: 0.5 }), both({ pierce: 1 }).slice(1)].flat().map((s) => { const { x, y } = f(s).player, all = [30, 60, 90].map((far) => put(s, 'crawler', x + far, y)); fire(s); return all.map((e) => 50 - e.health); });
			expect(plain![1]).toBe(0);
			expect(half![0]).toBeCloseTo(plain![0]!, 0);
			expect(half![1]).toBeGreaterThan(3);
			// A stray one can miss the first and start with the second, at full strength.
			expect(half![1]! / whole![1]!).toBeLessThan(0.7);
			expect(half![2]).toBeLessThan(half![1]! / 3);
		});
		test('rivets knock spit out of the air', () => {
			const left = both({ swats: 8 }).map((s) => { const { x, y } = f(s).player; put(s, 'crawler', x + 120, y); for (let i = 0; i < 4; i++) f(s).spits.push({ x: x + 80 + i * 8, y: y + 5, vx: -1, vy: 0, left: 4, by: 'crawler' }); fire(s); return f(s).spits.length; });
			expect(left[0]).toBe(4);
			expect(left[1]).toBeLessThan(2);
		});
	});
	describe('for the coil', () => {
		const walk = (s: Shift, seconds: number) => run(s, seconds, { x: 1, y: 0 });
		test('a longer trail', () => { const [a, b] = both({ trail: 9 }, COIL).map((s) => { run(s, 4, (t) => ({ x: t % 2 < 1 ? 1 : -1, y: 0 })); return f(s).player.trail.length; }); expect(b! - a!).toBe(9); });
		test('growth that steps on it is stopped, and puts that bit out', () => {
			const [without, having] = both({ snags: 0.5 }, COIL).map((s) => { walk(s, 1); const p = f(s).player, at = p.trail[4]!, spots = p.trail.length, e = put(s, 'crawler', at.x, at.y, { stun: 0 }); s.step({ x: 1, y: 0 }); return { stun: e.stun, spots: p.trail.length - spots }; });
			expect(without!.stun).toBeLessThanOrEqual(0);
			expect(having!.stun).toBeCloseTo(0.5, 1);
			expect(having!.spots).toBeLessThan(without!.spots);
		});
		test('the trail goes off again where it was, once, half as hard', () => {
			const [without, having] = both({ again: 0.5 }, COIL).map((s) => { walk(s, 1.3); const p = f(s).player, at = p.trail[2]!, e = put(s, 'crawler', at.x, at.y), hits: number[] = []; let was = e.health; for (let i = 0; i < 180; i++) { s.step(i < 6 ? STILL : { x: 1, y: 0 }); if (e.health < was) hits.push(was - e.health); was = e.health; } return hits; });
			expect(without).toHaveLength(1);
			expect(having).toHaveLength(2);
			expect(having![0]).toBeCloseTo(without![0]!, 5);
			expect(having![1]! / having![0]!).toBeCloseTo(0.5, 5);
		});
		test('every one that\'s owed goes off, however soon she stops again', () => {
			// Half a second each way past the same one, with hardly a stop between.
			const [without, having] = both({ again: 0.5 }, COIL).map((s) => { const { x, y } = f(s).player, e = put(s, 'crawler', x + 20, y + 12); for (let i = 0; i < 6; i++) { run(s, 0.5, { x: i % 2 ? -1 : 1, y: 0 }); run(s, 0.05); } run(s, 1, { x: -1, y: 0 }); return 50 - e.health; });
			expect(without).toBeGreaterThan(20);
			expect(having! / without!).toBeCloseTo(1.5, 5);
		});
		test('nothing waits to go off when the lights come on', () => {
			const s = start(COIL, { lights: true, owns: ['thing'] }, selling({ again: 0.5 })), use = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'lights')!;
			Object.assign(f(s).player, { x: use.x, y: use.y });
			s.throwSwitch();
			f(s).player.again = [{ left: 5, damage: 9, reach: 14, trail: [{ x: 1, y: 1 }] }];
			Object.assign(f(s).player, { x: use.x, y: use.y });
			s.throwSwitch();
			expect(f(s).player.again).toEqual([]);
		});
	});
});

describe('the words say what it really does', () => {
	const RIGHT = { x: 1, y: 0 }, WORDS: Record<string, number> = { half: 1 / 2, third: 1 / 3, one: 1, once: 1, two: 2, twice: 2, three: 3 };
	/** Every number in a line, in figures or in words. */
	const said = (text: string) => text.toLowerCase().match(/\d+%?|[a-z]+/g)!.flatMap((w) => (/\d/.test(w) ? parseInt(w) / (w.endsWith('%') ? 100 : 1) : WORDS[w] ?? []));
	/** An empty car that never gets anywhere, with a row of growth to her right if she's to have something to hit. */
	const car = (weapon: string, owns: string[]) => { const s = start(weapon, { owns }); board(s); Object.assign(f(s), { things: [], growth: [], nextWave: 1e6, jolt: null, shorts: false, left: 1e6 }); Object.assign(f(s).player, { safe: 0, fire: 1e6 }); return s; };
	const row = (s: Shift, ...far: number[]) => far.map((x) => put(s, 'crawler', f(s).player.x + x, f(s).player.y));
	/** Beaten until she stays down, in a new car each time she gets up. */
	const beaten = (s: Shift) => { let hits = 0, rises = 0; for (let i = 0; i < 3000 && s.run.phase === 'fight'; i++) { f(s).player.safe = 0; if (!f(s).growth.length) put(s, 'crawler', f(s).player.x, f(s).player.y, { stun: 0 }); s.step(STILL); hits += did(f(s).happened, 'hurt'); if (did(f(s).happened, 'rise')) { rises++; board(s); Object.assign(f(s), { growth: [], nextWave: 1e6, jolt: null }); } } expect(s.run.end).toBe('down'); return { hits, rises }; };
	/** The hits on one thing beside the trail, from one stop. */
	const blasts = (s: Shift) => { run(s, 1.3, RIGHT); const at = f(s).player.trail[2]!, e = put(s, 'crawler', at.x, at.y), hits: number[] = []; for (let i = 0; i < 240; i++) { const was = e.health; s.step(i < 6 ? STILL : RIGHT); if (e.health < was) hits.push(was - e.health); } return hits; };

	/** Off on a dash to her right, all wound up, with one of those that far past where it'll land. Swings don't count, so nothing else is let near. */
	const slams = (s: Shift, off: number, kind = 'nest') => { const sim = { content: s.content, run: s.run, fight: f(s) }, way = { dx: 1, dy: 0 }; Object.assign(f(s).player, { ...way, charge: 1, fire: 0 }); const { x, y } = lands(sim, heavy(s)!, way), e = put(s, kind, x + off, y, { nest: kind === 'nest', health: 1e6, full: 1e6, stun: 0 }); s.step({ ...RIGHT, dash: true }); return { x, e }; };

	/** What somebody would see each gift do, as the number a line about it would use. `s` has the thing, and `without` is the same but for that. */
	const SEEN: Partial<Record<Gift, (s: Shift, without: Shift) => number>> = {
		health: (s, without) => beaten(s).hits - beaten(without).hits,
		rises: (s) => beaten(s).rises,
		charging: (...both) => { const [a, b] = both.map((s) => { run(s, 0.5, RIGHT); return f(s).player.charge; }); return a! / b! - 1; },
		// Over what walking for that long would have done.
		dashCharge: (s) => { const { charge } = f(s).player; s.step({ ...RIGHT, dash: true }); const dashed = f(s).player.charge - charge; s.step(RIGHT); return dashed - (f(s).player.charge - charge - dashed); },
		dashes: (s) => { let done = 0; for (let i = 0; i < 5; i++) { done += did(run(s, 0.02, { ...RIGHT, dash: true }), 'dash'); run(s, 0.18); } return done; },
		mends: (...both) => { const [a, b] = both.map((s) => { Object.assign(s.run, { phase: 'fork', at: where(HOME + 1) }); s.getOff(); for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); for (let i = 0; i < 900 && f(s).over !== 'lit'; i++) { s.run.health = 1; f(s).hearts = []; s.step(STILL); } expect(f(s).over).toBe('lit'); return s.run.health; }); return a! - b!; },
		offers: (...both) => { const [a, b] = both.map((s) => { f(s).left = 0.01; run(s, 2); expect(s.run.phase).toBe('choose'); return s.run.offers.length; }); return a! - b!; },
		baitSooner: (...both) => { const [a, b] = both.map((s) => { let steps = 0, thrown = 0; for (; thrown < 2 && steps < 2000; steps++) { s.step({ ...STILL, bait: true }); thrown += did(f(s).happened, 'bait'); } expect(thrown).toBe(2); return steps; }); return 1 - a! / b!; },
		// How many a single loaded rivet goes through before one stops it.
		pierce: (s) => { const all = row(s, 25, 45, 65, 85); Object.assign(f(s).player, { charge: 1 / 8, still: 0, moved: 1 }); run(s, 0.6); return all.filter((e) => e.health < e.full).length - 1; },
		swats: (...both) => { const [a, b] = both.map((s) => { row(s, 120); for (let i = 0; i < 4; i++) f(s).spits.push({ x: f(s).player.x + 80 + i * 8, y: f(s).player.y, vx: -1, vy: 0, left: 4, by: 'crawler' }); Object.assign(f(s).player, { charge: 1, still: 0, moved: 1 }); run(s, 0.8); return f(s).spits.length; }); return b! - a!; },
		trail: (...both) => { const [a, b] = both.map((s) => { run(s, 4, (t) => ({ x: t % 2 < 1 ? 1 : -1, y: 0 })); return f(s).player.trail.length; }); return a! / b! - 1; },
		snags: (...both) => { const [a, b] = both.map((s) => { run(s, 1, RIGHT); const at = f(s).player.trail[4]!, e = put(s, 'crawler', at.x, at.y, { stun: 0 }); s.step(RIGHT); return Math.max(0, e.stun); }); return a! - b!; },
		// Something that won't budge or die, so it's on until it runs out.
		pours: (...both) => { const [a, b] = both.map((s) => { put(s, 'nest', f(s).player.x + 60, f(s).player.y, { nest: true }); Object.assign(f(s).player, { charge: 1, still: 0, moved: 1 }); let on = 0; for (let i = 0; i < 300; i++) { const was = f(s).player.jet?.left ?? 0; s.step(STILL); on += Number(f(s).player.jet!.left < was); } return on; }); return a! / b! - 1; },
		// The most it loses at once is when it gets to the end of the car.
		wall: (...both) => { const [a, b] = both.map((s) => { Object.assign(f(s).player, { x: f(s).width - 70, charge: 1, still: 0, moved: 1 }); const e = put(s, 'crawler', f(s).width - 40, f(s).player.y); let most = 0; for (let i = 0; i < 90; i++) { const was = e.health; s.step(STILL); most = Math.max(most, was - e.health); } return most; }); return a! - b!; },
		again: (s) => { const hits = blasts(s); expect(hits).toHaveLength(2); return hits[1]! / hits[0]!; },
		handle: (...both) => { const [a, b] = both.map((s) => slams(s, 0).x - f(s).player.x); return a! - b!; },
		second: (s) => { const { e } = slams(s, 0), hits: number[] = []; for (let i = 0; i < 30; i++) { const was = e.health; s.step(STILL); if (e.health < was) hits.push(was - e.health); } expect(hits).toHaveLength(2); return hits[1]! / hits[0]!; },
		quake: (...both) => { const [a, b] = both.map((s) => { const { e } = slams(s, 60, 'crawler'); let most = 0; for (let i = 0; i < 60; i++) { s.step(STILL); most = Math.max(most, e.stun); } expect(e.health).toBe(e.full); return most; }); return a! - b!; }
	};
	test.each(Object.entries(fightContent.upgrades))('%s', (id, { text, weapon = RIVET, gives }) => {
		const seen = Object.keys(gives).map((gift) => { const look = SEEN[gift as Gift]; if (!look) throw new Error(`Nothing here says how to see "${gift}" at work. Add it to SEEN.`); return look(car(weapon, [id]), car(weapon, [])); }), numbers = said(text);
		for (const n of seen) expect(n, 'does nothing').toBeGreaterThan(0.01);
		// Its numbers come in the order of what it gives. One that says no number only has to do something.
		expect(numbers.length).toBeLessThanOrEqual(seen.length);
		numbers.forEach((n, i) => expect(Math.abs(seen[i]! - n), `it says ${n}, and it's ${seen[i]}`).toBeLessThan(0.01));
	});
	test('and there are numbers to check', () => {
		expect(['Heals 3.', '75% of it', 'Half as hard, twice', 'A third sooner', 'Nothing of the kind'].map(said)).toEqual([[3], [0.75], [0.5, 2], [1 / 3], []]);
		const all = Object.values(fightContent.upgrades);
		expect(all.some((u) => said(u.text).length)).toBe(true);
	});
});

describe('the files', () => {
	const broken = (spoil: (c: typeof fightContent) => void) => { const c = structuredClone(fightContent); spoil(c); return checkFight(c, REAL).join('\n'); }, first = (id: string, more: object) => (c: typeof fightContent) => { c.upgrades[id] = { ...Object.values(fightContent.upgrades).find((u) => !u.weapon)!, ...more } as Upgrade; };
	test('whatever costs less is listed first', () => {
		const all = shelf(fightContent, []);
		const cents = all.flatMap((s) => s.price.cents ?? []), tickets = all.filter((s) => s.price.tickets).map((s) => fightContent.finds['zone-ticket']!.worth.do === 'zone' ? (fightContent.finds['zone-ticket']!.worth as { zones: string[] }).zones.indexOf(s.price.zone!) : 0);
		expect(cents).toEqual(cents.toSorted((a, b) => a - b));
		expect(tickets).toEqual(tickets.toSorted((a, b) => a - b));
	});
	test('every ticket there is to find is good for something, even one from the first stop', () => {
		for (const { worth } of Object.values(fightContent.finds)) if (worth.do === 'zone') for (const zone of worth.zones) expect([zone, Object.values(fightContent.upgrades).some((u) => affords(fightContent, purse(0, { [zone]: 1 }), u.price))]).toEqual([zone, true]);
	});
	test('a mistake is said', () => {
		expect(broken(first('extra', {}))).toBe('');
		expect(broken(first('extra', { price: { cents: 5 } }))).toContain('upgrades/extra: its price should be "tickets" and "zone"');
		expect(broken(first('extra', { weapon: COIL }))).toContain('upgrades/extra: its price should be "cents"');
		expect(broken(first('extra', { price: { tickets: 1, zone: '12' } }))).toContain('there\'s no zone called "12"');
		expect(broken(first('extra', { price: { tickets: 4, zone: '1' } }))).toContain('only room for 3');
		expect(broken(first('extra', { gives: {} }))).toContain('it gives nothing');
		expect(broken(first('extra', { gives: { wings: 1 } }))).toContain('wings');
		expect(broken(first('extra', { text: 'x'.repeat(61) }))).toContain('60');
		expect(broken(first('extra', { name: 'A very long name' }))).toContain('its name is 16 characters');
		expect(broken(first('extra', { weapon: 'spoon', price: { cents: 5 } }))).toContain('spoon');
		expect(broken(first('extra', { weapon: COIL, price: { cents: 5 }, gives: { health: 1 } }))).toContain('health is hers');
		expect(broken(first(COIL, {}))).toContain('there\'s a weapon with that id');
		expect(broken((c) => { for (const w of Object.values(c.weapons)) w.price = { cents: 5 }; })).toContain('nothing to fight with');
		expect(broken((c) => { c.weapons[COIL]!.price = { tickets: 1, zone: '1' }; })).toContain(`weapons/${COIL}: its price should be "cents"`);
		expect(broken((c) => { delete c.weapons[COIL]!.price; })).toContain('no "wasFree"');
	});
});

describe('the bots', () => {
	test('can be sent out with things bought', () => {
		const count = (what: string) => owned(fightContent, what, RIVET).length, all = shelf(fightContent, []).filter((s) => !fightContent.weapons[s.id] && (s.weapon ?? RIVET) === RIVET);
		expect([count('nothing'), count('everything')]).toEqual([0, all.length]);
		expect(count('half')).toBeGreaterThan(all.length / 3);
		expect(count('half')).toBeLessThan(all.length);
		const id = Object.keys(fightContent.upgrades)[0]!;
		expect(owned(fightContent, id, RIVET)).toEqual([id]);
		expect(() => owned(fightContent, 'spoon', RIVET)).toThrow('content/upgrades/spoon.json');
	});
	test('a career spends what it earns, and never more', () => {
		const { trips } = career(1, { most: 5 }), price = (id: string) => shelf(fightContent, []).find((s) => s.id === id)!.price;
		expect(trips.length).toBe(5);
		const earned = trips.reduce((sum, t) => sum + t.cents, 0), bought = trips.flatMap((t) => t.bought), tickets = trips.flatMap((t) => t.tickets).length;
		expect(bought.length).toBeGreaterThan(0);
		expect(new Set(bought).size).toBe(bought.length);
		expect(bought.reduce((sum, id) => sum + (price(id).cents ?? 0), 0)).toBeLessThanOrEqual(earned);
		expect(bought.reduce((sum, id) => sum + (price(id).tickets ?? 0), 0)).toBeLessThanOrEqual(tickets);
		expect(career(1, { most: 5 })).toEqual(career(1, { most: 5 }));
	});
});
