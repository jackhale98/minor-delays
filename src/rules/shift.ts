import { settle, underway, worth } from './boss.ts';
import { on, plans, stands, start as raise, upNow } from './builds.ts';
import { hung, letGo, swap } from './cabinet.ts';
import { giveBack, hers, lendTool } from './loan.ts';
import { across, atGap, carsOf, loadsOf, nextCars, roomOf } from './cars.ts';
import type { Build, FightContent, Standing, Use, Way, Box } from './content.ts';
import { enough } from './layout.ts';
import { beyondAt, contested, goIn, holdsOut, inSight, leave, leaveRoom, open, openable, owed, setOff, shutOut, spot, stirs, through, toFind, toTake, tucked, waysFrom } from './beyond.ts';
import { atPlatform, enter, fix, overrun, rideLength, safe, STEP, step, trouble, troubleAt } from './fight.ts';
import { cargo, type Found, isFind, leftIn, look } from './finds.ts';
import { bring, farOut, guard, mix, nest, swell, wave } from './growth.ts';
import { apart, clamp, gift, suits, wake } from './hits.ts';
import { cross, gate, homesOf, roomFor, takeBack, walksTo, wayIn, win } from './home.ts';
import { lock, lockable } from './key.ts';
import { lasting, offered, press } from './parts.ts';
import { soonest } from './parts/doors.ts';
import { nailed, pry, roofOf } from './parts/glazes.ts';
import { letDown } from './parts/locks.ts';
import { atRamp } from './parts/loops.ts';
import { between, pick, random, settled } from './random.ts';
import { real } from './shop.ts';
import { keepOut, place, stillBroken, WALL } from './surroundings.ts';
import type { Camp, Fight, From, Input, Log, Player, Run, Sim, Track } from './state.ts';
import { ahead, lay, minutesFrom, onward, platformOf, type Rails, rideable, stand, trackOf } from './track.ts';

/** How many cells of health she has before any powers, and before anything she's bought. */
const HEALTH = 5;
/** The most a switchboard takes off the growth in one ride. */
const LESS = 0.25;
/** How long after a hit's knocked her onto the way back up it isn't offered, about as long as she's blinking. */
const LANDS = 1;
/** How long she has to have had nothing else to press before the way out's offered, so that pressing twice for something else never takes it. */
export const MEANS = 1;
/** How long a push into some stairs takes to count, the same as walking off the end of a platform. */
const WALKS_IN = 0.2;
/** What she can do from where she's standing. */
type Near = Use & { /** What's on the button, for something the room does. */ says?: string; /** It's nothing that has to be done now. */ quiet?: boolean; /** What it works is up where the board hangs. */ high?: boolean; /** It's the way out, with something over it that has to come off first. */ out?: true; /** It's the way out, and there's still something to fight. */ early?: true };
const leaves = ({ does, out }: Near): boolean => does === 'up' || !!out;
/** A train as the rules need to know it. */
export interface Boarding { trip: string; /** What it's known by on the feed and the timetable alike. */ service: string; direction: 0 | 1; /** The id of the last station it goes to. Not every train runs to the end of the line. */ to: string; load: string; /** The numbers of its cars, or an empty list if the feed doesn't say. */ cars: string[]; /** How full each car is, where the feed says. */ loads?: (string | null)[]; /** How much of the growth on it she got off at the switchboard, from 0 to 1. */ cleared?: number }
/** A car she could step into. `at` counts from the front of the train. */
export interface Step { at: number; /** Its number, if the feed gave one. */ number: string | null; load: string; /** The id of the station it takes her to before it stops, and whether there's anything to find on the way that she hasn't had. */ to: string; pays: boolean; /** It's the bus up on the street, and not a car, and which end of the line it goes by. */ bus?: true; by?: string }
/** A bus from here: which way along the line, by which end of it, and where it stops. */
export interface Bus { way: 0 | 1; by: string; to: string }
/** Seconds the real train takes to the next stop, and to each one after it. One number is the same for all of them. */
export type Hops = number | number[];
export interface Start {
	seed: number;
	weapon: string;
	kind: string;
	alerts?: Run['alerts'];
	/** Where buses are running in place of trains. */
	buses?: Run['buses'];
	/** The lines, by their ids, and the one whose platform she sets out from. */
	lines: Record<string, Rails>;
	line: string;
	home: string;
	/** Whether the lights are on at home, so it's safe there. */
	lights?: boolean;
	/** The rooms at home that are hers. Left out, it's the one she sets out from, if home is lit. */
	won?: string[];
	lit: string[];
	/** What she's brought home on other trips, and what she's bought. */
	has?: string[]; owns?: string[];
	/** The pieces of home she's put up, and the ones she could put up now. */
	built?: string[]; ready?: string[];
	/** The tools she has, the one she's bringing, and the doors she's opened. */
	tools?: string[]; tool?: string | null; opened?: string[];
	/** How many waits she can skip. Left out, it's what a new game has. */
	skips?: number;
	/** What she'd been given for holding the platform, and how many times, if she's back from a fight that doesn't cost her any of it. */
	held?: Pick<Run, 'powers' | 'paid'>;
}

/**
 * One shift, out from home and back, or until you go down. It's worked out only from how it started and what the player
 * did, step by step, so the same start and the same inputs always give the same shift. `run` is plain data and can be saved whenever.
 */
export class Shift {
	constructor(readonly content: FightContent, readonly run: Run) {}

	static start(content: FightContent, from: Start): Shift {
		if (!from.lines[from.line]?.stations.includes(from.home)) throw new Error(`${from.home} isn't on the ${from.line} line`);
		const lines = Object.fromEntries(Object.entries(from.lines).map(([id, rails]) => [id, lay(rails)])), won = [...(from.won ?? (from.lit.includes(from.home) ? [roomFor(content, from.line)] : []))], homes = homesOf(content, from.home, won);
		const run: Run = {
			version: 2, seed: from.seed | 0, ids: 1, weapon: from.weapon, powers: { ...from.held?.powers }, health: HEALTH, full: HEALTH, owns: real(content, from.owns ?? []), risen: 0, kind: from.kind, alerts: from.alerts ?? [], buses: from.buses ?? [],
			lines, at: stand(lines, from.line, from.home), home: from.home, won, homes, out: minutesFrom(homes, from.lines, content.shifts.far.change), lit: [...from.lit], has: [...(from.has ?? [])], carrying: [], built: [...(from.built ?? [])], ready: [...(from.ready ?? [])], tools: [...(from.tools ?? [])], tool: from.tool && from.tools?.includes(from.tool) ? from.tool : null, opened: [...(from.opened ?? [])], beyond: null,
			train: null, direction: 1, stops: 0, been: [from.home], going: [], hops: [], killed: 0, phase: 'fight', offers: [], more: 0, from: null, odd: 0, paid: from.held?.paid ?? 0, cleared: [], found: [], skips: clamp(from.skips ?? content.shifts.skips.start, 0, content.shifts.skips.most), end: null, log: { hurtBy: {}, byPlace: 0, specials: 0, baits: 0, skipped: 0, fixed: [], passed: 0, load: null, choices: [], rooms: [] }, fight: null
		};
		run.health = run.full += gift({ content, run }, 'health');
		const shift = new Shift(content, run);
		const room = from.lights ? shift.#home : shift.#room('platform'), { before } = content.rooms[room]!;
		if (before && !won.includes(room)) shift.#fight(before);
		else Object.assign(enter(content, run, room, from.home, { nextWave: 5 }).fight.player, content.rooms[room]!.start ?? { y: 130 });
		shift.#street();
		return shift;
	}

	/** What to keep to go on from here later, or null anywhere but a lit platform away from home, or the place off it. Either way she'll be on the platform. The lights count from the moment they come on, and so does each power she's picked at the end of a place. */
	camp(): Camp | null {
		const { run, content } = this, { fight } = run, dark = fight?.lights === 'off', lit = (fight?.kind === 'station' || dark) && fight!.over === 'lit' && !run.homes.includes(this.here), now = lit || (fight?.kind === 'station' && fight.over === 'steady'), picking = run.phase === 'choose' && run.from === 'beyond';
		if ((run.phase !== 'fight' && !picking) || (fight?.kind !== 'stop' && (fight?.kind !== 'beyond' || dark) && !now)) return null;
		const { version, seed, ids, powers, health, full, risen, at, home, been, stops, killed, paid, found, carrying, skips, log, odd, early } = run, { weapon, got, hung: left } = hers(run), cleared = lit ? [...run.cleared, this.here] : run.cleared;
		return structuredClone({ version, seed, ids, weapon, powers, health, full, risen, at, home, been, stops, killed, paid, found, carrying, skips, log, odd, ...(early && { early }), ...(got && { got }), cleared, ...(run.beyond && { taken: run.beyond.taken, ...(left && { hung: left }) }), ...((picking || fight.over === 'cleared' || (fight.kind === 'beyond' && fight.boss?.gone !== undefined)) && { owed: picking ? run.more : worth(content, this.here, !!fight.boss).powers }) });
	}
	/** Goes on from a camp. The hour, the alerts and the lit stations are today's, and so is what she owns. That's kept once, in the save, so a camp can't say something else, and one from before anything was sold still wakes. It can be on any line, wherever home is. A camp comes from a save, so it could hold anything: null if it's damaged or doesn't fit the game any more. */
	static wake(content: FightContent, camp: Camp, now: Omit<Start, 'seed' | 'weapon' | 'line' | 'home' | 'skips'>): Shift | null {
		const whole = (n: unknown, least = 0) => Number.isSafeInteger(n) && (n as number) >= least, { lines } = now, on = (id: unknown) => Object.keys(lines).find((line) => lines[line]!.stations.includes(id as string)), known = (v: unknown) => Array.isArray(v) && v.every((id) => on(id) !== undefined);
		const { line, station, platform } = camp.at ?? {}, from = on(camp.home), there = Object.hasOwn(lines, line) && lines[line]!.stations.includes(station) && lay(lines[line]!).platforms[station]!.some((p) => p.id === platform);
		if (camp.version !== 2 || !there || from === undefined || !known(camp.been) || !known(camp.cleared) || !now.lit.includes(station) || homesOf(content, camp.home, now.won ?? []).includes(station) || !Object.hasOwn(content.weapons, camp.weapon)) return null;
		if (![camp.stops, camp.killed, camp.paid].every((n) => whole(n)) || !whole(camp.ids, 1) || !whole(camp.full, 1) || !Number.isFinite(camp.health) || camp.health <= 0) return null;
		const shift = Shift.start(content, { ...now, seed: camp.seed, weapon: camp.weapon, line: from, home: camp.home, skips: whole(camp.skips) ? camp.skips : undefined }), { run } = shift, { ids, stops, killed, paid, been, cleared, found } = structuredClone(camp);
		const powers = Object.fromEntries(Object.entries(camp.powers ?? {}).filter(([id, level]) => Object.hasOwn(content.powers, id) && whole(level, 1)));
		// Balancing can do without part of the log, and the game can't do with half of one.
		const shape = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v), log = Object.fromEntries(Object.entries(run.log).map(([key, empty]) => { const v = (camp.log ?? {})[key as keyof Log]; return [key, shape(v) === shape(empty) || (key === 'load' && typeof v === 'string') ? structuredClone(v) : empty]; }));
		const full = HEALTH + gift({ content, run: { ...run, powers } }, 'health');
		Object.assign(run, { risen: whole(camp.risen) ? camp.risen : 0, odd: whole(camp.odd) && camp.odd! < content.shifts.passing ? camp.odd : 0, ...(whole(camp.early, 1) && { early: camp.early }), ...(Array.isArray(camp.got) && { got: run.tools.filter((id) => camp.got!.includes(id)) }), ids, stops, killed, paid, cleared, log, powers, full, found: (Array.isArray(found) ? found : []).filter((f) => isFind(content, f)), carrying: Object.keys(content.keeps).filter((id) => Array.isArray(camp.carrying) && camp.carrying.includes(id) && !run.has.includes(id)), health: Math.min(full, camp.health), at: { line, station, platform }, been });
		if (beyondAt(content, station) && Array.isArray(camp.taken)) run.beyond = { place: station, seconds: 0, taken: camp.taken.filter((t) => typeof t === 'string'), rooms: {}, ...(typeof camp.hung === 'string' && camp.hung !== camp.weapon && Object.hasOwn(content.weapons, camp.hung) && { hung: camp.hung }) };
		shift.#rest();
		Object.assign(run.fight!.player, content.rooms[run.fight!.room]!.wakes);
		keepOut({ content, run, fight: run.fight! }, run.fight!.player, 4);
		if (beyondAt(content, station) && whole(camp.owed, 1)) { run.more = Math.min(camp.owed!, worth(content, station).powers); shift.#offer('beyond', null); }
		return shift;
	}

	get #sim(): Sim { if (!this.run.fight) throw new Error('No fight is going on'); return { content: this.content, run: this.run, fight: this.run.fight }; }
	/** The station you're at. */
	get here(): string { return this.run.at.station; }
	get #track(): Track { return trackOf(this.run); }
	/** The next stop, or null at the end of the line or the last stop of this train. */
	get next(): string | null {
		const { train, direction, going, fight, phase } = this.run;
		// Walking, it's the station she set off for. That matters where the line forks.
		if (!train && phase === 'fight' && fight?.kind === 'tunnel') return going[0]!;
		return (train ? rideable(this.run, this.here, direction, train.to, train.bus) : ahead(this.#track, this.here, direction))[0] ?? null;
	}
	/** The stations a bus from here takes her to or past, and none if there isn't one that way. It's up on the street, so it doesn't matter which platform she's on. It doesn't stop where the lights are on: it goes to the first dark one, home, or the end of where the buses run. Where they go more than one way from there it stops too, so she can pick. `by` is the end of the line along the way it takes, if the line forks here. */
	busPast(way: 0 | 1, by?: string): string[] {
		const all = rideable(this.run, this.here, way, by, true), stops = all.findIndex((id) => !this.#safe(id) || this.run.homes.includes(id) || this.#splits(id, way));
		return stops < 0 ? all : all.slice(0, stops + 1);
	}
	/** The one it stops at. */
	busTo(way: 0 | 1, by?: string): string | null { return this.busPast(way, by).at(-1) ?? null; }
	/** Every bus from here: which way it goes, by which end of the line, and where it stops. There's one each way at most, unless the line forks here. */
	get buses(): Bus[] { return ([1, 0] as const).flatMap((way) => onward(this.#track, this.here, way).flatMap((by) => { const to = this.busTo(way, by); return to ? [{ way, by, to }] : []; })); }
	/** Whether buses going this way take more than one way on from a station. */
	#splits(id: string, way: 0 | 1): boolean { return onward(this.#track, id, way).filter((by) => rideable(this.run, id, way, by, true).length).length > 1; }
	/** Lit, with nothing wrong there. Trouble at a station brings the growth back. */
	#safe(id: string): boolean { return this.run.lit.includes(id) && !trouble(this.run, [id]).length; }
	/** The next station along the tunnel that way, or null if this platform isn't for trains going that way or there's nothing more. */
	toward(way: 0 | 1): string | null { return this.walks(way)[0] ?? null; }
	/** Every station she could walk to that way. There's more than one where the line forks. */
	walks(way: 0 | 1): string[] { return platformOf(this.run).ways.includes(way) ? onward(this.#track, this.here, way).map((by) => ahead(this.#track, this.here, way, by)[0]!) : []; }
	/** The nearer the start of the list of here and the next stop, which is what a car or a tunnel between them goes by. */
	get #stretch(): string { return this.run.direction ? this.here : this.next!; }

	/** The room at home for the line she's on. */
	get #home(): string { return roomFor(this.content, this.run.at.line); }
	/** Rooms of a kind. A name, such as a station's, always gets the same one, and a station with a room of its own gets that, unless it's for another line's platform. */
	#room(kind: string, name = ''): string {
		const { rooms } = this.content, all = Object.keys(rooms).filter((id) => rooms[id]!.kind === kind && !rooms[id]!.hidden), own = all.filter((id) => rooms[id]!.at === name && (rooms[id]!.line ?? this.run.at.line) === this.run.at.line);
		const room = settled(name, own.length ? own : all.filter((id) => rooms[id]!.at === undefined));
		if (!room) throw new Error(`No ${kind} in the content`);
		return room;
	}
	/** The room of the car she's in. */
	carRoom(): string {
		const { train } = this.run, names = carsOf(train!), { at } = train!;
		return roomOf(this.content, this.run.at.line, names[at]!);
	}

	/** The kind of shift changes while you're on the platform, as when the last train goes or the first one is due. */
	turn(kind: string): void { if (this.run.fight && (atPlatform(this.run.fight) || this.run.fight.kind === 'passage') && this.content.shifts.kinds[kind]) this.run.kind = kind; }

	/** When she last had something to press that wasn't the way out. */
	#other: { fight: Fight | null; at: number } = { fight: null, at: 0 };
	/** What she can do from where she's standing. In a room off a station the way out comes after everything else, and only once there's been nothing else for a moment. */
	get near(): Near | null {
		const it = this.#reaches, { fight } = this.run;
		// Coming in counts as well. She's only just pressed the button for that.
		if (!it || !leaves(it)) return it;
		return fight!.time - (this.#other.fight === fight ? this.#other.at : 0) < MEANS ? null : fight!.kind === 'beyond' && contested(this.#sim) ? { ...it, early: true } : it;
	}
	/** What's in reach. In the dark that's only the switch, and not until the nests have gone. */
	get #reaches(): Near | null {
		const { fight } = this.run, takes = fight && this.run.phase === 'fight' ? lockable(this.#sim) : null, lock: Use | null = takes && { does: 'lock', x: takes.x, y: takes.y, reach: 0 };
		const button = fight && this.run.phase === 'fight' ? offered(this.#sim) : undefined;
		// Of something to lock and something the room does, it's for the nearer. The end of a car can be locked from so far off that anything else comes first.
		if (takes && takes.key.on !== 'end' && !(button && apart(button.at, fight!.player) < apart(takes, fight!.player))) return lock;
		if (button) return { does: 'press', ...button.at, reach: 0, says: button.button, ...(button.quiet && { quiet: true }), ...(button.high && { high: true }) };
		if (fight?.kind === 'beyond') return this.#nearBeyond ?? lock;
		if (!fight || !(atPlatform(fight) || (fight.kind === 'station' && !overrun(fight))) || fight.over || fight.raising || this.run.phase !== 'fight') return lock;
		// Whatever else is there can wait until it's open.
		const shut = gate(this.#sim);
		if (shut) return shut;
		const { x, y } = fight.player, { ready } = this.run, up = upNow(this.run), shuts = shutOut(this.content, this.run), builds = this.plans.filter((b) => ready.includes(b.id)).map((b): Use & Standing => ({ does: 'build', x: b.x, y: b.y, reach: b.reach, build: b.id }));
		const uses = [...(fight.back ? [{ does: 'fix' as const, x: fight.back.x, y: fight.back.y, reach: 44 }] : []), ...[...(this.content.rooms[fight.kind === 'stop' || fight.kind === 'station' ? fight.room : this.#home]!.uses ?? []), ...builds].filter((u) => stands(u, up) && (u.does !== 'down' || fight.kind !== 'station' || !(fight.growth.filter((e) => !this.content.enemies[e.kind]!.overhead).length + fight.coming.length)) && (fight.kind !== 'platform' || u.does === 'lights' || u.does === 'bus') && (u.does !== 'bus' || (!u.shares && atPlatform(fight) && !!(this.busTo(0) ?? this.busTo(1)))) && (u.does !== 'take' || this.#keep) && (u.does !== 'tool' || this.#tool) && (u.does !== 'down' || (this.#down && (!shuts || (fight.kind === 'stop' && enough(shuts, this.run.tools))))) && !(this.#below && (u.does === 'read' || u.does === 'take' || u.does === 'tool')))], far = (u: Use) => Math.hypot(u.x - x, u.y - y);
		const found = uses.filter((u) => far(u) <= u.reach).sort((a, b) => far(a) - far(b))[0] ?? null;
		return found?.does === 'down' && shuts ? { ...found, does: 'open', says: shuts.button } : found;
	}
	/** The pieces of home she's marked out on the floor. */
	get plans(): Build[] { const { fight } = this.run; return fight?.kind === 'home' ? plans(this.content.rooms[fight.room], this.run) : []; }
	/** The one she's standing on or by, whether or not she can put it up yet. */
	get plan(): Build | null {
		const { player: p, raising } = this.run.fight!, { near, plans } = this, far = (b: Build) => Math.hypot(b.x - p.x, b.y - p.y);
		if (raising) return null;
		if (near?.does === 'build') return plans.find((b) => b.id === near.build)!;
		// Some go round things that are up already. On the outline she's told what it is whatever the button's for, and short of it the button comes first.
		return plans.filter((b) => on(b, p) || (!near && far(b) <= b.reach)).sort((a, b) => Number(on(b, p)) - Number(on(a, p)) || far(a) - far(b))[0] ?? null;
	}
	/** Starts putting up the piece she's standing on. Whoever has the money has already paid for it. */
	raise(): string | null {
		const { near } = this;
		if (near?.does !== 'build') return null;
		raise(this.run.fight!, near.build!);
		return near.build!;
	}
	/** Whether the station's page, what there is to take home and any tool are down in the place below it. */
	get #below(): boolean { return this.#down; }
	/** Whether there's a place below the platform she's on. */
	get #down(): boolean { const { fight } = this.run; return !!beyondAt(this.content, this.here) && !!this.content.rooms[fight!.room]!.uses?.some((u) => u.does === 'down'); }
	/** Whether something to take home is still down there. */
	get hides(): boolean { return this.run.fight?.kind === 'stop' && this.#below && !!(this.#keep || this.#tool || (!this.run.beyond?.hung && this.hung)); }
	/** Beyond the station it's a door she can open, something to read or take, or the way back up. Whatever has a tool has to be dead first. */
	get #nearBeyond(): Near | null {
		const { fight, phase } = this.run, s = this.#sim, found = openable(s), all = this.content.rooms[fight!.room]!.uses?.filter((u) => (u.does === 'up' || fight!.lights !== 'off') && (u.does !== 'take' || (this.#keep && !fight!.boss)) && (u.does !== 'read' || !underway(fight!)) && (u.does !== 'tool' || (this.#tool && (!fight!.boss || holdsOut(fight!)))) && (u.does !== 'unbar' || owed(s)) && (u.does !== 'swap' || !!hung(this.content, this.run)) && (u.does !== 'board' || atRamp(s)) && (u.does !== 'alight' || !fight!.boss) && this.#within(u)), use = all?.find((u) => !leaves(u)) ?? all?.[0];
		// Nobody walks out in the middle of it.
		if (fight!.rush || (fight!.lights && fight!.turning !== undefined)) return null;
		return fight!.over || phase !== 'fight' ? null : found ? { does: 'open', ...spot(s, found[0]), reach: 0 } : !use || (use.does === 'up' && fight!.player.knocked && fight!.lights === 'off') ? null : use.does === 'up' && nailed(fight!) ? { ...use, does: 'press', says: roofOf(fight!)!.part.pries!, out: true } : use;
	}
	/** Whether she's near enough to use it. Out of the open end of some stairs, the way up them counts across all of it, no farther off than the spot's `reach`. */
	#within(u: Use): boolean {
		const { things, player: p } = this.run.fight!, near = Math.hypot(Math.max(0, Math.abs(u.x - p.x) - (u.across ?? 0)), u.y - p.y) <= u.reach;
		if (near || u.does !== 'up') return near;
		// The open end is the side of the stairwell that the spot's just outside, left or right.
		const out = (box: Box, x: number) => Math.max(box[0] - x, x - box[2]), box = things.find((t) => this.content.things[t.kind]!.stairs && t.box && out(t.box, u.x) >= 0 && out(t.box, u.x) <= 12 && u.y > t.box[1] && u.y < t.box[3])?.box;
		return !!box && (u.x > box[2]) === (p.x > box[2]) && out(box, p.x) >= 0 && out(box, p.x) <= Math.min(14, u.reach) && p.y >= box[1] - 8 && p.y <= box[3] + 8;
	}
	/** The tool at this station, if she hasn't got it. */
	get #tool(): string | undefined { return toFind(this.content, this.run); }
	/** Puts it on. It comes along from now on, until she picks another. Whatever was asleep around it isn't any more, and she gets a moment before it can touch her, the same as when she comes in somewhere. */
	takeTool(): string | null {
		const { run, content } = this, id = this.#tool, fight = run.fight!;
		if (this.near?.does !== 'tool' || !id) return null;
		lendTool(this.#sim, id, run.tool);
		run.tools.push(id);
		run.tool = id;
		run.got = [...(run.got ?? []), id];
		fight.things = fight.things.filter((t) => t.kind !== content.tools[id]!.thing);
		if (fight.kind === 'beyond' || tucked(content.rooms[fight.room]!)) leave(this.#sim, content.rooms[fight.room]!.uses!.find((u) => u.does === 'tool')!);
		if (fight.kind === 'beyond') stirs(this.#sim);
		this.#pressed(() => { for (const e of fight.growth) wake(this.#sim, e); });
		fight.player.safe = Math.max(fight.player.safe, 1);
		return id;
	}
	/** Takes what's in the cabinet, and hangs what she has in there. The one that's found there is hers from then on. */
	swap(): { id: string; first: boolean } | null { return this.near?.does === 'swap' ? swap(this.#sim) : null; }
	/** What's in it. */
	get hung(): string | undefined { return hung(this.content, this.run); }
	/** Down to the place off this station, back up to the platform, or through a door that wasn't open. */
	goDown(): void {
		const { run, content } = this;
		if (this.near?.does !== 'down') return;
		if (run.beyond?.place !== this.here) run.beyond = { place: this.here, seconds: 0, taken: [], rooms: {} };
		run.beyond.left = run.fight!.hearts;
		goIn(content, run, content.beyond[this.here]!.in, null, run.fight!.player);
	}
	/** Returns what she had the use of and hasn't won yet, if that's gone back where it was. */
	goUp(): string | undefined {
		const { run } = this, { fight } = run;
		if (this.near?.does !== 'up') return undefined;
		leaveRoom(run, fight!);
		const back = giveBack(run);
		if (fight!.lights === 'on') run.beyond!.hearts = fight!.hearts;
		// What she left on the platform is where it was.
		const { left = [] } = run.beyond!;
		if (fight!.lights === 'off') { this.#quiet(); run.fight!.hearts = left; } else this.#rest(undefined, left);
		const down = this.content.rooms[run.fight!.room]!.uses!.find((u) => u.does === 'down')!;
		Object.assign(run.fight!.player, { x: down.x, y: down.y + 10, face: 1, safe: 1 });
		// Some stairs come out further down than others.
		keepOut(this.#sim, run.fight!.player, 4);
		return back;
	}
	open(): boolean { return this.near?.does === 'open' && open(this.#sim); }
	/** Puts the padlock on whatever's in reach. It's nothing she has to stand still for. */
	lock(): boolean {
		const s = this.#sim, takes = this.near?.does === 'lock' ? lockable(s) : null;
		if (takes) this.#pressed(() => lock(s, takes.key));
		return !!takes;
	}
	/** Does what the room has for her to do where she's standing, such as throwing a switch. */
	press(): boolean {
		const s = this.#sim, { near } = this, button = near?.does === 'press' ? offered(s) : undefined;
		// Once the boards are off it, going through is another press, and not one straight after.
		if (near?.out) { this.#pressed(() => pry(s)); return true; }
		if (button) this.#pressed(() => press(s, button.here));
		return !!button;
	}
	/** A button's pressed between one step and the next, so it's the next one that this is heard in. */
	#pressed(what: () => void): void {
		const fight = this.run.fight!, { happened } = fight;
		this.#other = { fight, at: fight.time };
		fight.happened = fight.since;
		what();
		fight.happened = happened;
	}
	/** Takes the bar off the door with the rest of them behind it. */
	unbar(): boolean { if (this.near?.does !== 'unbar') return false; letDown(this.run.fight!); stirs(this.#sim); return true; }
	/** Up the steps to the train, or down them again. */
	getOn(): boolean {
		const s = this.#sim, near = this.near, does = near?.does, way = Object.entries(waysFrom(s, s.fight.room)).find(([, door]) => door.train)?.[0];
		if ((does !== 'board' && does !== 'alight') || !way) return false;
		setOff(s.fight, way as Way, near!.steps);
		return true;
	}
	get #keep(): string | undefined { return toTake(this.content, this.run); }
	/** Picks it up. */
	take(): string | null {
		const { run, content } = this, id = this.#keep;
		if (this.near?.does !== 'take' || !id) return null;
		run.carrying.push(id);
		run.fight!.things = run.fight!.things.filter((t) => t.kind !== content.keeps[id]!.thing);
		return id;
	}
	/** What a trip adds to home. Go down on the way and it's all back where she found it. */
	get brought(): string[] { return this.run.end === 'home' ? [...this.run.carrying] : []; }
	/** Throws the switch at home. In the dark the growth comes, and holding out pays. The time toward the next power starts over. A second tap on the same spot is too soon to be her special. */
	throwSwitch(): void {
		const { run } = this, { fight } = run;
		if (!fight || this.near?.does !== 'lights') return;
		if (fight.kind === 'station') { fight.switched = true; return; }
		const on = fight.kind === 'platform', p = fight.player, { things, roam } = fight;
		letGo(p);
		enter(this.content, run, on ? this.#home : this.#room('platform'), this.here, { nextWave: 5, roam, waited: run.paid * 60, player: { ...p, specialWait: Math.max(p.specialWait, 0.6) } });
		// What's at home stays put. What the growth left behind goes with it.
		run.fight!.things = things.filter((t) => t.left === null);
		this.#street();
	}
	/** Uses up one of her skips. Which train it brings is up to whoever has the trains. */
	skip(): boolean {
		const { run } = this;
		if (!run.fight || !atPlatform(run.fight) || run.fight.over || run.skips < 1) return false;
		run.skips--;
		run.log.skipped++;
		return true;
	}
	/** How long she's been walking into some stairs. Not again until she's let go, turned round or walked clear. */
	#onto: { fight: Fight | null; for: number } = { fight: null, for: 0 };
	/** Whether she's walked far enough into the stairs off a platform, or up to a bus, that that's taking them. */
	takes(input: Input): boolean {
		const { fight, phase } = this.run;
		if (!fight || phase !== 'fight' || fight.over) return false;
		// However she got here, a stick that's already held doesn't count.
		if (this.#onto.fight !== fight) this.#onto = { fight, for: Infinity };
		if (!this.#walksIn(input)) this.#onto.for = 0;
		else if (this.#onto.for < Infinity && (this.#onto.for += STEP) >= WALKS_IN) { this.#onto.for = Infinity; return true; }
		return false;
	}
	#walksIn({ x, y }: Input): boolean {
		const fight = this.run.fight!, { near } = this;
		if (near?.does !== 'down' && near?.does !== 'bus') return false;
		const way = near.does === 'bus' ? near.way : near, stairs = way && fight.things.find((t) => this.content.things[t.kind]!.stairs && t.x === way.x && t.y === way.y);
		if (!stairs) return false;
		// Which way they face: into the nearer end of the platform.
		const on = stairs.x > fight.width / 2 ? 1 : -1, { box } = stairs, p = fight.player;
		if (x * on <= 0 || Math.abs(x) <= Math.abs(y)) return false;
		if (!box) return (stairs.x - p.x) * on >= 0 && (stairs.x - p.x) * on <= 30 && Math.abs(p.y - stairs.y) <= 18;
		const short = ((on > 0 ? box[0] : box[2]) - p.x) * on;
		return short >= -2 && short <= 14 && p.y >= box[1] - 6 && p.y <= box[3] + 4;
	}
	/** Takes another weapon or tool, or something she's just bought, at home, finds she can put more up or less, or hears about trouble, wherever the lights are on. */
	getReady(more: { weapon?: string; tool?: string; owns?: string[]; ready?: string[]; alerts?: Run['alerts'] }): void {
		const { run, content } = this, { fight } = run;
		if (!fight || !safe(fight)) return;
		if (more.owns && fight.kind === 'home') {
			const before = gift(this, 'health');
			run.owns = real(content, more.owns);
			const cells = gift(this, 'health') - before;
			run.full += cells;
			run.health = clamp(run.health + cells, 1, run.full);
		}
		if (more.weapon && more.weapon !== run.weapon && fight.kind === 'home' && this.content.weapons[more.weapon]) { run.weapon = more.weapon; letGo(fight.player); }
		if (more.tool && fight.kind === 'home' && this.run.tools.includes(more.tool)) this.run.tool = more.tool;
		if (more.ready) run.ready = [...more.ready];
		if (more.alerts) { run.alerts = more.alerts; this.#back(); }
	}
	/** Hears where buses are running in place of trains. It counts wherever she has the next ride to pick: on a platform, lit or not, or as one stops. A ride that's under way goes on to where it was going. */
	replace(buses: Run['buses']): void {
		const { run } = this;
		if (run.phase !== 'fork' && !(run.fight && (atPlatform(run.fight) || run.fight.kind === 'passage'))) return;
		run.buses = buses.map((stretch) => [...stretch]);
		this.#street();
	}
	/** Whether there's been a bus since this began, so there may be something to take away. */
	#shown = false;
	/** Where she goes up to the street on this platform, if there's a bus from it. */
	get stairs(): Use | null { const { fight } = this.run; return (fight && atPlatform(fight) && this.buses.length > 0 && this.#up(fight)) || null; }
	/** The room some stairs go to that go up to a bus as well, while there is one, and which way she walks onto them. */
	get shared(): { room: string; way: Way } | null { const room = this.stairs?.shares, here = this.#home, lead = room !== undefined && Object.values(this.content.rooms[room]!.leads!).find((l) => l.room === here && l.way); return lead ? { room: room!, way: lead.way! } : null; }
	/** The room she's walking through to this moment, if she is. */
	walksTo(input: Input): string | null { const { run } = this; return run.phase === 'fight' && !run.fight!.over && !run.fight!.raising ? walksTo(this.#sim, input) : null; }
	/** Whether she's walking onto those, so somebody has to ask her which. */
	asks(input: Input): boolean { const { shared } = this; return !!shared && this.walksTo(input) === shared.room; }
	#up(fight: Fight): Use | undefined { return this.content.rooms[fight.kind === 'stop' ? fight.room : this.#home]!.uses?.find((u) => u.does === 'bus'); }
	/** Puts what shows the way up to the street on the platform, or takes it away. */
	#street(): void {
		const { fight } = this.run;
		if (!fight || !atPlatform(fight) || !(this.run.buses.length || this.#shown)) return;
		this.#shown = true;
		const way = this.#up(fight)?.way, there = !!this.stairs;
		// Some stations' way up is something that's there anyway, like an escalator. Only what isn't comes and goes with the buses.
		const here = this.content.rooms[fight.kind === 'stop' ? fight.room : this.#home]!.things, comes = way ? (way.sign ? [way, way.sign] : [way]).filter((w) => !here.some((t) => t.thing === w.thing && t.x === w.x && t.y === w.y)) : [];
		if (!comes.length || fight.things.some((t) => t.kind === comes[0]!.thing) === there) return;
		if (!there) { fight.things = fight.things.filter((t) => !comes.some((w) => w.thing === t.kind)); return; }
		for (const { thing, x, y, box } of comes) place(this.#sim, thing, x, y, undefined, null, box);
		keepOut(this.#sim, fight.player, 4);
	}
	/** Up to the street and onto the bus that's standing there. It leaves as soon as she's on. `seconds` is what the train would take. */
	catch(way: 0 | 1, seconds = 0, by?: string): boolean {
		if ((this.near?.does !== 'bus' && !this.shared) || !this.busTo(way, by)) return false;
		this.#drive(way, seconds, by);
		return true;
	}
	/** How long the bus takes to get where a train would in this many seconds. If nobody knows that, it takes as long as it ever does. */
	#takes(room: string, seconds: number): number { const { times, least, most } = this.content.rooms[room]!.takes!; return seconds > 0 ? clamp(rideLength(seconds) * times, least, most) : least; }
	/** One bus ride. It's as full as a bus gets, so there's no sitting down on one, whatever's lit on the way. */
	#drive(way: 0 | 1, seconds: number, by = ahead(this.#track, this.here, way).at(-1)!): void {
		const { run, content } = this, going = this.busPast(way, by), to = going.at(-1)!, first = run.been.length === 1, room = this.#room('bus', this.here), { load, start } = content.rooms[room]!, trip = `bus/${run.seed}/${[this.here, to].sort().join('/')}`, length = this.#takes(room, seconds);
		run.direction = way;
		run.beyond = null;
		run.train = { trip, service: trip, to: by, voice: settled(trip, Object.keys(content.voices))!, cars: [], loads: [load!], load: load!, at: 0, been: [0], bus: true };
		if (first) run.log.load = load!;
		run.going = going;
		run.hops = [];
		run.phase = 'fight';
		Object.assign(enter(content, run, room, this.#stretch, { length, left: length, nextWave: 1.2, load: content.shifts.loads[load!]!.growth }).fight.player, start);
	}

	/** A hit can land her on the way back up in the middle of a fight, and that isn't her leaving. It's only a moment before it is. */
	#knocks(): void {
		const { room, player: p } = this.run.fight!, up = this.content.rooms[room]!.uses?.find((u) => u.does === 'up');
		if (!up) return;
		if (!this.#within(up)) { if (Math.abs(p.vx) + Math.abs(p.vy) > 3) p.knocked = LANDS; else delete p.knocked; }
		else if (p.knocked && (p.knocked -= STEP) <= 0) delete p.knocked;
	}
	step(input: Input): void {
		const { run } = this;
		if (run.phase !== 'fight') return;
		const s = this.#sim, { fight } = s;
		step(s, input);
		if (fight.kind === 'beyond') { const it = this.#reaches; if (it && !leaves(it)) this.#other = { fight, at: fight.time }; }
		this.#knocks();
		// Hers from the moment whatever had it is dead. The rest is only its train going.
		if (fight.boss?.gone !== undefined && this.content.rooms[this.#home]!.before === fight.room && !this.run.won.includes(this.#home)) win(this, this.#home);
		if (fight.kind === 'platform' && !fight.over && run.paid < 3 && fight.waited > 60 * (run.paid + 1)) { run.paid++; this.#offer('wait', null); return; }
		if (fight.boss?.owes && !fight.over) { run.more = fight.boss.owes; delete fight.boss.owes; this.#offer('boss', null); return; }
		if (!fight.over || fight.ending > 0) return;
		if (fight.over === 'arrived') this.#arrive();
		else if (fight.over === 'boarded') run.phase = 'boarding';
		else if (fight.over === 'walked-down' || fight.over === 'walked-up') { run.direction = fight.over === 'walked-up' ? 1 : 0; run.train = null; if (this.toward(run.direction)) this.#walk(fight.to); else fight.over = null; }
		else if (fight.over === 'lit') this.#light();
		else if (fight.over === 'steady') this.#steady();
		else if (fight.over === 'through') through(this.content, run);
		else if (fight.over === 'crossed') cross(this.content, run);
		else if (fight.over === 'cleared') { run.more = worth(this.content, run.beyond!.place, !!fight.boss).powers; Object.assign(fight, { over: null, boss: null }); fight.player.safe = 1; this.#offer('beyond', null); }
		else this.#lose('down');
	}

	/** Through the doors, onto this train. */
	board(train: Boarding, hops: Hops): boolean {
		const { run } = this;
		if (run.phase !== 'boarding') return false;
		if (!platformOf(run).ways.includes(train.direction) || !rideable(run, this.here, train.direction, train.to).length) {
			// It goes nowhere from this platform, so you're still on the platform.
			const { fight } = run, { top, bottom, below } = fight!;
			fight!.over = null;
			fight!.player.y = below ? bottom - 12 : top + 12;
			delete fight!.below;
			run.phase = 'fight';
			return false;
		}
		const names = carsOf(train), gap = across(atGap(train.trip, names.length, this.#track.stations.indexOf(this.here)), train.direction), at = gap[run.fight!.door ?? 0] ?? gap[0]!, loads = this.loads(train);
		run.train = { trip: train.trip, service: train.service, to: train.to, voice: settled(train.trip, Object.keys(this.content.voices))!, cars: [...train.cars], loads, load: loads[at]!, at, been: [at] };
		run.direction = train.direction;
		if (run.been.length === 1) run.log.load = run.train.load;
		this.#ride(hops, train.cleared);
		return true;
	}
	/** How long a ride to those stops lasts, in seconds, if it takes the real train this many. An alert can make it longer. */
	lasts(seconds: number, stops: readonly string[] = this.run.going): number { const { run, content } = this; return rideLength(seconds) * Math.max(1, ...trouble(run, stops).map((a) => content.shifts.alerts[a.kind]!.ride ?? 1)); }
	/** The lit stations straight ahead, as far as this train goes. Home is always the end of it, and trouble at a station brings the growth back there. */
	#lights({ direction, to }: Pick<Boarding, 'direction' | 'to'> = { direction: this.run.direction, to: this.run.train!.to }): string[] {
		const { run } = this, lights: string[] = [];
		for (const id of rideable(run, this.here, direction, to)) { if (!this.#safe(id)) break; lights.push(id); if (run.homes.includes(id)) break; }
		return lights;
	}
	/** Where a car this full would take her before it stops. */
	#going(load: string): string[] { const lights = this.content.shifts.loads[load]!.lit === 'each' ? [] : this.#lights(); return lights.length ? lights : [this.next!]; }
	/** What clearing a train at the switchboard gets her in a car this full: less growth, and all there is to get only if it's clean, or one more thing left in it if she'd only be sitting there. */
	prize(train: Pick<Boarding, 'direction' | 'to' | 'service' | 'load'>, cleared: number): { less: number; find: string | null } {
		const sits = this.content.shifts.loads[train.load]!.lit === 'sit' && this.#lights(train).length > 0;
		return sits ? { less: 0, find: cleared >= 1 ? leftIn(this.content, train.service, train.load, 1).at(-1)! : null } : { less: Math.min(Math.round(cleared * LESS * 20) / 20, cleared < 1 ? LESS - 0.05 : LESS), find: null };
	}
	/** Something small that's turned up while she's waiting, the same sort as what's lying about in the tunnels. */
	turnsUp(): Found { return look(this.content, this.run, cargo(this.content, null)); }
	#ride(hops: Hops, cleared = 0): void {
		this.run.beyond = null;
		const { run, content } = this, { loads, sit } = content.shifts, load = loads[run.train!.load]!, stretch = this.#stretch, going = this.#going(run.train!.load);
		const each = going.map((_, i) => (typeof hops === 'number' ? hops : hops[i] ?? hops.at(-1) ?? NaN));
		const prize = this.prize({ ...run.train!, direction: run.direction }, cleared);
		if (prize.find) run.found.push(look(content, run, prize.find));
		run.phase = 'fight';
		run.going = going;
		run.hops = typeof hops === 'number' ? [hops] : hops.slice(Math.min(going.length, hops.length - 1));
		if (load.lit === 'sit' && this.#lights().length) {
			const length = clamp(sit.each * going.length, sit.least, sit.most);
			enter(content, run, this.carRoom(), stretch, { calm: true, length, left: length });
			return;
		}
		const length = this.lasts(each.reduce((sum, s) => sum + s, 0));
		enter(content, run, this.carRoom(), stretch, { length, left: length, nextWave: 1.2, load: load.growth * (1 - prize.less), jolt: length * between(run, 0.35, 0.6) });
		if (prize.less) run.log.rooms.at(-1)!.less = prize.less;
	}
	/** The live feed answered just after the doors closed: the ride gets its real length. Ignored once it's under way. */
	retime(seconds: number): void {
		const { fight } = this.run;
		if (fight?.kind !== 'car' || this.run.going.length > 1 || fight.time > 4 || fight.jolt === null || !(seconds > 0)) return;
		const length = this.lasts(seconds);
		fight.jolt *= length / fight.length;
		fight.left += length - fight.length;
		fight.length = length;
	}
	/** Into the tunnel, to the next station that way. Where the line forks it's the one she picked, or the one along the way that's listed first. */
	#walk(to?: string): void {
		const { run, content } = this, up = run.direction === 1, all = this.walks(run.direction), next = to !== undefined && all.includes(to) ? to : all[0] ?? ahead(this.#track, this.here, run.direction)[0]!;
		run.train = run.beyond = null;
		run.going = [next];
		run.phase = 'fight';
		const s = enter(content, run, this.#room('tunnel'), up ? this.here : next), { fight } = s, w = fight.width, options = mix(s);
		Object.assign(fight.player, { x: up ? 20 : w - 20, y: 120 });
		const count = Math.round((11 + farOut(s) * content.shifts.far.tunnel) * content.shifts.kinds[run.kind]!.growth);
		for (let i = 0; i < count; i++) {
			const along = 130 + i / count * (w - 260) + random(run) * 40, kind = pick(run, options);
			if (kind) bring(s, kind, up ? along : w - along, between(run, fight.top + 10, fight.bottom - 6), { asleep: true });
		}
	}

	#arrive(): void {
		const { run, content } = this, { asked } = run.fight!, bus = !!run.train?.bus;
		// How much of the way she rode, if she pulled the cord.
		const rode = bus && asked ? run.going.length / Math.max(run.going.length, this.busPast(run.direction, run.train!.to).length) : 1;
		const fresh = run.going.filter((id) => !run.been.includes(id)), first = run.stops === 0;
		run.at = stand(run.lines, run.at.line, run.going.at(-1)!, run.direction);
		run.stops++;
		run.log.passed += run.going.length - 1;
		run.from = null;
		run.more = 0;
		// Somebody at each lit one has the kettle on, the first time.
		for (const id of fresh) { run.been.push(id); if (run.lit.includes(id)) run.health = Math.min(run.full, run.health + 1); }
		if (!fresh.length) return this.#stopped();
		let left = leftIn(content, run.train?.service ?? null, run.train?.load ?? null);
		if (bus) {
			// Getting off early gets her that much of what's on it, the best left till last. It comes out of the next bus, so it's the same in the end however she breaks up the trip.
			const early = run.early ?? 0, rest = Math.max(0, left.length - early), some = Math.floor(rest * rode);
			left = asked ? left.slice(left.length - some) : left.slice(0, rest);
			if (asked) run.early = early + some; else delete run.early;
		}
		for (const find of left) run.found.push(look(content, run, find));
		const { most, found } = content.shifts.skips;
		if (!(bus && asked) && random(run) < found && run.skips < most) run.skips++;
		// A fuller train has more on it, so it pays more, once. Lit stations gone past on one that doesn't stop pay in pairs. Ask it to stop and an odd one waits for the next, so it comes to the same however she breaks up the trip.
		const { loads, passing } = content.shifts, load = run.train && loads[run.train.load]!, past = load && load.lit !== 'each' ? fresh.filter((id) => run.lit.includes(id)).length : 0, pairs = (run.odd + past) / passing;
		if (bus && asked) run.more = Math.floor((first ? load!.powers : 1) * rode);
		else run.more = (asked ? Math.floor(pairs) : Math.max(first && load ? load.powers : 1, Math.ceil(pairs) + (past ? 0 : 1))) + (first && trouble(run, [this.here]).length ? 1 : 0);
		if (!(bus && asked)) run.odd = asked ? (run.odd + past) % passing : 0;
		if (!run.more) return this.#stopped();
		this.#offer(run.fight!.calm ? 'aboard' : 'stop', first ? run.train?.voice ?? null : null);
	}
	/** Get off or stay on. A train she's only sitting on doesn't stop for her to choose, unless she asked: it goes on into the dark. */
	#stopped(): void {
		const { run } = this, { calm, asked } = run.fight!;
		run.phase = 'fork';
		if (asked) this.getOff();
		else if (calm && this.next && !run.homes.includes(this.here)) this.#ride(run.hops);
	}
	/** Which station comes next on a train she's sitting on, or on a bus, and whether it stops there. Null when she's on neither. */
	get passing(): { station: string; stops: boolean } | null {
		const { run } = this, { fight, going } = run;
		if ((!fight?.calm && fight?.kind !== 'bus') || fight.over) return null;
		const station = going[this.#past]!;
		// A bus is going to the last of them, and it's lit wherever else it goes past.
		if (fight.kind === 'bus') return { station, stops: this.#past === going.length - 1 };
		return { station, stops: run.homes.includes(station) || (fight.asked && station === going.at(-1)) || !rideable(run, station, run.direction, run.train!.to).length };
	}
	/** How many it's been past. They're the same time apart. */
	get #past(): number { const { going, fight } = this.run; return Math.min(going.length - 1, Math.floor((1 - fight!.left / fight!.length) * going.length + 1e-9)); }
	/** Asks it to stop at the next one. On a bus she pulls the cord, and it lets her off there once it's done with the stop it's at, with as much warning as at any other. */
	request(): void {
		const { run } = this, { fight, going } = run;
		if (!fight || !this.passing || this.passing.stops) return;
		const count = this.#past + 1, gone = fight.length - fight.left, { cord } = this.content.rooms[fight.room]!;
		fight.length *= count / going.length;
		Object.assign(fight, { asked: true, left: fight.length - gone });
		if (fight.kind === 'bus' && fight.left < soonest(fight)) fight.length = gone + (fight.left = soonest(fight));
		if (cord) fight.since.push({ type: 'voice', says: cord, x: fight.player.x, y: fight.player.y });
		run.going = going.slice(0, count);
	}
	/** Three powers to pick from, or more if she's bought that. The voice on a train's radio offers its own first. */
	#offer(from: From, voice: string | null): void {
		const { run } = this, { powers } = this.content, open = Object.keys(powers).filter((id) => {
			const p = powers[id]!;
			return !p.hidden && (run.powers[id] ?? 0) < p.max && suits(this, id) && !(p.riding && !run.train && from !== 'wait' && from !== 'beyond');
		});
		const shuffled = open.map((id) => [id, random(run)] as const).sort((a, b) => a[1] - b[1]).map(([id]) => id);
		const together = shuffled.filter((id) => powers[id]!.needs), plain = shuffled.filter((id) => !powers[id]!.needs);
		run.offers = [...together.slice(0, 1), ...plain.filter((id) => powers[id]!.voice === voice), ...plain.filter((id) => powers[id]!.voice !== voice)].slice(0, 3 + gift(this, 'offers'));
		run.from = from;
		run.phase = 'choose';
		if (!run.offers.length) this.#chosen();
	}
	choose(power: string): void {
		const { run } = this;
		if (run.phase !== 'choose' || !run.offers.includes(power)) return;
		run.powers[power] = (run.powers[power] ?? 0) + 1;
		run.log.choices.push({ stop: run.stops, from: run.from!, offered: [...run.offers], took: power });
		const health = this.content.powers[power]!.gives.health ?? 0;
		run.full += health;
		run.health = clamp(run.health + health, 0, run.full);
		this.#chosen();
	}
	#chosen(): void {
		const { run } = this;
		run.offers = [];
		if (run.from === 'wait') run.phase = 'fight';
		else if (--run.more > 0) this.#offer(run.from!, run.stops === 1 ? run.train?.voice ?? null : null);
		else if (run.from === 'beyond' || run.from === 'boss') run.phase = 'fight';
		else this.#stopped();
	}

	/** How full each car of a train is, front to back. */
	loads({ trip, cars, load, loads }: Pick<Boarding, 'trip' | 'cars' | 'load' | 'loads'>): string[] { return loadsOf(Object.keys(this.content.shifts.loads), trip, load, carsOf({ trip, cars }).length, loads); }
	/** The cars she can step into if she stays on, from left to right. */
	get steps(): Step[] {
		const { train, phase, direction } = this.run;
		if (!train || phase !== 'fork') return [];
		// The train goes no farther, or she's on the bus already.
		const all = train.bus || !this.next ? this.buses.filter((b) => b.way === direction) : [], same = train.bus ? [] : all.filter((b) => b.by === train.to), buses = same.length ? same : all;
		if (buses.length) { const load = this.content.rooms[this.#room('bus', this.here)]!.load!; return buses.map(({ by, to }, at) => ({ at, number: null, load, to, by, pays: this.busPast(direction, by).some((id) => !this.run.been.includes(id)), bus: true })); }
		if (!this.next) return [];
		return across(nextCars(train.loads, train.at, train.been), direction).map((at) => { const load = train.loads[at]!, going = this.#going(load), last = going.at(-1)!, [on] = rideable(this.run, last, direction, train.to);
			// A quiet one doesn't stop where the lights do.
			if (this.content.shifts.loads[load]!.lit === 'sit' && this.#lights().length && !this.run.homes.includes(last) && on) going.push(on);
			return { at, number: train.cars[at] ?? null, load, to: going.at(-1)!, pays: going.some((id) => !this.run.been.includes(id)) };
		});
	}
	/** Stay on, in one of those cars, or keep walking, which needs no time. Where the line forks, `to` is the next station she's walking to. */
	ride(hops: Hops = 0, car?: number, to?: string): void {
		const { train, phase } = this.run, { steps } = this;
		if (phase !== 'fork' || !(steps.length || (!train && this.next))) return;
		if (!train) return this.#walk(to);
		const { at, load, bus, by } = steps.find((s) => s.at === car) ?? steps[0]!;
		if (bus) return this.#drive(this.run.direction, typeof hops === 'number' ? hops : hops.slice(0, this.busPast(this.run.direction, by).length).reduce((sum, s) => sum + s, 0), by);
		Object.assign(train, { at, load });
		train.been.push(at);
		this.#ride(hops);
	}
	/** The lights are on, and the platform is somewhere to stand: go on, turn back, or stop for the night. */
	#light(): void {
		const { run } = this;
		if (!run.lit.includes(this.here)) run.lit.push(this.here);
		run.cleared.push(this.here);
		// Whatever was posted here went with the rest.
		fix(run, this.here);
		const { room, lights, player, hearts } = run.fight!, { x, y, face } = player;
		// It's the same place with the lights on, so she's where she was, on the platform or off it, and so is whatever she hasn't picked up. Whatever goes round in there is where it was too.
		if (lights) { run.beyond!.hearts = hearts; Object.assign(goIn(this.content, run, room, null, player, { does: lasting(run.fight!) }).fight.player, { x, y, face }); return; }
		const home = this.#home;
		if (this.content.rooms[home]!.before !== room) return this.#rest({ x, y, face }, hearts);
		// Home, and hers from now on. If she's pushing at an arch as the lights come on, she stays to see them.
		win(this, home);
		if (run.aside) takeBack(this.content, run, true);
		run.health = run.full;
		enter(this.content, run, home, this.here, { nextWave: 5, came: wayIn(this, home), held: 'back' });
		Object.assign(run.fight!.player, { x: x + (this.content.rooms[room]!.part ?? 0), y, face });
	}
	/** The growth's out of there, and she's where she was. What it was in is still there, for as long as she is. */
	#steady(): void {
		const { player: { x, y, face }, hearts } = this.run.fight!, back = this.run.fight!.back!;
		this.#rest({ x, y, face }, hearts);
		if (back.thing) place(this.#sim, back.thing, back.x, back.y);
		this.run.fight!.player.safe = 1;
	}
	/** On a lit platform: whether the growth's back, and where. Nothing happens until she goes to it. */
	#back(): void {
		const { run, content } = this, { fight } = run;
		if (fight?.kind !== 'stop') return;
		const [first] = troubleAt(run, this.here), { at, or } = content.rooms[fight.room]!.nests!, spot = (this.#down && or) || at![0]!;
		fight.back = first ? { ...spot, thing: fight.back?.thing ?? troubleAt(run, this.here).find((a) => a.thing)?.thing ?? null } : null;
	}
	/** Goes for the growth that's back on a lit platform. As many come up with it as would on a ride there. */
	fix(): void {
		const { run, content } = this, was = run.fight!;
		if (was.kind !== 'stop' || !was.back) return;
		const { x, y, face } = was.player, s = enter(content, run, was.room, this.here, { kind: 'station', back: was.back, nextWave: 5 });
		Object.assign(s.fight, { things: was.things, hearts: was.hearts });
		nest(s);
		Object.assign(s.fight.player, { x, y, face, safe: 1 });
		wave(s, swell(s));
	}
	/** Somewhere lit. `from` is where she is, if she's here already, and `hearts` what's lying about. They're all kept clear of whatever wasn't there in the dark. */
	#rest(from?: Pick<Player, 'x' | 'y' | 'face'>, hearts: Fight['hearts'] = []): void {
		const { run } = this;
		run.train = null;
		run.phase = 'fight';
		const was = from && run.fight, s = enter(this.content, run, this.#room('stop', this.here), this.here), { fight } = s, keep = this.#keep, to = (does: Use['does']) => this.content.rooms[fight.room]!.uses?.find((u) => u.does === does), [down, spare, lies] = [to('down'), to('take'), to('tool')], tool = this.#tool;
		if (this.#down) this.#door(s, down!);
		if (!this.#below) {
			if (keep && spare && !inSight(this.content.rooms[fight.room]!)) place(s, this.content.keeps[keep]!.thing!, spare.x, spare.y);
			if (tool && lies && !tucked(this.content.rooms[fight.room]!)) place(s, this.content.tools[tool]!.thing!, lies.x, lies.y);
		}
		if (was) stillBroken(s, was.things);
		Object.assign(fight.player, from ? { x: clamp(from.x, WALL, fight.width - WALL), y: clamp(from.y, fight.top, fight.bottom), face: from.face } : this.content.rooms[fight.room]!.start);
		keepOut(s, fight.player, 4);
		fight.hearts = hearts;
		for (const h of hearts) keepOut(s, h, 4);
		this.#back();
		this.#street();
	}
	/** Leaves it there and goes home, which costs as much as going down. */
	giveUp(): void { if (this.run.phase !== 'over') this.#lose('gave-up'); }
	/** That's the end of the trip. What she hadn't won yet stays where it was. */
	#lose(end: 'down' | 'gave-up'): void { const { run } = this, id = giveBack(run); Object.assign(run, { end, phase: 'over', ...(id && { still: { id, at: this.here } }) }); }
	/** Get off. Home is the end of the shift. A lit station is a rest, even if the growth's back in it: that's hers to go for or leave. A dark one is a fight. */
	getOff(): void {
		const { run } = this;
		if (run.phase !== 'fork') return;
		if (run.homes.includes(this.here)) { run.end = 'home'; run.phase = 'over'; return; }
		if (run.lit.includes(this.here)) return this.#rest();
		run.phase = 'fight';
		if (beyondAt(this.content, this.here)?.lights) { this.#quiet(); guard(this.#sim); } else this.#fight(this.#room('station', this.here));
	}
	/** The way in to the place off this station, where it is on the platform. */
	#door(s: Sim, at: { x: number; y: number }): void { const { door, box, sign } = beyondAt(this.content, this.here)!;
		place(s, shutOut(this.content, this.run)?.door ?? door, at.x, at.y, undefined, null, box && [...box]);
		if (sign) place(s, sign.thing, sign.x, sign.y, undefined, null, [...sign.box]);
	}
	/** The same way in on the platform in the dark, where the fight's on it, grown over like everything else. */
	#shutIn(s: Sim): void {
		const { content } = this, before = content.rooms[this.#room('stop', this.here)]!;
		this.#door(s, before.uses!.find((u) => u.does === 'down')!);
		for (const e of s.fight.growth) keepOut(s, e, content.enemies[e.kind]!.size);
	}
	/** Onto the platform of a dark station whose nests are in a room of their own. It's the one she'll have once it's lit, with the way in on it. Once she's been in, there's nothing else there. */
	#quiet(): void {
		const { run, content } = this, room = content.rooms[this.#room('stop', this.here)]!.before!, { start, uses } = content.rooms[room]!, s = enter(content, run, room, this.here), down = uses!.find((u) => u.does === 'down')!;
		Object.assign(s.fight.player, start);
		this.#door(s, down);
		for (const e of s.fight.growth) keepOut(s, e, content.enemies[e.kind]!.size);
	}
	/** Into a dark station, with nests to burn out, or something bigger. */
	#fight(room: string): void {
		const { run, content } = this, s = enter(content, run, room, this.here), { start } = content.rooms[room]!, { fight } = s;
		Object.assign(fight.player, start ?? { x: 40, y: (fight.top + fight.bottom) / 2 });
		if (content.rooms[room]!.nests) nest(s);
		settle(s);
		if (beyondAt(content, this.here)) this.#shutIn(s);
	}
}
