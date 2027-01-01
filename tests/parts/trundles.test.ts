import { describe, expect, test } from 'vitest';
import { soon, wrong } from '../../src/rules/parts.ts';
import { note } from '../../src/art/grids.ts';
import { art } from '../../src/art/index.ts';
import { fightContent, lines } from '../../src/content/index.ts';
import type { Loose, Moving, Piece, Trundles } from '../../src/rules/parts/trundles.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { place as puts } from '../../src/rules/surroundings.ts';
import { f, put, run, STILL } from '../rules.ts';
import { car, everywhere } from './everywhere.ts';
import { CRAWLER, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const FRIDGE: Piece = { thing: 'moving-fridge', long: 30, wide: 38, speed: 50, gathers: 190, damage: 9, sounds: { over: 'fridge-stops' } };
const CHAIR: Piece = { thing: 'office-chair', long: 18, wide: 22, speed: 165, bounces: 5, damage: 4, sounds: { over: 'chair-bumps' } };
const MATTRESS: Piece = { thing: 'loose-mattress', long: 74, wide: 16, speed: 34, slides: true };
const PART: Trundles = { do: 'trundles', has: [FRIDGE, CHAIR, MATTRESS], many: 2, first: 1, rests: 2, warns: 1.6 };
everywhere(() => PART);

describe('what somebody was moving', () => {
	test('whoever\'s behind a pale one shows through it, out to both its ends', () => {
		const light = (letter: string) => parseInt(art.palette[letter]!.slice(3, 5), 16), all = [...lines.values()].flatMap(({ places }) => places.flatMap((p) => p.does ?? [])).flatMap((part) => (part.do === 'trundles' ? part.has : []));
		const pale = [...new Map(all.map((p) => [p.thing, p])).values()].filter(({ thing }) => { const drawn = [...art.things[thing]!.frames.whole!.rows.join('').replaceAll('.', '')]; return drawn.filter((c) => light(c) > 150).length > drawn.length * 0.4; });
		expect(pale.map((p) => p.thing)).toContain('loose-mattress');
		for (const { thing, long } of pale) { const { notes } = art.things[thing]!; expect([thing, note(notes, 'thin', 0) > 0, note(notes, 'hides', 0) >= long / 2 - 2]).toEqual([thing, true, true]); }
	});
	/** An empty car with one of them standing at this spot, and her out of the way. */
	const one = (piece: Piece, x = 40, y = 112) => {
		const s = car({ ...PART, has: [piece], many: 1 }), now = f(s).does[0]!.now as Moving;
		f(s).things = [];
		place(s, 400, 72);
		run(s, 1 / 60);
		const o = now.all[0]!, t = f(s).things.find((o) => o.kind === piece.thing)!, deep = piece.wide / 3.4;
		Object.assign(o, { x, y });
		Object.assign(t, { x, y: y + deep, box: [x - piece.long / 2, y - deep, x + piece.long / 2, y + deep] });
		f(s).player.safe = 0;
		return { s, o, now };
	};
	/** One that's on its way already. */
	const off = (piece: Piece, x = 40, y = 112, way = { x: 1, y: 0 }) => { const all = one(piece, x, y); Object.assign(all.o, { is: 'goes', way, speed: piece.speed, sure: true, ...(!piece.slides && { id: null }) }); if (!piece.slides) f(all.s).things = []; return all; };
	const wall = (s: Shift, box: [number, number, number, number]) => puts(sim(s), 'cubicle-1', (box[0] + box[2]) / 2, box[3], undefined, null, box);
	const until = (s: Shift, done: () => boolean, most = 8) => { let t = 0; for (; t < most && !done(); t += 1 / 60) run(s, 1 / 60); return t; };
	const is = (o: Loose, ...what: Loose['is'][]) => () => what.includes(o.is);

	test('they stand there until it\'s their turn, and nobody walks through one', () => {
		const { s, o } = one(FRIDGE, 200);
		Object.assign(f(s).does[0]!.now!, { wait: 99 });
		place(s, 170, 112);
		run(s, 1.5, { ...STILL, x: 1 });
		expect(o.is).toBe('rests');
		expect(f(s).player.x).toBeLessThan(200);
	});
	test('the fridge gets into line with her, and then it won\'t change its mind', () => {
		const { s, o } = one(FRIDGE);
		place(s, 300, 140);
		until(s, is(o, 'warns'));
		expect(soon(sim(s), { x: 300, y: 112 })).toEqual([]);
		until(s, () => o.sure);
		const { y } = o;
		expect(y).toBeGreaterThan(130);
		expect(soon(sim(s), { x: 300, y })[0]!.left).toBeGreaterThan(1.5);
		place(s, 300, 75);
		until(s, is(o, 'rests'));
		expect(o.y).toBe(y);
	});
	test('it gets faster all the way', () => {
		const { s, o } = off(FRIDGE), at = (x: number) => until(s, () => o.x >= x), [first, second, third] = [at(140), at(240), at(340)];
		expect(first).toBeGreaterThan(second * 1.5);
		expect(second).toBeGreaterThan(third);
	});
	test('it gets to her when it said it would, and costs her one cell', () => {
		const { s } = off(FRIDGE), { health } = s.run;
		place(s, 330, 112);
		const { left } = soon(sim(s), f(s).player)[0]!, took = until(s, () => s.run.health < health);
		expect(took).toBeCloseTo(left, 1);
		run(s, 2);
		expect(s.run.health).toBe(health - 1);
	});
	test('something solid stops it, and she\'s all right behind that', () => {
		const { s, o } = off(FRIDGE), { health } = s.run;
		wall(s, [200, 100, 210, 125]);
		place(s, 240, 112);
		expect(soon(sim(s), f(s).player)).toEqual([]);
		const all = run(s, 3);
		expect([o.x, s.run.health, rang(all, 'fridge-stops')]).toEqual([185, health, 1]);
		// And it's something to stand behind itself now.
		expect(f(s).things.some((t) => t.id === o.id && t.box)).toBe(true);
	});
	test('growth in front of it is knocked down once', () => {
		const { s } = off(FRIDGE), e = put(s, CRAWLER, 200, 112, { health: 50, stun: 1e6 });
		until(s, () => e.health < 50);
		run(s, 0.2);
		expect(50 - e.health).toBe(FRIDGE.damage);
	});
	test('the chair goes off some other way every time it hits something, and then it stops', () => {
		const { s, o } = off(CHAIR), ways: string[] = [];
		for (let n = 0; n < 5; n++) { until(s, is(o, 'warns')); ways.push(`${o.way.x.toFixed(2)} ${o.way.y.toFixed(2)}`); expect(o.left).toBeGreaterThan(0.5); until(s, is(o, 'goes')); }
		expect(new Set(ways).size).toBe(5);
		until(s, is(o, 'rests'));
		expect(o.is).toBe('rests');
	});
	test('what\'s fired or spat at the mattress sticks in it, and it hurts nobody', () => {
		const { s, o } = off(MATTRESS, 200), { health } = s.run, e = put(s, CRAWLER, 236, 112, { health: 50, stun: 1e6 });
		place(s, 210, 80);
		f(s).spits.push({ x: 205, y: 150, vx: 0, vy: -60, left: 4, by: 'spitter' });
		f(s).shots.push({ ...f(s).shots[0], x: 190, y: 90, vx: 0, vy: 200, left: 1, damage: 1, heavy: false, around: false, through: 0, passed: [] } as never);
		run(s, 1.2);
		expect(o.stuck.map((k) => k.spat).sort()).toEqual([false, true]);
		expect([s.run.health, e.health]).toEqual([health, 50]);
		expect(soon(sim(s), { x: 280, y: 112 })).toEqual([]);
	});
	test('it pushes whoever\'s in front of it along, and lets them out at the end', () => {
		const { s, o } = off(MATTRESS, 300);
		place(s, 345, 112);
		run(s, 1);
		expect(f(s).player.x).toBeGreaterThan(o.x + 37);
		until(s, is(o, 'rests'));
		run(s, 1, { ...STILL, y: 1 });
		expect(Math.abs(f(s).player.y - o.y)).toBeGreaterThan(8);
	});
	test('the next one doesn\'t wait for the mattress', () => {
		const s = car({ ...PART, has: [MATTRESS, FRIDGE] }), now = f(s).does[0]!.now as Moving;
		f(s).things = [];
		let both = false;
		for (let t = 0; t < 15; t += 1 / 60) { run(s, 1 / 60); both ||= now.all.filter((o) => o.is === 'goes').length === 2; }
		expect(both).toBe(true);
	});
	test('what\'s in its way that rolls goes rolling', () => {
		const { s } = off(FRIDGE);
		puts(sim(s), 'suitcase', 120, 112);
		const t = f(s).things.at(-1)!;
		run(s, 2);
		expect(t.x).toBeGreaterThan(140);
	});
	test('a file that gets it wrong is told', () => {
		const say = (part: Partial<Trundles>) => wrong(fightContent, { ...PART, ...part }, null).join();
		expect(say({})).toBe('');
		expect(say({ many: 4 })).toContain('3 to choose from');
		expect(say({ warns: 0.5 })).toContain('shake for longer');
		expect(say({ has: [{ ...FRIDGE, thing: 'puddle' }], many: 1 })).toContain('puddle');
	});
});
