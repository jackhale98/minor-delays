import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { STEP } from '../../src/rules/fight.ts';
import { fixing } from '../../src/rules/finds.ts';
import { hit, nearest } from '../../src/rules/hits.ts';
import { aimed, closes } from '../../src/rules/parts.ts';
import { type Clacks, each, GETS, middle, offers, posts, quiet, way, worth, wrong } from '../../src/rules/parts/clacks.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Growth, Happened } from '../../src/rules/state.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { arrive, CRAWLER, hereOf, hush, partOf, place, rang } from './there.ts';

const ROOM = Object.values(fightContent.rooms).find((r) => r.kind === 'station' && r.does?.some((p) => p.do === 'clacks'))!, PART = partOf(ROOM, 'clacks'), LAST = PART.many - 1;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** As many of them as there's room for. */
everywhere((room): Clacks => { const many = Math.min(PART.many, Math.floor((room.width - 40) / PART.wide)); return { ...PART, many, x: Math.round((room.width - many * PART.wide) / 2) }; });

describe('the steel boxes', () => {
	const still = { health: 200, full: 200, timer: 1e6, second: 1e6 }, MID = ROOM.width / 2, LOW = ROOM.bottom - 20;
	/** At the front of the platform, with nobody about but a nest in the corner that's asleep, so the room isn't cleared. */
	const alone = () => {
		const s = hush(arrive(ROOM.at!)), here = hereOf(s, 'clacks');
		s.step(STILL);
		f(s).growth = [];
		Object.assign(here.now, { lids: here.now.lids.map(() => 0), up: [], cross: [], had: [], dazed: [], turned: [], has: [], nests: [] });
		put(s, 'nest', ROOM.width - 16, ROOM.bottom - 4, { ...still, nest: true, asleep: true });
		place(s, MID, LOW);
		Object.assign(s.run, { health: 100, full: 100, powers: {} });
		return { s, here };
	};
	type There = ReturnType<typeof alone>;
	const wait = ({ s }: There, seconds: number, each: () => void = () => {}): Happened[] => { const all: Happened[] = []; for (let t = STEP / 2; t < seconds; t += STEP) { f(s).player.fire = 9; s.step(STILL); all.push(...f(s).happened); each(); } return all; };
	const walker = (all: There, x: number, y: number, more: Partial<Growth> = {}) => put(all.s, CRAWLER, x, y, { health: 200, full: 200, ...more });
	/** Somebody at the lid of this box. */
	const upOn = (all: There, box: number, lid = 0) => { const e = walker(all, middle(PART, box), ROOM.top + 10, { under: true }); all.here.now.up.push({ id: e.id, box, x: e.x, climb: 0 }); all.here.now.lids[box] = lid; return e; };
	const push = (all: There, to: -1 | 1) => { place(all.s, to > 0 ? posts(PART)[1] - 20 : posts(PART)[0] + 20, ROOM.top + 12); all.s.press(); return wait(all, STEP); };
	const nest = (all: There, x: number, y: number) => { const e = put(all.s, 'nest', x, y, { ...still, nest: true }); wait(all, STEP); return e; };
	/** She does this much to it. */
	const hurts = (all: There, e: Growth, much = 1) => { e.health -= much; wait(all, STEP); };

	test('somebody\'s at the lids as she comes in, and nobody there is after her', () => {
		const s = arrive(ROOM.at!), { now } = hereOf(s, 'clacks');
		for (let t = 0; t < 3.5; t += STEP) { f(s).player.fire = 9; s.step(STILL); if (t < STEP) expect(now.up.filter((u) => u.climb <= 0)).toHaveLength(PART.first.up); }
		expect(now.up.length).toBeGreaterThan(PART.first.up);
		expect(now.cross).toEqual([]);
		expect(s.run.health).toBe(s.run.full);
	});
	test('growth walks right past her to get up there, and has the lid off in its time', () => {
		const all = alone(), e = walker(all, MID - 60, ROOM.top + 40, { stun: 0 });
		place(all.s, MID - 75, ROOM.top + 34);
		let up = Infinity, off = Infinity, t = 0, left = 0;
		const heard = wait(all, 16, () => { t += STEP; if (all.here.now.up.length) up = Math.min(up, t); if (all.here.now.lids.some((l) => l >= 1)) off = Math.min(off, t); else left = all.s.run.health; });
		expect(left).toBe(100);
		expect(off - up).toBeGreaterThan(PART.climbs + PART.opens - 0.1);
		expect(off - up).toBeLessThan(PART.climbs + PART.opens + 1);
		expect(rang(heard, PART.sounds!.comes!)).toBe(1);
		expect(e.full).toBe(200 * (1 + PART.gets.health));
		expect(all.here.now.cross).toContain(e.id);
	});
	test('a lid coming off brings more of them, and they\'re after her', () => {
		const all = alone();
		upOn(all, 2, 0.99);
		wait(all, 0.5);
		const { growth } = f(all.s), { cross, has } = all.here.now;
		expect(growth.filter((e) => !e.nest)).toHaveLength(1 + PART.brings.many);
		expect(cross).toHaveLength(1 + PART.brings.many);
		expect(has).toEqual([{ id: expect.any(Number), box: 2 }]);
		// Somebody else has to find another box.
		expect(all.here.now.lids[2]).toBe(1);
	});
	test('nothing of hers gets to anybody up there', () => {
		const all = alone(), e = upOn(all, 3);
		place(all.s, e.x, ROOM.top + 8);
		expect(nearest(sim(all.s), f(all.s).player, 300)?.id).not.toBe(e.id);
	});
	test('only whoever\'s hurt is after her, and it stops and looks round first', () => {
		const all = alone(), one = walker(all, MID - 20, LOW), other = walker(all, MID + 20, LOW);
		wait(all, STEP);
		hurts(all, one);
		expect(all.here.now.cross).toEqual([one.id]);
		expect(all.here.now.turned.map((t) => t.id)).toEqual([one.id]);
		const x = one.x;
		wait(all, PART.turns - 0.1);
		expect(Math.abs(one.x - x)).toBeLessThan(1);
		expect(all.here.now.cross).not.toContain(other.id);
		wait(all, 1);
		expect(all.here.now.turned).toEqual([]);
	});
	test('hurting a nest turns the ones beside it, so many at a time and no more for a while', () => {
		const all = alone(), it = nest(all, MID, 130);
		for (let i = 0; i < PART.calls.many + 3; i++) walker(all, MID - 24 + i * 9, 140, { stun: 60 });
		walker(all, MID + PART.calls.reach + 40, 140, { stun: 60 });
		wait(all, STEP);
		hurts(all, it);
		expect(all.here.now.cross).toHaveLength(1 + PART.calls.many);
		hurts(all, it);
		expect(all.here.now.cross).toHaveLength(1 + PART.calls.many);
		wait(all, PART.calls.rests);
		hurts(all, it);
		expect(all.here.now.cross.length).toBeGreaterThan(1 + PART.calls.many);
	});
	test('pushing it drops every lid, moves them all along one and throws off whoever was on the end', () => {
		for (const to of [-1, 1] as const) {
			const all = alone(), end = to > 0 ? LAST : 0, off = upOn(all, end, 0.9), other = upOn(all, 3, 0.5), heard = push(all, to), { now } = all.here;
			expect(rang(heard, PART.sounds!.over!)).toBe(1);
			expect(now.lids.every((lid) => lid < 0.05)).toBe(true);
			expect(now.up.map(({ id, box }) => [id, box])).toEqual([[other.id, 3 + to]]);
			expect(off.under).toBe(false);
			expect(Math.sign(off.x - MID)).toBe(to);
			expect(off.health).toBeCloseTo(200 * (1 - PART.falls), 0);
			expect(now.dazed.map((d) => d.id)).toEqual([off.id]);
			// It's not her fault.
			expect(now.cross).toEqual([]);
		}
	});
	test('a box that\'s been opened stays open', () => { const all = alone(); all.here.now.lids[4] = 1; push(all, 1); expect(all.here.now.lids[4]).toBe(1); });
	test('it goes the way of whichever end she\'s nearer, and not again until it hangs still', () => {
		expect([way(PART, MID - 30), way(PART, MID + 30)]).toEqual([-1, 1]);
		const all = alone();
		push(all, 1);
		expect(offers(sim(all.s), all.here)).toBeNull();
		wait(all, PART.settles);
		expect(offers(sim(all.s), all.here)).not.toBeNull();
		place(all.s, MID, LOW);
		expect(offers(sim(all.s), all.here)).toBeNull();
	});
	test('the button\'s only an outline until there\'s something for it to do', () => {
		const all = alone();
		expect([quiet(sim(all.s), all.here), worth(sim(all.s), all.here)]).toEqual([true, false]);
		upOn(all, 1, 0.8);
		expect([quiet(sim(all.s), all.here), worth(sim(all.s), all.here)]).toEqual([false, true]);
	});
	test('a nest slams its door once it\'s lost enough, she can\'t aim at it or hurt it, and it opens by itself', () => {
		const all = alone(), it = nest(all, MID, 130), heard: Happened[] = [];
		place(all.s, MID - 40, 130);
		expect(nearest(sim(all.s), f(all.s).player, 300)?.id).toBe(it.id);
		it.health -= it.full * PART.slams.at;
		heard.push(...wait(all, STEP));
		expect(rang(heard, PART.sounds!.warns!)).toBe(1);
		expect(closes(sim(all.s), it)).toBe(true);
		expect(nearest(sim(all.s), f(all.s).player, 300)?.id).not.toBe(it.id);
		// It clanks, and that's all.
		const had = it.health, s = sim(all.s);
		s.fight.happened = [];
		hit(s, it, 20);
		expect([it.health, s.fight.happened.map((h) => h.type)]).toEqual([had, ['block']]);
		wait(all, PART.slams.stays - 0.2);
		expect(closes(sim(all.s), it)).toBe(true);
		wait(all, 0.3);
		expect(closes(sim(all.s), it)).toBe(false);
	});
	test('a push shakes every shut nest open', () => {
		const all = alone(), two = [nest(all, MID - 60, 130), nest(all, MID + 60, 130)];
		for (const e of two) e.health -= e.full * PART.slams.at;
		wait(all, STEP);
		expect(two.map((e) => closes(sim(all.s), e))).toEqual([true, true]);
		expect([quiet(sim(all.s), all.here), worth(sim(all.s), all.here)]).toEqual([false, true]);
		push(all, 1);
		expect(two.map((e) => closes(sim(all.s), e))).toEqual([false, false]);
	});
	test('she goes for nests and whoever\'s after her before anybody else', () => {
		const all = alone(), calm = walker(all, MID - 20, LOW), it = nest(all, MID, 130);
		expect([aimed(sim(all.s), calm), aimed(sim(all.s), it)]).toEqual([0, 1]);
		hurts(all, calm);
		expect(aimed(sim(all.s), calm)).toBe(1);
	});
	test('with no box left the rest are after her, a few at a time', () => {
		const all = alone();
		all.here.now.lids.fill(1);
		for (let i = 0; i < PART.calls.many + 2; i++) walker(all, 60 + i * 30, LOW, { stun: 60 });
		wait(all, STEP);
		expect(all.here.now.cross).toHaveLength(PART.calls.many);
		wait(all, PART.calls.rests + STEP);
		expect(all.here.now.cross).toHaveLength(PART.calls.many + 2);
	});
	/** The last nest goes, and the lights come on. */
	const light = (all: There): Happened[] => { for (const e of f(all.s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1, asleep: false }); const heard: Happened[] = []; for (let i = 0; i < 200 && !f(all.s).over; i++) heard.push(...wait(all, STEP)); return heard; };
	test('she\'s paid for each one that\'s still shut once the lights are on, and so many come to the usual', () => {
		for (const open of [0, 2, PART.many]) {
			const all = alone(), { s, here } = all, had = s.run.found.length;
			here.now.lids = here.now.lids.map((_, i) => (i < open ? 1 : 0.5));
			light(all);
			expect(f(s).over).toBe('lit');
			expect(s.run.found).toHaveLength(had);
			const heard = wait(all, GETS + 0.2), got = s.run.found.slice(had), one = each(sim(s), PART);
			expect(got).toEqual(Array(PART.many - open).fill(one));
			expect(heard.filter((h) => h.type === 'found')).toHaveLength(open < PART.many ? 1 : 0);
			expect(Math.abs(one.worth * PART.usual - fixing(s.content, s.run.out[ROOM.at!]!).worth)).toBeLessThanOrEqual(2.5 * PART.usual);
			wait(all, 0.5);
			expect(s.run.found.length - had).toBe(got.length);
		}
	});
	test('losing every one of them doesn\'t cost her the fight', () => { const all = alone(); all.here.now.lids.fill(1); light(all); expect(f(all.s).over).toBe('lit'); });
	test('it goes on from where it was in a save', () => {
		const all = alone();
		upOn(all, 1, 0.4); upOn(all, LAST, 0.6);
		push(all, 1);
		const again = new Shift(all.s.content, JSON.parse(JSON.stringify(all.s.run)));
		wait(all, 6);
		wait({ s: again, here: hereOf(again, 'clacks') }, 6);
		expect(JSON.parse(JSON.stringify(again.run))).toEqual(JSON.parse(JSON.stringify(all.s.run)));
	});
	test('a row that doesn\'t fit is reported', () => {
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
		expect(wrong(fightContent, { ...PART, x: 4 }, ROOM)).toHaveLength(1);
		expect(wrong(fightContent, { ...PART, x: ROOM.width - 100 }, ROOM)).toHaveLength(1);
		expect(wrong(fightContent, PART, null)).toHaveLength(1);
	});
});
