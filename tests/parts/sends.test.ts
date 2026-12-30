import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { BUTTON, CLEAR, type Doing, front, onButton, railAt, ready, type Sends, TRAIN } from '../../src/rules/parts/sends.ts';
import type { Room } from '../../src/rules/content.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Input } from '../../src/rules/state.ts';
import { draw } from '../../src/drawing/parts/sends.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { did, f, light, put, run, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { at, CRAWLER, outAndBack, place, rang } from './there.ts';

const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
const track = fightContent.rooms['test-track']!, part = track.does!.find((d): d is Sends => d.do === 'sends')!;
/** A quarter of the floor in whatever room it is, or as far as the first nest. */
const deep = (room: Room) => Math.floor(Math.min((room.bottom - room.top) / 4, ...(room.nests?.at ?? []).map((n) => n.y - room.top)));
everywhere((room) => ({ ...part, deep: deep(room), button: { x: room.width / 2, y: room.top + deep(room) + BUTTON.deep + 6 }, signal: undefined }));

/** The first train's gone, there's nobody about but a nest that won't stop her, and she's nowhere near the button. */
function quiet() {
	const { s, here } = at('sends') as { s: Shift; here: Doing };
	Object.assign(f(s), { growth: [], coming: [] });
	put(s, 'nest', 30, f(s).bottom - 6, { health: 1e6, full: 1e6, nest: true, timer: 1e6, second: 1e6 });
	Object.assign(here.now, { first: false, left: null, cools: 0, armed: true, runs: 0, eats: [] });
	s.run.health = s.run.full = 1e3;
	place(s, 200, 180);
	return { s, here, p: f(s).player, edge: f(s).top + part.deep };
}
const step = (s: Shift, input: Partial<Input> = {}) => run(s, 1 / 60, { ...STILL, ...input });
/** On the button and off it, so there's one on its way. */
const sent = () => { const all = quiet(); place(all.s, part.button.x, part.button.y); step(all.s); place(all.s, part.button.x, 170); return all; };
/** There are always some on the rail, out of her reach. */
const grubs = (s: Shift, ...xs: number[]) => xs.map((x) => put(s, CRAWLER, x, railAt(f(s), part), { stun: 0 }));

describe('it can never hit her', () => {
	test('it doesn\'t come while she\'s on the track, it waits, and it doesn\'t move her', () => {
		for (const y of [92, 104, 118]) {
			const { s, here, p } = sent();
			place(s, 260, y);
			const all = run(s, 12), { health, full } = s.run;
			expect([y, here.now.held, here.now.left! > 0, rang(all, part.sounds!.waits!), rang(all, part.sounds!.comes!), did(all, 'hurt'), health]).toEqual([y, true, true, 1, 0, 0, full]);
			expect([p.x, p.y]).toEqual([260, y]);
		}
	});
	test('it goes as soon as she\'s off, and she can always get off', () => {
		const { s, here, p, edge } = sent();
		place(s, 260, 92);
		run(s, 3);
		run(s, 1.2, { ...STILL, y: 1 });
		expect(p.y).toBeGreaterThan(edge);
		run(s, 0.6);
		expect([here.now.held, here.now.left! <= 0 || here.now.cools > 0]).toEqual([false, true]);
	});
	/** Every step of one going by, with something done to her before each, and where she got to. */
	const passing = (each: (s: Shift, t: number) => Partial<Input> | void, from: { x: number; y: number }) => {
		const { s, here, p, edge } = sent();
		let passed = 0, hurt = 0, nearest = Infinity;
		place(s, from.x, from.y);
		for (let t = 0; t < 14 && !(here.now.left === null && passed); t += 1 / 60) {
			const all = step(s, each(s, t) ?? {});
			hurt += did(all, 'hurt');
			if (here.now.left !== null && here.now.left <= 0) { passed++; nearest = Math.min(nearest, p.y - edge); }
		}
		return { passed, hurt, nearest };
	};
	const off = part.deep + f(quiet().s).top + CLEAR + 1;
	test('she can\'t walk or dash onto the track while it\'s going by', () => {
		for (const input of [{ y: -1 }, { y: -1, dash: true }, { x: 1, y: -1, dash: true }]) {
			const { passed, hurt, nearest } = passing((s) => { const now = (f(s).does.find((h) => h.part.do === 'sends') as Doing).now; f(s).player.dashWait = 0; return now.left !== null && now.left <= 0 ? input : {}; }, { x: 300, y: off + 6 });
			expect([passed > 30, hurt]).toEqual([true, 0]);
			expect(nearest).toBeGreaterThanOrEqual(CLEAR);
		}
	});
	test('nothing can throw or push her onto it, however hard, from anywhere and at any moment', () => {
		for (let i = 0; i < 40; i++) {
			const hard = 200 + (i % 5) * 200, when = (i % 8) * 0.13, way = (i % 3) - 1, x = 40 + (i * 67) % 480;
			const { passed, hurt, nearest } = passing((s, t) => {
				const p = f(s).player;
				// Like the carousel, and like a crowd that's all on the one side of her.
				if (Math.abs((t % 1.04) - when) < 1 / 120 || i % 4 === 0) Object.assign(p, { vx: way * hard, vy: -hard, thrown: 0.5 });
				if (i % 7 === 0) p.y -= 9;
				// And off it again, or it would only wait.
				if (p.y < off && (f(s).does.find((h) => h.part.do === 'sends') as Doing).now.held) Object.assign(p, { y: off + 1, vy: 0, vx: 0 });
			}, { x, y: off + (i * 13) % 40 });
			expect([i, passed > 30, hurt]).toEqual([i, true, 0]);
			expect(nearest, `${i}`).toBeGreaterThanOrEqual(CLEAR);
		}
	});
	test('a real crowd can\'t either, and what gets hit is only ever growth', () => {
		const { s, here, p, edge } = sent();
		for (let i = 0; i < 8; i++) put(s, CRAWLER, 300 + (i - 4) * 6, off + 24, { health: 1e3 });
		place(s, 300, off + 4);
		for (let t = 0; t < 10; t += 1 / 60) { step(s, { x: Math.sin(t * 9) }); if (here.now.left !== null && here.now.left <= 0) expect(p.y).toBeGreaterThanOrEqual(edge + CLEAR); }
		expect(Object.keys(s.run.log.hurtBy).filter((by) => by.includes('train') || by === 'sends')).toEqual([]);
	});
	test('it doesn\'t throw her, whatever she\'s doing as it comes, and she keeps what she\'s charged up', () => {
		for (const input of [{ x: 1 }, { x: -1, y: 1 }, {}]) {
			const [{ s, here, p }, other] = [sent(), sent()];
			for (const all of [s, other.s]) place(all, 200, 200);
			// The same steps in a room where it's never sent.
			Object.assign(other.here.now, { left: null, cools: 1e6 });
			for (let t = 0; t < 2; t += 1 / 60) { step(s, input); step(other.s, input); expect([p.x, p.y, p.vx, p.vy, p.thrown, p.charge, p.trail.length]).toEqual([other.p.x, other.p.y, 0, 0, 0, other.p.charge, other.p.trail.length]); }
			expect(here.now.cools).toBeGreaterThan(0);
		}
	});
	test('it\'s waited until it goes, and then it hasn\'t', () => {
		const { s, here } = sent();
		place(s, 30, 100);
		run(s, 2);
		expect([here.now.held, here.now.waited]).toEqual([true, true]);
		place(s, 30, 170);
		step(s);
		expect([here.now.held, here.now.waited, here.now.left! > 0]).toEqual([false, true, true]);
		run(s, 0.4 + TRAIN.passes);
		expect([here.now.left, here.now.waited]).toEqual([null, undefined]);
	});
	test('it doesn\'t come for her once she\'s down, or once the last nest has gone', () => {
		const { s, here } = sent();
		f(s).growth = [];
		light(s);
		const all = run(s, 4);
		expect([here.now.left, rang(all, part.sounds!.comes!)]).toEqual([null, 0]);
	});
	test('whatever she does on the track, once the lights are on nothing sets off', () => { const { s, here } = quiet(); light(s); place(s, part.button.x, part.button.y); const all = run(s, 2); expect([here.now.runs, rang(all, part.sounds!.warns!)]).toEqual([0, 0]); });
});

describe('the button', () => {
	test('standing on it sends one, and it takes a while to be ready for the next', () => {
		const { s, here } = quiet();
		place(s, part.button.x, part.button.y);
		const all = run(s, part.warns + 0.1);
		expect([rang(all, part.sounds!.warns!), rang(all, part.sounds!.comes!), here.now.runs]).toEqual([1, 1, 1]);
		run(s, TRAIN.passes);
		expect([here.now.left, ready(here), here.now.cools > part.cools - 0.3]).toEqual([null, false, true]);
		expect(rang(run(s, part.cools), part.sounds!.ready!)).toBe(1);
		expect(ready(here)).toBe(true);
	});
	test('she has to get off it before it\'ll work again', () => {
		const { s, here } = quiet();
		place(s, part.button.x, part.button.y);
		run(s, part.cools + 6);
		expect([here.now.runs, ready(here)]).toEqual([1, true]);
		place(s, part.button.x + 40, part.button.y);
		step(s);
		place(s, part.button.x, part.button.y);
		step(s);
		expect(here.now.runs).toBe(2);
	});
	test('anywhere that looks like the button is the button', () => {
		const { x, y } = part.button;
		for (const [dx, dy] of [[14, 0], [-14, 0], [0, 9], [0, -9], [10, 6], [-10, -6]] as const) { const { s, here } = quiet(); place(s, x + dx, y + dy); step(s); expect([dx, dy, here.now.runs]).toEqual([dx, dy, 1]); }
	});
	test('growth can stand on it all day', () => { const { s, here } = quiet(); put(s, CRAWLER, part.button.x, part.button.y, { health: 1e3, stun: 1e6 }); run(s, 3); expect(here.now.runs).toBe(0); });
	test('what there is to take home can be had from either side of the block', () => {
		const take = track.uses!.find((u) => u.does === 'take')!, [left, top, right, bottom] = track.things.find((t) => t.thing === 'test-block')!.box!, mid = (left + right) / 2;
		for (const y of [top - 4, bottom + 4]) expect(Math.hypot(take.x - mid, take.y - y)).toBeLessThan(take.reach - 1);
	});
	test('the whole of it is on the platform, clear of everything', () => {
		const { x, y } = part.button;
		for (const t of track.things) if (t.box) expect(x + 23 < t.box[0] || x - 23 > t.box[2] || y + 12 < t.box[1] || y - 12 > t.box[3]).toBe(true);
		for (const n of track.nests!.at!) expect(Math.hypot(n.x - x, n.y - y)).toBeGreaterThan(50);
		expect(y - 12).toBeGreaterThan(track.top! + part.deep);
	});
});

describe('growth on the rail', () => {
	test('goes there first, has what it came for, and comes away stronger', () => {
		const { s, here } = quiet(), e = put(s, CRAWLER, 420, 150, { health: 12, full: 12, stun: 0 });
		place(s, 60, 200);
		run(s, 2.5, (t) => ({ x: Math.sin(t * 9) / 2, y: 0 }));
		expect([Math.abs(e.y - railAt(f(s), part)) < 4, here.now.eats.length, e.fed]).toEqual([true, 1, undefined]);
		run(s, part.feeds.takes, (t) => ({ x: Math.sin(t * 9) / 2, y: 0 }));
		expect([e.fed, e.full]).toEqual([part.feeds.speed, 12 * (1 + part.feeds.health)]);
		expect(here.now.eats).toEqual([]);
	});
	test('leaves it if she comes right up', () => { const { s, here } = quiet(), [e] = grubs(s, 300); step(s); expect(here.now.eats).toHaveLength(1); place(s, e!.x + 14, e!.y + 10); step(s); expect(here.now.eats).toEqual([]); });
	test('gets nothing from it while everything\'s held still, and the train still runs', () => {
		const { s, here } = sent(), [e] = grubs(s, 300);
		step(s);
		f(s).froze = f(s).time + 20;
		e!.stun = 20;
		const all = run(s, 2.5);
		expect([rang(all, part.sounds!.comes!), e!.fed, here.now.eats, e!.health <= 0]).toEqual([1, undefined, [], true]);
	});
	test('only so many go at once, and none of them on top of each other', () => {
		const { s, here } = quiet();
		grubs(s, ...Array.from({ length: 14 }, (_, i) => 120 + i * 24));
		step(s);
		const xs = here.now.eats.map((o) => o.x).sort((a, b) => a - b);
		expect(xs).toHaveLength(part.feeds.most);
		for (const [i, x] of xs.slice(1).entries()) expect(x - xs[i]!).toBeGreaterThan(20);
	});
	test('a train clears everything on the track as it gets to it, shakes the nests, and leaves the platform alone', () => {
		const { s, here } = sent(), [near, far] = grubs(s, 60, 500), by = put(s, CRAWLER, 420, 170, { health: 50, stun: 1e6 }), nest = put(s, 'nest', 500, 190, { health: 50, full: 50, nest: true, timer: 1e6, second: 1e6 });
		place(s, 200, 205);
		while (here.now.left! > 0) step(s);
		run(s, 0.12);
		expect(front(sim(s), here)).toBeLessThan(500);
		expect([near!.health <= 0, far!.health]).toEqual([true, 50]);
		run(s, TRAIN.passes);
		expect([far!.health <= 0, 50 - nest.health]).toEqual([true, part.shakes]);
		expect(by.health).toBe(50);
	});
});

describe('as she comes in', () => {
	test('there\'s a crowd on the rail and one on the button, and then a train, by itself', () => {
		const { s, here } = at('sends') as { s: Shift; here: Doing };
		if (here.now.first) step(s);
		expect(f(s).growth.filter((e) => Math.abs(e.y - railAt(f(s), part)) < 4).length).toBeGreaterThanOrEqual(part.first!.many);
		expect(f(s).growth.some((e) => onButton(part, e))).toBe(true);
		expect(here.now.left).toBeGreaterThan(2);
		const on = here.now.eats.map((o) => o.id), all = run(s, 4.4);
		expect(rang(all, part.sounds!.comes!)).toBe(1);
		expect(f(s).growth.filter((e) => on.includes(e.id))).toEqual([]);
	});
	test('there\'s nothing she has to look out for', () => { const { s } = sent(); expect(soon(sim(s), f(s).player)).toEqual([]); });
	test('bots go to the button for a crowd, not for one, and get off it afterwards', () => {
		const { s, here } = quiet(), { x, y } = part.button;
		grubs(s, 400);
		step(s);
		expect(helps(sim(s))).toEqual([]);
		grubs(s, 440, 480);
		step(s);
		expect(helps(sim(s))).toEqual([{ x, y, left: expect.any(Number) }]);
		Object.assign(here.now, { armed: false, cools: 2 });
		expect(onButton(part, helps(sim(s))[0]!)).toBe(false);
	});
});

describe('one that\'s in the wrong place', () => {
	const why = (more: Partial<Sends>, room = track) => wrong(fightContent, { ...part, ...more }, room).join();
	test('has its button on the track, or off the floor', () => { expect(why({ button: { x: 300, y: 110 } })).toMatch(/button is on the track/); expect(why({ button: { x: 6, y: 150 } })).toMatch(/isn't on the floor/); });
	test('takes up too much of the floor, or has a nest on it', () => { expect(why({ deep: 60 })).toMatch(/more than a third/); expect(why({}, { ...track, nests: { ...track.nests!, at: [{ x: 300, y: 100 }] } })).toMatch(/nest on its track/); });
	test('has nobody on it, or is out on the line', () => { expect(why({ first: { enemy: 'horse', many: 2 } })).toMatch(/horse/); expect(wrong(fightContent, part, null).join()).toMatch(/goes in a room/); });
});

describe('the front of the train', () => {
	/** Where it's drawn as far as, or null if it isn't. */
	const nose = (s: Shift, here: Doing): number | null => {
		let at: number | null = null;
		const pic = { width: TRAIN.long, height: 40 }, g = { drawImage: (_: unknown, x: number) => { at = x + pic.width; } };
		for (const [, each] of draw({ g, art: { palette: {} }, sprites: { still: () => ({ image: pic }) }, calm: false } as unknown as Parameters<typeof draw>[0]).stands!(sim(s), here)) each();
		return at;
	};
	test('is never drawn over her while it waits', () => {
		for (const x of [WALL, 20, 34, 50, 90]) { const { s, here } = sent(); place(s, x, 100); run(s, 2); expect(here.now.held).toBe(true); expect(nose(s, here) ?? 0, `${x}`).toBeLessThan(Math.max(1, x - 10)); }
	});
	test('is there from when it pulls up until it\'s gone by', () => {
		const { s, here } = sent();
		place(s, 200, 100);
		run(s, 2);
		place(s, 200, 170);
		let last = nose(s, here)!;
		for (step(s); here.now.left !== null; step(s)) { const now = nose(s, here)!; expect(now).toBeGreaterThanOrEqual(last); last = now; }
		expect(last).toBeGreaterThan(track.width);
	});
});

test('the train\'s drawn as long as the rules have it', () => {
	const rows = readFileSync(`art/things/${part.train}.txt`, 'utf8').split('[whole]\n')[1]!.trim().split('\n');
	expect(rows[0]!.length).toBe(TRAIN.long);
});

test('the first lot only come in once, however often she goes out and comes back', () => {
	const { s } = at('sends') as { s: Shift; here: Doing };
	const them = () => f(s).growth.filter((e) => e.kind === part.first!.enemy).length;
	s.run.health = s.run.full = 1e6;
	run(s, 0.5);
	expect(them()).toBe(part.first!.many + 1);
	for (let i = 0; i < 4; i++) { outAndBack(s); run(s, 0.5); expect(them()).toBeLessThanOrEqual(part.first!.many + 1); }
});
