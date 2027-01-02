import type { Box, FightContent, RoomKind, Touch, Way, Worn } from './content.ts';
import type { Found } from './finds.ts';
import type { Loan } from './loan.ts';
import type { Doing, Part } from './parts.ts';

// The whole state of a shift is plain data, so it can be saved at any moment, sent anywhere and picked up exactly where it was.

export interface Player {
	x: number; y: number;
	/** Being thrown or knocked back. */
	vx: number; vy: number;
	/** Something's knocked her back, and how long it is before the way up counts if that's where it lands her. */
	knocked?: number;
	/** Which way the last move went. */
	dx: number; dy: number;
	face: 1 | -1;
	/** Seconds standing still, and seconds of the move before it. */
	still: number; moved: number;
	charge: number;
	/** Laid by moving, for weapons that use it. */
	trail: { x: number; y: number }[];
	/** Shots still to come from a release. */
	volley: { left: number; next: number; range: number; every: number; spread: number; damage: number } | null;
	fire: number;
	safe: number; dashing: number; thrown: number;
	/** Seconds until each can be used again. */
	specialWait: number; baitWait: number;
	/** Trails that have gone off and will again, the soonest first. */
	again: { left: number; damage: number; reach: number; trail: { x: number; y: number }[] }[];
	/** Seconds until she has all her dashes back. */
	dashWait: number;
	/** Growth already passed in this dash. */
	passed: number[];
	/** Seconds until she's over whatever hurt her. */
	sore: number;
	/** She has something over her head, so her hands are full. */
	covered?: true;
	/** Her next release hits harder. */
	primed: boolean;
	/** With something heavy: up while she dashes, then on its way down, and then on the floor and so is she, for this many seconds each. */
	heft?: { falls: number; stays: number; /** It's because she stopped, and not for a dash. */ stop?: true; /** It's coming down once more, with this much charge, and this many times as hard. */ again?: { charge: number; much: number; stop?: true } };
	/** She's walked since it last came down, so stopping brings it down. */
	wound?: true;
	/** With water: how many seconds of pressure she has, and how many is all she can. How hard it hits this time, which way it's pointing, and seconds until it next hurts what's in it. While it's coming out, `on` is whatever it's at. */
	jet?: { left: number; of: number; harder: number; angle: number; next: number; on?: number };
}

export interface Growth {
	id: number; kind: string;
	/** What's different about this one, from twists/. */
	twist?: string;
	/** One of the growths a station has to be cleared of. */
	nest: boolean;
	/** Already counted as killed. */
	dead: boolean;
	x: number; y: number; vx: number; vy: number;
	health: number; full: number;
	face: 1 | -1;
	asleep: boolean;
	stun: number;
	/** Damage a second, and for how much longer. */
	rust: number; rusting: number;
	/** Thrown by the brakes and not stopped yet. */
	thrown: boolean;
	/** Shoved by her, and this is how much a wall will hurt. Then it's a moment before one can again. */
	shoved?: number; bruised?: number;
	/** Seconds until it's dry. */
	soaked?: number;
	/** Where it is in what it does: 0 is the start, and each behavior counts on from there. */
	stage: number; timer: number; second: number; phase: number;
	ax: number; ay: number;
	/** The one it's following, and what the first in a line remembers of her way. */
	after?: number; path?: { x: number; y: number }[];
	/** What it has taken. It's all given back when it dies. */
	got?: { hearts: number; charge: number };
	/** The one it's mending. */
	on?: number;
	/** Seconds of patience it has left, and until its twist does something again. */
	wait?: number; drip?: number;
	/** How far down a moving staircase it's come. It stands where it is on that, and does nothing, until it's off it. */
	rides?: number;
	/** It has fed from something that was lit, and goes this many times as fast. */
	fed?: number;
	/** Seconds it's been pushing at something solid and getting no closer. */
	held: number;
	/** She's pulled what it was hiding behind off it, and it isn't getting that back. */
	pried?: true;
	/** A nest with water over it. Nothing gets at it, and it does nothing. */
	under?: boolean;
	/** Something's sent it flying: what it does to itself when it lands, and to anything rooted it lands on. */
	flung?: { damage: number; harm: number; over?: Over };
	/** Going around whatever held it up: which thing it's at the edge of now, which way around, how close it has to get before that counts as past it, and for how long so far. `over` is climbing over it instead, because there was no way around. */
	round?: { thing: number; way: 1 | -1; within: number; spent: number; over: boolean };
}

/** Growth going up over everything: where from and to, how long it's been in the air, how long it takes, and how close to where it lands it hurts her, if it does. */
export interface Over { from: { x: number; y: number }; to: { x: number; y: number }; on: number; takes: number; lands?: number; by?: string }

/** What some of a room's parts were in the middle of when she left it, and for how many seconds she's been gone. The ids are of the growth she left there, in the order it's written down, and `stun` is how long any nest in it had left to be stunned. */
export interface Away { for: number; does: Doing[]; ids: number[]; stun: number[] }
/** Growth in a room she's left, for when she's back. */
export interface Resting { kind: string; x: number; y: number; health: number; full: number; asleep: boolean; nest: boolean; twist?: string; /** Which of the others it was behind, by its place in the list. */ after?: number }

/** The big one at the end of a place. Its health is on its growth, like anything else's, and the rest is here. */
export interface Boss {
	kind: string; x: number; y: number;
	/** Seconds until it's up, or null while it sleeps. Then the id of its growth, and until there is one there's nothing to hit. */
	wakes: number | null; id: number | null;
	/** Which of its stages it's in, which turn it's taking or took last, how many seconds into it, and how many parts of it have started. */
	stage: number; turn: number; since: number; done: number;
	/** Whether she's been through its fire yet, and whether this turn is only that. */
	taught: boolean; alone: boolean;
	/** Turns taken since it last slumped. */
	taken: number;
	/** What it's doing when it isn't taking one, and for how much longer. */
	doing: 'turn' | 'rests' | 'slumps' | 'feeds' | 'drinks'; left: number;
	marks: Mark[];
	/** Seconds she's been pushing at a way out. It's too easy to dodge out of the room. */
	leaving: number;
	/** Powers she has to pick before it goes on. */
	owes?: number;
	/** For one that's inside something: where in there it is, and once it's dead, for how many seconds it has been. */
	within?: Within; gone?: number;
	/** For one that's fed by rides: how those are doing. */
	power?: Power;
	/** For one with a train of its own. */
	riding?: Riding;
	/** For one that lives up in a glass roof. */
	roost?: Roost;
}
/** Which bay of the roof it's under, seconds until it's got there, whether the glass has brought it down, and whether it's down for good. */
export interface Roost { bay: number; moves: number; down: boolean; low: boolean; /** It's been brought down before. */ fell?: true }
/** The rides that feed one, and how each is doing. */
export interface Power { rides: Ride[] }
export interface Ride {
	id: string;
	/** How far over its switch is, out of 1, and seconds until it starts up again, once it's been stopped. */
	pulled: number; off: number;
	/** Which turn it's taking, how many seconds into it, and how many parts of it have started. It's less than nothing until the first. */
	turn: number; since: number; done: number;
}
/** How a train she's riding on is going. */
export interface Riding {
	/** How fast, out of 1, how fast it wants to go, and how far it's gone, in seconds at full speed. `ramp` is how far there is to go to the ramp once it's dead, and less than nothing is how long it's stood there. */
	speed: number; to: number; gone: number; ramp?: number;
	/** Seconds its front has left to be open. */
	open: number;
	/** What the drum's doing and which lane it's in, and whether it's hit her this time. */
	drum: 'rests' | 'rolls' | 'front' | 'back'; lane: number; got?: boolean;
	/** The brakes have thrown her, and this is how far along the deck she'll land. */
	flies?: number;
}
/** Where one that's inside something is, and what it's about to do. */
export interface Within {
	/** The window it's at, counted from the left, and seconds until it can be at the next. */
	pane: number; moves: number;
	/** Which turn it takes next, and at which of its doors. */
	next: number; door: number;
	/** The door it's leaning out of, or about to: seconds until that opens, and since it did. With `wide` it's out of all of them. */
	out: { x: number; opens: number; since: number; wide: number } | null;
	/** The other doors that are open, for its arms or for what climbs out, and for how much longer. */
	ajar: { x: number; left: number }[];
}
/** Where one of its attacks is about to land, or is landing. `left` is the seconds until it does, and `of` what that was to begin with. */
export type Mark = { x: number; y: number; left: number; of: number; /** The ride that's doing it, if one is. */ by?: string } & ({ do: 'strike'; reach: number; /** The door the arm comes out of, for one that's inside something. */ from?: number; /** Where she was, if she had something over her head that stopped it. */ stopped?: { x: number; y: number }; drops?: string; most?: number } | { do: 'sweep'; /** `x` is how far it's got. */ deep: number; speed: number; long?: number; harms?: number; /** The growth it's hit already. */ hit?: number[]; /** It has still to come back, this many seconds after it's gone. */ returns?: number } | { do: 'fire'; /** The whole floor, wherever it's dry. */ burns: number } | { do: 'brakes'; /** `x` is where the drum is, and `deep` how far to each side of its lane it reaches. With `loose` it's going to roll. */ deep: number; loose: boolean; holds: number; throws: number } | { do: 'swerves'; way: 1 | -1 } | { do: 'crowds'; /** `x` is where the row of them starts, on its way to the back end, and `long` how far past that it goes. */ side: 1 | -1; deep: number; long: number });

export interface ThingHere {
	id: number; kind: string;
	x: number; y: number; size: number;
	health: number | null;
	/** Seconds left, or null if it stays. */
	left: number | null;
	/** Water only: seconds until the current in it goes off, and until it can carry it again. */
	live: number | null; spent: number;
	/** Water only: seconds until whatever's still plugged in there makes it live, which happens once, and how many fish are in it. */
	shorts?: number; fish?: number;
	/** Lit things only: this is the one the train has said to leave alone. It says so once a ride. */
	asked?: boolean;
	/** Lit things only: the growth feeding from it, and for how many seconds so far. While it's dark, `spent` is how long until it isn't. */
	by?: number; fed?: number;
	/** Rolling: how fast, and what it has hit so far. */
	rolling?: { speed: number; hit: number[] };
	/** In place of a size: it covers the whole floor from here to here. */
	fills?: [number, number];
	/** With that: only these rows of it, the top one and the bottom one. */
	rows?: [number, number];
	/** It's afloat: how fast it's going along, and how many seconds until it goes as fast the other way. */
	floats?: { speed: number; left: number; turns: number };
	/** Its edge isn't straight across the floor: how much farther right it is for every row above its middle. Whatever put it there draws it. */
	lean?: number;
	/** It's still on its way in: how far it'll reach, and seconds until it's there. */
	rises?: { to: number; left: number };
	/** Water with current in it for good: what made it live is gone, and so is the current. */
	still?: boolean;
	/** Something that opens: how many seconds until it rattles again, while she's near. */
	rattles?: number;
	/** In place of a size: the rectangle a wall takes up. */
	box?: Box;
}
/** A live wire swinging from where it broke. */
export interface Wire { x: number; y: number; tipX: number; tipY: number; swing: number; damage: number; age: number; left: number; touched: { id: number; wait: number }[] }
export interface Shot { x: number; y: number; vx: number; vy: number; left: number; damage: number; heavy: boolean; /** One of a ring of them, fired in every direction. */ around: boolean; /** How many growths it carries on through, and how much of its hit it keeps each time. */ through: number; keeps: number; passed: number[]; /** How many seconds it's hung there, if everything's stopped. */ hangs?: number; }
export interface Spit { x: number; y: number; vx: number; vy: number; left: number; /** The kind of growth that spat it. */ by: string }

/** What just happened, for drawing, sound and shaking the phone. The rules never read it. */
export type Happened =
	| { type: 'hit' | 'die' | 'spawn' | 'wake' | 'leave'; id: number; kind: string; x: number; y: number; /** What it goes into, if it does. */ into?: { x: number; y: number }; /** It hurt more than it would anywhere else in the room, or less, because something's shut. */ weak?: true; hard?: true }
	/** `on` is the nest it came down on, if it did, and `took` is how much of all its health that cost it. */
	| { type: 'slam'; id: number; kind: string; x: number; y: number; on?: number; took?: number }
	| { type: 'block' | 'pry'; id: number; kind: string; x: number; y: number; fromX: number; fromY: number }
	/** What she fired came off something steel that isn't growth. */
	| { type: 'glances'; x: number; y: number; fromX: number; fromY: number }
	| { type: 'arc' | 'take' | 'plug' | 'cut' | 'hook'; x: number; y: number; toX: number; toY: number }
	/** The ground shakes, and then the way she came is gone and there's another. */
	| { type: 'rumble' | 'turned'; x: number; y: number }
	/** The padlock goes on something, or comes off it. */
	| { type: 'locks' | 'unlocks' | 'rattles'; x: number; y: number }
	/** What grew over a way out has nothing to live on. */
	| { type: 'wither'; x: number; y: number; size: number }
	| { type: 'ring' | 'burst'; x: number; y: number; reach: number }
	/** Something heavy comes down on the floor. `much` is how charged she was, and `on` how many were right under it. */
	| { type: 'pound'; x: number; y: number; reach: number; much: number; on: number }
	/** A short swing, at something there. */
	| { type: 'swing'; x: number; y: number; toX: number; toY: number }
	/** Water starts coming out of the hose. */
	| { type: 'jet'; x: number; y: number }
	| { type: 'break' | 'wire' | 'switch' | 'current' | 'splash' | 'land' | 'flash'; x: number; y: number; size: number }
	/** Growth has gone out of an open door, or come away from something it fed on. */
	| { type: 'out' | 'fed'; id: number; kind: string; x: number; y: number; /** For one that's just been given some of its health back, how much of it all that is. */ gets?: number }
	/** The train comes to a stand because something's holding its doors, and pulls away once they've shut. */
	| { type: 'stops' | 'starts'; x: number; y: number }
	/** The train says something. */
	| { type: 'voice'; says: string; /** It's a recording, and it's this many seconds long. */ for?: number; x: number; y: number }
	/** She's pressed what a part of the room has for her to press, and this is what there is to know about it. With `once`, being told is all there is to it. */
	| { type: 'hint'; of: string; says: string; once: boolean; /** She's stuck without it, so she's told however often she has been before. */ again?: true; /** It's for later on in the same fight as another. */ also?: true; x: number; y: number }
	/** She's done what a part of the room told her to, so it needn't say it any longer. */
	| { type: 'got'; of: string; x: number; y: number }
	/** Something's coming the other way, and then it's beside her. `way` is the way it's going. */
	| { type: 'nears' | 'passes'; way: 1 | -1; x: number; y: number }
	/** The big one stirs, or drinks what light there is. Or its eyes are at another window. */
	| { type: 'stir' | 'drink' | 'looks'; x: number; y: number }
	/** It's dead, and lets go of the train it was in. Then the lights come on in there. */
	| { type: 'gives' | 'glows'; x: number; y: number }
	/** On a train with a boss at the front: a signal before a switch, the switch, the horn before parked cars, and something heavy hitting its front. */
	| { type: 'signal' | 'swerve'; way: 1 | -1; x: number; y: number }
	| { type: 'horn' | 'bangs'; x: number; y: number }
	/** The dry floor smolders, and then it burns. */
	| { type: 'smolder' | 'burn'; x: number; y: number }
	/** She's come up against something she can't get by. */
	| { type: 'shut'; barrier: string; x: number; y: number }
	/** She's putting something up at home: one blow of the hammer, and then it's there. */
	| { type: 'knock' | 'built'; build: string; x: number; y: number }
	/** Water comes out of the wall and down the room, from `y` to `toY`. */
	| { type: 'gushes'; x: number; y: number; toY: number; size: number }
	/** Something plugged in has ended up in water. */
	| { type: 'shorts'; x: number; y: number; size: number }
	/** She's won what she took, so it's hers for good. */
	| { type: 'hers'; id: string; x: number; y: number }
	/** A bit of water from the end of a hose, and what it lands on. */
	| { type: 'dribble'; x: number; y: number; toX: number; toY: number }
	| { type: 'hurt' | 'heal' | 'full' | 'shoot' | 'volley' | 'special' | 'dash' | 'bait' | 'blast' | 'spit' | 'warning' | 'brake' | 'lit' | 'steady' | 'rise' | 'freeze' | 'down' | 'found' | 'open' | 'overhead' | 'chime' | 'opens' | 'shuts'; x: number; y: number }
	/** A part of the room makes a sound of its own, from content/sounds/. */
	| { type: 'sound'; sound: string; x: number; y: number };

export type Outcome = 'arrived' | 'lit' | 'steady' | 'down' | 'walked-down' | 'walked-up' | 'boarded' | 'through' | 'crossed' | 'cleared';

/** What a stretch of the line is like: what its rooms are made of, what each kind of growth has on, and how often each twist turns up. */
export interface Here { open: boolean; madeOf: Record<string, string>; wears: Record<string, string | Worn>; twists: Record<string, number>; /** What its cars do of their own accord. */ does: Part[] }

export interface Fight extends Pick<Here, 'wears' | 'twists'> {
	room: string; kind: RoomKind;
	/** In the room of a place whose nests keep its station dark: whether the lights are on yet. */
	lights: 'off' | 'on' | null;
	width: number; top: number; bottom: number;
	open: boolean; dark: number; shorts: boolean;
	time: number;
	/** She's holding down the button for what's in reach. */
	holds?: true;
	/** Off the end of the platform where the line forks: the next station, the way she picked. */
	to?: string;
	/** A held breath after a heavy hit. Nothing moves. */
	pause: number;
	player: Player;
	growth: Growth[];
	/** Growth about to come up, with a warning on the floor. `more` is how many come up behind it, `after` the one it follows, and `got` what it has on it. */
	coming: { kind: string; x: number; y: number; left: number; more?: number; after?: number; got?: Growth['got'] }[];
	shots: Shot[]; spits: Spit[];
	things: ThingHere[]; wires: Wire[];
	hearts: { x: number; y: number; left: number }[];
	/** `by` is whatever has run off with it. */
	bait: { x: number; y: number; left: number; by?: number; /** It's only a picture of her, from content/things/, so nothing goes off. */ copy?: string } | null;
	/** Something lit that growth would rather have than her, for a while: how near it notices, and what it comes away with. */
	lure?: { x: number; y: number; left: number; reach: number; health: number; speed: number };
	/** `by` is the growth that left it, if it wasn't the floor. */
	sparks: { x: number; y: number; left: number; hit: boolean; by?: string }[]; nextSpark: number;
	/** Seconds until the train brakes, and of the lurch after. */
	braking: number; lurch: number;
	/** How much more growth comes, from how full the train was. */
	load: number;
	/** In a car: seconds the ride takes, and seconds left. On a platform: seconds waited. */
	length: number; left: number; waited: number;
	nextWave: number;
	/** In a car: when it brakes on the way, in seconds from the start. */
	jolt: number | null; stopping: boolean;
	/** She's thrown this station's switch. */
	switched: boolean;
	/** At home: which of the room's `roams` it is this time, or null. */
	roam: number | null;
	/** At home: what she's putting up, how many seconds it has to go, and where she was when she started. */
	raising: { id: string; left: number; x: number; y: number } | null;
	/** At a lit station the growth is back in: where, and what it's got into. She's still to face it on a `stop`, and is facing it in a `station`. */
	back: { x: number; y: number; thing: string | null } | null;
	/** Where the side doors are, if it has any. */
	exits: number[];
	/** What it does of its own accord, and how far each part of that has got. */
	does: Doing[];
	/** In a station: how many nests there were at the start. */
	nests: number;
	/** On a platform: which doorway she went through, counted from the left. */
	door: number | null;
	/** It was at the bottom edge. */
	below?: true;
	/** Beyond a station: which way out she took, and seconds until she can be told again that something's in the way. */
	way: Way | null; told: number;
	/** On her way up a line, to the next room: where from, where to, and how long it takes in all. */
	climbs?: { x: number; y: number; toX: number; toY: number; takes: number };
	/** On her way up the steps to a train, or down them: where she was, each spot she walks through after that, and how long it takes in all. */
	steps?: { path: [number, number][]; takes: number };
	/** At home: the arch she's walked through, by the room on the other side, and which end of it she comes in by if that's a passage. */
	arch?: { to: string; by: Way | null };
	/** Where she came into this room, if that was through an arch. Whatever follows her comes in there too, so it isn't in here yet. */
	came?: { x: number; y: number };
	/** The way she was heading when she came in through one. Until she lets go, it doesn't take her anywhere. */
	held?: Way;
	/** How long she's been pushing at the wall right beside a way through it, in seconds. */
	leaning?: number;
	/** How long she's been pushing at a way out that's grown over, in seconds. */
	pushed?: number;
	/** Seconds until the place turns, once she's picked up what was in it. */
	turning?: number;
	/** Beyond a station: the big one in here, asleep or not. */
	boss: Boss | null;
	/** When everything that stopped to save her starts again. It only stops once. */
	froze?: number;
	/** Riding past lit stations with the lights on and nothing aboard, and whether she's asked it, or a bus, to stop at the next one. */
	calm: boolean; asked: boolean;
	over: Outcome | null; ending: number;
	happened: Happened[];
	/** What she did between two steps, such as opening a door. The next step tells it. */
	since: Happened[];
	/** Buttons pressed and not yet acted on. */
	pressed: { dash: boolean; special: boolean; bait: boolean };
}

/** boarding: walked through a train's doors, and waiting to be told which train it is. */
export type Phase = 'fight' | 'boarding' | 'choose' | 'fork' | 'over';
/** Where a choice of powers came from. */
export type From = 'stop' | 'wait' | 'aboard' | 'beyond' | 'boss';
/** Where trains going one way leave from, or both ways. */
export interface Platform { id: string; ways: (0 | 1)[] }
/** Somewhere she can stand, all by id: a line, a station on it, and which of that line's platforms there. */
export interface Position { line: string; station: string; platform: string }
/** A line, for going along. track.ts says what's next on it. */
export interface Track {
	/** Its stations, by id. 1 runs toward the end of the list, as it does everywhere. */
	stations: string[];
	/** The stations along each way its trains go, in the same order. A branch has one of its own, with the stations it shares. */
	runs: string[][];
	/** How many minutes along the line each station is by train. */
	minutes: number[];
	/** The platforms at each station, and the place it belongs to. */
	platforms: Record<string, Platform[]>; places: Record<string, Here>;
}
/** Trouble on the railway: its id in content/shifts.json, and the stations it's at, by theirs. Without any, it's the whole line. `thing` is what the growth has got into there, if anybody's said, from content/things/. */
export interface Trouble { kind: string; stations: string[]; thing?: string }
export interface Run {
	version: 2;
	seed: number; ids: number;
	weapon: string;
	powers: Record<string, number>;
	/** What she had when she went in to fight for a room at home. She goes in without, and it's hers again however she comes out. */
	aside?: Record<string, number>;
	health: number; full: number;
	/** The ids of what she's bought, and of the weapons she's found, and how many times she's got up again on this trip. */
	owns: string[]; risen: number;
	/** Its id in content/shifts.json, and the trouble there is, the worst first. */
	kind: string; alerts: Trouble[];
	/** Where buses are running and trains aren't: the stations along each stretch, by id. Without any, it's the whole line. */
	buses: string[][];
	/** The lines, by id, as they were when the shift started. A saved shift still makes sense if one changes. */
	lines: Record<string, Track>;
	/** Where she is, and the station that's home, which is where how hard the rest are is counted from. */
	at: Position; home: string;
	/** The rooms at home that are hers, and every station that has one. They're all home. */
	won: string[]; homes: string[];
	/** How many minutes each station is by train from the nearest that's home, which is what makes it hard. */
	out: Record<string, number>;
	/** The ids of the stations that are lit. */
	lit: string[];
	/** What's already at home, and what she's carrying there. */
	has: string[]; carrying: string[];
	/** The pieces of home she's put up, and the ones she could put up now. */
	built: string[]; ready: string[];
	/** The tools she has, the one she's brought along, and the doors she's opened and the ends she's cleared beyond the stations. Nothing takes these away. */
	tools: string[]; tool: string | null; opened: string[];
	/** The tools she's found on this trip. */
	got?: string[];
	/** What she's taken that isn't hers till she's won the fight it started, and what she went down without winning. */
	loan?: Loan; still?: { id: string; at: string };
	/** The place off the station she's at, once she's been into it: how long she's spent there, what she's picked up, and the growth she's left behind in each room. */
	beyond: { place: string; seconds: number; taken: string[]; /** The weapon she's hung in the cabinet. */ hung?: string; rooms: Record<string, Resting[]>; away?: Record<string, Away>; /** What was lying about on the platform when she went in. */ left?: Fight['hearts']; /** What's lying about in the room whose nests kept the station dark, now that it's lit. */ hearts?: Fight['hearts']; /** She's picked up the tool that's here since she came in, so nobody's been round it since it turned. */ fresh?: boolean } | null;
	/** The train, or null on foot. `to` is the id of the last station it goes to. */
	train: { trip: string; service: string; to: string; voice: string; /** The numbers of its cars, or an empty list. */ cars: string[]; /** How full each car is, and the one she's in. */ loads: string[]; load: string; /** Which car she's in, counted from the front, and all the ones she's been in. */ at: number; been: number[]; /** It's a bus in place of one. */ bus?: true } | null;
	direction: 0 | 1;
	/** Stops made so far, and the stations reached. Each one pays once a trip, so going back and forth gets you nothing. */
	stops: number; been: string[];
	/** The stations this ride goes to, in order. It passes all but the last, which is where it stops. `hops` is how long the real train takes to each one after that, in seconds. */
	going: string[]; hops: number[];
	killed: number;
	phase: Phase;
	/** Powers to choose from, and how many more choices come after this one. */
	offers: string[]; more: number; from: From | null;
	/** A lit station she's been past that's still waiting for another to make a pair. A pair is worth a power. */
	odd: number;
	/** How many of the things left on a bus she's had for getting off one early. They come out of the next that takes her all the way. */
	early?: number;
	/** Rewards already given for holding the platform. */
	paid: number;
	/** The ids of the stations lit on this trip, and what's in your pockets. */
	cleared: string[]; found: Found[];
	/** How many waits she can still skip. */
	skips: number;
	/** How it ended: got home, or went down. */
	end: 'home' | 'down' | 'gave-up' | null;
	log: Log;
	fight: Fight | null;
}

/** A trip that's stopped for the night, at a lit station. It's all there is to know to go on from there. */
export type Camp = Pick<Run, 'version' | 'seed' | 'ids' | 'weapon' | 'powers' | 'health' | 'full' | 'at' | 'home' | 'been' | 'cleared' | 'stops' | 'killed' | 'paid' | 'found' | 'carrying' | 'skips' | 'log'> & Partial<Pick<Run, 'odd' | 'risen' | 'early' | 'got'>> & { /** What she's already picked up beyond this station, what she's hung in the cabinet there, and how many powers she still has to pick for clearing it. */ taken?: string[]; hung?: string; owed?: number };

/** What a shift leaves behind for balancing. See report.ts. */
export interface Log {
	/** Health lost to each kind of growth, thing, wire or short. One with a twist is counted as `kind/twist`. */
	hurtBy: Record<string, number>;
	/** Growth finished off by the surroundings and not by you. */
	byPlace: number;
	specials: number; baits: number;
	/** Waits skipped. */
	skipped: number;
	/** The stations that were lit already, where she sorted out trouble on the railway. */
	fixed: string[];
	/** Lit stations gone past without stopping, sitting down or not. */
	passed: number;
	/** How full the first train was, or null if there wasn't one. */
	load: string | null;
	/** `stop` is how many stops had been made. */
	choices: { stop: number; from: From; offered: string[]; took: string }[];
	/** `at` is the station, or the one nearer the start of the list when it's between two. `less` is how much of the growth she'd kept out of it at the switchboard. */
	rooms: { room: string; at: string; seconds: number; lost: number; less?: number }[];
}

export interface Input {
	/** The stick, from -1 to 1 each way. */
	x: number; y: number;
	dash?: boolean; special?: boolean; bait?: boolean;
	/** She's holding down the button for what's in reach. */
	holds?: boolean;
	/** On a platform: how many doorways along the top, from the left, have a car standing at them with its doors open. */
	doors?: number;
	/** The same along the bottom. */
	below?: number;
	/** On a platform: nothing is due that way for a while, so you can walk off that end into the tunnel. `up` is toward the end of the list of stations. */
	tunnels?: { down: boolean; up: boolean; /** The next station the way she's picked, if the line forks here. */ to?: string };
	/** Beyond a station: a train is going over her head this moment. */
	overhead?: boolean;
	/** On a platform: nothing runs until morning. There's no holding out for a train, so nothing comes. */
	closed?: boolean;
	/** Stairs that don't take her until she's said that's where she's going, by the room they go to. */
	asks?: string;
	/** The rooms there's no walking through to yet, because what they look like isn't here. */
	unseen?: readonly string[];
}

/** A way through the back or front wall: its middle, how far the wall lets her go beside it, and whether it's the back one. */
export interface Opening { x: number; y: number; up: boolean }
/** Everything a rule needs: the content, the shift, and the fight going on. */
export interface Sim { content: FightContent; run: Run; fight: Fight }
export interface Hit {
	touch?: Touch;
	pushX?: number; pushY?: number;
	/** It came from another hit, so it doesn't jump again. */
	second?: boolean;
	/** The place did it and not you, so your powers don't add to it. */
	place?: boolean;
	/** It was standing in live water, which is all wet already. */
	current?: true;
	/** Where it came from, if something could be in the way. */
	from?: { x: number; y: number };
}
