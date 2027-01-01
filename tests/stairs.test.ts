import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent, home, lines } from '../src/content/index.ts';
import { platformDoor } from '../src/rules/beyond.ts';
import { getOffAt } from '../src/play/trial.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Input } from '../src/rules/state.ts';
import { keepOut } from '../src/rules/surroundings.ts';
import { near } from './parts/there.ts';
import { f, put, RIVET, run, start, STILL } from './rules.ts';

// Every staircase: the button by the way in, walking straight in, and which way they go in the dark.

const all = [...new Set([...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id)))].filter((id) => id !== home.station);
const stairs = (s: Shift) => f(s).things.filter((t) => fightContent.things[t.kind]!.stairs);
const quiet = (s: Shift) => { Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); s.run.health = s.run.full = 1e6; return s; };
/** Off the train at a station, in the dark or once it's lit. Anything boarded up has been opened. */
const off = (at: string, lit: boolean) => { const { from } = near(at), s = start(RIVET, { ...from, lit: lit ? [...from.lit, at] : from.lit, ...(fightContent.beyond[at]?.by && { opened: [platformDoor(at)] }) }, fightContent); getOffAt(s, at); return s; };
const push = (x: number, y = 0): Input => ({ ...STILL, x, y });
/** Walks her that way until the stairs take her. */
function walk(s: Shift, input: Input, seconds = 3): boolean {
	for (let t = 0; t < seconds; t += 1 / 60) { if (s.takes(input)) return true; s.step(input); }
	return false;
}
const stand = (s: Shift, x: number, y: number) => { Object.assign(f(s).player, { x, y, vx: 0, vy: 0, safe: 1e6 }); delete f(s).player.knocked; };

const platforms = Object.entries(fightContent.beyond).filter(([, b]) => fightContent.things[b.door]!.stairs && !b.hidden);
describe.each(platforms)('the stairs off the platform at %s', (at, { box }) => {
	const there = () => quiet(off(at, true));
	// Up to the side of them. The ones that go up have a sign on a pole over the top of the way in.
	const up = !!fightContent.beyond[at]!.sign, x = box![0] - 7, ys = up ? [101, 108, 112, box![3]] : [box![1] + 14, box![1] + 40, box![3] - 8, box![3]];
	test('the button at the way in is theirs, and the tent keeps its own', () => {
		const s = there();
		for (const y of ys) { stand(s, x, y); expect(s.near?.does, `${y}`).toBe('down'); }
		const camp = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'camp')!;
		stand(s, camp.x, camp.y);
		expect(s.near?.does).toBe('camp');
	});
	test('walking straight in takes her', () => {
		for (const y of ys) {
			const s = there();
			stand(s, x - 16, y);
			expect([y, walk(s, push(1)), s.near?.does]).toEqual([y, true, 'down']);
		}
	});
	test('she comes up just clear of them', () => {
		const s = there();
		stand(s, x, ys[1]!);
		s.goDown();
		const up = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!;
		stand(s, up.x, up.y);
		// The way out is only offered once there's been nothing else to press for a moment. Any nests stay, or it'd be over, and there'd be something to choose first.
		const nests = f(s).growth.filter((e) => e.nest);
		quiet(s);
		f(s).growth = nests;
		run(s, 1.5);
		stand(s, up.x, up.y);
		s.goUp();
		const { x: at, y } = f(s).player, free = { x: at, y };
		keepOut({ content: fightContent, run: s.run, fight: f(s) }, free, 4);
		expect([free, s.near?.does]).toEqual([{ x: at, y }, 'down']);
	});
	test('not with a stick that was already held, and not along the front of the platform', () => {
		const s = there();
		stand(s, x, ys[1]!);
		expect(walk(s, push(1))).toBe(false);
		walk(s, STILL, 0.1);
		stand(s, x, ys[1]!);
		expect(walk(s, push(1))).toBe(true);
		stand(s, x - 60, f(s).bottom - 6);
		walk(s, STILL, 0.1);
		expect(walk(s, push(1), 1)).toBe(false);
	});
});

test('walking straight into the stairs up to the buses takes her up', () => {
	const at = 'place-wondl', { from } = near(at), s = start(RIVET, { ...from, lit: [...from.lit, at], lights: true, buses: [[]] }, fightContent);
	getOffAt(s, at);
	quiet(s);
	const up = stairs(s).find((t) => t.kind === 'street-stairs')!, sign = f(s).things.find((t) => t.kind === 'street-stairs-sign')!;
	// The way in is under the sign, which she walks in front of.
	for (const y of [sign.box![3] + 6, up.box![3] - 4]) {
		walk(s, STILL, 0.1);
		stand(s, up.box![2] + 50, y);
		expect([y, walk(s, push(-1)), s.near?.does]).toEqual([y, true, 'bus']);
	}
});

test('nothing else claims the floor in front of the stairs at home', () => {
	const s = start(RIVET, { lights: true }, fightContent), found = f(s).things.filter((t) => ['break-stairs', 'shut-passage', 'open-passage'].includes(t.kind));
	expect(f(s).kind).toBe('home');
	expect(found.length).toBe(2);
	for (const { kind, box } of found) {
		const [left, , right] = box!, x = left > 0 ? left - 20 : right + 4;
		for (let y = 116; y <= 160; y += 4) for (let dx = 0; dx <= 16; dx += 4) { stand(s, x + dx, y); expect(s.near?.does, `${kind} ${x + dx}, ${y}`).toBeUndefined(); }
	}
});

test('nowhere she can get to is behind the sign by the stairs up to the buses', () => {
	const at = 'place-wondl', { from } = near(at), s = quiet(start(RIVET, { ...from, lit: [...from.lit, at], lights: true, buses: [[]] }, fightContent));
	getOffAt(s, at);
	quiet(s);
	const [left, , right, foot] = f(s).things.find((t) => t.kind === 'street-stairs-sign')!.box!;
	// From all along the platform beside it, straight and on the slant, then up and along against the back.
	for (let from = f(s).top + 4; from < f(s).bottom; from += 4) for (const way of [push(-1), push(-1, -1), push(-1, 1)]) {
		stand(s, right + 60, from);
		walk(s, STILL, 0.1);
		for (const then of [way, push(0, -1), push(-1), push(0, 1), push(1), push(0, -1)]) for (let t = 0; t < 50; t++) {
			quiet(s);
			s.step(then);
			const p = f(s).player;
			if (p.x > left && p.x < right && p.y < foot) expect.fail(`from ${from} she got to ${p.x}, ${p.y}`);
		}
	}
});

// The stairs up from a platform stand on it, so there's no getting behind them.
const upward = platforms.filter(([, b]) => b.sign);
test('the stairs up are the ones with a sign', () => expect(upward.map(([, b]) => b.door).sort()).toEqual(platforms.flatMap(([, b]) => (/stairs-up|entrance/.test(b.door) ? [b.door] : [])).sort()));
test.each(upward)('%s: nowhere she can get to is behind the stairs or their sign', (at, { sign }) => {
	for (const lit of [false, true]) {
		const s = quiet(off(at, lit)), { x, y } = stairs(s).find((t) => t.kind === fightContent.beyond[at]!.door)!;
		// Every way there is into that end of the platform: straight and on the slant, from all down one side of it.
		for (let from = f(s).top + 4; from < f(s).bottom; from += 4) for (const way of [push(1), push(1, -1), push(1, 1)]) {
			stand(s, x - 60, from);
			walk(s, STILL, 0.1);
			for (const then of [way, push(0, -1), push(1), push(0, 1), push(-1), push(0, -1)]) for (let t = 0; t < 50; t++) {
				quiet(s);
				s.step(then);
				const p = f(s).player;
				// The picture is from 27 to the left of where it stands, and it's in front of whoever's higher up the screen than that.
				const [left, , right, foot] = sign!.box;
				if (p.x > x - 27 && p.y < y || p.x > left && p.x < right && p.y < foot) expect.fail(`${lit ? 'lit' : 'dark'}: from ${from} she got to ${p.x}, ${p.y}`);
			}
		}
	}
});

const rooms = Object.entries(fightContent.rooms).filter(([, r]) => r.kind === 'beyond' && r.uses?.some((u) => u.does === 'up') && r.things.some((t) => t.thing && fightContent.things[t.thing]!.stairs && t.box));
describe('the rooms', () => test('with stairs are the seventeen, the brook and Maverick\'s loop', () => expect(rooms.length).toBe(19)));
test.each(rooms)('%s: the way back up is offered all the way across the open end of the stairs', (id, room) => {
	const at = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.in === id)!, box = room.things.find((t) => t.thing && fightContent.things[t.thing]!.stairs)!.box!;
	// Which way from the stairs the open end is.
	const out = room.uses!.find((u) => u.does === 'up')!.x < box[0] ? -1 : 1, end = out < 0 ? box[0] : box[2];
	const s = quiet(off(at, !fightContent.beyond[at]!.lights)), down = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
	stand(s, down.x - 32, down.y + 10);
	s.goDown();
	expect(f(s).room).toBe(id);
	// Nothing about but one nest asleep a long way off, so the room isn't won.
	quiet(s);
	put(s, 'nest', out > 0 ? f(s).width - 30 : 30, f(s).top + 20, { nest: true, asleep: true });
	for (let y = Math.max(box[1], f(s).top); y <= Math.min(box[3], f(s).bottom - 2); y += 2) {
		stand(s, end + out * 22, y);
		run(s, 1, push(-out));
		expect([y, (f(s).player.x - end) * out <= 14, s.near?.does]).toEqual([y, true, 'up']);
	}
	Object.assign(f(s).player, room.start);
	expect(s.near?.does).not.toBe('up');
});

describe('in the dark', () => {
	const shape = (s: Shift) => f(s).things.filter((t) => fightContent.things[t.kind]!.stairs || t.kind.startsWith('stairs-sign')).map(({ kind, x, y, box }) => ({ kind, x, y, box }));
	test.each(all)('%s has the stairs it has with the lights on', (at) => {
		const lit = shape(off(at, true)), dark = off(at, false);
		expect(shape(dark)).toEqual(lit);
		for (const t of stairs(dark)) expect(art.things[t.kind]!.frames.grown, `${t.kind} shut`).toBeTruthy();
		for (const e of dark.run.fight!.growth) for (const { box } of stairs(dark)) if (box) expect(e.x > box[0] && e.x < box[2] && e.y < box[3], `${e.kind} at ${e.x}, ${e.y}`).toBe(false);
	});
});
