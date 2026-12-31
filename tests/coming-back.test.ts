import { expect, test } from 'vitest';
import type { Shift } from '../src/rules/shift.ts';
import { goIn } from '../src/rules/beyond.ts';
import { crowd } from '../src/rules/growth.ts';
import { f, run, STILL } from './rules.ts';
import { ALL, arrive, hush, outAndBack } from './parts/there.ts';

// A room keeps its growth when she goes out of it, and its parts start again when she comes back. So one that brings any in by itself has to know
// it's done that already, or she'd find more there every time she'd been up the stairs.

/** Every dark room off a platform that has a part in it, so a new one's in this from the day its file is. */
const ROOMS = Object.entries(ALL.beyond).flatMap(([station, { rooms }]) => Object.keys(rooms).filter((id) => ALL.rooms[id]!.does?.length && ALL.rooms[id]!.nests).map((id) => [station, id] as const));
/** Straight out again, or long enough for whatever the room does first to be over. */
const TRIPS = 6, STAYS = [1, 5];
/** Another gets in for as long as a room isn't full, so which one's last can make this much difference. One more for every trip would be a lot more than that. */
const ONE = 1;

/** What's there after so long with her out of the way, if nothing comes that the room doesn't bring in by itself, how full that makes the room, and the fullest it ever was. Small ones don't count as whole ones, or it'd go by which kinds happened to turn up. */
function after(station: string, room: string, each: number, leaves: boolean): { all: string[]; full: number; most: number } {
	const full = (s: Shift) => crowd({ content: s.content, run: s.run, fight: f(s) }, f(s).growth);
	const s: Shift = arrive(station);
	let most = 0;
	if (f(s).room !== room) { s.run.beyond = { place: station, seconds: 0, taken: [], rooms: {} }; goIn(s.content, s.run, room, null); }
	hush(s);
	for (let i = 0; i <= TRIPS; i++) {
		if (i && leaves) outAndBack(s);
		s.run.health = s.run.full = 1e6;
		Object.assign(f(s).player, { safe: 1e6, fire: 1e6 });
		run(s, each, () => { most = Math.max(most, full(s)); return STILL; });
	}
	// She's still there, and it's still going.
	expect([f(s).room, !!f(s).nests]).toEqual([room, true]);
	return { all: f(s).growth.map((e) => e.kind), full: full(s), most };
}

test('there are some', () => expect(ROOMS.length).toBeGreaterThan(8));
test.each(ROOMS)('going out and coming back leaves no more growth than there\'d be if she stayed, at %s in the %s', (station, room) => {
	for (const each of STAYS) {
		const { most } = after(station, room, each, false), { all, full } = after(station, room, each, true);
		expect(full, `${all.join()} after ${each} seconds at a time, where it'd never have been fuller than ${most}`).toBeLessThan(most + ONE);
	}
});
