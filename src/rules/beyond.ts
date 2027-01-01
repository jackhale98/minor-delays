import { apartFrom, bossIn, bossMark, bossOf, keepOff, leaves, loom, remains, settle, slain, stir, worth } from './boss.ts';
import type { Barrier, Beyond, Door, FightContent, Room, Spot, Way } from './content.ts';
import { enter } from './fight.ts';
import { cargo, type Found, look } from './finds.ts';
import { bring, nest, nestsIn, spawn, mix, wave } from './growth.ts';
import { apart, clamp, say, STAYS, wake } from './hits.ts';
import { enough, OTHER } from './layout.ts';
import { goOn, keepsOn } from './parts.ts';
import { letDown, locks, rush, rushed } from './parts/locks.ts';
import { between, pick, random } from './random.ts';
import type { Fight, Input, Opening, Player, Run, Sim } from './state.ts';
import { beside, keepOut, place, RISES, stillBroken, WALL } from './surroundings.ts';

// Going into a place off a station and walking about in it. The place is a file, in content/beyond/. What's in the way is in
// content/barriers/, and what gets by it in content/tools/.

/** How near the middle of a doorway counts as in it, and how far through it she has to go. */
const DOOR = { half: 13, deep: 10 };
/** How near something she has to be to pick it up, how near a door to open it, and how near the side of some stairs that are shut. */
const REACH = { find: 13, door: 30, side: 9 };
/** How near a way out growth has to be to be in it, and how long she has to push to get through, in seconds. */
const GROWN = { near: 44, takes: 0.9 };
/** Nothing sleeps this close to where she comes in. */
const CLEAR = 96;
/** How long the ground shakes before a place turns, in seconds. */
const SHAKES = 1.3;

/** The place off a station, if the game has one there. */
export function beyondAt({ beyond }: Pick<FightContent, 'beyond'>, station: string): Beyond | undefined { const place = beyond[station]; return place && !place.hidden ? place : undefined; }
/** Whether what there is to read and take home at a station is in the place below it, and not on the platform. With something in the way of that place it's on the platform, unless one of the rooms has a spot for it. */
export const downThere = (rooms: FightContent['rooms'], place: Beyond | undefined): boolean => !!place && (!place.by || Object.keys(place.rooms).some((id) => rooms[id]?.uses?.some((u) => u.does === 'read' || u.does === 'take')));
/** What the door on a platform is called in a save, if something's in the way of it. */
export const platformDoor = (station: string): string => `${station}/in`;
/** What's still in the way of the place off a station, out on its platform, or nothing once she's had it open. */
export function shutOut(content: FightContent, run: Run, station = run.at.station): Barrier | undefined { const by = beyondAt(content, station)?.by; return by && !run.opened.includes(platformDoor(station)) ? content.barriers[by] : undefined; }
/** Where that is on the platform she's on. */
const outside = ({ content, fight }: Sim) => content.rooms[fight.room]!.uses?.find((u) => u.does === 'down');
/** Whether she's right up against it. Stairs are so long that it's their sides that count, and not the middle of them. */
const against = ({ fight }: Sim, at: { x: number; y: number }): boolean => { const t = fight.things.find((o) => o.box && o.x === at.x && o.y === at.y); return t ? beside(t, fight.player, REACH.side) : apart(at, fight.player) <= REACH.door; };
/** She's pushing at it, and hasn't got what opens it. */
export function knocks(s: Sim, input: Input, dt: number): void {
	const { fight, run, content } = s, p = fight.player, b = shutOut(content, run), at = b && outside(s);
	if (fight.told > 0) { fight.told -= dt; return; }
	if (!at || fight.over || enough(b, run.tools) || !against(s, at) || (at.x - p.x) * input.x + (at.y - p.y) * input.y <= 0) return;
	fight.told = 2.5;
	say(s, { type: 'shut', barrier: beyondAt(content, run.at.station)!.by!, x: at.x, y: at.y });
}
/** Whether the lights are on in this room, if it's the one that keeps the station dark. */
const lightsIn = (content: FightContent, run: Run, room: string): Fight['lights'] => { const place = placeOf({ content, run }); return !place?.lights || place.in !== room ? null : run.lit.includes(run.at.station) ? 'on' : 'off'; };
/** The place she's in. */
export const placeOf = ({ content, run }: Pick<Sim, 'content' | 'run'>): Beyond | undefined => (run.beyond ? content.beyond[run.beyond.place] : undefined);
/** Whether the tool that was in a place is hers, and so it has turned. While it's still happening, it hasn't. */
export const turned = ({ content, run }: Pick<Sim, 'content' | 'run'>): boolean => !!placeOf({ content, run })?.turns && run.fight?.turning === undefined && Object.entries(content.tools).some(([id, { from }]) => from === run.beyond!.place && run.tools.includes(id));
/** The ways out of one of its rooms, as things are. */
export const waysFrom = (s: Pick<Sim, 'content' | 'run'>, room: string): Partial<Record<Way, Door>> => {
	const place = placeOf(s), all = (turned(s) ? place!.turns!.rooms[room] : undefined) ?? place?.rooms[room] ?? {};
	return Object.values(all).some((d) => d.won) && !beaten(s.content, s.run) ? Object.fromEntries(Object.entries(all).filter(([, d]) => !d.won)) : all;
};
export const waysOut = (s: Sim): [Way, Door][] => Object.entries(waysFrom(s, s.fight.room)) as [Way, Door][];
/** Whether there are no nests anywhere in a place, only whatever's holding it. */
export const nestless = ({ beyond, rooms }: Pick<FightContent, 'beyond' | 'rooms'>, place: string): boolean => Object.keys(beyond[place]!.rooms).every((id) => !rooms[id]!.nests);
/** Whether what's asleep in a room leaves the tool out where she can take it. That's what wakes it. */
const lets = (content: FightContent, run: Run, room: string): boolean => { const { behavior } = content.enemies[bossIn(content, run.beyond?.place, room)?.kind ?? ''] ?? {}; return behavior?.do === 'boss' && !!behavior.roosts; };
/** The same, for what's in this one now. */
export const holdsOut = ({ boss }: Fight): boolean => !!boss?.roost && boss.wakes === null;
/** Whether there's nothing left for her to do in the place, so it's time she went home. Only one with the big one apart from its nests says so. */
export const finished = (s: Sim): boolean => (apartFrom(s.content, s.run.beyond!.place) || nestless(s.content, s.run.beyond!.place)) && burnt(s.run) && beaten(s.content, s.run) && !toFind(s.content, s.run);
/** Whether a way out goes back toward the platform. */
export function homeward(s: Sim, { to }: Door): boolean {
	const far = new Map([[placeOf(s)!.in, 0]]);
	for (const [room, n] of far) for (const door of Object.values(waysFrom(s, room))) if (door.to && !far.has(door.to)) far.set(door.to, n + 1);
	return !!to && far.get(to)! < far.get(s.fight.room)!;
}
/** The ones she could use. With its station dark there's only the way back out to the platform. */
export const doors = (s: Sim): [Way, Door][] => (s.fight.lights === 'off' || held(s) ? [] : waysOut(s));
/** Nobody walks out in the middle of what comes in through its doors, or past the bar on the one it's still behind. */
const held = (s: Sim): boolean => !!locks(s.fight)?.part.rush && (!!s.fight.rush || s.fight.turning !== undefined || owed(s));
const barrier = (s: Sim, door: Door): Barrier | undefined => (door.by ? s.content.barriers[door.by] : undefined);
/** What a door is called in a save: the same from both sides. */
export const doorName = (place: string, room: string, { to }: Door): string => `${place}/${[room, to ?? 'out'].sort().join('+')}`;
const isOpen = (s: Sim, door: Door) => s.run.opened.includes(doorName(s.run.beyond!.place, s.fight.room, door));
/** Whether she could walk through there as things are. */
export const passable = (s: Sim, door: Door): boolean => { const b = barrier(s, door); return !b || (b.door ? isOpen(s, door) : enough(b, s.run.tools)); };
/** Whether she's burned out the nests at the end of it. That's for good. */
export const burnt = (run: Run, place = run.beyond?.place): boolean => !!place && run.opened.includes(place);
/** Whether she's done with the end of it, and with the big one there if it has one. That's for good too. */
export function beaten(content: FightContent, run: Run, place = run.beyond?.place): boolean { const boss = place && bossOf(content, place); return !place ? false : boss && apartFrom(content, place) ? slain(run, place, boss) : burnt(run, place) && (!boss || slain(run, place, boss)); }

/** Where a way out is, in the room. Either end is a way out for its whole height, so that's its middle. */
export function spot({ content, fight }: Pick<Sim, 'content' | 'fight'>, way: Way): { x: number; y: number } {
	const room = content.rooms[fight.room]!, middle = (fight.top + fight.bottom) / 2;
	return way === 'left' ? { x: 0, y: room.sides?.left ?? middle } : way === 'right' ? { x: fight.width, y: room.sides?.right ?? middle } : way === 'back' ? { x: room.back!, y: fight.top } : { x: room.front!, y: fight.bottom };
}

/** Whether the growth has closed over that way out. She can still push through it. */
export const grown = (s: Pick<Sim, 'content' | 'fight'>, way: Way): boolean => { const at = spot(s, way); return s.fight.things.some((t) => s.content.things[t.kind]!.grows && apart(t, at) < GROWN.near); };
/** Once the nests are gone, so is whatever grew from them, and the current they put in the water. */
function calm({ content, fight }: Sim): void { fight.things = fight.things.filter((t) => !content.things[t.kind]!.grows); for (const t of fight.things) if (content.things[t.kind]!.live) t.still = true; }

/** What's at the station she's at to take home, if she hasn't already. */
export const toTake = (content: FightContent, run: Run): string | undefined => Object.keys(content.keeps).find((id) => { const k = content.keeps[id]!; return k.at === run.at.station && !k.hidden && !run.has.includes(id) && !run.carrying.includes(id); });

/** The tool that's at the station she's at, if she hasn't found it. */
export const toFind = (content: FightContent, run: Run): string | undefined => Object.keys(content.tools).find((id) => { const t = content.tools[id]!; return t.from === run.at.station && !t.hidden && !run.tools.includes(id); });

/** Whether what there is to take home has a spot of its own in this room, where it's been all along. */
export const inSight = (r: Room): boolean => r.things.some((t) => t.role === 'keep');
/** Where a tool's case has been in this room all along, with its lamp off. Any other turns up with its lamp on, once there's nothing left to fight for it. */
export const tucked = (r: Room): Spot | undefined => r.things.find((t) => t.role === 'tool');
/** What's in that spot: the tool, or what it leaves once she has it. */
export const inCase = (content: FightContent, run: Run): string | undefined => { const tool = toFind(content, run); return tool ? content.tools[tool]!.thing : Object.values(content.tools).find((t) => t.from === run.at.station)?.leaves; };
/** Into one of its rooms. `by` is the way she comes in by, and without one it's down from the station. */
export function goIn(content: FightContent, run: Run, room: string, by: Way | null, was?: Player, more: Partial<Fight> = {}): Sim {
	const lights = lightsIn(content, run, room), before = lights === 'on' ? [] : run.beyond!.rooms[room], r = content.rooms[room]!, s = enter(content, run, room, run.at.station, { nextWave: content.shifts.beyond.every, lights, ...more }), { fight } = s, p = fight.player;
	for (const [way, door] of waysOut(s)) bar(s, way, door);
	stillBroken(s);
	// What there is to take home turns up with the lights, as it does on a platform, unless it's been there all along.
	// Whatever had growth in it, or might have, stands open.
	if (lights === 'on') fight.things = fight.things.filter((t) => { const { grows, opens } = content.things[t.kind]!; return !grows && !opens; });
	if (lights !== 'off') {
		const keep = toTake(content, run), spare = r.uses?.find((u) => u.does === 'take');
		if (keep && spare && !inSight(r)) place(s, content.keeps[keep]!.thing!, spare.x, spare.y);
		const tool = toFind(content, run), lies = r.uses?.find((u) => u.does === 'tool');
		if (tucked(r)) { /* It's in there already. */ }
		else if (lies && r.lair && !beaten(content, run) && !lets(content, run, room)) { /* Whatever's in here has it. */ }
		else if (tool && lies) place(s, content.tools[tool]!.thing!, lies.x, lies.y);
		else if (lies) leave(s, lies);
	}
	// Off a train, she's by the steps to it.
	const up = r.uses?.find((u) => u.does === 'up'), off = by && waysFrom(s, room)[by]?.train ? r.uses?.find((u) => u.does === 'board' || u.does === 'alight') : undefined, at = off ?? (by ? spot(s, by) : r.start ?? up ?? { x: fight.width / 2, y: fight.bottom - 20 });
	Object.assign(p, was && { face: was.face, charge: was.charge, dashWait: was.dashWait, specialWait: was.specialWait, baitWait: was.baitWait }, { x: clamp(at.x, WALL + 8, fight.width - WALL - 8), y: !off && (by === 'left' || by === 'right') ? clamp(was?.y ?? at.y, fight.top + 6, fight.bottom - 4) : by === 'back' ? fight.top + 12 : clamp(at.y, fight.top + 12, fight.bottom - 8), safe: 0.8 });
	if (before) {
		const back = before.map(({ after: _, ...e }) => spawn(s, e.kind, e.x, e.y, { ...e, stun: 0.5 }));
		before.forEach(({ after }, i) => { if (after !== undefined) back[i]!.after = back[after]!.id; });
		// A nest that was stunned still is, and whatever the room was in the middle of has gone on without her.
		const gone = run.beyond!.away?.[room];
		if (gone) { back.forEach((e, i) => { e.stun = Math.max(e.stun, gone.stun[i]! - gone.for); }); goOn(s, gone, new Map(gone.ids.map((id, i) => [id, back[i]!.id]))); delete run.beyond!.away![room]; }
	} else {
		if (r.nests && !burnt(run)) nest(s);
		if (r.fits !== 'end' || !burnt(run)) for (const { kind, x, y, once } of r.sleeps ?? []) if (apart({ x, y }, p) > CLEAR && (!once || !turned(s) || run.beyond!.fresh)) bring(s, kind, x, y, { asleep: true });
		// It's quieter for someone who's only just come down.
		const awake = run.beyond!.seconds / content.shifts.beyond.wakes, options = mix(s), count = burnt(run) && r.fits === 'end' ? 0 : Math.round((r.holds ?? 0) * content.shifts.kinds[run.kind]!.growth);
		for (let i = 0; i < count; i++) {
			const kind = pick(run, options);
			let x = 0, y = 0;
			for (let k = 0; k < 30; k++) { x = between(run, 34, fight.width - 34); y = between(run, fight.top + 12, fight.bottom - 8); if (apart({ x, y }, p) > CLEAR && !fight.things.some((t) => content.things[t.kind]!.solid && apart(t, { x, y }) < t.size + 12)) break; }
			if (kind) bring(s, kind, x, y, { asleep: random(run) >= awake });
		}
	}
	// The ones she's burned out already still count, so she can see how far she's got.
	fight.nests = fight.growth.some((e) => e.nest) ? nestsIn(s) : 0;
	// Kept clear of whatever wasn't there in the dark.
	if (lights === 'on') for (const h of fight.hearts = run.beyond!.hearts ?? []) keepOut(s, h, 4);
	if (burnt(run)) calm(s);
	if (r.fits !== 'end' || beaten(content, run)) { lie(s); remains(s); } else settle(s);
	// She's come back in with it, so here they come. The door she's stood in is no more hers to lock than the other.
	if (by && owed(s)) { letDown(fight); stirs(s); }
	return s;
}
/** Puts what's in the way in one of the ways out. With `rises`, it's only now coming in. */
function bar(s: Sim, way: Way, door: Door, rises = false): void {
	const b = barrier(s, door), { fight } = s, { width } = fight;
	if (b?.fills) { const { thing, reach } = b.fills, far = rises ? 0 : reach; place(s, thing, way === 'left' ? 0 : width, spot(s, way).y, undefined, null, undefined, way === 'left' ? [0, far] : [width - far, width]); if (rises) fight.things.at(-1)!.rises = { to: reach, left: RISES }; }
	// From behind, a door is only the top of its frame.
	else if (b?.door && way === 'back' && !isOpen(s, door)) place(s, b.door, s.content.rooms[fight.room]!.back!, fight.top + 1);
}
/** What's left where the tool that was here lay. */
export function leave(s: Sim, at: { x: number; y: number }): void {
	const { x, y } = tucked(s.content.rooms[s.fight.room]!) ?? at, { leaves } = Object.values(s.content.tools).find((t) => t.from === s.run.at.station && t.leaves) ?? {};
	if (leaves) place(s, leaves, x, y);
}
/** Whether what's behind the doors in here is still to come, now that she has what was in here. If she went down in the middle of it, or walked out on it, it still is. */
export const owed = (s: Sim): boolean => s.fight.lights === 'on' && !s.fight.rush && s.fight.turning === undefined && !!locks(s.fight)?.part.rush && !burnt(s.run) && !toFind(s.content, s.run);
/** She's got what was in here, or she's taken the bar off, so it starts. */
export function stirs(s: Sim): void {
	const { fight, run } = s;
	run.beyond!.fresh = true;
	if (holdsOut(fight)) return stir(s);
	if (!placeOf(s)?.turns && !owed(s)) return;
	fight.turning = SHAKES;
	fight.since.push({ type: 'rumble', x: fight.player.x, y: fight.player.y });
}
/** It turns. The ways out that are different by now are different from here on. */
function turn(s: Sim, dt: number): void {
	const { fight } = s, was = new Map(doors(s));
	if ((fight.turning! -= dt) > 0) return;
	delete fight.turning;
	if (owed(s)) { rush(s, locks(fight)!); s.run.log.rooms.push({ room: fight.room, at: s.run.at.station, seconds: 0, lost: 0 }); }
	for (const [way, door] of doors(s)) if (was.get(way)?.by !== door.by) {
		bar(s, way, door, true);
		if (!door.to) say(s, { type: 'break', ...spot(s, way), size: 16 });
	}
	say(s, { type: 'turned', x: fight.player.x, y: fight.player.y });
}

/** Puts out whatever's still here to pick up. */
function lie(s: Sim): void {
	const { content, run, fight } = s, thing = content.finds[cargo(content, null)]!.thing;
	(content.rooms[fight.room]!.lying ?? []).forEach(({ x, y, heals }, i) => {
		if (run.beyond!.taken.includes(`${fight.room}/${i}`)) return;
		if (heals) fight.hearts.push({ x, y, left: STAYS }); else if (thing) place(s, thing, x, y);
	});
}

/** The door she's by and could open, if there is one. */
export function openable(s: Sim): [Way, Door] | undefined {
	return s.fight.kind !== 'beyond' ? undefined : doors(s).find(([way, d]) => { const b = barrier(s, d); return b?.door && d.to && !d.barred && !isOpen(s, d) && enough(b, s.run.tools) && apart(spot(s, way), s.fight.player) < REACH.door; });
}
/** Opens it for good. */
export function open(s: Sim): boolean {
	const { run: { at: { station }, tools } } = s, b = s.fight.kind === 'stop' ? shutOut(s.content, s.run) : undefined, out = b && outside(s);
	// The one on the platform stays open too, and then it's the way in.
	if (out && enough(b, tools)) {
		s.run.opened.push(platformDoor(station));
		Object.assign(s.fight.things.find((t) => t.kind === b.door && apart(t, out) < 1) ?? {}, { kind: beyondAt(s.content, station)!.door });
		s.fight.since.push({ type: 'open', x: out.x, y: out.y });
		return true;
	}
	const found = openable(s);
	if (!found) return false;
	const [way, door] = found, { fight, run } = s, { door: thing } = barrier(s, door)!, at = spot(s, way);
	run.opened.push(doorName(run.beyond!.place, fight.room, door));
	if (way === 'back') fight.things = fight.things.filter((t) => t.kind !== thing || apart(t, at) > 8);
	fight.since.push({ type: 'open', ...at });
	return true;
}

/** The doorway she's at that she can walk through: how far that lets her go past the edge of the floor. */
export function doorway(s: Sim): 'back' | 'front' | null {
	if (s.fight.kind !== 'beyond') return null;
	const found = doors(s).find(([way, d]) => (way === 'back' || way === 'front') && Math.abs(spot(s, way).x - s.fight.player.x) < DOOR.half && !!d.to && passable(s, d));
	return found ? found[0] as 'back' | 'front' : null;
}
/** Each doorway in the back and front walls she could walk through as things are, and how far the wall lets her go beside it. */
export const gaps = (s: Sim): Opening[] => (s.fight.kind !== 'beyond' ? [] : doors(s).filter(([way, d]) => (way === 'back' || way === 'front') && !!d.to && passable(s, d)).map(([way]) => ({ x: spot(s, way).x, y: way === 'back' ? s.fight.top + 4 : s.fight.bottom - 1, up: way === 'back' })));
/** Keeps her out of what she can't cross. She stands at the edge of it. */
export function hold(s: Sim, p: { x: number; y: number }): void {
	keepOff(s, p);
	if (s.fight.kind !== 'beyond') return;
	for (const [way, d] of doors(s)) { const b = barrier(s, d); if (b?.fills && !enough(b, s.run.tools)) p.x = way === 'left' ? Math.max(p.x, b.fills.reach + 4) : Math.min(p.x, s.fight.width - b.fills.reach - 4); }
}

/** Whether there's anything left to fight in here, or on its way. What only lies there isn't, and a boss is, asleep or not. */
export const contested = ({ content, fight }: Pick<Sim, 'content' | 'fight'>): boolean => !fight.over && (fight.nests > 0 || fight.coming.length > 0 || !!fight.boss || fight.growth.some((e) => e.health > 0 && !content.enemies[e.kind]!.harmless));

/** What goes on in one of these rooms besides the fight. */
export function explore(s: Sim, input: Input, dt: number): void {
	const { content, run, fight } = s, p = fight.player, here = run.beyond!, { wakes, every } = content.shifts.beyond, asleep = () => fight.growth.filter((e) => e.asleep), room = content.rooms[fight.room]!;
	if (!room.quiet) here.seconds += dt;
	if (fight.turning !== undefined) turn(s, dt);
	if (fight.told > 0) fight.told -= dt;
	pickUp(s);
	// A train shakes the whole room. With the lights on there's nothing left in it to wake.
	if (input.overhead && !fight.lights) { say(s, { type: 'overhead', x: p.x, y: p.y }); for (const e of asleep()) wake(s, e); }
	const quiet = !!fight.lights || room.quiet || (room.fits === 'end' && (burnt(run) || !room.nests));
	if (!quiet && (fight.nextWave -= dt) < 0) {
		fight.nextWave = every;
		const some = asleep();
		// First whatever's here wakes, one at a time. Past that, more comes up, and there's no end to it.
		if (some.length) wake(s, some[Math.floor(random(run) * some.length)]!);
		else if (here.seconds > wakes) wave(s, 1 + Math.min(4, Math.floor((here.seconds - wakes) / 60)));
	}
	if (fight.nests && !fight.growth.some((e) => e.nest)) {
		fight.nests = 0;
		run.opened.push(here.place);
		if (!fight.boss) { pay(s); return clear(s); }
		stir(s);
	}
	if (rushed(fight)) { delete fight.rush; run.opened.push(here.place); pay(s); return clear(s); }
	const over = loom(s, quiet, !!input.overhead, dt), { boss } = fight;
	// Dead is dead, even if the page is closed while its train's still rolling in.
	// With no nests to burn out first, that's the end of the place as well.
	if (boss && (over || boss.gone !== undefined) && !slain(run, here.place, boss.kind)) { run.opened.push(bossMark(here.place, boss.kind), ...(nestless(content, here.place) ? [here.place] : [])); pay(s); }
	if (over) return clear(s);
	// That can be the end of her, and then she isn't going anywhere.
	if (fight.over) return;
	const x = p.dashing > 0 ? p.dx : input.x, y = p.dashing > 0 ? p.dy : input.y, half = DOOR.half;
	let pushing = false;
	for (const [way, door] of doors(s)) {
		// She gets onto a train with a button.
		if (door.train && passable(s, door)) continue;
		const at = spot(s, way), b = barrier(s, door), edge = b?.fills && !passable(s, door) ? b.fills.reach + 8 : 18;
		const there = way === 'left' ? x < 0 && p.x < edge : way === 'right' ? x > 0 && p.x > fight.width - edge : Math.abs(p.x - at.x) < half + (passable(s, door) ? 0 : 8) && (way === 'back' ? y < 0 && p.y < fight.top + (passable(s, door) ? 1 : 26) : y > 0 && p.y > fight.bottom + (passable(s, door) ? 4 : -4));
		if (!there) continue;
		pushing = true;
		if (door.to && passable(s, door)) {
			fight.pushed = (fight.pushed ?? 0) + dt;
			if (leaves(fight, true, dt) && (!grown(s, way) || fight.pushed >= GROWN.takes)) {
				Object.assign(fight, { way, over: 'through', ending: 0 });
				if (way === 'back' && b?.climbs) { const { high, takes, sound } = b.climbs; Object.assign(fight, { ending: takes, climbs: { x: p.x, y: p.y, toX: at.x, toY: fight.top - high, takes } }); say(s, { type: 'sound', sound, ...at }); }
			}
			return;
		}
		// Only what's in the way, and not every step of the way.
		if (b && fight.told <= 0 && fight.turning === undefined && !(b.door && openable(s))) { fight.told = 2.5; say(s, { type: 'shut', barrier: (!door.to && enough(b, run.tools) && b.then) || door.by!, ...at }); }
	}
	if (!pushing) { leaves(fight, false, dt); delete fight.pushed; }
}
/** How much of the time up a line is the throw, and how much is gone before it pulls her. She holds it this far over her feet, so that's how far under the top of it she gets. */
export const THROWS = { flies: 0.35, pulls: 0.5, holds: 17 };
/** Where she is on the way up one: under it by the time it's caught, and then up, quicker as she goes. */
export function climbing({ climbs, ending }: Fight): { x: number; y: number; vx: number; vy: number } {
	const { x, y, toX, toY, takes } = climbs!, gone = 1 - Math.max(0, ending) / takes, up = clamp((gone - THROWS.pulls) / (1 - THROWS.pulls), 0, 1);
	return { x: x + (toX - x) * clamp(gone / THROWS.pulls, 0, 1), y: y + (toY + THROWS.holds - y) * up * up, vx: 0, vy: 0 };
}
/** How fast she takes the steps to a train, in pixels a second. */
const STEPS = 64;
/** Sets off up the steps to a train, or down them, from wherever she is. */
export function setOff(fight: Fight, way: Way, steps: [number, number][] = []): void {
	const { x, y } = fight.player, path: [number, number][] = [[x, y], ...steps], takes = path.slice(1).reduce((far, [a, b], i) => far + Math.hypot(a - path[i]![0], b - path[i]![1]), 0) / STEPS;
	Object.assign(fight, { way, over: 'through', ending: takes, ...(takes && { steps: { path, takes } }) });
}
/** Where she's got to on them. */
export function stepping({ steps, ending }: Fight): { x: number; y: number; vx: number; vy: number; still: number } {
	const { path, takes } = steps!;
	let left = (takes - Math.max(0, ending)) * STEPS, [x, y] = path[0]!;
	for (const [a, b] of path.slice(1)) { const far = Math.hypot(a - x, b - y), part = far > left ? left / far : 1; x += (a - x) * part; y += (b - y) * part; if ((left -= far) <= 0) break; }
	return { x, y, vx: 0, vy: 0, still: 0 };
}
/** Walks over whatever's lying about, and it's hers. */
function pickUp(s: Sim): void {
	const { content, run, fight } = s, lying = content.rooms[fight.room]!.lying ?? [], thing = content.finds[cargo(content, null)]!.thing;
	lying.forEach(({ x, y, heals }, i) => { const name = `${fight.room}/${i}`; if (heals && !run.beyond!.taken.includes(name) && !fight.hearts.some((h) => h.x === x && h.y === y)) run.beyond!.taken.push(name); });
	for (const t of fight.things) if (t.kind === thing && apart(t, fight.player) < REACH.find) {
		const i = lying.findIndex((l) => l.x === t.x && l.y === t.y);
		if (i < 0) continue;
		run.beyond!.taken.push(`${fight.room}/${i}`);
		run.found.push(find(s));
		t.left = 0;
		say(s, { type: 'found', x: t.x, y: t.y });
	}
}
const find = ({ content, run }: Sim, minutes = 0): Found => { const { station } = run.at; return look(content, { ...run, train: null, seed: Math.floor(random(run) * 2 ** 31), out: { ...run.out, [station]: Math.max(minutes, run.out[station]!) } }, cargo(content, null)); };
/** What she gets for clearing the end of it: all her health back, and what there is to find. The powers come once it's over. */
function pay(s: Sim): void {
	const { content, run, fight } = s, { finds, skips, also, minutes } = worth(content, run.beyond!.place, !!fight.boss);
	run.health = run.full;
	for (let i = 0; i < finds; i++) run.found.push(find(s, minutes));
	run.found.push(...also.map((f) => ({ ...f })));
	run.skips = Math.min(content.shifts.skips.most, run.skips + skips);
}
/** The end of it is over, and it stays that way. */
function clear(s: Sim): void {
	const { run, fight, content } = s;
	for (const e of fight.growth) say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y });
	for (const t of fight.things) if (content.things[t.kind]!.grows) say(s, { type: 'wither', x: t.x, y: t.y, size: t.size });
	calm(s);
	Object.assign(fight, { growth: [], spits: [], coming: [], wires: [], nests: 0, over: 'cleared', ending: 2, ...(fight.boss && { sparks: [], ending: 3 }) });
	fight.player.safe = 99;
	lie(s);
	const tool = toFind(content, run), lies = content.rooms[fight.room]!.uses?.find((u) => u.does === 'tool');
	if (fight.boss && tool && lies) place(s, content.tools[tool]!.thing!, lies.x, lies.y);
	say(s, { type: 'lit', x: fight.player.x, y: fight.player.y });
	for (const [way, door] of doors(s)) if (door.won) say(s, { type: 'open', ...spot(s, way) });
}
/** Leaves a room as it is, for when she's back. Whatever died stays dead. */
export function leaveRoom(run: Run, fight: Fight): void {
	if (!run.beyond) return;
	// The big one goes back to sleep, and has all its health back.
	const left = fight.growth.filter((e) => e.health > 0 && e.id !== fight.boss?.id), place = new Map(left.map((e, i) => [e.id, i])), does = keepsOn(fight);
	if (does.length) run.beyond.away = { ...run.beyond.away, [fight.room]: { for: 0, does, ids: left.map((e) => e.id), stun: left.map((e) => (e.nest ? e.stun : 0)) } };
	run.beyond.rooms[fight.room] = left.map(({ kind, x, y, health, full, asleep, nest, twist, after }) => ({ kind, x, y, health, full, asleep, nest, ...(twist && { twist }), ...(place.has(after!) && { after: place.get(after!)! }) }));
}
/** Through to the next room. */
export function through(content: FightContent, run: Run): void {
	const { fight } = run, way = fight!.way!, { to } = waysFrom({ content, run }, fight!.room)[way]!;
	leaveRoom(run, fight!);
	goIn(content, run, to!, OTHER[way], fight!.player);
}
