import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { helps, seems, softens, soon, type Sprays, wets, wrong } from '../../src/rules/parts/sprays.ts';
import type { Room } from '../../src/rules/content.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Growth } from '../../src/rules/state.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, hereOf, partOf, place } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.does?.some((p) => p.do === 'sprays'))!, PART = partOf(ROOM, 'sprays');
/** Who's rooted in a room: its nests, or an ordinary one where there aren't any. */
const who = (room: Room): string => room.nests?.enemy ?? PART.who;
everywhere((room): Sprays => ({ ...PART, who: who(room) }), undefined, (s, room) => { if (!f(s).growth.some((e) => e.kind === who(room))) put(s, who(room), Math.round(room.width * 0.4), room.top + 14, { health: 1e6, full: 1e6, stun: 0 }); });

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** The first nest, about to spray in this many seconds, with nothing else going on and the benches where they start. */
function about(left: number) {
	const { s, here } = at('sprays'), fight = f(s);
	s.step(STILL);
	fight.growth = fight.growth.filter((e) => e.nest);
	const e = fight.growth[0]!;
	Object.assign(here, { now: { id: e.id, hit: [] }, left });
	Object.assign(s.run, { health: 100, full: 100, powers: {} });
	place(s, 20, ROOM.bottom - 4);
	return { s, here, e };
}
/** Stands her there, without shooting, for so many seconds. Returns how much she lost. */
function stand(s: Shift, x: number, y: number, seconds: number): number { const was = s.run.health; for (let t = 0; t < seconds; t += STEP) { place(s, x, y); Object.assign(f(s).player, { fire: 9, safe: 0 }); f(s).coming = []; s.step(STILL); } return was - s.run.health; }
/** Nothing floats, so there's nowhere dry. */
const bare = (s: Shift) => { f(s).does = f(s).does.filter((h) => h.part.do !== 'floats'); f(s).things = f(s).things.filter((t) => !t.floats); };
/** The first bench, right in front of the nest. */
function bench(s: Shift, e: Growth) { const [t] = f(s).things.filter((o) => o.floats), wide = (t!.box![2] - t!.box![0]) / 2; Object.assign(t!, { x: e.x, box: [e.x - wide, t!.box![1], e.x + wide, t!.box![3]] }); return t!; }

describe('a nest over a pipe', () => {
	test('it does nothing while it only shakes, then it gets her once', () => {
		const { s, e } = about(1);
		bare(s);
		expect(stand(s, e.x, e.y + 60, 0.9)).toBe(0);
		expect(stand(s, e.x, e.y + 60, PART.lasts)).toBe(1);
	});
	test('it\'s dry behind what stops spit, and off to one side', () => {
		const { s, here, e } = about(0.1), { y } = bench(s, e);
		expect(stand(s, e.x, y + 26, 0.6)).toBe(0);
		expect(soon(sim(s), here, { x: ROOM.width - 20, y: ROOM.bottom - 4 })).toBe(Infinity);
	});
	test('standing behind a bench where it is now is dry for most of it', () => {
		const { s, e } = about(1.5), { y } = bench(s, e);
		expect(stand(s, e.x, y + 34, 1.5 + PART.lasts * 0.6)).toBe(0);
	});
	test('wherever it says she\'d do well to be is dry all the way through', () => {
		let found = 0;
		for (let i = 0; i < 14; i++) {
			const { s, here } = about(0.01), { now } = hereOf(s, 'floats');
			now.left = 0.4 + i * 0.9;
			s.step(STILL);
			const [best] = helps(sim(s), here);
			if (!best) continue;
			found++;
			expect(soon(sim(s), here, best), `${i}`).toBe(Infinity);
			expect(stand(s, best.x, best.y, PART.lasts), `${i}`).toBe(0);
		}
		expect(found).toBeGreaterThan(9);
	});
	test('it picks one that leaves somewhere dry', () => {
		for (let i = 0; i < 8; i++) {
			const { s, here } = at('sprays');
			hereOf(s, 'floats').now.left = 1 + i * 1.4;
			s.step(STILL);
			for (let t = 0; t < 10 && !here.now; t += STEP) { Object.assign(s.run, { health: 9, full: 9 }); f(s).coming = []; s.step(STILL); }
			expect(here.now, `${i}`).not.toBeNull();
			expect(helps(sim(s), { ...here, left: here.left }).length + helps(sim(s), { ...here, left: 0 }).length, `${i}`).toBeGreaterThan(0);
		}
	});
	test('somebody who hasn\'t worked it out would say all of it gets wet', () => {
		const { s, here, e } = about(1);
		for (const y of [40, 70, 100]) expect(seems(sim(s), here, { x: e.x, y: e.y + y })).toBe(1);
	});
	test('a hit counts for more from in front of it while it sprays, and not before, or from the side', () => {
		const { s, here, e } = about(1), ask = (left: number, x: number) => { here.left = left; place(s, x, e.y + 60); return softens(sim(s), here, e); };
		expect([ask(1, e.x), ask(-0.1, e.x), ask(-0.1, e.x + 120)]).toEqual([1, PART.softens, 1]);
		expect(softens(sim(s), here, f(s).growth[1]!)).toBe(1);
	});
	test('growth in it is hurt and shoved, once, and what\'s been spat goes with it', () => {
		const { s, e } = about(0.05);
		bare(s);
		const c = put(s, CRAWLER, e.x, e.y + 50, { health: 40, full: 40, stun: 0 }), spit = (x: number) => ({ x, y: e.y + 60, vx: 0, vy: 0, left: 9, by: 'nest' });
		f(s).spits.push(spit(e.x) as never, spit(e.x + 130) as never);
		stand(s, 20, ROOM.bottom - 4, 0.5);
		expect(c.health).toBe(40 - PART.damage);
		expect(c.y).toBeGreaterThan(e.y + 50);
		expect(f(s).spits.map((o) => o.x)).toEqual([e.x + 130]);
	});
	test('one that\'s at it lets nothing out and spits nothing until it\'s over', () => {
		const { s, here } = at('sprays'), fight = f(s);
		s.step(STILL);
		here.wait = 0;
		for (const e of fight.growth) Object.assign(e, { timer: 1, second: 1 });
		s.step(STILL);
		const e = fight.growth.find((o) => o.id === here.now!.id)!;
		expect(Math.min(e.timer, e.second)).toBeGreaterThan(PART.warns + PART.lasts);
	});
	test('it stops when the nest\'s gone', () => {
		const { s, here, e } = about(-0.5);
		f(s).growth = f(s).growth.filter((o) => o !== e);
		s.step(STILL);
		expect(here.now).toBeNull();
	});
	test('only the floor in front of it gets wet, as far as its file says', () => {
		const e = { x: 200, y: 100 };
		expect([wets(PART, e, { x: 200, y: 95 }), wets(PART, e, { x: 200, y: 150 }), wets(PART, e, { x: 200, y: 102 + PART.reach }), wets(PART, e, { x: 212 + 17 * PART.wide, y: 115 })]).toEqual([false, true, false, false]);
	});
	test('only something rooted can, in a room', () => {
		expect(wrong(fightContent, { ...PART, who: CRAWLER }, ROOM)).toHaveLength(1);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
	});
});
