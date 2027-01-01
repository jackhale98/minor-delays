import type { Art } from '../art/check.ts';
import { art, later } from '../art/index.ts';
import { lives } from '../art/places.ts';
import { mapOf, numbersOf, published, rails, type World } from '../content/index.ts';
import { boardFor } from '../content/switchboard.ts';
import type { Line, StationFacts, Try, Visit } from '../content/types.ts';
import { Scene, type TrainHere } from '../drawing/scene.ts';
import type { Clear } from '../drawing/view.ts';
import { CLIMB } from '../drawing/stairs.ts';
import type { TrainId } from '../drawing/trains.ts';
import { beyondAt, toTake } from '../rules/beyond.ts';
import { bossOf, nameless, seen, underway as wakeful, vigor } from '../rules/boss.ts';
import { build, given, pieces, ready } from '../rules/builds.ts';
import { fromWater } from '../rules/surroundings.ts';
import { across, atGap } from '../rules/cars.ts';
import { atPlatform, dashes, leaving, safe, STEP, overrun } from '../rules/fight.ts';
import { gift } from '../rules/hits.ts';
import { gatesOf, leadsOn, offOf, openPassage, passagesOf, roomFor, unlockable } from '../rules/home.ts';
import { report } from '../rules/report.ts';
import { spraying } from '../rules/hose.ts';
import { doorways, stuck } from '../rules/parts/doors.ts';
import { crowded, ends, middle } from '../rules/parts/ends.ts';
import { seenTo } from '../rules/parts/locks.ts';
import { hers, stillThere, yours } from '../rules/loan.ts';
import { Shift, type Step } from '../rules/shift.ts';
import type { Clack, Pick as Extra } from '../rules/switchboard.ts';
import { byZone, cargo, fixing, type Found, kept, leftIn, pocket, type Purse } from '../rules/finds.ts';
import { type StationLamp, stationLamps } from '../rules/lamps.ts';
import { affords, armed, buy, type Sale, shelf, takes } from '../rules/shop.ts';
import type { Camp, Fight, Input, Run, Trouble } from '../rules/state.ts';
import { ahead, bused, placeAt, platformOf, reach, rideable, stand, trackOf } from '../rules/track.ts';
import { about, type Posted, short, told } from './notice.ts';
import { clockTime, count, list, money, nextTime } from './words.ts';
import { MbtaFeed } from '../trains/mbta.ts';
import { sky } from '../trains/daylight.ts';
import { HOLD, PlatformClock } from '../trains/platform-clock.ts';
import { liveAlert, type LiveAlert, type RawAlert, underway } from '../trains/alerts.ts';
import type { ShiftKind } from '../trains/shift.ts';
import { TimetableStore } from '../trains/timetable-store.ts';
import type { BoardRow, StopTimes } from '../trains/types.ts';
import { type Choice, Controls } from './controls.ts';
import { Deliveries } from './deliveries.ts';
import { type Going, Soundtrack } from './music.ts';
import { PlatformTrains, twins } from './platform.ts';
import { type Dot, dots, due, type FeedState, Railway, Subway, trainsAt } from './railway.ts';
import { aboard, dayOut } from './rider.ts';
import { Reports } from './reports.ts';
import { anew, canKeep, deviceStore, forgets, load, note, type Save, Tab, TRY } from './save.ts';
import { type Sound, Sounds } from './sound.ts';
import { soonest, Switches, type Wait } from './switches.ts';
import { Speaker } from './speaker.ts';
import { boughtBy, kindsIn, type Picks, intoDark, owned, powersBy, rough, shellsFor, toEnd, toTool, Trial, twistsIn, withBosses } from './trial.ts';
import { addressOf, asked, fits, HOME, type Look, Looking, roomsIn, roomsWhere, SPARE, stationsFor, USUAL, WAY, whereIs } from './look.ts';
import { Version, WHILE_GONE } from './version.ts';
import { WallMap } from './wall-map.svelte.ts';
import type { OnMap } from '../map/paint.ts';

export type Screen = 'notice' | 'map' | 'weapons' | 'machine' | 'camp' | 'read' | 'books' | 'lamps' | 'lit' | 'skip' | 'play' | 'got' | 'paused' | 'choose' | 'fork' | 'walk' | 'end' | 'version' | 'trial' | 'rooms' | 'switchboard' | 'bus' | 'stairs' | 'anew' | 'late';
/** What the button by something on a lit platform says. */
const USES = { map: 'Map', weapons: 'Workbench', machine: 'Fare machine', lights: 'Lights off', camp: 'Camp', read: 'Read', books: 'Books', lamps: 'Lamps', take: 'Take home', tool: 'Pick up', down: 'Go down', up: 'Go up', open: 'Open', build: 'Build', fix: 'Clear it', bus: 'Shuttle bus', lock: 'Lock it', press: 'Press it', unbar: 'Take the bar off', board: 'Get on', alight: 'Get off', swap: 'Take' } as const;
/** Whether the address has ?test on it. */
export const testing = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('test');
export interface BoardLine { trip: string; to: string; when: string; load: string; /** What it's carrying. */ cargo: string; /** The number on the front, once it's in, if she's looked after it at the switchboard. */ number?: string; here: boolean; /** Which way it leaves on the screen, and on the strip. If it's to the right, it's at the bottom edge, and otherwise at the top. */ right: boolean; /** Whether it's going toward home. */ homeward: boolean }
/** One edge of the platform, and what comes in there: the top, where everything goes left, and then the bottom, where it goes right. */
interface Side { way: 0 | 1; trains: PlatformTrains; /** The trains still to come to it. */ rows: BoardRow[]; /** The two cars at the doorways. */ cars: Car[] }
/** The cars of a train that's come in. */
interface Known { trip: string; cars: string[]; crowds: (string | null)[]; riders: { id: string; at: number }[] }

/** How long a new menu ignores presses, in milliseconds. A thumb may still be on its way to a button from the fight. */
const SETTLE = 400;
/** With this long to go to the next stop, it asks what's posted, so the answer's there when she is. In seconds. */
const STOPPING = 6;
/** Close enough to the day's first train to wait for it, in milliseconds. */
const SOON = 3 * 6e4;
/** A train due this soon after one that's in comes in right behind it, in milliseconds. */
const BEHIND = 25e3;
/** What's left on the sign before a train that a menu held comes in, in milliseconds. */
const GRACE = 2e3;
/** How long she pushes at the end of the platform before she's asked about walking, in seconds. The map at home is right beside it. */
const PUSH = 0.2;
/** With nothing due your way for this long, in milliseconds, she's told she can walk. */
const LONG = 10 * 6e4;
/** Past this the board gives the hour it comes and not how long it'll be, in milliseconds. */
const HOUR = 60 * 6e4;
/** How long she stands still with nothing going on before anybody tells her anything, in seconds. */
const STILL = 0.8;
/** Seconds between the lights being on and being told so. It's time to see it. */
const SINKS = 1.2;
/** A skip won't reach a train later than this, in milliseconds. It's a wait and not a night. */
const FAR = HOUR;
/** Nor is it for a train that's this close, in milliseconds. That one's as good as in. */
const CLOSE = 2e4;
/** How long the music makes way for the brakes, from the first beep, in seconds. */
const BRAKES = 1.7;
/** And for how long when it comes to a stand. */
const STANDS = 1.2;
/** The switchboard says her train's coming this long before it's put away, and with less than this to go it isn't worth taking out, in seconds. */
const WARN = 20, LEAST = 13;
/** How long it's up for once the round's over, to say how that went, and how long the platform's back before her train pulls in, in seconds. */
const ENDS = 1.6, SEES = 0.8;
/** A train that's all at once this much nearer than it was, and this near to opening its doors, is one to go and meet. So is any other that's in this long before hers, unless she's said which is hers. All in seconds. */
const SOONER = 8, NEAR = 9, TOGETHER = 4;
/** Back within this long, in milliseconds, it's still the same wait. */
const WAITS = 30 * 6e4;
/** At the switchboard there's something left out for every so many trains seen in clean in a row, and no more than this for one wait. */
const PAYS = 3, AT_MOST = 2;
/** What each thing that happens there sounds like. Any that go in a row have their own. */
const CLACKS: Partial<Record<Clack['type'], Sound>> = { cut: 'cut', spent: 'shut', turned: 'block', boarded: 'hurt', shaken: 'die', dart: 'arc', marked: 'overhead', kept: 'win', missed: 'down', picked: 'tool' };
/** What's written down as it happens there, because she'd miss it. */
const KEEPS: ReadonlySet<Clack['type']> = new Set(['kept', 'missed', 'off', 'picked']);
/** How often the music looks at where the trains are, in milliseconds. */
const GLANCE = 5e3;
/** For testing: shuttle alerts that were recorded once, by the line they're for. */
const SHUTTLES = Object.fromEntries(Object.entries(import.meta.glob<{ default: { recorded: string; data: RawAlert[] } }>('../../tests/recorded/alerts-*-shuttles.json')).map(([path, open]) => [/alerts-(.+)-shuttles/.exec(path)![1]!, open]));
/** Where a train's going once buses have taken over from here. */
const IDLE = 'Not in service';
/** Hints are shown until they've done their job, then never again. */
const HINTS = {
	move: 'Left thumb to move.',
	keys: 'Arrow keys to move.',
	stop: 'Stop to attack.',
	doors: 'Walk through the doors to board.',
	brake: 'Stand still when the train brakes.',
	tunnel: 'Walk off the end into the tunnel.',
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
/** How near the way to another line she is when it's clear that's where she's going, in game pixels. */
const HEADING = 170;
/** How long she waits with nothing on screen before she's told why, in milliseconds. */
const PATIENT = 4000;
/** How long "Try again" stays down once she's pressed it, in milliseconds: at least this, and at most, however long it takes to hear anything. */
const PRESSED = { least: 700, most: 3000 };
/** How long it has to have been quiet before it gets what she might want later, in seconds. */
const QUIET = 3;
/** What she's told when a line's drawings haven't come. The page itself says the same when it's the game that hasn't. */
export const LATE = 'We are experiencing minor delays.';
/** What's left to do at home once the nests are gone. */
const GET = 'Get the lights';

/** A line's board of lamps, one for each of its stations. */
export interface LampBoard { id: string; name: string; colors: readonly string[]; lamps: (StationLamp & { name: string })[] }
/** A line's books on the shelf at home, in the order its stations come. `colors` are its sign's, lit and then not. */
export interface Shelf { id: string; name: string; colors: readonly string[]; books: { id: string; name: string }[] }
/** A station's page, as it's read. `on` is the thing it's written on, and `shelved` is when it came off the shelf, so that's where it goes back. */
export interface Page extends StationFacts { name: string; on: string; shelved: boolean }
/** Something for sale, as its screen shows it. */
export interface Ware extends Sale { hers: boolean; enough: boolean; /** The zones of the tickets it would take, and a null for each one she's short. */ stubs: (string | null)[]; /** All of it in words, for a screen reader. */ says: string }
/** How big a car's picture gets on a button. Any bigger and two of them don't fit beside each other on a laptop. */
const CAR = 3;
/** A car to choose, as it's shown on screen. The picture's width is in the page's own pixels. */
export interface Car { at: number; name: string; load: string; /** It's the bus up on the street, and not a car. */ bus?: boolean; /** What's been left behind in it. */ finds?: string; /** What she's got for clearing it at the switchboard. */ prize?: Prize | null; /** Where it stops, if that isn't the next station. */ to?: string; picture?: { src: string; width: number } }
/** What a train she's cleared is worth, in words and as a mark for the sign. */
export interface Prize { says: string; mark: string; growth: boolean }
/** One of the next few trains here, at the switchboard. It has the same number on the line as on the sign. `left` is how many seconds until its doors open. */
export interface Awaited { n: number; service: string; to: string; when: string; left: number; mine: boolean; direction: 0 | 1; /** Whether it's going toward home, as on the sign. */ homeward: boolean; aboard: number; prize: Prize | null; /** What it'd be with nothing left on it. */ worth: Prize | null }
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
	readonly #rails = Object.fromEntries([...this.world.lines].map(([id, folder]) => [id, rails(folder)]));
	readonly homeName = this.#name(this.home);
	/** The station she's at, by its id. */
	standing = $state<string>(this.home);
	/** The tools she has, to pick one from. */
	tools = $derived(Object.entries(this.content.tools).filter(([id]) => this.save.tools.includes(id)));
	readonly controls = new Controls();
	/** Set by the page, so a controller can work its buttons. */
	onmenu: ((choice: Choice) => void) | null = null;
	/** The room this page was opened to look at, if it was. */
	readonly #asked = testing() ? asked(this.content, this.world.lines, this.home, location.search) : null;
	/** A page like that never touches a save, not even the test page's. */
	readonly #store = this.#asked ? forgets() : deviceStore();
	/** The ?test page sends none. */
	readonly #reports = testing() ? null : new Reports(this.#store);
	#stations = this.#rails[this.line.id]!.stations;
	/** Every line anyone's looked at, home's among them. They ask the MBTA together. */
	readonly #railways = new Map<string, Railway>();
	readonly #feed = new MbtaFeed();
	/** The map with her lines open on it, and every train on it at once. */
	#lines = mapOf(this.world); #subway = this.#everywhere();
	readonly #clock = new PlatformClock();
	readonly #speaker = new Speaker();
	readonly #sounds = new Sounds(this.#speaker, this.content.sounds);
	readonly #music = new Soundtrack(this.#speaker);
	/** Where the trains are, for the music, and when it last looked. */
	#out: Dot[] = []; #outAt = -Infinity;
	readonly #version = new Version();
	#scene: Scene | null = null;
	#shift: Shift | null = null;
	/** The last one that ended, and has been paid. */
	#over: Shift | null = null;
	#sides = this.#newSides();
	#rowsAt = -Infinity;
	#stops: StopTimes | null = null;
	/** The cars of the last few trains to come in. The one she's on is among them. */
	#cars: Known[] = [];
	/** The train you're on, as the board had it. */
	#riding: BoardRow | null = null;
	/** The ends of the platform you can walk off. There aren't any while the lights are off, or backing away from something would ask her to leave. */
	#exits = { down: false, up: false };
	/** Which of those are the way on. She can still walk where there's a bus, but nobody sends her that way. */
	get #tunnels() { const { down, up } = this.#exits; return { down: down && !this.#idle(0), up: up && !this.#idle(1) }; }
	/** The tunnel she's pushing toward, and for how long, so she's asked once each time she heads for it. And the one she's said yes to. */
	#toward: 0 | 1 | null = null; #pushed = 0; #sure: 0 | 1 | null = null;
	/** Where she'd be walking to, and when a train goes that way instead. */
	walk = $state<{ way: 0 | 1; to: string; homeward: boolean; when: string } | null>(null);
	#settling: ReturnType<typeof setTimeout> | undefined;
	#message = 0; #newsLeft = 0; #voiceLeft = 0; #tape: { fight: Fight; left: number } | null = null;
	#switches: Switches | null = null;
	#before = 0; #owed = 0;
	/** Milliseconds added to the platform's time by skipping the wait, and to the real time when trying another hour. */
	#skipped = 0; #moved = $state(0);
	#shown: Hint | Told | null = null;
	/** What she was last told about something in a room, where, and whether being told is all there is to it. */
	#hinted: { fight: Fight; as: Told; once: boolean } | null = null;
	/** How long that's been up, in seconds of the fight. */
	#upFor = 0;

	/** Where there are buses in place of trains from here, for the sign and for upstairs: each way there's one, and the station it goes to. */
	buses = $state<{ way: 0 | 1; to: string; homeward: boolean }[]>([]);
	/** What the sign says about them. */
	shuttle = $state('');
	screen = $state<Screen>('play');
	/** The lights are on, so there's nothing to fight. And what she could use from here, as its button says it. */
	safe = $state(true); near = $state(''); /** That's nothing that has to be done now. */ quiet = $state(false); /** Where pulling the cord would get her off, for its button. */ pulls = $state('');
	/** The hint that's up goes along the top, because she'd be behind it. */ above = $state(false);
	/** There's a train in along the bottom of the screen, so nothing else should be down there. */
	low = $state(false); /** She's off the platform, so the sign hangs at the right. Every way back is at the left or in the middle, and she'd be behind it. */ off = $state(false); /** The side doors open in here, so the big words keep clear of them. */ sided = $state(false);
	/** She's out on a trip, or something has happened since she was last fresh. Either way there's something to give up. */
	away = $state(false); begun = $state(false);
	/** Whether the menu has been up long enough to press. */
	settled = $state(true);
	/** She's pressed Reload, and the new version is on its way. */
	reloading = $state(false);
	/** The ?test page has a save of its own, and never so much as looks at the real one. Whatever's tried there goes on after a reload. */
	readonly #slot = testing() ? TRY : undefined;
	readonly #tab = new Tab(this.#store, this.#slot);
	save = $state(this.#saved());
	/** Whether the last save will still be there tomorrow. */
	kept = $state(true);
	/** Whether the platform's ahead of the real trains or behind them, after a skip or a menu. */
	adrift = $state(false);
	feed = $state<FeedState>('looking'); kind = $state<ShiftKind>('day');
	/** The trouble on her line, the worst first: along all of it, then the nearest. None of it reaches home, and what she's sorted out isn't there for her any more. */
	alerts = $state.raw<LiveAlert[]>([]);
	/** The same, as it's told to her: at the stations that are lit, the nearest first, and then along the whole line. And how much of it's new, when somebody's telling her. */
	posted = $state.raw<Posted[]>([]); /** All of that for each line that's open on the map, hers first. */ troubles = $state.raw<{ line: Line; alerts: LiveAlert[]; posted: Posted[] }[]>([]); fresh = $state.raw<{ rows: Posted[]; more: number; /** Whether there's somebody in the booth at home to read it out. */ kept: boolean }>({ rows: [], more: 0, kept: false });
	/** The map at home, and what's on it: the trains, and the next one each way from here. They're brought up to date every second. */
	readonly map = new WallMap(this.#lines, this.home);
	dots = $state<OnMap[]>([]); ways = $state<{ to: string; when: string }[]>([]);
	/** What's on screen during a fight. */
	title = $state(''); /** What the train has to say. */ voice = $state(''); /** A recording that's playing. It has the sign to itself, trains and all, until it's over or she's gone. */ aloud = $state(''); progress = $state(0); /** Something's holding the doors, so it's not getting any nearer, and this is what the train has to say about it. */ stuck = $state(''); /** Trouble at this station, or on the whole line, for the sign. */ warning = $state(''); message = $state(''); hint = $state(''); /** What she's just found, where there's no other screen to say it on. */ news = $state(''); board = $state<BoardLine[]>([]); /** The two cars at the doorways, or the ones to choose from at a stop, from left to right. */ cars = $state<Car[]>([]); closed = $state(false); first = $state('');
	/** Whether the title is a boss's name, and whether what's about to hit runs all along the floor, which the buttons would be in the way of. */
	boss = $state(false); sweeping = $state(false);
	/** Whether there's one up at the windows, or there was. Its name goes along the bottom so they can be seen, and so does whatever the train says. */
	atWindows = $state(false);
	/** A pair of doors that's about to open, or has, where she can't see it: which side it's off, and whether something's holding it. */
	doors = $state<{ side: 'left' | 'right'; open: boolean; held: boolean }[]>([]);
	/** The next train each way, if she can skip to it, and how many skips she has. */
	skippable = $state<BoardLine[]>([]); skips = $state(0);
	/** Where the times come from. After a skip, or a menu that held a train, they're real, and they aren't now. */
	readonly source = $derived(this.feed !== 'live' ? 'On the timetable' : this.adrift ? '' : 'Live');
	awaited = $state<Awaited[]>([]);
	/** At the switchboard: how many trains she's seen in clean in a row and the most ever, and what she can pick from between two of them. */
	clean = $state({ now: 0, best: 0 }); choices = $state<Extra[]>([]);
	/** Her own train's in, and that's how it went: where it goes, whether it was clean, and what she's got for it. */
	result = $state<{ to: string; clean: boolean; says: string } | null>(null);
	/** What turns up for her once there have been so many clean in a row, or null once there's been as much of that as there is in one wait. */
	turnsUp = $state<{ at: number; mark: string } | null>(null);
	/** Whether there's a switchboard to take out: on a platform with the lights on and no train at it. */
	switchable = $state(false);
	waits = $state({ dash: 0, special: 0, bait: 0 });
	/** How many dashes she has now, and how many she could have. */
	dashes = $state({ now: 1, most: 1 });
	/** For the screens between fights. */
	offers = $state<string[]>([]); here = $state(''); hereLit = $state(false); hereHome = $state(false); homely = $state(''); leftHere = $state(false); hereAlert = $state(''); nextAlert = $state(''); next = $state(''); ride = $state(''); aboard = $state(false); from = $state<Run['from']>(null);
	ended = $state({ home: false, left: true, dark: '', trains: true, stops: 0, killed: 0, cleared: [] as string[], kept: [] as string[], lost: false, still: '' });
	/** What's in her hands while it isn't hers yet. */
	lent = $state<{ tool: string | null } | null>(null);
	/** What she has in her hands, hers or not. On a test link that isn't what's in the save. */
	#held = $state('');
	get arm(): string { return this.#held || this.save.weapon; }
	/** The lamp boards, a line each, and which one's up. */
	boards = $state.raw<LampBoard[]>([]); boardOn = $state('');
	/** The station page she's holding, the ones on the shelf, a line at a time, and which line's are up. */
	page = $state<Page | null>(null); shelf = $state.raw<Shelf[]>([]); shelfOn = $state('');
	/** The tool she's just picked up, and whether what it does goes on the left of her or the right. */
	got = $state<{ name: string; text: string; thing: string; left: boolean } | null>(null);
	/** How many powers she's still to take here, and the one she's just taken. */
	more = $state(1); took = $state('');
	/** What turned up at this stop, what she has on her, and what's at home. */
	found = $state(''); pockets = $state<string[]>([]);
	/** What there is to spend, and to spend it on, the cheapest first. */
	cash = $derived(money(this.save.purse.cents)); tickets = $derived(byZone(this.content, this.save.purse.tickets)); wares = $derived(shelf(this.content, this.#owns).map((s) => this.#ware(s)));
	/** The piece of home she's standing where she'd put, what it costs, and whether she can have it. */
	plan = $state<{ id: string; name: string; cost: string; wants: string; ready: boolean } | null>(null);
	/** The weapons on the bench, hers or not. One she has to find isn't there until she has. */
	weapons = $derived(Object.entries(this.content.weapons).filter(([id, w]) => (!w.hidden && !w.from) || this.#owns.includes(id)).sort(([, a], [, b]) => Number(!!a.from) - Number(!!b.from)));
	#paying: ReturnType<typeof setTimeout> | undefined;

	/** `world` and `drawings` are the published ones, unless a test has made its own. `deliveries` bring the rest of the drawings. */
	constructor(world: World = published, drawings: Art = art, deliveries = new Deliveries(drawings, later)) {
		super(world, drawings, deliveries);
		this.#on(this.line.id);
		this.#listen();
	}

	/** A line's trains, from the first time anyone looks. */
	#on(id: string): Railway {
		const known = this.#railways.get(id);
		if (known) return known;
		const { line, timetable } = this.world.lines.get(id)!, store = new TimetableStore(line, timetable, this.#store, undefined, '../'), railway = new Railway(line, this.#feed, store, () => this.#hers.map((id) => this.#on(id)));
		this.#railways.set(id, railway);
		void store.refresh(Date.now());
		return railway;
	}

	#everywhere(): Subway { return new Subway(this.#lines.runs.map((r) => ({ id: r.route, stations: r.stations })), this.#feed); }
	/** The lines she can ride: home's own, and any she has a room for. */
	get #hers(): string[] { return [...new Set([this.world.home.line, ...this.#won.flatMap((id) => this.content.rooms[id]?.line ?? [])])]; }
	/** She's at the map. A line she's brought home since the last time is open on it now. */
	#unfold(): void {
		const hers = this.#hers, open = new Set(this.#lines.runs.flatMap((r) => (r.open ? [r.line.id] : [])));
		if (open.size !== hers.length || hers.some((id) => !open.has(id))) { this.#lines = mapOf(this.world, hers); this.#subway = this.#everywhere(); }
		this.map.open(this.#lines, this.line.id);
	}
	/** The trains on the line she's on. */
	get #railway(): Railway { return this.#on(this.line.id); }
	/** Puts her on a line, and what was said about the last one away. */
	#onto(id: string): void {
		if (id === this.line.id) return;
		this.line = this.world.lines.get(id)!.line;
		this.#stations = this.#rails[id]!.stations;
		this.alerts = this.posted = [];
		this.#outAt = -Infinity;
	}

	/** The shift as the rules have it. The screens don't need it, but tests do. */
	get run(): Run | null { return this.#shift?.run ?? null; }
	/** The stations on this line that are lit. */
	get lit(): string[] { return this.line.stations.map((s) => s.id).filter((id) => this.save.lit.includes(id)); }
	/** The station you're at, or home, by its place in the list. */
	get #at(): number { return this.#stations.indexOf(this.#shift?.here ?? this.home); }
	/** The next station that way, whichever platform she's on, or undefined at the end of the line. */
	#beside(way: 0 | 1): string | undefined { const { run } = this.#shift!; return ahead(trackOf(run), run.at.station, way)[0]; }
	get #now(): number { return Date.now() + this.#moved; }
	/** The platform's time: the real one, less however long a menu has held it. */
	get #platformNow(): number { return this.#clock.time(this.#now) + this.#skipped; }
	/** Live trains, unless it's pretending to be another hour. After skipping the wait they're still the real ones, only sooner. */
	get #live() { return this.#moved ? null : this.#railway.live(Date.now()); }
	get #state(): FeedState { return this.#moved ? 'timetable' : this.#railway.state(Date.now()); }
	/** Any station's name, whichever line it's on. */
	#name(id: string): string { return [...this.world.lines.values()].flatMap((l) => l.line.stations).find((s) => s.id === id)!.name; }

	/** Starts drawing. `calm` is for people who ask their device for less movement. */
	start(canvas: HTMLCanvasElement, calm: boolean): () => void {
		this.map.calm = calm;
		this.#scene = new Scene(canvas, this.art, this.content, calm);
		let frame = 0;
		const go = (t: number) => { this.#frame(t); frame = requestAnimationFrame(go); };
		frame = requestAnimationFrame(go);
		const second = setInterval(() => this.#second(), 1000);
		void this.#railway.look(Date.now()).then(() => this.#second());
		this.#lookForNew();
		if (this.save.reports) void this.#reports?.send();
		this.#leaveNote();
		// It may have heard about a new version by then, when there was nowhere to ask.
		this.#once(this.#needs, () => { if (this.#asked) this.lookAt(this.#asked); else if (!this.#wake()) this.begin(); this.#second(); this.#offerNew(); });
		// The music waits until everything on the first screen is here and drawn.
		const music = setTimeout(() => { if (!this.save.quiet) this.#music.load(); }, 1500);
		return () => { cancelAnimationFrame(frame); clearInterval(second); clearTimeout(music); this.#speaker.want(false); };
	}
	/** How many of the page's own pixels go to one of the game's. */
	get dot(): number { return (this.#scene?.view.scale ?? 2) / devicePixelRatio; }
	resize(width: number, height: number, clear: Clear): { width: number; height: number; scale: number } {
		const v = this.#scene!.resize(width, height, clear);
		this.#draw();
		return { width: v.columns * v.scale, height: v.rows * v.scale, scale: v.scale };
	}

	/** Once a second: the map, and a look at the feed while a choice depends on it. */
	#second(): void {
		if (this.screen === 'fork') { if (this.#shift!.run.train && JSON.stringify(this.#shift!.run.buses) !== JSON.stringify(this.#stretches())) return this.#fork(); this.#tell(); }
		if (this.screen === 'walk') this.#walkTo(this.walk!.way);
		if (this.screen === 'bus' || this.screen === 'stairs') { this.#reroute(); if (!this.buses.length) this.resume(); }
		if (this.screen === 'skip') { const now = this.#after, all = this.#due(now); this.skippable = this.skippable.map((t) => { const r = all.find((r) => r.trip === t.trip); return r ? { ...t, when: this.#when(r, now) } : t; }); }
		this.#ask();
		if (this.deliveries.gone) void this.#outdated();
		this.#sendFor();
		if (!this.#resting) return;
		this.#hear();
		this.#chart();
	}
	/**
	 * Asks where the trains are, while a choice depends on it. With the whole map in view that's one request for every line on it, in
	 * place of the line's own. They take turns, so looking at the map asks no more often than standing on the platform. What's posted is
	 * asked about at every stop as well, from just before she's there, so she knows where the buses are when she chooses.
	 */
	#ask(): void {
		if (document.hidden || this.#moved) return;
		const { train, fight } = this.#shift?.run ?? {}, real = Date.now();
		// On the platform that includes a menu, for as long as it holds the trains.
		const choosing = this.screen === 'map' || this.screen === 'switchboard' || ((this.#waiting || this.#offHome || this.#beyond) && (this.screen === 'play' || (this.screen !== 'end' && this.#clock.holding(this.#now)))) || (this.screen === 'fork' && this.#coming);
		const one = this.screen !== 'map' ? this.#railway : this.map.up ? this.#on(this.map.up) : this.#subway;
		if (choosing && due(one, Math.max(this.#subway.asked, ...[...this.#railways.values()].map((r) => r.asked)), real)) void one.look(real).then(() => this.#chart());
		const stopping = !!train && (this.screen === 'fork' || (this.screen === 'play' && !!fight && fight.left < STOPPING));
		if (stopping || choosing) void this.#railway.lookForAlerts(real);
	}
	/** Every train on the map, if that's what it last asked for. */
	get #seen() { return this.screen === 'map' && !this.map.up && !this.#moved ? this.#subway.spots(Date.now()) : null; }
	/** What the map says. */
	#chart(): void {
		if (this.screen !== 'map') return;
		const { up } = this.map, seen = this.#seen, now = this.#now, on = up ? this.#on(up) : this.#railway;
		this.feed = seen ? 'live' : this.#moved ? 'timetable' : on.state(Date.now());
		const trains: OnMap[] = seen ? seen.map(({ route, at, direction }) => ({ run: route, at, direction })) : this.#lines.runs.flatMap(({ line: { id }, open, stations }, run) => {
			if (!open || (up && up !== id)) return [];
			// Counted along the run and not the line, whose list can have other branches in it.
			const railway = this.#on(id), at = (n: number) => stations.findIndex((s) => s.id === open.line.stations[n]!.id);
			return dots(railway.line, railway.timetable, now, this.#moved ? null : railway.live(Date.now())).flatMap((d) => {
				const a = at(Math.floor(d.at)), b = at(Math.ceil(d.at));
				return a < 0 || b < 0 ? [] : [{ run, direction: d.direction, at: a + (b - a) * (d.at % 1) }];
			});
		});
		// Where there are buses, that's what's on the map.
		const shut = this.#lines.runs.map(({ line: { id }, open, stations }) => (open && (!up || up === id) ? this.#shut(stations, id) : []));
		this.dots = [...shut.flatMap((closed, run) => closed.flatMap((c, i) => (c ? [{ run, direction: 1 as const, at: i + 0.5, bus: true as const }] : []))), ...trains.filter((d) => trainsAt(d.at, shut[d.run]!))];
		// Another line's trains come in where she is too, if she's at home: in the room there.
		if (on !== this.#railway) {
			const { line } = on, { here, run } = this.#shift!, at = line.stations.findIndex((s) => s.id === here), rows = at < 0 ? [] : on.board(at, now, this.#moved ? null : on.live(Date.now())).filter((r) => r.at > now), next = rows[0], buses = this.#stretches(line.id);
			this.closed = !!next && on.kind(rows, now) === 'owl' && next.at - now >= SOON;
			this.first = this.closed ? clockTime(next!.at, line.timezone) : '';
			this.ways = this.closed ? [] : ([1, 0] as const).flatMap((way) => { const r = rows.find((r) => r.direction === way), to = r && reach(run.lines[line.id]!, buses, here, way, line.stations[r.to]!.id).at(-1); return to ? [{ to: this.#name(to), when: this.#when(r, now) }] : []; });
			return;
		}
		// The board is the platform's, so it agrees with the one she goes back to: its clock, and any train that's in.
		const held = this.#after, here = this.#in, all = this.#due(held), coming = all.filter((r) => !this.#came(r)), first = coming[0];
		this.kind = this.#railway.kind(this.#timed(held), held);
		this.closed = this.kind === 'owl' && !here.length && !(first && first.at - held < SOON);
		this.first = this.closed && first ? clockTime(first.at, this.line.timezone) : '';
		this.ways = this.closed ? [] : ([1, 0] as const).flatMap((way) => { const r = [...here, ...coming].find((r) => r.direction === way); return r && !this.#idle(way) ? [{ to: this.line.stations[this.#ends(r)]!.name, when: this.#when(r, held) }] : []; });
	}
	/** When a train's due, as a board says it. */
	#when(row: BoardRow, now: number): string { const { trains } = this.#sideOf(row.direction), here = row === trains.row; return here && !trains.coming ? (trains.open ? 'Boarding' : 'Leaving') : trains.row && trains.waiting.includes(row) ? 'Next' : here || row.at - now < 1e3 ? 'Arriving' : row.at - now > HOUR ? clockTime(row.at, this.line.timezone) : nextTime(row.at - now); }
	/** Whose drawings there have to be before she can start: the line she's on, and the one she'd be on if she went back home. The ?test page goes anywhere, so that's all of them. */
	get #needs(): string[] { const { camp } = this.save; return testing() ? this.deliveries.all : [...new Set([camp?.at?.line ?? this.#roomLine(), this.#roomLine()])]; }
	/** The lines on the far side of a way through: a room at home's own, or every one a passage goes to. */
	#linesOf(room: string): string[] { const { rooms } = this.content, { line, leads } = rooms[room]!; return line ? [line] : Object.values(leads ?? {}).flatMap((l) => rooms[l.room]!.line ?? []); }
	/** Whether all of those can be drawn. */
	#there(room: string): boolean { return this.#linesOf(room).every((id) => this.deliveries.has(id)); }
	/** Every room at home, and every passage between them. */
	readonly #ways = Object.keys(this.content.rooms).filter((id) => this.#linesOf(id).length);
	/** How many seconds in a row there's been nothing going on. */
	#quiet = 0;
	/**
	 * Sends for other lines' drawings, so they're here by the time she is. The line that's open on the map, and one she's by the way to, come
	 * straight away. Any others she can ride come one at a time once it's quiet, after the music.
	 */
	#sendFor(): void {
		const { fight } = this.#shift?.run ?? {}, { content } = this, { up } = this.map;
		if (!fight || this.screen === 'late') return;
		if (!this.#resting && fight.kind !== 'passage') { this.#quiet = 0; return; }
		const { run } = this.#shift!, { player: p, room } = fight, can = unlockable({ content, run, fight }), ways = passagesOf(content, room).filter((id) => content.rooms[id]!.open || run.opened.includes(id) || can.includes(id));
		const by = ways.filter((id) => Object.values(content.rooms[id]!.leads!).some((l) => l.room === room && Math.hypot(l.x - p.x, l.y - p.y) < HEADING));
		this.deliveries.want([...(this.screen === 'map' && up && this.#hers.includes(up) ? [up] : []), ...by.flatMap((id) => this.#linesOf(id))]);
		if (++this.#quiet > QUIET) this.deliveries.quietly([...this.#hers, ...ways.flatMap((id) => this.#linesOf(id))]);
	}
	/** What she's waiting to go on with, for which lines, and since when. */
	#next: { lines: readonly string[]; then: () => void; since: number } | null = null;
	/** Whether she's been told why, and if so, whether it's only slow. And what she can do besides wait, if there's anything. */
	late = $state<'' | 'slow' | 'failed'>(''); back = $state.raw<(() => void) | null>(null);
	/** Goes on once these lines can be drawn, which nearly always they can be. Until then that's all there is on screen, and it goes on asking. */
	#once(lines: readonly string[], then: () => void, back: (() => void) | null = null): void {
		if (lines.every((id) => this.deliveries.has(id))) return then();
		this.#next = { lines, then, since: Date.now() };
		this.late = '';
		this.asking = false;
		this.back = back && (() => { this.#next = null; back(); this.#settle(); });
		this.deliveries.want(lines, true);
		this.deliveries.hurry(lines);
		this.controls.letGo();
		this.screen = 'late';
		this.#settle();
	}
	#waitsFor(): void {
		const { lines, then, since } = this.#next!;
		if (lines.every((id) => this.deliveries.has(id))) { this.#next = null; return then(); }
		this.late = this.deliveries.failed(lines) ? 'failed' : Date.now() - since > PATIENT ? 'slow' : '';
		const pressed = Date.now() - this.#pressed;
		if (this.asking && (pressed >= PRESSED.most || (pressed >= PRESSED.least && !this.deliveries.asks(lines)))) this.asking = false;
	}
	/** Whether she's just pressed "Try again", and when. */
	asking = $state(false); #pressed = 0;
	/** She's asked it to try again. If the file's gone, that's a look for a newer game as well. */
	tryAgain(): void {
		if (this.screen !== 'late' || this.asking) return;
		this.asking = true;
		this.#pressed = Date.now();
		if (this.deliveries.gone) void this.#outdated(0);
		this.deliveries.again();
	}
	/** The way through that hasn't taken her because what's there can't be drawn yet, and how she was pushing at it. She's still there until she goes anywhere else, or does anything else. */
	#stuckAt: { to: string; fight: Fight; x: number; y: number } | null = null;
	/** At the way to a room that isn't here yet, she stops as she would at a closed gate. If she's still there when it comes, it takes her then. */
	#atWay(input: Input): void {
		const shift = this.#shift!, fight = shift.run.fight!, { x, y } = input, unseen = input.unseen = this.#ways.filter((id) => !this.#there(id)), to = unseen.length || this.#stuckAt ? shift.walksTo(input) : null;
		if (to && unseen.includes(to)) {
			const lines = this.#linesOf(to);
			this.deliveries.want(lines);
			if (this.#stuckAt?.to !== to) this.deliveries.hurry(lines);
			this.#stuckAt = { to, fight, x, y };
			Object.assign(input, { x: 0, y: 0, dash: false });
			return this.#notYet();
		}
		const at = this.#stuckAt;
		if (!at) return;
		if (at.fight !== fight || (to !== at.to && (Math.hypot(x, y) > 0.2 || input.dash || input.special || input.bait))) this.#stuckAt = null;
		else if (unseen.includes(at.to)) { if (!this.message || this.message === LATE) this.#say(LATE, 1.5); } else if (shift.walksTo({ ...input, x: at.x, y: at.y }) === at.to) Object.assign(input, { x: at.x, y: at.y }); else this.#stuckAt = null;
	}
	/** She's told it isn't here yet. If she'd need a newer game for it, that's what she's asked about. */
	#notYet(): void {
		if (this.deliveries.gone && this.#version.another && !this.begun && this.#safeToReload) this.#stop('version'); else this.#say(LATE, 1.5);
	}
	/** A line's drawings aren't up there under the name this game knows, so there may be a newer one. With nothing on screen to lose it goes straight to that, and otherwise she's asked as usual. */
	async #outdated(least = WHILE_GONE): Promise<void> {
		await this.#version.look(Date.now(), least);
		if (this.screen !== 'late') return this.#offerNew();
		if (this.reloading || !this.#version.another || (this.#shift && !this.#safeToReload)) return;
		this.reloading = true;
		const version = await this.#version.fetch(this.#needs);
		if (version && this.screen === 'late') return this.#version.reload(version);
		this.reloading = false;
	}
	/** Whether everything will still be there after. */
	get #safeToReload(): boolean { return this.kept && canKeep(this.#store); }
	/** Whether she's at home, lights on or off, and whether they're on. */
	get #waiting(): boolean { const f = this.#shift?.run.fight; return !!f && atPlatform(f); }
	get #home(): boolean { return this.#shift?.run.fight?.kind === 'home'; }
	/** The room at home she's in, or that the room she's in is off. The trains there come and go whichever she's in, and she can hear them. */
	get #platformBy(): string | null { const f = this.#shift?.run.fight; return !f ? null : this.#waiting ? roomFor(this.content, this.#shift!.run.at.line) : offOf(this.content, f.room) ?? (this.#between ? roomFor(this.content, this.#shift!.run.at.line) : null); }
	/** In a passage from one of her platforms to another line's. She can hear the trains at the one she came from, but the board's back there. */
	get #between(): boolean { const { run } = this.#shift!, { room, kind } = run.fight!; return kind === 'passage' && !offOf(this.content, room) && run.won.includes(roomFor(this.content, run.at.line)); }
	/** In a room off home, with no platform of its own. */
	get #offHome(): boolean { return !this.#waiting && this.#platformBy !== null; }
	/** In a place off a station. The trains still come and go overhead. */
	get #beyond(): boolean { const f = this.#shift?.run.fight; return f?.kind === 'beyond' && f.lights !== 'off'; }
	/** In a room of its own that keeps its station dark. No train stops until it's lit. */
	get #unlit(): boolean { return this.#shift?.run.fight?.lights === 'off'; }
	/** Somewhere with the lights on. */
	get #resting(): boolean { return this.#home || this.#camping; }
	get #camping(): boolean { return this.#shift?.run.fight?.kind === 'stop'; }
	/** What the MBTA has posted for a line now. For testing, it's what it once had. */
	#posts(line: string): LiveAlert[] { const railway = this.#on(line); return this.#replay ? (this.#replay.line === line ? this.#replay.said : []) : !this.#moved && (railway.live(Date.now()) || this.#seen) ? railway.alerts : []; }
	/** The same, without the shuttles. Those are buses, and not the lights out. */
	#said(line: string): LiveAlert[] { return this.#posts(line).filter((a) => !a.shuttle); }
	/** The shuttles running on a line this minute. They start and stop when the MBTA says, and when its trains do. Away from home the last answer stands, however old it is, or they'd be gone in the middle of a trip whenever the MBTA doesn't answer. */
	#shuttles(id = this.line.id): LiveAlert[] {
		const railway = this.#on(id), now = this.#now, real = Date.now(), said = this.#replay ? (this.#replay.line === id ? this.#replay.said : []) : !this.#moved && (!this.#home || railway.heard(real)) ? railway.alerts : [], buses = said.filter((a) => underway(a, now));
		// The platform knows what hour it is on its own line. On any other it's what it is where she'd set out from.
		return !buses.length || (id === this.line.id ? this.kind : railway.kind(railway.board(this.#place(railway.line), now, this.#moved ? null : railway.live(real)), now)) === 'owl' ? [] : buses;
	}
	#stretches(id?: string): string[][] { return this.#shuttles(id).map((a) => a.shuttle!.stations); }
	/** Whether it's buses between each of these stations on a line and the next. */
	#shut(stations: readonly { id: string }[], id?: string): boolean[] { const buses = this.#stretches(id); return stations.slice(1).map((s, i) => bused(buses, stations[i]!.id, s.id)); }
	/** Tells the rules where the buses are, and the sign. They're asked again every second, because an alert can come, go or change at any time. The stairs stay where they are while she's on them. */
	#reroute(): void {
		if (this.#climb) return;
		const shift = this.#shift!;
		shift.replace(this.#stretches());
		const buses = this.#waiting || (this.#offHome && !this.#between) ? ([1, 0] as const).flatMap((way) => { const to = shift.busTo(way); return to ? [{ way, to: this.#name(to), homeward: this.#homeward(way) }] : []; }) : [];
		if (JSON.stringify(buses) === JSON.stringify(this.buses)) return;
		this.buses = buses;
		// The trains on the sign are out of date.
		this.#rowsAt = -Infinity;
		const { here, run } = shift;
		this.shuttle = !buses.length ? '' : this.#replaces(run.buses.find((b) => !b.length || b.includes(here)) ?? []);
	}
	/** What's said about one, on the sign and over the speakers. */
	#replaces(stretch: readonly string[], line = this.line): string {
		const [first, last] = [stretch[0], stretch.at(-1)];
		return `Shuttle buses replace trains and some riders ${first && last ? `between ${this.#name(first)} and ${this.#name(last)}` : `on the ${line.name}`}.`;
	}
	#replay: { line: string; said: LiveAlert[] } | null = null;
	/** The day they were recorded, if they aren't really up now. */
	recorded = $state('');
	/** What she's sorted out is kept by the alert and the station. */
	#mark(alert: LiveAlert, id: string): string { return `${alert.id} ${id}`; }
	/** The trouble at stations when she last set off, or went for it. */
	#promises: LiveAlert[] = [];
	/** Catches up on the trouble there is. Alerts are only ever the ones posted now, but whatever was at a station when she set off for it is still there, so she never goes for nothing. If it's turned into something about a person, it was never there. */
	#hear(): void {
		const said = this.#said(this.line.id), still = this.#home ? [] : this.#promises.filter((a) => !said.some((b) => b.id === a.id) && !this.#railway.unfit.includes(a.id));
		this.alerts = this.#remains([...said, ...still]);
		this.#shift!.getReady({ alerts: this.#trouble });
		this.#reroute();
		const rows = this.#rowsOf();
		if (JSON.stringify(rows) !== JSON.stringify(this.posted)) this.posted = rows;
		// The map has all of hers on it, the one she's on first.
		const others = (this.screen === 'map' ? this.#hers : []).filter((id) => id !== this.line.id).map((id) => { const { line } = this.world.lines.get(id)!, alerts = this.#remains(this.#said(id), line); return { line, alerts, posted: this.#rowsOf(alerts, line) }; }), all = [{ line: this.line, alerts: this.alerts, posted: this.posted }, ...others];
		if (JSON.stringify(all.map((t) => [t.alerts, t.posted])) !== JSON.stringify(this.troubles.map((t) => [t.alerts, t.posted]))) this.troubles = all;
	}
	/** Where she is on a line, or where she'd set out from. */
	#place({ stations }: Line): number { const at = stations.findIndex((s) => s.id === this.#shift?.here); return at < 0 ? stations.findIndex((s) => s.id === this.home) : at; }
	/** What's still wrong on a line, out of what's been posted for it: along all of it, and then the nearest first. */
	#remains(posted: readonly LiveAlert[], line = this.line): LiveAlert[] {
		const { homes } = this.#shift!.run, { fixed } = this.save.alerts, at = this.#place(line), id = (i: number) => line.stations[i]!.id, far = (a: LiveAlert) => (a.stations.length ? Math.min(...a.stations.map((i) => Math.abs(i - at))) : -1);
		return posted.map((a) => ({ ...a, stations: a.stations.filter((i) => !homes.includes(id(i)) && !fixed.includes(this.#mark(a, id(i)))), all: !a.stations.length })).filter((a) => a.all || a.stations.length).sort((a, b) => far(a) - far(b));
	}
	/** What a station pays, or null if it's dark. Being paid for lighting it is another matter. */
	#pays(id: string): number | null { return this.save.lit.includes(id) ? fixing(this.content, this.#shift!.run.out[id]!).worth : null; }
	#rowsOf(alerts: readonly LiveAlert[] = this.alerts, line = this.line, heard: readonly string[] = []): Posted[] {
		const from = this.#place(line), id = (i: number) => line.stations[i]!.id, near = (i: number) => Math.abs(i - from), paid = new Set<number>(), one = (a: LiveAlert, at: number | null): Posted => {
			const first = at !== null && !paid.has(at);
			if (first) paid.add(at);
			return { id: at === null ? a.id : this.#mark(a, id(at)), text: told(a), station: at === null ? null : line.stations[at]!.name, at: at === null ? null : id(at), sign: about(a).sign, pays: first ? money(this.#pays(id(at))!) : null };
		};
		const lit = alerts.flatMap((a) => { const [at] = a.stations.filter((i) => this.save.lit.includes(id(i))).sort((a, b) => near(a) - near(b)); return at === undefined ? [] : [{ a, at }]; }).sort((a, b) => near(a.at) - near(b.at));
		return [...lit.map(({ a, at }) => one(a, at)), ...alerts.filter((a) => !a.stations.length).map((a) => one(a, null)), ...this.#shuttles(line.id).filter((a) => !heard.includes(a.id)).map((a) => ({ ...one(a, null), text: this.#replaces(a.shuttle!.stations, line), sign: 'whole' }))];
	}
	/** How long she's stood somewhere lit with nothing going on, in seconds. */
	#rest = 0;
	/** The train she's just seen in at the switchboard. */
	#seeing: string | null = null;
	/** How long until she's told what she's done, once the lights are on. */
	#sinks = 0;
	/** Anything she hasn't been told about, once she's standing still on a platform with the lights on, no train in, no hammer in her hand, and none she's just seen in at the switchboard still to come. */
	#tellHer(): void {
		const { run } = this.#shift!, fight = run.fight!, { told } = this.save.alerts;
		if (!fight.player.still) this.#rest = 0;
		else if (!this.#resting || fight.over || fight.raising || this.#sides.some(({ trains, rows }) => trains.row || rows.some((r) => r.service === this.#seeing && !trains.came(r))) || this.message) this.#rest = Math.min(this.#rest, 0);
		else this.#rest += STEP;
		if (this.#rest < STILL) return;
		if (this.posted.every((p) => told.includes(p.id.split(' ')[0]!))) return;
		// One for each station and the line first. Any others at the same station are for the same visit.
		const again = (p: Posted) => p.station !== null && !p.pays, rows = this.#rowsOf(this.alerts.filter((a) => !told.includes(a.id)), this.line, told).sort((a, b) => +again(a) - +again(b));
		this.fresh = { rows: rows.slice(0, 2), more: Math.max(0, rows.length - 2), kept: lives(this.art.home.camp, 'booth-keeper', { lit: run.lit.filter((id) => id !== run.home).length, built: run.built }) };
		told.push(...new Set(rows.map((p) => p.id.split(' ')[0]!)));
		this.#keep();
		this.#stop('notice');
	}
	/** The trouble at a station, on the first of some lines that has any there. */
	#about(id: string, on: readonly { line: Line; alerts: readonly LiveAlert[] }[] = [{ line: this.line, alerts: this.alerts }]): LiveAlert[] { return on.map(({ line, alerts }) => { const at = line.stations.findIndex((s) => s.id === id); return alerts.filter((a) => a.stations.includes(at)); }).find((here) => here.length) ?? []; }
	/** What's wrong at a station, in a few words: what's been posted where the lights are on, and what it'll do to her where they aren't. */
	#troubleAt(id: string, does = (name: string) => `${name}.`, here = this.#about(id)): string {
		return !here.length ? '' : this.save.lit.includes(id) ? short(told(here[0]!), this.#name(id)) : does(this.content.shifts.alerts[here[0]!.kind]!.name);
	}
	/** The card for a station on the map: what's wrong there, and what it's worth to her. */
	trouble(id: string): { text: string; pays: string | null } | null {
		const here = this.#about(id, this.troubles), pays = here.length ? this.#pays(id) : null, says = this.#troubleAt(id, undefined, here);
		if (!here.length) return null;
		if (pays === null) return { text: `${says} ${this.content.shifts.alerts[here[0]!.kind]!.text}`, pays };
		return { text: `${says}${here.length > 1 ? ` And ${here.length - 1} more.` : ''}`, pays: money(pays) };
	}
	/** The trouble, in words, before she gets to it: a stop away, or down the stairs here, or on the whole line. Anything farther off is on the map. */
	get #warning(): string {
		const { here, run } = this.#shift!, near = [this.#beside(0), here, this.#beside(1)].flatMap((id) => { const words = id && (id !== here || run.fight!.back || beyondAt(this.content, here)) ? this.#troubleAt(id) : ''; return words ? [{ name: this.#name(id!), words }] : []; });
		const [whole] = this.alerts, says = [...new Set(near.map((n) => n.words))].map((words) => `${list(near.filter((n) => n.words === words).map((n) => n.name))}. ${words}`);
		return says.length ? says.join(' ') : whole && !whole.stations.length ? `${this.line.name}. ${this.content.shifts.alerts[whole.kind]!.name}.` : '';
	}
	/** The trouble, as the rules want it. */
	get #trouble(): Trouble[] { return this.alerts.map((a) => { const { thing } = about(a); return { kind: a.kind, stations: a.stations.map((i) => this.#stations[i]!), ...(thing && { thing }) }; }); }
	/** Whether the real train you're on still has the next stop ahead of it, give or take a minute. */
	get #coming(): boolean {
		const { run, next } = this.#shift!;
		return !!run.train && !!this.#riding?.live && !!next && (this.#stops?.get(this.#stations.indexOf(next)) ?? 0) > Date.now() - 6e4;
	}
	/** For testing: a real morning of alerts, recorded once, with the line lit from home as far as the nearest station they're about. She hears about them again. `there` puts her on that platform, with the powers she'd have from the ride. */
	async replay(there = false): Promise<void> {
		const { default: { data, recorded } } = await import('../../tests/recorded/alerts-blue-new-and-old.json'), all = this.#stations, house = all.indexOf(this.home), far = (i: number) => this.#shift!.run.out[all[i]!]!;
		const said = (data as RawAlert[]).flatMap((a) => liveAlert(this.line, a) ?? []), about = said.flatMap((a) => a.stations).filter((i) => i !== house).sort((a, b) => far(a) - far(b)), at = about[0] ?? house;
		this.#moved = 0;
		this.#replay = { line: this.line.id, said };
		this.recorded = new Date(`${recorded}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
		this.alerts = [];
		if (there) this.visit(all[at]!, []);
		this.save.lit = all.slice(Math.min(house, at), Math.max(house, at) + 1);
		this.save.alerts = { told: [], fixed: [] };
		if (there) { this.save.camp!.powers = this.#ridden(all[at]!); this.#keep(); this.#wake(); } else { this.begin(); this.#keep(); }
		this.#second();
	}
	/** For testing: as many powers as the ride from home to there gives her. */
	#ridden(to: string): Record<string, number> { const all = this.#stations; return Object.fromEntries(Object.keys(this.content.powers).slice(0, Math.floor(Math.abs(all.indexOf(to) - all.indexOf(this.home)) / this.content.shifts.passing)).map((id) => [id, 1])); }
	/** For testing: shuttle alerts, recorded once, each time the next one: a stretch with home in it, one that hasn't, the whole line, and one that hasn't started. `there` puts her on a platform out along the line where the trains stop and the buses start, with a power for each stop on the way, and `past` has the lights on at every one of its stops but the last. It's as if they'd been posted today, at an hour when there are trains. */
	async shuttles(there = false, past = false, id = this.line.id): Promise<void> {
		const { default: { data, recorded } } = await SHUTTLES[id.toLowerCase()]!(), railway = this.#on(id), { line } = railway, now = Date.now(), all = data.flatMap((a) => liveAlert(line, a) ?? []), one = all[there ? 1 : this.#posted++ % all.length]!, { stations } = one.shuttle!, start = line.stations.findIndex((s) => s.id === stations[0]);
		let moved = 0;
		while (moved < 24 && railway.kind(railway.board(start, now + moved * 36e5, null), now + moved * 36e5) === 'owl') moved++;
		const later = now + moved * 36e5 - Date.parse(`${recorded}T17:00Z`);
		this.#replay = { line: id, said: [{ ...one, shuttle: { stations, when: one.shuttle!.when.map(({ from, to }) => ({ from: from + later, to: to && to + later })) } }] };
		this.recorded = new Date(`${recorded}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
		this.alerts = [];
		this.#moved = moved * 36e5;
		this.save.alerts = { told: there ? [one.id] : [], fixed: [] };
		if (there) { this.visit(stations[0]!, [], false, this.#moved); this.save.alerts.told = [one.id]; this.save.camp!.powers = this.#ridden(stations[0]!); if (past) this.save.lit.push(...stations.slice(1, -1)); this.#keep(); this.#wake(); } else { delete this.save.wait; const { won, opened } = this.#through(id); Object.assign(this.save, { won: [...new Set([...this.save.won, ...won])], opened: [...new Set([...this.save.opened, ...opened])] }); this.begin(id); this.#keep(); }
		this.#second();
	}
	#posted = 0;
	/** The lines there are any for, home's own first. */
	readonly shuttled = [...this.world.lines.values()].filter(({ line: { id } }) => SHUTTLES[id.toLowerCase()]).map(({ line: { id, name } }) => ({ id, name: id === this.world.home.line ? '' : `, ${name}` })).sort((a, b) => a.name.length - b.name.length);
	/** For testing: what she'd have by the time she was out on a line. That's the room at home where its trains stop, and the way to it. */
	#through(line: string): Pick<Save, 'won' | 'opened'> { const room = roomFor(this.content, line); return room === this.#first ? { won: [], opened: [] } : { won: [room], opened: gatesOf(this.content, room) }; }
	/** For testing: home at another hour, by the timetable. Null goes back to now. */
	pretend(kind: ShiftKind | null): void {
		this.#moved = 0;
		this.#replay = null;
		this.recorded = '';
		delete this.save.wait;
		this.begin();
		if (kind) { const start = Date.now(); for (let h = 0; h < 24 * 4; h += 0.25) { this.#moved = h * 36e5 + 1; const rows = this.#railway.board(this.#at, start + this.#moved, null); if (this.#railway.kind(rows, start + this.#moved) === kind) break; } }
		this.begin();
		// It's the same map, with whatever was up close still there.
		const { up, picked } = this.map;
		this.#unfold();
		Object.assign(this.map, { up, picked });
		this.#stop('map');
		this.#second();
	}

	/** For testing: the stations with a fight of their own, on the platform or in a place off it, the line home's on first. One that isn't in the game yet says so. */
	readonly places = [...new Map([this.line, ...[...this.world.lines.values()].map((l) => l.line)].flatMap(({ stations }) => stations.map((s) => [s.id, s.name] as const)))].filter(([id]) => id in this.content.beyond || Object.values(this.content.rooms).some((r) => r.kind === 'station' && r.at === id)).map(([id, name]) => ({ id, name: `${name}${this.world.content.beyond[id]?.hidden ? ' (rough)' : ''}`, place: this.content.beyond[id]?.name, boss: !!bossOf(this.content, id) }));
	/** For testing: every tool there's a way to get. */
	readonly gifts = Object.keys(this.content.tools).filter((id) => this.content.tools[id]!.from && !this.content.tools[id]!.hidden);
	/** For testing: on a station's platform with the lights on, with these tools and nothing opened yet. With `end`, at the end of the place off it. `moved` keeps a pretend hour. With `dark`, she's just off the train and hasn't lit it yet. */
	visit(station: string, tools: string[], end = false, moved = 0, dark = false): void {
		this.#moved = moved;
		const { weapon, seen, quiet, built, purse } = this.save, line = [this.line.id, ...this.world.lines.keys()].find((id) => this.world.lines.get(id)!.line.stations.some((s) => s.id === station))!, all = this.world.lines.get(line)!.line.stations.map((s) => s.id), at = all.indexOf(this.home), stops = Math.abs(all.indexOf(station) - at);
		// What she's bought here doesn't come into it, except for a weapon.
		const owns = [...(this.save.owns ?? []).filter((id) => this.content.weapons[id]), ...owned(this.content, boughtBy(stops / Math.max(at, all.length - 1 - at)), weapon)];
		const camp = Shift.start(this.content, { ...this.#today(line, station), owns, seed: Math.floor(Math.random() * 2 ** 31), weapon, line, home: this.home }).run;
		this.save = { ...load({ getItem: () => null }), weapon, seen, quiet, built, owns, purse, lit: [this.home, station], tools, tool: tools[0] ?? null, ...this.#through(line) };
		this.save.camp = { version: camp.version, seed: camp.seed, ids: 1, weapon, powers: this.#some(powersBy(stops)), health: camp.full, full: camp.full, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: camp.skips, log: camp.log, cleared: [], at: stand(camp.lines, line, station), home: this.home, been: [this.home, station] };
		this.#wake();
		if (end) { toEnd(this.#shift!); this.#entered(); }
		if (dark) { intoDark(this.#shift!); Object.assign(this.save, { lit: [this.home], camp: null }); this.#entered(); }
		this.#keep();
		this.#second();
	}

	/** For testing: this many powers, by chance. None of them is more health, and none's for a ride unless she's going on one. */
	#some(many: number, riding = false): Record<string, number> {
		const some = Object.entries(this.content.powers).filter(([, p]) => !p.hidden && !p.needs && !p.gives.health && (riding || !p.riding)), powers: Record<string, number> = {};
		for (let left = many; left > 0; left--) { const [id, { max }] = some[Math.floor(Math.random() * some.length)]!; powers[id] = Math.min(max, (powers[id] ?? 0) + 1); }
		return powers;
	}
	/** For testing: any weapon there is, wherever she goes next. */
	readonly arsenal = Object.entries(this.content.weapons).filter(([, w]) => !w.hidden).map(([id, { name }]) => ({ id, name }));
	give(weapon: string): void { this.save.owns = [...new Set([...this.#owns, weapon])]; this.pick(weapon); }
	/** For testing: straight onto a train somewhere that only goes one stop, with a power for each stop on the way there, and no more health than she starts with. */
	readonly tries = this.world.tries ?? [];
	hop({ line, from, way, load = 'busy', tool }: Try): void {
		const { weapon } = this.save, { numbers } = this.content.fleets[line]!, [first, last] = numbers.at(-1)!.map(Number) as [number, number], car = first + Math.floor(Math.random() * ((last - first) / 2 - 3)) * 2, seed = Math.floor(Math.random() * 2 ** 31);
		this.#moved = 0;
		const shift = Shift.start(this.content, { ...this.#today(line, from), seed, weapon, line: this.world.home.line, home: this.home, lit: [this.home], alerts: [], lights: false, ...(tool && { tools: [tool], tool }) }), { run } = shift;
		run.at = stand(run.lines, line, from, way);
		run.phase = 'boarding';
		this.#fresh(shift);
		const all = this.#stations, to = all[all.indexOf(from) + (way ? 1 : -1)]!, trip = `try-${seed}`;
		run.powers = this.#some(Math.abs(all.indexOf(from) - all.indexOf(this.home)), true);
		shift.board({ trip, service: trip, direction: way, to, load, loads: Array<string>(6).fill(load), cars: Array.from({ length: 6 }, (_, i) => `${car + i}`) }, this.#hops(way, this.#now, to));
		this.#go();
	}
	/** For testing: one of the places to try, with the tools from the stations on the way there. */
	readonly visits = (this.world.visits ?? []).filter(({ at }) => this.#stations.includes(at));
	drop({ at, as }: Visit): void {
		const all = this.#stations, far = (id: string) => Math.abs(all.indexOf(id) - all.indexOf(this.home)), tools = this.gifts.filter((id) => as === 'lit' || far(this.content.tools[id]!.from!) < far(at));
		// Whatever's in the cabinet there is still in it.
		if (as === 'swap') { this.save.owns = this.#owns.filter((id) => this.content.weapons[id]?.from !== at); this.save.weapon = this.weapons.find(([id]) => id === this.save.weapon && this.hers(id))?.[0] ?? this.weapons.find(([id]) => this.hers(id))![0]; }
		this.visit(at, tools, as === 'boss', 0, as === 'dark');
		if (as === 'tool' || as === 'swap') { toTool(this.#shift!, this.#ridden(at), as); this.#entered(); this.#camp(); }
	}
	/** The gate at home she has the key to, if she's never opened one: where it is. */
	get #fits(): { x: number; y: number } | undefined { const { run } = this.#shift!, { rooms } = this.content; return this.save.seen.includes('gate') || !run.fight ? undefined : unlockable({ content: this.content, run, fight: run.fight }).flatMap((id) => Object.values(rooms[id]!.leads!)).find((l) => l.room === run.fight!.room); }
	/** Opens a passage from home for good. */
	unlock(passage: string): void {
		const { run } = this.#shift!;
		if (!openPassage({ content: this.content, run, fight: run.fight! }, passage)) return;
		this.save.opened = [...run.opened];
		this.#sounds.play('open');
		if (!this.save.seen.includes('gate')) this.#learned('gate');
		this.#keep();
	}
	/** For testing: home, with a passage from it open and what's through it still to be won. */
	readonly passages = gatesOf(this.content, this.#first).map((id) => ({ id, name: `${list(leadsOn(this.content, id, this.#first).map((room) => this.world.lines.get(this.content.rooms[room]!.line!)!.line.name))}, from the gate` }));
	goThrough(passage: string): void {
		const rooms = leadsOn(this.content, passage, this.#first);
		this.save.won = this.save.won.filter((id) => !rooms.includes(id));
		this.begin(this.world.home.line);
		this.unlock(passage);
		this.#second();
	}
	/** For testing: home on her first night, back from her first trip, a few pieces in, or with all there is. */
	settle(so: 'first' | 'trip' | 'some' | 'all'): void {
		const { weapon, seen, quiet } = this.save, all = so === 'all', house = this.#stations.indexOf(this.home), many = { first: 1, trip: 2, some: 4, all: Infinity }[so];
		const lit = this.#stations.toSorted((a, b) => Math.abs(this.#stations.indexOf(a) - house) - Math.abs(this.#stations.indexOf(b) - house)).slice(0, many), { keeps } = this.content;
		this.#moved = 0;
		this.save = {
			...load({ getItem: () => null }), weapon, seen, quiet, owns: [], lit, read: lit.slice(1), built: pieces(this.content).map((b) => b.id).slice(0, { first: 0, trip: 0, some: 3, all: Infinity }[so]),
			has: so === 'trip' ? [] : Object.keys(keeps).filter((id) => all || lit.includes(keeps[id]!.at ?? '')), tools: all ? this.gifts : [], purse: so === 'first' ? { cents: 0, tickets: {} } : { cents: so === 'trip' ? 215 : 700, tickets: { '1A': 1 } }
		};
		this.#keep();
		this.quit();
	}

	/** For testing: a car with whatever growth somebody wants a look at, and what's in it now. */
	#trial: Trial | Looking | null = null; trying = $state<Picks | null>(null);
	readonly kinds = kindsIn(this.content);
	shellsFor(kind: string) { return shellsFor(this.art, [...this.world.lines.values()], kind); }
	twistsFor(kind: string) { return twistsIn(this.content, this.art, kind); }
	tryOut(change: Partial<Picks> = {}): void {
		const picks = { ...(this.trying ?? { kind: this.kinds[0]!.id, wears: 0, twist: null, count: 1, crowd: false }), ...change };
		this.trying = picks;
		this.#trial = new Trial(this.content, { ...this.#today(), seed: Math.floor(Math.random() * 2 ** 31), weapon: this.save.weapon, line: this.world.home.line, home: this.home }, picks, this.shellsFor(picks.kind)[picks.wears]);
		this.#fresh(this.#trial.shift);
		this.title = this.kinds.find((k) => k.id === picks.kind)!.name;
		// Choosing isn't something to wait out.
		if (this.screen === 'trial') return this.#draw();
		this.#stop('trial');
	}
	/** For testing: the room she's looking at, and what there is to look at. */
	looking = $state<Look | null>(null);
	readonly rooms = roomsIn(this.content, this.world.lines, this.home);
	/** Where to go to start looking. It's another page, so the save on this one is safe. */
	readonly anyRoom = addressOf({ room: this.rooms.find((k) => k.kind === 'Car')!.rooms[0]!.id, at: '', hour: '', weapon: '', growth: '', power: USUAL });
	/** Everywhere there's something to look at: each line's stations, then the rest. */
	readonly spots = [...[...this.world.lines.values()].map(({ line }) => ({ name: line.name, all: line.stations.filter(({ id }) => id !== this.home && this.roomsOf(id).length).map(({ id, name }) => ({ id, name })) })), { name: 'Elsewhere', all: [{ id: HOME, name: 'Home' }, { id: WAY, name: 'Cars and tunnels' }, { id: SPARE, name: 'Not at a station yet' }].filter(({ id }) => this.roomsOf(id).length) }];
	roomsOf(where: string) { return roomsWhere(this.content, this.world.lines, this.home, where); }
	/** Where she's looking. */
	get spot(): string { return whereIs(this.content, this.looking!); }
	/** Goes somewhere else, and looks at the first thing there. At a station that's its fight. */
	goLook(where: string): void { const [first] = this.roomsOf(where); if (first) this.lookAt({ room: first.id, at: where }); }
	stationsOf(room: string) { return stationsFor(this.content, this.world.lines, this.home, room); }
	lookAt(change: Partial<Look>): void {
		const look = this.looking = fits(this.content, this.world.lines, this.home, { room: this.rooms[0]!.rooms[0]!.id, at: '', hour: '', weapon: '', growth: '', ...this.looking, ...change }), { alerts: _, ...today } = this.#today();
		this.#trial = new Looking(this.content, { ...today, seed: 3, weapon: this.save.weapon, tools: this.gifts }, { line: this.world.home.line, station: this.home }, look);
		this.#fresh(this.#trial.shift);
		history.replaceState(null, '', addressOf(look));
		if (this.screen === 'rooms') this.#draw(); else this.screen = 'play';
	}


	/** What there is to build with. */
	get #means() { return { purse: $state.snapshot(this.save.purse), read: this.save.read.length, tools: this.save.tools.length }; }
	get #ready(): string[] { return ready(this.content, this.#built, this.#means); }
	get #built(): string[] { return this.save.built ?? []; }
	get #owns(): string[] { return this.save.owns ?? []; }
	/** Whether she can take a weapon. */
	hers(weapon: string): boolean { return armed(this.content, this.#owns, weapon); }
	/** Takes a weapon from the workbench. */
	pick(weapon: string): void { if (!this.hers(weapon)) return; this.save.weapon = weapon; this.#keep(); this.#shift?.getReady({ weapon }); this.#held = weapon; }
	/** The weapon she's pressed on the workbench, to see it. One that's hers she takes in hand as well. Looking at one that isn't changes nothing. */
	eyed = $state('');
	eye(weapon: string): void { this.eyed = weapon; this.pick(weapon); }
	/** Takes a tool to bring along. */
	bring(tool: string): void { this.save.tool = tool; this.#keep(); this.#shift?.getReady({ tool }); }
	#ware(sale: Sale): Ware {
		const { id, name, text, price } = sale, { purse } = this.save, hers = this.#owns.includes(id), enough = affords(this.content, purse, price), got = takes(this.content, purse, price), stubs = Array.from({ length: price.tickets ?? 0 }, (_, i) => got[i] ?? null);
		const cost = price.cents === undefined ? `${count(price.tickets, 'ticket')}, zone ${price.zone} or higher.${enough ? ` Takes ${list(got.map((zone) => `zone ${zone}`))}.` : ''}` : `${money(price.cents)}.`;
		return { ...sale, hers, enough, stubs, says: `${name}. ${text} ${hers ? 'Yours.' : cost}` };
	}
	/** Buys something, and takes it in hand if it's a weapon. The money and what it bought are written down together, before anything else can happen. */
	buy(id: string): void {
		if (!this.settled || this.#paying !== undefined || (this.screen !== 'weapons' && this.screen !== 'machine')) return;
		const deal = buy(this.content, { purse: $state.snapshot(this.save.purse), owns: this.#owns }, id), weapon = this.content.weapons[id] && id;
		if (!deal) return;
		Object.assign(this.save, deal, weapon && { weapon });
		this.#keep();
		this.#shift?.getReady({ owns: deal.owns, weapon, ready: this.#ready });
		// A second tap was meant for the first thing, not whatever she can afford next.
		this.#paying = setTimeout(() => (this.#paying = undefined), SETTLE);
		this.#sounds.play('choose');
		if (this.screen === 'machine') this.#scene?.sell();
	}
	/** What's kept on the device, made ready for the game as it is now. A try starts with the lights on at home, where the map with its buttons is. */
	#saved(save = this.#tab.load()): Save {
		const { weapons } = this.content;
		// Whoever lit home when all of it was there from the start keeps all of it.
		save.built ??= save.lit.includes(this.home) ? pieces(this.content).map((b) => b.id) : [];
		save.built = [...new Set([...save.built, ...given(this.content, this.#first, save)])];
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
	#keep(): void { this.#agree(); this.kept = this.#tab.keep($state.snapshot(this.save)) ?? this.kept; this.#leaveNote(); }
	/** For the page to read next time. The ?test page has everything, so it has nothing to say. */
	#leaveNote(): void { if (!testing()) note(this.#store, this.#needs); }
	/** She's on this page now. If she's played on another since, it goes on from there, and says so. */
	#toThis(): boolean {
		if (!this.#tab.here()) { this.#agree(); return false; }
		this.save = this.#saved();
		if (!this.save.reports) this.#reports?.forget();
		this.#once(this.#needs, () => { if (!this.#wake()) this.begin(); this.#say('Picking up where you left off', 3); });
		return true;
	}
	/** What a controller's pressed on a menu, unless the menu was from before she played somewhere else. */
	#menu(): void { const choice = this.controls.menu(this.#pad); if (choice && !this.#toThis()) this.onmenu?.(choice); }

	/** The room at home a new game starts in. */
	get #first(): string { return roomFor(this.content, this.world.home.line); }
	/** The rooms at home that are hers. */
	get #won(): string[] { return [...new Set([...(this.save.lit.includes(this.home) ? [this.#first] : []), ...this.save.won])]; }
	/** What a shift needs to know about today, at a station on one of the lines. */
	#today(line = this.world.home.line, station = this.home) {
		const now = this.#now, railway = this.#on(line);
		this.kind = railway.kind(railway.board(this.#rails[line]!.stations.indexOf(station), now, this.#moved ? null : railway.live(Date.now())), now);
		return { kind: this.kind, lines: this.#rails, lit: this.save.lit.filter((id) => Object.values(this.#rails).some((l) => l.stations.includes(id))), has: [...this.save.has], built: [...this.#built], ready: this.#ready, owns: [...this.#owns], tools: [...this.save.tools], tool: this.save.tool, opened: [...this.save.opened], won: this.#won, alerts: line === this.line.id ? this.#trouble : [], buses: this.#stretches(line) };
	}
	/** How much of what she's found has been said. */
	#told = 0;
	#fresh(shift: Shift): void {
		this.#clock.reset();
		this.#skipped = 0;
		this.#clean();
		this.#shift = shift;
		this.lent = null;
		this.#held = shift.run.weapon;
		this.#onto(shift.run.at.line);
		if (shift !== this.#trial?.shift) this.#trial = null;
		this.#told = shift.run.found.length;
		this.skips = shift.run.skips;
		this.#riding = this.#stops = null;
		this.#promises = [];
		this.controls.letGo();
		this.#look();
	}
	/** Goes on from the last lit platform, if there's a trip to go on with. */
	#wake(): boolean {
		const { camp } = this.save;
		if (!camp) return false;
		try {
			const shift = Shift.wake(this.content, $state.snapshot(camp) as Camp, this.#today(camp.at.line, camp.at.station));
			if (shift) { this.#fresh(shift); this.#sameWait(); this.#say(this.#name(shift.here), 2.5); this.screen = 'play'; return true; }
		} catch { /* it's damaged, or from a game that's changed too much */ }
		return false;
	}
	/** Whose room she'd be in at home. */
	#roomLine(from = this.content.rooms[this.save.room ?? '']?.line ?? this.world.home.line): string { return this.#won.includes(roomFor(this.content, from)) ? from : this.world.home.line; }
	/** Home, with nothing started yet: in the room for a line, if that's hers, or the first one. Unless it's said which, it's the room she was last in. */
	begin(from?: string, held?: Pick<Run, 'powers' | 'paid'>): void {
		if (this.save.camp) { this.save.camp = null; this.#keep(); }
		const line = this.#roomLine(from);
		this.#fresh(Shift.start(this.content, { ...this.#today(line), seed: Math.floor(Math.random() * 2 ** 31), weapon: this.save.weapon, line, home: this.home, lights: true, skips: this.save.skips ?? undefined, held }));
		// The first night. It's dark, and it isn't hers yet.
		if (!this.safe) this.#entered();
		this.#settleIn();
		this.#sameWait();
		this.#teach(this.#fits ? 'gate' : this.kind === 'owl' && this.safe ? 'tunnel' : 'move');
		this.screen = 'play';
		this.#listen();
	}

	/** Remembers which room at home she's in, for when the game's opened again. */
	#settleIn(): void {
		const { kind, room } = this.#shift!.run.fight!;
		if (kind !== 'home' || room === (this.save.room ?? this.#first)) return;
		this.save.room = room;
		this.#keep();
	}
	/** Home, on another of her lines, is the room there. She's only a walk away from it, so tapping it on the map is enough. */
	goTo(line: string, station: string): boolean {
		if (!this.#home || line === this.line.id || !this.#hers.includes(line) || !this.#shift!.run.homes.includes(station)) return false;
		if (this.settled) { this.#sounds.play('choose'); this.#once([line], () => { this.begin(line); this.#second(); }, () => { this.screen = 'map'; }); }
		return true;
	}

	#frame(t: number): void {
		const passed = Math.min(0.1, (t - this.#before) / 1000);
		this.#before = t;
		if (this.screen === 'play' && this.#shift) {
			this.#owed += passed;
			while (this.#owed >= STEP && this.screen === 'play') { this.#owed -= STEP; this.#step(); }
			this.#show();
			this.#draw();
		} else if (this.screen === 'switchboard') {
			this.#menu();
			this.#owed += passed;
			while (this.#owed >= STEP && this.screen === 'switchboard') { this.#owed -= STEP; this.#switching(); }
		} else { if (this.screen === 'late') this.#waitsFor(); this.#menu(); }
		this.#music.follow(() => this.#going, () => this.#outNow, this.#stations.length);
	}
	/** What's going on, for the music. */
	get #going(): Going | null {
		const shift = this.#shift, row = this.#sides.find((s) => s.trains.row)?.trains.row ?? this.#rows[0];
		if (!shift) return null;
		const soon = this.#sides.flatMap((s) => s.trains.opens(this.#platformNow, s.rows) ?? []);
		return { run: shift.run, content: this.content, next: shift.next, stops: !!shift.passing?.stops, doors: this.#waiting && !this.closed && this.screen === 'play' && soon.length ? Math.min(...soon) : null, load: row?.load, ended: this.screen === 'end' };
	}
	/** The trains out now, from what's known already. It never asks the MBTA. */
	get #outNow(): Dot[] {
		const now = this.#now;
		if (Math.abs(now - this.#outAt) > GLANCE) { this.#outAt = now; const shut = this.#shut(this.line.stations); this.#out = dots(this.line, this.#railway.timetable, now, this.#live).filter((d) => trainsAt(d.at, shut)); }
		return this.#out;
	}
	/** Whether there's anything to hear: not with the sound off, a pause up, or the page out of sight. */
	#listen(): void { this.#speaker.want(!this.save.quiet && this.screen !== 'paused' && this.screen !== 'anew' && !this.#upright && !document.hidden); }
	#upright = false;
	/** The phone's being held upright, so all there is to see is that it wants turning. */
	hold(upright: boolean): void { this.#upright = upright; if (upright) this.pause(); this.#listen(); }
	get #pad(): Gamepad | null { return navigator.getGamepads?.().find((p) => p?.connected) ?? null; }
	#step(): void {
		const shift = this.#shift!, { run } = shift, pad = this.#pad;
		if (this.controls.pad(pad)) return this.pause();
		if (this.#climb) return this.#climbing();
		const input = this.controls.read(pad?.axes);
		if (input.use || (input.special && this.safe)) { this.use(); if (this.screen !== 'play') return; input.special = false; }
		if (shift.takes(input)) { this.use(); if (this.screen !== 'play') return; }
		const before = run.fight!;
		if (this.#waiting) {
			this.#platform();
			const way = leaving(before, { ...input, tunnels: this.#exits }), was = this.#pushed;
			this.#pushed = way === null ? 0 : way === this.#toward ? was + STEP : STEP;
			this.#toward = way;
			const asks = way !== null && was < PUSH && this.#pushed >= PUSH && this.#sure === null;
			// Where the stairs are past the end, going to them is going up.
			if (asks && this.#shift!.near?.does === 'bus') return this.use();
			if (asks) { this.#walkTo(way); return this.#stop('walk'); }
			if (this.#sure !== null) { Object.assign(input, { x: this.#sure ? 1 : -1, y: 0, tunnels: { down: !this.#sure, up: !!this.#sure } }); this.#sure = null; }
			// Some stairs go up to the bus and to a room as well.
			const { shared } = shift, up = shift.asks(input);
			if (shared && this.#goesUp) Object.assign(input, { x: shared.way === 'left' ? -1 : 1, y: 0 }); else input.asks = shared?.room;
			if (up && !this.#atStairs) { this.#atStairs = true; return this.#stop('stairs'); }
			this.#atStairs = up;
			this.#goesUp = false;
			const [doors, below] = this.#sides.map((s) => (s.trains.open ? s.cars.length : 0));
			Object.assign(input, { doors, below });
			input.closed = this.closed;
		} else if (this.#offHome) this.#platform(); else if (this.#beyond) input.overhead = this.#under();
		// Nobody goes through to a room that can't be drawn.
		this.#atWay(input);
		if (this.screen !== 'play') return;
		if (this.#message > 0 && (this.#message -= STEP) <= 0) this.message = '';
		if (this.#newsLeft > 0 && (this.#newsLeft -= STEP) <= 0) this.news = '';
		if (this.#voiceLeft > 0 && (this.#voiceLeft -= STEP) <= 0) this.voice = '';
		if (this.#tape && ((this.#tape.left -= STEP) <= 0 || this.#tape.fight !== run.fight)) { this.#tape = null; this.aloud = ''; }
		shift.step(input);
		this.#trial?.step(STEP);
		const fight = run.fight!;
		if (spraying(fight)) this.#sounds.rush();
		this.#scene?.step(run, this.#where());
		// Walking counts only if it's since the hint went up, and so does stopping.
		const moved = fight.player.still < (this.#upFor += STEP);
		for (const h of fight.happened) {
			if (h.type === 'sound') this.#sounds.room(h.sound); else this.#sounds.play(h.type === 'lit' || h.type === 'steady' ? 'win' : h.type, !!fight.boss?.riding);
			// In the yard the lamps say it, and there's a line on the deck for what's going to roll.
			if (h.type === 'warning') { this.#music.makeRoom(BRAKES); if (!fight.boss?.riding) this.#say(`Brakes! ${run.direction ? '›››' : '‹‹‹'}`, 1.4); }
			// A boss has said it by the time it has a name, so that's got somewhere to go.
			if (h.type === 'voice' && h.for) { this.aloud = h.says; this.#tape = { fight, left: h.for }; }
			else if (h.type === 'voice') { this.voice = h.says; this.#voiceLeft = nameless(fight) || 3; }
			// It's said once each time she's there, until it's done what it says for her.
			if (h.type === 'hint' && !this.#shown && (h.again || h.also || this.#hinted?.fight !== fight)) { this.#hinted = { fight, as: `room ${h.of}`, once: h.once }; this.#teach(this.#hinted.as, h.says, h.again); }
			if (h.type === 'got' && this.#shown === `room ${h.of}`) { this.#knows(this.#shown); this.#forget(); }
			if (h.type === 'die' && h.weak && this.#hinted?.fight === fight && this.content.enemies[h.kind]!.rooted) this.#knows(this.#hinted.as);
			if (h.type === 'nears') this.#music.makeRoom(BRAKES);
			// It isn't going to brake now.
			if (h.type === 'stops') { this.#music.makeRoom(STANDS); if (this.message.startsWith('Brakes')) this.message = ''; }
			// She's learned it only if she'd been told, not from being thrown the first time.
			if ((h.type === 'brake' || h.type === 'nears') && this.#shown === 'brake') this.#learned('brake');
			// With an audience, putting the picture out gets them all up.
			if (h.type === 'fed' && !this.#shown && fight.things.some((t) => this.content.things[t.kind]!.feeds) && !fight.does.some((d) => d.part.do === 'sits')) this.#teach('screen');
			if (h.type === 'turned' && fight.rush) this.#teach('lock');
			if (h.type === 'locks' && this.#shown === 'lock') this.#learned('lock');
			if (h.type === 'flash' && this.#shown === 'screen' && fight.player.dashing > 0) this.#learned('screen');
			if (h.type === 'burn' && this.#shown === 'fire' && fromWater({ content: this.content, fight }, fight.player) <= 0) this.#learned('fire');
			if (h.type === 'hit' && this.#shown === 'stop' && this.#upFor > 1.5 && moved && fight.player.still > 0) this.#learned('stop');
			// Kept straight away, in case the page is closed during the celebration.
			if (h.type === 'shut') this.#say(this.content.barriers[h.barrier]!.says, 1.6);
			if (h.type === 'hers') { this.#camp(); this.#say(yours(this.content, h.id), 3); }
			if (h.type === 'found') { this.news = this.#news(); this.#newsLeft = 4; this.#camp(); }
			// The nests are gone for good, whatever comes of it.
			if (h.type === 'stir') this.#camp();
			// The room's hers already, and it's where she'll be if the page is closed while the train goes. Off a platform, what she's beaten is beaten.
			if (h.type === 'gives' && (fight.kind === 'station' || this.#beyond)) { if (fight.kind === 'station') this.save.room = roomFor(this.content, this.line.id); this.#camp(); }
			if (h.type === 'lit' || h.type === 'steady') { this.#fixed(shift.here); this.save.lit = [...new Set([...this.save.lit, shift.here])]; this.#camp(); }
		}
		if (this.#shown === 'move' && this.#upFor > 4 && moved) this.#learned('move');
		// It's back the next time something gets to one.
		if (this.#shown === 'screen' && this.#upFor > ONCE) this.#forget();
		// She may have walked down there since. It doesn't come back down again, or it'd be all over the place.
		if (this.#shown && this.#shown === this.#hinted?.as && (this.#scene?.below ?? Infinity) < HINT) this.above = true;
		if (this.#shown && this.#shown === this.#hinted?.as && this.#upFor > ONCE) { if (this.#hinted.once) this.#knows(this.#shown); this.#forget(); }
		const fire = fight.boss?.marks.some((m) => m.do === 'fire' && m.left > 0), dry = fire && fromWater({ content: this.content, fight }, fight.player) > 0;
		if (!fire && this.#shown === 'fire') this.#forget(); else if (dry && this.#shown !== 'fire') this.#teach('fire');
		// Once she's in the water it's out of her way, and it's back if she steps out too soon.
		if (this.#shown === 'fire') this.hint = dry ? HINTS.fire : '';
		// On a small screen it would be on top of the padlock.
		if (this.#shown === 'gate') { const at = this.#fits; this.hint = at && Math.hypot(at.x - fight.player.x, at.y - fight.player.y) > BY_GATE ? HINTS.gate : ''; }
		if (shift.passing) this.#pass();
		if (run.phase === 'fight' && fight === before) this.#tellHer();
		if (run.phase === 'fight') { if (fight !== before) { this.#entered(before.over === 'steady'); if (before.over === 'lit') { this.#camp(); this.#relit = this.#beyond; this.#rest = -Infinity; this.#sinks = SINKS; } } else if (this.#sinks > 0 && (this.#sinks -= STEP) <= 0) this.#cleared(); }
		else if (run.phase === 'boarding') this.#board();
		else if (run.phase === 'choose') this.#offer();
		else if (run.phase === 'fork') this.#fork();
		else this.#end();
	}
	/** Whatever was posted at a station is sorted out for good, unless it's something else next time. */
	#fixed(id: string): void {
		const { fixed } = this.save.alerts;
		fixed.push(...this.#about(id).map((a) => this.#mark(a, id)).filter((m) => !fixed.includes(m)));
		this.#hear();
	}
	/** Keeps the trip as it stands, and what's hers for good. What she only has the use of so far isn't written down, so closing the page leaves it where it was. */
	#camp(): void { const { run } = this.#shift!, { weapon, tool, tools, owns } = hers(run); this.lent = run.loan ? { tool: run.tool } : null; Object.assign(this.save, { camp: this.#shift!.camp(), weapon, owns: [...new Set([...this.#owns, ...owns])], tools: [...tools], tool, opened: [...run.opened], won: run.won.filter((id) => id !== this.#first) }); this.#keep(); }
	#draw(): void {
		const run = this.#shift?.run, scene = this.#scene;
		if (!run?.fight || !scene) return;
		const { stick } = this.controls, at = devicePixelRatio / scene.view.scale;
		scene.draw(run, this.#where(), { ...this.#atPlatform(), sign: this.#waiting && !this.low, name: (id) => this.#name(id), exits: this.#waiting ? this.#tunnels : { down: false, up: false }, stairs: this.#climb ? null : this.#shift!.stairs, climbs: this.#climb?.gone ?? this.#steps(run.fight), still: this.screen !== 'play', unread: !this.save.read.includes(this.#shift!.here) || this.#shift!.hides, enough: this.wares.some((w) => w.price.tickets && w.enough && !w.hers), holds: this.screen === 'got' ? this.got!.thing : null, stick: stick && this.screen === 'play' ? { x: stick.x * at, y: stick.y * at, pushX: stick.pushX, pushY: stick.pushY } : null });
		if (this.screen === 'got' && this.got!.left !== scene.across > 0.5) this.got!.left = scene.across > 0.5;
	}
	/** How far up the steps to the next room she is, from 0 to 1, if she's on them. */
	#steps({ over, arch, ending }: Fight): number | null { const { takes } = (over === 'crossed' && arch?.by && this.content.rooms[arch.to]!.leads?.[arch.by]) || {}; return takes ? 1 - Math.max(0, ending) / takes : null; }
	#newSides(): Side[] { return ([0, 1] as const).map((way) => ({ way, trains: this.#newTrains(), rows: [], cars: [] })); }
	/** The line's three on the map, for whatever's painted in them. */
	get colors(): readonly string[] | undefined { return Object.values(this.world.drawn).find((l) => l.id === this.line.id)?.colors; }
	/** The one trains going this way come to. */
	#sideOf(way: 0 | 1): Side { return this.#sides[way]!; }
	/** The one she's nearer to. */
	get #side(): Side { const f = this.#shift?.run.fight; return this.#sides[f && f.player.y > (f.top + f.bottom) / 2 ? 1 : 0]!; }
	#came(r: BoardRow): boolean { return this.#sideOf(r.direction).trains.came(r); }
	/** Every train that's in now, or held outside. */
	get #in(): BoardRow[] { return this.#sides.flatMap(({ trains }) => (trains.row ? [trains.row] : trains.waiting)); }
	/** Every train still to come, the soonest first. */
	get #rows(): BoardRow[] { return this.#sides.flatMap((s) => s.rows).sort((a, b) => a.at - b.at); }
	get #busy(): boolean { return this.#sides.some((s) => s.trains.busy); }
	#newTrains() { return new PlatformTrains((row) => this.#scene && this.#shift ? this.#scene.reach(this.#who(row)) : { ahead: 0, behind: 0 }); }
	/** A train by its cars. Once it's coming in they don't change, whatever the feed says next, so the car you walk into is the one you saw. */
	#who(row: BoardRow): TrainId {
		const { trip, direction, load } = row, known = this.#cars.find((c) => c.trip === trip), { cars, crowds } = known ?? this.#railway.cars(trip);
		return { trip, direction, cars, riders: known?.riders ?? this.#aboard(row.service, cars), loads: this.#shift!.loads({ trip, cars, load, loads: crowds }), station: this.#at };
	}
	/** A car as it's called on screen. Without a number it's where it is in the train. */
	#car({ at, number, load }: Pick<Step, 'at' | 'number' | 'load'>): Car { return { at, name: `Car ${number ?? at + 1}`, load: this.content.shifts.loads[load]!.name }; }
	/** What there is to find in a car, such as 1 ticket and 2 cards. */
	#left(service: string, load: string, had = 0): string { const things = leftIn(this.content, service, load), all = things.slice(0, Math.max(0, things.length - had)); return list([...new Set(all)].map((find) => count(all.filter((f) => f === find).length, this.content.finds[find]!.one))); }
	/** The two cars at the doorways, from left to right. */
	#two(row: BoardRow): Car[] { const { trip, direction, cars, loads, station } = this.#who(row); return across(atGap(trip, loads.length, station), direction).map((at) => ({ ...this.#car({ at, number: cars[at] ?? null, load: loads[at]! }), prize: this.#prize(row, loads[at]!) })); }
	/** The train on each track, and the next one if it isn't far off. */
	#atPlatform(): { train: TrainHere | null; soon: TrainId | null; below?: { train: TrainHere | null; soon: TrainId | null } } {
		if (!this.#waiting) return { train: null, soon: null };
		const [top, below] = this.#sides.map(({ trains: { here, row, waiting }, rows }) => {
			const next = row ?? waiting[0] ?? rows[0];
			return { train: here && { ...here, who: this.#who(row!) }, soon: !this.closed && next && next.at - this.#platformNow < 45e3 ? this.#who(next) : null };
		});
		return { ...top!, below };
	}
	/** The station you're at or the one you're heading for, for the signs. */
	#where() { const { run } = this.#shift!, f = run.fight!; return { name: this.#name(this.#waiting || f.kind === 'beyond' || f.kind === 'station' ? this.#shift!.here : f.kind === 'bus' ? run.going.at(-1)! : this.#shift!.next ?? this.#shift!.here), color: this.line.color, colors: this.colors, read: this.save.read.length, rider: f.kind === 'car' ? this.#rider : undefined, sky: this.looking?.hour || sky(this.#now) }; }

	#say(text: string, seconds: number): void { this.message = text; this.#message = seconds; }
	#teach(hint: Hint | Told, says = HINTS[hint as Hint] as string, again = false): void {
		if (!again && this.save.seen.includes(hint)) return;
		this.#shown = hint;
		this.above = false;
		this.#upFor = 0;
		this.hint = hint === 'move' && matchMedia('(pointer: fine)').matches ? HINTS.keys : says;
	}
	#knows(hint: Hint | Told): void { if (!this.save.seen.includes(hint)) { this.save.seen.push(hint); this.#keep(); } }
	#learned(hint: Hint): void {
		if (this.#shown === hint) { this.#shown = null; this.hint = ''; }
		this.#knows(hint);
		// The brakes are still to come, for someone who's only just learned to fight.
		const kind = this.#shift?.run.fight?.kind;
		if (hint === 'stop' && !this.hint && kind === 'car') this.#teach('brake');
		if (hint === 'move' && kind === 'station') this.#teach('stop');
	}

	/** Whether it's the train she just got off, which has another name if the feed has come or gone since. */
	#rode(r: BoardRow): boolean { const was = this.#riding; return !!was && (r.trip === was.trip || twins(was, this.#stops?.get(this.#at), r)); }
	/** The board at this platform at some moment, without the train she came on. */
	#due(now: number): BoardRow[] { return this.#timed(now).filter((r) => !this.#idle(r.direction)); }
	/** The same, with any that buses have replaced. Those still say whether it's day or night. */
	#timed(now: number): BoardRow[] { const { ways } = platformOf(this.#shift!.run); return this.#railway.board(this.#at, now, this.#live, this.#now).filter((r) => ways.includes(r.direction) && !this.#rode(r)); }
	/** Where a train from here ends up: its last stop, or the one where the buses start. */
	#ends(r: BoardRow): number { const { run } = this.#shift!, last = run.buses.length ? rideable(run, run.at.station, r.direction, this.#stations[r.to]).at(-1) : undefined; return last ? this.#stations.indexOf(last) : r.to; }
	/** Whether buses have taken over from here going this way. A train that's already in goes nowhere she can, so nobody gets on it. */
	#idle(way: 0 | 1): boolean { return !!this.#shift!.busTo(way); }
	/** A train as the board has it. */
	#line(now: number) { return (r: BoardRow): BoardLine => { const here = r === this.#sideOf(r.direction).trains.row, idle = this.#idle(r.direction); return { trip: r.trip, to: idle ? IDLE : this.line.stations[this.#ends(r)]!.name, when: this.#when(r, now), load: this.content.shifts.loads[r.load]!.name, cargo: idle ? '' : this.content.finds[cargo(this.content, r.service)]!.board, number: here ? this.#switches?.numbers[r.service] : undefined, here, right: r.direction === 1, homeward: this.#homeward(r.direction) }; }; }
	/** Whether a train from here goes toward home, or toward where she'd change for it. */
	#homeward(way: 0 | 1): boolean { const { run } = this.#shift!, next = this.#beside(way); return !!next && run.out[next]! < run.out[run.at.station]!; }
	/** How much later it could be on the platform, in milliseconds, with the next train still to come in. */
	#spare(): number {
		if (this.#busy) return 0;
		const now = this.#platformNow, all = this.#due(now), next = this.#sides.flatMap(({ way, trains }) => { const r = all.find((r) => r.direction === way && !trains.came(r)); return r ? [r.at - trains.takes(r) * 1e3] : []; });
		return next.length ? Math.max(0, Math.min(...next) - now - GRACE) : Infinity;
	}
	/** Makes up the time a menu held, as far as it can without losing a train that was due while it was up. */
	#catchUp(): void {
		if (this.#clock.lag(this.#now) && !(this.#beyond && this.#due(this.#platformNow).some((r) => r.trip === this.#promised))) this.#clock.give(this.#spare());
	}
	/** The last train a menu held while she was beyond a station. Up to that one they stay as far off as they were, because she still has to climb up. */
	#promised: string | null = null;
	/** What time it'll be on the platform once the menu that's up is closed. */
	get #after(): number { return this.#platformNow + Math.min(this.#clock.lag(this.#now), this.#spare()); }
	/** Whether the platform isn't on real time, after a skip or a menu. */
	get #off(): boolean { return this.#skipped > 0 || this.#clock.lag(this.#now) > 1e3; }
	/** The real trains, coming and going while you hold the platform. */
	#platform(): void {
		let now = this.#platformNow;
		const { run } = this.#shift!;
		if (Math.abs(now - this.#rowsAt) > 1000) {
			this.#catchUp();
			this.#rowsAt = now = this.#platformNow;
			const kind = this.#railway.kind(this.#timed(now), now);
			this.#reroute();
			const all = this.#due(now);
			for (const s of this.#sides) s.rows = all.filter((r) => r.direction === s.way && !s.trains.came(r));
			const here = this.#in, rows = this.#rows, first = rows[0];
			// The last train goes while you're standing here, or the first one has been.
			if ((kind === 'owl') !== (run.kind === 'owl') && !here.length) { this.#shift!.turn(kind); this.kind = kind; this.#forget(); }
			// With the lights on nothing's started, so it's whatever shift the clock says.
			else if (kind !== run.kind && safe(run.fight!) && !here.length) { this.#shift!.turn(kind); this.kind = kind; }
			// The first train of the day is still the night's: the sign's back on and it comes in.
			this.closed = !this.#between && run.kind === 'owl' && !here.length && !(first && first.at - now < SOON);
			this.first = this.closed && first ? clockTime(first.at, this.line.timezone) : '';
			// Down toward the start of the line and up toward the end of it, wherever there's another station that way.
			const ends = safe(run.fight!) && this.#waiting, toward = (way: 0 | 1) => ends && !!this.#shift!.toward(way), long = (way: 0 | 1) => toward(way) && (this.closed || ![...here, ...rows].some((r) => r.direction === way && r.at - now < LONG));
			this.#exits = { down: toward(0), up: toward(1) };
			// The way up comes first, but not while there's a train to get on. Once she knows it she's told nothing, because the tunnel isn't the way on.
			const bused = !!this.buses.length && !this.save.seen.includes('stairs');
			if (!bused && this.#shown === 'stairs') this.#forget();
			if (!this.#waiting) { if (this.#shown === 'tunnel' || this.#shown === 'stairs' || this.#shown === 'gate') this.#forget(); } else if (this.#fits) this.#teach('gate'); else if (bused) { if (!here.length) this.#teach('stairs'); } else if (!this.buses.length && (long(0) || long(1))) this.#teach('tunnel'); else if (this.#shown === 'tunnel') this.#forget();
			// With one in, the one right behind it is on the sign too. It's held outside until the platform's clear.
			// Where the buses run takes up two lines, so there's one train fewer.
			const stands = this.#sides.some((s) => s.trains.row), behind = this.#sides.find((s) => s.trains.row && s.trains.waiting.length)?.trains.waiting[0] ?? rows.find((r) => r.at - now < BEHIND);
			const list = this.closed || this.#between ? [] : stands ? [...here, ...(behind ? [behind] : [])] : [...here, ...rows].slice(0, this.shuttle ? 2 : 3);
			// Far enough ahead, the feed runs out and it's the timetable again.
			this.feed = list.length && !list[0]!.live ? 'timetable' : this.#state;
			this.adrift = this.#off;
			this.warning = this.#warning;
			this.standing = this.#stations[this.#at]!;
			const line = this.#line(now);
			this.board = list.map(line);
			const sooner = ([1, 0] as const).flatMap((way) => rows.find((r) => r.direction === way) ?? []).filter((r) => r.at - now > CLOSE && r.at - now < FAR).sort((a, b) => a.at - b.at);
			this.switchable = this.#waiting && this.safe && !here.length && (this.closed || (!!first && first.at - now > (LEAST + this.#early(first)) * 1e3));
			this.skippable = this.#waiting && run.skips && !this.closed && !here.length ? sooner.map(line) : [];
			// How full its cars are is settled as it comes in. She may have been at the map, which asks about something else.
			if (!this.closed && first && first.at - now < 45e3 && !this.#moved) void this.#railway.look(Date.now(), 6e4);
		}
		const near = this.#side;
		for (const side of this.#sides) {
			const { trains } = side, idle = !!trains.busy && this.#idle(side.way), what = trains.step(STEP, now, side.rows, idle);
			if (what === 'coming') { this.#comes(trains.row!); side.cars = this.#two(trains.row!); this.#rowsAt = this.#awaitedAt = -Infinity; if (side !== near || !this.#waiting) this.#sounds.play('across'); if (!this.#waiting && !idle) this.#say(`${this.line.stations[this.#ends(trains.row!)]!.name} train is arriving`, 3); }
			if (what === 'closing' || what === 'passes') side.cars = [];
			if (what === 'open') { this.#rowsAt = -Infinity; this.#sounds.play('doors'); const says = (s: Side) => `${this.line.stations[this.#ends(s.trains.row!)]!.name} train`; this.#say(this.#sides.some((s) => s !== side && s.trains.open && this.message === says(s)) ? 'Trains both ways' : says(side), 1.6); if (this.#waiting) this.#teach('doors'); }
			if (what === 'closing') { this.#sounds.play('doors'); this.message = ''; this.#rowsAt = -Infinity; if (idle) this.#say(IDLE, 3); }
			// With both in, it's the one she's by.
			if (trains.closes < 4 && this.message !== 'Doors closing' && (side === near || !near.trains.open)) this.#say('Doors closing', 4);
		}
		if (this.#waiting) this.#lists();
	}
	/** Puts the cars at the doorways on the sign. */
	#lists(): void {
		const near = this.#side, { cars } = near.cars.length ? near : this.#sides.find((s) => s.cars.length) ?? near;
		if (cars !== this.#listed) { this.cars = this.#listed = cars; this.beside = (cars.length && this.#sides.find((s) => s.cars === cars)!.trains.row?.trip) || ''; }
	}
	/** Which of the trains on the sign those are: the one nearer to her. */
	beside = $state('');
	/** The cars the sign has on it. */
	#listed: Car[] = [];
	/** Which cars a train has is settled as it comes in. */
	#comes(row: BoardRow): void { const { cars, crowds } = this.#railway.cars(row.trip); this.#cars = [{ trip: row.trip, cars, crowds, riders: this.#aboard(row.service, cars) }, ...this.#cars].slice(0, 4); }
	/** Beyond a station, for the sign by the way up: the next few trains. Returns whether one is going over this moment. */
	#under(): boolean {
		if (Math.abs(this.#platformNow - this.#rowsAt) > 1000) this.#catchUp();
		const now = this.#platformNow, { run } = this.#shift!, { uses, unlisted } = this.content.rooms[run.fight!.room]!, up = uses?.find((u) => u.does === 'up'), sign = !!up && !(unlisted && run.fight!.nests) && Math.abs(run.fight!.player.x - up.x) < 90 && !run.fight!.rush && run.fight!.boss?.wakes !== null && !wakeful(run.fight!);
		if (Math.abs(now - this.#rowsAt) <= 1000 && sign === this.#reading) return false;
		this.#reading = sign;
		const last = this.#overhead, all = this.#due(now), kind = this.#railway.kind(this.#timed(now), now), line = this.#line(now);
		this.#rowsAt = now;
		for (const s of this.#sides) s.rows = all.filter((r) => r.direction === s.way);
		if (kind !== run.kind) { this.#shift!.turn(kind); this.kind = kind; }
		this.closed = sign && kind === 'owl' && !(all[0] && all[0].at - now < SOON);
		this.first = this.closed && all[0] ? clockTime(all[0].at, this.line.timezone) : '';
		this.feed = all[0] && !all[0].live ? 'timetable' : this.#state;
		this.adrift = this.#off;
		this.standing = this.#stations[this.#at]!;
		this.board = sign && !this.closed ? all.slice(0, 3).map(line) : [];
		this.#overhead = { at: now, rows: all };
		// One that went while a menu was open is long gone.
		return !!last && now - last.at < 5000 && last.rows.some((r) => r.at > last.at && r.at <= now);
	}
	/** Whether she's near enough to the sign to read it. Farther off it would only be in the way, and so it would with a boss there, asleep or not, or in a room that says so until there's nothing left to burn. */
	#reading = false;
	/** The trains as they were a second ago. One that was still to come then, and isn't now, is overhead. */
	#overhead: { at: number; rows: BoardRow[] } | null = null;
	#walkTo(way: 0 | 1): void {
		const now = this.#after, row = this.closed ? undefined : this.#due(now).find((r) => r.direction === way);
		this.walk = { way, to: this.#name(this.#shift!.toward(way)!), homeward: this.#homeward(way), when: row ? this.#when(row, now) : '' };
	}
	/** Into the tunnel, now she's said so. */
	setOff(): void {
		if (this.screen !== 'walk' || !this.settled) return;
		this.#sure = this.walk!.way;
		this.resume();
	}
	/** Whether she's been asked where she's going, and is still pushing at the stairs, and whether it's to the room up there. */
	#atStairs = false; #goesUp = false;
	/** What's up some stairs besides the bus. */
	get upstairs(): string { const { shared } = this.#shift!; return shared ? this.content.rooms[shared.room]!.name! : ''; }
	/** Up the stairs she's at, now she's said whether it's to the bus. */
	goUp(bus: boolean): void {
		if (this.screen !== 'stairs' || !this.settled) return;
		if (bus) return this.#stop('bus');
		this.#goesUp = true;
		this.resume();
	}
	/** Up to the bus, now she's said which. */
	catch(way: 0 | 1): void {
		if (this.screen !== 'bus' || !this.settled) return;
		this.#climb = { way, gone: 0 };
		this.#learned('stairs');
		this.resume();
	}
	/** On her way up to the street, and how far she's got. Nothing happens on the platform meanwhile. */
	#climb: { way: 0 | 1; gone: number } | null = null;
	/** One step of going up, and at the top she's on the bus. It's gone if the MBTA's called it off by then, and she's back at the bottom. */
	#climbing(): void {
		const { way, gone } = this.#climb!;
		if (gone < 1) { this.#climb = { way, gone: Math.min(1, gone + STEP / CLIMB.lasts) }; return; }
		this.#climb = null;
		this.#reroute();
		if (!this.#shift!.catch(way, this.#hops(way, this.#now).slice(0, this.#shift!.busPast(way).length).reduce((sum, s) => sum + s, 0))) return this.resume();
		this.#riding = this.#stops = null;
		this.#sounds.play('doors');
		this.#go();
	}
	/** The switchboard as the rules have it, for the screen that draws it. */
	get switches(): Switches | null { return this.#switches; }
	/** Takes out the switchboard. It isn't a menu: the trains go on coming, and the platform carries on behind it. */
	takeOut(): void {
		if (this.screen !== 'play' || !this.switchable) return;
		if (!this.#switches) this.#newBoard();
		// How the last one ended has been said.
		this.#switches!.news();
		this.#switches!.mine = null;
		this.#picked = false;
		this.#await();
		this.controls.letGo();
		this.#owed = 0;
		this.screen = 'switchboard';
		this.#stuckAt = null;
		this.#settle();
	}
	/** A board for this platform, or the one she had. */
	#newBoard(was?: Wait): void {
		this.clean = { now: 0, best: 0, ...this.save.rows?.[this.line.id] };
		this.#switches = new Switches(this.line, this.#at, Math.floor(Math.random() * 2 ** 31), boardFor(this.world.switchboards, this.world.lines.get(this.line.id)!.switchboard), this.clean.now, was?.board);
		this.#switches.numbers = { ...was?.numbers };
		this.#paid = was?.paid ?? 0;
		this.#owes();
	}
	/** She's back on the platform she was waiting on, having been under it, or closed the game. What she'd won and picked there is still hers. Anywhere else, or much later, it's another wait. */
	#sameWait(): void {
		const wait = $state.snapshot(this.save.wait) as Wait | undefined, { picks } = this.world.switchboards, known = (ids: string[]) => ids.filter((id) => picks[id]);
		if (!wait) return;
		if (wait.at === this.#shift!.here && (wait.line ?? this.world.home.line) === this.line.id && this.#waiting && Math.abs(Date.now() - wait.when) < WAITS) this.#newBoard({ ...wait, board: { ...wait.board, picks: known(wait.board.picks), offers: known(wait.board.offers) } });
		else { delete this.save.wait; this.#keep(); }
	}
	/** Puts it away because she says so. What she's done to a train stays done, but the round's over, the same as if growth had got aboard. Or she's `left` the page, and it's as if that round never began. It's never held the trains, so there's no menu to come back to. */
	putDown(left = false): void {
		if (this.screen !== 'switchboard') return;
		const all = this.#switches?.putAway(left ? 'left' : 'closed') ?? [];
		this.#clacks(all);
		if (all.some((h) => h.type === 'missed')) this.#say('Not clean', 1.6);
		this.#toPlatform();
	}
	/** A train's in, or all but, before the round was over. She goes at once, and how it went is said over the platform. */
	#called(): void {
		const row = this.awaited.find((a) => a.mine), all = this.#switches!.putAway('called');
		this.#clacks(all);
		if (row) this.#tells(row, all.some((h) => h.type === 'kept'));
		if (!this.#sides.some((s) => s.trains.open)) this.#say(`${row?.to ?? this.awaited[0]?.to} train is arriving`, 3);
		this.#toPlatform();
	}
	/** Her train's about to pull in. That's the end of the round, and there's a moment to see how it went before she's back to watch it. */
	#seesIn(): void {
		const all = this.#switches!.putAway('in'), how = all.find((h) => h.type === 'kept' || h.type === 'missed');
		this.#clacks(all);
		this.#picked = true;
		this.#await(true);
		const row = this.awaited.find((a) => a.mine);
		this.#seeing = row?.service ?? null;
		// It was another one she was seeing in.
		if (!how || !row) { if (row) this.#tells(row); return this.#toPlatform(); }
		this.result = { to: row.to, clean: how.type === 'kept', says: this.#earned(row) };
		this.#owed = 0;
		this.#endsIn = ENDS;
	}
	#endsIn = 0;
	/** How it went, over the platform, when there's been no moment to see it on the board. */
	#tells(row: Awaited, clean = false): void { const said = [clean && 'Clean.', this.#earned(row), this.news].filter(Boolean).join(' '); if (said !== this.news) { this.news = said; this.#newsLeft = 4; } }
	/** What she's got for a train, by name, because there can be another in at the same time. */
	#earned({ to, prize }: Awaited): string { return prize ? `${to} train: ${prize.says}.` : ''; }
	#toPlatform(): void {
		// A train that's in may have more or less on it than when it started coming, and the sign says what she gets for it now.
		for (const s of this.#sides) if (s.cars.length && s.trains.row) s.cars = this.#two(s.trains.row);
		this.#lists();
		this.choices = []; this.result = null; this.screen = 'play'; this.#owed = this.#rest = 0; this.controls.letGo(); this.#rowsAt = -Infinity;
	}
	/** Says which train she's waiting for. It's put away in time for that one. */
	awaits(service: string): void { if (!this.#switches) return; this.#switches.mine = service; this.#picked = true; this.#await(); }
	#picked = false;
	/** What she'd get in a car this full on a train, for what she's done to it so far. */
	#prize(row: BoardRow, load: string, cleared = this.#switches?.cleared(row)): Prize | null {
		if (cleared === undefined) return null;
		const { less, find } = this.#shift!.prize({ direction: row.direction, to: this.#stations[row.to]!, service: row.service, load }, cleared);
		if (less) return { says: `${Math.round(less * 100)}% less growth`, mark: `-${Math.round(less * 100)}%`, growth: true };
		return find ? { says: `1 more ${this.content.finds[find]!.one}`, mark: `+1 ${this.content.finds[find]!.one}`, growth: false } : null;
	}
	/** How long before a train's doors open the board's put away for it, in seconds. */
	#early(r: BoardRow): number { return this.#sideOf(r.direction).trains.takes(r) + SEES + ENDS; }
	#awaitedAt = -Infinity;
	/** The next few trains here, in the order they'll pull in, and where they all are. One's still to come until its doors open, and `opened` is for the moment they have. */
	#await(opened = false): void {
		const s = this.#switches!, now = this.#platformNow, due = this.#due(now);
		this.#awaitedAt = now;
		// One that's coming in, or held outside, has its own time, whatever the feed says now.
		const here = this.#sides.flatMap(({ trains }) => [...(trains.coming || (opened && trains.open) ? [trains.row!] : []), ...trains.waiting].map((r) => ({ row: due.find((d) => d.service === r.service) ?? r, left: trains.until(r, now), when: this.#when(r, now) })));
		const all = [...here, ...due.filter((r) => !this.#came(r)).map((r) => ({ row: r, left: (r.at - now) / 1e3, when: this.#when(r, now) }))].sort((a, b) => a.left - b.left), rows = all.map((a) => a.row), of = (r: BoardRow) => all.find((a) => a.row === r)!;
		const picked = this.#picked && rows.find((r) => r.service === s.mine), first = soonest(rows), next = picked && !first.includes(picked) ? [...first.slice(0, -1), picked].sort((a, b) => of(a).left - of(b).left) : first;
		// Once the last one's gone there's nothing to wait for, only what's still on its way in.
		s.see(this.#railway.timetable, now, this.#live, this.closed ? [] : rows, this.#live ? (trip) => this.#railway.front(trip) : undefined, this.#shut(this.line.stations));
		if (!next.some((r) => r.service === s.mine)) this.#picked = false;
		// The one she's been asked to see in is hers, though another may turn out to be a moment sooner.
		if (!this.#picked) { const { job } = s.state, last = job?.last && next.find((r) => r.service === job.train); s.mine = this.closed ? null : (last || next[0])?.service ?? null; }
		const hers = next.find((r) => r.service === s.mine);
		s.left = hers ? of(hers).left - this.#early(hers) : Infinity;
		this.awaited = this.closed ? [] : next.map((r, i) => ({ n: i + 1, service: r.service, to: this.line.stations[this.#ends(r)]!.name, when: of(r).when, left: of(r).left, mine: r.service === s.mine, direction: r.direction, homeward: this.#homeward(r.direction), aboard: s.state.trains[r.service]?.now ?? s.lamps.find((l) => l.id === r.service)?.load ?? 0, prize: this.#prize(r, r.load), worth: this.#prize(r, r.load, 1) }));
	}
	#switching(): void {
		// The platform's still there. Its trains come in, open their doors and go, whoever's looking.
		this.#platform();
		const s = this.#switches;
		if (!s) return this.#toPlatform();
		if (this.result) { if ((this.#endsIn -= STEP) <= 0) this.#toPlatform(); return; }
		// Her train always comes first. Once it's about to pull in that's the end of it, and with no time to finish she goes at once.
		const { left } = s, open = this.#sides.flatMap(({ trains }) => (trains.open ? trains.row! : []));
		if (open.some((r) => r.service === s.mine)) return this.#seesIn();
		if (Math.abs(this.#platformNow - this.#awaitedAt) >= 500) this.#await();
		// Buses have taken over here, both ways.
		if (!this.closed && !this.awaited.length && this.buses.length) return this.putDown(true);
		const doors = this.awaited.find((a) => a.mine)?.left ?? Infinity;
		if ((left - s.left > SOONER && doors < NEAR) || (open.length && !this.#picked && doors > TOGETHER)) return this.#called();
		if (s.left <= 0) return this.#seesIn();
		if (this.#newsLeft > 0 && (this.#newsLeft -= STEP) <= 0) this.news = '';
		this.#clacks(s.step(STEP));
		if (s.state.offers.length !== this.choices.length) this.choices = s.state.offers.map((id) => s.board.picks[id]!);
	}
	/** How many things she's been paid with on this wait. */
	#paid = 0;
	#owes(): void { this.turnsUp = this.#paid < AT_MOST ? { at: this.clean.now - (this.clean.now % PAYS) + PAYS, mark: `+1 ${this.content.finds[cargo(this.content, null)]!.one}` } : null; }
	#clacks(all: Clack[]): void {
		for (const h of all) {
			if (h.type === 'gone') this.#sounds.link(h.n); else { const sound = CLACKS[h.type]; if (sound) this.#sounds.play(sound); }
			if (h.type === 'kept' || h.type === 'missed') {
				const now = this.#switches!.state.row, paid = Math.floor(now / PAYS) > Math.floor(this.clean.now / PAYS);
				this.clean = { now, best: Math.max(this.clean.best, now) };
				this.save.rows = { ...this.save.rows, [this.line.id]: { ...this.clean } };
				if (h.type === 'kept' && paid && this.#paid < AT_MOST) { this.#paid++; this.#gets(this.#shift!.turnsUp()); }
				this.#owes();
			}
			// Kept as it happens. A phone can drop the page any time it's out of sight.
			if (KEEPS.has(h.type)) { this.save.wait = { at: this.#shift!.here, line: this.line.id, when: Date.now(), paid: this.#paid, board: this.#switches!.kept, numbers: { ...this.#switches!.numbers } }; this.#keep(); }
		}
	}
	/** Something's turned up on the platform. At home it's put away with the rest, and out on a trip it's in her pocket. */
	#gets(found: Found): void {
		const { run } = this.#shift!;
		if (this.#home) { this.save.purse = pocket(this.content, $state.snapshot(this.save.purse), [found]); this.#shift!.getReady({ ready: this.#ready }); this.news = `${this.#finding([found])}.`; } else { run.found.push(found); this.save.camp = this.#shift!.camp(); this.news = this.#news(); }
		this.#newsLeft = 4;
	}
	/** A hint at the switchboard, until it's done its job. */
	tip(hint: 'turn' | 'rider'): string { return this.save.seen.includes(hint) ? '' : HINTS[hint]; }
	tipped(hint: 'turn' | 'rider'): void { this.#learned(hint); }
	/** Takes one of the two, between trains. */
	take(which: number): void { if (this.settled) this.#switches?.choose(which); }
	/** Whether her train's near enough to say so. */
	get warned(): boolean { const mine = this.awaited.find((a) => a.mine); return !!mine && this.#switches!.left < WARN; }
	/** For testing: the switchboard at whatever hour it is now, at home or on a lit platform out on the line. */
	switchAt(station: string): void {
		delete this.save.wait;
		if (station === this.home) { this.begin(); if (!this.#moved) this.#second(); } else this.visit(station, [], false, this.#moved);
		this.#platform();
		this.takeOut();
	}
	/** Asks which train to skip to. Which cars it has is settled as it comes in, straight after, so that's the time to find out. */
	skip(): void {
		if (this.screen !== 'play' || !this.skippable.length) return;
		this.#stop('skip');
		if (!this.#moved) void this.#railway.look(Date.now());
	}
	/** Moves the platform's clock on to just before a train, and uses up a skip. The trains in between go by without stopping. */
	skipTo(trip: string): void {
		if (this.screen !== 'skip' || !this.settled) return;
		const shift = this.#shift!, asked = this.#rows.find((r) => r.trip === trip);
		// It lands as the train starts to come in, when the platform has hold of it whatever the feed says next.
		// The menu can be open for a while, and the real one moves meanwhile. It may be late, gone, or back under its other name.
		const next = this.#due(this.#platformNow).find((r) => r.trip === trip || r.service === asked?.service), trains = next && this.#sideOf(next.direction).trains, early = trains && !trains.row && !trains.came(next) ? next.at - this.#platformNow - trains.takes(next) * 1e3 : 0;
		if (early > 0 && shift.skip()) {
			this.#skipped += early;
			this.skips = shift.run.skips;
			this.skippable = [];
			this.#rowsAt = -Infinity;
			// Both, so one that's used is gone even if the camp is dropped.
			this.save.skips = this.skips;
			if (this.#camping) this.save.camp = shift.camp();
			this.#keep();
		}
		// Last, so nothing comes up that could waste it.
		this.resume();
	}

	/** How long the real train takes to each stop from here on, as far as it goes. */
	#hops(direction: 0 | 1, around: number, to?: string): number[] {
		const { run } = this.#shift!, stops = [run.at.station, ...ahead(trackOf(run), run.at.station, direction, to)].map((id) => this.#stations.indexOf(id));
		return stops.slice(1).map((next, i) => this.#railway.seconds(stops[i]!, next, this.#stops, around));
	}
	#board(): void {
		const shift = this.#shift!, row = this.#sides[shift.run.fight!.below ? 1 : 0]!.trains.row!;
		this.#riding = row;
		this.#stops = this.#railway.stops(row.trip, row.stops);
		const aboard = shift.board({ trip: row.trip, service: row.service, direction: row.direction, to: this.#stations[row.to]!, load: row.load, cars: this.#who(row).cars, loads: this.#who(row).loads, cleared: this.#switches?.cleared(row) }, this.#hops(row.direction, row.at, this.#stations[row.to]));
		if (!aboard) return this.controls.mustLetGo();
		this.#sounds.play('doors');
		this.#learned('doors');
		this.#entered();
	}
	#hadBy: string | null = null;
	/** Clears everything the last room left on screen. */
	#clean(): void {
		// Up the stairs and down again, it's the same platform with the same trains.
		const by = this.#platformBy;
		if (!by || by !== this.#hadBy) this.#sides = this.#newSides();
		this.#hadBy = by;
		this.#listed = [];
		this.#switches = this.#climb = null;
		this.switchable = false;
		this.#rowsAt = -Infinity;
		this.#rest = this.#sinks = 0;
		this.#exits = { down: false, up: false };
		Object.assign(this, { board: [], buses: [], shuttle: '', cars: [], beside: '', closed: false, first: '', title: '', voice: '', aloud: '', doors: [], message: '', news: '', skippable: [], progress: 0, stuck: '', sided: false });
		this.#forget();
	}
	#forget(): void { this.hint = ''; this.#shown = null; }
	/** Into a new room. */
	#entered(steadied = false): void {
		const { run } = this.#shift!, f = run.fight!;
		if (!this.save.quiet) this.#music.again();
		// She may have walked through to another line's platform.
		this.#onto(run.at.line);
		this.#look();
		if (f.kind === 'tunnel' && this.#shown === 'tunnel') this.#learned('tunnel');
		this.#clean();
		const stop = f.kind === 'car' || f.kind === 'tunnel' ? this.#name(run.going.at(-1)!) : '';
		this.title = f.back && f.nests ? 'Nest' : f.nests ? 'Nests' : f.kind === 'tunnel' ? `Walking to ${stop}` : f.kind === 'car' ? `Next stop ${stop}${this.#inCar()}` : '';
		if (this.#shift!.passing) this.#pass();
		if (f.kind === 'car') this.#meet();
		if (f.kind === 'car' || f.kind === 'bus' || f.kind === 'tunnel' || f.kind === 'station') this.#promises = this.alerts.filter((a) => a.stations.length);
		if (f.kind === 'tunnel' && run.kind === 'owl') this.#teach('asleep');
		else if (f.kind === 'bus') { if (!this.save.seen.includes('stop')) this.#teach('stop'); }
		else if (f.kind === 'car' && !f.calm) { if (this.save.seen.includes('stop')) this.#teach('brake'); else this.#teach('stop'); }
		if (f.nests && (f.kind === 'station' || this.#unlit)) this.#say(f.back ? 'Burn out the nest' : 'Burn out the nests', 1.8);
		if (steadied) this.#say('The lights are steady', 2.5);
		// A stop that doesn't pay a power has no screen of its own to say it on.
		this.news = this.#news();
		this.#newsLeft = 5;
		// A real platform has the real time, however long the ride here took.
		if (f.kind === 'stop') { if (this.#climbed) this.#sameWait(); else { this.#letGo(); delete this.save.wait; } this.#climbed = false; }
		if (f.kind === 'stop' || this.#beyond) this.#camp();
		if (f.kind === 'home') { this.#settleIn(); this.#sameWait(); }
	}
	/** She's come back up, so it's the same platform with the same trains. She's never waited on one that was dark when she left it. */
	#climbed = false; #relit = false;
	#inCar(): string { const { train } = this.#shift!.run, car = train?.cars[train.at]; return car ? `. Car ${car}` : ''; }
	/** Names the station she's about to go by, or stop at. */
	#pass(): void {
		const { passing } = this.#shift!, title = passing && `${passing.stops ? 'Next stop' : 'Passing'} ${this.#name(passing.station)}${this.#inCar()}`;
		if (title && title !== this.title) this.title = title;
	}
	/** Whether she's set out. Home is every room of it and the way between them, lit or not. */
	#gone(run: Run): boolean { return run.stops > 0 || !(this.#waiting || run.fight!.kind === 'station' || run.fight!.kind === 'passage'); }
	/** Notices whether it's safe here, and what's in reach. */
	#look(): void {
		const { run } = this.#shift!; if (run.weapon !== this.#held) this.#held = run.weapon;
		const lights = safe(run.fight!), away = this.#gone(run), begun = away || !lights || run.health < run.full || run.risen > 0 || run.paid > 0;
		const does = this.#shift!.near?.does, { passing } = this.#shift!, near = this.#climb ? '' : passing ? passing.stops || this.#scene?.late ? '' : run.train!.bus ? 'Pull the cord' : 'Request stop' : !does || (does === 'lights' && lights && this.closed && this.#home) ? '' : does === 'lights' && !lights ? 'Lights on' : does === 'build' ? pieces(this.content).find((b) => b.id === this.#shift!.near!.build)!.button ?? USES.build : (does === 'down' || does === 'up' ? beyondAt(this.content, this.#shift!.here)?.goes?.[does === 'down' ? 'in' : 'out'] : does === 'press' || does === 'open' ? this.#shift!.near!.says : undefined) ?? (does === 'swap' ? `${USES.swap} ${this.#arm(this.#shift!.hung!)}` : USES[does]);
		const plan = this.#shift!.plan, can = !!plan && run.ready.includes(plan.id);
		if (this.safe !== lights) this.safe = lights;
		const low = this.#waiting && !!this.#sideOf(1).trains.row, off = !this.#waiting;
		if (this.low !== low) this.low = low;
		if (this.off !== off) this.off = off;
		if (this.away !== away) this.away = away;
		if (this.begun !== begun) this.begun = begun;
		if (near !== this.near) this.near = near;
		this.quiet = !!this.#shift!.near?.quiet;
		const pulls = near && passing && run.train!.bus ? this.#name(passing.station) : '';
		if (pulls !== this.pulls) this.pulls = pulls;
		// A cabinet says what she'd be hanging up in it.
		if (does === 'swap') { if (this.plan?.id !== run.weapon) this.plan = { id: run.weapon, name: `You have the ${this.#arm(run.weapon)}`, cost: '', wants: '', ready: false }; }
		else if (plan?.id !== this.plan?.id || can !== this.plan?.ready) this.plan = plan && { id: plan.id, name: plan.name, cost: plan.price ? money(plan.price.cents!) : '', wants: can ? '' : plan.wants ?? '', ready: can };
	}
	#arm(weapon: string): string { return this.content.weapons[weapon]!.name.toLowerCase(); }
	/** Reads a station's page. The first time, it goes on the shelf at home. */
	open(id: string): void {
		// One off the shelf can be from any line.
		const folder = [this.line.id, ...this.world.lines.keys()].map((line) => this.world.lines.get(line)!).find((l) => l.stations[id]), facts = folder?.stations[id];
		if (!facts) return;
		const { stations, places } = rails(folder);
		this.page = { ...facts, name: this.#name(id), on: placeAt(places, stations, stations.indexOf(id)).madeOf.page!, shelved: this.screen === 'books' };
		if (!this.save.read.includes(id)) { this.save.read.push(id); this.#keep(); }
		this.#sounds.play('choose');
		this.#stop('read');
	}
	putBack(): void { if (this.page?.shelved) this.browse(); else this.resume(); }
	/** What the board in the booth at home shows: every line that's open to her, hers first, as it was when she walked up. Nothing changes while she's looking. */
	#readLamps(): void {
		const { run } = this.#shift!;
		this.boards = this.#hers.map((id) => {
			const { line } = this.world.lines.get(id)!, lamps = stationLamps(this.content, run, this.#rails[id]!.stations, run.fight!.kind === 'home');
			return { id, name: line.name, colors: this.#colors(line), lamps: lamps.map((lamp) => ({ ...lamp, name: this.#name(lamp.id) })) };
		});
		this.boardOn = this.line.id;
	}
	/** A line's sign: the colors it's drawn in on the map at home. */
	#colors(line: Line): readonly string[] { return Object.values(this.world.drawn).find((l) => l.id === line.id)?.colors ?? [line.color, line.color]; }
	/**
	 * What's on the shelf at home. It opens on the line asked for, which is the one it was on unless she's just walked up. Home's book is
	 * on every line that stops there, but by itself it doesn't bring up a line she hasn't got.
	 */
	browse(on = this.shelfOn): void {
		const hers = this.#hers, order = [...new Set([this.world.home.line, ...this.world.lines.keys()])];
		this.shelf = order.flatMap((id) => {
			const { line } = this.world.lines.get(id)!, books = line.stations.filter((s) => this.save.read.includes(s.id) || s.id === this.home).map(({ id, name }) => ({ id, name }));
			return books.some((b) => b.id !== this.home) || (books.length && hers.includes(id)) ? [{ id, name: line.name, colors: this.#colors(line), books }] : [];
		});
		this.shelfOn = this.shelf.some((l) => l.id === on) ? on : this.shelf[0]!.id;
		this.#stop('books');
	}
	/** Uses whatever she's standing by: opens the map or the workbench, makes camp, or throws the switch. */
	use(): void {
		this.#look();
		if (this.screen !== 'play' || !this.near || this.#climb) return;
		this.#stuckAt = null;
		// The bus says so itself.
		if (this.#shift!.passing) { const bus = !!this.#shift!.run.train!.bus; this.#shift!.request(); this.#sounds.play(bus ? 'cord' : 'choose'); if (!bus) this.#say('Stop requested', 1.6); this.#pass(); this.#look(); return; }
		const { does, passage } = this.#shift!.near!;
		if (does === 'read') return this.open(this.#shift!.here);
		// It opens on the line whose trains come in where she's standing.
		if (does === 'books') return this.browse(this.content.rooms[this.#shift!.run.fight!.room]!.line ?? this.line.id);
		if (does === 'tool') {
			const { name, text, thing } = this.content.tools[this.#shift!.takeTool()!]!;
			this.#camp();
			this.#look();
			this.got = { name, text, thing: thing!, left: false };
			this.#sounds.play('tool');
			return this.#stop('got');
		}
		if (does === 'swap') {
			const { id, first } = this.#shift!.swap()!, { name, text } = this.content.weapons[id]!;
			this.#camp();
			this.#look();
			// What she has now is up already, for as long as she's standing there.
			if (!first) return void this.#sounds.play('choose');
			this.got = { name, text, thing: id, left: false };
			this.#sounds.play('tool');
			return this.#stop('got');
		}
		if (does === 'build') {
			// Paid for and written down before the first blow, so closing the page in the middle loses nothing.
			const deal = build(this.content, this.#built, this.#means, this.#shift!.near!.build!);
			if (!deal) return;
			Object.assign(this.save, deal);
			this.#keep();
			this.#shift!.raise();
			this.#shift!.getReady({ ready: this.#ready });
			return this.#look();
		}
		if (does === 'bus') { this.#reroute(); return this.buses.length ? this.#stop('bus') : undefined; }
		if (does === 'fix') { this.#shift!.fix(); this.#sounds.play('choose'); return this.#entered(); }
		if (does === 'lock') { this.#shift!.lock(); return this.#look(); }
		if (does === 'press') { this.#shift!.press(); return this.#look(); }
		if (does === 'unbar') { this.#shift!.unbar(); return this.#look(); }
		if (does === 'board' || does === 'alight') { this.#shift!.getOn(); this.#sounds.play('choose'); return this.#look(); }
		if (does === 'open') { if (passage) this.unlock(passage); else { this.#shift!.open(); this.#camp(); } return this.#look(); }
		if (does === 'down' || does === 'up') { this.#climbed = does === 'up' && !this.#relit; this.#relit = false; this.#overhead = null; this.#rowsAt = 0; const left = does === 'down' ? void this.#shift!.goDown() : this.#shift!.goUp(); this.#sounds.play('choose'); this.#entered(); if (left) this.#say(stillThere(this.content, left, this.#name(this.#shift!.here)), 3); return; }
		if (does === 'take') {
			const id = this.#shift!.take()!;
			this.save.camp = this.#shift!.camp();
			this.#keep();
			this.#sounds.play('choose');
			this.#say(`Got ${this.content.keeps[id]!.name}`, 1.6);
			return this.#look();
		}
		if (does !== 'lights') { if (does === 'map') this.#unfold(); if (does === 'weapons') this.eyed = ''; if (does === 'lamps') this.#readLamps(); this.#stop(does); this.#second(); return; }
		this.#shift!.throwSwitch();
		this.#sounds.play('choose');
		this.#look();
		if (!this.safe && !this.#shift!.run.fight!.switched) this.#teach('stop'); else if (this.#shown === 'stop') this.#forget();
	}
	/** What's on screen while you fight. It changes only when it would look different. */
	#show(): void {
		const run = this.#shift?.run, f = run?.fight;
		if (!run || !f) return;
		this.#look();
		const p = f.player, special = this.content.weapons[run.weapon]!.special.wait, part = (v: number, of: number) => Math.ceil(Math.min(1, Math.max(0, v / of)) * 40) / 40;
		const spare = gift({ run, content: this.content }, 'dashes'), now = dashes({ run, fight: f, content: this.content }), waits = { dash: part(p.dashWait - spare, 1), special: part(p.specialWait, special), bait: part(p.baitWait, 13) };
		if (waits.dash !== this.waits.dash || waits.special !== this.waits.special || waits.bait !== this.waits.bait) this.waits = waits;
		if (now !== this.dashes.now || spare + 1 !== this.dashes.most) this.dashes = { now, most: spare + 1 };
		const big = f.over !== 'cleared' && f.boss?.gone === undefined && seen(f) ? this.content.enemies[f.boss!.kind]! : null, gone = big ? vigor(f) : f.kind === 'car' || f.kind === 'bus' ? 1 - f.left / f.length : f.kind === 'tunnel' ? (run.direction ? p.x : f.width - p.x) / f.width : f.nests ? 1 - f.growth.filter((e) => e.nest).length / f.nests : seenTo(f);
		this.progress = Math.round(Math.min(1, Math.max(0, gone)) * 200) / 200;
		this.boss = !!big;
		this.atWindows = !!f.boss?.within;
		this.sided = f.does.some(({ part }) => part.do === 'doors');
		this.stuck = stuck(f) ?? '';
		this.sweeping = !!f.boss?.marks.some((m) => m.do !== 'strike');
		const [d] = doorways(f), end = ends(f)?.now.open ?? false, doors = f.over ? [] : [...(d ? [{ x: d.now.x, open: d.left <= 0, held: d.now.by !== undefined }] : []), ...crowded(f).map((x) => ({ x, y: middle(f), open: end, held: end }))].flatMap(({ x, y, ...door }: { x: number; y?: number; open: boolean; held: boolean }) => { const side = this.#scene!.hides(x, y); return side ? [{ side, ...door }] : []; });
		if (doors.length !== this.doors.length || doors.some(({ side, open, held }, i) => { const was = this.doors[i]!; return side !== was.side || open !== was.open || held !== was.held; })) this.doors = doors;
		if ((f.kind === 'car' || f.kind === 'bus') && f.left < -2 && !f.over && !this.message) this.#say(`Clear the ${f.kind}`, 1);
		// She's at the way in, and it's no use to her yet.
		if (f.kind === 'station' && f.growth.length && !this.message && this.content.rooms[f.room]!.uses?.some((u) => u.does === 'down' && Math.hypot(u.x - p.x, u.y - p.y) <= u.reach / 2)) this.#say('Clear the platform', 1);
		if (f.kind === 'station' && f.nests && !f.back && !overrun(f)) { if (!f.over) this.title = GET; else if (this.title === GET) this.title = ''; }
		const over = big?.name ?? (f.rush && !f.over ? 'At the doors' : '');
		if ((f.kind === 'beyond' || f.boss) && !f.nests && this.title !== over) this.title = over;
	}

	/** Puts a menu up over the fight. */
	#stop(screen: Screen): void {
		if (screen !== 'paused') this.#stuckAt = null;
		this.#rest = 0;
		if (this.#waiting || this.#offHome || this.#beyond) this.#clock.open(this.#now);
		this.controls.letGo();
		this.screen = screen;
		this.#settle();
		this.#listen();
		if (!this.save.quiet) this.#music.again();
		this.#draw();
	}
	/** Something new is up, so a press meant for what was there before does nothing. */
	#settle(): void {
		this.settled = false;
		clearTimeout(this.#settling);
		this.#settling = setTimeout(() => (this.settled = true), SETTLE);
	}
	/** Stops for a menu. At the switchboard only the page going away does that, or the phone being turned: whatever she presses there goes to the board. */
	pause(): void { if (this.screen === 'switchboard') this.putDown(true); else if (this.screen === 'play') this.#stop(this.looking ? 'rooms' : this.#trial ? 'trial' : 'paused'); }
	/** Whether there's nothing to get ready for: she's at home, or the fight's hardly begun. */
	get easy(): boolean { return this.safe || this.#shift!.run.fight!.time < 1; }
	resume(): void {
		this.#clock.close(this.#now);
		const now = this.#platformNow, lag = this.#clock.lag(this.#now);
		this.#promised = (this.#beyond && this.#due(now).findLast((r) => r.at - now < lag)?.trip) || null;
		// So the sign has the new times at once.
		this.#rowsAt = -Infinity;
		this.#owed = 0; this.screen = 'play'; this.#listen(); this.#ask(); this.#offerNew();
	}
	/** Looks at the map another way. */
	look(at: () => void): void { const { up } = this.map; at(); if (this.map.up !== up) this.#settle(); this.#second(); }
	/** Steps back from a line to the whole map, or from that to the platform. One button does both, so a double tap only does the first. */
	stepBack(): void {
		if (this.screen !== 'map' || !this.settled) return;
		if (this.map.up) this.look(() => this.map.back()); else this.resume();
	}
	/** The page is in front again, after something else was. */
	returned(): void { this.#version.returned(); this.deliveries.again(); this.#lookForNew(); }
	/** The phone has a signal again. */
	retry(): void { this.deliveries.again(); }
	#lookForNew(): void { void this.#version.look(Date.now()).then(() => this.#offerNew()); }
	/** Asks to reload for a new version, once there's nothing to lose by it: at home, with nothing started, no menu up and everything saved. */
	#offerNew(): void {
		if (!this.#version.newer || this.screen !== 'play' || this.#skipped || this.#moved) return;
		this.#look();
		if (this.begun) return;
		if (this.#safeToReload) this.#stop('version');
	}
	#presses = 0;
	async reload(): Promise<void> {
		if (this.reloading) return;
		const press = ++this.#presses;
		this.reloading = true;
		const version = await this.#version.fetch(this.#needs);
		// She can back out while it's coming, and be on a train by the time it's here. Or she's pressed it again since, and that one's still going.
		if (!this.reloading || press !== this.#presses) return;
		if (version) return this.#version.reload(version);
		this.later();
		this.#say('No connection', 2.5);
	}
	later(): void { this.reloading = false; this.#version.later(); this.resume(); }
	get onPlatform(): boolean { return this.#waiting && !this.closed; }
	/** Any touch or key, on any screen. Phones only allow sound after one, and can stop it at any time. */
	touched(): void { this.#toThis(); this.#listen(); this.#speaker.touch(); }
	/** When the page went out of sight. */
	#leftAt: number | null = null;
	/** Puts the platform on real time, whatever was held or skipped. */
	#letGo(): void { this.#clock.reset(); this.#skipped = 0; for (const s of this.#sides) s.trains.forget(this.#now); }
	/**
	 * The page has gone out of sight, or come back. A menu holds the trains, and going away doesn't: they've carried on, as real ones
	 * do. Only one that's already in waits a little, in case it was a phone call.
	 */
	seen(): void {
		if (!document.hidden) this.#toThis();
		const now = Date.now(), platform = this.#waiting || this.#offHome || this.#beyond, busy = platform && this.#busy;
		if (document.hidden) {
			this.pause();
			this.#leftAt = now;
			if (platform && !busy) this.#letGo();
		} else {
			if (busy && this.#leftAt !== null && now - this.#leftAt > HOLD) { for (const s of this.#sides) { s.trains.left(); s.cars = []; } this.cars = this.#listed = []; this.message = ''; this.#letGo(); }
			this.#leftAt = null;
			// There's a menu up now, so from here on it's like any other.
			if (platform && this.screen !== 'play') this.#clock.open(this.#now);
			this.#rowsAt = -Infinity;
			this.#second();
			this.returned();
		}
		this.#listen();
	}
	/** Whether to send a report of each trip. */
	tell(): void { this.save.reports = !this.save.reports; this.#keep(); if (!this.save.reports) this.#reports?.forget(); }
	hush(): void { this.save.quiet = !this.save.quiet; this.#keep(); this.#listen(); if (!this.save.quiet) this.#music.load(); }
	/** Back home with nothing started: in the room she came in to, or the one she's in, and by her tent if she never made it. */
	quit(): void {
		const { end, at, homes, fight, aside, paid } = this.#shift!.run, fell = end === 'down' && fight!.kind === 'station' && homes.includes(at.station);
		const line = end === 'home' || !end ? at.line : undefined;
		this.#once([this.#roomLine(line)], () => {
			// Fighting for a room costs nothing, so what she had before it is still hers.
			this.begin(line, aside && { powers: aside, paid });
			const { run } = this.#shift!;
			if (fell && this.safe) Object.assign(run.fight!.player, this.content.rooms[run.fight!.room]!.wakes);
			this.#second();
			this.#offerNew();
		});
	}
	/** Asks before she starts a new game, or goes back to the pause it was asked from. There's only one save, so there's no going back once it's gone. */
	askAnew(ask = true): void { this.screen = ask ? 'anew' : 'paused'; this.#settle(); }
	/** A new game, from her first night. It keeps the sound and the reports the way they were. */
	startAnew(): void {
		if (this.screen !== 'anew' || !this.settled) return;
		this.save = this.#saved(anew($state.snapshot(this.save) as Save));
		this.#keep();
		this.#moved = 0;
		delete this.#shift!.run.aside;
		this.quit();
	}
	/** Leaves a trip where it is, which costs as much as going down. */
	giveUp(): void { this.#shift!.giveUp(); this.#end(); }

	#offer(took = ''): void {
		const { run } = this.#shift!;
		this.took = took;
		this.more = run.from === 'wait' ? 1 : run.more;
		this.found = this.#news();
		if (run.fight!.kind === 'tunnel') this.#learned('asleep');
		Object.assign(this, { offers: [...run.offers], from: run.from, here: this.#name(this.#shift!.here), hereLit: run.lit.includes(this.#shift!.here) });
		this.message = '';
		this.#stop('choose');
	}
	/** What she's picked up since the last time it was said, and a skip if there was one. */
	#news(): string {
		const { run } = this.#shift!, got = run.found.slice(this.#told), skip = run.skips > this.skips;
		this.#told = run.found.length;
		this.skips = run.skips;
		return got.length ? `${this.#finding(got)}${skip ? ', and a skip' : ''}.` : '';
	}
	/** What turned up at a stop, one kind after the other. */
	#finding(got: Found[]): string {
		return list([...new Set(got.map((g) => g.find))].map((find, i) => {
			const f = this.content.finds[find]!, all = got.filter((g) => g.find === find), words = all.length > 1 ? f.many.replace('{n}', `${all.length}`).replace('{worth}', list(this.#haul(all))) : f.text.replace('{worth}', f.worth.do === 'cents' ? money(all[0]!.worth) : `Zone ${f.worth.zones[all[0]!.worth]}`);
			return (i ? words[0]!.toLowerCase() : words[0]!.toUpperCase()) + words.slice(1);
		}));
	}
	/** What's riding a train, and in which car. */
	#aboard(service: string, cars: string[]): { id: string; at: number }[] {
		const day = this.#day, running = [...new Set([...this.#hers, this.line.id])].flatMap((id) => this.#on(id).running(Date.now()));
		return Object.entries(this.content.keeps).flatMap(([id, keep]) => { const at = keep.rides && !keep.hidden && !this.save.has.includes(id) ? aboard(id, day, { service, cars }, running) : null; return at === null ? [] : [{ id, at }]; });
	}
	get #day(): string { return dayOut(this.#now, this.line.timezone); }
	/** Into a car. If something's riding in it, that's one more day it's seen her. */
	#meet(): void {
		const id = this.#rider, day = this.#day;
		if (id && !this.save.met[id]?.includes(day)) { this.save.met[id] = [...(this.save.met[id] ?? []), day]; this.#keep(); }
	}
	/** What's riding in her car. */
	get #rider(): string | undefined { const { train } = this.#shift!.run; return train ? this.#cars.find((c) => c.trip === train.trip)?.riders.find((r) => r.at === train.at)?.id : undefined; }
	/** What comes home with her: what she's carrying, and whatever has ridden with her often enough. */
	#homecoming(): string[] {
		const { run, brought } = this.#shift!;
		return run.end === 'home' ? [...brought, ...Object.entries(this.content.keeps).filter(([id, { rides, hidden }]) => rides && !hidden && !this.save.has.includes(id) && (this.save.met[id]?.length ?? 0) >= rides).map(([id]) => id)] : [];
	}
	/** Things for home, for a sentence. */
	#things(ids: readonly string[]): string[] { return ids.map((id) => this.content.keeps[id]!.name); }
	/** Money and tickets, for a sentence. */
	#haul(found: Found[]): string[] { return this.#says(pocket(this.content, { cents: 0, tickets: {} }, found)); }
	#says({ cents, tickets }: Purse): string[] {
		return [...(cents ? [money(cents)] : []), ...byZone(this.content, tickets).map(([zone, n]) => `${n > 1 ? `${n} ` : 'a '}Zone ${zone} ticket${n > 1 ? 's' : ''}`)];
	}
	level(power: string): number { return this.#shift?.run.powers[power] ?? 0; }
	/** A power as she'd have it with so many of them. A {special} in the text is what her weapon's own button says. */
	power(id: string, many: number): { id: string; name: string; text: string; voice: { name: string; color: string } } {
		const { name, text, again = [], voice } = this.content.powers[id]!;
		return { id, name: many > 1 ? `${name} ${'I'.repeat(many)}` : name, text: ([text, ...again][many - 1] ?? text).replace('{special}', this.content.weapons[this.arm]!.special.name), voice: this.content.voices[voice]! };
	}
	/** Everything she's got, for the pause screen: what this trip's given her, what she's found on it, and what's hers for good. */
	get bag(): { powers: ReturnType<Game['power']>[]; found: string[]; gear: { name: string; text: string }[] } {
		const { powers, found, carrying } = this.#shift!.run, weapon = this.arm, tool = this.lent ? this.lent.tool : this.save.tool, own = Object.entries(this.content.upgrades).filter(([id, u]) => this.#owns.includes(id) && (!u.weapon || u.weapon === weapon)).map(([, u]) => u);
		return {
			powers: Object.entries(powers).filter(([id, n]) => n > 0 && !this.content.powers[id]!.hidden).map(([id, n]) => this.power(id, n)),
			found: [...this.#haul(found), ...this.#things(carrying)],
			gear: [this.content.weapons[weapon]!, ...(tool ? [this.content.tools[tool]!] : []), ...own].map(({ name, text }) => ({ name, text }))
		};
	}
	choose(power: string): void {
		if (!this.settled) return;
		const shift = this.#shift!, { fight } = shift.run;
		shift.choose(power);
		this.#sounds.play('choose');
		const { phase } = shift.run;
		// Each one's hers from now on, however many are still to come.
		if (phase === 'choose') { if (shift.run.from === 'beyond') this.#camp(); this.#offer(this.content.powers[power]!.name); } else if (phase === 'fork') this.#fork(); else if (phase === 'over') this.#end();
		// A train she was sitting on has gone on into the dark, or stopped to let her off.
		else if (shift.run.fight !== fight) this.#go(); else { if (this.#beyond || this.#camping) this.#camp(); this.resume(); }
	}
	#fork(): void {
		this.#shift!.replace(this.#stretches());
		this.#tell();
		const { steps, run, next } = this.#shift!, { train, direction } = run, station = this.#at, scale = Math.min(this.#scene?.view.scale ?? 1, Math.max(1, Math.floor(CAR * devicePixelRatio))) / devicePixelRatio;
		this.cars = steps.map((step) => { if (step.bus) return { at: 0, name: 'Shuttle bus', load: this.content.shifts.loads[step.load]!.name, bus: true, ...(step.pays && { finds: this.#left(`bus/${run.seed}/${[run.at.station, step.to].sort().join('/')}`, step.load, run.early) }), to: this.#name(step.to) }; const riders = this.#cars.find((c) => c.trip === train!.trip)?.riders, picture = this.#scene?.portrait({ trip: train!.trip, direction, cars: train!.cars, loads: train!.loads, station, ...(riders && { riders }) }, step.at); return { ...this.#car(step), ...(step.pays && { finds: this.#left(train!.service, step.load) }), ...(step.to !== next && { to: this.#name(step.to) }), ...(picture && { picture: { src: picture.src, width: picture.columns * scale } }) }; });
		// Once whatever the clock says: a long pause on the way, or a train running late, and the old time means nothing.
		if (this.#shift!.run.train && this.#riding?.live && !this.#moved) void this.#railway.look(Date.now());
		this.#stop('fork');
		this.#second();
	}
	/** What there is to know before choosing. It's said again every second, because the real train can slow down. */
	#tell(): void {
		const shift = this.#shift!, { run } = shift, bus = shift.steps.find((s) => s.bus), next = bus?.to ?? shift.next, from = this.#at, to = next ? this.#stations.indexOf(next) : -1;
		if (run.train && this.#stops) this.#stops = this.#railway.stops(run.train.trip, this.#stops);
		// Past a lit station the cars differ, and some don't fight at all.
		const fights = next && run.train && !run.train.bus && !run.lit.includes(next) ? shift.lasts(this.#railway.seconds(from, to, this.#stops, this.#now), [next]) : 0;
		Object.assign(this, { pockets: [...this.#haul(run.found), ...this.#things(run.carrying)], here: this.#name(shift.here), hereLit: run.lit.includes(shift.here), hereHome: run.homes.includes(shift.here), homely: this.save.has.map((id) => this.content.keeps[id]?.says).find(Boolean) ?? '', hereAlert: this.#troubleAt(shift.here, (name) => `Alert: ${name.toLowerCase()}.`), next: next ? this.#name(next) : '', nextAlert: next ? this.#troubleAt(next, (name) => `${name} there.`) : '', ride: fights ? nextTime(fights * 1e3) : '', aboard: !!run.train });
	}
	/** Rides or walks on to the next stop. */
	onward(car?: number): void {
		const shift = this.#shift!, { run } = shift;
		shift.ride(this.#hops(run.direction, this.#now, run.train?.to), car);
		this.#go();
	}
	getOff(): void { const shift = this.#shift!; shift.getOff(); if (shift.run.phase === 'over') this.#end(); else this.#go(); }
	#go(): void { this.#entered(); this.#owed = 0; this.screen = 'play'; this.#listen(); }

	#end(): void {
		// Once a trip. A second tap on the way out would be paid again.
		if (this.#over === this.#shift) return;
		this.#over = this.#shift;
		const { run } = this.#shift!, left = kept(run), home = this.#homecoming();
		this.save.camp = this.lent = null;
		delete this.save.wait;
		this.save.skips = run.skips;
		this.save.has = [...new Set([...this.save.has, ...home])];
		this.save.purse = pocket(this.content, $state.snapshot(this.save.purse), left);
		this.#keep();
		if (this.save.reports) this.#reports?.add(report(run, numbersOf(this.world)));
		this.ended = { home: run.end === 'home', left: this.#gone(run), dark: !run.lit.includes(this.home) ? this.homeName : run.homes.includes(run.at.station) && !run.won.includes(roomFor(this.content, run.at.line)) && run.fight!.kind === 'station' ? `The ${this.line.name}` : '', trains: run.kind !== 'owl' || !!run.train, stops: run.stops, killed: run.killed, cleared: run.cleared.map((id) => this.#name(id)), kept: [...(run.got ?? []).map((id) => `the ${this.content.tools[id]!.name.toLowerCase()}`), ...this.#haul(left), ...this.#things(home)], lost: left.length < run.found.length || run.carrying.length > this.#shift!.brought.length, still: run.still ? `${stillThere(this.content, run.still.id, this.#name(run.still.at))}.` : '' };
		this.#stop('end');
		// In time for when she's back on the platform.
		this.#lookForNew();
	}
	/** The lights have just come on somewhere. */
	#cleared(): void {
		const { run, here } = this.#shift!;
		this.here = this.#name(here);
		// The first time there's something to find where she is, she's told so. Whoever's found anything knows already.
		this.leftHere = !!toTake(this.content, run) && !this.save.seen.includes('left') && ![...this.save.has, ...run.carrying].some((id) => this.content.keeps[id]?.at);
		if (this.leftHere) this.#knows('left');
		this.#stop('lit');
		// She has a look round first. Nobody tells her anything until she's been somewhere.
		this.#rest = -Infinity;
	}
}
