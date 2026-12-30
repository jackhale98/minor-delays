import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import { Course } from '../../src/rules/course.ts';
import { STEP } from '../../src/rules/fight.ts';
import { soon } from '../../src/rules/parts.ts';
import { type Circles, rider } from '../../src/rules/parts/circles.ts';
import { TILT } from '../../src/rules/surroundings.ts';
import { did, f, light, put, run, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { apart, at, CRAWLER, type Here, hereOf, partOf, place, rang } from './there.ts';

everywhere((room) => fitted(room, (left, top, right, bottom): Circles => ({ do: 'circles', thing: 'streetcar', around: [left, top, right, bottom], way: 1, speed: 160, long: 40, wide: 14, warns: 2, damage: 8, flings: 170, harm: 30, heels: 46, slows: 0.35, sounds: { warns: 'gong' } })));

describe('something that goes round on rails', () => {
	/** How long until its middle is at the nearest bit of rail to somewhere. */
	const due = (here: Here<'circles'>, to: { x: number; y: number }) => { const c = Course.of(here.part.around); return c.wrap((c.near(to).far - here.now.at) * here.part.way) / here.part.speed; };
	/** The middle of the rails across the room. The way back is behind the wall. */
	const front = ({ part: { around: [l, , r, b] } }: Here<'circles'>) => ({ x: (l + r) / 2, y: b });
	test('hits her once as it goes by, and only if she\'s on them', () => {
		const { s, here } = at('circles'), on = front(here);
		place(s, on.x, on.y);
		s.run.health = s.run.full;
		run(s, due(here, on) + 1);
		expect(s.run.health).toBe(s.run.full - 1);
		for (const side of [-1, 1]) {
			const clear = at('circles'), { part } = clear.here;
			clear.s.run.health = clear.s.run.full;
			place(clear.s, on.x, on.y + side * (part.wide / 2 / TILT + 6));
			run(clear.s, Course.of(part.around).length / part.speed);
			expect(clear.s.run.health).toBe(clear.s.run.full);
		}
	});
	test('it gets to her when it was said to, wherever she stands, and never where it wasn\'t', () => {
		const { width, top, bottom } = at('circles').room;
		for (let x = 20; x < width; x += 60) for (let y = top + 3; y < bottom; y += 8) {
			const { s, here } = at('circles'), { part } = here, c = Course.of(part.around), { off } = c.near({ x, y }), says = () => soon({ content: s.content, run: s.run, fight: f(s) }, { x, y }).map(({ left }) => left)[0] ?? Infinity;
			// Touching a nest hurts as well, so they're at the other end.
			for (const e of f(s).growth) e.x = x < width / 2 ? width : 0;
			s.run.health = s.run.full = 100;
			place(s, x, y);
			let hurt = false;
			for (let t = 0, was = says(); t < c.length / part.speed && !hurt; t += STEP) { run(s, STEP / 2, (n) => ({ ...STILL, x: Math.sin(n * 20) * 0.01 })); hurt = s.run.health < 100; if (hurt) expect(Math.abs(was), `${x}, ${y}`).toBeLessThan(0.15); was = says(); }
			if (Math.abs(off - part.wide / 2 - 5) > 2) expect([x, y, hurt]).toEqual([x, y, off < part.wide / 2 + 5]);
		}
	});
	test('and she\'s off them afterward, so it can\'t drag her along', () => {
		const { s, here } = at('circles'), on = front(here), c = Course.of(here.part.around);
		place(s, on.x, on.y);
		run(s, due(here, on) + 0.6);
		expect(c.near(f(s).player).off).toBeGreaterThan(here.part.wide / 2);
	});
	test('it rings two seconds before it gets to her', () => {
		const { s, here } = at('circles'), on = front(here), before = due(here, on) - here.part.warns;
		expect(here.part.warns).toBeGreaterThanOrEqual(2);
		place(s, on.x, on.y);
		// It rings coming out of each end as well, so those don't count.
		run(s, before - 0.1);
		expect(here.now.told).toBe(false);
		expect(rang(run(s, 0.3), here.part.sounds!.warns!)).toBe(1);
		expect(here.now.told).toBe(true);
	});
	test('it\'s going straight for as long as any of it can be seen, and it\'s out of sight the rest of the way', () => {
		const { s, here } = at('circles'), { part } = here, c = Course.of(part.around);
		for (here.now.at = 0; here.now.at < c.length - 5; here.now.at += 5) { const on = rider(here), inside = on.x > -part.long / 2 && on.x < f(s).width + part.long / 2; if (inside) expect(Math.min(Math.abs(on.y - part.around[1]), Math.abs(on.y - part.around[3]))).toBeLessThan(3); }
	});
	/** Growth on the rails, and how far down them the next nest is. Without one, both nests are behind it. */
	const fling = (nest = true) => {
		const { s, here } = at('circles'), { part } = here, spot = { x: f(s).width / 2, y: part.around[3] }, [into, other] = f(s).growth.filter((e) => e.nest);
		f(s).growth = [Object.assign(into!, { x: spot.x - part.way * (nest ? 70 : -70), y: spot.y + 40 }), ...(nest ? [] : [Object.assign(other!, { x: spot.x + part.way * 90, y: spot.y - 40 })])];
		const e = put(s, CRAWLER, spot.x, spot.y - 2), full = into!.health;
		place(s, 40, f(s).bottom - 6);
		// Moving, so she doesn't shoot.
		const happened = run(s, due(here, spot) + 0.9, (at) => ({ ...STILL, x: Math.sin(at * 20) }));
		return { s, e, lost: full - into!.health, happened, part };
	};
	test('it throws growth on ahead into a nest that\'s near, and that hurts the nest', () => {
		const { e, lost, happened, part } = fling();
		expect(did(happened, 'slam')).toBe(1);
		expect(lost).toBeCloseTo(part.harm);
		expect(e.health).toBeCloseTo(50 - part.damage);
	});
	test('one of a swarm does less', () => {
		const small = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.counts && !fightContent.enemies[id]!.hidden && fightContent.enemies[id]!.behavior.do === 'chase');
		if (small) { const { s, here } = at('circles'), nest = f(s).growth.find((e) => e.nest)!, full = nest.health; put(s, small, nest.x + 3, nest.y, { flung: { damage: 1, harm: here.part.harm * fightContent.enemies[small]!.counts! } }); run(s, STEP * 2, { ...STILL, x: 1 }); expect(full - nest.health).toBeCloseTo(here.part.harm * fightContent.enemies[small]!.counts!); }
	});
	test('with no nest that way it goes flying, and lands clear of the rails', () => {
		const { e, lost, happened, part } = fling(false);
		expect([did(happened, 'slam'), lost]).toEqual([1, 0]);
		expect(e.health).toBeCloseTo(50 - part.damage);
		expect(Course.of(part.around).near(e).off).toBeGreaterThan(part.wide / 2);
	});
	/** Growth on the far side of the rails from her, so many seconds before it's due. How far it's come after a moment. */
	const crosses = (soon: number, near: number, side = -1) => {
		const { s, here } = at('circles'), c = Course.of(here.part.around), on = front(here), y = on.y + side * (here.part.wide / 2 / TILT + 4);
		f(s).growth = f(s).growth.filter((e) => e.nest);
		here.now.at = c.wrap(c.near(on).far - here.part.way * here.part.speed * soon);
		const e = put(s, CRAWLER, on.x, y, { stun: 0 });
		place(s, on.x, y - side * near);
		run(s, 0.4, (n) => ({ ...STILL, x: Math.sin(n * 20) }));
		return Math.abs(e.y - y);
	};
	test('growth waits at the rails for it, unless it\'s on her heels', () => {
		expect(crosses(1.5, 62)).toBeLessThan(1);
		expect(crosses(1.5, 34)).toBeGreaterThan(3);
		expect(crosses(5, 62)).toBeGreaterThan(3);
	});
	test('growth is slow getting over the rails', () => {
		const across = (gone: boolean) => { const { s, here } = at('circles'), on = front(here); f(s).growth = []; if (gone) f(s).does = []; else here.now.at = 0; const e = put(s, CRAWLER, on.x, on.y, { stun: 0 }); place(s, on.x, on.y + 40); run(s, 0.4, (n) => ({ ...STILL, x: Math.sin(n * 20) })); return e.y - on.y; };
		expect(across(false)).toBeLessThan(across(true) * 0.7);
	});
	test('once the nests are gone it rolls to a stop, out of her way', () => {
		const { s, here: before } = at('circles');
		before.now.at = Course.of(before.part.around).length / 2;
		light(s);
		const { width } = f(s), here = hereOf(s, 'circles'), was = rider(here);
		run(s, 30);
		const on = rider(here);
		expect(here.now.going).toBe(0);
		expect(apart(was, on)).toBeGreaterThan(1);
		expect(on.y).toBeLessThan(f(s).top);
		expect(on.x > 0 && on.x < width).toBe(true);
	});
	test('it\'s always somewhere on its way round', () => {
		const { s, here } = at('circles'), c = Course.of(here.part.around);
		for (let i = 0; i < 40; i++) { run(s, 0.1); expect(c.near(rider(here)).off).toBeLessThan(here.part.wide); }
	});
});

describe('what\'s wrong with a file', () => {
	const [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'circles'))!, up = room.uses!.find((u) => u.does === 'up')!, part = partOf(room, 'circles');
	const check = (more: Partial<Room>) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, ...more } } }, REAL);
	test.each<[string, Partial<Room>, string]>([
		['it runs off the floor', { does: [{ ...part, around: [part.around[0], part.around[1], part.around[2], room.bottom - 2] }] }, 'runs off the floor'],
		['it turns where it can be seen', { does: [{ ...part, around: [-20, part.around[1], part.around[2], part.around[3]] }] }, 'runs off the floor'],
		['its corners are the wrong way round', { does: [{ ...part, around: [300, 90, 100, 150] }] }, 'in that order'],
		['she\'d start on it', { start: { x: up.x, y: part.around[3] } }, 'where she starts is in the way'],
		['a nest is on it', { nests: { ...room.nests!, at: [{ x: 200, y: part.around[3] }, room.nests!.at![1]!] } }, 'a nest is in the way'],
		['she could walk round into it, on a platform', { kind: 'station' }, 'runs off the floor'],
		['a shape that\'s wrong', { does: [{ ...part, way: 2 } as never] }, '1 or -1'],
		['a sound there isn\'t', { does: [{ ...part, sounds: { warns: 'nothing' } }] }, 'content/sounds/nothing.json']
	])('%s', (_, more, says) => expect(check(more).join('\n')).toContain(says));
});
