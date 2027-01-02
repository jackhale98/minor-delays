import { beaten, doors, openable, owed, passable, spot, waysFrom } from '../rules/beyond.ts';
import { underway } from '../rules/boss.ts';
import { dashes } from '../rules/fight.ts';
import { helps, offered, past, worth } from '../rules/parts.ts';
import { heads } from '../rules/parts/swings.ts';
import type { Door, Way } from '../rules/content.ts';
import type { Input, Sim } from '../rules/state.ts';
import type { Shift } from '../rules/shift.ts';
import { edge } from '../rules/surroundings.ts';
import type { Bot } from './bot.ts';

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether a bot presses what the room has for her here. One that uses what a room gives it does if that'd do any good, and one that doesn't only does if there's no other way. */
export function presses(s: Sim, uses: boolean): boolean {
	const must = helps(s).filter((h) => h.must), button = (uses || must.length > 0) && offered(s);
	return !!button && (worth(s, button.here) || (!uses && must.some((h) => h.early)));
}

/** How many steps she takes back out of a corner, and then toward the middle. */
const BACK = 45;
/** How many steps it takes her to get anywhere in a room, and then some. Any longer and she's going back and forth. */
const LONG = 900;

/** What she'd do beyond a station: go and look in every room she can get to, read and pick up what's there, and come back up. In a fight she's any other bot. */
export class Explorer {
	readonly been = new Set<string>();
	#read = false; #last = { x: 0, y: 0 }; #stuck = 0; #turn = 1; #corner = 0; #back = 0; #to = 0; #long = 0;
	/** `thorough` burns out every room before going on, as someone would who's never been here. */
	constructor(readonly bot: Bot, readonly thorough = false) {}

	/** Straight there, or over whatever gap there is in between. */
	#walk(shift: Shift, to: { x: number; y: number }): Input & { use?: boolean } {
		const { run, content } = shift, s: Sim = { run, content, fight: run.fight! }, way = heads(s, to), round = past(s, to);
		// What she wants is somewhere she can't walk to, so first it's whatever takes her there.
		if (round) return shift.near?.does === 'press' && apart(round, s.fight.player) < 16 ? { x: 0, y: 0, use: true } : this.#on(shift, round);
		if (way) return { ...way, dash: s.fight.player.dashing <= 0 && dashes(s) > 0 };
		return this.#on(shift, to);
	}
	/** Straight there, round whatever's in the way, and the other way round it if that isn't working. */
	#on(shift: Shift, to: { x: number; y: number }): Input {
		const f = shift.run.fight!, p = f.player, d = apart(to, p) || 1, blocks = (t: { x: number; y: number }) => ((t.x - p.x) * (to.x - p.x) + (t.y - p.y) * (to.y - p.y)) / (apart(t, p) || 1);
		// In a corner there are two, and it's the one most in her way that she goes round.
		const [wall] = f.things.flatMap((t) => (shift.content.things[t.kind]!.solid ? [{ ...edge(t, p), size: t.box ? 4 : t.size }] : [])).filter((t) => apart(t, p) < t.size + 14 && blocks(t) > 0).sort((a, b) => blocks(b) - blocks(a));
		let x = (to.x - p.x) / d, y = (to.y - p.y) / d;
		if (wall) { const far = apart(wall, p) || 1, wx = (wall.x - p.x) / far, wy = (wall.y - p.y) / far; [x, y] = [-wy * this.#turn + x * 0.4, wx * this.#turn + y * 0.4]; }
		if (apart(p, this.#last) > 14) { this.#last = { x: p.x, y: p.y }; this.#stuck = this.#corner = 0; } else if (++this.#stuck > 90) { this.#turn *= -1; this.#stuck = 0; if (!wall && ++this.#corner > 2) this.#back = BACK * 2; }
		if (to.x !== this.#to) { this.#to = to.x; this.#long = 0; } else if (++this.#long > LONG) { this.#long = 0; this.#back = BACK * 2; }
		// Something the room has put there has her in a corner, so it's back the way she came, and then out into the middle.
		if (this.#back-- > BACK) return { x: -x, y: -y };
		if (this.#back > 0) return { x: 0, y: Math.sign((f.top + f.bottom) / 2 - p.y) };
		const m = Math.hypot(x, y) || 1;
		return { x: x / m, y: y / m };
	}
	/** The first step of the shortest way to a room she wants. */
	#route(s: Sim, wanted: (room: string) => boolean): Way | null {
		const from = new Map<string, Way | null>([[s.fight.room, null]]);
		for (const [room, first] of from) {
			if (room !== s.fight.room && wanted(room)) return first;
			for (const [way, door] of Object.entries(waysFrom(s, room)) as [Way, Door][]) if (door.to && !from.has(door.to) && passable({ ...s, fight: { ...s.fight, room } }, door)) from.set(door.to, first ?? way);
		}
		return null;
	}
	/** What to press this step. `use` is for a door she can open, something to read or take, or the way up once she's done. */
	input(shift: Shift): Input & { use?: boolean } {
		const { run, content } = shift, f = run.fight!, p = f.player, s: Sim = { content, run, fight: f };
		this.been.add(f.room);
		if (shift.near?.does === 'press' && presses(s, this.bot.uses)) return { x: 0, y: 0, use: true };
		// On the platform of a station whose nests are in a room off it, there's whoever's on it, and then the way there.
		const down = f.kind === 'station' && !f.nests ? content.rooms[f.room]!.uses?.find((u) => u.does === 'down') : undefined;
		if (down && (f.growth.length || f.coming.length)) return this.bot.input(shift);
		if (down) return shift.near?.does === 'down' ? { x: 0, y: 0, use: true } : this.#walk(shift, { x: down.x, y: down.y + 16 });
		if (f.nests || f.coming.length || underway(f) || f.growth.some((e) => !e.asleep && apart(e, p) < 170)) return this.bot.input(shift);
		// Something's giving way, so she waits to see what.
		if (f.turning !== undefined) return { x: 0, y: 0 };
		// There's something asleep in here that wakes when somebody comes near, and then she waits for it.
		if (f.boss) return f.boss.wakes === null ? this.#walk(shift, { x: f.boss.x, y: f.bottom - 14 }) : { x: 0, y: 0 };
		if (openable(s)) return { x: 0, y: 0, use: true };
		const [sleeper] = this.thorough ? f.growth.toSorted((a, b) => apart(a, p) - apart(b, p)) : [];
		if (sleeper) return apart(sleeper, p) > 52 ? this.#walk(shift, sleeper) : { x: 0, y: 0 };
		const near = shift.near?.does, spare = content.rooms[f.room]!.uses?.find((u) => (u.does === 'read' && !this.#read) || (u.does === 'take' && f.things.some((t) => Object.values(content.keeps).some((k) => k.thing === t.kind)))) ?? content.rooms[f.room]!.uses?.find((u) => u.does === 'tool' && f.things.some((t) => Object.values(content.tools).some((k) => k.thing === t.kind)));
		if (spare && near === spare.does) { this.#read ||= near === 'read'; return { x: 0, y: 0, use: true }; }
		const shut = doors(s).find(([, d]) => d.to && !d.barred && !passable(s, d) && content.barriers[d.by!]!.door && content.barriers[d.by!]!.needs.every((n) => run.tools.includes(n)));
		// What's behind the door is still to come, so she lets it in.
		if (near === 'unbar') return { x: 0, y: 0, use: true };
		const bar = owed(s) ? content.rooms[f.room]!.uses?.find((u) => u.does === 'unbar') : undefined;
		const next = f.things.find((t) => Object.values(content.finds).some((d) => d.thing === t.kind)) ?? (run.health < run.full ? f.hearts[0] : undefined) ?? spare ?? bar ?? (shut && spot(s, shut[0]));
		if (next) return this.#walk(shift, next);
		const up = content.rooms[f.room]!.uses?.find((u) => u.does === 'up'), way = this.#route(s, (room) => !this.been.has(room)) ?? (up ? null : this.#route(s, (room) => !!content.rooms[room]!.uses?.some((u) => u.does === 'up')));
		if (!way) return shift.near?.does === 'up' ? { x: 0, y: 0, use: true } : this.#walk(shift, up ?? p);
		// A train's one to wait for beside the ramp.
		const ramp = waysFrom(s, f.room)[way]?.train ? content.rooms[f.room]!.uses!.find((u) => u.does === 'board' || u.does === 'alight') : undefined;
		if (ramp) return near === ramp.does ? { x: 0, y: 0, use: true } : this.#walk(shift, ramp);
		const at = spot(s, way), there = Math.abs(p.x - at.x) < 8;
		return this.#walk(shift, way === 'back' ? { x: at.x, y: there ? at.y - 20 : f.top + 14 } : way === 'front' ? { x: at.x, y: there ? at.y + 20 : f.bottom - 8 } : { x: way === 'left' ? -20 : f.width + 20, y: p.y });
	}
}

/** Does whatever there is to do where she's standing. */
export function press(shift: Shift): void {
	const does = shift.near?.does;
	if (does === 'open') shift.open(); else if (does === 'take') shift.take(); else if (does === 'tool') shift.takeTool(); else if (does === 'down') shift.goDown(); else if (does === 'up') shift.goUp(); else if (does === 'unbar') shift.unbar(); else if (does === 'lock') shift.lock(); else if (does === 'press') shift.press(); else if (does === 'board' || does === 'alight') shift.getOn();
}

export interface Trip { /** Seconds until the end was cleared and until she was back up, or null if that never happened. */ cleared: number | null; up: number | null; down: boolean; health: number; killed: number; rooms: { room: string; at: number; health: number }[]; hurtBy: Record<string, number> }

/** Goes down from a lit platform, sees everything there is to see and comes back up. `trains` is how often one goes over, in seconds. */
export function explore(shift: Shift, bot: Bot, { trains = 180, most = 20 * 60, thorough = false } = {}): Trip {
	const { run, content } = shift, explorer = new Explorer(bot, thorough), rooms: Trip['rooms'] = [], down = content.rooms[run.fight!.room]!.uses!.find((u) => u.does === 'down')!;
	let cleared: number | null = null, up: number | null = null;
	Object.assign(run.fight!.player, { x: down.x + 20, y: down.y + 14 });
	// If that's boarded up or anything, she has it open first.
	if (shift.near?.does === 'open') shift.open();
	shift.goDown();
	for (let step = 0; step < 60 * most && run.phase !== 'over' && up === null; step++) {
		if (run.phase === 'choose') { shift.choose(run.offers[0]!); continue; }
		const seconds = step / 60, f = run.fight!;
		if (rooms.at(-1)?.room !== f.room) rooms.push({ room: f.room, at: Math.round(seconds), health: run.health });
		if (cleared === null && beaten(content, run)) cleared = seconds;
		const { use, ...input } = explorer.input(shift);
		if (!use) { shift.step({ ...input, overhead: step % Math.round(trains * 60) === Math.round(trains * 30) }); continue; }
		if (shift.near?.does === 'up') up = seconds;
		press(shift);
	}
	return { cleared, up, down: run.phase === 'over', health: run.health, killed: run.killed, rooms, hurtBy: run.log.hurtBy };
}
