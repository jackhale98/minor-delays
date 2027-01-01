import { expect, it } from 'vitest';
import { fightContent, home, lines, rails } from '../../src/content/index.ts';
import { stage } from '../../src/play/look.ts';
import type { Afoot, Behavior } from '../../src/rules/content.ts';
import { STEP } from '../../src/rules/fight.ts';
import { hit } from '../../src/rules/hits.ts';
import { aimed, hushed, offered } from '../../src/rules/parts.ts';
import { type Danger, meets, onCoat, reached, type Shopping, startOf, upright, would } from '../../src/rules/parts/shops.ts';
import { type Polisher, POLISHER, parked } from '../../src/rules/polishers.ts';
import { MEANS, Shift } from '../../src/rules/shift.ts';
import type { Input } from '../../src/rules/state.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { f, put, RIVET, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { CRAWLER, hereOf, place } from './there.ts';

// The customer in the bargain basement: nothing gets through the coat, a polisher takes its feet away, and each quarter of its health changes how it goes about things.

// With nobody in there to come out of the rack it's only polishers.
everywhere((r) => ({ do: 'shops', button: 'Start it up', polishers: [[40, r.width - 40, r.top + 12, 1], [40, r.width - 40, r.bottom - 8, -1]], starts: 0.8, speed: 185, leaves: CRAWLER }));

const ROOM = Object.keys(fightContent.rooms).find((id) => fightContent.rooms[id]!.does?.some((p) => p.do === 'shops'))!, room = fightContent.rooms[ROOM]!;
const AT = Object.keys(fightContent.beyond).find((id) => fightContent.beyond[id]!.in === ROOM)!, every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
const part = room.does!.find((p) => p.do === 'shops')!, its = fightContent.enemies[fightContent.beyond[AT]!.boss!]!.behavior as Extract<Behavior, { do: 'boss' }> & { afoot: Afoot }, { prices, worth } = its.afoot;
/** How much it has left at the end of each price, out of 1. */
const ends = [1, 2, 3].map((price) => startOf(its, price)).concat(0);
const sim = (s: Shift) => ({ run: s.run, content: s.content, fight: f(s) });
const shop = (s: Shift): Shopping => hereOf(s, 'shops').now;
const body = (s: Shift) => f(s).growth.find((e) => e.id === f(s).boss!.id)!;
/** In the basement with it awake at that price, and plenty of health. */
function there(price = 0, weapon = RIVET): Shift {
	const s = stage(fightContent, { seed: 4, weapon, kind: 'day', lines: every, lit: [home.station] }, { line: home.line, station: home.station }, { room: ROOM, at: AT, hour: '', weapon: '', growth: '' });
	s.run.health = s.run.full = 1e3;
	place(s, room.lair!.x - 60, 150);
	run(s, 1);
	f(s).boss!.wakes = 0.01;
	run(s, 0.1);
	const now = shop(s), e = body(s);
	now.price = price;
	now.from = e.health = startOf(its, price) * e.full;
	return s;
}
/** Holds it where it is, with nothing of its own going on. */
const hold = (s: Shift, x = 300, y = 150): Shopping => Object.assign(shop(s), { is: 'walks', left: 1e6, x, y, dangers: [], coat: { x, y }, minds: 1e6 });
const all = part.polishers;
/** All the polishers back where they start. */
const fresh = (now: Shopping): Polisher[] => (now.polishers = parked(part).polishers);
/** Starts that one, from beside it. */
function starts(s: Shift, o: Polisher): void { place(s, o.x, o.y + 3); s.step(STILL); s.press(); }
/** Beside one and starts it, with it pointing at a customer that's standing still. */
function startsOne(s: Shift, x = 300): Shopping {
	const now = hold(s, x, 146);
	starts(s, fresh(now).find((p) => p.way > 0 && p.y === 146)!);
	return now;
}
const until = (s: Shift, done: () => boolean, seconds = 6): boolean => { for (let t = 0; t < seconds && !done(); t += STEP) s.step(STILL); return done(); };

it('lets nothing through the coat while it is on its feet, whatever hits it', () => {
	const s = there(), now = hold(s), e = body(s), had = e.health;
	expect(upright(now)).toBe(true);
	hit(sim(s), e, 50, {});
	Object.assign(e, { rust: 3, rusting: 5 });
	run(s, 2);
	expect(e.health).toBe(had);
});

it('comes down in a heap when a polisher takes its feet, and can be hurt then', () => {
	const s = there(), now = startsOne(s);
	expect(until(s, () => now.is === 'down')).toBe(true);
	const e = body(s), had = e.health;
	hit(sim(s), e, 5, {});
	expect(e.health).toBeLessThan(had);
	expect(until(s, () => now.is === 'walks', 14)).toBe(true);
});

it('does most of a price by falling, whatever she has, and never the last of it', () => {
	for (const price of [0, 1, 2, 3]) {
		const s = there(price), now = hold(s), e = body(s), had = e.health, size = had - ends[price]! * e.full;
		place(s, 30, 195); f(s).player.covered = true; run(s, 0.8);
		const lost = [0, 1, 2, 3].map(() => { const was = e.health; Object.assign(now, { is: 'wobbles', left: 0, dangers: [] }); run(s, 0.2); return (was - e.health) / size; });
		expect(lost[0]).toBeCloseTo(worth.falls, 2);
		expect(lost[0]! + lost[1]!).toBeCloseTo(1 - worth.leaves[0]!, 2);
		expect(lost.reduce((a, b) => a + b)).toBeCloseTo(1 - worth.leaves[2]!, 2);
		expect(now.price).toBe(price);
	}
});

it('gets hit by anything that goes as near as the coat looks to, and only that', () => {
	for (const price of [0, 1, 2]) for (const [off, hits] of [[prices[price]!.feet[1] - 1, true], [-prices[price]!.feet[1] + 1, true], [prices[price]!.feet[1] + 4, false]] as const) {
		const s = there(price), now = hold(s, 300, 150), o = fresh(now)[1]!;
		o.y = 150 + off;
		expect(meets(sim(s), now, o) < Infinity).toBe(hits);
		place(s, o.x, o.y); s.step(STILL); s.press(); place(s, 30, 150);
		expect(until(s, () => now.is === 'wobbles')).toBe(hits);
	}
});

it('never steps out of the way of one that was going to get it', () => {
	for (const price of [0, 1, 2, 3]) {
		const s = there(price), now = hold(s, 300, 150), [, o] = fresh(now);
		starts(s, o!);
		// She's off to the other side of the room, and it goes after her.
		expect(until(s, () => { place(s, 120, 200); return now.is === 'wobbles'; })).toBe(true);
	}
});

it('comes back to where it was once it has taken its feet', () => {
	const s = there(), now = startsOne(s), o = now.polishers.find((p) => p.is === 'starts')!, x = o.x;
	until(s, () => now.is === 'down'); until(s, () => o.is === 'dead');
	expect([o.x, o.way]).toEqual([x, 1]);
});

it('goes straight past when it is not in the row, and stops at the far end, pointing back', () => {
	const s = there(), now = hold(s, 300, 192), o = fresh(now)[1]!;
	starts(s, o);
	place(s, 30, 200);
	expect(until(s, () => o.is === 'runs')).toBe(true);
	expect(until(s, () => o.is === 'dead')).toBe(true);
	expect([now.is, o.way, o.x]).toEqual(['walks', -1, o.ends[1]]);
});

it('always leaves one at each end, however many go past', () => {
	const s = there(), now = hold(s, 300, 1e3);
	fresh(now);
	for (let i = 0; i < 9; i++) {
		starts(s, now.polishers.find((o) => o.way > 0 && o.is === 'dead')!);
		until(s, () => now.polishers.every((o) => o.is === 'dead'), 12);
		for (const way of [1, -1]) expect(now.polishers.some((o) => o.way === way)).toBe(true);
	}
});

it('goes into the heap if she starts one then, and has no button for one that would be wasted', () => {
	const s = there(), now = startsOne(s), e = body(s);
	until(s, () => now.is === 'down');
	const had = e.health, o = now.polishers.find((o) => o.y === 146)!;
	until(s, () => o.is === 'dead');
	starts(s, o); place(s, 30, 195);
	until(s, () => o.been, 4);
	expect(e.health).toBeLessThan(had);
	until(s, () => o.is === 'dead', 4);
	// It's been in there once, and then it's getting up.
	place(s, o.x, o.y + 3); s.step(STILL);
	expect([now.is, !!offered(sim(s))]).toEqual(['down', false]);
	s.press();
	expect(o.is).toBe('dead');
	f(s).player.covered = true;
	until(s, () => now.is === 'rises', 8);
	place(s, o.x, o.y + 3); s.step(STILL);
	expect(!!offered(sim(s))).toBe(false);
	until(s, () => now.is === 'walks', 14);
	place(s, o.x, o.y + 3); s.step(STILL);
	expect(!!offered(sim(s))).toBe(true);
});

it('only says one would bring it down when it does', () => {
	let lit = 0;
	for (const price of [0, 1, 2, 3]) for (let i = 0; i < 12; i++) {
		const s = there(price), now = shop(s);
		now.turn = i;
		run(s, 1 + i * 0.37);
		const o = now.polishers.find((o) => would(sim(s), now, o));
		if (!o) continue;
		now.by = now.polishers.indexOf(o);
		place(s, o.x, o.y + 3);
		if (!would(sim(s), now, o)) continue;
		lit++;
		s.press();
		expect(o.is).toBe('starts');
		// Wherever she goes after that.
		expect(until(s, () => { place(s, 60 + (i * 97) % 440, 112 + (i * 31) % 88); return now.is === 'wobbles'; }, 6), `price ${price}, ${i}`).toBe(true);
	}
	expect(lit).toBeGreaterThan(15);
});

it('is knocked out again by anything that lands on it while it starts', () => {
	for (const hits of [true, false]) {
		const s = there(), now = hold(s), o = fresh(now)[1]!;
		starts(s, o); place(s, 30, 195);
		now.dangers = [{ do: 'slam', x: o.x + (hits ? 10 : 90), y: o.y, reach: 38, left: 0.3, of: 1 }];
		expect(would(sim(s), now, { ...o, is: 'dead' })).toBe(!hits);
		run(s, part.starts + 0.1);
		expect(o.is).toBe(hits ? 'dead' : 'runs');
	}
});

it('gives her a while to stand still after each go at the last price', () => {
	const s = there(3), now = shop(s);
	let quiet = 0, longest = 0;
	const gaps: number[] = [];
	for (let t = 0; t < 25; t += STEP) { now.minds = 9; s.step(STILL); if (now.dangers.some((d) => d.left > 0)) { if (longest > 0.5) gaps.push(longest); quiet = longest = 0; } else longest = quiet += STEP; }
	expect(gaps.length).toBeGreaterThan(3);
	// The first is from before it had got going.
	for (const g of gaps.slice(1)) expect(g).toBeGreaterThan(1.2);
});

it('can be hurt while it is dizzy, and not brought to the end of a price that way', () => {
	const s = there(1), now = hold(s), e = body(s), had = e.health;
	Object.assign(now, { is: 'dizzy', left: 2 });
	expect(hushed(sim(s))).toBe(false);
	hit(sim(s), e, 5, {}); s.step(STILL);
	expect(e.health).toBe(had - 5);
	hit(sim(s), e, 1e4, {}); s.step(STILL);
	expect([now.price, now.is, e.health > 0.56 * e.full]).toEqual([1, 'dizzy', true]);
	until(s, () => now.is === 'walks');
	expect(e.health).toBeLessThan(had - 5);
});

it('aims at the heap before anything else that is about', () => {
	const s = there(), now = startsOne(s), near = put(s, CRAWLER, 90, 150);
	until(s, () => now.is === 'down');
	expect(aimed(sim(s), body(s))).toBeGreaterThan(aimed(sim(s), near));
	now.is = 'walks'; now.loose = true;
	expect(aimed(sim(s), body(s))).toBeLessThan(aimed(sim(s), near));
});

it('offers a polisher for a moment after she has dashed by, and the button always means the nearest', () => {
	const s = there(), now = hold(s), o = now.polishers.find((p) => p.way > 0 && p.y === 146)!;
	place(s, o.x, o.y + 2);
	s.step(STILL);
	expect(offered(sim(s))).toMatchObject({ at: { x: o.x, y: o.y } });
	place(s, o.x + POLISHER.near + 30, o.y + 24);
	run(s, POLISHER.grace / 2);
	expect(offered(sim(s))).toMatchObject({ at: { x: o.x, y: o.y } });
	s.press();
	expect(o.is).toBe('starts');
});

it('has the way out right along the foot of the stairs, and never where the button is for a polisher', () => {
	const s = there(), now = hold(s, 430, 190), stairs = [24, 110] as const, near = (x: number, y: number) => { for (let t = 0; t < MEANS + 0.1; t += STEP) { now.x = 430; s.step(STILL); place(s, x, y); } return s.near?.does; };
	fresh(now);
	// With nothing by them, from one side of them to the other, and straight up from where she starts.
	for (const x of [...stairs, 44, 67, room.start!.x]) expect(near(x, room.top + 4), `${x}`).toBe('up');
	expect([near(100, 124), near(stairs[1]! + 14, room.top + 4)]).toEqual([undefined, undefined]);
	// One that's stopped right in front of them comes first.
	for (const o of now.polishers) for (const end of o.ends) {
		fresh(now).find((a) => a.y === o.y)!.x = end;
		for (const [dx, dy] of [[0, 3], [10, -12], [-10, 0], [20, -8]] as const) expect(near(Math.max(WALL, end + dx), Math.max(room.top + 4, o.y + dy)), `${end}, ${o.y}`).toBe('press');
	}
});

it('gets to the end of a price and no further while everything is stopped, however hard she hits', () => {
	for (const price of [0, 1, 2]) for (const is of ['down', 'dizzy'] as const) {
		const s = there(price), now = hold(s), e = body(s);
		Object.assign(now, { is, left: 4 });
		f(s).froze = f(s).time + 2;
		for (let i = 0; i < 20; i++) { hit(sim(s), e, 0.1 * e.full, {}); s.step(STILL); }
		expect(e.health / e.full).toBeGreaterThanOrEqual(ends[price]! - 1e-6);
		expect(now.price).toBe(price);
		until(s, () => f(s).time > f(s).froze! + 0.2);
		expect([now.price, now.is]).toEqual(is === 'down' ? [price + 1, 'marked'] : [price, 'dizzy']);
	}
});

it('shows a shot getting through only while it can take something off', () => {
	const s = there(1), now = hold(s), e = body(s), shot = () => { f(s).happened = []; const had = e.health; hit(sim(s), e, 3, {}); const said = f(s).happened.map((h) => h.type); s.step(STILL); return [e.health < had, said.includes('hit'), said.includes('block')]; };
	Object.assign(now, { is: 'dizzy', left: 5 });
	expect(shot()).toEqual([true, true, false]);
	hit(sim(s), e, 1e4, {}); s.step(STILL);
	expect(shot()).toEqual([false, false, true]);
	now.is = 'down';
	expect(shot()).toEqual([true, true, false]);
});

it('has no two polishers so close that she could be on both', () => {
	for (const [i, [left, right, y]] of all.entries()) for (const [l, r, other] of all.slice(i + 1)) for (const [a, b] of [[left, l], [right, r]] as const) expect(Math.hypot(a - b, (y - other) * 1.2)).toBeGreaterThan(POLISHER.near);
});

it('starts the one the button was for when a press comes a third of a second late, even if another is nearer by then', () => {
	const s = there(), now = hold(s), [a, b] = now.polishers.filter((o) => o.way > 0) as [Polisher, Polisher];
	Object.assign(b, { x: a.x, y: a.y + 40 });
	place(s, a.x, a.y);
	s.step(STILL);
	place(s, a.x, a.y + 24);
	run(s, 1 / 3 - STEP);
	s.press();
	expect([a.is, b.is]).toEqual(['starts', 'dead']);
});

it('keeps what she is loaded with until the heap is down, and lets it go then if she is standing ready', () => {
	const s = there(), now = startsOne(s, 200);
	Object.assign(f(s).player, { charge: 1 });
	expect(hushed(sim(s))).toBe(true);
	until(s, () => now.is === 'down');
	expect(f(s).player.charge).toBe(1);
	run(s, 0.3);
	expect(f(s).player.charge).toBe(0);
});

it('gets marked down one price at a time, however hard she hits', () => {
	const s = there(), now = startsOne(s), e = body(s);
	until(s, () => now.is === 'down');
	hit(sim(s), e, 1e4, {}); run(s, 0.1);
	expect([now.price, now.is]).toEqual([1, 'marked']);
	expect(e.health / e.full).toBeCloseTo(0.78, 5);
	// Something to heal with, where she can get to it.
	expect(f(s).hearts.length).toBe(2);
	for (const h of f(s).hearts) expect([h.x >= WALL && h.x <= room.width - WALL, h.y > room.top && h.y < room.bottom]).toEqual([true, true]);
	expect(f(s).growth.length).toBe(2);
});

it('gets to the last stage of its music at the last price', () => {
	const s = there(2), now = hold(s), e = body(s), { stages } = fightContent.enemies[e.kind]!.behavior as Extract<Behavior, { do: 'boss' }>;
	expect(f(s).boss!.stage).toBeLessThan(stages.length - 1);
	now.from = e.health = 0.33 * e.full;
	Object.assign(now, { is: 'down', left: 3 });
	hit(sim(s), e, 1e4, {}); run(s, 0.1);
	expect([now.price, f(s).boss!.stage]).toEqual([3, stages.length - 1]);
});

it('is beaten at the last price', () => {
	const s = there(3), now = hold(s), e = body(s);
	e.health = 20;
	Object.assign(now, { is: 'down', left: 3, from: 20 });
	hit(sim(s), e, 100, {});
	run(s, 1);
	expect([now.is, f(s).boss!.id === null || e.health <= 0]).toEqual(['gone', true]);
});

it('bats a polisher back with the bag while it goes round, and not once it is dizzy', () => {
	const s = there(1), now = startsOne(s, 320), o = now.polishers.find((p) => p.is === 'starts')!;
	now.dangers = [{ do: 'whirl', near: 100, far: 146, lasts: 20, left: 0, of: 1 }];
	until(s, () => o.is === 'runs'); until(s, () => o.is === 'dead');
	expect([now.is, o.x]).toEqual(['walks', o.ends[0]]);
	now.dangers = []; now.is = 'dizzy';
	place(s, o.x, o.y); s.step(STILL); s.press();
	expect(until(s, () => now.is === 'down')).toBe(true);
});

it('pulls the coat out from under her, and goes over by itself if she has stepped off it', () => {
	for (const stays of [true, false]) {
		const s = there(3), now = hold(s);
		place(s, now.coat.x - 60, now.coat.y); now.minds = 0;
		expect(onCoat(now, f(s).player)).toBe(true);
		until(s, () => now.dangers.some((d) => d.do === 'yank'));
		const had = s.run.health;
		if (!stays) place(s, 40, 195);
		until(s, () => !now.dangers.some((d) => d.do === 'yank'));
		expect([s.run.health < had, now.is === 'wobbles']).toEqual([stays, !stays]);
	}
});

it('hurts her only where the floor was marked, and for long enough to walk out of it', () => {
	for (const price of [0, 1, 2, 3]) {
		const s = there(price), seen = new Map<Danger, number>();
		let hurts = 0;
		for (let t = 0; t < 30; t += STEP) {
			const now = shop(s), was = s.run.health, marks = now.dangers.map((d) => reached(now, d, f(s).player));
			for (const d of now.dangers) if (!seen.has(d)) seen.set(d, d.left);
			s.step(STILL);
			if (s.run.health < was) { hurts++; expect(Math.min(...marks), `price ${price}`).toBeLessThan(0.05); }
		}
		expect(hurts).toBeGreaterThan(0);
		for (const [d, left] of seen) expect(left, d.do).toBeGreaterThanOrEqual(d.do === 'up' || d.do === 'stomp' ? 0.9 : 0.5);
	}
}, 2e4);

it('is never beaten by standing still, by going round in circles, or by a weapon that does nothing', () => {
	const round = (t: number): Input => ({ x: Math.cos(t * 1.5), y: Math.sin(t * 1.5) });
	for (const input of [STILL, round]) {
		const s = there();
		run(s, 40, input);
		expect(body(s).health).toBe(body(s).full);
	}
	// Brought down over and over with nothing else done to it, it's still at full price.
	const s = there(), now = shop(s);
	for (let i = 0; i < 6; i++) { Object.assign(now, { is: 'wobbles', left: 0, dangers: [] }); place(s, 30, 195); f(s).player.covered = true; until(s, () => now.is === 'down'); until(s, () => now.is === 'walks', 16); }
	expect(now.price).toBe(0);
}, 2e4);

it('puts its foot down if she is right up against it, and never twice running', () => {
	const s = there(), now = shop(s);
	const seen = new Set<Danger>();
	let last = '', again = 0, all = 0;
	for (let t = 0; t < 25; t += STEP) {
		place(s, now.x - 92, now.y + 10);
		const fresh = now.dangers.filter((d) => !seen.has(d) && (d.do === 'stomp' || d.do === 'slam'));
		for (const d of fresh) { seen.add(d); if (d.do === 'stomp') { all++; if (last === 'stomp') again++; } last = d.do; }
		s.step(STILL);
	}
	expect(all).toBeGreaterThan(1);
	expect(again).toBe(0);
});

it('goes on from the middle when the game is picked up again', () => {
	const s = there(2), now = shop(s);
	until(s, () => now.dangers.length > 0);
	const kept = JSON.parse(JSON.stringify(s.run)), again = new Shift(s.content, kept);
	for (const one of [s, again]) run(one, 3);
	expect(shop(again)).toEqual(shop(s));
});
