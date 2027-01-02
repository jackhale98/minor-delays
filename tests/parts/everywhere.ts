import { describe, expect, test } from 'vitest';
import { Bot } from '../../src/bots/bot.ts';
import { explore } from '../../src/bots/explorer.ts';
import { fightContent, home, lines, rails, REAL } from '../../src/content/index.ts';
import { checkFight } from '../../src/content/fight.ts';
import { fits, roomsIn, stage } from '../../src/play/look.ts';
import { rough } from '../../src/play/trial.ts';
import type { FightContent, Room } from '../../src/rules/content.ts';
import { atPlatform, SPEED, STEP } from '../../src/rules/fight.ts';
import { beats, begin, covers, type Part, rides, soon, wrong } from '../../src/rules/parts.ts';
import type { Doing, Passing } from '../../src/rules/parts/passes.ts';
import { Shift } from '../../src/rules/shift.ts';
import type { Input } from '../../src/rules/state.ts';
import { stand } from '../../src/rules/track.ts';
import { empty, f } from '../rules.ts';

/** A car with nothing in it, that does these of its own accord. */
export const car = (...parts: Part[]) => { const s = empty(); f(s).does = begin(parts); f(s).growth = []; return s; };
/** The train that's going by, or about to. */
export const train = (s: Shift) => f(s).does.find((h): h is Doing & { now: Passing } => h.part.do === 'passes' && !!h.now);

const every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), /** One that something big is holding is left to boss.test.ts, and the one where the room does everything for it to shops.test.ts. */ rooms = roomsIn(fightContent, lines, home.station).flatMap((k) => k.rooms.map((r) => r.id)).filter((id) => !fightContent.rooms[id]!.boss && !fightContent.rooms[id]!.does?.some((p) => p.do === 'shops'));
const from = { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: every, lit: [home.station], tools: Object.keys(fightContent.tools) };
/** A box of the floor in this room where nothing's wrong with a part that needs one, starting with the biggest. */
export function fitted<P extends Part>(room: Room, make: (left: number, top: number, right: number, bottom: number) => P): P {
	const { width, top, bottom } = room;
	for (let high = bottom - top - 20; high >= 14; high -= 4) for (let y = top + 10; y + high <= bottom - 10; y += 4) for (const wide of [width - 90, width * 0.6, width * 0.3, 44]) for (let x = 45; x + wide <= width - 45; x += 20) { const part = make(x, y, x + wide, y + high); if (!wrong(fightContent, part, room).length) return part; }
	throw new Error(`There's nowhere for it in ${JSON.stringify(room)}`);
}
/** Pacing back and forth, so she's neither standing still nor getting anywhere. */
const paces = (t: number): Input => ({ x: Math.sin(t * 4), y: 0 });

/** What has to be true of any part, in every room there is. Each part's tests ask this of theirs, as `part` has it for a room, with whatever `more` the room needs for it, and whoever it `brings` in, which is asked every step because a boss clears the room on its way in. */
export function everywhere(part: (room: Room) => Part, more: (room: Room) => Partial<Room> = () => ({}), brings: (s: Shift, room: Room) => void = () => {}): void {
	/** The game with it in these rooms. */
	const having = (...ids: string[]): FightContent => ({ ...rough(fightContent), rooms: { ...fightContent.rooms, ...Object.fromEntries(ids.map((id) => [id, { ...fightContent.rooms[id]!, ...more(fightContent.rooms[id]!), does: [part(fightContent.rooms[id]!)] }])) } });
	const go = (room: string, content = having(room)) => { const s = stage(content, from, { line: home.line, station: home.station }, fits(content, lines, home.station, { room, at: '', hour: '', weapon: '', growth: '' })); s.run.health = s.run.full = 1e3; return s; };
	/** Whoever's in there, for some seconds or until it's over. She paces where there's nothing to fight. */
	const live = (s: Shift, seconds: number, each: (t: number) => void = () => {}, bot = new Bot(5)) => { const fight = f(s); for (let t = 0; t < seconds && s.run.fight === fight && !fight.over; t += STEP) { brings(s, fightContent.rooms[fight.room]!); s.step(atPlatform(fight) ? paces(t) : bot.input(s)); each(t); } };

	describe('in every room there is', () => {
		/** Whoever only comes with what the room did before isn't anywhere now, and nor is what was put in one half of a pair of rooms. What the room ran itself is only a thing that's in the way now. That's all right. */
		const ran = (room: string, why: string) => fightContent.rooms[room]!.does?.some((p) => 'thing' in p && why.endsWith(`its ${p.thing} is too close to the edge of the platform.`));
		test('its file can say so', () => { for (const room of rooms) expect(checkFight(having(room), REAL).filter((why) => !/never found anywhere|gone when the lights come on|where the way in is once|have the same walls|lives up in a glass roof|there in the dark too/.test(why) && !ran(room, why)), room).toEqual([]); });
		test('it comes and goes or never stops, she\'s never held, and there\'s always somewhere safe to stand that she can get to in time', () => {
			for (const room of rooms) {
				const s = go(room), { does: [here], player: p, width, top, bottom } = f(s), seen = new Set<string>();
				let held = 0, longest = 0, coming = false;
				const all = beats(here!) ? 3 : 1, each = (t: number) => {
					seen.add(!here!.now ? 'over' : beats(here!) && here!.left > 0 ? 'told' : 'on');
					held = p.thrown > 0 ? held + STEP : 0;
					longest = Math.max(longest, held);
					if (!here!.now) return;
					const spots = Array.from({ length: Math.floor(width / 24) }, (_, i) => 12 + i * 24).flatMap((x) => [0.1, 0.35, 0.6, 0.85].map((y) => ({ x, y: top + (bottom - top) * y }))), sim = { content: s.content, run: s.run, fight: f(s) }, due = (at: { x: number; y: number }) => Math.min(Infinity, ...soon(sim, at).flatMap(({ left, still }) => (still ? [] : [left])));
					// Where there's something to hold over her head, she has to be able to get it and have it up in the time she's told, from anywhere. Once she's been told, it's up to her.
					const was = coming, all = spots.filter((at) => due(at) < Infinity);
					coming = all.length > 0;
					if (covers(sim, here!) < Infinity) { if (coming && !was) for (const at of all) expect(due(at) > covers(sim, here!, at) || spots.some((o) => due(o) === Infinity && Math.hypot(o.x - at.x, o.y - at.y) / SPEED.walk + 1 < due(at)), `${room} at ${t.toFixed(1)} s, from ${at.x}, ${at.y.toFixed(0)}`).toBe(true); return; }
					if (Math.round(t / STEP) % 15) return;
					expect([p, ...spots].some((at) => { const walk = Math.hypot(at.x - p.x, at.y - p.y) / SPEED.walk; return soon(sim, at).every(({ left, still }) => still || left > walk + 1); }), `${room} at ${t.toFixed(1)} s`).toBe(true);
				};
				live(s, 8, each);
				// Some take longer to come round.
				if (seen.size < all) live(s, 4, each);
				expect([room, [...seen].sort()]).toEqual([room, beats(here!) ? ['on', 'over', 'told'] : ['on']]);
				expect(longest, room).toBeLessThan(1);
				expect([p.x, p.y, s.run.health, ...f(s).growth.flatMap((e) => [e.x, e.y, e.health])].every(Number.isFinite), room).toBe(true);
			}
		});
		test('it goes on from where it was in a save', () => {
			for (const room of rooms) {
				const s = go(room);
				let at = 0;
				// One run, stopped at each of these. What was saved there goes on just as it does.
				for (const to of [1.4, 2.4, 6]) {
					live(s, to - at);
					const again = new Shift(s.content, JSON.parse(JSON.stringify(s.run)));
					for (const one of [s, again]) live(one, 1);
					// What's in it, whichever order it was written down in.
					const [here, there] = [s, again].map(({ run }) => JSON.parse(JSON.stringify(run)));
					expect(there, `${room} after ${to} s`).toEqual(here);
					at = to + 1;
				}
			}
		});
		test('she can always get to the end', () => {
			for (const room of rooms) {
				const s = go(room), fight = f(s), { kind } = fight, ride = rides(fight), { doors = [], uses = [] } = fightContent.rooms[room]!, lights = uses.find((u) => u.does === 'lights');
				if (kind === 'beyond') continue;
				// Its nests are in a room off it, so all she has to do is get to that.
				const way = uses.find((u) => u.does === 'down');
				if (kind === 'station' && way && !fight.nests) { Object.assign(fight, { growth: [], coming: [] }); for (let t = 0; t < 30 && s.near?.does !== 'down'; t += STEP) { const { x, y } = fight.player, d = Math.hypot(way.x - x, way.y + 14 - y) || 1; s.step({ x: (way.x - x) / d, y: (way.y + 14 - y) / d }); } expect(s.near?.does, room).toBe('down'); continue; }
				if (ride) Object.assign(fight, { length: 20, left: 20 });
				if (atPlatform(fight)) Object.assign(fight.player, { x: doors[0], y: fight.top + 20 });
				// The way out of one up some stairs is beside the top step.
				const top = Object.entries(fightContent.rooms[room]!.leads ?? {}).find(([way, l]) => way === 'left' && l.at)?.[1].at;
				if (top) Object.assign(fight.player, { x: top.x + 20, y: top.y });
				let t = 0;
				for (; t < 60 && !fight.over; t += STEP) {
					Object.assign(fight, { growth: [], coming: [] });
					// The first time she's home there's a switch to throw.
					if (kind === 'station' && lights) { Object.assign(fight.player, { x: lights.x, y: lights.y }); s.throwSwitch(); }
					s.step(ride || kind === 'station' ? paces(t) : kind === 'tunnel' ? { x: s.run.direction ? 1 : -1, y: 0 } : kind === 'passage' ? { x: fightContent.rooms[room]!.leads!.left ? -1 : 1, y: 0 } : { x: 0, y: -1, doors: 2 });
				}
				expect([room, fight.over !== null, fight.over === 'down']).toEqual([room, true, false]);
				if (ride) expect(t, room).toBeLessThan(25);
			}
			// Below a station that's all the way round it and back up. A bot that a train throws off its feet every three seconds takes its time over four nests.
			for (const [place, { rooms: its, by, hidden }] of Object.entries(fightContent.beyond)) {
				// Nobody can get to one yet that's being tried out.
				if (hidden) continue;
				const content = structuredClone(having(...Object.keys(its))), line = Object.keys(every).find((id) => every[id]!.stations.includes(place))!, s = Shift.start(content, { ...from, line: home.line, home: home.station, lit: [home.station, place] });
				// A bot isn't quick enough for a race between switches with anything else going on, so stopping one ride once is enough here.
				for (const e of Object.values(content.enemies)) if (e.behavior.do === 'boss' && e.behavior.powered) { e.behavior.stages.length = 1; e.health = 10; }
				// Nests that get tougher by the minute are there to be beaten by the room's own trick, and that's gone.
				if (by) for (const id of Object.keys(its)) if (content.rooms[id]!.nests) content.rooms[id]!.nests!.perMinute = 4;
				Object.assign(s.run, { at: stand(s.run.lines, line, place), phase: 'fork' });
				s.getOff();
				s.run.health = s.run.full = 1e3;
				expect([place, explore(s, new Bot(3), { most: 600 }).up !== null]).toEqual([place, true]);
			}
		});
	});
}
