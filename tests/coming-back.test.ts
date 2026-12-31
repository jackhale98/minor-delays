import { expect, test } from 'vitest';
import type { Shift } from '../src/rules/shift.ts';
import { goIn } from '../src/rules/beyond.ts';
import { f, run, STILL } from './rules.ts';
import { ALL, arrive, hush, outAndBack } from './parts/there.ts';

// A room keeps its growth when she goes out of it, and its parts start again when she comes back. So one that brings any in by itself has to know
// it's done that already, or she'd find more there every time she'd been up the stairs.

/** Every dark room off a platform that has a part in it, so a new one's in this from the day its file is. */
const ROOMS = Object.entries(ALL.beyond).flatMap(([station, { rooms }]) => Object.keys(rooms).filter((id) => ALL.rooms[id]!.does?.length && ALL.rooms[id]!.nests).map((id) => [station, id] as const));
/** Straight out again, or long enough for whatever the room does first to be over. */
const TRIPS = 6, STAYS = [1, 5];

/** What's there after so long with her out of the way, if nothing comes that the room doesn't bring in by itself, and the most there ever was. */
function after(station: string, room: string, each: number, leaves: boolean, seed = 3): { all: string[]; most: number } {
	const s: Shift = arrive(station, ALL, { seed });
	let most = 0;
	if (f(s).room !== room) { s.run.beyond = { place: station, seconds: 0, taken: [], rooms: {} }; goIn(s.content, s.run, room, null); }
	hush(s);
	for (let i = 0; i <= TRIPS; i++) {
		if (i && leaves) outAndBack(s);
		s.run.health = s.run.full = 1e6;
		Object.assign(f(s).player, { safe: 1e6, fire: 1e6 });
		run(s, each, () => { most = Math.max(most, f(s).growth.length); return STILL; });
	}
	// She's still there, and it's still going.
	expect([f(s).room, !!f(s).nests]).toEqual([room, true]);
	return { all: f(s).growth.map((e) => e.kind), most };
}

test('there are some', () => expect(ROOMS.length).toBeGreaterThan(8));
test.each(ROOMS)('going out and coming back leaves no more growth than there\'d be if she stayed, at %s in the %s', (station, room) => {
	for (const each of STAYS) {
		const { all } = after(station, room, each, true);
		// Some kinds come three at a time and some by themselves, so how many there's room for is down to luck. It gets a few more goes at that.
		let most = 0;
		for (const seed of [3, 4, 5, 6]) if (all.length > most) most = Math.max(most, after(station, room, each, false, seed).most);
		expect(all.length, `${all.join()} after ${each} seconds at a time, where there'd never have been more than ${most}`).toBeLessThanOrEqual(most);
	}
});
