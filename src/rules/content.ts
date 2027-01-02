// What the files in content/ look like, as far as the fight is concerned. Weapons, powers, enemies and places are built from the
// parts below. A new idea adds a part here, and from then on any file can use it.

import type { Part } from './parts.ts';

/** How a hit lands, which decides what it does to the place it lands in. Surroundings has the table. */
export type Touch = 'shock' | 'strike';

export type WeaponPart =
	/** Fires at the nearest growth. Speeds up by `settling` seconds a shot as you stay put. */
	| { do: 'shoot'; damage: number; range: number; every: number; settling: number }
	/** Fires off everything you've loaded, as many shots as you're charged for. */
	| { do: 'volley'; shots: number; damage: number; range: number; every: number; spread: number }
	/** Fires in every direction. Each shot carries on through this many growths. */
	| { do: 'around'; shots: number; damage: number; through: number }
	/** Shocks the nearest growth. */
	| { do: 'zap'; damage: number; range: number; every: number }
	/** Lays a trail where you walk, for `set-off` to use. While you walk, spit burns up if it comes within `burns` of it. */
	| { do: 'trail'; length: number; gap: number; burns?: number }
	/** Sets the trail off, harder the more you're charged. */
	| { do: 'set-off'; damage: number; charged: number; reach: number }
	/** Jumps from growth to growth, stunning each. */
	| { do: 'chain'; damage: number; hits: number; first: number; next: number; stun: number }
	/** Water, at the nearest growth and everything else in line with it. Moving builds the pressure, and a full charge of that lasts this many seconds. Nothing's used up while there's nothing to spray, and what's left when she moves off is still there when she stops. */
	| { do: 'jet'; damage: number; range: number; lasts: number } & Water
	/** All that comes out once the pressure's gone. */
	| { do: 'dribble'; damage: number; range: number; every: number }
	/** Water in every direction at once. */
	| { do: 'burst'; damage: number; reach: number } & Water
	/** Something heavy comes down on the floor, `ahead` of her the way she was going, harder the more she's charged. What's right under it, within `head`, gets all of that, and whatever else is within `reach` gets `rest` of it and is thrown back and stunned. If there was something right under it, her next dash comes back `quick`er, by that share of what's left to wait. */
	| { do: 'slam'; damage: number; charged: number; ahead: number; head: number; reach: number; rest: number; force: number; stun: number; quick?: number }
	/** A short swing at whatever's nearest, if it's close enough. One that lands `winds` her up by that much of a full charge. */
	| { do: 'swing'; damage: number; range: number; every: number; winds: number };
/** What water does to growth it lands on: how fast it's pushed, how much it's hurt by whatever that sends it into, and how many seconds it's soaked for. Shocks hurt it more until it's dry. */
export interface Water { force: number; slams: number; soaks: number }

/** When each part can be used. `stop` is letting go of everything you stored by moving. With `lands` it's something heavy: it's let go of a moment after she stops, or where a dash ends, and that's harder. */
export const SLOTS = {
	moving: ['trail'],
	standing: ['shoot', 'zap', 'dribble', 'swing'],
	stop: ['volley', 'around', 'set-off', 'chain', 'jet'],
	lands: ['slam'],
	special: ['around', 'chain', 'burst', 'slam']
} as const satisfies Record<string, WeaponPart['do'][]>;
type PartIn<S extends keyof typeof SLOTS> = Extract<WeaponPart, { do: (typeof SLOTS)[S][number] }>;

export interface Weapon {
	name: string;
	text: string;
	moving?: PartIn<'moving'>[];
	standing?: PartIn<'standing'>[];
	/** One of these two. */
	stop?: PartIn<'stop'>[];
	lands?: PartIn<'lands'>[];
	special: { name: string; wait: number; parts: PartIn<'special'>[] };
	/** Powers nobody's offered while she has it, because they'd do nothing for it. If it does what one of them gives already, whatever needs that one can still come up. */
	without?: string[];
	/** What it costs at the workbench, in cents. Without this or `from` it's hers from the start. */
	price?: Price;
	/** The id of the station it's at. It's nobody's to buy: she has to find it. */
	from?: string;
	/** It used to be free, so a save from before anything was sold already has it. */
	wasFree?: boolean;
	/** Retired. It's kept for old saves and reports, and never turns up again, but for on the bench of anyone who paid for it. */
	hidden?: boolean;
}

/** Money, or a number of tickets from this zone or farther out. */
export type Price = { cents: number; tickets?: undefined; zone?: undefined } | { tickets: number; zone: string; cents?: undefined };

/** What powers and upgrades can change. A file says how much of each it gives, and a power gives it again each time it's taken. */
export const GIFTS = {
	jumps: 'how many more growths a hit jumps to',
	charging: 'how much faster moving charges you',
	dashShock: 'damage from dashing past',
	shove: 'pushes growth back on release, further each time',
	health: 'more health',
	specialSooner: 'how much sooner the weapon\'s own button is ready',
	rust: 'damage a second for three seconds after a hit',
	slam: 'more damage to growth the brakes throw into something',
	brakeHit: 'damage to all growth when the train brakes',
	release: 'how much harder a release hits',
	shots: 'more shots in a release',
	trail: 'a longer trail',
	shoveShock: 'damage from a shove',
	rustBurst: 'damage around a corroded growth when it dies',
	boots: 'live water charges you up and can\'t hurt you',
	dashes: 'more dashes before you have to wait',
	dashCharge: 'how much more a dash charges you',
	rises: 'how many times a trip you get up again',
	mends: 'health back when you light a station',
	offers: 'more powers to pick from',
	pierce: 'how much of its hit a loaded shot keeps as it goes on through one growth to the next',
	baitSooner: 'how much sooner the bait is ready',
	swats: 'how near a shot has to come to knock spit out of the air',
	snags: 'how long growth that steps on the trail is stunned, in seconds',
	again: 'how much of its hit the trail has when it goes off a second time',
	locks: 'locks a door or a nest, one at a time',
	hooks: 'a dash swings across gaps, pulls down whatever hangs from the rail and makes whatever steals drop it',
	pries: 'a dash pulls the door off whatever\'s holding one',
	wall: 'damage to growth shoved into a wall',
	dashBack: 'how many growths a dash has to go through to be ready again',
	dashRust: 'more damage from dashing past corroded growth',
	fuse: 'how much harder bait goes off when you dash through it',
	anger: 'how much harder you hit for a while after something hurts you',
	freeze: 'how long growth stops when you\'re down to your last cell, in seconds',
	dodge: 'dashing through an attack charges you up',
	settle: 'how much harder you hit for each second you\'ve stood still',
	spare: 'a cell readies your other two buttons',
	transfer: 'how much harder the first release after your weapon\'s own button hits',
	pours: 'how much longer the pressure lasts',
	handle: 'how much farther something heavy lands from her, and half as much wider',
	second: 'something heavy that hits comes down again, for this much of it',
	quake: 'how long growth all round where something heavy lands is stunned, in seconds'
} as const;
export type Gift = keyof typeof GIFTS;

/** Something that opens the way, and is hers for good. Every one she has counts at a barrier. The one she brings along also helps in a fight. */
export interface Tool {
	name: string;
	text: string;
	gives: Partial<Record<Gift, number>>;
	/** What it looks like lying there, from things/. */
	thing?: string;
	/** The id of the station it's at: somewhere below, or on the platform while there's nothing below. Without one, there's no way to get it yet. */
	from?: string;
	/** What's still there once it's hers, from things/. */
	leaves?: string;
	/** Retired. Whoever has it keeps it. */
	hidden?: boolean;
}

export interface Power {
	name: string;
	voice: string;
	text: string;
	/** What it says from the second on, for each one she can take: what they come to together. */
	again?: string[];
	max: number;
	gives: Partial<Record<Gift, number>>;
	/** Only offered once you have all of these. */
	needs?: string[];
	/** No use on foot. */
	riding?: boolean;
	/** Retired. It's kept for old saves and reports, and never turns up again. */
	hidden?: boolean;
}

/** Something to buy at home, for good. Money buys things for a weapon, at the workbench, and tickets buy things for her, at the fare machine. */
export interface Upgrade {
	name: string;
	text: string;
	price: Price;
	/** The weapon it's for. It's only sold to someone who has that, and only counts while she's carrying it. */
	weapon?: string;
	gives: Partial<Record<Gift, number>>;
	/** Retired. It's not for sale, and whoever has it keeps it. */
	hidden?: boolean;
}

export type Behavior =
	/** Comes straight for you, weaving. */
	| { do: 'chase'; speed: number; perMinute: number; weave: number }
	/** Creeps up, winds up, then rushes. Can leave something behind it, and can shock the place it rushes from. */
	| { do: 'lunge'; speed: number; range: number; windup: number; rush: number; lasts: number; rest: number; leaves?: string; shocks?: boolean }
	/** Keeps its distance and spits. Fans its shots at someone who has stood still for a while. */
	| { do: 'spit'; near: number; far: number; speed: number; strafe: number; windup: number; every: number; spitSpeed: number; fan: number; fanAfter: number }
	/** Stays put, brings up more growth, and throws out rings. */
	| { do: 'breed'; every: number; crowd: number; ring: number; ringEvery: number; ringRange: number; spitSpeed: number }
	/** The first in a line walks where she walked, and each of the rest follows the one in front, `gap` behind it. */
	| { do: 'follow'; speed: number; perMinute: number; gap: number }
	/** Takes health off the floor, then thrown bait, then her charge, and runs for a door with it. After `patience` seconds with nothing to take, it goes. */
	| { do: 'steal'; speed: number; flees: number; windup: number; reach: number; rest: number; patience: number }
	/** Walks up and hits whatever is in front of it. */
	| { do: 'bash'; speed: number; perMinute: number; range: number; windup: number; reach: number; rest: number }
	/** Runs a cord, up to `cord` long, to other growth, and gives it `mends` health a second until she dashes through it. It takes `again` seconds to plug in again. With nobody to feed, it swings the plug at her. */
	| { do: 'mend'; speed: number; cord: number; mends: number; again: number; range: number; windup: number; rest: number }
	/** Hangs out of reach. Once she's been still for `still` seconds it drops something on her, comes down for it, stays `down` seconds and climbs back. After `patience` seconds it drops it anyway. */
	| { do: 'hang'; speed: number; still: number; windup: number; reach: number; damage: number; climbs: number; down: number; rest: number; patience: number }
	/** The big one at the end of a place, named in the place's file, or holding a room, named in the room's. It takes `wakes` seconds to get up, and `says` is what the voice has to say about it by then. When a train goes over it reaches up for the current for `feeds` seconds and does nothing else. */
	| { do: 'boss'; wakes: number; feeds?: number; says?: string; stages: Stage[]; inside?: Inside; leaves?: Leaves; powered?: Powered; rides?: Rides; roosts?: Roosts; /** A part of its room has it on its feet and sees to everything it does. Its stages only say how much health each starts at. */ afoot?: Afoot };

/** One thing a boss on its feet does in a turn: how many seconds in, and how long she's warned. `ahead` is for where she's going to be by then, and with `drags` the bag's pulled back to it along the floor. A turn goes on from when a run's over. */
export type Swing =
	| { do: 'slam'; at: number; warns: number; reach: number; ahead?: number; drags?: boolean }
	| { do: 'slap'; at: number; warns: number; reach: number; ahead?: number }
	| { do: 'whirl'; at: number; warns: number; lasts: number }
	| { do: 'run'; at: number; warns: number };
/** How one on its feet goes about things at each price. */
export interface Markdown {
	/** How much of its health is left when it starts, out of 1. Without this it starts when the next of its stages does. */
	from?: number;
	/** How fast it walks, how long it waits between turns, and how near it comes to her. */
	pace: number; rest: number; keeps: number;
	/** Half the width and half the depth of what she can't walk into, and of what a polisher gets it by, which is as far as the coat looks to go. */
	body: [wide: number, deep: number]; feet: [wide: number, deep: number];
	/** How long it's down in a heap. */
	heap: number;
	/** What it does, one turn after another and then round again, and what it does on its way up. */
	turns: Swing[][]; rises: Swing[];
}
/** One on its feet, in one long coat. */
export interface Afoot {
	prices: Markdown[];
	/** How much of a price a fall takes off, one where it only trips over its coat, and a polisher going into the heap. None of them finishes a price: a fall always leaves the first of `leaves` for her to do, and anything else the second. From the third fall on it's the last of them. */
	worth: { falls: number; trips: number; bumps: number; leaves: [falls: number, others: number, later: number] };
	/** How many times over the heap's hurt, and how long it's dizzy after going round and round. */
	hurts: number; dizzy: number;
	/** The last of them pulls its coat from under her once she's been on it for `minds` seconds, and not again for `again`. She's warned for `warns`, and it's down for `trips` if there was nobody on it. */
	pulls: { minds: number; again: number; warns: number; trips: number };
}

/** What a boss is inside of, when it isn't rooted: a train standing at the platform, say. Its eyes go from window to window, and it can only be hit while it leans out of a door. Its room's `lair` is the middle of it, and how far out onto the floor it leans. */
export interface Inside {
	/** The numbers of the train's cars, front to back. */
	cars: string[];
	/** Where its doors are along the room, from the left. It leans out of the ones that are in the room, and reaches out of the rest as well. */
	doors: number[];
	/** Where its windows are, which one it's at to begin with, counted from 0, and how many seconds it takes to get to the next. */
	panes: number[]; waits: number; paces: number;
	/** How near she can come before it wakes. Before that it's already moved along a window to see her. */
	near: number;
}
/** What a boss is at the front of, when she's riding on the back: a train going round its yard. Its front is the right end of the room, and it's shut in the cab until the brakes throw something heavy into the doors. */
export interface Rides {
	/** How many pixels it goes in a second. */
	pace: number;
	/** What rolls up and down the deck, from things/, and how far down the deck each of its lanes is. */
	drum: string; lanes: number[];
	/** How long its front stays open once the drum's hit it, in seconds, and what that does to it. Growth that's thrown into it does `thrown`, and gets it open for less. */
	opens: number; hit: number; thrown: number;
	/** How far the train still rolls once it's dead, in seconds at full speed, and what the voice says when it stops. */
	stops: number; says: string;
}
/** What happens once one that was inside something is dead, each so many seconds after: the lights come on, a chime goes and the voice `says` something, the doors shut, and it goes. By `gone` it's out of sight, and the room's hers. */
export interface Leaves { lights: number; chime: number; says: string; shuts: number; goes: number; gone: number }

/** What feeds a boss that's behind mirrors: the rides round its room. They open once every one that's running has been stopped, and that's the only time it can be hit. */
export interface Powered {
	/** Where each ride's switch is in the room, how near she has to stand and for how many seconds, how many the ride then stays off for, and how many the mirrors are open. */
	switches: Record<string, [x: number, y: number]>; near: number; needs: number; stays: number; opens: number;
	/** How near she can come before it wakes. */
	wakes: number;
	/** What a ride sounds like when it starts and when it's stopped, and the mirrors when they open and shut, from content/sounds/. */
	sounds?: { starts?: string; stops?: string; opens?: string; shuts?: string };
}

/** For one that lives up in a roof that `glazes`. It hangs under a bay of it, takes `tires` turns there and goes to another. Only the glass over it brings it down, and that's when it can be hit. */
export interface Roosts {
	/** What the glass does to it, for how many seconds it's then down, and how many it takes to get to another bay. */
	hit: number; downs: number; climbs: number;
	/** How near she can come before it wakes. If there's a tool in there with it, taking that wakes it, and nothing else does. */
	near: number;
}

/** How a boss fights once its health is down to `from`, out of 1. It never takes the same turn twice running. */
export interface Stage {
	from: number;
	turns: Attack[][];
	/** In place of those, for one that's fed by rides: the ones that are running, what each does, how many seconds in it starts and how many from one turn to the next. */
	runs?: { ride: string; first: number; every: number; turns: Attack[][] }[];
	/** Seconds between two turns. After every `tires` of them it slumps instead, for longer. */
	rest: number; tires: number; slumps: number;
	/** As it starts: how dark the room gets, how many cells fall out of it, and what the voice has to say. */
	dark?: number; drops?: number; says?: string;
	/** How many powers she picks before it goes on. */
	picks?: number;
	/** How far what it's inside of rocks, in pixels. */
	rocks?: number;
	/** For one that `roosts`: the rest of the roof comes in, and it stays down from here on. That's its last, and it goes on to it sooner if there's no glass left. */
	falls?: boolean;
}
/** Part of a boss's turn. `at` is how many seconds into the turn it starts, and `warns` how long she then has to get out of the way. */
export type Attack =
	/** An arm comes down where she is, or on her bait. With `ahead` it's where she'd be in that many seconds, so she has to stop or turn round. With `on` it goes for a place and not for her: this far along from the boss, toward the far end of the room, and this far down the floor. Any water it lands in goes live. With `drops`, what lands is growth of that kind, and it stays, as long as there's no more than `most` about already. */
	| { do: 'strike'; at: number; warns: number; reach: number; ahead?: number; on?: [along: number, down: number]; drops?: string; most?: number }
	/** Current runs along the floor from one end to the other, in a band as deep as this and level with her. It comes from the end she's farther from, or with `back` from the other one. With `down` its middle is that far down the floor, wherever she is. Water it crosses goes live. With `returns` it comes back the way it went, this many seconds after it's gone. With `long` there's this much of it behind the front, and that hits as well. `harms` is what it does to growth. */
	| { do: 'sweep'; at: number; warns: number; deep: number; speed: number; back?: boolean; down?: number; returns?: number; long?: number; harms?: number }
	/** The dry floor catches fire and burns for this long, so water's the only place to be. The `first` in a fight can have a longer warning. That one's on its own, whatever else is in its turn. */
	| { do: 'fire'; at: number; warns: number; burns: number; first?: number }
	/** All the water goes live. */
	| { do: 'surge'; at: number; warns: number }
	/** For one that `roosts`: it shakes the roof, and bits of glass come down from every bay that has any. */
	| { do: 'shakes'; at: number; warns: number }
	/** This many patches of floor go live, the first of them under her. */
	| { do: 'shorts'; at: number; many: number }
	/** For one that's inside something. A chime goes, and `warns` seconds later the door it's by opens and it leans out for this long. With `wide` it comes out of every door in the room at once, and she can get at whatever part of it is nearest, this far to each side of the middle. */
	| { do: 'lean'; at: number; warns: number; lasts: number; wide?: number }
	/** For one that's inside something. These climb out of a door it isn't using, one after another, as long as there's this much or less about already. The first of them has a cell. */
	| { do: 'pour'; at: number; kinds: string[]; most: number }
	/** For one with a train of its own. The brake lamps come on, and `warns` seconds later it stops dead for `holds` seconds. Everything that isn't holding on goes forward into its front: the drum along its lane, growth, and her unless she's standing still. */
	| { do: 'brakes'; at: number; warns: number; holds: number; /** How far along the deck it throws someone who's moving, in pixels. */ throws: number }
	/** For one with a train of its own. It goes over a switch, and everything slides to one side. A signal says which. */
	| { do: 'swerves'; at: number; warns: number }
	/** For one with a train of its own. Parked cars go by along the edge she's nearer to, and the growth on them reaches this far in. A row of them takes `lasts` seconds to go by any one spot. */
	| { do: 'crowds'; at: number; warns: number; lasts: number; deep: number }
	/** For one with a train of its own. These jump on, as long as there's this much or less about already. The first of them has a cell. */
	| { do: 'boards'; at: number; kinds: string[]; most: number };

/** How common it is somewhere, out of all the growth found there, once every condition holds. `minutes` is how far from home it starts, and `perMinute` how much commoner it gets with each one. */
export interface Found { share: number; perMinute?: number; minutes?: number; orRide?: number; wait?: number }

export interface Enemy {
	/** What's over its health, for a boss. The rest are never named. */
	name?: string;
	/** The tune that's played for it, for a boss with one of its own. */
	tune?: string;
	/** What a boss adds to what its place pays: powers, and things she always finds. `worth` is cents, or a place in the list of zones. */
	pays?: { powers: number; also: { find: string; worth: number }[] };
	health: number;
	size: number;
	/** The chance of leaving health behind. */
	drops: number;
	/** Current in the water doesn't hurt it. */
	swims?: boolean;
	/** It's on rubber tires, so this is the share it feels of a shock, or of any current. */
	rubber?: number;
	/** Can't be pushed or thrown. */
	rooted?: boolean;
	/** Bumping into it does nothing. */
	harmless?: boolean;
	/** Its health is the same however far from home it is. */
	steady?: boolean;
	/** How many come up together, one after the other. */
	comes?: number;
	/** How much of a place each one takes up in a crowd, out of 1. */
	counts?: number;
	/** The most there can be at once. */
	most?: number;
	/** What a room has to have: a door to leave by, or a rail to hang from. */
	needs?: 'door' | 'rail';
	/** It never has a twist. */
	plain?: boolean;
	/** There's no door on it for her padlock. */
	doorless?: boolean;
	/** It's up over the wall, where only a part of the room puts it, and it's that part that draws it and shows how much it can take. */
	overhead?: boolean;
	/** How close to its middle a shot gets before it lands, for one that's drawn a good way behind where it stands. Otherwise that's its size. It's hit either way. */
	skin?: number;
	/** Nothing gets through from in front of it, except while it's hitting or it's been knocked silly. It takes `turns` seconds to turn round. */
	guard?: { turns: number };
	/** It stands in a doorway that's open, and it stays open until that's dealt with. */
	holds?: boolean;
	behavior: Behavior;
	found: Partial<Record<RoomKind, Found[]>>;
	/** Retired, or a boss that isn't in the game yet, which only the test page wakes. It's kept for old saves and reports, and never turns up. */
	hidden?: boolean;
}

export type TwistPart =
	/** Leaves something on the floor behind it, every so many seconds. */
	| { do: 'leave'; leaves: string; size: number; lasts: number; every: number }
	/** Where it dies, the floor goes live for a moment, with a warning first. */
	| { do: 'short' }
	/** There are two in there. When it dies the other climbs out, with this much of its health. */
	| { do: 'let-out'; health: number };
/** One small change to some of the growth. It's drawn sticking out of what they wear, so it can be seen before it matters. */
export interface Twist {
	does: TwistPart[];
	/** Only when her car is this full. */
	loads?: string[];
	/** Retired. It's kept for old reports, and never turns up again. */
	hidden?: boolean;
}

export type Breaking =
	/** Flies apart, striking growth nearby. */
	| { do: 'splinter'; damage: number; reach: number }
	/** Lets a live wire down, which swings across the floor. */
	| { do: 'drop-wire'; lasts: number; swing: number; damage: number }
	/** Leaves something on the floor, such as the water that was in it. With `shorts`, whatever kept it going is still plugged in, so that goes live once, this many seconds after. `fish` is how many are swimming round in it, and nothing hurts them. */
	| { do: 'spill'; leaves: string; size: number; shorts?: number; fish?: number }
	/** The same, from something in the wall. It ends up along the middle of the floor, in this `many` side by side, and knocks down all the growth on the way there: anything within `reach` to each side. */
	| { do: 'gushes'; leaves: string; size: number; many: number; reach: number; damage: number; stun: number; shorts?: number; fish?: number }
	/** There's a battery in it. Growth this near goes for that instead of her for as long as it `lasts`, and whatever gets there comes away with this much more health and this much faster. */
	| { do: 'draws'; lasts: number; reach: number; health: number; speed: number }
	/** There's growth in it. Without a kind, it's whatever's about. */
	| { do: 'lets-out'; enemy?: string }
	/** There's a cell in it. */
	| { do: 'heals' }
	/** What it was made of goes rolling off, half of it each way. `says` is what's announced. */
	| { do: 'scatter'; leaves: string; many: number; says?: string };

/** Something in a room. What it does in a fight follows from these properties and nothing else. */
export interface Thing {
	size: number;
	/** Nobody can walk through it. */
	solid?: boolean;
	/** Stairs she takes. On a platform, walking into the way in is taking them. In a room, the button for them is offered all the way across the open end. */
	stairs?: boolean;
	/** Something to read that only turns up with the lights. Anything else there is to read has been there all along. */
	waits?: boolean;
	/** A dash goes over it, and so does anything that's thrown. It has to have a `box`. */
	over?: boolean;
	/** What it stops in the air. */
	stops?: ('shots' | 'spit')[];
	/** Carries current, and slows you down. */
	wet?: boolean;
	/** For water: there's current in it for good. It goes through as soon as anybody's in it, and this often when nobody is, in seconds. */
	live?: number;
	/** High enough to hide in, and nobody's kept out of it. What's asleep in there can't be seen, or aimed at. */
	hides?: boolean;
	/** It's part of the growth in the end of a place, and goes when the nests there do. In a way out, she has to push through it. */
	grows?: boolean;
	/** Dashing into it opens it, the same as breaking it. */
	opens?: boolean;
	/** Breaks after taking this much. Without it, it can't be broken. */
	health?: number;
	hurtBy?: Touch[];
	/** It's glass, so its health is how many hits it takes, however hard they are. Something thrown into it goes straight through. */
	glass?: boolean;
	/** What it sounds like when that's cracked it, and when it breaks, from content/sounds/. */
	sounds?: { cracks?: string; breaks?: string };
	/** Broken, it stays that way for as long as she's down there. What it left on the floor stays as well. */
	stays?: boolean;
	/** How much each braking takes off its health. */
	loosens?: number;
	/** Goes rolling off when the train brakes, and hits what's in its way. */
	rolls?: { speed: number; damage: number };
	breaks?: Breaking[];
	/** It's lit. Anything that lands on it or this `near` it sets it off, and growth within `reach` can't move for `stun` seconds. Then it's dark until it's had `rests` seconds. */
	flashes?: { near: number; reach: number; stun: number; rests: number };
	/** Growth that gets to it while it's lit feeds from it for this long, and comes away with this much more health and this much faster. Then it's as dark as if it had gone off. `says` is what the train has to say about it. */
	feeds?: { takes: number; health: number; speed: number; says: string };
}

/** A rectangle of floor: its left, top, right and bottom edges, in the room. */
export type Box = [left: number, top: number, right: number, bottom: number];
/** At home: only there once she's put this piece up, or only until she has, or any one of these. They're the ids of `builds`, of the passages that lead from here, which count from when they're open, and of what there is to bring home, in keeps/. */
export interface Standing { up?: string; until?: string | string[] }
/** A piece of home, for her to put up. She pays for it, or it's free once she's done something. */
export interface Build {
	/** What the save calls it. It belongs to home and not to the station, so it never changes. */
	id: string;
	name: string;
	/** In fare cards. */
	price?: Price;
	/** For one that's free: any of these will do, and each is the least of everything it names. */
	needs?: { cents?: number; tickets?: number; read?: number; tools?: number }[];
	/** What's said of it until then. */
	wants?: string;
	/** What the button says, if it isn't "Build". */
	button?: string;
	/** It's marked out once this many others are up. One that's free is marked out as soon as she can have it, whatever this says. */
	after?: number;
	/** Where she stands to put it up, and how near is near enough. */
	x: number; y: number; reach: number;
	/** What's chalked on the floor, from things/, and where. Standing anywhere on `floor`, which goes all round it, says what's going there and what it takes. One that's been there all along needs no chalk. */
	chalk?: { thing: string; x: number; y: number; floor: Box };
}
/** Where a thing goes. A `role`, such as "panel", is filled by whatever the line says its places are made of, or left out. "keep" is what there is to bring home from there, in keeps/, until she has it. "tool" is the tool that's found there, in its case, and the empty case once she has it. */
export type Spot = { x: number; y: number; size?: number; /** A wall: the floor it takes up, if it's solid and isn't round. */ box?: Box; /** It covers the whole floor from here to here, as deep water does. */ fills?: [number, number]; /** Only there once she's brought this home, from keeps/. */ has?: string } & Standing & ({ thing: string; role?: undefined } | { role: string; thing?: undefined });

/** `home` is the platform you set off from with its lights on, and `stop` is any other platform with its lights on. Nothing grows in either, or in a `passage`, which goes from one of home's platforms to another. `beyond` is one of the rooms of a place off a station, such as under it. A `bus` is what runs in place of the trains, up on the street. */
export type RoomKind = 'car' | 'platform' | 'tunnel' | 'station' | 'home' | 'passage' | 'stop' | 'beyond' | 'bus';
/** Something to do, and where to stand to do it. `down` and `up` are the way to a place off this station and back, `lamps` is the board of a lamp for each station, `bus` is the way up to the street while there's a bus there, `open` is any door that isn't yet, `lock` is something the key would lock, `press` is anything the room does that she can have a hand in, `board` and `alight` are on and off a train that's going round, `unbar` is the door with what she hasn't seen to behind it, and `swap` is a cabinet with a weapon in it. `reach` is how near is near enough, and with `across` it's as near to anywhere this far to the left or right of it, for some stairs that are wider than a door. */
export interface Use { does: 'map' | 'weapons' | 'machine' | 'lights' | 'camp' | 'read' | 'books' | 'lamps' | 'take' | 'tool' | 'down' | 'up' | 'open' | 'build' | 'fix' | 'bus' | 'lock' | 'unbar' | 'press' | 'board' | 'alight' | 'swap'; x: number; y: number; reach: number; across?: number; /** For `bus`, what shows the way, from things/, and where it stands. It's only there while the bus is. With no box, it's past the end of the room. */ way?: { thing: string; x: number; y: number; box?: Box; /** What hangs beside it, which comes and goes with it. */ sign?: { thing: string; x: number; y: number; box: Box } }; /** For `build`, which piece. */ build?: string; /** For `open` at home, which passage. */ passage?: string; /** For `bus`, if some stairs at home go up to it as well as to a room of their own: that room. There's no button for it, because walking onto them asks her which. */ shares?: string; /** For `board` and `alight`, the steps to the train: each spot she walks through from the foot of them. */ steps?: [number, number][] }
export interface Room {
	kind: RoomKind;
	name?: string;
	/** The one station it's for, by its id. Every other station gets one of those that don't say. For a room at home, it's where that is if it isn't at home's own station. */
	at?: string;
	/** At a station that's on two lines: the one whose platform it is. The other's is like any that doesn't have a room of its own. At home: the line whose trains stop in it. A new game starts in the one for home's own line, and the rest are hers once she's been through a passage and taken them back. */
	line?: string;
	/**
	 * In a passage: which of its ways goes to which room at home, and where in that room she walks in, at the foot of the arch. See home.ts. A stair along that room's back wall is walked onto from beside
	 * it, so it says which `way` she's heading, and x is the edge of it. `at` is where in here that comes out, where that isn't the very end of it, and `takes` is how long she's seen on the steps on her way in, in seconds.
	 * One that only goes to one room is a room off that one, to be in and not to go through.
	 */
	leads?: Partial<Record<Way, { room: string; x: number; y: number; way?: 'left' | 'right'; at?: { x: number; y: number }; takes?: number }>>;
	/** In a passage: the tools that open its gate, all of them. Once it's open it stays open. Without this or `open`, nothing in the game opens it yet. */
	needs?: string[];
	/** In a passage: there's no gate, so it's open from the first night the room it's off is hers. */
	open?: boolean;
	width: number;
	top: number;
	bottom: number;
	things: Spot[];
	/** Its walls run right up to the track along the top, so the only way to that edge is at the doors. That's only for home, where she built the place around them. Anywhere else, nothing solid stands beside the tracks. */
	toTheTracks?: boolean;
	/** What it was like before the lights came on. At home a new game starts there. On a platform it's where she gets off if the nests are in a room of their own, off it. */
	before?: string;
	/** It's only part of the room it turns into, and this is how far along that its left end is. Growth has the rest closed off until the lights come on. */
	part?: number;
	/** In one that's only `part` of a room: the foot of the way in and out, which is walked through like an arch, because the stairs it'll be once she's won are shut off. */
	by?: { x: number; y: number };
	/** At home: what's said when she's got it back, if that isn't only that the station's running. */
	says?: string;
	/** Where she comes in, if it isn't by the left end, or in the middle of a platform. */
	start?: { x: number; y: number };
	/** Where she wakes, if she camped here. At home, it's by her tent, for when she's gone down in the next room. */
	wakes?: { x: number; y: number };
	/** Where something at home that won't stay put might be. It's in one of these each time she's there, out of the ones where she has everything it needs. One with no thing is for the drawings to show. */
	roams?: ({ has: string[]; thing?: string; x?: number; y?: number } & Standing)[];
	dark?: number;
	darkOpen?: number;
	/** Patches of floor turn live. */
	shorts?: boolean;
	/** What it does of its own accord, part by part. See parts.ts. */
	does?: Part[];
	/** For a car: what's different in here about what the line does to it, by the part that does it, such as what's said at its doors. */
	changes?: Partial<Record<Part['do'], object>>;
	/** Growth that's more common in this one, and what's never found here. */
	joins?: ({ enemy: string } & Found)[]; without?: string[];
	/** The growth to burn out in a station. There's one for each number in `from` that you're at least that many minutes from home, and they get tougher with each minute. */
	nests?: { enemy: string; from: number[]; perMinute: number; /** How near she has to be before one does anything, so she can take them one at a time. */ near?: number; /** Seconds between what comes out of one, if it isn't the usual. */ every?: number; /** How many there can be about before nothing more comes out, if it isn't the usual. */ most?: number; /** Nothing comes out of one here. */ still?: boolean; /** Where they are, if they aren't just spread along the room. */ at?: { x: number; y: number }[]; /** Where the first one is instead, if the way down is where it would be. */ or?: { x: number; y: number } };
	/** Where a train's doors line up with a platform. There's a track along each edge: trains toward the start of the line come to the top, and the rest to the bottom. */
	doors?: number[];
	/** On a bus: how full it always is, by a train's load, and how long it takes next to a train, within reason. */
	load?: string; takes?: { times: number; least: number; most: number };
	/** On a bus: what's said when she pulls the cord. */
	cord?: string;
	/** There's a rail along the ceiling, and it holds. */
	rail?: boolean;
	/** What there is to do in a home. */
	uses?: (Use & Standing)[];
	/** At home: what there is to put up, in the order she'd think of it. */
	builds?: Build[];
	/** The folder in art/places that its drawings are in, for a room that isn't drawn by its station. For one beyond a station it's also which places it can be part of, and `fits` is which part. She comes in at an `in`, a `dry` is this side of the water and an `on` is past it, and an `end` is what she came for. */
	theme?: string; fits?: 'in' | 'dry' | 'on' | 'end';
	/** Where there's room for a doorway in its back wall, and for steps at the front. There can always be a way out at either end. */
	back?: number; front?: number;
	/** How far down the ways out at either end are, where that isn't the middle of the floor. At home, something else has the rest of that end. */
	sides?: { left?: number; right?: number };
	/** What's holding a room at home until she takes it back, from content/enemies. It wakes once the nests are gone, and the lights come on when it's dead. It's rooted at the `lair`. */
	boss?: string;
	/** Where a boss is rooted: the one the room names, or in an `end`, the one its place's own file does, if any. */
	lair?: { x: number; y: number };
	/** Who's always asleep in it and where, for a room laid out by hand. Any it `holds` are as well as these. With `once`, they aren't there again when she comes back to a place that has turned. */
	sleeps?: { kind: string; x: number; y: number; once?: boolean }[];
	/** Nothing wakes in here and nothing comes in, however long she stays. */
	quiet?: boolean;
	/** The timetable by the way up is only there once there's nothing left to burn, because of what it'd cover until then. */
	unlisted?: boolean;
	/** How many growths live in it, and where there's something people left behind. */
	holds?: number; lying?: { x: number; y: number; /** A cell for the lantern, and not a find. */ heals?: boolean }[];
	/** Retired. It's kept for old saves and reports, and never turns up again. */
	hidden?: boolean;
}

/** One note of a sound: it slides from one pitch to another, in hertz, over so many seconds, `after` so many more. A `hiss` is every note at once, up to that high. */
export interface Tone { from: number; to: number; lasts: number; loud: number; type?: 'square' | 'triangle' | 'sawtooth' | 'sine' | 'hiss'; after?: number }

export type Worth =
	/** Money, in cents. It's from `from` to `to`, and `to` goes up by `perMinute` for each minute from home. */
	| { do: 'cents'; from: number; to: number; perMinute: number }
	/** A ticket. The zones are in order, one more for `every` so many minutes from home, and `luck` is the chance of the next one up. */
	| { do: 'zone'; zones: string[]; every: number; luck: number };
/** Something to live with. It's part of a room at its station all along, or in one with no "keep" spot it turns up with the lights. She can take it once they're on, and if she gets home with it, it's there for good. */
export interface Keep {
	name: string;
	/** The station's id, and what stands on its platform, from things/. */
	at?: string; thing?: string;
	/** In place of those: it rides the trains, and comes home with her once she's ridden with it on this many days. */
	rides?: number;
	/** It goes where she goes at home, from one room to the next. This is it on its way, from things/. */
	follows?: string;
	/** What's said of home from the train, once it's there. */
	says?: string;
	/** Retired. Whoever has it keeps it. */
	hidden?: boolean;
}
/** Something people left behind. There's one at every stop, and the train you came on decides which. */
export interface Find {
	name: string;
	/** What the board calls it. */
	board: string;
	/** One of them, on a button. */
	one: string;
	/** What it's called when it turns up. {worth} is the money or the zone. */
	text: string;
	/** When more than one does. {n} is how many, and {worth} is all of it together. */
	many: string;
	worth: Worth;
	/** What there is to find when you walk. */
	onFoot?: boolean;
	/** How many trains carry it, next to the others. Without this it's 1. */
	trains?: number;
	/** The most of these at one stop. Whatever else is in the car is what you'd find on foot. */
	most?: number;
	/** What it looks like lying about, from things/. */
	thing?: string;
	/** Retired. It's kept for old saves and reports, and never turns up again. */
	hidden?: boolean;
}

export interface ShiftKind { name: string; text: string; growth: number; toughness: number; speed: number; charging: number; /** How far off growth in a tunnel notices her. After the last train it's sound asleep, and that's 1. */ hears: number }
/** How full a car can be. `finds` is how many things have been left behind in one. */
export interface LoadKind { name: string; growth: number; powers: number; finds: number; /** Past stations that are lit: a seat all the way, one fight on the way, or a fight to each. */ lit: 'sit' | 'once' | 'each' }
export interface AlertEffect { name: string; text: string; dark?: number; ride?: number; shorts?: boolean }

/** A stretch of a line, and what its places are made of. `but` is what's different at a station. */
export interface Place { id: string; from: string; to: string; open: boolean; madeOf: Record<string, string>; but?: Record<string, Record<string, string>>; /** What each kind of growth has on here, from art/shells/. Whatever it leaves out is as on the line's first stretch. */ wears?: Record<string, string | Worn>; /** How many out of each one of the growth that wears something has each twist, from twists/. */ twists?: Record<string, number>; /** What its cars do of their own accord. See parts.ts. */ does?: Part[] }
/** A shell, and what some of its letters turn into. It only changes how growth looks, so the rules pass it on without reading it. */
export interface Worn { shell: string; tone?: Record<string, string> }

/** A line's real cars. It's all written down, so that a car stays the car people know, whatever is added later. */
export interface Fleet {
	/** The first and last of each run of numbers, and where that's from. */
	numbers: [string, string][]; source: string;
	/** The rooms that every other car is dealt one of, by its number. A room added to this list takes over some of them. */
	ordinary: string[];
	/** How many cars there are of each special kind. The numbers after that in its list are ordinary cars for now. */
	each: number;
	/** The special kinds, by their room, and the numbers of their cars. */
	special: Record<string, string[]>;
	/** Cars laid out by hand in the art, and the room each one is. */
	own: Record<string, string>;
	/** Where the side doors are, for each way round its cars can be. See `wayRound` in cars.ts. */
	doors?: number[][];
	/** Where the screens on its walls are, in the same way. A place whose "screen" is made of something puts one at each. */
	screens?: number[][];
}
/** A way out of a room. The one into the next room is in the matching place, so `right` comes out at its `left`, and `back` at its `front`. */
export type Way = 'left' | 'right' | 'back' | 'front';
/** What stands between two rooms, or has got in. */
export interface Barrier {
	/** The tools she has to have, all of them. */
	needs: string[];
	/** What she's told when she can't get by. */
	says: string;
	/** Once she has the tools and nobody's built what's behind it yet, it's this one that's in her way. */
	then?: string;
	/** It covers the floor this far in from the way, in both rooms, and she has to cross it each time. Its drawing says whether it's water, something else on the floor, or in the air. With neither this nor a `door`, it's only out of reach until she has the tools, and the room's drawing shows why. */
	fills?: { thing: string; reach: number };
	/** A door, from things/. Once it's been opened it stays open. `button` is what opening it says. */
	door?: string; button?: string;
	/** For one in a back wall: with the tools, she throws a line at something this `high` over the floor and goes up it, which takes `takes` seconds. */
	climbs?: { high: number; takes: number; sound: string };
}
/** `to` is a room of the same place, and without it nobody has built what's there yet. With `barred`, it can't be opened from this side. With `train` it's a train and not a doorway: she gets on and off with a button, and only while it's standing there. */
export interface Door { to?: string; by?: string; barred?: boolean; train?: boolean; /** It's only there once whatever's at the end of this place is dead. */ won?: boolean }
/** What a place is made from, if it wasn't laid out by hand. How many rooms are on this side of the water, how many it takes to get to the end past it, and how many lead nowhere. Then what's in the way: at the water, on the short cut back from the end, and on the door that stays shut. */
export interface Recipe { seed: string; theme: string; dry: number; path: number; spurs: number; water: string; shortcut: string; locked: string }
/** A place off a station, by the station's id. It was laid out by hand, or made once from its recipe by `npm run beyond`, and it's the same for everybody from then on. */
export interface Beyond {
	recipe?: Recipe;
	/** What the way in looks like on the platform, from things/. */
	door: string;
	/** What's in the way of it out there, from barriers/, until she's opened it. Somebody new to the station couldn't get in, so its page and what there is to take home stay on the platform. */
	by?: string;
	/** The floor that takes up, if it's a building and not only a doorway. She goes in from in front of it. */
	box?: Box;
	/** The sign on its pole beside the way in, which stands on its own so that she passes in front of it. */
	sign?: { thing: string; x: number; y: number; box: Box };
	/** The nests in its first room keep the whole station dark. She clears whatever's on the platform and goes in, and until they're gone that's the only room that's open. Without this, the fight for the station is on its platform. */
	lights?: boolean;
	/** Who's on the platform until then, and where, if it isn't the usual. */
	platform?: { kind: string; x: number; y: number }[];
	/** The big one asleep at the end of it, from enemies/. It wakes once the nests are gone, and until it's dead there's nothing to be had there. */
	boss?: string;
	/** What there is for clearing the end of it, once, or for seeing off what comes in when she takes its tool. A place with neither pays nothing. */
	pays?: { powers: number; finds: number; skips: number; /** What she finds is as good as it'd be this many minutes from home, if that's more than it is. */ minutes?: number };
	/** What people call it. */
	name?: string;
	/** What the button on the platform says, and the one on the way back out, if it isn't down some stairs. */
	goes?: { in: string; out: string };
	/** The room she comes in at, and every room by its id in rooms/, with the ways out of it. */
	in: string;
	rooms: Record<string, Partial<Record<Way, Door>>>;
	/** What it's like once the tool that's found here is hers: the rooms that have other ways out by then, and all of them. It happens around her when she picks it up, and it's for good. It goes by the tool and nothing else, so there's nothing about it in a save. */
	turns?: { rooms: Record<string, Partial<Record<Way, Door>>> };
	/** The station she'll have been to by the time there's any getting in here, if that's farther out than this one is. The bots and the test page's "The usual" bring what she'd have by then. */
	after?: string;
	/** Not in the game yet, so the station is like any other. */
	hidden?: boolean;
}

export interface FightContent {
	/** By the id of the line. */
	fleets: Record<string, Fleet>;
	weapons: Record<string, Weapon>;
	powers: Record<string, Power>;
	upgrades: Record<string, Upgrade>;
	enemies: Record<string, Enemy>;
	twists: Record<string, Twist>;
	things: Record<string, Thing>;
	rooms: Record<string, Room>;
	finds: Record<string, Find>;
	keeps: Record<string, Keep>;
	tools: Record<string, Tool>;
	barriers: Record<string, Barrier>;
	beyond: Record<string, Beyond>;
	voices: Record<string, { name: string; color: string }>;
	/** What rooms sound like when they do something of their own accord. */
	sounds: Record<string, Tone[]>;
	shifts: { /** What each minute from home adds: to growth's health, as a share of it, to how many come in a wave, to the most there can be at once, to the most a nest adds to, and to how many are asleep in a tunnel. `change` is how many more minutes away it makes everything past there to have to change lines. Minutes past `after` only count for this much of one: it's still harder with every stop, and the far end of a long line can be got to. */ far: { health: number; wave: number; crowd: number; breed: number; tunnel: number; change: number; eases: { after: number; counts: number } }; /** How many are on the platform when the nests are in a room off it, and how many more for each minute from home. */ platform: { many: number; perMinute: number }; kinds: Record<string, ShiftKind>; loads: Record<string, LoadKind>; alerts: Record<string, AlertEffect>; /** What she gets for clearing the growth out of a lit station with trouble there: one of these finds, worth about this `many` good ones from that far out, to the `nearest` so many cents. */ fixing: { find: string; many: number; nearest: number }; /** Waits you can skip: how many you start with, the most you can hold, and the chance of one at each new stop. */ skips: { start: number; most: number; found: number }; /** How long she gets to sit, in seconds: for each lit station, and the least and the most. */ sit: { each: number; least: number; most: number }; /** Without stopping at them, there's a power for every so many lit stations, sitting down or not. */ passing: number; /** Beyond a station, in seconds: how long until all the growth is awake, and how often more of it stirs. */ beyond: { wakes: number; every: number } };
}
