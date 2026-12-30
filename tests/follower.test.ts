import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent as c, home, lines, rails } from '../src/content/index.ts';
import { Follower, resting } from '../src/drawing/follower.ts';
import { stripe } from '../src/drawing/rooms.ts';
import { drawn } from '../src/content/map.ts';
import { STEP } from '../src/rules/fight.ts';
import { homeRooms, passagesOf, roomFor } from '../src/rules/home.ts';
import type { Shift } from '../src/rules/shift.ts';
import { f, RIVET, start, STILL } from './rules.ts';

const cat = Object.keys(c.keeps).find((id) => c.keeps[id]!.follows)!, rooms = homeRooms(c), first = roomFor(c, home.line), others = rooms.filter((id) => id !== first);

/** She walks through the arch to there, and lets go. */
function through(s: Shift, to: string): void {
	Object.assign(s.run.fight!, { arch: { to, by: Object.entries(c.rooms[to]!.leads ?? {}).find(([, l]) => l.room === s.run.fight!.room)?.[0] ?? null }, over: 'crossed', ending: 0 });
	for (let i = 0; i < 5; i++) s.step(STILL);
}
const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
const at = (id: string, more: object = {}) => start(RIVET, { lights: true, lines: LINES, home: home.station, lit: [home.station], line: c.rooms[id]!.line!, ...more }, c), lives = (id: string) => at(id, { has: [cat], won: rooms, opened: [...new Set(rooms.flatMap((r) => passagesOf(c, r)))] });
/** Each place the cat is, a frame at a time: where it's walking or sitting, and where it's drawn in its spot. */
function watch(s: Shift, seconds: number, her: (i: number) => void = () => {}): { walks: { x: number; y: number } | null; rests: boolean; frame: string }[] {
	const it = Follower.of(art, c, s.run), spot = resting(art, c, f(s));
	return Array.from({ length: Math.round(seconds / STEP) }, (_, i) => { her(i); it?.step(STEP, f(s).player); return { walks: it?.here ? { x: it.x, y: it.y } : null, rests: !!spot && (!it || it.there), frame: it?.frame ?? '' }; });
}

describe('what follows her from room to room', () => {
	test.each(rooms)('it has somewhere to settle in %s, drawn, inside the room', (id) => {
		const s = lives(id), { roams, width, top, bottom } = c.rooms[id]!;
		expect(f(s).room).toBe(id);
		for (const [i] of roams!.entries()) { const spot = resting(art, c, { room: id, roam: i })!; expect(art.things[spot.kind]).toBeDefined(); expect(spot.x > 0 && spot.x < width && spot.y > top && spot.y < bottom).toBe(true); }
		// Home when the game's opened, it's been there a while.
		expect(watch(s, 1).every((n) => n.rests && !n.walks)).toBe(true);
	});
	test.each(others)('through to %s and back, it comes in after her by the same way, and there\'s never two of it', (id) => {
		const s = lives(first), [passage] = passagesOf(c, id), one = (seen: ReturnType<typeof watch>) => expect(seen.every((n) => !(n.walks && n.rests))).toBe(true);
		for (const [to, lead] of [[passage!, null], [id, id], [passage!, null], [first, first]] as const) {
			through(s, to);
			expect(f(s).room).toBe(to);
			const seen = watch(s, 9), came = seen.find((n) => n.walks)!;
			one(seen);
			// She's in first.
			expect(seen[0]).toMatchObject({ walks: null, rests: false });
			expect(Math.hypot(came.walks!.x - f(s).came!.x, came.walks!.y - f(s).came!.y)).toBeLessThan(3);
			if (!lead) { expect(seen.at(-1)).toMatchObject({ rests: false, frame: 'whole' }); expect(Math.hypot(seen.at(-1)!.walks!.x - f(s).player.x, seen.at(-1)!.walks!.y - f(s).player.y)).toBeLessThan(30); continue; }
			expect(Object.values(c.rooms[passage!]!.leads!).find((l) => l.room === lead)).toMatchObject(f(s).came!);
			expect(seen.at(-1)).toMatchObject({ walks: null, rests: true });
		}
	});
	test('in a passage it keeps up with her, whichever way she goes', () => {
		const s = lives(first), [passage] = passagesOf(c, others[0]!);
		through(s, passage!);
		const { player: p, width } = f(s), seen = watch(s, 20, (i) => { p.x = width / 2 - Math.cos(i * STEP / 3) * (width / 2 - 30); });
		for (const [i, n] of seen.entries()) if (i > 120) expect(Math.abs(n.walks!.x - (width / 2 - Math.cos(i * STEP / 3) * (width / 2 - 30)))).toBeLessThan(90);
		expect(new Set(seen.map((n) => n.frame))).toEqual(new Set(['whole', 'walk1', 'walk2', 'walk3', 'walk4']));
	});
	test('it stays out of a room that isn\'t hers yet, and waits for her in the passage', () => {
		for (const id of others) {
			const s = at(first, { has: [cat], won: [first], opened: passagesOf(c, id) }), [passage] = passagesOf(c, id);
			through(s, passage!); through(s, id);
			expect(f(s).room).toBe(c.rooms[id]!.before);
			expect(Follower.of(art, c, s.run)).toBeNull();
			expect(f(s).things.filter((t) => t.kind.startsWith('cat-'))).toEqual([]);
			through(s, passage!);
			expect(watch(s, 1).every((n) => n.walks)).toBe(true);
			// Once it's hers, it comes in there too.
			through(s, id);
			f(s).growth = []; f(s).coming = [];
			for (let i = 0; i < 600 && f(s).room !== id; i++) s.step(STILL);
			expect(f(s).room).toBe(id);
			const seen = watch(s, 12);
			expect([seen[0], seen.at(-1)]).toMatchObject([{ walks: null, rests: false }, { walks: null, rests: true }]);
		}
	});
	test('without the cat, nobody follows her', () => {
		const s = at(first, { won: rooms, opened: passagesOf(c, others[0]!) });
		through(s, passagesOf(c, others[0]!)[0]!);
		expect(Follower.of(art, c, s.run)).toBeNull();
	});
});

describe('a plain station', () => {
	const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	test.each([...lines.keys()])('on the %s Line its band is that line\'s color, and the sign stands out from it, lit or dark', (id) => {
		const { color } = lines.get(id)!.line, map = Object.values(drawn).find((l) => l.id === id)!.colors, { band, sign } = stripe(color, map);
		expect(band[0]).toBe(map[0]);
		for (const i of [0, 1]) expect(parts(band[i]!).reduce((sum, n, j) => sum + Math.abs(n - parts(sign[i]!)[j]!), 0), `${band[i]} and ${sign[i]}`).toBeGreaterThan(40);
	});
});
