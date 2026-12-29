import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Room } from '../../src/rules/content.ts';
import type { Carries } from '../../src/rules/parts/carries.ts';
import { did, f, light, put, run, STILL } from '../rules.ts';
import { everywhere, fitted } from './everywhere.ts';
import { at, CRAWLER, type Here, partOf, place } from './there.ts';

everywhere((room) => fitted(room, (left, top, right, bottom): Carries => ({ do: 'carries', box: [left, top, right, bottom], way: 1, speed: 50, trips: 1.2 })));

describe('a belt in the floor', () => {
	const middle = ({ part: { box: [l, t, r, b] } }: Here<'carries'>) => ({ x: (l + r) / 2, y: (t + b) / 2 });
	/** Off a belt, but as far along as it. */
	const beside = ({ s, here }: ReturnType<typeof at<'carries'>>) => { const { x } = middle(here), y = [...Array(200).keys()].map((n) => n / 2 + f(s).top + 4).find((y) => f(s).does.every(({ part }) => part.do !== 'carries' || y < part.box[1] || y > part.box[3]))!; return { x, y }; };
	/** With nothing else about, but a nest a long way off, so it isn't over. */
	const alone = () => { const all = at('carries'); for (const e of f(all.s).growth) Object.assign(e, { x: 20, y: f(all.s).top + 4, health: 1e6 }); all.s.run.health = all.s.run.full; return all; };
	test('it carries her all the way, whichever part of it she stands on, and nothing in the room stops her', () => {
		const { s } = at('carries');
		light(s);
		for (const { part } of f(s).does) if (part.do === 'carries') for (let y = part.box[1] + 1; y < part.box[3]; y += 3) {
			const [l, , r] = part.box;
			place(s, part.way > 0 ? l + 2 : r - 2, y);
			run(s, (r - l) / part.speed + 0.5);
			expect(part.way > 0 ? f(s).player.x - r : l - f(s).player.x).toBeGreaterThan(-1);
		}
	});
	test('there\'s one each way', () => expect(at('carries').room.does!.map((p) => p.do === 'carries' && p.way).sort()).toEqual([-1, 1]));
	test('carries her along at its own speed, and lets her stand still', () => {
		const all = alone(), { s, here } = all, { part } = here, on = middle(here);
		place(s, on.x, on.y);
		f(s).player.still = 0;
		run(s, 1);
		expect(f(s).player.x - on.x).toBeCloseTo(part.speed * part.way, 0);
		expect(f(s).player.still).toBeCloseTo(1, 1);
	});
	test('so she can fire all the way along it', () => {
		const { s, here } = alone(), on = middle(here);
		place(s, on.x, on.y);
		put(s, CRAWLER, on.x + 60, f(s).bottom - 2, { health: 1e4 });
		expect(did(run(s, 2), 'shoot')).toBeGreaterThan(1);
	});
	test('she can always walk off it, against it too', () => {
		const { s, here } = alone(), on = middle(here);
		place(s, on.x, on.y);
		run(s, 1, { ...STILL, x: -here.part.way });
		expect((f(s).player.x - on.x) * here.part.way).toBeLessThan(-20);
	});
	test('growth goes along with it, and can\'t find its feet for a moment off the end', () => {
		const { s, here } = alone(), { part } = here, end = part.way > 0 ? part.box[2] : part.box[0], e = put(s, CRAWLER, end - part.way * part.speed * 0.5, middle(here).y, { stun: 0.6 });
		place(s, middle(here).x, middle(here).y);
		run(s, 0.55);
		expect((e.x - end) * part.way).toBeGreaterThan(-0.01);
		expect(e.stun).toBeGreaterThan(part.trips - 0.2);
	});
	test('it leaves nests, and whatever\'s beside it, where they are', () => {
		const all = alone(), { s, here } = all, off = beside(all), nest = f(s).growth.find((e) => e.nest)!, e = put(s, CRAWLER, off.x, off.y, { stun: 1e6 });
		Object.assign(nest, middle(here));
		run(s, 1);
		expect([nest.x, e.x]).toEqual([middle(here).x, off.x]);
	});
	test('bait, hearts and a trail go with it', () => {
		const { s, here } = alone(), on = middle(here), { part } = here;
		place(s, 30, f(s).bottom - 2);
		f(s).bait = { ...on, left: 9 };
		f(s).hearts = [{ ...on, left: 9 }];
		f(s).player.trail = [{ ...on }];
		run(s, 0.5);
		for (const o of [f(s).bait!, f(s).hearts[0]!]) expect(Math.abs((o.x - on.x) * part.way - part.speed / 2)).toBeLessThan(2);
	});
	test('it ends well before the wall', () => { for (const p of at('carries').room.does!) if (p.do === 'carries') { expect(p.box[0]).toBeGreaterThanOrEqual(40); expect(at('carries').room.width - p.box[2]).toBeGreaterThanOrEqual(40); } });
});

describe('what\'s wrong with a file', () => {
	const [id, room] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'carries'))!, belt = partOf(room, 'carries'), other = room, SOLID = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.solid)!;
	test.each<[string, Partial<Room>, string]>([
		['a belt that runs into the wall', { does: [{ ...belt, box: [10, belt.box[1], belt.box[2], belt.box[3]] }] }, 'past each end'],
		['a nest on a belt', { nests: { ...other.nests!, at: other.nests!.at!.map(() => ({ x: belt.box[0] + 40, y: belt.box[1] + 9 })) } }, 'a nest is on its belt'],
		['something solid on a belt', { things: [{ thing: SOLID, x: belt.box[0] + 90, y: belt.box[1] + 9 }] }, 'in the way of its belt'],
		['something solid near enough to a belt to stop her on it', { things: [{ thing: SOLID, x: belt.box[0] + 90, y: belt.box[3] + fightContent.things[SOLID]!.size + 3 }] }, 'in the way of its belt']
	])('%s', (_, more, says) => expect(checkFight({ ...fightContent, rooms: { ...fightContent.rooms, [id]: { ...room, ...more } } }, REAL).join('\n')).toContain(says));
});
