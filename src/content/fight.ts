import { GIFTS, SLOTS, type AlertEffect, type Attack, type Barrier, type Behavior, type Beyond, type Box, type Breaking, type Build, type Door, type Enemy, type FightContent, type Find, type Fleet, type Found, type Inside, type Keep, type Leaves, type LoadKind, type Place, type Power, type Powered, type Price, type Recipe, type Rides, type Room, type Roosts, type RoomKind, type ShiftKind, type Stage, type Standing, type Thing, type Tone, type Tool, type Twist, type TwistPart, type Upgrade, type Use, type Weapon, type WeaponPart, type Worn, type Worth } from '../rules/content.ts';
import { dodges, rushes } from '../rules/boss.ts';
import { leans, outOf } from '../rules/inside.ts';
import { inSight, tucked } from '../rules/beyond.ts';
import { stands, together } from '../rules/builds.ts';
import { isFind } from '../rules/finds.ts';
import { gatesOf, homeRooms, passagesOf } from '../rules/home.ts';
import { WAYS } from '../rules/layout.ts';
import { changed, type Part, shapes, wrong } from '../rules/parts.ts';
import { hash } from '../rules/random.ts';
import { housed } from './beyond.ts';
import { amount, color, each, expected, fields, flag, list, maybe, more, number, oneOf, parts, share, some, whole, word } from './shape.ts';

// Every file in these folders is a weapon, a power and so on, and its name is its id. Adding a file adds it to the game.
export const folder = <T>(files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf('/') + 1, -5), file as T]).sort(([a], [b]) => (a! < b! ? -1 : 1))) as Record<string, T>;
/** One file from every line's folder, by the line's id. */
const perLine = <T>(files: Record<string, unknown>) => { const lines = import.meta.glob<{ id: string }>('/content/lines/*/line.json', { eager: true, import: 'default' }); return Object.fromEntries(Object.entries(files).map(([path, file]) => [lines[path.replace(/[^/]+$/, 'line.json')]!.id, file as T])); };
const only = <T>(files: Record<string, unknown>) => Object.values(files)[0] as T;

export const fightContent: FightContent = {
	fleets: perLine(import.meta.glob('/content/lines/*/cars.json', { eager: true, import: 'default' })),
	weapons: folder(import.meta.glob('/content/weapons/*.json', { eager: true, import: 'default' })),
	powers: folder(import.meta.glob('/content/powers/*.json', { eager: true, import: 'default' })),
	upgrades: folder(import.meta.glob('/content/upgrades/*.json', { eager: true, import: 'default' })),
	enemies: folder(import.meta.glob('/content/enemies/*.json', { eager: true, import: 'default' })),
	twists: folder(import.meta.glob('/content/twists/*.json', { eager: true, import: 'default' })),
	things: folder(import.meta.glob('/content/things/*.json', { eager: true, import: 'default' })),
	finds: folder(import.meta.glob('/content/finds/*.json', { eager: true, import: 'default' })),
	keeps: folder(import.meta.glob('/content/keeps/*.json', { eager: true, import: 'default' })),
	tools: folder(import.meta.glob('/content/tools/*.json', { eager: true, import: 'default' })),
	barriers: folder(import.meta.glob('/content/barriers/*.json', { eager: true, import: 'default' })),
	beyond: folder(import.meta.glob('/content/beyond/*.json', { eager: true, import: 'default' })),
	rooms: folder(import.meta.glob('/content/rooms/*.json', { eager: true, import: 'default' })),
	voices: only(import.meta.glob('/content/voices.json', { eager: true, import: 'default' })),
	sounds: folder(import.meta.glob('/content/sounds/*.json', { eager: true, import: 'default' })),
	shifts: only(import.meta.glob('/content/shifts.json', { eager: true, import: 'default' }))
};

/** Set by vite.config.ts from the rules' own code. */
declare const __RULES__: string;
/** Names the numbers the game is played with. It changes when a number or a rule does, and stays the same when only the wording or the look does. */
export const balanceOf = (content: FightContent, places: Place[], rules = __RULES__) => hash(JSON.stringify([rules, content, places], (key, value) => (['name', 'text', 'board', 'one', 'many', 'color', 'wears', 'wants', 'button', 'hint', 'chalk', 'says', 'held', 'sounds'].includes(key) ? undefined : value))).toString(36);

const WILD: readonly RoomKind[] = ['car', 'platform', 'tunnel', 'station', 'beyond'], ROOMS: readonly RoomKind[] = [...WILD, 'home', 'stop', 'passage', 'bus'], USES = { home: ['map', 'weapons', 'machine', 'lights', 'books', 'lamps', 'bus'], stop: ['camp', 'read', 'take', 'tool', 'down', 'bus'], beyond: ['up', 'read', 'take', 'tool', 'unbar', 'board', 'alight', 'swap'] } as const, TOUCHES = oneOf('shock', 'strike');
const found = { share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) } satisfies Record<keyof Found, unknown>;

const doing = parts<Part>(shapes())(), does = maybe(list(doing, 1)), braces = expected('a group of fields in braces', (v) => typeof v === 'object' && v !== null && !Array.isArray(v));
const part = parts<WeaponPart>({
	shoot: { damage: more, range: more, every: more, settling: amount },
	volley: { shots: more, damage: more, range: more, every: more, spread: amount },
	around: { shots: more, damage: more, through: amount },
	zap: { damage: more, range: more, every: more },
	trail: { length: more, gap: more, burns: maybe(more) },
	'set-off': { damage: more, charged: amount, reach: more },
	chain: { damage: more, hits: more, first: more, next: more, stun: amount },
	jet: { damage: more, range: more, lasts: more, force: more, slams: more, soaks: more },
	dribble: { damage: more, range: more, every: more },
	burst: { damage: more, reach: more, force: more, slams: more, soaks: more },
	slam: { damage: more, charged: amount, ahead: amount, head: more, reach: more, rest: share, force: more, stun: amount, quick: maybe(share) },
	swing: { damage: more, range: more, every: more, winds: share }
});
const attack = parts<Attack>({
	strike: { at: amount, warns: more, reach: more, ahead: maybe(more), on: maybe(list(number, 2)), drops: maybe(word), most: maybe(whole) },
	sweep: { at: amount, warns: more, deep: more, speed: more, back: maybe(flag), down: maybe(more), returns: maybe(more), long: maybe(more), harms: maybe(more) },
	fire: { at: amount, warns: more, burns: more, first: maybe(more) },
	surge: { at: amount, warns: more },
	shakes: { at: amount, warns: more },
	shorts: { at: amount, many: whole },
	lean: { at: amount, warns: more, lasts: more, wide: maybe(more) },
	pour: { at: amount, kinds: list(word, 1), most: whole },
	brakes: { at: amount, warns: more, holds: more, throws: more },
	swerves: { at: amount, warns: more },
	crowds: { at: amount, warns: more, lasts: more, deep: more },
	boards: { at: amount, kinds: list(word, 1), most: whole }
});
const behavior = parts<Behavior>({
	chase: { speed: amount, perMinute: amount, weave: amount },
	lunge: { speed: amount, range: more, windup: amount, rush: more, lasts: more, rest: amount, leaves: maybe(word), shocks: maybe(flag) },
	spit: { near: amount, far: more, speed: amount, strafe: amount, windup: amount, every: more, spitSpeed: more, fan: amount, fanAfter: amount },
	breed: { every: more, crowd: more, ring: amount, ringEvery: more, ringRange: amount, spitSpeed: more },
	follow: { speed: more, perMinute: amount, gap: more },
	steal: { speed: more, flees: more, windup: more, reach: more, rest: amount, patience: more },
	bash: { speed: more, perMinute: amount, range: more, windup: more, reach: more, rest: more },
	mend: { speed: more, cord: more, mends: more, again: more, range: more, windup: more, rest: more },
	hang: { speed: more, still: more, windup: more, reach: more, damage: more, climbs: more, down: more, rest: amount, patience: more },
	boss: {
		wakes: more, feeds: maybe(more), says: maybe(word), stages: list(fields<Stage>({ from: some, turns: list(list(attack(), 1)), runs: maybe(list(fields<NonNullable<Stage['runs']>[number]>({ ride: word, first: more, every: more, turns: list(list(attack(), 1), 1) }), 1)), rest: more, tires: whole, slumps: more, dark: maybe(some), drops: maybe(whole), says: maybe(word), picks: maybe(whole), rocks: maybe(more), falls: maybe(flag) }), 1),
		inside: maybe(fields<Inside>({ cars: list(word, 1), doors: list(number, 1), panes: list(number, 1), waits: amount, paces: more, near: more })), leaves: maybe(fields<Leaves>({ lights: more, chime: more, says: word, shuts: more, goes: more, gone: more })),
		powered: maybe(fields<Powered>({ switches: each(list(more, 2)), near: more, needs: more, stays: more, opens: more, wakes: more, sounds: maybe(fields<NonNullable<Powered['sounds']>>({ starts: maybe(word), stops: maybe(word), opens: maybe(word), shuts: maybe(word) })) })),
		rides: maybe(fields<Rides>({ pace: more, drum: word, lanes: list(more, 2), opens: more, hit: more, thrown: more, stops: more, says: word })),
		roosts: maybe(fields<Roosts>({ hit: more, downs: more, climbs: more, near: more }))
	}
});
const breaking = parts<Breaking>({
	splinter: { damage: more, reach: more },
	'drop-wire': { lasts: more, swing: amount, damage: more },
	spill: { leaves: word, size: more, shorts: maybe(more), fish: maybe(whole) },
	gushes: { leaves: word, size: more, many: whole, reach: more, damage: more, stun: more, shorts: maybe(more), fish: maybe(whole) },
	draws: { lasts: more, reach: more, health: amount, speed: more },
	'lets-out': { enemy: maybe(word) },
	heals: {},
	scatter: { leaves: word, many: whole, says: maybe(word) }
});
const twisting = parts<TwistPart>({ leave: { leaves: word, size: more, lasts: more, every: more }, short: {}, 'let-out': { health: share } });
const worth = parts<Worth>({ cents: { from: more, to: more, perMinute: amount }, zone: { zones: list(word, 1), every: more, luck: share } });

const price = fields<{ cents?: number; tickets?: number; zone?: string }>({ cents: maybe(whole), tickets: maybe(whole), zone: maybe(word) });

const ways = each(fields<Door>({ to: maybe(word), by: maybe(word), barred: maybe(flag), won: maybe(flag), train: maybe(flag) }), WAYS);

/** One word, or a list of them. */
const words = (v: unknown, where: string, say: (text: string) => void) => (typeof v === 'string' ? word : list(word, 1))(v, where, say);
type Lead = NonNullable<NonNullable<Room['leads']>[(typeof WAYS)[number]]>;

const SHAPES = {
	weapons: fields<Weapon>({
		name: word, text: word, moving: maybe(list(part(SLOTS.moving))), standing: maybe(list(part(SLOTS.standing))), stop: maybe(list(part(SLOTS.stop), 1)), lands: maybe(list(part(SLOTS.lands), 1)),
		special: fields<Weapon['special']>({ name: word, wait: more, parts: list(part(SLOTS.special), 1) }), without: maybe(list(word, 1)), price: maybe(price), from: maybe(word), wasFree: maybe(flag), hidden: maybe(flag)
	}),
	upgrades: fields<Upgrade>({ name: word, text: word, price, weapon: maybe(word), gives: each(more, Object.keys(GIFTS)), hidden: maybe(flag) }),
	powers: fields<Power>({ name: word, voice: word, text: word, again: maybe(list(word)), max: more, gives: each(number, Object.keys(GIFTS)), needs: maybe(list(word)), riding: maybe(flag), hidden: maybe(flag) }),
	tools: fields<Tool>({ name: word, text: word, gives: each(number, Object.keys(GIFTS)), thing: maybe(word), from: maybe(word), leaves: maybe(word), hidden: maybe(flag) }),
	barriers: fields<Barrier>({ needs: list(word), says: word, then: maybe(word), fills: maybe(fields<NonNullable<Barrier['fills']>>({ thing: word, reach: more })), door: maybe(word), button: maybe(word), climbs: maybe(fields<NonNullable<Barrier['climbs']>>({ high: more, takes: more, sound: word })) }),
	beyond: fields<Beyond>({
		recipe: maybe(fields<Recipe>({ seed: word, theme: word, dry: amount, path: more, spurs: amount, water: word, shortcut: word, locked: word })), door: word, by: maybe(word), box: maybe(list(amount, 4)), sign: maybe(fields<NonNullable<Beyond['sign']>>({ thing: word, x: amount, y: amount, box: list(amount, 4) })), lights: maybe(flag), platform: maybe(list(fields<NonNullable<Beyond['platform']>[number]>({ kind: word, x: amount, y: amount }), 1)), boss: maybe(word), hidden: maybe(flag),
		pays: maybe(fields<NonNullable<Beyond['pays']>>({ powers: amount, finds: amount, skips: amount, minutes: maybe(amount) })), name: maybe(word), goes: maybe(fields<NonNullable<Beyond['goes']>>({ in: word, out: word })), in: word, rooms: each(ways),
		turns: maybe(fields<NonNullable<Beyond['turns']>>({ rooms: each(ways) }))
	}),
	enemies: fields<Enemy>({ name: maybe(word), tune: maybe(word), pays: maybe(fields<NonNullable<Enemy['pays']>>({ powers: amount, also: list(fields<{ find: string; worth: number }>({ find: word, worth: amount })) })), health: more, size: more, drops: share, swims: maybe(flag), rubber: maybe(some), rooted: maybe(flag), harmless: maybe(flag), steady: maybe(flag), comes: maybe(more), counts: maybe(some), most: maybe(more), needs: maybe(oneOf('door', 'rail')), plain: maybe(flag), overhead: maybe(flag), doorless: maybe(flag), skin: maybe(more), guard: maybe(fields<NonNullable<Enemy['guard']>>({ turns: more })), holds: maybe(flag), behavior: behavior(), found: each(list(fields<Found>(found)), WILD), hidden: maybe(flag) }),
	twists: fields<Twist>({ does: list(twisting(), 1), loads: maybe(list(word, 1)), hidden: maybe(flag) }),
	things: fields<Thing>({ size: more, solid: maybe(flag), stairs: maybe(flag), waits: maybe(flag), over: maybe(flag), stops: maybe(list(oneOf('shots', 'spit'))), wet: maybe(flag), live: maybe(more), hides: maybe(flag), grows: maybe(flag), opens: maybe(flag), health: maybe(more), glass: maybe(flag), sounds: maybe(fields<NonNullable<Thing['sounds']>>({ cracks: maybe(word), breaks: maybe(word) })), stays: maybe(flag), hurtBy: maybe(list(TOUCHES, 1)), loosens: maybe(more), rolls: maybe(fields<NonNullable<Thing['rolls']>>({ speed: more, damage: more })), breaks: maybe(list(breaking())), flashes: maybe(fields<NonNullable<Thing['flashes']>>({ near: more, reach: more, stun: more, rests: more })), feeds: maybe(fields<NonNullable<Thing['feeds']>>({ takes: more, health: amount, speed: more, says: word })) }),
	rooms: fields<Room>({
		kind: oneOf(...ROOMS), name: maybe(word), at: maybe(word), line: maybe(word), leads: maybe(each(fields<Lead>({ room: word, x: amount, y: amount, way: maybe(oneOf('left', 'right')), at: maybe(fields<NonNullable<Lead['at']>>({ x: amount, y: amount })), takes: maybe(more) }), WAYS)), needs: maybe(list(word, 1)), open: maybe(flag), width: more, top: amount, bottom: more, dark: maybe(amount), darkOpen: maybe(amount), shorts: maybe(flag), doors: maybe(list(amount, 1)), load: maybe(word), takes: maybe(fields<NonNullable<Room['takes']>>({ times: more, least: more, most: more })), cord: maybe(word), rail: maybe(flag), hidden: maybe(flag), toTheTracks: maybe(flag),
		before: maybe(word), part: maybe(amount), by: maybe(fields<NonNullable<Room['by']>>({ x: amount, y: amount })), says: maybe(word), start: maybe(fields<NonNullable<Room['start']>>({ x: amount, y: amount })), wakes: maybe(fields<NonNullable<Room['wakes']>>({ x: amount, y: amount })),
		uses: maybe(list(fields<Use & Standing>({ does: oneOf(...USES.home, ...USES.stop, ...USES.beyond), x: amount, y: amount, reach: more, up: maybe(word), until: maybe(words), build: maybe(word), passage: maybe(word), shares: maybe(word), steps: maybe(list(list(amount, 2), 1)), way: maybe(fields<NonNullable<Use['way']>>({ thing: word, x: amount, y: amount, box: maybe(list(amount, 4)) })) }))),
		builds: maybe(list(fields<Build>({
			id: word, name: word, price: maybe(price), needs: maybe(list(fields<NonNullable<Build['needs']>[number]>({ cents: maybe(whole), tickets: maybe(whole), read: maybe(whole), tools: maybe(whole) }), 1)), wants: maybe(word), button: maybe(word), after: maybe(amount),
			x: amount, y: amount, reach: more, chalk: maybe(fields<NonNullable<Build['chalk']>>({ thing: word, x: amount, y: amount, floor: list(amount, 4) }))
		}))),
		theme: maybe(word), fits: maybe(oneOf('in', 'dry', 'on', 'end')), back: maybe(more), front: maybe(more), sides: maybe(fields<NonNullable<Room['sides']>>({ left: maybe(more), right: maybe(more) })), boss: maybe(word), lair: maybe(fields<NonNullable<Room['lair']>>({ x: amount, y: amount })), holds: maybe(amount), sleeps: maybe(list(fields<NonNullable<Room['sleeps']>[number]>({ kind: word, x: amount, y: amount, once: maybe(flag) }), 1)), quiet: maybe(flag), unlisted: maybe(flag), lying: maybe(list(fields<NonNullable<Room['lying']>[number]>({ x: amount, y: amount, heals: maybe(flag) }))),
		things: list(fields<{ x: number; y: number; size?: number; box?: number[]; fills?: number[]; has?: string; thing?: string; role?: string } & Standing>({ x: amount, y: amount, size: maybe(more), box: maybe(list(amount, 4)), fills: maybe(list(amount, 2)), has: maybe(word), up: maybe(word), until: maybe(words), thing: maybe(word), role: maybe(word) })),
		roams: maybe(list(fields<NonNullable<Room['roams']>[number]>({ has: list(word), up: maybe(word), until: maybe(words), thing: maybe(word), x: maybe(amount), y: maybe(amount) }))),
		joins: maybe(list(fields<{ enemy: string } & Found>({ enemy: word, ...found }))), without: maybe(list(word, 1)),
		does, changes: maybe(each(braces, Object.keys(shapes()))), nests: maybe(fields<NonNullable<Room['nests']>>({ enemy: word, from: list(amount, 1), perMinute: amount, near: maybe(more), every: maybe(more), still: maybe(flag), at: maybe(list(fields<{ x: number; y: number }>({ x: amount, y: amount }), 1)), or: maybe(fields<{ x: number; y: number }>({ x: amount, y: amount })) }))
	}),
	finds: fields<Find>({ name: word, board: word, one: word, text: word, many: word, worth: worth(), onFoot: maybe(flag), trains: maybe(whole), most: maybe(whole), thing: maybe(word), hidden: maybe(flag) }),
	keeps: fields<Keep>({ name: word, at: maybe(word), thing: maybe(word), rides: maybe(more), follows: maybe(word), says: maybe(word), hidden: maybe(flag) }),
	voices: fields<FightContent['voices'][string]>({ name: word, color }),
	sounds: list(fields<Tone>({ from: more, to: more, lasts: more, loud: share, type: maybe(oneOf('square', 'triangle', 'sawtooth', 'sine', 'hiss')), after: maybe(amount) }), 1)
};
const shifts = fields<FightContent['shifts']>({
	far: fields<FightContent['shifts']['far']>({ health: amount, wave: amount, crowd: amount, breed: amount, tunnel: amount, change: amount }),
	platform: fields<FightContent['shifts']['platform']>({ many: more, perMinute: amount }),
	kinds: each(fields<ShiftKind>({ name: word, text: word, growth: more, toughness: more, speed: more, charging: more, hears: more })),
	loads: each(fields<LoadKind>({ name: word, growth: more, powers: more, finds: more, lit: oneOf('sit', 'once', 'each') })),
	alerts: each(fields<AlertEffect>({ name: word, text: word, dark: maybe(amount), ride: maybe(more), shorts: maybe(flag) })),
	fixing: fields<FightContent['shifts']['fixing']>({ find: word, many: more, nearest: more }),
	skips: fields<FightContent['shifts']['skips']>({ start: amount, most: more, found: share }),
	sit: fields<FightContent['shifts']['sit']>({ each: more, least: more, most: more }),
	passing: more,
	beyond: fields<FightContent['shifts']['beyond']>({ wakes: more, every: more })
});

const TEXT = 60;
/** The longest name that fits on one line of a thing for sale, and the most tickets. */
const NAME = 14, STUBS = 3;
/** The longest name that fits over a boss's health. */
const BOSS = 19;

/** What she can't do without even on her first night at home. */
const NEEDED: readonly string[] = ['map', 'lights'];
/** What's only there to be looked at, so it can come with a piece she has to pay for. */
const EXTRA: readonly string[] = ['lamps'];
/** What can change about a room at home while she's in it: the pieces she builds in it, and the gates out of it. */
const changes = (c: FightContent, id: string): string[] => [...(c.rooms[id]!.builds ?? []).map((b) => b.id), ...[id, ...(c.rooms[id]!.kind === 'platform' ? homeRooms(c).filter((h) => c.rooms[h]!.uses?.some((u) => u.does === 'lights')) : [])].flatMap((room) => gatesOf(c, room))];
/** Every way home could be, part built and part opened up. She can put its pieces up in any order. */
const everyWay = (all: string[]): string[][] => all.reduce<string[][]>((ways, id) => [...ways, ...ways.map((w) => [...w, id])], [[]]);

/** Whether needing one power leads on to needing another. */
const reaches = (c: FightContent, from: string, to: string, seen: string[] = []): boolean => from === to || (!seen.includes(from) && (c.powers[from]?.needs ?? []).some((n) => reaches(c, n, to, [...seen, from])));

/** Whether anything in this part of a room is called that. */
const names = (what: unknown, id: string): boolean => what === id || (typeof what === 'object' && what !== null && Object.values(what).some((v) => names(v, id)));
/** What is wrong with the fight's content, in sentences someone adding a file can act on. `real` is what the trains can bring. */
export function checkFight(c: FightContent, real: { kinds: string[]; loads: string[]; alerts: string[] }): string[] {
	const problems: string[] = [], say = (text: string) => problems.push(text);
	for (const [name, shape] of Object.entries(SHAPES)) for (const [id, file] of Object.entries(c[name as keyof typeof SHAPES])) {
		if (!/^[a-z][a-z0-9-]*$/.test(id)) say(`${name}/${id}: file names are ids, so use small letters, numbers and dashes.`);
		shape(file, `${name}/${id}`, say);
	}
	shifts(c.shifts, 'shifts', say);
	// The rest reads the files as they should be, so it waits until they are.
	if (problems.length) return problems;

	/** Whether a room's where a place's boss is, on its own, with the nests somewhere else. */
	const alone = (room: string) => Object.values(c.beyond).some((place) => room in place.rooms && !!place.boss && (!!place.lights || place.in === room));
	const known = (all: object, id: string | undefined, where: string, what: string) => { if (id !== undefined && !Object.hasOwn(all, id)) say(`${where}: there's no ${what} called "${id}".`); };
	const text = (where: string, t: string) => { if (t.length > TEXT) say(`${where}: its text is ${t.length} characters, and ${TEXT} is the most. See docs/COPY.md.`); };
	for (const kind of ['kinds', 'loads', 'alerts'] as const) for (const id of real[kind]) known(c.shifts[kind], id, `shifts: ${kind}`, 'entry');
	if (c.shifts.skips.start > c.shifts.skips.most) say('shifts: skips: you\'d start with more than you can hold.');
	for (const [id, k] of [...Object.entries(c.shifts.kinds), ...Object.entries(c.shifts.alerts)]) text(`shifts: ${id}`, k.text);

	for (const [id, w] of Object.entries(c.weapons)) {
		text(`weapons/${id}`, w.text);
		for (const power of w.without ?? []) known(c.powers, power, `weapons/${id}`, 'power');
		if (!w.stop === !w.lands) say(`weapons/${id}: it needs a "stop" or a "lands", and not both.`);
		if (!!w.stop?.some((p) => p.do === 'set-off') !== !!w.moving?.some((p) => p.do === 'trail')) say(`weapons/${id}: "trail" and "set-off" need each other.`);
	}
	for (const [id, w] of Object.entries(c.weapons)) if ((w.stop ?? []).filter((p) => p.do === 'volley').length > 1) say(`weapons/${id}: only its last "volley" would fire.`);
	for (const [id, p] of Object.entries(c.powers)) {
		for (const t of [p.text, ...(p.again ?? [])]) text(`powers/${id}`, t);
		if ((p.again?.length ?? 0) !== p.max - 1) say(`powers/${id}: she can take ${p.max}, so "again" needs ${p.max - 1} to say what they come to.`);
		known(c.voices, p.voice, `powers/${id}`, 'voice');
		for (const need of p.needs ?? []) {
			known(c.powers, need, `powers/${id}`, 'power');
			if (reaches(c, need, id)) say(`powers/${id}: it can never be offered, because it ends up needing itself.`);
			if (c.powers[need]?.hidden && !p.hidden) say(`powers/${id}: it can never be offered, because ${need} is hidden.`);
		}
		if (!Object.keys(p.gives).length) say(`powers/${id}: it gives nothing.`);
	}
	const zones = Object.values(c.finds).flatMap(({ worth }) => (worth.do === 'zone' ? worth.zones : []));
	/** Money is for weapons and what goes on them, and tickets are for her. */
	const costs = (where: string, { cents, tickets, zone }: Price, money: boolean) => {
		if (money ? !cents || tickets || zone : cents || !tickets || !zone) say(`${where}: its price should be ${money ? '"cents", because it\'s for the workbench' : '"tickets" and "zone", because it\'s for the fare machine'}.`);
		else if (!money && !zones.includes(zone!)) say(`${where}: there's no zone called "${zone}".`);
		else if (!money && tickets! > STUBS) say(`${where}: it costs ${tickets} tickets, and there's only room for ${STUBS}.`);
	};
	if (!Object.values(c.weapons).some((w) => !w.price && !w.from && !w.hidden)) say('weapons: they all have a price or have to be found, so she\'d start with nothing to fight with.');
	for (const [id, w] of Object.entries(c.weapons)) {
		if (w.price) costs(`weapons/${id}`, w.price, true);
		else if (w.wasFree) say(`weapons/${id}: it's still free, so there's no "wasFree" about it.`);
		if (w.from && w.price) say(`weapons/${id}: it's found at ${w.from}, so it isn't for sale.`);
		if (w.from && !Object.hasOwn(c.beyond, w.from)) say(`weapons/${id}: it's found at ${w.from}, and there's nowhere off that station to find it.`);
	}
	for (const [id, u] of Object.entries(c.upgrades)) {
		text(`upgrades/${id}`, u.text);
		if (u.name.length > NAME) say(`upgrades/${id}: its name is ${u.name.length} characters, and ${NAME} is the most.`);
		if (Object.hasOwn(c.weapons, id)) say(`upgrades/${id}: there's a weapon with that id, and a save couldn't tell which she'd bought.`);
		known(c.weapons, u.weapon, `upgrades/${id}`, 'weapon');
		costs(`upgrades/${id}`, u.price, !!u.weapon);
		if (!Object.keys(u.gives).length) say(`upgrades/${id}: it gives nothing.`);
		if (u.weapon && u.gives.health) say(`upgrades/${id}: health is hers and not a weapon's, or it would come and go at the workbench.`);
	}
	const bossOk = (id: string, e: Enemy, stages: Stage[]) => {
		const where = `enemies/${id}`;
		if (!e.name) say(`${where}: a boss needs a name, for over its health.`);
		else if (e.name.length > BOSS) say(`${where}: its name is ${e.name.length} characters, and ${BOSS} is the most.`);
		if (!e.rooted || !e.harmless || !e.plain) say(`${where}: a boss is rooted, harmless to touch and plain. What it does is in its turns.`);
		for (const f of e.pays?.also ?? []) { const { find, worth } = f; if (!isFind(c, f)) say(`${where}: it pays a "${find}" worth ${worth}, and there's no such thing to find.`); }
		if (Object.values(e.found).some((f) => f.length)) say(`${where}: a boss is only where a place says it is.`);
		const { inside, leaves, powered, rides, roosts } = e.behavior as Extract<Behavior, { do: 'boss' }>, rooms = Object.entries(c.rooms).filter(([, r]) => r.boss === id);
		if (!e.hidden && !rooms.length && !Object.values(c.beyond).some((place) => place.boss === id)) say(`${where}: it's never found anywhere.`);
		if (powered) for (const [r, room] of Object.entries(c.rooms)) if (room.lair && Object.values(c.beyond).some((place) => place.boss === id && place.rooms[r])) for (const [ride, [x, y]] of Object.entries(powered.switches)) if (x! < powered.near || x! > room.width - powered.near || y! < room.top + 4 || y! > room.bottom) say(`${where}: she can't stand by the switch for its ${ride} in ${r}.`);
		stages.forEach(({ turns, runs }, i) => {
			if (!powered !== !runs) say(`${where}: stage ${i + 1}: ${runs ? 'only a boss that\'s "powered" has rides to run' : 'nothing\'s running, so its mirrors never shut'}.`);
			else if (!runs === !turns.length) say(`${where}: stage ${i + 1}: it needs turns, or rides that take them.`);
			else for (const { ride } of runs ?? []) known(powered!.switches, ride, `${where}: stage ${i + 1}`, 'switch');
		});
		for (const sound of Object.values(powered?.sounds ?? {})) known(c.sounds, sound, where, 'sound');
		stages.forEach(({ turns, falls }, i) => {
			if (falls && (!roosts || i < stages.length - 1)) say(`${where}: stage ${i + 1}: only a boss that "roosts" brings the roof in, and that's the last thing it does.`);
			if (roosts && !falls && !turns.flat().some((part) => part.do === 'shakes')) say(`${where}: stage ${i + 1}: it's up in the roof, and it never shakes it.`);
			if (turns.flat().some((part) => part.do === 'shakes') && (!roosts || falls)) say(`${where}: stage ${i + 1}: there's no roof there for it to shake.`);
		});
		if (roosts) {
			if (!stages.at(-1)!.falls) say(`${where}: it needs a last stage that "falls", or there'd be nothing to bring it down with once the glass is gone.`);
			for (const [r, room] of [...rooms, ...Object.values(c.beyond).filter((place) => place.boss === id).flatMap((place) => Object.keys(place.rooms).map((r) => [r, c.rooms[r]!] as const))]) if (room?.lair && !room.does?.some((part) => part.do === 'glazes')) say(`${where}: it lives up in a glass roof, and ${r} doesn't have one.`);
		}
		if (inside && !inside.panes[inside.waits]) say(`${where}: it waits at window ${inside.waits}, and there are only ${inside.panes.length}, counted from 0.`);
		if (leaves) { const when = [leaves.lights, leaves.chime, leaves.shuts, leaves.goes, leaves.gone]; if (!inside) say(`${where}: there's nothing round it to leave.`); if (when.some((t, i) => i && t <= when[i - 1]!)) say(`${where}: what it was in lights up, chimes, shuts, goes and is gone, in that order.`); }
		if (stages[0]!.from !== 1 || stages.some(({ from }, i) => i && from >= stages[i - 1]!.from)) say(`${where}: its stages start from 1, and each comes after the one before.`);
		known(c.things, rides?.drum, where, 'thing');
		if (rides && c.things[rides.drum] && !c.things[rides.drum]!.rolls) say(`${where}: its ${rides.drum} doesn't roll, so nothing would ever get it open.`);
		if (rides) stages.forEach(({ turns }, i) => { if (!turns.some((all) => all.some((part) => part.do === 'brakes'))) say(`${where}: stage ${i + 1} never brakes, so there's no way to hit it.`); });
		if (inside) stages.forEach(({ turns }, i) => turns.forEach((all, j) => { if (all[0]?.do !== 'lean' && !leans(all)) say(`${where}: stage ${i + 1}, turn ${j + 1}: it never leans out, so there's no way to hit it.`); }));
		stages.forEach(({ turns, runs = [] }, i) => [...turns.map((all, j) => ({ all, which: `turn ${j + 1}`, every: Infinity })), ...runs.flatMap(({ ride, every, turns }) => turns.map((all, j) => ({ all, which: `${ride}, turn ${j + 1}`, every })))].forEach(({ all, which, every }) => all.forEach((part, k) => {
			const at = `${where}: stage ${i + 1}, ${which}`;
			if (part.at >= every) say(`${at}: its ${part.do} starts ${part.at} seconds in, and the next turn comes after ${every}.`);
			if (part.do === 'strike' && part.drops !== undefined) known(c.enemies, part.drops, at, 'enemy');
			if (rushes(all).includes(part)) say(part.do === 'surge' ? `${at}: its water goes live too soon after the floor catches fire to tell them apart.` : `${at}: she couldn't get out of the way of its ${part.do}, with the floor on fire all round her. It has to land later.`);
			if (part.do === 'fire' && part.first !== undefined && part.first < part.warns) say(`${at}: its first fire should have a longer warning than the rest, and not a shorter one.`);
			if (k && part.at < all[k - 1]!.at) say(`${at}: its parts should be in the order they start.`);
			if (!dodges(part)) say(`${at}: nobody could get out of the way of its ${part.do}. It needs a longer warning.`);
			if (!rides && (part.do === 'brakes' || part.do === 'swerves' || part.do === 'crowds' || part.do === 'boards')) say(`${at}: only a boss that "rides" a train has a turn that ${part.do}.`);
			if (part.do === 'pour' || part.do === 'boards') for (const kind of part.kinds) known(c.enemies, kind, at, 'enemy');
			if (!inside && (part.do === 'lean' || part.do === 'pour')) say(`${at}: only a boss that's "inside" something can ${part.do === 'lean' ? 'lean out of it' : 'let anything out'}.`);
			for (const [r, room] of inside ? rooms : []) if (part.do === 'strike' && part.on && room.lair) for (const x of leans(all)?.wide ? [room.lair!.x] : outOf(inside!, room)) for (const way of leans(all)?.wide ? [1, -1] : [x < room.width / 2 ? 1 : -1]) if (x + part.on[0] * way < 0 || x + part.on[0] * way > room.width || part.on[1] < 0 || part.on[1] > room.bottom - room.top) say(`${at}: its strike at ${part.on.join(', ')} is off the floor of ${r}.`);
		})));
	};
	for (const [id, e] of Object.entries(c.enemies)) {
		if (e.behavior.do === 'lunge') known(c.things, e.behavior.leaves, `enemies/${id}`, 'thing');
		if (e.behavior.do === 'boss') { bossOk(id, e, e.behavior.stages); continue; }
		if (e.name || e.pays) say(`enemies/${id}: only a boss has its name on screen, or pays anything.`);
		if (!Object.values(e.found).some((f) => f.length) && !Object.values(c.rooms).some((r) => r.nests?.enemy === id || r.joins?.some((j) => j.enemy === id) || r.does?.some((d) => names(d, id)))) say(`enemies/${id}: it's never found anywhere.`);
	}
	for (const [id, t] of Object.entries(c.twists)) {
		for (const part of t.does) if (part.do === 'leave') known(c.things, part.leaves, `twists/${id}`, 'thing');
		for (const load of t.loads ?? []) known(c.shifts.loads, load, `twists/${id}`, 'train load');
	}
	for (const [id, t] of Object.entries(c.things)) {
		if ((t.health === undefined) !== (t.hurtBy === undefined)) say(`things/${id}: "health" and "hurtBy" need each other.`);
		if (t.loosens && !t.hurtBy?.includes('strike')) say(`things/${id}: braking loosens it with a strike, so "hurtBy" needs strike.`);
		for (const b of t.breaks ?? []) if ('leaves' in b) { known(c.things, b.leaves, `things/${id}`, 'thing'); if (b.do === 'scatter' && c.things[b.leaves] && !c.things[b.leaves]!.rolls) say(`things/${id}: it scatters ${b.leaves}, and that doesn't roll.`); }
		for (const id2 of Object.values(t.sounds ?? {})) known(c.sounds, id2, `things/${id}`, 'sound');
		if (t.glass && t.health === undefined) say(`things/${id}: it's glass, and nothing can break it.`);
		for (const b of t.breaks ?? []) if ((b.do === 'spill' || b.do === 'gushes') && b.shorts && !c.things[b.leaves]?.wet) say(`things/${id}: it shorts out in ${b.leaves}, and that isn't water.`);
		if (t.breaks && t.health === undefined) say(`things/${id}: it says what happens when it breaks, but nothing can break it.`);
	}
	for (const [id, f] of Object.entries(c.finds)) {
		text(`finds/${id}`, f.text);
		known(c.things, f.thing, `finds/${id}`, 'thing');
		for (const words of ['text', 'many'] as const) if (!f[words].includes('{worth}')) say(`finds/${id}: its ${words} needs {worth}, which is the money or the zone.`);
		if (f.board.length > 9) say(`finds/${id}: "${f.board}" is too long for the board. 9 letters is the most.`);
		if (f.worth.do === 'cents' && f.worth.from > f.worth.to) say(`finds/${id}: "from" is more than "to".`);
	}
	if (!Object.values(c.finds).some((f) => f.onFoot && !f.hidden)) say('finds: there\'s nothing to find on foot. One needs "onFoot".');
	const pieces = Object.values(c.rooms).flatMap((r) => r.builds?.map((b) => b.id) ?? []);
	for (const [id, r] of Object.entries(c.rooms)) {
		if (!r.quiet && (r.bottom - r.top < 60 || r.width < 120)) say(`rooms/${id}: it's too small to fight in. Is its bottom below its top?`);
		if (r.nests && r.width < 300) say(`rooms/${id}: its nests need a width of at least 300, to keep them away from where you start.`);
		if (r.nests && c.enemies[r.nests.enemy]?.hidden) say(`rooms/${id}: its nests are ${r.nests.enemy}, which is hidden.`);
		for (const spot of r.roams ?? []) {
			known(c.things, spot.thing, `rooms/${id}`, 'thing');
			for (const has of spot.has) known(c.keeps, has, `rooms/${id}`, 'thing to bring home');
			if (spot.thing && !(spot.x! <= r.width && spot.y! >= r.top && spot.y! <= r.bottom)) say(`rooms/${id}: its ${spot.thing} needs an x and a y inside the room.`);
		}
		for (const spot of r.things) {
			known(c.things, spot.thing, `rooms/${id}`, 'thing');
			known(c.keeps, spot.has, `rooms/${id}`, 'thing to bring home');
			if (!spot.thing === !spot.role) say(`rooms/${id}: the spot at ${spot.x}, ${spot.y} needs either a thing or a role.`);
			if (spot.x > r.width || spot.y < r.top || spot.y > r.bottom) say(`rooms/${id}: something is outside the room, at ${spot.x}, ${spot.y}.`);
		}
		if (r.lair) {
			if (!r.boss && (r.fits !== 'end' || (!r.nests && !alone(id)))) say(`rooms/${id}: a boss sleeps until the nests are gone, so it needs to be an end with nests in it, or name its boss.`);
			if (r.lair.x > r.width || r.lair.y < r.top || r.lair.y > r.bottom) say(`rooms/${id}: its lair is outside it.`);
		}
		known(c.enemies, r.boss, `rooms/${id}`, 'enemy');
		if (r.boss !== undefined && c.enemies[r.boss]) {
			if (!homeRooms(c).some((home) => c.rooms[home]!.before === id)) say(`rooms/${id}: only a room at home before she takes it back names a boss. Anywhere else, its place does.`);
			housed(c, r.boss, [id], `rooms/${id}`, say);
		}
		for (const j of r.joins ?? []) known(c.enemies, j.enemy, `rooms/${id}`, 'enemy');
		known(c.enemies, r.nests?.enemy, `rooms/${id}`, 'enemy');
		if (r.at !== undefined && r.kind !== 'station' && r.kind !== 'stop' && !(r.kind === 'home' && r.line)) say(`rooms/${id}: only a station, dark or lit, or a line's room at home, can be for one place. This is a ${r.kind}.`);
		if (r.line !== undefined && r.kind !== 'home') say(`rooms/${id}: only a room at home is for one line.`);
		if (r.kind === 'home' && !r.hidden && homeRooms(c).some((other) => other !== id && c.rooms[other]!.line === r.line)) say(`rooms/${id}: there are two rooms at home for ${r.line ?? 'no line'}.`);
		if (r.kind === 'station' && !r.nests && (!r.boss || c.enemies[r.boss]?.hidden) && !Object.values(c.rooms).some((h) => h.kind === 'stop' && h.before === id)) say(`rooms/${id}: a station needs nests, or there's nothing to clear.`);
		if (r.kind === 'stop' && r.nests?.at?.length !== 1) say(`rooms/${id}: a lit platform needs "nests" with one spot, for when the growth's back.`);
		// Nothing stands beside the tracks. It wouldn't in real life, and she'd catch on it walking along the edge.
		const stops = r.kind === 'platform' || r.kind === 'home' || r.kind === 'stop';
		const walls = [...r.things, ...(r.uses ?? []).flatMap((u) => u.way ?? [])].flatMap(({ thing, box, up, until }: Partial<Room['things'][number]>) => (box ? [{ thing, box, up, until }] : [])), before = Object.values(c.rooms).some((h) => h.kind === 'home' && h.before === id), inside = ({ x, y }: { x: number; y: number }, [left, top, right, bottom]: Box, by: number) => x > left - by && x < right + by && y > top - by && y < bottom + by;
		if (stops) for (const { thing, y, size, box } of r.things) if (thing && !box && c.things[thing]?.solid && y - (size ?? c.things[thing]!.size) < r.top + 8) say(`rooms/${id}: its ${thing} is too close to the edge of the platform.`);
		if (stops) for (const { thing, y, size, box } of r.things) if (thing && c.things[thing]?.solid && (box ? box[3]! : y + (size ?? c.things[thing]!.size)) > r.bottom - 8) say(`rooms/${id}: its ${thing} is too close to the bottom edge of the platform.`);
		if (r.toTheTracks && r.kind !== 'home' && r.kind !== 'platform' && !before) say(`rooms/${id}: only home can have walls up to the tracks.`);
		for (const wall of walls) {
			const { thing, box } = wall;
			if (!thing || !c.things[thing]?.solid) say(`rooms/${id}: its ${thing} has a box, and it isn't solid.`);
			// The fastest anything goes is about 9 in one step. Whatever's thrown that hard can go over something low, but not through a wall.
			const least = c.things[thing!]?.stops ? 16 : 6;
			if (box.length !== 4 || box[2] - box[0] < least || box[3] - box[1] < least) { say(`rooms/${id}: its ${thing} is too thin to keep anyone out. A box is its left, top, right and bottom.`); continue; }
			// In a room off a station or off home it can be right up against the back wall, with no way in behind it. So can something the room runs itself, like stairs that growth comes down. Stairs go up from the wall, and nobody gets behind them.
			if (r.kind !== 'car' && r.kind !== 'tunnel' && r.kind !== 'bus' && !r.toTheTracks && box[1] < r.top + 8 && !c.things[thing!]?.stairs && !((r.kind === 'beyond' || r.kind === 'passage' || r.does?.some((p) => 'thing' in p && p.thing === thing)) && box[1] <= r.top)) say(`rooms/${id}: its ${thing} is too close to the edge of the platform.`);
			for (const x of r.doors ?? []) if (box[0] < x + 16 && box[2] > x - 16 && (box[1] < r.top + 40 || (r.kind !== 'bus' && box[3] > r.bottom - 14))) say(`rooms/${id}: its ${thing} shuts the door at ${x}.`);
			for (const u of r.uses ?? []) if (together(u, wall) && inside(u, box, 4)) say(`rooms/${id}: she can't get to its ${u.does}, because its ${thing} is there.`);
			for (const b of r.builds ?? []) if (inside(b, box, 4)) say(`rooms/${id}: she'd be standing in its ${thing} to build the ${b.id}.`);
			if ([r.start, ...(r.nests?.at ?? [])].some((at) => at && inside(at, box, 8))) say(`rooms/${id}: its ${thing} is where she starts, or where a nest is.`);
		}
		if (stops) for (const door of r.doors ?? []) for (const edge of [r.top + 4, r.bottom - 1]) for (const u of [...(r.uses ?? []), ...(r.builds ?? []).map((b) => ({ ...b, does: `spot for the ${b.id}` }))]) {
			if (Math.hypot(Math.max(0, Math.abs(u.x - door) - 13), u.y - edge) <= u.reach) say(`rooms/${id}: its ${u.does} is where she'd board at ${door}.`);
		}
		for (const u of r.uses ?? []) {
			known(c.things, u.way?.thing, `rooms/${id}`, 'thing');
			if ((u.does === 'bus') !== (u.way !== undefined)) say(`rooms/${id}: only the way to the bus says what shows it, with a "way".`);
			if (u.shares !== undefined && (u.does !== 'bus' || !c.rooms[u.shares]?.name || !Object.values(c.rooms[u.shares]!.leads ?? {}).some((l) => l.room === id && l.way))) say(`rooms/${id}: its ${u.does} "shares" the stairs to ${u.shares}. That has to be a room with a "name", and stairs to it from here.`);
			if (u.way && !u.way.box && u.way.x < r.width + 20 && !(!c.things[u.way.thing]?.solid && walls.some(({ up, until, box: [left, , right, bottom] }) => !up && !until && u.way!.x >= left && u.way!.x <= right && u.way!.y <= bottom))) say(`rooms/${id}: its ${u.way.thing} needs a box, or she'd walk through it. Only past the right end can it do without, or flat on a wall that's always there.`);
		}
		if (r.kind === 'bus') {
			known(c.shifts.loads, r.load, `rooms/${id}`, 'train load');
			if (!r.start || !r.load || !r.takes || !r.cord) say(`rooms/${id}: a bus needs where she gets on, how full it is, how long it takes and what's said when she pulls the cord.`);
		} else if (r.load || r.takes || r.cord) say(`rooms/${id}: only a bus has a load, a cord or takes its time.`);
		// It's the same platform with its lights on, and she's standing in it when they come on.
		if (r.kind === 'stop' && !r.hidden) for (const [was, d] of Object.entries(c.rooms)) {
			if (d.kind !== 'station' || d.hidden || d.at !== r.at) continue;
			if ((['width', 'top', 'bottom'] as const).some((k) => d[k] !== r[k])) say(`rooms/${id}: it has to be the same size as ${was}, because she's standing in it when the lights come on.`);
			// The door to somewhere that's shut is there in the dark as well, and the way in takes its place.
			const shut = c.barriers[c.beyond[r.at ?? '']?.by ?? '']?.door, ways = (r.uses ?? []).filter((u) => u.does === 'down');
			if (shut && !ways.some((u) => d.things.some((t) => t.thing === shut && t.x === u.x && t.y === u.y))) say(`rooms/${was}: it has no ${shut} where the way in is once the lights are on.`);
			for (const { thing, x, y, size } of d.things) if (thing && c.things[thing]?.solid && !r.things.some((t) => t.thing === thing && t.x === x && t.y === y && t.size === size) && !ways.some((u) => thing === shut && u.x === x && u.y === y)) say(`rooms/${id}: ${was} has a ${thing} at ${x}, ${y}, and it would be gone when the lights come on.`);
			for (const [role, what] of [['page', 'read'], ['keep', 'take home'], ['tool', 'open the way with']]) {
				const there = (of: Room) => JSON.stringify(of.things.flatMap((t) => (t.role === role ? [[t.x, t.y]] : [])));
				if (there(d) !== there(r)) say(`rooms/${id}: what there is to ${what} has to be in the same place in ${was}, because it's there in the dark too.`);
			}
		}
		if (stops && r.doors?.length !== 2) say(`rooms/${id}: a ${r.kind} needs two doors, one into each car.`);
		if (r.kind === 'home' || r.kind === 'stop') {
			// Once a station has a place to explore, everything to find there is down in it.
			const below = r.at !== undefined && Object.hasOwn(c.beyond, r.at) && !c.beyond[r.at]!.by, does: readonly string[] = below ? ['camp', 'down', 'bus'] : USES[r.kind], found = [...Object.values(c.keeps), ...Object.values(c.tools)].map((k) => k.thing);
			if (below && (r.uses?.some((u) => ['read', 'take', 'tool'].includes(u.does)) || r.things.some((t) => t.role === 'page' || t.role === 'keep' || t.role === 'tool' || (t.thing && found.includes(t.thing))))) say(`rooms/${id}: everything to find at ${r.at} is in the place below it, and this platform still has something to collect.`);
			// Home's rooms share these out between them, but each has its own way up to the street, because the bus is for its own line.
			const elsewhere = (d: string) => r.kind === 'home' && d !== 'bus' && !r.uses?.some((u) => u.does === d) && homeRooms(c).some((other) => c.rooms[other]!.uses?.some((u) => u.does === d));
			for (const d of does) for (const built of elsewhere(d) ? [] : r.kind === 'home' ? everyWay(changes(c, id)) : [[]]) {
				const spots = (r.uses ?? []).filter((u) => u.does === d), n = spots.filter((u) => stands(u, built)).length;
				// Some can come with a piece she hasn't put up yet, and that has to be free, or somebody could be stuck without it, unless she never could be.
				const waits = !NEEDED.includes(d) && n === 0 && spots.some((u) => r.builds?.some((b) => b.id === u.up && (!b.price || EXTRA.includes(d))));
				if (n !== 1 && !waits) { say(`rooms/${id}: a ${r.kind} needs exactly one spot for ${d}${built.length ? `, and it has ${n} once ${built.join(' and ')} ${built.length > 1 ? 'are' : 'is'} up` : ''}.`); break; }
			}
			for (const u of r.uses ?? []) if (!does.includes(u.does)) say(`rooms/${id}: a ${r.kind} has no use for ${u.does}.`);
			for (const u of r.uses ?? []) if (u.x > r.width || u.y < r.top || u.y > r.bottom) say(`rooms/${id}: she can't get to its ${u.does}.`);
			known(c.rooms, r.before, `rooms/${id}`, 'room');
			const was = r.before === undefined ? undefined : c.rooms[r.before];
			if (was && (was.kind !== 'station' || !was.hidden)) say(`rooms/${id}: what it was before has to be a hidden station.`);
			const part = was?.part;
			if (was && (part === undefined ? was.width !== r.width : part < 0 || part + was.width > r.width || (part === 0 && was.width === r.width))) say(part === undefined ? `rooms/${id}: ${r.before} has to be the same size, because she's standing in it when the lights come on.` : `rooms/${id}: ${r.before} is "part" of it, so it has to be narrower and fit inside it from there.`);
			if (was && (was.top !== r.top || was.bottom !== r.bottom)) say(`rooms/${id}: ${r.before} has to be as deep as it is, because she's standing in it when the lights come on.`);
			// Something she brings home only turns up long after that.
			const from = part ?? 0, boxes = (of: Room, by = 0) => of.things.flatMap((t) => (t.box && !t.has && stands(t, []) ? [[t.box[0]! + by, t.box[1], t.box[2]! + by, t.box[3]]] : [])).filter(([left, , right]) => part === undefined || (right! > from && left! < from + was!.width)).map((b) => JSON.stringify(b));
			// One that's only part of it can have more, to close it off with. That burns back with the rest.
			const had = was ? boxes(was, from) : [], has = boxes(r);
			if (was && (part === undefined ? had.join() !== has.join() : has.some((b) => !had.includes(b)))) say(`rooms/${id}: ${r.before} has to have the same walls, or she could be standing in one when the lights come on.`);
			const only = r.kind === 'home' ? 'lights' : 'down', to = (of: Room) => { const u = of.uses?.find((u) => u.does === only); return JSON.stringify([u?.x, u?.y]); };
			if (to(r) !== '[null,null]' && r.kind === 'home') for (const p of Object.values(c.rooms)) if (p.kind === 'platform' && !p.hidden && (['width', 'top', 'bottom'] as const).some((k) => p[k] !== r[k])) say(`rooms/${id}: it has to be the size of the platform, because the switch swaps them under her feet.`);
			// At home without a switch, the lights come on by themselves once the nests are gone.
			if (was && (r.kind === 'stop' || to(r) !== '[null,null]' ? was.uses?.length !== 1 || was.uses[0]!.does !== only : was.uses)) say(`rooms/${r.before}: it needs ${r.kind === 'home' ? `the switch that's in ${id}, if there is one` : 'a way in to its nests'}, and nothing else.`);
			if (was && r.kind === 'stop' && (was.nests || to(was) !== to(r))) say(`rooms/${r.before}: it's quiet, so it can't have nests, and its way in has to be where it is on ${id}.`);
		} else if (r.uses && r.kind !== 'beyond' && !Object.values(c.rooms).some((h) => h.before === id)) say(`rooms/${id}: only a home or a stop has things to do in it.`);
		if (r.builds && r.kind !== 'home') say(`rooms/${id}: only home has anything to build in it.`);
		for (const spot of [...r.things, ...(r.uses ?? []), ...(r.roams ?? [])]) for (const piece of [spot.up ?? [], spot.until ?? []].flat()) if (!changes(c, id).includes(piece) && !Object.hasOwn(c.keeps, piece)) say(`rooms/${id}: something waits for "${piece}", and that isn't one of its "builds", a gate in it or something to bring home.`);
		if ((r.kind === 'passage') !== !!r.leads) say(`rooms/${id}: a passage needs "leads", for where it goes, and nothing else has them.`);
		if (r.by && (r.part === undefined || !r.things.some(({ box }) => box && r.by!.x - 13 >= box[0] && r.by!.x + 13 <= box[2] && r.by!.y === box[3]))) say(`rooms/${id}: "by" is the foot of a way in that's grown over, in a fight on "part" of a room.`);
		if ((r.needs || r.open) && r.kind !== 'passage') say(`rooms/${id}: only a passage "needs" anything to open it, or is "open" all along.`);
		if (r.needs && r.open) say(`rooms/${id}: it's "open" all along, so there's nothing it "needs".`);
		if (r.kind === 'passage' && Object.hasOwn(c.keeps, id)) say(`rooms/${id}: there's something to bring home with that id, and nothing at home could tell which it's waiting for.`);
		for (const tool of r.needs ?? []) { const t = c.tools[tool]; known(c.tools, tool, `rooms/${id}`, 'tool'); if (t && (!t.from || t.hidden)) say(`rooms/${id}: nobody could open it, because the ${t.name.toLowerCase()} isn't anywhere to be found.`); }
		for (const [way, { room, x, y, way: heads, at, takes }] of Object.entries(r.leads ?? {})) {
			const to = c.rooms[room], where = `rooms/${id}: its ${way} way`;
			if (way === 'front' || (way === 'back' && r.back === undefined)) say(`${where} needs a doorway, and there's only a "back" for one.`);
			if (to?.kind !== 'home' || to.hidden || !to.line) { say(`${where} goes to ${room}, and that isn't a room at home with a "line".`); continue; }
			if (at && (way === 'back' || at.x > r.width || at.y < r.top || at.y > r.bottom)) say(`${where} is the top of some stairs, so it has to be "left" or "right", and inside the room.`);
			if (!heads && (at || takes)) say(`${where}: only stairs have an "at", for the top of them, or take any time, and those need the "way" she's heading.`);
			const first = to.before === undefined ? undefined : c.rooms[to.before];
			if (first?.part !== undefined && room !== homeRooms(c)[0] && !first.by) say(`${where} is into ${to.before} until she's won it, so that has to say where the way in is "by".`);
			if (heads) { if (!to.things.some(({ box, up, until }) => box && (!up || (up === id && r.needs)) && !until && x === box[heads === 'right' ? 0 : 2] && y > box[1] && y < box[3])) say(`${where} is onto stairs at ${x}, ${y} in ${room}, and there's nothing there with that edge.`); }
			else if (!to.things.some(({ box }) => box && x - 13 >= box[0] && x + 13 <= box[2] && y === box[3])) say(`${where} comes out at ${x}, ${y} in ${room}, and there's no arch with its foot there.`);
		}
		if (r.kind === 'home' && !r.hidden && passagesOf(c, id).length && !r.before) say(`rooms/${id}: a passage goes there, so it needs a "before", for what it was like until she took it back.`);
		for (const b of r.builds ?? []) {
			const where = `rooms/${id}: ${b.id}`;
			if (!/^[a-z][a-z0-9-]*$/.test(b.id)) say(`${where}: this is an id, so use small letters, numbers and dashes.`);
			if (Object.hasOwn(c.keeps, b.id)) say(`${where}: there's something to bring home with that id, and nothing at home could tell which it's waiting for.`);
			if (pieces.filter((other) => other === b.id).length > 1) say(`${where}: there are two pieces of home with this id, and a save couldn't tell them apart.`);
			if (b.price) costs(where, b.price, true);
			if (!b.price === !b.needs) say(`${where}: it needs either a "price" or "needs", for one that's free.`);
			if (b.needs?.some((n) => !Object.keys(n).length)) say(`${where}: one of its "needs" asks for nothing.`);
			if (b.x > r.width || b.y < r.top || b.y > r.bottom) say(`${where}: she'd be standing outside the room to build it.`);
			known(c.things, b.chalk?.thing, where, 'thing');
			if (b.chalk && (b.chalk.floor[0] >= b.chalk.floor[2] || b.chalk.floor[1] >= b.chalk.floor[3])) say(`${where}: its "floor" is left, top, right and bottom, in that order.`);
			for (const t of r.things) if (!t.box && t.thing && c.things[t.thing]?.solid && Math.hypot(t.x - b.x, t.y - b.y) < (t.size ?? c.things[t.thing]!.size) + 4) say(`${where}: she'd be standing in its ${t.thing} to build it.`);
			if (!r.things.some((t) => t.up === b.id)) say(`${where}: nothing in the room comes with it.`);
		}
		for (const kind of r.without ?? []) known(c.enemies, kind, `rooms/${id}`, 'enemy');
		if (r.nests?.at && (r.nests.at.length !== r.nests.from.length || r.nests.at.some((n) => n.x > r.width || n.y < r.top || n.y > r.bottom))) say(`rooms/${id}: every one of its nests needs a spot inside the room.`);
		for (const part of r.does ?? []) for (const what of wrong(c, part, r)) say(`rooms/${id}: ${what}`);
		if (r.changes && r.kind !== 'car') say(`rooms/${id}: only a car changes what its line does.`);
		if (r.start && (r.start.x > r.width || r.start.y < r.top || r.start.y > r.bottom)) say(`rooms/${id}: she'd start outside it.`);
		if (r.doors?.some((x) => x > r.width)) say(`rooms/${id}: one of its doors is outside the room.`);
	}
	for (const kind of ROOMS) if (kind !== 'passage' && !Object.values(c.rooms).some((r) => r.kind === kind && !r.hidden && r.at === undefined)) say(`rooms: there's no ${kind}${kind === 'station' || kind === 'stop' ? ' for a station with none of its own' : ''}.`);
	return problems;
}

const worn = fields<Worn>({ shell: word, tone: maybe(each(word)) });
const place = list(fields<Place>({ id: word, from: word, to: word, open: flag, madeOf: each(word), but: maybe(each(each(word))), wears: maybe(each((v, where, say) => (typeof v === 'string' ? word : worn)(v, where, say))), twists: maybe(each(share)), does }));

/** How near she has to be to something that's been in the room all along, before there's a button for it. */
const BESIDE = 20;
/** What is wrong with a tool that's been in its room all along. What a boss has, or what she has to fight for, stays in plain view. */
function wrongCase(c: FightContent, id: string, r: Room): string[] {
	const at = tucked(r), lies = r.uses?.find((u) => u.does === 'tool'), owner = Object.keys(c.beyond).find((b) => Object.hasOwn(c.beyond[b]!.rooms, id)) ?? r.at, place = c.beyond[owner ?? ''], tool = Object.values(c.tools).find((t) => t.from === owner && !t.hidden);
	if (!at) return [];
	return [
		...(r.things.filter((t) => t.role === 'tool').length > 1 ? [`rooms/${id}: it has more than one spot for a tool.`] : []),
		...(!tool?.leaves ? [`rooms/${id}: it has a spot for a tool, so there has to be one from there that "leaves" its case behind.`] : []),
		...(r.lair ? [`rooms/${id}: whatever lives in it has the tool, so that stays in plain view.`] : []),
		...(place?.turns && !place.boss ? [`rooms/${id}: taking the tool starts something, so it stays in plain view.`] : []),
		...(r.kind !== 'station' && (!lies || Math.hypot(lies.x - at.x, lies.y - at.y) > BESIDE || lies.reach > BESIDE) ? [`rooms/${id}: its "tool" has to be right by the case, with a reach of ${BESIDE} at most, or the button gives it away.`] : [])
	];
}
/** What is wrong with what there is to bring home. `stations` are all the ones there are. */
export function checkKeeps(c: FightContent, stations: readonly string[]): string[] {
	const problems = Object.entries(c.rooms).flatMap(([id, r]) => wrongCase(c, id, r)), at = new Map<string, string>();
	for (const [id, k] of Object.entries(c.keeps)) {
		if (k.hidden) continue;
		if (k.follows && !Object.hasOwn(c.things, k.follows)) problems.push(`keeps/${id}: there's no thing called "${k.follows}".`);
		if (k.rides ? k.at || k.thing : !k.at || !k.thing) problems.push(`keeps/${id}: it needs either "at" and "thing", or "rides".`);
		if (!k.at || !k.thing) continue;
		if (!stations.includes(k.at)) problems.push(`keeps/${id}: there's no station called "${k.at}".`);
		if (!Object.hasOwn(c.things, k.thing)) problems.push(`keeps/${id}: there's no thing called "${k.thing}".`);
		if (at.has(k.at)) problems.push(`keeps/${id}: ${at.get(k.at)} is already at ${k.at}, and there's only room for one.`);
		at.set(k.at, id);
		// One that's been there all along was there for the fight, so it can't be in anybody's way, and she has to walk right up to it.
		const place = c.beyond[k.at], rooms = Object.entries(c.rooms).filter(([room, r]) => (place ? Object.hasOwn(place.rooms, room) : r.at === k.at && !r.hidden) && inSight(r)), { solid, over, stops } = c.things[k.thing] ?? {};
		if (rooms.length && (solid || over || stops)) problems.push(`things/${k.thing}: it's been there all along, so it can't stop anybody or anything.`);
		if (place && rooms.length > 1) problems.push(`keeps/${id}: it's in ${rooms.length} rooms at once.`);
		for (const [room, r] of rooms) {
			const spots = r.things.filter((t) => t.role === 'keep'), take = r.uses?.find((u) => u.does === 'take'), [spot] = spots;
			if (spots.length > 1) problems.push(`rooms/${room}: it has ${spots.length} spots for ${k.name}.`);
			if (r.kind !== 'station' && (!take || Math.hypot(take.x - spot!.x, take.y - spot!.y) > 20 || take.reach > BESIDE)) problems.push(`rooms/${room}: its "take" has to be right by ${k.name}, with a reach of ${BESIDE} at most, or the button gives it away.`);
		}
	}
	return problems;
}

const fleet = fields<Fleet>({ numbers: list(list(expected('a car number in digits', (v) => typeof v === 'string' && /^\d+$/.test(v)), 2), 1), source: word, ordinary: list(word, 1), each: amount, special: each(list(word)), own: each(word), doors: maybe(list(list(more, 1), 1)), screens: maybe(list(list(more, 1), 1)) });

/** What is wrong with the cars of the lines, by their ids. */
export function checkCars(c: FightContent, lines: string[]): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	for (const line of lines) {
		const f = c.fleets[line], before = problems.length;
		if (!f) { say(`${line}: its folder needs a cars.json, which says what its cars are.`); continue; }
		fleet(f, `${line}: cars`, say);
		if (problems.length > before) continue;
		const real = (n: string) => f.numbers.some(([first, last]) => n.length === first.length && n >= first && n <= last), seen = new Set<string>();
		for (const [first, last] of f.numbers) if (first.length !== last.length || first > last) say(`${line}: cars: ${first} to ${last} isn't a run of numbers.`);
		for (const n of [...Object.values(f.special).flat(), ...Object.keys(f.own)]) {
			if (!real(n)) say(`${line}: cars: there's no car ${n} on the line.`);
			if (seen.has(n)) say(`${line}: cars: ${n} is in there twice.`);
			seen.add(n);
		}
		for (const room of new Set([...f.ordinary, ...Object.keys(f.special), ...Object.values(f.own)])) if (c.rooms[room]?.kind !== 'car') say(`${line}: cars: "${room}" isn't one of the cars in content/rooms.`);
		if (f.ordinary.every((room) => c.rooms[room]?.hidden)) say(`${line}: cars: all its ordinary cars are hidden.`);
		for (const room of f.ordinary) if (f.special[room]) say(`${line}: cars: ${room} is both ordinary and special.`);
	}
	const used = new Set(Object.values(c.fleets).flatMap((f) => [...(f?.ordinary ?? []), ...Object.keys(f?.special ?? {}), ...Object.values(f?.own ?? {})]));
	for (const [id, r] of Object.entries(c.rooms)) if (r.kind === 'car' && !r.hidden && !used.has(id)) say(`rooms/${id}: no line's cars.json has it, so nobody would ever be in it.`);
	return problems;
}

/** What is wrong with a line's places. */
export function checkPlaces(c: FightContent, line: string, stations: string[], places: Place[]): string[] {
	const problems: string[] = [], roles = new Set([...Object.values(c.rooms).flatMap((r) => r.things.flatMap((t) => (t.role && t.role !== 'keep' && t.role !== 'tool' ? [t.role] : []))), ...Object.values(c.fleets).flatMap((f) => (f.screens ? ['screen'] : []))]);
	place(places, `${line}: place`, (text) => problems.push(text));
	if (problems.length) return problems;
	for (const p of places) {
		for (const end of [p.from, p.to]) if (!stations.includes(end)) problems.push(`${line}: ${p.id} mentions ${end}, which isn't on the line.`);
		for (const id of Object.keys(p.but ?? {})) if (stations.indexOf(id) < stations.indexOf(p.from) || stations.indexOf(id) > stations.indexOf(p.to)) problems.push(`${line}: ${p.id} says what's different at ${id}, which isn't in it.`);
		if (!p.madeOf.page) problems.push(`${line}: ${p.id} needs a "page", which is what its stations' facts are written on.`);
		for (const id of Object.keys(p.wears ?? {})) if (!Object.hasOwn(c.enemies, id)) problems.push(`${line}: ${p.id} says what "${id}" wears, which isn't an enemy.`);
		for (const id of Object.keys(p.twists ?? {})) if (!Object.hasOwn(c.twists, id)) problems.push(`${line}: ${p.id} has the twist "${id}", and there's no content/twists/${id}.json.`);
		if (Object.values(p.twists ?? {}).reduce((sum, n) => sum + n, 0) > 1) problems.push(`${line}: the twists in ${p.id} add up to more than 1.`);
		for (const one of p.does ?? []) {
			problems.push(...wrong(c, one, null).map((what) => `${line}: ${p.id}: ${what}`));
			// And the way each of its cars has it.
			for (const [id, r] of Object.entries(c.rooms)) if (r.changes?.[one.do] && c.fleets[line]?.special[id]) {
				const its = changed(one, r), before = problems.length;
				doing(its, `rooms/${id}: on ${p.id}, its ${one.do}`, (text) => problems.push(text));
				if (problems.length === before) problems.push(...wrong(c, its, null).map((what) => `rooms/${id}: on ${p.id}, ${what}`));
			}
		}
		for (const [role, thing] of [p.madeOf, ...Object.values(p.but ?? {})].flatMap((m) => Object.entries(m))) {
			if (!Object.hasOwn(c.things, thing)) problems.push(`${line}: ${p.id} is made of "${thing}", which isn't a thing.`);
			if (!roles.has(role)) problems.push(`${line}: no room has a "${role}" for ${p.id} to fill.`);
		}
	}
	stations.forEach((s, i) => { const n = places.filter((p) => stations.indexOf(p.from) <= i && i <= stations.indexOf(p.to)).length; if (n !== 1) problems.push(`${line}: ${s} is in ${n} places, and needs exactly one.`); });
	return problems;
}
