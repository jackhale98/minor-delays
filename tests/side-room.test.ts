import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { art } from '../src/art/index.ts';
import { fightContent as c, home, lines, rails, REAL } from '../src/content/index.ts';
import { Follower, resting } from '../src/drawing/follower.ts';
import type { Room, Way } from '../src/rules/content.ts';
import { homeRooms, offOf, passagesOf, roomFor } from '../src/rules/home.ts';
import { STEP } from '../src/rules/fight.ts';
import { f, run, start, STILL } from './rules.ts';

// A room off one at home: nothing to open, no platform of its own, and the same trains while she's in it.

const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), FIRST = roomFor(c, home.line);
const SIDES = Object.keys(c.rooms).filter((id) => offOf(c, id));
const at = (line: string, more: object = {}) => start(undefined, { lights: true, lines: LINES, line, home: home.station, lit: [home.station], ...more });
const cat = Object.keys(c.keeps).find((id) => c.keeps[id]!.follows)!;
/** Which way she'd be walking. */
const along = (way: Way) => (way === 'left' ? { x: -1, y: 0 } : way === 'right' ? { x: 1, y: 0 } : { x: 0, y: -1 }), back = (way: Way): Way => (way === 'left' ? 'right' : 'left');

test('there\'s one at home', () => expect(SIDES.length).toBeGreaterThan(0));

for (const id of SIDES) {
	const room = c.rooms[id]!, [[end, lead]] = Object.entries(room.leads!) as [[Way, NonNullable<Room['leads']>[Way] & object]], from = c.rooms[lead.room]!, won = [FIRST, lead.room];
	/** Beside the bottom step, this far off it and this far down the platform from it. */
	const foot = (more = {}, off = 30, down = 0) => { const s = at(from.line!, { won, ...more }); Object.assign(f(s).player, { x: lead.x - along(lead.way ?? 'back').x * off, y: lead.y + down }); return s; };
	const up = (more = {}) => { const s = foot(more); run(s, 3, along(lead.way!)); expect(f(s).room).toBe(id); return s; };
	describe(id, () => {
		test('it\'s open from the first night, and not while the growth has the place', () => {
			expect(f(up({ built: [], has: [] })).kind).toBe('passage');
			const s = start(undefined, { lights: undefined, lines: LINES, line: from.line, home: home.station, lit: [], won: undefined, built: [] });
			if (f(s).room !== from.before) return;
			Object.assign(f(s), { growth: [], coming: [], nests: 0, nextWave: 1e6 });
			Object.assign(f(s).player, { x: lead.x - along(lead.way!).x * 12, y: lead.y });
			run(s, 2, along(lead.way!));
			expect(f(s).room).toBe(from.before);
		});
		test('she goes up from beside the bottom step, and a stick she\'s still holding takes her on in', () => {
			for (const down of [-16, -8, 0, 8, 16, 24, 32, 40, 48]) { const s = foot({}, 30, down); run(s, 1.5 + (lead.takes ?? 0), along(lead.way!)); expect(f(s).room, `${down}`).toBe(id); }
			// Nor does it take a steady thumb.
			for (const y of [-0.4, -0.2, 0.2]) { const s = foot({}, 60, 18 - y * 60); run(s, 2 + (lead.takes ?? 0), { x: along(lead.way!).x * Math.sqrt(1 - y * y), y }); expect(f(s).room, `${y}`).toBe(id); }
			const s = up(), was = f(s).player.x;
			run(s, 1, along(lead.way!));
			expect(f(s).room).toBe(id);
			expect((f(s).player.x - was) * along(lead.way!).x).toBeGreaterThan(20);
		});
		test('around the front of them it\'s the platform, all the way to the end', () => {
			for (const y of [lead.y + 53, (lead.y + 53 + from.bottom) / 2, from.bottom - 6]) {
				const s = foot(); f(s).player.y = y;
				for (let i = 0; i < 60 * 4 && f(s).room === lead.room; i++) s.step({ ...STILL, ...along(lead.way!) });
				expect(f(s).room, `${y}`).toBe(lead.room);
				expect(Math.abs(f(s).player.x - lead.x)).toBeGreaterThan(40);
			}
			// From right by them, heading down as much as along is going round.
			const round = foot({}, 14, 10); run(round, 0.5, { x: along(lead.way!).x * 0.8, y: 0.6 }); run(round, 1, along(lead.way!)); expect(f(round).room).toBe(lead.room);
			// Pushing up and along against the side of them is still going up them.
			const slid = foot({}, -20, 14); run(slid, 1 + (lead.takes ?? 0), { x: along(lead.way!).x * 0.8, y: -0.6 }); expect(f(slid).room).toBe(id);
			// Straight up the platform beside them isn't up them either.
			const s = foot({}, 6, 30); run(s, 2, { x: 0, y: -1 }); expect(f(s).room).toBe(lead.room);
		});
		test('and back down she\'s where she went up, and still going if she still holds the stick', () => {
			const s = up();
			run(s, 0.1);
			Object.assign(f(s).player, { x: lead.at!.x + (end === 'left' ? 30 : -30), y: lead.at!.y });
			run(s, 0.8, along(end));
			expect([f(s).room, s.run.at.line, s.run.end, s.run.stops]).toEqual([lead.room, from.line, null, 0]);
			const { x, y } = f(s).player;
			expect(Math.abs(y - lead.y)).toBeLessThan(6);
			run(s, 1, along(end));
			expect([f(s).room, (f(s).player.x - x) * along(back(lead.way!)).x > 20]).toEqual([lead.room, true]);
		});
		test('from anywhere in it she can walk to the way out', () => {
			for (const x of [20, room.width / 2, room.width - 20]) for (const y of [room.top + 4, (room.top + room.bottom) / 2, room.bottom - 4]) {
				const s = up({ has: Object.keys(c.keeps) }), p = f(s).player;
				Object.assign(p, { x, y }); run(s, 0.1);
				// Down to the front, along it, and up beside the top step.
				const by = lead.at!.x + (end === 'left' ? 16 : -16);
				const go = (x: () => number, y: () => number, done: () => boolean) => { for (let i = 0; i < 60 * 8 && f(s).room === id && !done(); i++) s.step({ ...STILL, x: x(), y: y() }); }, q = () => f(s).player;
				go(() => 0, () => 1, () => q().y > room.bottom - 6);
				go(() => Math.sign(by - q().x), () => 0, () => Math.abs(by - q().x) < 4);
				go(() => 0, () => -1, () => q().y < lead.at!.y + 6);
				go(() => along(end).x, () => 0, () => false);
				run(s, 0.1);
				expect(f(s).room, `${x}, ${y}`).toBe(lead.room);
			}
		});
		test('nothing grows in there, and nothing pays', () => {
			const s = up(); run(s, 120, (t) => ({ x: Math.sin(t), y: 0, special: true, bait: true }));
			expect(f(s)).toMatchObject({ growth: [], coming: [], shots: [], bait: null });
			expect(s.run).toMatchObject({ phase: 'fight', paid: 0, health: s.run.full });
		});
		test('what follows her comes up after her and settles, comes down after her and settles, and there\'s only ever one of it', () => {
			for (const has of [[cat], Object.keys(c.keeps)]) for (let seed = 1; seed < 6; seed++) {
				const s = up({ has, seed }), watch = (seconds: number) => { const it = Follower.of(art, c, s.run), spot = resting(art, c, f(s)); expect(spot).not.toBeNull(); return Array.from({ length: seconds / STEP }, () => { it!.step(STEP, f(s).player); return { walks: it!.here, rests: it!.there }; }); };
				for (const to of [id, lead.room]) {
					if (to === lead.room) { Object.assign(f(s).player, { x: lead.at!.x + (end === 'left' ? 12 : -12), y: lead.at!.y }); run(s, 0.5, along(end)); run(s, 0.1); }
					expect(f(s).room).toBe(to);
					const seen = watch(14);
					expect(seen.every((n) => !(n.walks && n.rests))).toBe(true);
					expect([seen[0], seen.at(-1)]).toEqual([{ walks: false, rests: false }, { walks: false, rests: true }]);
					// What it looks like in its spot is in the room once at the most.
					expect(f(s).things.filter((t) => t.kind.startsWith('cat-')).length).toBeLessThanOrEqual(1);
				}
			}
		});
	});
}

describe('the checks', () => {
	const [id] = SIDES as [string], broken = (change: (r: Room) => void) => { const rooms = structuredClone(c.rooms); change(rooms[id]!); return checkFight({ ...c, rooms }, REAL).join('\n'); }, lead = (r: Room) => Object.values(r.leads!)[0]!;
	test('as it is, it\'s fine', () => expect(broken(() => {})).toBe(''));
	test('its stairs have to be where the stairs are', () => { expect(broken((r) => { lead(r).x -= 40; })).toContain('nothing there with that edge'); expect(broken((r) => { delete lead(r).way; })).toContain('only stairs have an "at"'); });
	test('it\'s open or it needs something, and not both', () => expect(broken((r) => { r.needs = [Object.keys(c.tools)[0]!]; })).toContain('there\'s nothing it "needs"'));
	test('only a passage is', () => expect(checkFight({ ...c, rooms: { ...c.rooms, station: { ...c.rooms.station!, open: true } } }, REAL).join()).toContain('is "open" all along'));
	test('stairs that go up to a bus too are stairs to a room with a name', () => {
		for (const change of [(r: Record<string, Room>) => { delete r[id]!.name; }, (r: Record<string, Room>) => { for (const room of Object.values(r)) for (const u of room.uses ?? []) if (u.shares) u.shares = 'station'; }]) { const rooms = structuredClone(c.rooms); change(rooms); expect(checkFight({ ...c, rooms }, REAL).join()).toContain('"shares" the stairs'); }
	});
	test('a home room has one it can be in, and the first room does', () => expect(passagesOf(c, homeRooms(c)[0]!)).toContain(id));
});
