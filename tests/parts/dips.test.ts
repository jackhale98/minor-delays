import { describe, expect, test } from 'vitest';
import { art } from '../../src/art/index.ts';
import { Bot } from '../../src/bots/bot.ts';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { helps, soon } from '../../src/rules/parts.ts';
import { boxOf, type Dips, fixed, pieceAt, pieces, reach, wrong } from '../../src/rules/parts/dips.ts';
import { Shift } from '../../src/rules/shift.ts';
import { did, f, light, put, run } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, arrive, at, CRAWLER, hereOf, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'dips'))!, PART = partOf(ROOM, 'dips'), STATION = Object.keys(fightContent.beyond).find((id) => fightContent.beyond[id]!.in === ID)!;
const { first: _, ...REST } = PART;
/** As much loose floor as there's room for, in pieces about as big as the real ones, and none that goes by itself. */
everywhere((room) => fitted(room, (left, top, right, bottom): Dips => ({ ...REST, box: [left, top, right, bottom], wide: (right - left) / Math.ceil((right - left) / PART.wide), deep: (bottom - top) / Math.ceil((bottom - top) / PART.deep) })));

describe('a floor in loose pieces', () => {
	/** On the pier with nothing about but the nests, which do nothing and don't die, so it isn't over, and with nothing going by itself. */
	const alone = () => { const all = at('dips'); for (const e of f(all.s).growth) Object.assign(e, { health: 1e6, second: 1e6, timer: 1e6 }); all.s.run.health = all.s.run.full = 1e6; f(all.s).growth = f(all.s).growth.filter((e) => e.nest); all.here.now.first = false; return all; };
	type There = ReturnType<typeof alone>;
	const [along, down] = pieces(PART), all = Array.from({ length: along * down }, (_, n) => n), middle = (n: number) => { const [l, t, r, b] = boxOf(PART, n); return { x: (l + r) / 2, y: (t + b) / 2 }; };
	/** A piece with three more like it to its right, and none of them held down. */
	const FROM = all.find((n) => n % along < along - 3 && [n, n + 1, n + 2, n + 3].every((m) => !fixed(fightContent, PART, ROOM, m)))!;
	const dash = (s: Shift, x: number, y = 0) => run(s, 0.2, (t) => ({ x: t < 0.17 ? x : 0, y: t < 0.17 ? y : 0, dash: t === 0 }));
	/** She dashes right off that piece, and it's gone. */
	const off = ({ s }: There) => { const { x, y } = middle(FROM); place(s, x, y); const got = dash(s, 1); return [...got, ...run(s, PART.holds)]; };
	const sim = ({ s }: There) => ({ content: s.content, run: s.run, fight: f(s) });

	test('the first one goes by itself as she comes in, in front of her, and takes something with it', () => {
		const { s, here } = at('dips'), n = pieceAt(PART, { x: PART.first![0], y: PART.first![1] }), { x, y } = f(s).player, spot = middle(n), kills = s.run.killed;
		expect(spot.x - x).toBeGreaterThan(40);
		expect(Math.abs(spot.x - x)).toBeLessThan(120);
		expect(rang(run(s, 0.1), PART.sounds!.warns!)).toBe(1);
		expect(here.now.loose.map((o) => o.n)).toEqual([n]);
		const got = run(s, 1.4);
		expect(rang(got, PART.sounds!.comes!)).toBe(1);
		expect(did(got, 'spawn')).toBeGreaterThan(0);
		expect(s.run.killed).toBeGreaterThan(kills);
		expect(f(s).player).toMatchObject({ x, y });
		expect(here.now.first).toBe(false);
	});
	test('walking on it never does it any harm', () => {
		const { s, here } = alone(), { x, y } = middle(FROM);
		place(s, x, y);
		run(s, 1.5, { x: 1, y: 0 });
		run(s, 1, { x: 0, y: 1 });
		expect(here.now.loose).toEqual([]);
	});
	test('a dash takes the piece she was on and leaves the one she lands on, and later it\'s back', () => {
		const there = alone(), { s, here } = there, got = off(there), gone = () => here.now.loose.filter((o) => o.left <= 0).map((o) => o.n), landed = pieceAt(PART, f(s).player);
		expect(gone()).toContain(FROM);
		expect(landed).toBeGreaterThan(FROM);
		expect(here.now.loose.map((o) => o.n)).not.toContain(landed);
		expect(rang(got, PART.sounds!.warns!)).toBe(here.now.loose.length);
		expect(rang(got, PART.sounds!.comes!)).toBe(gone().length);
		expect(f(s).things.filter((t) => t.kind === PART.gap)).toHaveLength(gone().length);
		run(s, PART.out + 0.5);
		expect(here.now.loose).toEqual([]);
		expect(f(s).things.filter((t) => t.kind === PART.gap)).toEqual([]);
	});
	test('it says how long there is, for as long as there is any', () => {
		const there = alone(), { s, here } = there, { x, y } = middle(FROM), left = () => soon(sim(there), middle(FROM)).map((o) => o.left);
		expect(left()).toEqual([]);
		place(s, x, y);
		for (let t = 0; t < 0.3 && !here.now.loose.length; t += 1 / 60) run(s, 1 / 60, { x: 1, y: 0, dash: t === 0 });
		expect(left()[0]).toBeGreaterThan(PART.holds - 0.02);
		run(s, PART.holds + 0.1);
		expect(left()[0]).toBeLessThan(0);
	});
	test('whatever\'s on it goes too, whatever it is, and whatever\'s beside it doesn\'t', () => {
		const there = alone(), { s } = there, { x, y } = middle(FROM), tough = Object.keys(fightContent.enemies).filter((id) => { const e = fightContent.enemies[id]!; return !e.hidden && !e.rooted && !e.needs && !e.swims; });
		const on = tough.map((kind, i) => put(s, kind, x - 6 + i * 3, y + (i % 3 - 1) * 4, { stun: 1e6 })), beside = put(s, CRAWLER, boxOf(PART, FROM)[0] - fightContent.enemies[CRAWLER]!.size - 12, y, { stun: 1e6 }), killed = s.run.killed;
		off(there);
		expect(f(s).growth.filter((e) => on.includes(e))).toEqual([]);
		expect(f(s).growth).toContain(beside);
		expect(s.run.killed - killed).toBe(on.length);
	});
	test('a piece she dashes right across goes with what\'s on it, so she can go through something to be rid of it', () => {
		const { s, here } = alone(), [, , r] = boxOf(PART, FROM), { y } = middle(FROM), e = put(s, 'door-holder', middle(FROM + 1).x, y, { stun: 1e6 });
		// From near enough the edge that she comes down on the one after that.
		place(s, r - 3, y);
		run(s, 1 / 60);
		dash(s, 1);
		run(s, PART.holds);
		expect(pieceAt(PART, f(s).player)).toBe(FROM + 2);
		expect(here.now.loose.map((o) => o.n)).toEqual([FROM, FROM + 1]);
		expect(f(s).growth).not.toContain(e);
	});
	test('nobody can walk into a gap, and growth finds its way round', () => {
		const there = alone(), { s } = there;
		off(there);
		const [l, t, r, b] = boxOf(PART, FROM), { y } = middle(FROM);
		place(s, r + 30, y);
		run(s, 1, { x: -1, y: 0 });
		expect(f(s).player.x).toBeGreaterThan(r);
		const e = put(s, CRAWLER, r + 60, y, { health: 1e6, stun: 0 });
		for (let n = 0; n < 60 * 6; n++) { place(s, l - 40, y); run(s, 1 / 60); expect(e.health > 0 && e.x > l && e.x < r && e.y > t && e.y < b).toBe(false); }
		expect(e.x).toBeLessThan(l);
	});
	test('a dash gets her over one, and if she comes down in it that\'s a cell, and she\'s back on floor that\'s staying', () => {
		const there = alone(), { s, here } = there;
		off(there);
		const [l, , r] = boxOf(PART, FROM), { y } = middle(FROM), full = s.run.health;
		Object.assign(f(s).player, { x: l - 5, y, dashWait: 0 });
		dash(s, 1);
		expect(f(s).player.x).toBeGreaterThan(r - 1);
		expect(s.run.health).toBe(full);
		Object.assign(f(s).player, { x: l - 26, y, dashWait: 0 });
		const got = dash(s, 1);
		expect(did(got, 'hurt')).toBe(1);
		expect(s.run.health).toBe(full - 1);
		expect(s.run.log.hurtBy[PART.gap]).toBe(1);
		expect(here.now.loose.map((o) => o.n)).not.toContain(pieceAt(PART, f(s).player));
		// She's up again well before anything can hurt her again.
		run(s, 0.6);
		expect(f(s).player.thrown).toBeLessThanOrEqual(0);
		expect(f(s).player.safe).toBeGreaterThan(0);
	});
	test('a hit never knocks her in, and it does knock growth in', () => {
		const there = alone(), { s } = there;
		off(there);
		const [, , r] = boxOf(PART, FROM), { y } = middle(FROM), full = s.run.health, e = put(s, CRAWLER, r + 8, y, { vx: -260, stun: 1 });
		Object.assign(f(s).player, { x: r + 8, y: y + 2, vx: -300 });
		run(s, 0.5);
		expect(f(s).player.x).toBeGreaterThan(r);
		expect(s.run.health).toBe(full);
		expect(f(s).growth).not.toContain(e);
	});
	test('nests are on pieces that stay, and those are the only ones that do', () => {
		const { s, here } = alone(), nests = ROOM.nests!.at!.map((n) => pieceAt(PART, n));
		expect(new Set(nests).size).toBe(nests.length);
		for (const n of all) expect(fixed(fightContent, PART, ROOM, n)).toBe(nests.includes(n));
		const { x, y } = middle(nests[0]!);
		place(s, x, y);
		dash(s, 1);
		expect(here.now.loose.map((o) => o.n)).not.toContain(nests[0]);
	});
	test('cells never end up where she can\'t get at them', () => {
		const there = alone(), { s } = there, { x, y } = middle(FROM);
		f(s).hearts.push({ x: x - 9, y, left: 30 });
		off(there);
		const [h] = f(s).hearts, [l, t, r, b] = boxOf(PART, FROM);
		if (h) expect(h.x < l || h.x > r || h.y < t || h.y > b).toBe(true);
	});
	/** This piece and the one after it are both gone. */
	const two = ({ s, here }: There) => { place(s, ...Object.values(middle(FROM + 3)) as [number, number]); for (const n of [FROM, FROM + 1]) here.now.loose.push({ n, left: 1 / 120, gap: null }); run(s, 0.1); expect(f(s).things.filter((t) => t.kind === PART.gap)).toHaveLength(2); };
	test('there\'s nothing to stand on between two that are gone, for her or for a cell', () => {
		const there = alone(), { s, here } = there, line = boxOf(PART, FROM)[2], { y } = middle(FROM), wet = (at: { x: number; y: number }) => [FROM, FROM + 1].includes(pieceAt(PART, at));
		two(there);
		for (const by of [-5, -3, 0, 3, 5]) {
			f(s).hearts = [{ x: line + by, y, left: 30 }];
			run(s, 1 / 60);
			const [cell] = f(s).hearts, full = s.run.health;
			expect([by, wet(cell!)]).toEqual([by, false]);
			f(s).hearts = [];
			Object.assign(f(s).player, { x: line + by, y, vx: 0, vy: 0, safe: 0, thrown: 0 });
			run(s, 0.1);
			expect([by, wet(f(s).player), s.run.health]).toEqual([by, false, full - 1]);
			place(s, middle(FROM + 3).x, middle(FROM + 3).y);
		}
		expect(here.now.loose.map((o) => o.n)).toEqual([FROM, FROM + 1]);
	});
	test('she makes it if she\'s nearly on a piece that\'s there', () => {
		const there = alone(), { s } = there, [, , r] = boxOf(PART, FROM + 1), { y } = middle(FROM), full = s.run.health;
		two(there);
		Object.assign(f(s).player, { x: r - 5, y, vx: 0, vy: 0, safe: 0 });
		run(s, 0.1);
		expect(f(s).player.x).toBeGreaterThan(r);
		expect(s.run.health).toBe(full);
	});
	test('walking straight in, she never meets what the first one takes', () => {
		const { s } = at('dips');
		f(s).growth = f(s).growth.filter((e) => e.nest);
		const full = s.run.health;
		run(s, 1.6, { x: 1, y: 0 });
		expect(s.run.health).toBe(full);
	});
	test('a piece that\'s going waits while everything\'s stopped, and so does one that\'s gone', () => {
		const { s, here } = alone(), { x, y } = middle(FROM);
		place(s, x, y);
		dash(s, 1);
		const was = structuredClone(here.now.loose);
		expect(was.length).toBeGreaterThan(0);
		f(s).froze = f(s).time + 3;
		run(s, 2.9);
		expect(here.now.loose).toEqual(was);
		run(s, 0.1 + PART.holds + 0.5);
		const gone = structuredClone(here.now.loose);
		expect(gone[0]!.left).toBeLessThan(0);
		f(s).froze = f(s).time + 3;
		run(s, 2.9);
		expect(here.now.loose).toEqual(gone);
	});
	test('once the nests are gone it\'s all back, and it stays', () => {
		const there = alone(), { s, here } = there;
		off(there);
		light(s);
		run(s, 0.1);
		expect(here.now.loose).toEqual([]);
		expect(f(s).things.filter((t) => t.kind === PART.gap)).toEqual([]);
		const { x, y } = middle(FROM);
		place(s, x, y);
		dash(s, 1);
		run(s, 1);
		expect(hereOf(s, 'dips').now.loose).toEqual([]);
	});
	test('it\'s all still going in a save', () => {
		const there = alone(), { s } = there;
		off(there);
		const again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
		for (const one of [s, again]) run(one, 3, { x: -1, y: 0.2 });
		expect(JSON.parse(JSON.stringify(f(again)))).toEqual(JSON.parse(JSON.stringify(f(s))));
	});
	test('what it says will help does: a dash that drops something, and comes down on floor', () => {
		const there = alone(), { s } = there, { x, y } = middle(FROM), e = put(s, 'door-holder', x - 8, y, { stun: 1e6 });
		place(s, x + 4, y);
		const [to] = helps(sim(there)), full = s.run.health, d = apart(to!, f(s).player);
		expect(to!.dash).toBe(true);
		dash(s, (to!.x - f(s).player.x) / d, (to!.y - f(s).player.y) / d);
		expect(apart(to!, f(s).player)).toBeLessThan(6);
		run(s, PART.holds);
		expect(f(s).growth).not.toContain(e);
		expect(s.run.health).toBe(full);
		f(s).growth = f(s).growth.filter((o) => o.nest);
		expect(helps(sim(there))).toEqual([]);
	});
	test('a bot that uses it drops more of them than one that doesn\'t', () => {
		const drops = (uses: boolean) => { let n = 0; for (let seed = 0; seed < 4; seed++) { const s = arrive(STATION, fightContent, { seed: seed + 3 }), bot = new Bot(seed, 1, uses); s.run.health = s.run.full = 1e3; for (let t = 0; t < 45 && !f(s).over; t += 1 / 60) { s.step(bot.input(s)); n += f(s).happened.filter((h) => h.type === 'splash' && h.size === 8).length; } } return n; };
		expect(drops(true)).toBeGreaterThan(drops(false));
	});
	test('its file can\'t say what wouldn\'t work', () => {
		const room = (more: Partial<Room>): Room => ({ ...ROOM, ...more }), says = (part: Partial<Dips>, r: Room | null = ROOM) => wrong(fightContent, { ...PART, ...part }, r).join(' '), [l, t, r, b] = PART.box, [far, deep] = reach();
		expect(checkFight(fightContent, REAL)).toEqual([]);
		expect(says({})).toBe('');
		expect(says({}, null)).toMatch(/not along a stretch of line/);
		expect(says({ box: [r, t, l, b] })).toMatch(/in that order/);
		expect(says({ gap: 'suitcase' })).toMatch(/she can dash over/);
		expect(says({ first: [ROOM.nests!.at![0]!.x, ROOM.nests!.at![0]!.y] })).toMatch(/isn't one that can/);
		expect(says({ first: [l - 10, t + 10] })).toMatch(/isn't one that can/);
		expect(says({ box: [l, t, l + far * 4, b], wide: far })).toMatch(/too big to dash across/);
		expect(says({ deep, box: [l, t, r, t + deep * 2] })).toMatch(/too big to dash across/);
		expect(says({ box: [l, t, r - 5, b] })).toMatch(/whole number/);
		expect(says({ box: [0, t, 432, b] })).toMatch(/firm floor past each end/);
		expect(says({}, room({ start: { x: l + 20, y: t + 20 } }))).toMatch(/where she starts is on its loose floor/);
		expect(says({}, room({ uses: [...ROOM.uses!, { does: 'read', x: l + 20, y: t + 20, reach: 20 }] }))).toMatch(/use "read"/);
		expect(says({}, room({ things: [{ thing: 'gap', x: l + 20, y: t + 20, box: [l + 10, t + 10, l + 30, t + 30] }] }))).toMatch(/a wall on its loose floor/);
	});
	test('what\'s drawn for a gap is as big as a piece', () => { for (const frame of Object.values(art.things[PART.gap]!.frames)) expect([frame.rows[0]!.length, frame.rows.length]).toEqual([PART.wide, PART.deep]); });
});
