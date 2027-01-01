import type { TrainHere } from '../drawing/scene.ts';
import type { TrainId } from '../drawing/trains.ts';
import { underway as wakeful } from '../rules/boss.ts';
import { across, atGap } from '../rules/cars.ts';
import { safe, STEP } from '../rules/fight.ts';
import type { Shift, Step } from '../rules/shift.ts';
import { cargo, leftIn } from '../rules/finds.ts';
import { ahead, platformOf, rideable, trackOf } from '../rules/track.ts';
import { runsOf } from '../trains/ways.ts';
import { clockTime, count, list, nextTime } from './words.ts';
import { PlatformClock } from '../trains/platform-clock.ts';
import type { BoardRow, StopTimes } from '../trains/types.ts';
import { PlatformTrains, twins } from './platform.ts';
import type { FeedState } from './railway.ts';
import { aboard } from './rider.ts';
import { Part, SOON } from './part.ts';
import type { Prize } from './switchboard.svelte.ts';

export interface BoardLine { trip: string; to: string; when: string; load: string; /** What it's carrying. */ cargo: string; /** The number on the front, once it's in, if she's looked after it at the switchboard. */ number?: string; here: boolean; /** Which way it leaves on the screen, and on the strip. If it's to the right, it's at the bottom edge, and otherwise at the top. */ right: boolean; /** Whether it's going toward home. */ homeward: boolean }
/** One edge of the platform, and what comes in there: the top, where everything goes left, and then the bottom, where it goes right. */
interface Side { way: 0 | 1; trains: PlatformTrains; /** The trains still to come to it. */ rows: BoardRow[]; /** The two cars at the doorways. */ cars: Car[] }
/** The cars of a train that's come in. */
interface Known { trip: string; cars: string[]; crowds: (string | null)[]; riders: { id: string; at: number }[] }
/** A train due this soon after one that's in comes in right behind it, in milliseconds. */
const BEHIND = 25e3;
/** What's left on the sign before a train that a menu held comes in, in milliseconds. */
const GRACE = 2e3;
/** With nothing due your way for this long, in milliseconds, she's told she can walk. */
const LONG = 10 * 6e4;
/** Past this the board gives the hour it comes and not how long it'll be, in milliseconds. */
const HOUR = 60 * 6e4;
/** A skip won't reach a train later than this, in milliseconds. It's a wait and not a night. */
const FAR = HOUR;
/** Nor is it for a train that's this close, in milliseconds. That one's as good as in. */
const CLOSE = 2e4;
/** Where a train's going once buses have taken over from here. */
const IDLE = 'Not in service';
/** A car to choose, as it's shown on screen. The picture's width is in the page's own pixels. */
export interface Car { at: number; name: string; load: string; /** It's the bus up on the street, and not a car. */ bus?: boolean; /** What's been left behind in it. */ finds?: string; /** What she's got for clearing it at the switchboard. */ prize?: Prize | null; /** Where it stops, if that isn't the next station. */ to?: string; picture?: { src: string; width: number } }
/** The trains at the platform: when they come and go, what's on the sign, which cars they have, and the one she's riding. */
export class Trains extends Part {
	/** The station she's at, by its id. */
	standing = $state<string>(this.game.home);
	readonly clock = new PlatformClock();
	sides = this.#newSides();
	/** When the sign was last worked out. It's done again at once if that's put back. */
	rowsAt = -Infinity;
	/** When the train you're on is at each stop. */
	stops: StopTimes | null = null;
	/** The cars of the last few trains to come in. The one she's on is among them. */
	known: Known[] = [];
	/** The train you're on, as the board had it. */
	riding: BoardRow | null = null;
	/** The ends of the platform you can walk off. There aren't any while the lights are off, or backing away from something would ask her to leave. */
	exits = { down: false, up: false };
	/** Which of those are the way on. She can still walk where there's a bus, but nobody sends her that way. */
	get tunnels() { const { down, up } = this.exits, { buses } = this.game.shift!, on = (way: 0 | 1) => this.game.shift!.walks(way).length > buses.filter((b) => b.way === way).length; return { down: down && on(0), up: up && on(1) }; }
	/** Milliseconds added to the platform's time by skipping the wait. */
	skipped = 0;
	/** Whether the platform's ahead of the real trains or behind them, after a skip or a menu. */
	adrift = $state(false);
	/** What's on the sign. */
	board = $state<BoardLine[]>([]); /** The two cars at the doorways, or the ones to choose from at a stop, from left to right. */ cars = $state<Car[]>([]);
	/** The next train each way, and by each branch, if she can skip to it, and how many skips she has. */
	skippable = $state<BoardLine[]>([]); skips = $state(0);
	/** Where the times come from. After a skip, or a menu that held a train, they're real, and they aren't now. */
	readonly source = $derived(this.game.feed !== 'live' ? 'On the timetable' : this.adrift ? '' : 'Live');
	/** The platform's time: the real one, less however long a menu has held it. */
	get platformNow(): number { return this.clock.time(this.game.now) + this.skipped; }
	get #state(): FeedState { return this.game.moved ? 'timetable' : this.game.railway.state(Date.now()); }
	/** When a train's due, as a board says it. */
	when(row: BoardRow, now: number): string { const { trains } = this.sideOf(row.direction), here = row === trains.row; return here && !trains.coming ? (trains.open ? 'Boarding' : 'Leaving') : trains.row && trains.waiting.includes(row) ? 'Next' : here || row.at - now < 1e3 ? 'Arriving' : row.at - now > HOUR ? clockTime(row.at, this.game.line.timezone) : nextTime(row.at - now); }
	/** Whether the real train you're on still has the next stop ahead of it, give or take a minute. */
	get coming(): boolean {
		const { run, next } = this.game.shift!;
		return !!run.train && !!this.riding?.live && !!next && (this.stops?.get(this.game.stations.indexOf(next)) ?? 0) > Date.now() - 6e4;
	}
	#newSides(): Side[] { return ([0, 1] as const).map((way) => ({ way, trains: this.#newTrains(), rows: [], cars: [] })); }
	/** The one trains going this way come to. */
	sideOf(way: 0 | 1): Side { return this.sides[way]!; }
	/** The one she's nearer to. */
	get #side(): Side { const f = this.game.shift?.run.fight; return this.sides[f && f.player.y > (f.top + f.bottom) / 2 ? 1 : 0]!; }
	came(r: BoardRow): boolean { return this.sideOf(r.direction).trains.came(r); }
	/** Every train that's in now, or held outside. */
	get in(): BoardRow[] { return this.sides.flatMap(({ trains }) => (trains.row ? [trains.row] : trains.waiting)); }
	/** Every train still to come, the soonest first. */
	get rows(): BoardRow[] { return this.sides.flatMap((s) => s.rows).sort((a, b) => a.at - b.at); }
	get busy(): boolean { return this.sides.some((s) => s.trains.busy); }
	#newTrains() { return new PlatformTrains((row) => this.game.scene && this.game.shift ? this.game.scene.reach(this.who(row)) : { ahead: 0, behind: 0 }); }
	/** A train by its cars. Once it's coming in they don't change, whatever the feed says next, so the car you walk into is the one you saw. */
	who(row: BoardRow): TrainId {
		const { trip, direction, load } = row, known = this.known.find((c) => c.trip === trip), { cars, crowds } = known ?? this.game.railway.cars(trip);
		return { trip, direction, cars, riders: known?.riders ?? this.#aboard(row.service, cars), loads: this.game.shift!.loads({ trip, cars, load, loads: crowds }), station: this.game.at };
	}
	/** A car as it's called on screen. Without a number it's where it is in the train. */
	car({ at, number, load }: Pick<Step, 'at' | 'number' | 'load'>): Car { return { at, name: `Car ${number ?? at + 1}`, load: this.game.content.shifts.loads[load]!.name }; }
	/** What there is to find in a car, such as 1 ticket and 2 cards. */
	left(service: string, load: string, had = 0): string { const things = leftIn(this.game.content, service, load), all = things.slice(0, Math.max(0, things.length - had)); return list([...new Set(all)].map((find) => count(all.filter((f) => f === find).length, this.game.content.finds[find]!.one))); }
	/** The two cars at the doorways, from left to right. */
	two(row: BoardRow): Car[] { const { trip, direction, cars, loads, station } = this.who(row); return across(atGap(trip, loads.length, station), direction).map((at) => ({ ...this.car({ at, number: cars[at] ?? null, load: loads[at]! }), prize: this.game.switchboard.prize(row, loads[at]!) })); }
	/** The train on each track, and the next one if it isn't far off. */
	atPlatform(): { train: TrainHere | null; soon: TrainId | null; below?: { train: TrainHere | null; soon: TrainId | null } } {
		if (!this.game.waiting) return { train: null, soon: null };
		const [top, below] = this.sides.map(({ trains: { here, row, waiting }, rows }) => {
			const next = row ?? waiting[0] ?? rows[0];
			return { train: here && { ...here, who: this.who(row!) }, soon: !this.game.closed && next && next.at - this.platformNow < 45e3 ? this.who(next) : null };
		});
		return { ...top!, below };
	}

	/** Whether it's the train she just got off, which has another name if the feed has come or gone since. */
	#rode(r: BoardRow): boolean { const was = this.riding; return !!was && (r.trip === was.trip || twins(was, this.stops?.get(this.game.at), r)); }
	/** The board at this platform at some moment, without the train she came on. */
	due(now: number): BoardRow[] { return this.timed(now).filter((r) => !this.idle(r)); }
	/** The same, with any that buses have replaced. Those still say whether it's day or night. */
	timed(now: number): BoardRow[] { const { ways } = platformOf(this.game.shift!.run); return this.game.railway.board(this.game.at, now, this.game.live, this.game.now).filter((r) => ways.includes(r.direction) && !this.#rode(r)); }
	/** Where a train from here ends up: its last stop, or the one where the buses start. */
	ends(r: BoardRow): number { const { run } = this.game.shift!, last = run.buses.length ? rideable(run, run.at.station, r.direction, this.game.stations[r.to]).at(-1) : undefined; return last ? this.game.stations.indexOf(last) : r.to; }
	/** Whether buses have taken over from here the way a train's going. One that's already in goes nowhere she can, so nobody gets on it. Where the line forks it can be one branch and not the other. */
	idle({ direction, to }: Pick<BoardRow, 'direction' | 'to'>): boolean { return !!this.game.shift!.busTo(direction, this.game.stations[to]); }
	/** The next train each way its trains can go from here, the first to come first. That's one each way, and one more for each branch still ahead. */
	nexts(rows: readonly BoardRow[]): BoardRow[] { return [...new Set(([1, 0] as const).flatMap((way) => runsOf(this.game.line).flatMap((run) => (run.includes(this.game.at) && rows.find((r) => r.direction === way && run.includes(r.to))) || [])))]; }
	/** The ones there's room for on the sign, soonest first. Where the line forks, every way on that has a train coming gets a row before any has two. */
	#fits(all: readonly BoardRow[], room: number): BoardRow[] {
		if (runsOf(this.game.line).filter((run) => run.includes(this.game.at)).length < 2) return all.slice(0, room);
		const first = new Set(this.nexts(all)), on = [...all.filter((r) => first.has(r)), ...all.filter((r) => !first.has(r))].slice(0, room);
		return all.filter((r) => on.includes(r));
	}
	/** A train as the board has it. */
	#line(now: number) { return (r: BoardRow): BoardLine => { const here = r === this.sideOf(r.direction).trains.row, idle = this.idle(r); return { trip: r.trip, to: idle ? IDLE : this.game.line.stations[this.ends(r)]!.name, when: this.when(r, now), load: this.game.content.shifts.loads[r.load]!.name, cargo: idle ? '' : this.game.content.finds[cargo(this.game.content, r.service)]!.board, number: here ? this.game.switchboard.switches?.numbers[r.service] : undefined, here, right: r.direction === 1, homeward: this.homeward(r.direction, this.game.stations[r.to]) }; }; }
	/** Whether a train from here goes toward home, or toward where she'd change for it. `to` is where it ends, if the line forks. */
	homeward(way: 0 | 1, to?: string): boolean { const { run } = this.game.shift!, next = this.game.beside(way, to); return !!next && run.out[next]! < run.out[run.at.station]!; }
	/** How much later it could be on the platform, in milliseconds, with the next train still to come in. */
	#spare(): number {
		if (this.busy) return 0;
		const now = this.platformNow, all = this.due(now), next = this.sides.flatMap(({ way, trains }) => { const r = all.find((r) => r.direction === way && !trains.came(r)); return r ? [r.at - trains.takes(r) * 1e3] : []; });
		return next.length ? Math.max(0, Math.min(...next) - now - GRACE) : Infinity;
	}
	/** Makes up the time a menu held, as far as it can without losing a train that was due while it was up. */
	#catchUp(): void {
		if (this.clock.lag(this.game.now) && !(this.game.beyond && this.due(this.platformNow).some((r) => r.trip === this.promised))) this.clock.give(this.#spare());
	}
	/** The last train a menu held while she was beyond a station. Up to that one they stay as far off as they were, because she still has to climb up. */
	promised: string | null = null;
	/** What time it'll be on the platform once the menu that's up is closed. */
	get after(): number { return this.platformNow + Math.min(this.clock.lag(this.game.now), this.#spare()); }
	/** Whether the platform isn't on real time, after a skip or a menu. */
	get #off(): boolean { return this.skipped > 0 || this.clock.lag(this.game.now) > 1e3; }
	/** The real trains, coming and going while you hold the platform. */
	platform(): void {
		let now = this.platformNow;
		const { run } = this.game.shift!;
		if (Math.abs(now - this.rowsAt) > 1000) {
			this.#catchUp();
			this.rowsAt = now = this.platformNow;
			const kind = this.game.railway.kind(this.timed(now), now);
			this.game.alerts.reroute();
			const all = this.due(now);
			for (const s of this.sides) s.rows = all.filter((r) => r.direction === s.way && !s.trains.came(r));
			const here = this.in, rows = this.rows, first = rows[0];
			// The last train goes while you're standing here, or the first one has been.
			if ((kind === 'owl') !== (run.kind === 'owl') && !here.length) { this.game.shift!.turn(kind); this.game.kind = kind; this.game.forget(); }
			// With the lights on nothing's started, so it's whatever shift the clock says.
			else if (kind !== run.kind && safe(run.fight!) && !here.length) { this.game.shift!.turn(kind); this.game.kind = kind; }
			// The first train of the day is still the night's: the sign's back on and it comes in.
			this.game.closed = !this.game.between && run.kind === 'owl' && !here.length && !(first && first.at - now < SOON);
			this.game.first = this.game.closed && first ? clockTime(first.at, this.game.line.timezone) : '';
			// Down toward the start of the line and up toward the end of it, wherever there's another station that way.
			const ends = safe(run.fight!) && this.game.waiting, toward = (way: 0 | 1) => ends && !!this.game.shift!.toward(way), long = (way: 0 | 1) => toward(way) && (this.game.closed || ![...here, ...rows].some((r) => r.direction === way && r.at - now < LONG));
			this.exits = { down: toward(0), up: toward(1) };
			// The way up comes first, but not while there's a train to get on. Once she knows it she's told nothing, because the tunnel isn't the way on.
			const bused = !!this.game.alerts.buses.length && !this.game.save.seen.includes('stairs');
			if (!bused && this.game.shown === 'stairs') this.game.forget();
			if (!this.game.waiting) { if (this.game.shown === 'tunnel' || this.game.shown === 'stairs' || this.game.shown === 'gate') this.game.forget(); } else if (this.game.house.gate) this.game.teach('gate'); else if (bused) { if (!here.length) this.game.teach('stairs'); } else if (!this.game.alerts.buses.length && (long(0) || long(1))) this.game.teach('tunnel'); else if (this.game.shown === 'tunnel') this.game.forget();
			// With one in, the one right behind it is on the sign too. It's held outside until the platform's clear.
			// Where the buses run takes up two lines, so there's one train fewer.
			const stands = this.sides.some((s) => s.trains.row), behind = this.sides.find((s) => s.trains.row && s.trains.waiting.length)?.trains.waiting[0] ?? rows.find((r) => r.at - now < BEHIND);
			const list = this.game.closed || this.game.between ? [] : stands ? [...here, ...(behind ? [behind] : [])] : this.#fits([...here, ...rows], this.game.alerts.shuttle ? 2 : 3);
			// Far enough ahead, the feed runs out and it's the timetable again.
			this.game.feed = list.length && !list[0]!.live ? 'timetable' : this.#state;
			this.adrift = this.#off;
			this.game.alerts.warn();
			this.standing = this.game.stations[this.game.at]!;
			const line = this.#line(now);
			this.board = list.map(line);
			const sooner = this.nexts(rows).filter((r) => r.at - now > CLOSE && r.at - now < FAR).sort((a, b) => a.at - b.at);
			this.game.switchboard.offer(here, rows, now);
			this.skippable = this.game.waiting && run.skips && !this.game.closed && !here.length ? sooner.map(line) : [];
			// How full its cars are is settled as it comes in. She may have been at the map, which asks about something else.
			if (!this.game.closed && first && first.at - now < 45e3 && !this.game.moved) void this.game.railway.look(Date.now(), 6e4);
		}
		const near = this.#side;
		for (const side of this.sides) {
			const { trains } = side, idle = !!trains.row && this.idle(trains.row), what = trains.step(STEP, now, side.rows, (r) => this.idle(r));
			if (what === 'coming') { this.#comes(trains.row!); side.cars = this.two(trains.row!); this.rowsAt = this.game.switchboard.awaitedAt = -Infinity; if (side !== near || !this.game.waiting) this.game.sounds.play('across'); if (!this.game.waiting && !idle) this.game.say(`${this.game.line.stations[this.ends(trains.row!)]!.name} train is arriving`, 3); }
			if (what === 'closing' || what === 'passes') side.cars = [];
			if (what === 'open') { this.rowsAt = -Infinity; this.game.sounds.play('doors'); const says = (s: Side) => `${this.game.line.stations[this.ends(s.trains.row!)]!.name} train`; this.game.say(this.sides.some((s) => s !== side && s.trains.open && this.game.message === says(s)) ? 'Trains both ways' : says(side), 1.6); if (this.game.waiting) this.game.teach('doors'); }
			if (what === 'closing') { this.game.sounds.play('doors'); this.game.message = ''; this.rowsAt = -Infinity; if (idle) this.game.say(IDLE, 3); }
			// With both in, it's the one she's by.
			if (trains.closes < 4 && this.game.message !== 'Doors closing' && (side === near || !near.trains.open)) this.game.say('Doors closing', 4);
		}
		if (this.game.waiting) this.lists();
	}
	/** Puts the cars at the doorways on the sign. */
	lists(): void {
		const near = this.#side, { cars } = near.cars.length ? near : this.sides.find((s) => s.cars.length) ?? near;
		if (cars !== this.#listed) { this.cars = this.#listed = cars; this.beside = (cars.length && this.sides.find((s) => s.cars === cars)!.trains.row?.trip) || ''; }
	}
	/** Which of the trains on the sign those are: the one nearer to her. */
	beside = $state('');
	/** The cars the sign has on it. */
	#listed: Car[] = [];
	/** Which cars a train has is settled as it comes in. */
	#comes(row: BoardRow): void { const { cars, crowds } = this.game.railway.cars(row.trip); this.known = [{ trip: row.trip, cars, crowds, riders: this.#aboard(row.service, cars) }, ...this.known].slice(0, 4); }
	/** Beyond a station, for the sign by the way up: the next few trains. Returns whether one is going over this moment. */
	under(): boolean {
		if (Math.abs(this.platformNow - this.rowsAt) > 1000) this.#catchUp();
		const now = this.platformNow, { run } = this.game.shift!, { uses, unlisted } = this.game.content.rooms[run.fight!.room]!, up = uses?.find((u) => u.does === 'up'), sign = !!up && !(unlisted && run.fight!.nests) && Math.abs(run.fight!.player.x - up.x) < 90 && !run.fight!.rush && run.fight!.boss?.wakes !== null && !wakeful(run.fight!);
		if (Math.abs(now - this.rowsAt) <= 1000 && sign === this.#reading) return false;
		this.#reading = sign;
		const last = this.overhead, all = this.due(now), kind = this.game.railway.kind(this.timed(now), now), line = this.#line(now);
		this.rowsAt = now;
		for (const s of this.sides) s.rows = all.filter((r) => r.direction === s.way);
		if (kind !== run.kind) { this.game.shift!.turn(kind); this.game.kind = kind; }
		this.game.closed = sign && kind === 'owl' && !(all[0] && all[0].at - now < SOON);
		this.game.first = this.game.closed && all[0] ? clockTime(all[0].at, this.game.line.timezone) : '';
		this.game.feed = all[0] && !all[0].live ? 'timetable' : this.#state;
		this.adrift = this.#off;
		this.standing = this.game.stations[this.game.at]!;
		this.board = sign && !this.game.closed ? all.slice(0, 3).map(line) : [];
		this.overhead = { at: now, rows: all };
		// One that went while a menu was open is long gone.
		return !!last && now - last.at < 5000 && last.rows.some((r) => r.at > last.at && r.at <= now);
	}
	/** Whether she's near enough to the sign to read it. Farther off it would only be in the way, and so it would with a boss there, asleep or not, or in a room that says so until there's nothing left to burn. */
	#reading = false;
	/** The trains as they were a second ago. One that was still to come then, and isn't now, is overhead. */
	overhead: { at: number; rows: BoardRow[] } | null = null;
	/** Asks which train to skip to. Which cars it has is settled as it comes in, straight after, so that's the time to find out. */
	skip(): void {
		if (this.game.screen !== 'play' || !this.skippable.length) return;
		this.game.stop('skip');
		if (!this.game.moved) void this.game.railway.look(Date.now());
	}
	/** Moves the platform's clock on to just before a train, and uses up a skip. The trains in between go by without stopping. */
	skipTo(trip: string): void {
		if (this.game.screen !== 'skip' || !this.game.settled) return;
		const shift = this.game.shift!, asked = this.rows.find((r) => r.trip === trip);
		// It lands as the train starts to come in, when the platform has hold of it whatever the feed says next.
		// The menu can be open for a while, and the real one moves meanwhile. It may be late, gone, or back under its other name.
		const next = this.due(this.platformNow).find((r) => r.trip === trip || r.service === asked?.service), trains = next && this.sideOf(next.direction).trains, early = trains && !trains.row && !trains.came(next) ? next.at - this.platformNow - trains.takes(next) * 1e3 : 0;
		if (early > 0 && shift.skip()) {
			this.skipped += early;
			// It's the one she's going for, so that's which way.
			if (this.game.switchboard.switches) this.game.switchboard.awaits(next!.service);
			this.skips = shift.run.skips;
			this.skippable = [];
			this.rowsAt = -Infinity;
			// Both, so one that's used is gone even if the camp is dropped.
			this.game.save.skips = this.skips;
			if (this.game.camping) this.game.save.camp = shift.camp();
			this.game.keep();
		}
		// Last, so nothing comes up that could waste it.
		this.game.resume();
	}

	/** How long the real train takes to each stop from here on, as far as it goes. */
	hops(direction: 0 | 1, around: number, to?: string): number[] {
		const { run } = this.game.shift!, stops = [run.at.station, ...ahead(trackOf(run), run.at.station, direction, to)].map((id) => this.game.stations.indexOf(id));
		return stops.slice(1).map((next, i) => this.game.railway.seconds(stops[i]!, next, this.stops, around));
	}
	/** A trip's starting, or she's home with nothing started. */
	newShift({ run }: Shift): void {
		this.clock.reset();
		this.skipped = 0;
		this.skips = run.skips;
		this.riding = this.stops = null;
	}
	#hadBy: string | null = null;
	/** She's in another room. Up the stairs and down again, it's the same platform with the same trains. */
	clear(): void {
		const by = this.game.platformBy;
		if (!by || by !== this.#hadBy) this.sides = this.#newSides();
		this.#hadBy = by;
		this.#listed = [];
		this.rowsAt = -Infinity;
		this.exits = { down: false, up: false };
		Object.assign(this, { board: [], cars: [], beside: '', skippable: [] });
	}
	get onPlatform(): boolean { return this.game.waiting && !this.game.closed; }
	/** She was away so long that whatever was in has left. */
	gone(): void { for (const s of this.sides) { s.trains.left(); s.cars = []; } this.cars = this.#listed = []; this.letGo(); }
	/** Puts the platform on real time, whatever was held or skipped. */
	letGo(): void { this.clock.reset(); this.skipped = 0; for (const s of this.sides) s.trains.forget(this.game.now); }
	/** What's riding a train, and in which car. */
	#aboard(service: string, cars: string[]): { id: string; at: number }[] {
		const day = this.game.day, running = [...new Set([...this.game.hers, this.game.line.id])].flatMap((id) => this.game.railwayOf(id).running(Date.now()));
		return Object.entries(this.game.content.keeps).flatMap(([id, keep]) => { const at = keep.rides && !keep.hidden && !this.game.save.has.includes(id) ? aboard(id, day, { service, cars }, running) : null; return at === null ? [] : [{ id, at }]; });
	}
}
