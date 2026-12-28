import { describe, expect, test } from 'vitest';
import { checkFight, fightContent } from '../src/content/fight.ts';
import { REAL } from '../src/content/index.ts';
import { owned } from '../src/bots/balance.ts';
import { career } from '../src/bots/career.ts';
import type { FightContent, Gift, Upgrade } from '../src/rules/content.ts';
import { dashes } from '../src/rules/fight.ts';
import { gift } from '../src/rules/hits.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import { affords, armed, buy, shelf, takes } from '../src/rules/shop.ts';
import { board, COIL, did, f, HOME, line, places, put, RIVET, run, start, stations, STILL } from './rules.ts';

/** The game with one thing for sale that gives this, on top of what there is. */
const selling = (gives: Partial<Record<Gift, number>>, more: Partial<Upgrade> = {}): FightContent => ({ ...fightContent, upgrades: { ...fightContent.upgrades, thing: { name: 'Thing', text: 'Does it.', price: { tickets: 1, zone: '1' }, gives, ...more } } });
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
		Object.assign(s.run, { phase: 'fork', at: HOME + 1 });
		s.run.lit.push(stations[HOME + 1]!);
		s.getOff();
		expect(f(s).kind).toBe('stop');
		s.getReady({ owns: [] });
		expect(s.run.owns).toEqual(['thing']);
	});
	test('how hard a station is doesn\'t depend on it', () => {
		const all = Object.keys(fightContent.upgrades), fights = [[], all].map((owns) => { const s = start(RIVET, { owns }); board(s); return JSON.stringify([f(s).growth.map((e) => [e.kind, e.health]), f(s).length, f(s).load, f(s).nextWave]); });
		expect(fights[0]).toBe(fights[1]);
	});
	test('a report says what she had', () => { const s = start(RIVET, { owns: [COIL] }); Object.assign(s.run, { end: 'down', phase: 'over' }); expect(report(s.run, 'x').owns).toEqual([COIL]); });
});

describe('a camp', () => {
	const today = (owns: string[]) => ({ kind: 'day', line: line.id, stations, minutes: line.minutes, places, lit: stations.slice(HOME, HOME + 2), owns });
	const camping = (owns: string[], content: FightContent) => { const s = start(RIVET, { owns }, content); s.run.phase = 'boarding'; board(s); s.run.stops = 1; s.run.at = HOME + 1; s.run.been = [HOME, HOME + 1]; s.run.phase = 'fork'; s.run.lit.push(stations[HOME + 1]!); s.getOff(); return s; };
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
		const healed = (health: number) => both({ mends: 3 }).map((s) => { Object.assign(s.run, { phase: 'fork', at: HOME + 1 }); s.getOff(); for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); for (let i = 0; i < 300 && f(s).over !== 'lit'; i++) { s.run.health = health; run(s, 0.05); } return s.run.health - health; });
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
		test('nothing waits to go off when the lights come on', () => {
			const s = start(COIL, { lights: true, owns: ['thing'] }, selling({ again: 0.5 })), use = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'lights')!;
			Object.assign(f(s).player, { x: use.x, y: use.y });
			s.throwSwitch();
			f(s).player.again = { left: 5, damage: 9, reach: 14, trail: [{ x: 1, y: 1 }] };
			Object.assign(f(s).player, { x: use.x, y: use.y });
			s.throwSwitch();
			expect(f(s).player.again).toBeNull();
		});
	});
});

describe('the files', () => {
	const broken = (spoil: (c: typeof fightContent) => void) => { const c = structuredClone(fightContent); spoil(c); return checkFight(c, REAL).join('\n'); }, first = (id: string, more: object) => (c: typeof fightContent) => { c.upgrades[id] = { ...Object.values(fightContent.upgrades).find((u) => !u.weapon)!, ...more } as Upgrade; };
	test('there\'s about a dozen, each of them does something, and the workbench has three for each weapon', () => {
		const all = shelf(fightContent, []);
		expect(all.length).toBeGreaterThanOrEqual(12);
		expect(all.length).toBeLessThanOrEqual(15);
		for (const weapon of Object.keys(fightContent.weapons)) expect(all.filter((s) => s.weapon === weapon), weapon).toHaveLength(3);
		// The coil comes first of what money buys.
		expect(all.find((s) => s.price.cents)!.id).toBe(COIL);
		// Whatever costs less is listed first.
		const cents = all.flatMap((s) => s.price.cents ?? []), tickets = all.filter((s) => s.price.tickets).map((s) => fightContent.finds['zone-ticket']!.worth.do === 'zone' ? (fightContent.finds['zone-ticket']!.worth as { zones: string[] }).zones.indexOf(s.price.zone!) : 0);
		expect(cents).toEqual(cents.toSorted((a, b) => a - b));
		expect(tickets).toEqual(tickets.toSorted((a, b) => a - b));
	});
	test('every ticket there is to find is good for something, even one from the first stop', () => {
		for (const { worth } of Object.values(fightContent.finds)) if (worth.do === 'zone') for (const zone of worth.zones) expect([zone, Object.values(fightContent.upgrades).some((u) => affords(fightContent, purse(0, { [zone]: 1 }), u.price))]).toEqual([zone, true]);
	});
	test('tickets are left over for Commuter Rail: nothing here wants the farthest zones', () => {
		const { zones } = fightContent.finds['zone-ticket']!.worth as { zones: string[] };
		for (const s of shelf(fightContent, [])) if (s.price.zone) expect(zones.indexOf(s.price.zone), s.id).toBeLessThan(zones.length - 3);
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
		const count = (what: string) => owned(fightContent, what, RIVET).length, all = shelf(fightContent, []).filter((s) => s.weapon !== COIL && s.id !== COIL);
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
