import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { nearest } from '../../src/rules/hits.ts';
import { goIn, leaveRoom } from '../../src/rules/beyond.ts';
import { reaches } from '../../src/rules/hose.ts';
import { helps, soon, wrong } from '../../src/rules/parts.ts';
import { ahead, BODY, type Charges, GONE, middle, set, squarely } from '../../src/rules/parts/charges.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened, Input } from '../../src/rules/state.ts';
import { WALL } from '../../src/rules/surroundings.ts';
import { f, put, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, at, CRAWLER, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'charges'))!, PART = partOf(ROOM, 'charges');
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** In the low rooms on a train there's less to get out of the way in. */
const thin = ({ top, bottom }: { top: number; bottom: number }) => Math.min(PART.wide, Math.round((bottom - top) * 0.34));
everywhere((r): Charges => ({ ...PART, at: [Math.round(r.width * 0.7), Math.round((r.top + r.bottom) / 2)], wide: thin(r) }));

describe('the road roller', () => {
	const { width, top, bottom } = ROOM, MID = (top + bottom) / 2, STAIRS = ROOM.uses!.find((u) => u.does === 'up')!, [, high, out] = ROOM.things.find((t) => t.thing === 'stairs-down')!.box!, still = { health: 1e3, full: 1e3, timer: 1e6, second: 1e6, stun: 0 };
	/** Out there with it, it's parked here, and there's nothing else about but a nest that's asleep in the corner, so it isn't cleared. */
	const alone = (x = 300, y = MID) => { const { s, here } = at('charges'); f(s).growth = []; put(s, 'nest', width - 16, top + 4, { ...still, nest: true, asleep: true }); Object.assign(here.now, { x, y }); Object.assign(s.run, { health: 100, full: 100 }); return { s, here }; };
	type There = ReturnType<typeof alone>;
	/** So many seconds of it with nothing fired, or until this. */
	const live = ({ s }: There, seconds: number, until: () => boolean = () => false, does: () => Input = () => STILL): Happened[] => { const all: Happened[] = []; for (let t = 1 / 120; t < seconds && !until(); t += 1 / 60) { Object.assign(f(s).player, { fire: 9 }); s.step(does()); all.push(...f(s).happened); } return all; };
	const locks = (all: There) => live(all, 9, () => set(PART, all.here.now)), goes = (all: There) => live(all, 9, () => all.here.now.is === 'goes'), over = (all: There) => { const heard = goes(all); heard.push(...live(all, 9, () => all.here.now.is === 'rests')); return heard; };
	const grid = (apartBy: number) => { const all = []; for (let x = WALL; x <= width - WALL; x += apartBy) for (let y = top + 4; y < bottom; y += apartBy) all.push({ x, y }); return all; };

	test('it starts up, makes up its mind, and goes, and somebody who stays where she is gets hit wherever that is, but for behind the stairs', () => {
		for (const { x, y } of [...grid(41), { x: WALL, y: top + 4 }, { x: width - WALL, y: top + 4 }, { x: width - WALL, y: bottom - 1 }]) for (const from of [[60, 180], [300, MID], [560, 110]] as const) {
			const all = alone(...from), { s, here } = all;
			if (Math.hypot((x - from[0]) / BODY.x, (y - from[1]) / BODY.y) < 1.05 || apart({ x, y }, STAIRS) < 50 || (x < out + 8 && y > high - 8)) continue;
			live(all, 9, () => here.now.is === 'rests' && here.now.left < 0.05 && !here.now.hit.length, () => { place(s, x, y); return STILL; });
			live(all, 9, () => s.run.health < 100 || here.now.is === 'goes', () => STILL);
			live(all, 3, () => here.now.is === 'rests');
			expect([x, y, from, s.run.health < 100]).toEqual([x, y, from, true]);
		}
	});
	test('what it says is going to hurt is what does', () => {
		for (const { x, y } of grid(23)) {
			const all = alone(300, 150), { s, here } = all;
			place(s, 420, 180);
			locks(all);
			if (Math.hypot((x - 300) / BODY.x, (y - 150) / BODY.y) < 1.05) continue;
			place(s, x, y);
			const said = soon(sim(s), { x, y }).length > 0;
			live(all, 4, () => here.now.is === 'rests');
			expect([x, y, s.run.health < 100]).toEqual([x, y, said]);
		}
	});
	test('stepping aside once it\'s made up its mind gets her out of its way', () => {
		const all = alone(), { s } = all;
		place(s, 420, MID);
		locks(all);
		live(all, 1.5, () => false, () => ({ x: 0, y: 1 }));
		expect(s.run.health).toBe(100);
	});
	test('after it\'s stopped against her, at an edge or in a corner or anywhere else, a quarter of a second after its lines go white isn\'t too late to walk out of the way', () => {
		const spots: [number, number, number, number][] = [120, 200, 300, 400, 500].flatMap((x) => { const from = x + (x > 300 ? -150 : 150); return [[x, top + 4, from, 140], [x, bottom - 1, from, 160], [x, 148, from, 148]] as [number, number, number, number][]; });
		spots.push([WALL, 140, 200, 140], [width - WALL, 140, 400, 140], [WALL, top + 4, 200, 140], [width - WALL, top + 4, 400, 140], [width - WALL, bottom - 1, 400, 140]);
		const ways = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const;
		for (const [x, y, fromX, fromY] of spots) {
			const out = ways.filter(([dx, dy]) => {
				const all = alone(fromX, fromY), { s, here } = all;
				Object.assign(f(s).growth[0]!, { x: x > 300 ? 60 : width - 60, y: 150 });
				place(s, x, y);
				goes(all);
				live(all, 9, () => here.now.is !== 'goes');
				s.run.health = 100;
				locks(all);
				live(all, 0.25);
				let gone = false;
				live(all, 9, () => { gone ||= here.now.is === 'goes'; return gone && here.now.is !== 'goes'; }, () => ({ x: dx, y: dy }));
				return s.run.health === 100;
			});
			expect([x, y, out.length >= 2 ? 'fine' : out]).toEqual([x, y, 'fine']);
		}
	});
	test('it backs off from her when it\'s stopped against her, hurting nobody, and stops before it\'s into her if she goes round behind it', () => {
		const all = alone(350, 140), { s, here } = all;
		place(s, 200, top + 4);
		goes(all);
		const heard = live(all, 9, () => here.now.is !== 'goes'), from = { x: here.now.x, y: here.now.y }, way = { ...here.now.way };
		expect(here.now.is).toBe('backs');
		if (PART.sounds?.backs) expect(rang(heard, PART.sounds.backs)).toBe(1);
		s.run.health = 100;
		f(s).player.safe = 0;
		live(all, 3, () => here.now.is === 'rests');
		expect([s.run.health, apart(here.now, from) > BODY.long * 2, here.now.way]).toEqual([100, true, way]);
		const again = alone(350, 140);
		place(again.s, 200, top + 4);
		over(again);
		Object.assign(again.here.now, { is: 'backs', left: 1, x: 200, y: 140, way: { x: -1, y: 0 }, been: 62, far: 0 });
		place(again.s, 245, 140);
		live(again, 0.6);
		expect([again.here.now.is, again.here.now.x < 245 - BODY.x + 1, Math.round(f(again.s).player.x)]).toEqual(['rests', true, 245]);
	});
	test('it never stays stopped on top of a nest, flat or not, if there\'s room to back off', () => {
		for (const [nx, ny] of [[width - 50, MID], [width - 40, MID + 10], [width - 60, MID - 10], [120, MID]] as const) {
			const all = alone(300, MID), { s, here } = all, nest = put(s, 'nest', nx, ny, { ...still, nest: true });
			place(s, nx < 300 ? WALL : width - WALL, MID);
			over(all);
			expect([nx, ny, Math.hypot((here.now.x - nest.x) / BODY.x, (here.now.y - middle(nest).y) / BODY.y) > 1.2]).toEqual([nx, ny, true]);
		}
	});
	test('square over a nest does it a lot of harm and leaves it flat, and the side of it only knocks it shut', () => {
		const nestUp = -middle({ x: 0, y: 0 }).y;
		for (const off of [0, 10, 16, 18, 24, 40]) {
			const all = alone(), { s } = all, nest = put(s, 'nest', 380, MID + off + nestUp, { ...still, nest: true });
			place(s, 440, MID);
			const heard = over(all), square = squarely(PART, off), caught = off < PART.wide / 2 + fightContent.enemies.nest!.size / 2;
			expect([off, 1e3 - nest.health, heard.filter((h) => h.type === 'slam').length]).toEqual([off, square ? PART.harm : 0, square ? 1 : 0]);
			expect([off, nest.stun > PART.flat / 2, nest.stun > 0]).toEqual([off, square, caught]);
			if (square && PART.sounds?.over) expect(rang(heard, PART.sounds.over)).toBe(1);
		}
	});
	test('one of those isn\'t enough to do for a nest', () => {
		const { s } = at('charges');
		for (const e of f(s).growth.filter((e) => e.nest)) expect(e.full / PART.harm).toBeGreaterThan(1);
	});
	test('it goes for her bait and not for her, and over a nest that\'s on the way to it', () => {
		const all = alone(), { s } = all, nest = put(s, 'nest', 390, MID, { ...still, nest: true });
		// Off to one side of where it's going to go, and throwing it across.
		place(s, 450, bottom - 14);
		live(all, 9, () => all.here.now.is === 'warns');
		f(s).player.baitWait = 0;
		live(all, 1 / 60, () => false, () => ({ x: 0, y: -1 }));
		live(all, 1 / 60, () => false, () => ({ x: 0, y: -1, bait: true }));
		expect(f(s).bait).not.toBeNull();
		over(all);
		expect([s.run.health, 1e3 - nest.health]).toEqual([100, PART.harm]);
	});
	test('growth in the way is thrown aside, and hurt', () => {
		const all = alone(), { s } = all, e = put(s, CRAWLER, 370, MID + 6, { ...still, stun: 1e3 });
		place(s, 450, MID);
		over(all);
		expect([1e3 - e.health, Math.abs(e.y - MID) > 20]).toEqual([PART.damage, true]);
	});
	test('she can\'t walk or dash through it when it\'s parked, and can always get by', () => {
		for (const dash of [false, true]) for (const [x, y] of [[300, MID], [WALL + 22, top + 21], [width - WALL - 22, bottom - 18], [300, top + 21], [300, bottom - 18]] as const) for (const way of [-1, 1]) {
			const all = alone(x, y), { s, here } = all, from = x - way * 60, to = x + way * 60;
			if (from < WALL || from > width - WALL || to < WALL || to > width - WALL) continue;
			place(s, from, y + 3);
			let nearestBy = Infinity;
			live(all, 2, () => (f(s).player.x - to) * way > 0, () => { Object.assign(here.now, { is: 'rests', left: 5 }); const p = f(s).player; nearestBy = Math.min(nearestBy, Math.hypot((p.x - x) / BODY.x, (p.y - y) / BODY.y)); return { x: way, y: 0, dash }; });
			expect([dash, x, y, way, nearestBy > 0.95, (f(s).player.x - to) * way > 0]).toEqual([dash, x, y, way, true, true]);
		}
	});
	test('wherever it stops, there\'s a way from anywhere to the stairs that doesn\'t touch a nest', () => {
		const nests = ROOM.nests!.at!, size = fightContent.enemies.nest!.size + 4, by = 4, blocked = (o: { x: number; y: number } | null, x: number, y: number) => nests.some((n) => apart(n, { x, y }) < size) || (!!o && Math.hypot((x - o.x) / BODY.x, (y - o.y) / BODY.y) < 1);
		for (let ox = WALL + 22; ox <= width - WALL - 22; ox += 12) for (let oy = top + 21; oy <= bottom - 18; oy += 8) {
			const o = { x: ox, y: oy }, seen = new Set<string>(), left: [number, number][] = [], go = (x: number, y: number) => { if (x < WALL || x > width - WALL || y < top + 4 || y > bottom - 1 || seen.has(`${x},${y}`) || blocked(o, x, y)) return; seen.add(`${x},${y}`); left.push([x, y]); };
			for (let x = WALL; x <= width - WALL; x += by) for (let y = top + 4; y < bottom; y += by) if (Math.hypot(x - STAIRS.x, y - STAIRS.y) < (STAIRS.reach ?? 24)) go(x, y);
			while (left.length) { const [x, y] = left.pop()!; for (const [dx, dy] of [[by, 0], [-by, 0], [0, by], [0, -by], [by, by], [by, -by], [-by, by], [-by, -by]] as const) go(x + dx, y + dy); }
			const lost = []; for (let x = WALL; x <= width - WALL; x += by) for (let y = top + 4; y < bottom; y += by) if (!blocked(o, x, y) && !seen.has(`${x},${y}`)) lost.push([x, y]);
			expect([ox, oy, lost]).toEqual([ox, oy, []]);
		}
	});
	test('if it stops on her she\'s out from under it in a moment, and not onto a nest', () => {
		for (const [nx, ny] of [[430, MID + 26], [430, MID - 26], [400, MID], [460, MID]] as const) {
			const all = alone(430, MID), { s, here } = all;
			put(s, 'nest', nx, ny, { ...still, nest: true });
			place(s, 431, MID + 1);
			live(all, 0.4, () => false, () => { Object.assign(here.now, { is: 'rests', left: 5 }); f(s).player.safe = 0; return STILL; });
			const p = f(s).player;
			expect([nx, ny, s.run.health, Math.hypot((p.x - 430) / BODY.x, (p.y - MID) / BODY.y) > 0.95]).toEqual([nx, ny, 100, true]);
		}
	});
	test('her shots come off it in sparks, she never aims at it, and nothing she does hurts it', () => {
		const all = alone(), { s, here } = all;
		place(s, 240, MID);
		expect(nearest(sim(s), f(s).player, 200)).toBeNull();
		f(s).shots.push({ x: 262, y: MID, vx: 270, vy: 0, left: 0.8, damage: 9, passed: [] } as never);
		const heard = live(all, 0.3);
		expect([heard.filter((h) => h.type === 'glances').length, f(s).shots.length, here.now.is]).toEqual([1, 0, 'rests']);
	});
	test('it isn\'t parked in front of what there is to pick up once she\'s won, wherever it was', () => {
		for (const { x, y } of ROOM.uses!.filter(({ does }) => does === 'take' || does === 'tool')) for (const dx of [-30, 0, 30]) for (const dy of [-10, 10, 40]) {
			const at = Math.min(bottom - 18, Math.max(top + 21, y + dy)), all = alone(x + dx, at), { s, here } = all;
			live(all, 0.1);
			f(s).growth = [];
			live(all, 2.5);
			const now = f(s).does.find((h) => h.part.do === 'charges')!.now as typeof here.now;
			expect([x, y, dx, dy, ROOM.uses!.some((u) => (u.does === 'take' || u.does === 'tool') && Math.abs(u.x - now.x) < 45 && u.y > now.y - 50 && u.y < now.y + 20)]).toEqual([x, y, dx, dy, false]);
		}
	});
	test('water gets as far as it and no further, parked or on its way', () => {
		for (const is of ['rests', 'goes'] as const) {
			const all = alone(), { s, here } = all;
			Object.assign(here.now, { is });
			expect([is, reaches(sim(s), { x: 240, y: MID }, 0, 120) < 60 - BODY.x + 6, reaches(sim(s), { x: 240, y: MID }, Math.PI, 120)]).toEqual([is, true, 120]);
		}
	});
	test('down the stairs and back up, it\'s where it got to, clear of her, and has to start all over again', () => {
		for (const x of [70, 300, 520]) for (const is of ['rests', 'warns', 'goes'] as const) {
			const all = alone(520, 120), { s, here } = all, nest = f(s).growth[0]!;
			Object.assign(nest, { x: 330, y: 140, asleep: false });
			live(all, 9, () => here.now.is === is);
			Object.assign(here.now, { x, y: MID });
			const { room } = f(s), was = { ...here.now, more: is === 'goes' ? here.now.far - here.now.been : 0 };
			leaveRoom(s.run, f(s));
			s.run.beyond!.away![room]!.for = 4;
			goIn(s.content, s.run, room, null);
			const now = f(s).does.find((h) => h.part.do === 'charges')!.now as typeof here.now, p = f(s).player;
			expect([now.is, now.left, f(s).growth[0]!.health]).toEqual(['rests', PART.first, 1e3]);
			s.step(STILL);
			expect([x, is, Math.hypot(now.x - p.x, now.y - p.y) > 75]).toEqual([x, is, true]);
			// She comes in at the left, and it's moved only if it was there.
			if (was.x + was.way.x * was.more > 220) expect(now.x).toBeCloseTo(was.x + was.way.x * was.more);
		}
	});
	test('it doesn\'t stop on top of a nest if there\'s floor to go on a bit further', () => {
		for (const x of [380, 400, 420, 440]) {
			const all = alone(200, MID), { s, here } = all, nest = put(s, 'nest', x, MID, { ...still, nest: true });
			place(s, 330, MID);
			over(all);
			expect([x, Math.abs(here.now.x - nest.x) >= BODY.x]).toEqual([x, true]);
		}
	});
	test('once she\'s done for everything in there, whoever\'s driving gives up, and isn\'t there to do it again when she comes back', () => {
		const all = alone(), { s, here } = all, { room } = f(s);
		live(all, 3);
		expect(here.now.quit).toBeUndefined();
		f(s).growth = [];
		live(all, 1);
		const now = () => f(s).does.find((h) => h.part.do === 'charges')!.now as typeof here.now;
		expect(now().quit).toBeGreaterThan(0.5);
		expect(now().quit).toBeLessThan(GONE);
		leaveRoom(s.run, f(s));
		goIn(s.content, s.run, room, null);
		expect(now().quit).toBe(GONE);
	});
	test('a bot that uses the room stands where it goes square over a nest', () => {
		const all = alone(520, 120), { s, here } = all, nest = put(s, 'nest', 330, 140, { ...still, nest: true });
		f(s).growth = [nest];
		place(s, 100, 190);
		const [to] = helps(sim(s));
		expect(to).toBeDefined();
		place(s, to!.x, to!.y);
		locks(all);
		expect(ahead(sim(s), PART, here.now).over).toEqual([nest]);
	});
	test('with the lights on it\'s parked, and it\'s still in the way', () => {
		const all = alone(), { s, here } = all;
		goes(all);
		f(s).growth = [];
		live(all, 6, () => here.now.is === 'rests');
		expect([here.now.is, soon(sim(s), f(s).player)]).toEqual(['rests', []]);
	});
	test('its file can\'t have it make up its mind before it starts, or put it on a stretch of line', () => {
		expect(wrong(fightContent, { ...PART, sets: PART.warns }, ROOM).join()).toContain('makes up its mind');
		expect(wrong(fightContent, PART, null).join()).toContain('needs a room');
	});
	test('it\'s in the room at Jackson Square', () => expect(Object.values(fightContent.beyond).some((b) => b.in === ID)).toBe(true));
});
