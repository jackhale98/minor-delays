import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { nearest } from '../../src/rules/hits.ts';
import { helps, loners, wrong } from '../../src/rules/parts.ts';
import { aims, type Blinks, ducks, spotOf, told } from '../../src/rules/parts/blinks.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { f, light, put, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, at, CRAWLER, type Here, hush, outAndBack, partOf, place, rang } from './there.ts';

const [STATION, GALLERY] = Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === 'blinks'))!, ROOM = fightContent.rooms[GALLERY.in]!, PART = partOf(ROOM, 'blinks');
everywhere(({ width }: Room): Blinks => ({ ...PART, at: Array.from({ length: 5 }, (_, i) => Math.round(30 + (width - 60) * i / 4)), first: 2, hangs: 1.5 }));

describe('the portraits', () => {
	const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) }), REAL = ROOM.nests!.at!.length, LOW = ROOM.bottom - 20;
	/** In there with nothing climbing out, everybody hung up, and all of the time in the world. */
	const hung = () => { const all = at('blinks'), { s, here } = all; s.run.health = s.run.full = 1e3; f(s).growth = f(s).growth.filter((e) => e.nest || e.kind === PART.plain); place(s, 20, LOW); run(s, 1 / 60); Object.assign(here.now, { next: 1e6, left: 1e6 }); for (const e of real(s)) e.health = e.full = 1e6; return all; };
	const real = (s: Shift) => f(s).growth.filter((e) => e.nest), plain = (s: Shift) => f(s).growth.filter((e) => e.kind === PART.plain), frameOf = (here: Here<'blinks'>, e: Growth) => here.now.in.find((o) => o.id === e.id)!.frame;
	/** Under one, well clear of whatever's climbed out. */
	const under = (s: Shift, here: Here<'blinks'>, e: Growth) => place(s, PART.at[frameOf(here, e)]!, LOW);

	test('there\'s one in every frame, as many of them real as the room has nests, and not always the same ones', () => {
		const ways = new Set<string>();
		for (let seed = 1; seed < 9; seed++) {
			const s = arrive(STATION, undefined, { seed });
			run(s, 1 / 60);
			const { now } = f(s).does.find((h) => h.part.do === 'blinks') as Here<'blinks'>;
			expect(now.in.map((o) => o.frame).sort()).toEqual(PART.at.map((_, i) => i));
			expect([real(s).length, plain(s).length]).toEqual([REAL, PART.at.length - REAL]);
			ways.add(real(s).map((e) => now.in.find((o) => o.id === e.id)!.frame).sort().join());
		}
		expect(ways.size).toBeGreaterThan(3);
	});
	test('she aims at the one she\'s under and at none of the others, and under none she leaves them all alone', () => {
		const { s, here } = hung(), all = [...real(s), ...plain(s)];
		for (const e of all) {
			under(s, here, e);
			run(s, 1 / 60);
			expect(here.now.lit).toBe(frameOf(here, e));
			for (const o of all) expect(aims(sim(s), here, o) > 0).toBe(o === e);
		}
		place(s, 20, LOW);
		run(s, 1 / 60);
		expect([here.now.lit, ...all.map((e) => aims(sim(s), here, e) < 0)]).toEqual([-1, ...all.map(() => true)]);
	});
	test('halfway between two it stays with the one it was on', () => {
		const { s, here } = hung(), half = (PART.at[2]! + PART.at[3]!) / 2, lit = (x: number) => { place(s, x, LOW); run(s, 1 / 60); return here.now.lit; };
		expect([PART.at[2]!, half + 1, half - 1, half + 1, PART.at[3]!, half - 1, half + 1].map(lit)).toEqual([2, 2, 2, 2, 3, 3, 3]);
	});
	test('under an empty frame it\'s the one beside it, on her side, and growth on the floor goes as it would anywhere', () => {
		const { s, here } = hung(), dead = here.now.in.find((o) => o.frame === 3)!;
		f(s).growth = f(s).growth.filter((e) => e.id !== dead.id);
		for (const [x, frame] of [[-6, 2], [6, 4]] as const) { place(s, PART.at[3]! + x, LOW); run(s, 1 / 60); expect(here.now.lit).toBe(frame); }
		const beside = here.now.in.filter((o) => o.frame === 2 || o.frame === 4).map((o) => o.id);
		f(s).growth = f(s).growth.filter((e) => !beside.includes(e.id));
		run(s, 1 / 60);
		const { x, y } = f(s).player, o = put(s, CRAWLER, x + 60, y);
		expect([here.now.lit, aims(sim(s), here, o)]).toEqual([-1, 0]);
		expect(nearest(sim(s), f(s).player, 112)).toBe(o);
	});
	test('growth that\'s about to hit her goes first, and growth that isn\'t doesn\'t', () => {
		const { s, here } = hung(), e = real(s)[0]!;
		under(s, here, e);
		run(s, 1 / 60);
		const { x, y } = f(s).player, o = put(s, CRAWLER, x + 12, y);
		expect([aims(sim(s), here, e), aims(sim(s), here, o)]).toEqual([0, 0]);
		Object.assign(o, { x: x < ROOM.width / 2 ? x + 90 : x - 90 });
		expect(aims(sim(s), here, e)).toBeGreaterThan(0);
	});
	test('both kinds take a hit the same way, till she\'s been at one long enough to tell, and the next swap hides it again', () => {
		const { s, here } = hung();
		for (const e of [real(s)[0]!, plain(s)[0]!]) {
			under(s, here, e);
			run(s, PART.tells * 0.6);
			expect([told(here, e), aims(sim(s), here, e) > 0]).toEqual([false, true]);
			const heard = run(s, PART.tells + 1);
			expect([told(here, e), aims(sim(s), here, e) > 0]).toEqual([true, !!e.nest]);
			expect(rang(heard, PART.sounds!.drops!)).toBe(e.nest ? 0 : 1);
			expect(here.now.lit).toBe(e.nest ? frameOf(here, e) : -1);
		}
		expect(plain(s)[0]!.health).toBe(plain(s)[0]!.full);
		place(s, 20, LOW);
		here.now.left = 0.01;
		run(s, PART.dips + 0.1);
		expect([...real(s), ...plain(s)].some((e) => told(here, e))).toBe(false);
	});
	test('what goes on hurting by itself doesn\'t tell her', () => {
		const { s, here } = hung(), e = real(s)[0]!;
		here.now.in.find((o) => o.id === e.id)!.since = 9;
		for (let t = 0; t < PART.tells * 2; t += 0.1) { e.health -= 1; run(s, 0.1); }
		expect(told(here, e)).toBe(false);
	});
	test('a real one and a plain one swap, no farther than it says, and can\'t be hit on the way', () => {
		const { s, here } = hung(), was = new Map(here.now.in.map((o) => [o.id, o.frame]));
		here.now.left = 0.01;
		const heard = run(s, PART.dips + 0.2), [two] = here.now.swaps;
		expect(here.now.swaps.length).toBe(1);
		expect(two!.map((id) => !!f(s).growth.find((e) => e.id === id)!.nest).sort()).toEqual([false, true]);
		expect(f(s).growth.filter((e) => ducks(sim(s), here, e)).map((e) => e.id).sort()).toEqual([...two!].sort());
		heard.push(...run(s, PART.slides));
		for (const o of here.now.in) expect(o.frame).toBe(was.get(two!.includes(o.id) ? two!.find((id) => id !== o.id)! : o.id));
		expect(Math.abs(was.get(two![0])! - was.get(two![1])!)).toBeLessThanOrEqual(PART.far);
		for (const e of [...real(s), ...plain(s)]) expect({ x: e.x, y: e.y }).toEqual(spotOf(f(s), PART, frameOf(here, e)));
		for (const sound of [PART.sounds!.warns!, PART.sounds!.comes!, PART.sounds!.over!]) expect(rang(heard, sound)).toBe(1);
	});
	test('later it\'s two at once, and they never cross', () => {
		const { s, here } = hung();
		let twice = 0;
		here.now.turn = PART.twice;
		for (let i = 0; i < 30; i++) {
			Object.assign(here.now, { is: 'dip', left: 0.001 });
			run(s, 0.05);
			const ends = here.now.swaps.map((two) => two.map((id) => here.now.in.find((o) => o.id === id)!.frame).sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);
			if (ends.length > 1) { twice++; expect(ends[0]![1]).toBeLessThan(ends[1]![0]!); }
			here.now.left = 0.001;
			run(s, 0.05);
			here.now.left = 1e6;
		}
		expect(twice).toBeGreaterThan(20);
	});
	test('growth climbs down out of a real one, on the side she isn\'t, and stays put for a moment', () => {
		const { s, here } = hung(), before = new Set(f(s).growth.map((e) => e.id));
		for (const x of [20, ROOM.width - 20]) {
			place(s, x, LOW);
			here.now.next = 0.001;
			run(s, 0.05);
			const e = f(s).growth.find((o) => !before.has(o.id))!;
			before.add(e.id);
			expect(real(s).some((o) => Math.abs(e.x - o.x - PART.aside * (o.x < x ? -1 : 1)) < 4)).toBe(true);
			expect(e.stun).toBeGreaterThan(PART.stays - 0.1);
		}
	});
	test('what jumps from one growth to another passes them all by', () => { const { s } = hung(); expect([...loners(sim(s))].sort()).toEqual([...real(s), ...plain(s)].map((e) => e.id).sort()); });
	test('bots go and stand under a real one, or where it\'s off to', () => {
		const { s, here } = hung();
		const xs = () => real(s).map((e) => PART.at[frameOf(here, e)]);
		expect(xs()).toContain(helps(sim(s))[0]!.x);
		here.now.left = 0.01;
		run(s, PART.dips + 0.2);
		const going = helps(sim(s))[0]!.x;
		here.now.left = 0.01;
		run(s, 0.1);
		expect(xs()).toContain(going);
	});
	test('she\'s told once, soon after she comes in', () => {
		const s = hush(arrive(STATION)), hints = run(s, 3).filter((h) => h.type === 'hint');
		expect(hints.map((h) => h.type === 'hint' && h.says)).toEqual([PART.hint]);
	});
	test('she comes back to them in the frames they were in', () => {
		const { s } = hung(), was = real(s).map((e) => e.x).sort();
		outAndBack(s);
		run(s, 1 / 60);
		expect(real(s).map((e) => e.x).sort()).toEqual(was);
		expect([real(s).length, plain(s).length]).toEqual([REAL, PART.at.length - REAL]);
	});
	test('going out in the middle of a swap doesn\'t undo it, and one she\'s found out is still crooked', () => {
		const { s, here } = hung(), nests = () => real(s).map((e) => (f(s).does.find((h) => h.part.do === 'blinks') as Here<'blinks'>).now.in.find((o) => o.id === e.id)!.frame).sort();
		here.now.left = 0.01;
		run(s, PART.dips + PART.slides / 2);
		const mark = here.now.in.find((o) => !here.now.swaps.flat().includes(o.id) && plain(s).some((e) => e.id === o.id))!, ends = here.now.swaps.flat().map((id) => here.now.in.find((o) => o.id === id)!.frame), was = nests();
		mark.worn = PART.tells;
		expect(here.now.is).toBe('slide');
		outAndBack(s);
		const { now } = f(s).does.find((h) => h.part.do === 'blinks') as Here<'blinks'>;
		run(s, PART.slides);
		expect(now.is).toBe('hang');
		expect(now.in.map((o) => o.frame).sort()).toEqual(PART.at.map((_, i) => i));
		expect(nests()).toEqual(was.map((frame) => (ends.includes(frame) ? ends.find((o) => o !== frame)! : frame)).sort());
		expect(now.in.filter((o) => o.worn >= PART.tells).map((o) => o.frame)).toEqual([mark.frame]);
	});
	test('what one leaves is on the floor', () => {
		const { s, here } = hung(), e = real(s)[0]!;
		under(s, here, e);
		e.health = 1;
		run(s, 2);
		expect(real(s).length).toBe(REAL - 1);
		expect(f(s).hearts.length).toBeGreaterThan(0);
		for (const h of f(s).hearts) expect(h.y).toBeGreaterThan(ROOM.top);
	});
	test('when the last real one\'s dead the rest are only paintings, and the lights come on', () => {
		const { s, here } = hung();
		for (const e of real(s)) e.health = 0.5;
		light(s);
		expect(f(s).growth).toEqual([]);
		expect([here.now.in, here.now.lit]).toEqual([[], -1]);
	});
	test('the book was there before she came', () => {
		const book = Object.keys(fightContent.things).filter((id) => fightContent.things[id]!.always), s = arrive(STATION);
		expect(f(s).things.filter((t) => book.includes(t.kind)).length).toBe(1);
	});
	test('its file is checked', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(wrong(fightContent, { ...PART, at: [2, 200] }, ROOM)).toEqual(['one of its paintings is off the wall.']);
		expect(wrong(fightContent, { ...PART, plain: CRAWLER }, ROOM)[0]).toContain('rooted and harmless');
	});
});
