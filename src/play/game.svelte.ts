import type { Art } from '../art/check.ts';
import { art, later } from '../art/index.ts';
import { mapOf, numbersOf, published, rails, type World } from '../content/index.ts';
import type { Line } from '../content/types.ts';
import { Scene } from '../drawing/scene.ts';
import type { Clear } from '../drawing/view.ts';
import { CLIMB } from '../drawing/stairs.ts';
import { beyondAt, toTake } from '../rules/beyond.ts';
import { nameless, seen, vigor } from '../rules/boss.ts';
import { build, given, pieces } from '../rules/builds.ts';
import { fromWater } from '../rules/surroundings.ts';
import { atPlatform, dashes, leaving, safe, STEP, overrun } from '../rules/fight.ts';
import { gift } from '../rules/hits.ts';
import { offOf, roomFor } from '../rules/home.ts';
import { report } from '../rules/report.ts';
import { fallsShort } from '../drawing/hose.ts';
import { spraying } from '../rules/hose.ts';
import { doorways, stuck } from '../rules/parts/doors.ts';
import { crowded, ends, middle } from '../rules/parts/ends.ts';
import { seenTo } from '../rules/parts/locks.ts';
import { stills } from '../rules/parts.ts';
import { hers, stillThere, yours } from '../rules/loan.ts';
import { Shift } from '../rules/shift.ts';
import { byZone, type Found, kept, pocket, type Purse } from '../rules/finds.ts';
import { armed } from '../rules/shop.ts';
import type { Camp, Fight, Run } from '../rules/state.ts';
import { ahead, onward, reach, trackOf } from '../rules/track.ts';
import { runsOf } from '../trains/ways.ts';
import { clockTime, list, money, nextTime } from './words.ts';
import { MbtaFeed } from '../trains/mbta.ts';
import { sky } from '../trains/daylight.ts';
import { HOLD } from '../trains/platform-clock.ts';
import type { ShiftKind } from '../trains/shift.ts';
import { TimetableStore } from '../trains/timetable-store.ts';
import { type Choice, Controls } from './controls.ts';
import { Deliveries } from './deliveries.ts';
import { type Going, Soundtrack } from './music.ts';
import { type Dot, dots, due, type FeedState, Railway, stillOut, Subway, trainsAt } from './railway.ts';
import { dayOut } from './rider.ts';
import { Reports } from './reports.ts';
import { anew, deviceStore, forgets, note, type Save, Tab, TRY } from './save.ts';
import { Sounds } from './sound.ts';
import { Speaker } from './speaker.ts';
import { rough, withBosses } from './trial.ts';
import { asked } from './look.ts';
import { WallMap } from './wall-map.svelte.ts';
import type { OnMap } from '../map/paint.ts';
import { SETTLE, SOON, testing } from './part.ts';
import { TestPage } from './test-page.svelte.ts';
import { Alerts } from './alerts.svelte.ts';
import { House } from './house.svelte.ts';
import { Trains } from './trains.svelte.ts';
import { Switchboard } from './switchboard.svelte.ts';
import { Downloads } from './downloads.svelte.ts';

export type Screen = 'notice' | 'map' | 'weapons' | 'machine' | 'camp' | 'read' | 'books' | 'lamps' | 'lit' | 'skip' | 'play' | 'got' | 'paused' | 'choose' | 'fork' | 'walk' | 'end' | 'version' | 'trial' | 'rooms' | 'switchboard' | 'bus' | 'stairs' | 'anew' | 'late';
/** What the button by something on a lit platform says. */
const USES = { map: 'Map', weapons: 'Workbench', machine: 'Fare machine', lights: 'Lights off', camp: 'Camp', read: 'Read', books: 'Books', lamps: 'Lamps', take: 'Take home', tool: 'Pick up', down: 'Go down', up: 'Go up', open: 'Open', build: 'Build', fix: 'Clear it', bus: 'Shuttle bus', lock: 'Lock it', press: 'Press it', unbar: 'Take the bar off', board: 'Get on', alight: 'Get off', swap: 'Take' } as const;
/** With this long to go to the next stop, it asks what's posted, so the answer's there when she is. In seconds. */
const STOPPING = 6;
/** How long she pushes at the end of the platform before she's asked about walking, in seconds. The map at home is right beside it. */
const PUSH = 0.2;
/** Seconds between the lights being on and being told so. It's time to see it. */
const SINKS = 1.2;
/** How long the music makes way for the brakes, from the first beep, in seconds. */
const BRAKES = 1.7;
/** And for how long when it comes to a stand. */
const STANDS = 1.2;
/** How often the music looks at where the trains are, in milliseconds. */
const GLANCE = 5e3;
/** Hints are shown until they've done their job, then never again. */
const HINTS = {
	move: 'Left thumb to move.',
	keys: 'Arrow keys to move.',
	stop: 'Stop to attack.',
	doors: 'Walk through the doors to board.',
	brake: 'Stand still when the train brakes.',
	tunnel: 'Walk off the end of the platform.',
	stairs: 'Take the stairs up to the bus.',
	asleep: 'Dashing wakes the growth.',
	fire: 'Get in the water.',
	turn: 'Shut the empty one. It\'s free, and they turn back.',
	rider: 'Each cut takes one off the train.',
	screen: 'Dash into the screens.',
	lock: 'Stand by a door to lock it.',
	gate: 'Your key opens the gate.'
} as const;
type Hint = keyof typeof HINTS;
/** What a room says about something in it is in its own file. This is what that's kept as once she knows it. `left` is the card that says there are things lying about at the stations. */
type Told = `room ${string}` | 'left';
/** How long she's told about the screens for, in seconds. She can win without them, so it doesn't wait until she's done it. */
const ONCE = 6;
/** How near the gate she can see for herself what the key's for. */
const BY_GATE = 110;
/** How many rows of the art a hint takes up at the bottom of the screen, counting what's under it. */
const HINT = 25;
/** What's left to do at home once the nests are gone. */
const GET = 'Get the lights';
/** How big a car's picture gets on a button. Any bigger and two of them don't fit beside each other on a laptop. */
const CAR = 3;
/** What a game is made of. All the rest is worked out from these, so they come before anything in `Game`. */
class Made {
	readonly world: World; readonly art: Art; readonly deliveries: Deliveries;
	constructor(world: World, art: Art, deliveries: Deliveries) { this.world = world; this.art = art; this.deliveries = deliveries; }
}
/** One game: home, and each trip out from it. It joins the rules, the trains, the drawing and the player. The screens only read it. */
export class Game extends Made {
	readonly home = this.world.home.station;
	readonly content = testing() ? rough(withBosses(this.world.content)) : this.world.content;
	/** The line she's on. It's home's, until a trip takes her to another. */
	line = $state.raw(this.world.lines.get(this.world.home.line)!.line);
	/** Every line, as the rules want them. */
	readonly rails = Object.fromEntries([...this.world.lines].map(([id, folder]) => [id, rails(folder)]));
	readonly homeName = this.name(this.home);
	readonly controls = new Controls();
	/** Set by the page, so a controller can work its buttons. */
	onmenu: ((choice: Choice) => void) | null = null;
	/** The room this page was opened to look at, if it was. */
	readonly #asked = testing() ? asked(this.content, this.world.lines, this.home, location.search) : null;
	/** A page like that never touches a save, not even the test page's. */
	readonly store = this.#asked ? forgets() : deviceStore();
	/** The ?test page sends none. */
	readonly #reports = testing() ? null : new Reports(this.store);
	stations = this.rails[this.line.id]!.stations;
	/** Every line anyone's looked at, home's among them. They ask the MBTA together. */
	readonly #railways = new Map<string, Railway>();
	readonly #feed = new MbtaFeed();
	/** The map with her lines open on it, and every train on it at once. */
	#lines = mapOf(this.world); #subway = this.#everywhere();
	readonly #speaker = new Speaker();
	readonly sounds = new Sounds(this.#speaker, this.content.sounds);
	readonly #music = new Soundtrack(this.#speaker);
	/** Where the trains are, for the music, and when it last looked. */
	#out: Pick<Dot, 'at' | 'direction'>[] = []; #outAt = -Infinity;
	scene: Scene | null = null;
	shift: Shift | null = null;
	/** The last one that ended, and has been paid. */
	#over: Shift | null = null;
	/** The tunnel she's pushing toward, and for how long, so she's asked once each time she heads for it. And the one she's said yes to. */
	#toward: 0 | 1 | null = null; #pushed = 0; #sure: { way: 0 | 1; to: string } | null = null;
	/** Where she'd be walking to, and when a train goes there instead. Where the line forks there's more than one. */
	walk = $state<{ way: 0 | 1; all: { id: string; to: string; homeward: boolean; when: string }[] } | null>(null);
	#settling: ReturnType<typeof setTimeout> | undefined;
	#message = 0; newsLeft = 0; #voiceLeft = 0; #tape: { fight: Fight; left: number } | null = null;
	#before = 0; owed = 0;
	/** Milliseconds added to the real time, when trying another hour. */
	moved = $state(0);
	shown: Hint | Told | null = null;
	/** What she was last told about something in a room, where, and whether being told is all there is to it. */
	#hinted: { fight: Fight; as: Told; once: boolean } | null = null;
	/** How long that's been up, in seconds of the fight. */
	#upFor = 0;
	screen = $state<Screen>('play');
	/** The lights are on, so there's nothing to fight. And what she could use from here, as its button says it. */
	safe = $state(true); near = $state(''); /** That's nothing that has to be done now. */ quiet = $state(false); /** What it works is up where the board hangs, so that's put away. */ high = $state(false); /** It's the way out, with something still to fight. */ early = $state(false); /** Where pulling the cord would get her off, for its button. */ pulls = $state('');
	/** The hint that's up goes along the top, because she'd be behind it. */ above = $state(false);
	/** There's a train in along the bottom of the screen, so nothing else should be down there. */
	low = $state(false); /** She's off the platform, so the sign hangs at the right. Every way back is at the left or in the middle, and she'd be behind it. */ off = $state(false); /** The side doors open in here, so the big words keep clear of them. */ sided = $state(false);
	/** She's out on a trip, or something has happened since she was last fresh. Either way there's something to give up. */
	away = $state(false); begun = $state(false);
	/** Whether the menu has been up long enough to press. */
	settled = $state(true);
	/** The ?test page has a save of its own, and never so much as looks at the real one. Whatever's tried there goes on after a reload. */
	readonly #slot = testing() ? TRY : undefined;
	readonly #tab = new Tab(this.store, this.#slot);
	save = $state(this.#saved());
	/** Its jobs, each in a file of its own. They come after the save, because some of them start from what's in it. */
	readonly trains = new Trains(this);
	readonly alerts = new Alerts(this);
	readonly switchboard = new Switchboard(this);
	readonly house = new House(this);
	readonly downloads = new Downloads(this);
	readonly test = new TestPage(this);
	/** Whether the last save will still be there tomorrow. */
	kept = $state(true);
	feed = $state<FeedState>('looking'); kind = $state<ShiftKind>('day');
	/** The map at home, and what's on it: the trains, and the next one each way from here. They're brought up to date every second. */
	readonly map = new WallMap(this.#lines, this.home);
	dots = $state<OnMap[]>([]); ways = $state<{ to: string; when: string }[]>([]);
	/** What's on screen during a fight. */
	title = $state(''); /** What the train has to say. */ voice = $state(''); /** A recording that's playing. It has the sign to itself, trains and all, until it's over or she's gone. */ aloud = $state(''); progress = $state(0); /** Something's holding the doors, so it's not getting any nearer, and this is what the train has to say about it. */ stuck = $state('');
	message = $state(''); hint = $state(''); /** What she's just found, where there's no other screen to say it on. */ news = $state('');
	/** The last train's gone, and when the first one comes. */
	closed = $state(false); first = $state('');
	/** Whether the title is a boss's name, and whether what's about to hit runs all along the floor, which the buttons would be in the way of. */
	boss = $state(false); sweeping = $state(false);
	/** Whether there's one up at the windows, or there was. Its name goes along the bottom so they can be seen, and so does whatever the train says. */
	atWindows = $state(false);
	/** A pair of doors that's about to open, or has, where she can't see it: which side it's off, and whether something's holding it. */
	doors = $state<{ side: 'left' | 'right'; open: boolean; held: boolean }[]>([]);
	waits = $state({ dash: 0, special: 0, bait: 0 }); /** They aren't filling up, because nothing is. */ halted = $state(false);
	/** How many dashes she has now, and how many she could have. */
	dashes = $state({ now: 1, most: 1 });
	/** For the screens between fights. */
	offers = $state<string[]>([]); here = $state(''); hereLit = $state(false); hereHome = $state(false); homely = $state(''); leftHere = $state(false); hereAlert = $state(''); nextAlert = $state(''); next = $state(''); ride = $state(''); aboard = $state(false); /** Nothing goes any farther from here. */ last = $state(false); /** The stations that are next, on foot. */ onFoot = $state<{ id: string; name: string }[]>([]); from = $state<Run['from']>(null);
	ended = $state({ home: false, left: true, dark: '', trains: true, stops: 0, killed: 0, cleared: [] as string[], kept: [] as string[], lost: false, still: '' });
	/** What's in her hands while it isn't hers yet. */
	lent = $state<{ tool: string | null } | null>(null);
	/** What she has in her hands, hers or not. On a test link that isn't what's in the save. */
	held = $state('');
	get arm(): string { return this.held || this.save.weapon; }
	/** The tool she's just picked up, and whether what it does goes on the left of her or the right. */
	got = $state<{ name: string; text: string; thing: string; left: boolean } | null>(null);
	/** How many powers she's still to take here, and the one she's just taken. */
	more = $state(1); took = $state('');
	/** What turned up at this stop, what she has on her, and what's at home. */
	found = $state(''); pockets = $state<string[]>([]);
	/** The piece of home she's standing where she'd put, what it costs, and whether she can have it. */
	plan = $state<{ id: string; name: string; cost: string; wants: string; ready: boolean } | null>(null);

	/** `world` and `drawings` are the published ones, unless a test has made its own. `deliveries` bring the rest of the drawings. */
	constructor(world: World = published, drawings: Art = art, deliveries = new Deliveries(drawings, later)) {
		super(world, drawings, deliveries);
		this.railwayOf(this.line.id);
		this.#listen();
	}

	/** A line's trains, from the first time anyone looks. */
	railwayOf(id: string): Railway {
		const known = this.#railways.get(id);
		if (known) return known;
		const { line, timetable } = this.world.lines.get(id)!, store = new TimetableStore(line, timetable, this.store, undefined, '../'), railway = new Railway(line, this.#feed, store, () => this.hers.map((id) => this.railwayOf(id)));
		this.#railways.set(id, railway);
		void store.refresh(Date.now());
		return railway;
	}

	#everywhere(): Subway { return new Subway(this.#lines.runs.map((r) => ({ id: r.route, stations: r.stations })), this.#feed); }
	/** The lines she can ride: home's own, and any she has a room for. */
	get hers(): string[] { return [...new Set([this.world.home.line, ...this.#won.flatMap((id) => { const room = this.content.rooms[id]; return room?.line && !room.hidden ? [room.line] : []; })])]; }
	/** For testing: a line that's open on the map as well. */
	also: string | null = null;
	/** The lines that are open on the map. */
	get charted(): string[] { return [...new Set([...this.hers, ...(this.also ? [this.also] : [])])]; }
	/** She's at the map. A line she's brought home since the last time is open on it now. */
	unfold(): void {
		const hers = this.charted, open = new Set(this.#lines.runs.flatMap((r) => (r.open ? [r.line.id] : [])));
		if (open.size !== hers.length || hers.some((id) => !open.has(id))) { this.#lines = mapOf(this.world, hers); this.#subway = this.#everywhere(); }
		this.map.open(this.#lines, this.line.id);
	}
	/** The trains on the line she's on. */
	get railway(): Railway { return this.railwayOf(this.line.id); }
	/** Puts her on a line, and what was said about the last one away. */
	#onto(id: string): void {
		if (id === this.line.id) return;
		this.line = this.world.lines.get(id)!.line;
		this.stations = this.rails[id]!.stations;
		this.alerts.list = this.alerts.posted = [];
		this.#outAt = -Infinity;
	}

	/** The shift as the rules have it. The screens don't need it, but tests do. */
	get run(): Run | null { return this.shift?.run ?? null; }
	/** The stations on this line that are lit. */
	get lit(): string[] { return this.line.stations.map((s) => s.id).filter((id) => this.save.lit.includes(id)); }
	/** The station you're at, or home, by its place in the list. */
	get at(): number { return this.stations.indexOf(this.shift?.here ?? this.home); }
	/** The next station that way, whichever platform she's on, or undefined at the end of the line. Where the line forks it's the one on the way to `to`. */
	beside(way: 0 | 1, to?: string): string | undefined { const { run } = this.shift!; return ahead(trackOf(run), run.at.station, way, to)[0]; }
	/** Every station that's next, that way. */
	nextTo(way: 0 | 1): string[] { const { run } = this.shift!; return onward(trackOf(run), run.at.station, way).map((by) => this.beside(way, by)!); }
	get now(): number { return Date.now() + this.moved; }
	/** Live trains, unless it's pretending to be another hour. After skipping the wait they're still the real ones, only sooner. */
	get live() { return this.moved ? null : this.railway.live(Date.now()); }
	/** Any station's name, whichever line it's on. */
	name(id: string): string { return [...this.world.lines.values()].flatMap((l) => l.line.stations).find((s) => s.id === id)!.name; }

	/** Starts drawing. `calm` is for people who ask their device for less movement. */
	start(canvas: HTMLCanvasElement, calm: boolean): () => void {
		this.map.calm = calm;
		this.scene = new Scene(canvas, this.art, this.content, calm);
		let frame = 0;
		const go = (t: number) => { this.#frame(t); frame = requestAnimationFrame(go); };
		frame = requestAnimationFrame(go);
		const second = setInterval(() => this.second(), 1000);
		void this.railway.look(Date.now()).then(() => this.second());
		this.downloads.lookForNew();
		if (this.save.reports) void this.#reports?.send();
		this.#leaveNote();
		// It may have heard about a new version by then, when there was nowhere to ask.
		this.downloads.once(this.downloads.needs, () => { if (this.#asked) this.test.lookAt(this.#asked); else if (!this.wake()) this.begin(); this.second(); this.downloads.offerNew(); });
		// The music waits until everything on the first screen is here and drawn.
		const music = setTimeout(() => { if (!this.save.quiet) this.#music.load(); }, 1500);
		return () => { cancelAnimationFrame(frame); clearInterval(second); clearTimeout(music); this.#speaker.want(false); };
	}
	/** How many of the page's own pixels go to one of the game's. */
	get dot(): number { return (this.scene?.view.scale ?? 2) / devicePixelRatio; }
	resize(width: number, height: number, clear: Clear): { width: number; height: number; scale: number } {
		const v = this.scene!.resize(width, height, clear);
		this.draw();
		return { width: v.columns * v.scale, height: v.rows * v.scale, scale: v.scale };
	}

	/** Once a second: the map, and a look at the feed while a choice depends on it. */
	second(): void {
		if (this.screen === 'fork') { if (this.shift!.run.train && JSON.stringify(this.shift!.run.buses) !== JSON.stringify(this.alerts.stretches())) return this.#fork(); this.#tell(); }
		if (this.screen === 'walk') this.#walkTo(this.walk!.way);
		if (this.screen === 'bus' || this.screen === 'stairs') { this.alerts.reroute(); if (!this.alerts.buses.length) this.resume(); }
		if (this.screen === 'skip') { const now = this.trains.after, all = this.trains.due(now); this.trains.skippable = this.trains.skippable.map((t) => { const r = all.find((r) => r.trip === t.trip); return r ? { ...t, when: this.trains.when(r, now) } : t; }); }
		this.#ask();
		if (this.deliveries.gone) void this.downloads.outdated();
		this.downloads.sendFor();
		if (!this.resting) return;
		this.alerts.hear();
		this.#chart();
	}
	/**
	 * Asks where the trains are, while a choice depends on it. With the whole map in view that's one request for every line on it, in
	 * place of the line's own. They take turns, so looking at the map asks no more often than standing on the platform. What's posted is
	 * asked about at every stop as well, from just before she's there, so she knows where the buses are when she chooses.
	 */
	#ask(): void {
		if (document.hidden || this.moved) return;
		const { train, fight } = this.shift?.run ?? {}, real = Date.now();
		// On the platform that includes a menu, for as long as it holds the trains.
		const choosing = this.screen === 'map' || this.screen === 'switchboard' || ((this.waiting || this.offHome || this.beyond) && (this.screen === 'play' || (this.screen !== 'end' && this.trains.clock.holding(this.now)))) || (this.screen === 'fork' && this.trains.coming);
		const one = this.screen !== 'map' ? this.railway : this.map.up ? this.railwayOf(this.map.up) : this.#subway;
		if (choosing && due(one, Math.max(this.#subway.asked, ...[...this.#railways.values()].map((r) => r.asked)), real)) void one.look(real).then(() => this.#chart());
		const stopping = !!train && (this.screen === 'fork' || (this.screen === 'play' && !!fight && fight.left < STOPPING));
		if (stopping || choosing) void this.railway.lookForAlerts(real);
	}
	/** Every train on the map, if that's what it last asked for. */
	get mapped() { return this.screen === 'map' && !this.map.up && !this.moved ? this.#subway.spots(Date.now()) : null; }
	/** What the map says. */
	#chart(): void {
		if (this.screen !== 'map') return;
		const { up } = this.map, seen = this.mapped, now = this.now, on = up ? this.railwayOf(up) : this.railway;
		this.feed = seen ? 'live' : this.moved ? 'timetable' : on.state(Date.now());
		const trains: OnMap[] = seen ? seen.map(({ route, at, direction }) => ({ run: route, at, direction })) : this.#lines.runs.flatMap(({ line: { id }, open, stations }, run) => {
			if (!open || (up && up !== id)) return [];
			// Counted along the run and not the line, whose list can have other branches in it. Where two runs share the track, a train's only on the first.
			const railway = this.railwayOf(id), ways = runsOf(railway.line), at = (d: Dot) => [Math.floor(d.at), Math.ceil(d.at)].map((n) => open.line.stations[ways[d.run]![n]!]!.id), before = this.#lines.runs.slice(0, run).filter((r) => r.line.id === id);
			return dots(railway.line, railway.timetable, now, this.moved ? null : railway.live(Date.now())).flatMap((d) => {
				const both = at(d), [a, b] = both.map((s) => stations.findIndex((o) => o.id === s)) as [number, number];
				return a < 0 || b < 0 || before.some((r) => both.every((s) => r.stations.some((o) => o.id === s))) ? [] : [{ run, direction: d.direction, at: a + (b - a) * (d.at % 1) }];
			});
		});
		// Where there are buses, that's what's on the map.
		const shut = this.#lines.runs.map(({ line: { id }, open, stations }) => (open && (!up || up === id) ? this.alerts.shut(stations, id) : []));
		this.dots = [...shut.flatMap((closed, run) => closed.flatMap((c, i) => (c ? [{ run, direction: 1 as const, at: i + 0.5, bus: true as const }] : []))), ...trains.filter((d) => trainsAt(d.at, shut[d.run]!))];
		// Another line's trains come in where she is too, if she's at home: in the room there.
		if (on !== this.railway) {
			const { line } = on, { here, run } = this.shift!, at = line.stations.findIndex((s) => s.id === here), rows = at < 0 ? [] : on.board(at, now, this.moved ? null : on.live(Date.now())).filter((r) => r.at > now), next = rows[0], buses = this.alerts.stretches(line.id);
			this.closed = !!next && on.kind(rows, now) === 'owl' && next.at - now >= SOON;
			this.first = this.closed ? clockTime(next!.at, line.timezone) : '';
			this.ways = this.closed ? [] : ([1, 0] as const).flatMap((way) => { const r = rows.find((r) => r.direction === way), to = r && reach(run.lines[line.id]!, buses, here, way, line.stations[r.to]!.id).at(-1); return to ? [{ to: this.name(to), when: this.trains.when(r, now) }] : []; });
			return;
		}
		// The board is the platform's, so it agrees with the one she goes back to: its clock, and any train that's in.
		const held = this.trains.after, here = this.trains.in, all = this.trains.due(held), coming = all.filter((r) => !this.trains.came(r)), first = coming[0];
		this.kind = this.railway.kind(this.trains.timed(held), held);
		this.closed = this.kind === 'owl' && !here.length && !(first && first.at - held < SOON);
		this.first = this.closed && first ? clockTime(first.at, this.line.timezone) : '';
		this.ways = this.closed ? [] : this.trains.nexts([...here, ...coming]).flatMap((r) => (this.trains.idle(r) ? [] : [{ to: this.line.stations[this.trains.ends(r)]!.name, when: this.trains.when(r, held) }]));
	}
	/** Whether she's at home, lights on or off, and whether they're on. */
	get waiting(): boolean { const f = this.shift?.run.fight; return !!f && atPlatform(f); }
	get atHome(): boolean { return this.shift?.run.fight?.kind === 'home'; }
	/** The room at home she's in, or that the room she's in is off. The trains there come and go whichever she's in, and she can hear them. */
	get platformBy(): string | null { const f = this.shift?.run.fight; return !f ? null : this.waiting ? roomFor(this.content, this.shift!.run.at.line) : offOf(this.content, f.room) ?? (this.between ? roomFor(this.content, this.shift!.run.at.line) : null); }
	/** In a passage from one of her platforms to another line's. She can hear the trains at the one she came from, but the board's back there. */
	get between(): boolean { const { run } = this.shift!, { room, kind } = run.fight!; return kind === 'passage' && !offOf(this.content, room) && run.won.includes(roomFor(this.content, run.at.line)); }
	/** In a room off home, with no platform of its own. */
	get offHome(): boolean { return !this.waiting && this.platformBy !== null; }
	/** In a place off a station. The trains still come and go overhead. */
	get beyond(): boolean { const f = this.shift?.run.fight; return f?.kind === 'beyond' && f.lights !== 'off'; }
	/** In a room of its own that keeps its station dark. No train stops until it's lit. */
	get #unlit(): boolean { return this.shift?.run.fight?.lights === 'off'; }
	/** Somewhere with the lights on. */
	get resting(): boolean { return this.atHome || this.camping; }
	get camping(): boolean { return this.shift?.run.fight?.kind === 'stop'; }
	/** How long until she's told what she's done, once the lights are on. */
	#sinks = 0;
	/** What's kept on the device, made ready for the game as it is now. A try starts with the lights on at home, where the map with its buttons is. */
	#saved(save = this.#tab.load()): Save {
		const { weapons } = this.content;
		// Whoever lit home when all of it was there from the start keeps all of it.
		save.built ??= save.lit.includes(this.home) ? pieces(this.content).map((b) => b.id) : [];
		save.built = [...new Set([...save.built, ...given(this.content, this.firstRoom, save)])];
		save.knew = pieces(this.content).map((b) => b.id);
		if (this.#slot && !save.lit.includes(this.home)) save.lit.push(this.home);
		// Whoever's been playing since before anything was sold keeps what was free then.
		const owns = (save.owns ??= save.lit.length ? Object.keys(weapons).filter((id) => weapons[id]!.wasFree) : []);
		if (!armed(this.content, owns, save.weapon)) save.weapon = Object.keys(weapons).find((id) => armed(this.content, owns, id))!;
		return save;
	}
	/** What she's switched on or off in another page holds here too, or this one would put it back. */
	#agree(): void {
		const { save } = this, liked = this.#tab.liked();
		if (!liked) return;
		const { quiet, reports, seen, alerts } = liked, both = (a: string[], b: string[]) => [...new Set([...a, ...b])], sound = save.quiet && !quiet;
		Object.assign(save, { quiet, reports, seen: both(seen, save.seen) });
		save.alerts.told = both(alerts.told, save.alerts.told);
		if (!reports) this.#reports?.forget();
		if (sound) this.#music.load();
	}
	keep(): void { this.#agree(); this.kept = this.#tab.keep($state.snapshot(this.save)) ?? this.kept; this.#leaveNote(); }
	/** For the page to read next time. The ?test page has everything, so it has nothing to say. */
	#leaveNote(): void { if (!testing()) note(this.store, this.downloads.needs); }
	/** She's on this page now. If she's played on another since, it goes on from there, and says so. */
	#toThis(): boolean {
		if (!this.#tab.here()) { this.#agree(); return false; }
		this.save = this.#saved();
		if (!this.save.reports) this.#reports?.forget();
		this.downloads.once(this.downloads.needs, () => { if (!this.wake()) this.begin(); this.say('Picking up where you left off', 3); });
		return true;
	}
	/** What a controller's pressed on a menu, unless the menu was from before she played somewhere else. */
	#menu(): void { const choice = this.controls.menu(this.#pad); if (choice && !this.#toThis()) this.onmenu?.(choice); }

	/** The room at home a new game starts in. */
	get firstRoom(): string { return roomFor(this.content, this.world.home.line); }
	/** The rooms at home that are hers. */
	get #won(): string[] { return [...new Set([...(this.save.lit.includes(this.home) ? [this.firstRoom] : []), ...this.save.won])]; }
	/** What a shift needs to know about today, at a station on one of the lines. */
	today(line = this.world.home.line, station = this.home) {
		const now = this.now, railway = this.railwayOf(line);
		this.kind = railway.kind(railway.board(this.rails[line]!.stations.indexOf(station), now, this.moved ? null : railway.live(Date.now())), now);
		return { kind: this.kind, lines: this.rails, lit: this.save.lit.filter((id) => Object.values(this.rails).some((l) => l.stations.includes(id))), has: [...this.save.has], built: [...this.house.built], ready: this.house.ready, owns: [...this.house.owns], tools: [...this.save.tools], tool: this.save.tool, opened: [...this.save.opened], won: this.#won, alerts: line === this.line.id ? this.alerts.forRules : [], buses: this.alerts.stretches(line) };
	}
	/** How much of what she's found has been said. */
	#told = 0;
	newShift(shift: Shift): void {
		this.#clean();
		this.shift = shift;
		this.lent = null;
		this.held = shift.run.weapon;
		this.#onto(shift.run.at.line);
		if (shift !== this.test.trial?.shift) this.test.trial = null;
		this.#told = shift.run.found.length;
		this.trains.newShift(shift);
		this.alerts.promises = [];
		this.controls.letGo();
		this.lookRound();
	}
	/** Goes on from the last lit platform, if there's a trip to go on with. */
	wake(): boolean {
		const { camp } = this.save;
		if (!camp) return false;
		try {
			const shift = Shift.wake(this.content, $state.snapshot(camp) as Camp, this.today(camp.at.line, camp.at.station));
			if (shift) { this.newShift(shift); this.switchboard.sameWait(); this.say(this.name(shift.here), 2.5); this.screen = 'play'; return true; }
		} catch { /* it's damaged, or from a game that's changed too much */ }
		return false;
	}
	/** Whose room she'd be in at home. */
	roomLine(from = this.content.rooms[this.save.room ?? '']?.line ?? this.world.home.line): string { return this.hers.includes(from) && this.#won.includes(roomFor(this.content, from)) ? from : this.world.home.line; }
	/** Home, with nothing started yet: in the room for a line, if that's hers, or the first one. Unless it's said which, it's the room she was last in. */
	begin(from?: string, held?: Pick<Run, 'powers' | 'paid'>): void {
		if (this.save.camp) { this.save.camp = null; this.keep(); }
		const line = this.roomLine(from);
		this.newShift(Shift.start(this.content, { ...this.today(line), seed: Math.floor(Math.random() * 2 ** 31), weapon: this.save.weapon, line, home: this.home, lights: true, skips: this.save.skips ?? undefined, held }));
		// The first night. It's dark, and it isn't hers yet.
		if (!this.safe) this.entered();
		this.#settleIn();
		this.switchboard.sameWait();
		this.teach(this.house.gate ? 'gate' : this.kind === 'owl' && this.safe ? 'tunnel' : 'move');
		this.screen = 'play';
		this.#listen();
	}

	/** Remembers which room at home she's in, for when the game's opened again. */
	#settleIn(): void {
		const { kind, room } = this.shift!.run.fight!;
		if (kind !== 'home' || room === (this.save.room ?? this.firstRoom)) return;
		this.save.room = room;
		this.keep();
	}
	/** Home, on another of her lines, is the room there. She's only a walk away from it, so tapping it on the map is enough. */
	goTo(line: string, station: string): boolean {
		if (!this.atHome || line === this.line.id || !this.hers.includes(line) || !this.shift!.run.homes.includes(station)) return false;
		if (this.settled) { this.sounds.play('choose'); this.downloads.once([line], () => { this.begin(line); this.second(); }, () => { this.screen = 'map'; }); }
		return true;
	}

	#frame(t: number): void {
		const passed = Math.min(0.1, (t - this.#before) / 1000);
		this.#before = t;
		if (this.screen === 'play' && this.shift) {
			this.owed += passed;
			while (this.owed >= STEP && this.screen === 'play') { this.owed -= STEP; this.#step(); }
			this.#show();
			this.draw();
		} else if (this.screen === 'switchboard') {
			this.#menu();
			this.owed += passed;
			while (this.owed >= STEP && this.screen === 'switchboard') { this.owed -= STEP; this.switchboard.switching(); }
		} else { if (this.screen === 'late') this.downloads.waitsFor(); this.#menu(); }
		this.#music.follow(() => this.#going, () => this.#outNow, this.stations.length);
	}
	/** What's going on, for the music. */
	get #going(): Going | null {
		const shift = this.shift, row = this.trains.sides.find((s) => s.trains.row)?.trains.row ?? this.trains.rows[0];
		if (!shift) return null;
		const soon = this.trains.sides.flatMap((s) => s.trains.opens(this.trains.platformNow, s.rows) ?? []);
		return { run: shift.run, content: this.content, next: shift.next, stops: !!shift.passing?.stops, doors: this.waiting && !this.closed && this.screen === 'play' && soon.length ? Math.min(...soon) : null, load: row?.load, ended: this.screen === 'end' };
	}
	/** The trains out now, from what's known already, by their places in the line's list. It never asks the MBTA. */
	get #outNow(): Pick<Dot, 'at' | 'direction'>[] {
		const now = this.now;
		if (Math.abs(now - this.#outAt) > GLANCE) { this.#outAt = now; const runs = runsOf(this.line); this.#out = stillOut(this.line, dots(this.line, this.railway.timetable, now, this.live), this.alerts.closed).map((d) => ({ at: runs[d.run]![Math.round(d.at)]!, direction: d.direction })); }
		return this.#out;
	}
	/** Whether there's anything to hear: not with the sound off, a pause up, or the page out of sight. */
	#listen(): void { this.#speaker.want(!this.save.quiet && this.screen !== 'paused' && this.screen !== 'anew' && !this.#upright && !document.hidden); }
	#upright = false;
	/** The phone's being held upright, so all there is to see is that it wants turning. */
	hold(upright: boolean): void { this.#upright = upright; if (upright) this.pause(); this.#listen(); }
	get #pad(): Gamepad | null { return navigator.getGamepads?.().find((p) => p?.connected) ?? null; }
	#step(): void {
		const shift = this.shift!, { run } = shift, pad = this.#pad;
		if (this.controls.pad(pad)) return this.pause();
		if (this.climb) return this.#climbing();
		const input = this.controls.read(pad?.axes);
		if (input.use || (input.special && this.safe)) { this.use(); if (this.screen !== 'play') return; input.special = false; }
		if (shift.takes(input)) { this.use(); if (this.screen !== 'play') return; }
		const before = run.fight!;
		if (this.waiting) {
			this.trains.platform();
			const way = leaving(before, { ...input, tunnels: this.trains.exits }), was = this.#pushed;
			this.#pushed = way === null ? 0 : way === this.#toward ? was + STEP : STEP;
			this.#toward = way;
			const asks = way !== null && was < PUSH && this.#pushed >= PUSH && this.#sure === null;
			// Where the stairs are past the end, going to them is going up.
			if (asks && this.shift!.near?.does === 'bus') return this.use();
			if (asks) { this.#walkTo(way); return this.stop('walk'); }
			if (this.#sure !== null) { const { way, to } = this.#sure; Object.assign(input, { x: way ? 1 : -1, y: 0, tunnels: { down: !way, up: !!way, to } }); this.#sure = null; }
			// Some stairs go up to the bus and to a room as well.
			const { shared } = shift, up = shift.asks(input);
			if (shared && this.#goesUp) Object.assign(input, { x: shared.way === 'left' ? -1 : 1, y: 0 }); else input.asks = shared?.room;
			if (up && !this.#atStairs) { this.#atStairs = true; return this.stop('stairs'); }
			this.#atStairs = up;
			this.#goesUp = false;
			const [doors, below] = this.trains.sides.map((s) => (s.trains.open ? s.cars.length : 0));
			Object.assign(input, { doors, below });
			input.closed = this.closed;
		} else if (this.offHome) this.trains.platform(); else if (this.beyond) input.overhead = this.trains.under();
		// Nobody goes through to a room that can't be drawn.
		this.downloads.atWay(input);
		if (this.screen !== 'play') return;
		if (this.#message > 0 && (this.#message -= STEP) <= 0) this.message = '';
		if (this.newsLeft > 0 && (this.newsLeft -= STEP) <= 0) this.news = '';
		if (this.#voiceLeft > 0 && (this.#voiceLeft -= STEP) <= 0) this.voice = '';
		if (this.#tape && ((this.#tape.left -= STEP) <= 0 || this.#tape.fight !== run.fight)) { this.#tape = null; this.aloud = ''; }
		shift.step(input);
		this.test.trial?.step(STEP);
		const fight = run.fight!;
		const wet = spraying(fight), short = !wet && fallsShort({ content: this.content, run, fight }) !== null;
		// Falling short it sounds the same, from the moment it starts. The rules say when a jet that reaches does.
		if (short && !this.#wet) this.sounds.play('jet');
		if (this.#wet = wet || short) this.sounds.rush();
		this.scene?.step(run, this.#where());
		// Walking counts only if it's since the hint went up, and so does stopping.
		const moved = fight.player.still < (this.#upFor += STEP);
		for (const h of fight.happened) {
			if (h.type === 'sound') this.sounds.room(h.sound); else this.sounds.play(h.type === 'lit' || h.type === 'steady' ? 'win' : h.type, !!fight.boss?.riding);
			// In the yard the lamps say it, and there's a line on the deck for what's going to roll.
			if (h.type === 'warning') { this.#music.makeRoom(BRAKES); if (!fight.boss?.riding) this.say(`Brakes! ${run.direction ? '›››' : '‹‹‹'}`, 1.4); }
			// A boss has said it by the time it has a name, so that's got somewhere to go.
			if (h.type === 'voice' && h.for) { this.aloud = h.says; this.#tape = { fight, left: h.for }; }
			else if (h.type === 'voice') { this.voice = h.says; this.#voiceLeft = nameless(fight) || 3; }
			// It's said once each time she's there, until it's done what it says for her.
			if (h.type === 'hint' && !this.shown && (h.again || h.also || this.#hinted?.fight !== fight)) { this.#hinted = { fight, as: `room ${h.of}`, once: h.once }; this.teach(this.#hinted.as, h.says, h.again); }
			if (h.type === 'got' && this.shown === `room ${h.of}`) { this.#knows(this.shown); this.forget(); }
			if (h.type === 'die' && h.weak && this.#hinted?.fight === fight && this.content.enemies[h.kind]!.rooted) this.#knows(this.#hinted.as);
			if (h.type === 'nears') this.#music.makeRoom(BRAKES);
			// It isn't going to brake now.
			if (h.type === 'stops') { this.#music.makeRoom(STANDS); if (this.message.startsWith('Brakes')) this.message = ''; }
			// She's learned it only if she'd been told, not from being thrown the first time.
			if ((h.type === 'brake' || h.type === 'nears') && this.shown === 'brake') this.learned('brake');
			// With an audience, putting the picture out gets them all up.
			if (h.type === 'fed' && !this.shown && fight.things.some((t) => this.content.things[t.kind]!.feeds) && !fight.does.some((d) => d.part.do === 'sits')) this.teach('screen');
			if (h.type === 'turned' && fight.rush) this.teach('lock');
			if (h.type === 'locks' && this.shown === 'lock') this.learned('lock');
			if (h.type === 'flash' && this.shown === 'screen' && fight.player.dashing > 0) this.learned('screen');
			if (h.type === 'burn' && this.shown === 'fire' && fromWater({ content: this.content, fight }, fight.player) <= 0) this.learned('fire');
			if (h.type === 'hit' && this.shown === 'stop' && this.#upFor > 1.5 && moved && fight.player.still > 0) this.learned('stop');
			// Kept straight away, in case the page is closed during the celebration.
			if (h.type === 'shut') this.say(this.content.barriers[h.barrier]!.says, 1.6);
			if (h.type === 'hers') { this.camp(); this.say(yours(this.content, h.id), 3); }
			if (h.type === 'found') { this.news = this.justFound(); this.newsLeft = 4; this.camp(); }
			// The nests are gone for good, whatever comes of it.
			if (h.type === 'stir') this.camp();
			// The room's hers already, and it's where she'll be if the page is closed while the train goes. Off a platform, what she's beaten is beaten.
			if (h.type === 'gives' && (fight.kind === 'station' || this.beyond)) { if (fight.kind === 'station') this.save.room = roomFor(this.content, this.line.id); this.camp(); }
			if (h.type === 'lit' || h.type === 'steady') { this.alerts.fixed(shift.here); this.save.lit = [...new Set([...this.save.lit, shift.here])]; this.camp(); }
		}
		if (this.shown === 'move' && this.#upFor > 4 && moved) this.learned('move');
		// It's back the next time something gets to one.
		if (this.shown === 'screen' && this.#upFor > ONCE) this.forget();
		// She may have walked down there since. It doesn't come back down again, or it'd be all over the place.
		if (this.shown && this.shown === this.#hinted?.as && (this.scene?.below ?? Infinity) < HINT) this.above = true;
		if (this.shown && this.shown === this.#hinted?.as && this.#upFor > ONCE) { if (this.#hinted.once) this.#knows(this.shown); this.forget(); }
		const fire = fight.boss?.marks.some((m) => m.do === 'fire' && m.left > 0), dry = fire && fromWater({ content: this.content, fight }, fight.player) > 0;
		if (!fire && this.shown === 'fire') this.forget(); else if (dry && this.shown !== 'fire') this.teach('fire');
		// Once she's in the water it's out of her way, and it's back if she steps out too soon.
		if (this.shown === 'fire') this.hint = dry ? HINTS.fire : '';
		// On a small screen it would be on top of the padlock.
		if (this.shown === 'gate') { const at = this.house.gate; this.hint = at && Math.hypot(at.x - fight.player.x, at.y - fight.player.y) > BY_GATE ? HINTS.gate : ''; }
		if (shift.passing) this.#pass();
		if (run.phase === 'fight' && fight === before) this.alerts.tellHer();
		if (run.phase === 'fight') { if (fight !== before) { this.entered(before.over === 'steady'); if (before.over === 'lit') { this.camp(); this.#relit = this.beyond; this.alerts.rest = -Infinity; this.#sinks = SINKS; } } else if (this.#sinks > 0 && (this.#sinks -= STEP) <= 0) this.#cleared(); }
		else if (run.phase === 'boarding') this.#board();
		else if (run.phase === 'choose') this.#offer();
		else if (run.phase === 'fork') this.#fork();
		else this.#end();
	}
	/** Keeps the trip as it stands, and what's hers for good. What she only has the use of so far isn't written down, so closing the page leaves it where it was. */
	camp(): void { const { run } = this.shift!, { weapon, tool, tools, owns } = hers(run); this.lent = run.loan ? { tool: run.tool } : null; Object.assign(this.save, { camp: this.shift!.camp(), weapon, owns: [...new Set([...this.house.owns, ...owns])], tools: [...tools], tool, opened: [...run.opened], won: run.won.filter((id) => id !== this.firstRoom) }); this.keep(); }
	draw(): void {
		const run = this.shift?.run, scene = this.scene;
		if (!run?.fight || !scene) return;
		const { stick } = this.controls, at = devicePixelRatio / scene.view.scale;
		scene.draw(run, this.#where(), { ...this.trains.atPlatform(), sign: this.waiting && !this.low, name: (id) => this.name(id), exits: this.waiting ? this.trains.tunnels : { down: false, up: false }, stairs: this.climb ? null : this.shift!.stairs, climbs: this.climb?.gone ?? this.#steps(run.fight), still: this.screen !== 'play', unread: !this.save.read.includes(this.shift!.here) || this.shift!.hides, enough: this.house.wares.some((w) => w.price.tickets && w.enough && !w.hers), holds: this.screen === 'got' ? this.got!.thing : null, stick: stick && this.screen === 'play' ? { x: stick.x * at, y: stick.y * at, pushX: stick.pushX, pushY: stick.pushY } : null });
		if (this.screen === 'got' && this.got!.left !== scene.across > 0.5) this.got!.left = scene.across > 0.5;
	}
	/** How far up the steps to the next room she is, from 0 to 1, if she's on them. */
	#steps({ over, arch, ending }: Fight): number | null { const { takes } = (over === 'crossed' && arch?.by && this.content.rooms[arch.to]!.leads?.[arch.by]) || {}; return takes ? 1 - Math.max(0, ending) / takes : null; }
	/** The line's three on the map, for whatever's painted in them. */
	get colors(): readonly string[] | undefined { return Object.values(this.world.drawn).find((l) => l.id === this.line.id)?.colors; }
	/** The station you're at or the one you're heading for, for the signs. */
	#where() { const { run } = this.shift!, f = run.fight!; return { name: this.name(this.waiting || f.kind === 'beyond' || f.kind === 'station' ? this.shift!.here : f.kind === 'bus' ? run.going.at(-1)! : this.shift!.next ?? this.shift!.here), color: this.line.color, colors: this.colors, read: this.save.read.length, rider: f.kind === 'car' ? this.#rider : undefined, sky: this.test.looking?.hour || sky(this.now) }; }

	say(text: string, seconds: number): void { this.message = text; this.#message = seconds; }
	teach(hint: Hint | Told, says = HINTS[hint as Hint] as string, again = false): void {
		if (!again && this.save.seen.includes(hint)) return;
		this.shown = hint;
		this.above = false;
		this.#upFor = 0;
		this.hint = hint === 'move' && matchMedia('(pointer: fine)').matches ? HINTS.keys : says;
	}
	#knows(hint: Hint | Told): void { if (!this.save.seen.includes(hint)) { this.save.seen.push(hint); this.keep(); } }
	learned(hint: Hint): void {
		if (this.shown === hint) { this.shown = null; this.hint = ''; }
		this.#knows(hint);
		// The brakes are still to come, for someone who's only just learned to fight.
		const kind = this.shift?.run.fight?.kind;
		if (hint === 'stop' && !this.hint && kind === 'car') this.teach('brake');
		if (hint === 'move' && kind === 'station') this.teach('stop');
	}
	#walkTo(way: 0 | 1): void {
		const now = this.trains.after, rows = this.closed ? [] : this.trains.due(now).filter((r) => r.direction === way);
		this.walk = { way, all: this.shift!.walks(way).map((id) => { const row = rows.find((r) => this.beside(way, this.stations[r.to]) === id); return { id, to: this.name(id), homeward: this.trains.homeward(way, id), when: row ? this.trains.when(row, now) : '' }; }) };
	}
	/** Into the tunnel, now she's said so, to one of the stations it goes to. */
	setOff(to = this.walk?.all[0]?.id): void {
		if (this.screen !== 'walk' || !this.settled || !to) return;
		this.#sure = { way: this.walk!.way, to };
		this.resume();
	}
	/** Whether she's been asked where she's going, and is still pushing at the stairs, and whether it's to the room up there. */
	#atStairs = false; #goesUp = false;
	/** What's up some stairs besides the bus. */
	get upstairs(): string { const { shared } = this.shift!; return shared ? this.content.rooms[shared.room]!.name! : ''; }
	/** Up the stairs she's at, now she's said whether it's to the bus. */
	goUp(bus: boolean): void {
		if (this.screen !== 'stairs' || !this.settled) return;
		if (bus) return this.stop('bus');
		this.#goesUp = true;
		this.resume();
	}
	/** Up to the bus, now she's said which. */
	catch(way: 0 | 1, by = this.alerts.buses.find((b) => b.way === way)?.by): void {
		if (this.screen !== 'bus' || !this.settled || !by) return;
		this.climb = { way, by, gone: 0 };
		this.learned('stairs');
		this.resume();
	}
	/** On her way up to the street, and how far she's got. Nothing happens on the platform meanwhile. */
	climb: { way: 0 | 1; by: string; gone: number } | null = null;
	/** Whether water was coming out of it a moment ago. */
	#wet = false;
	/** One step of going up, and at the top she's on the bus. It's gone if the MBTA's called it off by then, and she's back at the bottom. */
	#climbing(): void {
		const { way, by, gone } = this.climb!;
		if (gone < 1) { this.climb = { way, by, gone: Math.min(1, gone + STEP / CLIMB.lasts) }; return; }
		this.climb = null;
		this.alerts.reroute();
		if (!this.shift!.catch(way, this.trains.hops(way, this.now, by).slice(0, this.shift!.busPast(way, by).length).reduce((sum, s) => sum + s, 0), by)) return this.resume();
		this.trains.riding = this.trains.stops = null;
		this.sounds.play('doors');
		this.go();
	}
	/** A hint at the switchboard, until it's done its job. */
	tip(hint: 'turn' | 'rider'): string { return this.save.seen.includes(hint) ? '' : HINTS[hint]; }
	tipped(hint: 'turn' | 'rider'): void { this.learned(hint); }
	#board(): void {
		const shift = this.shift!, row = this.trains.sides[shift.run.fight!.below ? 1 : 0]!.trains.row!;
		this.trains.riding = row;
		this.trains.stops = this.railway.stops(row.trip, row.stops);
		const aboard = shift.board({ trip: row.trip, service: row.service, direction: row.direction, to: this.stations[row.to]!, load: row.load, cars: this.trains.who(row).cars, loads: this.trains.who(row).loads, cleared: this.switchboard.switches?.cleared(row) }, this.trains.hops(row.direction, row.at, this.stations[row.to]));
		if (!aboard) return this.controls.mustLetGo();
		this.sounds.play('doors');
		this.learned('doors');
		this.entered();
	}
	/** Clears everything the last room left on screen. */
	#clean(): void {
		this.trains.clear();
		this.alerts.clear();
		this.switchboard.clear();
		this.climb = null;
		this.#sinks = 0;
		Object.assign(this, { closed: false, first: '', title: '', voice: '', aloud: '', doors: [], message: '', news: '', progress: 0, stuck: '', sided: false });
		this.forget();
	}
	forget(): void { this.hint = ''; this.shown = null; }
	/** Into a new room. */
	entered(steadied = false): void {
		const { run } = this.shift!, f = run.fight!;
		if (!this.save.quiet) this.#music.again();
		// She may have walked through to another line's platform.
		this.#onto(run.at.line);
		this.lookRound();
		if (f.kind === 'tunnel' && this.shown === 'tunnel') this.learned('tunnel');
		this.#clean();
		const stop = f.kind === 'car' || f.kind === 'tunnel' ? this.name(run.going.at(-1)!) : '';
		this.title = f.back && f.nests ? 'Nest' : f.nests ? 'Nests' : f.kind === 'tunnel' ? `Walking to ${stop}` : f.kind === 'car' ? `Next stop ${stop}${this.#inCar()}` : '';
		if (this.shift!.passing) this.#pass();
		if (f.kind === 'car') this.#meet();
		if (f.kind === 'car' || f.kind === 'bus' || f.kind === 'tunnel' || f.kind === 'station') this.alerts.promises = this.alerts.list.filter((a) => a.stations.length);
		if (f.kind === 'tunnel' && run.kind === 'owl') this.teach('asleep');
		else if (f.kind === 'bus') { if (!this.save.seen.includes('stop')) this.teach('stop'); }
		else if (f.kind === 'car' && !f.calm) { if (this.save.seen.includes('stop')) this.teach('brake'); else this.teach('stop'); }
		if (f.nests && (f.kind === 'station' || this.#unlit)) this.say(f.back ? 'Burn out the nest' : 'Burn out the nests', 1.8);
		if (steadied) this.say('The lights are steady', 2.5);
		// A stop that doesn't pay a power has no screen of its own to say it on.
		this.news = this.justFound();
		this.newsLeft = 5;
		// A real platform has the real time, however long the ride here took.
		if (f.kind === 'stop') { if (this.#climbed) this.switchboard.sameWait(); else { this.trains.letGo(); delete this.save.wait; } this.#climbed = false; }
		if (f.kind === 'stop' || this.beyond) this.camp();
		if (f.kind === 'home') { this.#settleIn(); this.switchboard.sameWait(); }
	}
	/** She's come back up, so it's the same platform with the same trains. She's never waited on one that was dark when she left it. */
	#climbed = false; #relit = false;
	#inCar(): string { const { train } = this.shift!.run, car = train?.cars[train.at]; return car ? `. Car ${car}` : ''; }
	/** Names the station she's about to go by, or stop at. */
	#pass(): void {
		const { passing } = this.shift!, title = passing && `${passing.stops ? 'Next stop' : 'Passing'} ${this.name(passing.station)}${this.#inCar()}`;
		if (title && title !== this.title) this.title = title;
	}
	/** Whether she's set out. Home is every room of it and the way between them, lit or not. */
	#gone(run: Run): boolean { return run.stops > 0 || !(this.waiting || run.fight!.kind === 'station' || run.fight!.kind === 'passage'); }
	/** Notices whether it's safe here, and what's in reach. */
	lookRound(): void {
		const { run } = this.shift!; if (run.weapon !== this.held) this.held = run.weapon;
		const lights = safe(run.fight!), away = this.#gone(run), begun = away || !lights || run.health < run.full || run.risen > 0 || run.paid > 0;
		const does = this.shift!.near?.does, { passing } = this.shift!, near = this.climb ? '' : passing ? passing.stops || this.scene?.late ? '' : run.train!.bus ? 'Pull the cord' : 'Request stop' : !does || (does === 'lights' && lights && this.closed && this.atHome) ? '' : does === 'lights' && !lights ? 'Lights on' : does === 'build' ? pieces(this.content).find((b) => b.id === this.shift!.near!.build)!.button ?? USES.build : (does === 'down' || does === 'up' ? beyondAt(this.content, this.shift!.here)?.goes?.[does === 'down' ? 'in' : 'out'] : does === 'press' || does === 'open' ? this.shift!.near!.says : undefined) ?? (does === 'swap' ? `${USES.swap} ${this.#arm(this.shift!.hung!)}` : USES[does]);
		const plan = this.shift!.plan, can = !!plan && run.ready.includes(plan.id);
		if (this.safe !== lights) this.safe = lights;
		const low = this.waiting && !!this.trains.sideOf(1).trains.row, off = !this.waiting;
		if (this.low !== low) this.low = low;
		if (this.off !== off) this.off = off;
		if (this.away !== away) this.away = away;
		if (this.begun !== begun) this.begun = begun;
		if (near !== this.near) this.near = near;
		this.quiet = !!this.shift!.near?.quiet;
		this.high = !!this.shift!.near?.high;
		this.early = !!this.shift!.near?.early;
		const pulls = near && passing && run.train!.bus ? this.name(passing.station) : '';
		if (pulls !== this.pulls) this.pulls = pulls;
		// A cabinet says what she'd be hanging up in it.
		if (does === 'swap') { if (this.plan?.id !== run.weapon) this.plan = { id: run.weapon, name: `You have the ${this.#arm(run.weapon)}`, cost: '', wants: '', ready: false }; }
		else if (plan?.id !== this.plan?.id || can !== this.plan?.ready) this.plan = plan && { id: plan.id, name: plan.name, cost: plan.price ? money(plan.price.cents!) : '', wants: can ? '' : plan.wants ?? '', ready: can };
	}
	#arm(weapon: string): string { return this.content.weapons[weapon]!.name.toLowerCase(); }
	/** A line's sign: the colors it's drawn in on the map at home. */
	colorsOf(line: Line): readonly string[] { return Object.values(this.world.drawn).find((l) => l.id === line.id)?.colors ?? [line.color, line.color]; }
	/** Uses whatever she's standing by: opens the map or the workbench, makes camp, or throws the switch. */
	use(): void {
		this.lookRound();
		if (this.screen !== 'play' || !this.near || this.climb) return;
		this.downloads.stuckAt = null;
		// The bus says so itself.
		if (this.shift!.passing) { const bus = !!this.shift!.run.train!.bus; this.shift!.request(); this.sounds.play(bus ? 'cord' : 'choose'); if (!bus) this.say('Stop requested', 1.6); this.#pass(); this.lookRound(); return; }
		const { does, passage } = this.shift!.near!;
		if (does === 'read') return this.house.open(this.shift!.here);
		// It opens on the line whose trains come in where she's standing.
		if (does === 'books') return this.house.browse(this.content.rooms[this.shift!.run.fight!.room]!.line ?? this.line.id);
		if (does === 'tool') {
			const { name, text, thing } = this.content.tools[this.shift!.takeTool()!]!;
			this.camp();
			this.lookRound();
			this.got = { name, text, thing: thing!, left: false };
			this.sounds.play('tool');
			return this.stop('got');
		}
		if (does === 'swap') {
			const { id, first } = this.shift!.swap()!, { name, text } = this.content.weapons[id]!;
			this.camp();
			this.lookRound();
			// What she has now is up already, for as long as she's standing there.
			if (!first) return void this.sounds.play('choose');
			this.got = { name, text, thing: id, left: false };
			this.sounds.play('tool');
			return this.stop('got');
		}
		if (does === 'build') {
			// Paid for and written down before the first blow, so closing the page in the middle loses nothing.
			const deal = build(this.content, this.house.built, this.house.means, this.shift!.near!.build!);
			if (!deal) return;
			Object.assign(this.save, deal);
			this.keep();
			this.shift!.raise();
			this.shift!.getReady({ ready: this.house.ready });
			return this.lookRound();
		}
		if (does === 'bus') { this.alerts.reroute(); return this.alerts.buses.length ? this.stop('bus') : undefined; }
		if (does === 'fix') { this.shift!.fix(); this.sounds.play('choose'); return this.entered(); }
		if (does === 'lock') { this.shift!.lock(); return this.lookRound(); }
		if (does === 'press') { this.shift!.press(); return this.lookRound(); }
		if (does === 'unbar') { this.shift!.unbar(); return this.lookRound(); }
		if (does === 'board' || does === 'alight') { this.shift!.getOn(); this.sounds.play('choose'); return this.lookRound(); }
		if (does === 'open') { if (passage) this.house.unlock(passage); else { this.shift!.open(); this.camp(); } return this.lookRound(); }
		if (does === 'down' || does === 'up') { this.#climbed = does === 'up' && !this.#relit; this.#relit = false; this.trains.overhead = null; this.trains.rowsAt = 0; const left = does === 'down' ? void this.shift!.goDown() : this.shift!.goUp(); this.sounds.play('choose'); this.entered(); if (left) this.say(stillThere(this.content, left, this.name(this.shift!.here)), 3); return; }
		if (does === 'take') {
			const id = this.shift!.take()!;
			this.save.camp = this.shift!.camp();
			this.keep();
			this.sounds.play('choose');
			this.say(`Got ${this.content.keeps[id]!.name}`, 1.6);
			return this.lookRound();
		}
		if (does !== 'lights') { if (does === 'map') this.unfold(); if (does === 'weapons') this.house.eyed = ''; if (does === 'lamps') this.house.readLamps(); this.stop(does); this.second(); return; }
		this.shift!.throwSwitch();
		this.sounds.play('choose');
		this.lookRound();
		if (!this.safe && !this.shift!.run.fight!.switched) this.teach('stop'); else if (this.shown === 'stop') this.forget();
	}
	/** What's on screen while you fight. It changes only when it would look different. */
	#show(): void {
		const run = this.shift?.run, f = run?.fight;
		if (!run || !f) return;
		this.lookRound();
		const p = f.player, special = this.content.weapons[run.weapon]!.special.wait, part = (v: number, of: number) => Math.ceil(Math.min(1, Math.max(0, v / of)) * 40) / 40;
		const spare = gift({ run, content: this.content }, 'dashes'), now = dashes({ run, fight: f, content: this.content }), waits = { dash: part(p.dashWait - spare, 1), special: part(p.specialWait, special), bait: part(p.baitWait, 13) };
		if (waits.dash !== this.waits.dash || waits.special !== this.waits.special || waits.bait !== this.waits.bait) this.waits = waits;
		this.halted = stills({ run, fight: f, content: this.content });
		if (now !== this.dashes.now || spare + 1 !== this.dashes.most) this.dashes = { now, most: spare + 1 };
		const big = f.over !== 'cleared' && f.boss?.gone === undefined && seen(f) ? this.content.enemies[f.boss!.kind]! : null, gone = big ? vigor(f) : f.kind === 'car' || f.kind === 'bus' ? 1 - f.left / f.length : f.kind === 'tunnel' ? (run.direction ? p.x : f.width - p.x) / f.width : f.nests ? f.growth.filter((e) => e.nest).length / f.nests : seenTo(f);
		this.progress = Math.round(Math.min(1, Math.max(0, gone)) * 200) / 200;
		this.boss = !!big;
		this.atWindows = !!f.boss?.within;
		this.sided = f.does.some(({ part }) => part.do === 'doors');
		this.stuck = stuck(f) ?? '';
		this.sweeping = !!f.boss?.marks.some((m) => m.do !== 'strike');
		const [d] = doorways(f), end = ends(f)?.now.open ?? false, doors = f.over ? [] : [...(d ? [{ x: d.now.x, open: d.left <= 0, held: d.now.by !== undefined }] : []), ...crowded(f).map((x) => ({ x, y: middle(f), open: end, held: end }))].flatMap(({ x, y, ...door }: { x: number; y?: number; open: boolean; held: boolean }) => { const side = this.scene!.hides(x, y); return side ? [{ side, ...door }] : []; });
		if (doors.length !== this.doors.length || doors.some(({ side, open, held }, i) => { const was = this.doors[i]!; return side !== was.side || open !== was.open || held !== was.held; })) this.doors = doors;
		if ((f.kind === 'car' || f.kind === 'bus') && f.left < -2 && !f.over && !this.message) this.say(`Clear the ${f.kind}`, 1);
		// She's at the way in, and it's no use to her yet.
		if (f.kind === 'station' && f.growth.length && !this.message && this.content.rooms[f.room]!.uses?.some((u) => u.does === 'down' && Math.hypot(u.x - p.x, u.y - p.y) <= u.reach / 2)) this.say('Clear the platform', 1);
		if (f.kind === 'station' && f.nests && !f.back && !overrun(f)) { if (!f.over) this.title = GET; else if (this.title === GET) this.title = ''; }
		if (f.nests && !this.progress && this.title.startsWith('Nest')) this.title = '';
		const over = big?.name ?? (f.rush && !f.over ? 'At the doors' : '');
		if ((f.kind === 'beyond' || f.boss) && !f.nests && this.title !== over) this.title = over;
	}

	/** Puts a menu up over the fight. */
	stop(screen: Screen): void {
		if (screen !== 'paused') this.downloads.stuckAt = null;
		this.alerts.rest = 0;
		if (this.waiting || this.offHome || this.beyond) this.trains.clock.open(this.now);
		this.controls.letGo();
		this.screen = screen;
		this.settle();
		this.#listen();
		if (!this.save.quiet) this.#music.again();
		this.draw();
	}
	/** Something new is up, so a press meant for what was there before does nothing. */
	settle(): void {
		this.settled = false;
		clearTimeout(this.#settling);
		this.#settling = setTimeout(() => (this.settled = true), SETTLE);
	}
	/** Stops for a menu. At the switchboard only the page going away does that, or the phone being turned: whatever she presses there goes to the board. */
	pause(): void { if (this.screen === 'switchboard') this.switchboard.putDown(true); else if (this.screen === 'play') this.stop(this.test.looking ? 'rooms' : this.test.trial ? 'trial' : 'paused'); }
	/** Whether there's nothing to get ready for: she's at home, or the fight's hardly begun. */
	get easy(): boolean { return this.safe || this.shift!.run.fight!.time < 1; }
	resume(): void {
		this.trains.clock.close(this.now);
		const now = this.trains.platformNow, lag = this.trains.clock.lag(this.now);
		this.trains.promised = (this.beyond && this.trains.due(now).findLast((r) => r.at - now < lag)?.trip) || null;
		// So the sign has the new times at once.
		this.trains.rowsAt = -Infinity;
		this.owed = 0; this.screen = 'play'; this.#listen(); this.#ask(); this.downloads.offerNew();
	}
	/** Looks at the map another way. */
	look(at: () => void): void { const { up } = this.map; at(); if (this.map.up !== up) this.settle(); this.second(); }
	/** Steps back from a line to the whole map, or from that to the platform. One button does both, so a double tap only does the first. */
	stepBack(): void {
		if (this.screen !== 'map' || !this.settled) return;
		if (this.map.up) this.look(() => this.map.back()); else this.resume();
	}
	/** Any touch or key, on any screen. Phones only allow sound after one, and can stop it at any time. */
	touched(): void { this.#toThis(); this.#listen(); this.#speaker.touch(); }
	/** When the page went out of sight. */
	#leftAt: number | null = null;
	/**
	 * The page has gone out of sight, or come back. A menu holds the trains, and going away doesn't: they've carried on, as real ones
	 * do. Only one that's already in waits a little, in case it was a phone call.
	 */
	seen(): void {
		if (!document.hidden) this.#toThis();
		const now = Date.now(), platform = this.waiting || this.offHome || this.beyond, busy = platform && this.trains.busy;
		if (document.hidden) {
			this.pause();
			this.#leftAt = now;
			if (platform && !busy) this.trains.letGo();
		} else {
			if (busy && this.#leftAt !== null && now - this.#leftAt > HOLD) { this.trains.gone(); this.message = ''; }
			this.#leftAt = null;
			// There's a menu up now, so from here on it's like any other.
			if (platform && this.screen !== 'play') this.trains.clock.open(this.now);
			this.trains.rowsAt = -Infinity;
			this.second();
			this.downloads.returned();
		}
		this.#listen();
	}
	/** Whether to send a report of each trip. */
	tell(): void { this.save.reports = !this.save.reports; this.keep(); if (!this.save.reports) this.#reports?.forget(); }
	hush(): void { this.save.quiet = !this.save.quiet; this.keep(); this.#listen(); if (!this.save.quiet) this.#music.load(); }
	/** Back home with nothing started: in the room she came in to, or the one she's in, and by her tent if she never made it. */
	quit(): void {
		const { end, at, homes, fight, aside, paid } = this.shift!.run, fell = end === 'down' && fight!.kind === 'station' && homes.includes(at.station);
		const line = end === 'home' || !end ? at.line : undefined;
		this.downloads.once([this.roomLine(line)], () => {
			// Fighting for a room costs nothing, so what she had before it is still hers.
			this.begin(line, aside && { powers: aside, paid });
			const { run } = this.shift!;
			if (fell && this.safe) Object.assign(run.fight!.player, this.content.rooms[run.fight!.room]!.wakes);
			this.second();
			this.downloads.offerNew();
		});
	}
	/** Asks before she starts a new game, or goes back to the pause it was asked from. There's only one save, so there's no going back once it's gone. */
	askAnew(ask = true): void { this.screen = ask ? 'anew' : 'paused'; this.settle(); }
	/** A new game, from her first night. It keeps the sound and the reports the way they were. */
	startAnew(): void {
		if (this.screen !== 'anew' || !this.settled) return;
		this.save = this.#saved(anew($state.snapshot(this.save) as Save));
		this.keep();
		this.moved = 0;
		delete this.shift!.run.aside;
		this.quit();
	}
	/** Leaves a trip where it is, which costs as much as going down. */
	giveUp(): void { this.shift!.giveUp(); this.#end(); }

	#offer(took = ''): void {
		const { run } = this.shift!;
		this.took = took;
		this.more = run.from === 'wait' ? 1 : run.more;
		this.found = this.justFound();
		if (run.fight!.kind === 'tunnel') this.learned('asleep');
		Object.assign(this, { offers: [...run.offers], from: run.from, here: this.name(this.shift!.here), hereLit: run.lit.includes(this.shift!.here) });
		this.message = '';
		this.stop('choose');
	}
	/** What she's picked up since the last time it was said, and a skip if there was one. */
	justFound(): string {
		const { run } = this.shift!, got = run.found.slice(this.#told), skip = run.skips > this.trains.skips;
		this.#told = run.found.length;
		this.trains.skips = run.skips;
		return got.length ? `${this.finding(got)}${skip ? ', and a skip' : ''}.` : '';
	}
	/** What turned up at a stop, one kind after the other. */
	finding(got: Found[]): string {
		return list([...new Set(got.map((g) => g.find))].map((find, i) => {
			const f = this.content.finds[find]!, all = got.filter((g) => g.find === find), words = all.length > 1 ? f.many.replace('{n}', `${all.length}`).replace('{worth}', list(this.#haul(all))) : f.text.replace('{worth}', f.worth.do === 'cents' ? money(all[0]!.worth) : `Zone ${f.worth.zones[all[0]!.worth]}`);
			return (i ? words[0]!.toLowerCase() : words[0]!.toUpperCase()) + words.slice(1);
		}));
	}
	get day(): string { return dayOut(this.now, this.line.timezone); }
	/** Into a car. If something's riding in it, that's one more day it's seen her. */
	#meet(): void {
		const id = this.#rider, day = this.day;
		if (id && !this.save.met[id]?.includes(day)) { this.save.met[id] = [...(this.save.met[id] ?? []), day]; this.keep(); }
	}
	/** What's riding in her car. */
	get #rider(): string | undefined { const { train } = this.shift!.run; return train ? this.trains.known.find((c) => c.trip === train.trip)?.riders.find((r) => r.at === train.at)?.id : undefined; }
	/** What comes home with her: what she's carrying, and whatever has ridden with her often enough. */
	#homecoming(): string[] {
		const { run, brought } = this.shift!;
		return run.end === 'home' ? [...brought, ...Object.entries(this.content.keeps).filter(([id, { rides, hidden }]) => rides && !hidden && !this.save.has.includes(id) && (this.save.met[id]?.length ?? 0) >= rides).map(([id]) => id)] : [];
	}
	/** Things for home, for a sentence. */
	#things(ids: readonly string[]): string[] { return ids.map((id) => this.content.keeps[id]!.name); }
	/** Money and tickets, for a sentence. */
	#haul(found: Found[]): string[] { return this.#says(pocket(this.content, { cents: 0, tickets: {} }, found)); }
	#says({ cents, tickets }: Purse): string[] {
		return [...(cents ? [money(cents)] : []), ...byZone(this.content, tickets).map(([zone, n]) => `${n > 1 ? `${n} ` : 'a '}Zone ${zone} ticket${n > 1 ? 's' : ''}`)];
	}
	level(power: string): number { return this.shift?.run.powers[power] ?? 0; }
	/** A power as she'd have it with so many of them. A {special} in the text is what her weapon's own button says. */
	power(id: string, many: number): { id: string; name: string; text: string; voice: { name: string; color: string } } {
		const { name, text, again = [], voice } = this.content.powers[id]!;
		return { id, name: many > 1 ? `${name} ${'I'.repeat(many)}` : name, text: ([text, ...again][many - 1] ?? text).replace('{special}', this.content.weapons[this.arm]!.special.name), voice: this.content.voices[voice]! };
	}
	/** Everything she's got, for the pause screen: what this trip's given her, what she's found on it, and what's hers for good. */
	get bag(): { powers: ReturnType<Game['power']>[]; found: string[]; gear: { name: string; text: string }[] } {
		const { powers, found, carrying } = this.shift!.run, weapon = this.arm, tool = this.lent ? this.lent.tool : this.save.tool, own = Object.entries(this.content.upgrades).filter(([id, u]) => this.house.owns.includes(id) && (!u.weapon || u.weapon === weapon)).map(([, u]) => u);
		return {
			powers: Object.entries(powers).filter(([id, n]) => n > 0 && !this.content.powers[id]!.hidden).map(([id, n]) => this.power(id, n)),
			found: [...this.#haul(found), ...this.#things(carrying)],
			gear: [this.content.weapons[weapon]!, ...(tool ? [this.content.tools[tool]!] : []), ...own].map(({ name, text }) => ({ name, text }))
		};
	}
	choose(power: string): void {
		if (!this.settled) return;
		const shift = this.shift!, { fight } = shift.run;
		shift.choose(power);
		this.sounds.play('choose');
		const { phase } = shift.run;
		// Each one's hers from now on, however many are still to come.
		if (phase === 'choose') { if (shift.run.from === 'beyond') this.camp(); this.#offer(this.content.powers[power]!.name); } else if (phase === 'fork') this.#fork(); else if (phase === 'over') this.#end();
		// A train she was sitting on has gone on into the dark, or stopped to let her off.
		else if (shift.run.fight !== fight) this.go(); else { if (this.beyond || this.camping) this.camp(); this.resume(); }
	}
	#fork(): void {
		this.shift!.replace(this.alerts.stretches());
		this.#tell();
		const { steps, run, next } = this.shift!, { train, direction } = run, station = this.at, scale = Math.min(this.scene?.view.scale ?? 1, Math.max(1, Math.floor(CAR * devicePixelRatio))) / devicePixelRatio;
		this.trains.cars = steps.map((step) => { if (step.bus) return { at: step.at, name: 'Shuttle bus', load: this.content.shifts.loads[step.load]!.name, bus: true, ...(step.pays && { finds: this.trains.left(`bus/${run.seed}/${[run.at.station, step.to].sort().join('/')}`, step.load, run.early) }), to: this.name(step.to) }; const riders = this.trains.known.find((c) => c.trip === train!.trip)?.riders, picture = this.scene?.portrait({ trip: train!.trip, direction, cars: train!.cars, loads: train!.loads, station, ...(riders && { riders }) }, step.at); return { ...this.trains.car(step), ...(step.pays && { finds: this.trains.left(train!.service, step.load) }), ...(step.to !== next && { to: this.name(step.to) }), ...(picture && { picture: { src: picture.src, width: picture.columns * scale } }) }; });
		// Once whatever the clock says: a long pause on the way, or a train running late, and the old time means nothing.
		if (this.shift!.run.train && this.trains.riding?.live && !this.moved) void this.railway.look(Date.now());
		this.stop('fork');
		this.second();
	}
	/** What there is to know before choosing. It's said again every second, because the real train can slow down. */
	#tell(): void {
		const shift = this.shift!, { run } = shift, buses = shift.steps.filter((s) => s.bus), next = buses.length > 1 ? null : buses[0]?.to ?? shift.next, from = this.at, to = next ? this.stations.indexOf(next) : -1;
		if (run.train && this.trains.stops) this.trains.stops = this.railway.stops(run.train.trip, this.trains.stops);
		// Past a lit station the cars differ, and some don't fight at all.
		const fights = next && run.train && !run.train.bus && !run.lit.includes(next) ? shift.lasts(this.railway.seconds(from, to, this.trains.stops, this.now), [next]) : 0;
		Object.assign(this, { pockets: [...this.#haul(run.found), ...this.#things(run.carrying)], here: this.name(shift.here), hereLit: run.lit.includes(shift.here), hereHome: run.homes.includes(shift.here), homely: this.save.has.map((id) => this.content.keeps[id]?.says).find(Boolean) ?? '', hereAlert: this.alerts.troubleAt(shift.here, (name) => `Alert: ${name.toLowerCase()}.`), next: next ? this.name(next) : '', nextAlert: next ? this.alerts.troubleAt(next, (name) => `${name} there.`) : '', ride: fights ? nextTime(fights * 1e3) : '', aboard: !!run.train, last: !next && !buses.length, onFoot: run.train ? [] : shift.walks(run.direction).map((id) => ({ id, name: this.name(id) })) });
	}
	/** Rides on to the next stop, in one of the cars there are, or walks on to one of the stations that are next. */
	onward(car?: number, to?: string): void {
		const shift = this.shift!, { run } = shift, { by } = shift.steps.find((s) => s.at === car) ?? {};
		shift.ride(this.trains.hops(run.direction, this.now, by ?? run.train?.to), car, to);
		this.go();
	}
	getOff(): void { const shift = this.shift!; shift.getOff(); if (shift.run.phase === 'over') this.#end(); else this.go(); }
	go(): void { this.entered(); this.owed = 0; this.screen = 'play'; this.#listen(); }

	#end(): void {
		// Once a trip. A second tap on the way out would be paid again.
		if (this.#over === this.shift) return;
		this.#over = this.shift;
		const { run } = this.shift!, left = kept(run), home = this.#homecoming();
		this.save.camp = this.lent = null;
		delete this.save.wait;
		this.save.skips = run.skips;
		this.save.has = [...new Set([...this.save.has, ...home])];
		this.save.purse = pocket(this.content, $state.snapshot(this.save.purse), left);
		this.keep();
		if (this.save.reports) this.#reports?.add(report(run, numbersOf(this.world)));
		this.ended = { home: run.end === 'home', left: this.#gone(run), dark: !run.lit.includes(this.home) ? this.homeName : run.homes.includes(run.at.station) && !run.won.includes(roomFor(this.content, run.at.line)) && run.fight!.kind === 'station' ? `The ${this.line.name}` : '', trains: run.kind !== 'owl' || !!run.train, stops: run.stops, killed: run.killed, cleared: run.cleared.map((id) => this.name(id)), kept: [...(run.got ?? []).map((id) => `the ${this.content.tools[id]!.name.toLowerCase()}`), ...this.#haul(left), ...this.#things(home)], lost: left.length < run.found.length || run.carrying.length > this.shift!.brought.length, still: run.still ? `${stillThere(this.content, run.still.id, this.name(run.still.at))}.` : '' };
		this.stop('end');
		// In time for when she's back on the platform.
		this.downloads.lookForNew();
	}
	/** The lights have just come on somewhere. */
	#cleared(): void {
		const { run, here } = this.shift!;
		this.here = this.name(here);
		// The first time there's something to find where she is, she's told so. Whoever's found anything knows already.
		this.leftHere = !!toTake(this.content, run) && !this.save.seen.includes('left') && ![...this.save.has, ...run.carrying].some((id) => this.content.keeps[id]?.at);
		if (this.leftHere) this.#knows('left');
		this.stop('lit');
		// She has a look round first. Nobody tells her anything until she's been somewhere.
		this.alerts.rest = -Infinity;
	}
}
