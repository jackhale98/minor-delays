import { type Fields, maybe, more, share, sounds, word } from '../content/shape.ts';
import type { Enemy, FightContent, Room } from './content.ts';
import { clock, noise, say } from './hits.ts';
import * as blinks from './parts/blinks.ts';
import * as blows from './parts/blows.ts';
import * as bumps from './parts/bumps.ts';
import * as calls from './parts/calls.ts';
import * as carries from './parts/carries.ts';
import * as charges from './parts/charges.ts';
import * as circles from './parts/circles.ts';
import * as commutes from './parts/commutes.ts';
import * as copies from './parts/copies.ts';
import * as crosses from './parts/crosses.ts';
import * as dips from './parts/dips.ts';
import * as doors from './parts/doors.ts';
import * as drops from './parts/drops.ts';
import * as ends from './parts/ends.ts';
import * as escalates from './parts/escalates.ts';
import * as floods from './parts/floods.ts';
import * as forks from './parts/forks.ts';
import * as glazes from './parts/glazes.ts';
import * as grabs from './parts/grabs.ts';
import * as guesses from './parts/guesses.ts';
import * as hauls from './parts/hauls.ts';
import * as laps from './parts/laps.ts';
import * as lays from './parts/lays.ts';
import * as lifts from './parts/lifts.ts';
import * as lobs from './parts/lobs.ts';
import * as locks from './parts/locks.ts';
import * as loops from './parts/loops.ts';
import * as makes from './parts/makes.ts';
import * as opens from './parts/opens.ts';
import * as passes from './parts/passes.ts';
import * as pipes from './parts/pipes.ts';
import * as plays from './parts/plays.ts';
import * as poses from './parts/poses.ts';
import * as queues from './parts/queues.ts';
import * as rattles from './parts/rattles.ts';
import * as recites from './parts/recites.ts';
import * as rolls from './parts/rolls.ts';
import * as sends from './parts/sends.ts';
import * as shines from './parts/shines.ts';
import * as shops from './parts/shops.ts';
import * as shoves from './parts/shoves.ts';
import * as sinks from './parts/sinks.ts';
import * as sits from './parts/sits.ts';
import * as splits from './parts/splits.ts';
import * as sprouts from './parts/sprouts.ts';
import * as starves from './parts/starves.ts';
import * as steams from './parts/steams.ts';
import * as swings from './parts/swings.ts';
import * as switches from './parts/switches.ts';
import * as trundles from './parts/trundles.ts';
import * as tumbles from './parts/tumbles.ts';
import * as winds from './parts/winds.ts';
import { helps as fed } from './powered.ts';
import type { Away, Fight, Growth, Hit, Sim } from './state.ts';

// What a room does of its own accord, whoever's in it. Its file lists the parts in `does`, and so can a stretch of line in places.json for
// the cars that go along it. Any part works in any kind of room. There's always a warning, and nothing traps her or stops a trip from ending.
// Whatever a part does to her it does to the growth, unless it spares one of them.

type At = { x: number; y: number };
/** A good place for her, and the seconds until it's too late to get there. With `about`, anywhere round there does just as well, and this is the nearest of it. With `dash` it's as far as a dash goes, and the dash is what does it. With `must` there's no winning without it. With `hits`, it's a dash from there that does it. With `early`, somebody who knows the room has something better to do first. Within `wide` of it is near enough for somebody who has to keep moving to fight. */
export interface Help extends At { left: number; /** How near it counts as being there, if that isn't right on it. */ close?: number; wide?: number; about?: true; dash?: true; must?: true; hits?: true; early?: true; /** The seconds until she'd do well to stop there. Until then she's better off on the move near it, so she's charged up. */ charged?: number }
/** When something that comes and goes does: how many seconds in it starts, and how long from one to the next. `warns` is how long she has once she's been told, and `says` what the train says then. */
export interface Beat { first: number; every: number; warns: number; says?: string; /** On a ride, only this much of the usual lot comes up in the car, because more gets in some other way. */ inside?: number; sounds?: Noises }
/** The sounds it makes, from content/sounds/: when she's told of it, when it happens, and when it's over. */
export interface Noises { warns?: string; comes?: string; over?: string }
/** A part of the room she's in, as its file has it, and how far it's got. All of it's plain data, so it keeps its place in a save. */
export interface On<P extends Beat, N> {
	part: P;
	/** Seconds until it's told of again, counted from when it was last over, and how many times it has been. */
	wait: number; turn: number;
	/** Once she's been told, the seconds until it happens. Less than nothing is how long it's been happening. */
	left: number;
	/** What it's keeping track of from when she's told until it's over. */
	now: N | null;
}
/** One that's always going. It has no beat, and what it keeps track of is there from when she comes in. */
export interface Always<P, N> { part: P; now: N }

// The list of them. A new part is a file here in parts/, one in drawing/parts/, one in tests/parts/, and a line in each of these two, in
// order, so two new ones don't clash.
export type Doing =
	| blinks.Doing
	| blows.Doing
	| bumps.Doing
	| calls.Doing
	| carries.Doing
	| charges.Doing
	| circles.Doing
	| commutes.Doing
	| copies.Doing
	| crosses.Doing
	| dips.Doing
	| doors.Doing
	| drops.Doing
	| ends.Doing
	| escalates.Doing
	| floods.Doing
	| forks.Doing
	| glazes.Doing
	| grabs.Doing
	| guesses.Doing
	| hauls.Doing
	| laps.Doing
	| lays.Doing
	| lifts.Doing
	| lobs.Doing
	| locks.Doing
	| loops.Doing
	| makes.Doing
	| opens.Doing
	| passes.Doing
	| pipes.Doing
	| plays.Doing
	| poses.Doing
	| queues.Doing
	| rattles.Doing
	| recites.Doing
	| rolls.Doing
	| sends.Doing
	| shines.Doing
	| shops.Doing
	| shoves.Doing
	| sinks.Doing
	| sits.Doing
	| splits.Doing
	| sprouts.Doing
	| starves.Doing
	| steams.Doing
	| swings.Doing
	| switches.Doing
	| trundles.Doing
	| tumbles.Doing
	| winds.Doing;
const list = (): List => ({
	blinks,
	blows,
	bumps,
	calls,
	carries,
	charges,
	circles,
	commutes,
	copies,
	crosses,
	dips,
	doors,
	drops,
	ends,
	escalates,
	floods,
	forks,
	glazes,
	grabs,
	guesses,
	hauls,
	laps,
	lays,
	lifts,
	lobs,
	locks,
	loops,
	makes,
	opens,
	passes,
	pipes,
	plays,
	poses,
	queues,
	rattles,
	recites,
	rolls,
	sends,
	shines,
	shops,
	shoves,
	sinks,
	sits,
	splits,
	sprouts,
	starves,
	steams,
	swings,
	switches,
	trundles,
	tumbles,
	winds
});

export type Part = Doing['part'];
type List = { [K in Part['do']]: Rules<Extract<Doing, { part: { do: K } }>> };
/** Put together when it's first needed and not before, because the parts need the rest of the rules, which need this. */
let made: List | undefined;
const all = (): List => (made ??= list());

type Beats = Extract<Doing, { part: Beat }>;
/** What's in the rules of a part. */
type Rules<D extends Doing> = Any<D> & (D extends Beats ? Comes<D> : Stays<D>);
interface Any<D extends Doing> {
	/** What it can say in a file. One that comes and goes says when as well, and that's added to it. */
	shape: Fields<Omit<D['part'], D extends Beats ? 'do' | keyof Beat : 'do'>>;
	/** Anything else that's wrong with one, in words. The room is null if it's on a stretch of line. */
	wrong?: (c: FightContent, part: D['part'], room: Room | null) => string[];
	/** Where it's about to be dangerous, and when: the seconds until it is for anybody standing there, less than nothing while it is, and Infinity if it won't be. Whatever warns her, the bots and the tests all go by this. */
	soon: (s: Sim, here: D, at: At) => number;
	/** What somebody who hasn't worked it out yet would take that to be, if it isn't the same. Only the bots that ignore what a room offers go by this. */
	seems?: (s: Sim, here: D, at: At) => number;
	/** Where she'd do well to be, soonest first, and the seconds until it's too late to. */
	helps?: (s: Sim, here: D) => Help[];
	/** Its hint is to get her to press it, so it says that itself, beforehand. */
	tells?: boolean;
	/** Whether it has growth shut in, so nothing gets out of it and nothing gets in. */
	closes?: (here: D, e: Growth) => boolean;
	/** Whether there's no harm in touching one. */
	tame?: (here: D, e: Growth) => boolean;
	/** It does nothing to her, only to growth. */
	spares?: boolean;
	/** It lets growth in. When everything's stopped it waits too, or it would all come in together afterwards. */
	waits?: boolean;
	/** It throws everybody in the room off their feet, but for whoever's standing still. It's instead of the brakes on the way. */
	jolts?: boolean;
	/** Where growth is off to because of it, or null if that's wherever it usually goes. It gets there the way it gets anywhere, round what's in the way. */
	wants?: (s: Sim, here: D, e: Growth) => At | null;
	/** Where growth steps because of it, or null if it does whatever it usually does. Nothing goes round things for it, so the way has to be clear. */
	walks?: (s: Sim, here: D, e: Growth, dt: number) => [number, number] | null;
	/** It's taking this growth somewhere, so that isn't stuck when it gets no nearer to her. */
	leads?: (e: Growth, here: D) => boolean;
	/** How much of its pace growth has there. */
	slows?: (s: Sim, here: D, e: Growth) => number;
	/** Whether growth of this kind can turn up there yet, by itself or out of a nest. */
	lets?: (s: Sim, here: D, kind: Enemy) => boolean;
	/** Whether nothing in the room has stirred yet. She holds on to what she's wound up then, since there's nothing to let it go at. */
	hushed?: (here: D, fight: Fight) => boolean;
	/** Whether she'd aim at this growth before any that isn't the part's own (1), never (-1), or the way she would at anything (0). */
	aims?: (s: Sim, here: D, e: Growth) => number;
	/** Whether it's down behind something there. She doesn't aim at it then, and what she fires goes over its head. */
	ducks?: (s: Sim, here: D, e: Growth) => boolean;
	/** Whether it's lost sight of her because of it. A nest doesn't spit at somebody it can't see. */
	misses?: (here: D, e: Growth) => boolean;
	/** Whether whatever jumps from one growth to another passes it by. */
	lone?: (e: Growth, here: D) => boolean;
	/** Whether what she sprays gets no further than this spot because of it. */
	stops?: (here: D, at: At) => boolean;
	/** How many times over whatever hits it hurts it there. */
	softens?: (s: Sim, here: D, e: Growth) => number;
	/** Something she could do to it from where she is, and where that is. It's on a button, and `button` in its file is what that says. */
	offers?: (s: Sim, here: D) => At | null;
	/** What the button says now, if that changes. */
	label?: (here: D, fight: Fight) => string;
	/** Whether that's nothing that has to be done now, so the button's only an outline. */
	quiet?: (s: Sim, here: D) => boolean;
	/** She's pressed it. */
	pressed?: (s: Sim, here: D) => void;
	/** Whether that'd do her any good now. Only the bots go by this. */
	worth?: (s: Sim, here: D) => boolean;
	/** Where she has to go and press it first, to get to a spot she can't walk to. Only the bots go by this. */
	past?: (s: Sim, here: D, to: At) => At | null;
	/** How long it'd take her to have something over her that stops whatever's coming down, from a spot on the floor: hold up what she has, or go and get it. Forever if there's nothing. */
	covers?: (s: Sim, here: D, at?: At) => number;
	/** Whether now's the time to be holding that up. Only the bots go by this. */
	raises?: (s: Sim, here: D) => boolean;
	/** How many moments go by in the room in one of hers. Hers don't change, and nor do the part's own. */
	paces?: (s: Sim, here: D) => number;
	/** Whether everything's stopped but her. */
	stills?: (s: Sim, here: D) => boolean;
	/** Whether a hit of hers doesn't land yet. The part sees to it that it does. */
	keeps?: (s: Sim, here: D, e: Growth, damage: number, how: Hit) => boolean;
	/** Once everything else has had its moment, for whatever keeps count of what went on in it. */
	counts?: (s: Sim, here: D) => void;
}
/** What one that comes and goes has. */
interface Comes<D extends Doing> {
	/** It's time to tell her. Returns what to keep track of, or null if there's nowhere for it to happen. */
	start: (s: Sim, here: D) => D['now'];
	/** It happens. */
	comes: (s: Sim, here: D) => void;
	/** What's said this time, if it isn't what it always says. */
	says?: (here: D) => string | undefined;
	/** Every step after that. Returns whether it's over. */
	step: (s: Sim, here: D, dt: number) => boolean;
}
/** What one that's always going has. */
interface Stays<D extends Doing> {
	/** What it keeps track of, as she comes in. With the lights on, it's as it is once the nests are gone. */
	begins: (part: D['part'], lit: boolean) => D['now'];
	/** How it is when she's been out of the room for so many seconds and comes back in. `now` has the id of each growth that was there, by the one it had. A part without this starts again. */
	back?: (here: D, away: number, now: ReadonlyMap<number, number>) => D['now'];
	/** Every step. The lights coming on doesn't stop it, so it has to see to that itself. */
	step: (s: Sim, here: D, dt: number) => void;
}
const rules = ({ do: kind }: Part) => all()[kind] as unknown as Any<Doing> & Comes<Beats> & Partial<Stays<Doing>>;
/** Whether it comes and goes. */
export const beats = (here: Doing): here is Beats => !rules(here.part).begins;

/** What each of them can say in a file. */
export const shapes = () => Object.fromEntries(Object.entries(all()).map(([id, of]) => [id, 'begins' in of ? of.shape : { first: more, every: more, warns: more, says: maybe(word), inside: maybe(share), sounds, ...of.shape }])) as unknown as { [K in Part['do']]: Fields<Omit<Extract<Part, { do: K }>, 'do'>> };
/** What's wrong with one, beyond how it's written. */
export const wrong = (c: FightContent, part: Part, room: Room | null): string[] => [...rules(part).wrong?.(c, part, room) ?? [], ...heard(part).filter((id) => !Object.hasOwn(c.sounds, id)).map((id) => `it sounds like "${id}", and there's no content/sounds/${id}.json.`)];
const heard = (of: object): string[] => Object.entries(of).flatMap(([name, v]) => (name === 'sounds' ? Object.values(v as Noises) : v && typeof v === 'object' && !Array.isArray(v) ? heard(v) : []));

/** What the line does, the way this car has it. */
export const changed = <P extends Part>(part: P, { changes }: Pick<Room, 'changes'>): P => (changes?.[part.do] ? { ...part, ...changes[part.do] } : part);
/** Whether a stretch of line has one of these on a train this full. Most don't mind. */
export const fills = (part: Part, load?: string): boolean => !('loads' in part && part.loads) || part.loads.includes(load ?? '');
/** These parts as she comes in. Where nothing's going to come for her there's only what's always going, and with the lights on that's stopped. */
export const begin = (of: readonly Part[], quiet = false, lit = false): Doing[] => of.flatMap((part) => { const now = rules(part).begins?.(part, lit); return now ? [{ part, now } as Doing] : quiet ? [] : [{ part, wait: (part as Beats['part']).first, turn: 0, left: 0, now: null } as Doing]; });
/** Whether she's been in here already and gone out again. Whatever growth there was is still here, so a part that brings some in as she comes in has done it. */
export const been = ({ run, fight }: Pick<Sim, 'run' | 'fight'>): boolean => !!run.beyond?.rooms[fight.room];
/** Whether there's nothing left here for one that's always going to do. In a room off a station that's once there's nothing left to burn, so she's never kept from going on. */
export const rests = (fight: Fight): boolean => (fight.kind === 'beyond' && !fight.nests) || fight.over === 'lit' || fight.over === 'steady' || fight.lights === 'on' || fight.kind === 'home' || fight.kind === 'stop' || fight.kind === 'passage' || fight.calm || !!fight.back;
/** What's still going once the lights are on, as it is now. */
export const lasting = ({ does }: Fight): Doing[] => does.filter((h) => !beats(h));

/** What's to be kept of these while she's out of the room. */
export const keepsOn = (fight: Fight): Doing[] => lasting(fight).filter((h) => rules(h.part).back);
/** They take up where they'd be by now. */
export function goOn({ fight }: Sim, { for: away, does }: Away, now: ReadonlyMap<number, number>): void { keepsOn(fight).forEach((h, i) => { const was = does[i]; if (was?.part.do === h.part.do) h.now = rules(h.part).back!(was as never, away, now) as never; }); }

/** Whether it's a train or a bus on its way somewhere. */
export const rides = ({ kind }: Pick<Fight, 'kind'>): boolean => kind === 'car' || kind === 'bus';
/** Nothing new starts, or climbs in, this close to the end of a ride. */
export const LAST = 3;
export const ending = ({ kind, left }: Pick<Fight, 'kind' | 'left'>, soon = 0): boolean => rides({ kind }) && left <= LAST + soon;

const told = (here: Doing) => beats(here) && !!here.now && here.left > 0;
/** Whether there's a warning up. She's only ever told about one thing at a time. */
export const warned = ({ braking, does }: Fight): boolean => braking > 0 || does.some(told);
/** Whether one of them jolts the room, and whether she's being told to stand still for it now. */
export const jolts = ({ does }: Fight): boolean => does.some((h) => rules(h.part).jolts);
export const bracing = ({ does }: Fight): boolean => does.some((h) => told(h) && rules(h.part).jolts);
/** Everything that's about to happen to her at a spot, or is happening: the seconds until it does, and whether standing still is enough. With `seems`, it's as somebody would have it who hasn't worked the room out. */
export const soon = (s: Sim, at: At, seems = false): { left: number; still: boolean }[] => s.fight.does.flatMap((h) => { const { spares, jolts, soon, seems: looks } = rules(h.part), left = h.now && !spares ? (seems && looks ? looks : soon)(s, h, at) : Infinity; return left < Infinity ? [{ left, still: !!jolts }] : []; });
/** Everywhere she'd do well to be, if she got there in time. */
export const helps = (s: Sim): Help[] => [...fed(s), ...s.fight.does.flatMap((h) => (h.now && rules(h.part).helps?.(s, h)) || [])];

/** What there is for her to press from where she's standing, and what does it. */
export const offered = (s: Sim): { here: Doing; at: At; button: string; quiet?: boolean } | undefined => { for (const here of s.fight.does) { const at = rules(here.part).offers?.(s, here), button = rules(here.part).label?.(here as never, s.fight) ?? ('button' in here.part ? here.part.button : ''); if (at && typeof button === 'string') return { here, at, button, quiet: rules(here.part).quiet?.(s, here) }; } return undefined; };
/** Presses it. Its file can have a line about what that does, as `hint`. */
export function press(s: Sim, here: Doing): void {
	const { pressed, softens, tells } = rules(here.part), { player: { x, y } } = s.fight;
	pressed?.(s, here);
	if (tells) say(s, { type: 'got', of: here.part.do, x, y });
	else if ('hint' in here.part && here.part.hint && !rests(s.fight)) say(s, { type: 'hint', of: here.part.do, says: here.part.hint, once: !softens, x, y });
}
/** How long until she could have cover from what this does, from there. */
export const covers = (s: Sim, here: Doing, at?: At): number => rules(here.part).covers?.(s, here, at) ?? Infinity;
/** Whether she has something in her hands that'd stop it, whatever it is that's coming. */
export const shielded = (s: Sim): boolean => s.fight.does.some((h) => !!h.now && covers(s, h) < 0.5);
/** Whether she'd do well to be holding that up now. */
export const raises = (s: Sim): boolean => s.fight.does.some((h) => !!h.now && !!rules(h.part).raises?.(s, h));
export const worth = (s: Sim, here: Doing): boolean => !!rules(here.part).worth?.(s, here);
/** Where she has to press something before she can get to that spot, or null if she can just walk there. */
export const past = (s: Sim, to: At): At | null => { for (const h of s.fight.does) { const at = rules(h.part).past?.(s, h, to); if (at) return at; } return null; };

/** Where growth is off to because of what the room does. */
export const wants = (s: Sim, e: Growth): At | null => { for (const h of s.fight.does) { const to = rules(h.part).wants?.(s, h, e); if (to) return to; } return null; };
/** Where growth steps because of what the room does, whether that's taking it somewhere, and how much of its pace it has where it is. */
export function walks(s: Sim, e: Growth, dt: number): [number, number] | null { for (const h of s.fight.does) { const to = rules(h.part).walks?.(s, h, e, dt); if (to) return to; } return null; }
/** Whether what the room does has growth shut in. */
export const closes = ({ fight }: Pick<Sim, 'fight'>, e: Growth): boolean => fight.does.some((h) => rules(h.part).closes?.(h, e));
export const led = ({ fight }: Sim, e: Growth): boolean => fight.does.some((h) => rules(h.part).leads?.(e, h));
/** Whether a part has a say in when she aims at it. More than nothing puts it before anything else, and the most goes first. Less than nothing leaves it out. */
export const aimed = (s: Sim, e: Growth): number => { for (const h of s.fight.does) { const n = rules(h.part).aims?.(s, h, e); if (n) return n; } return 0; };
/** Whether growth of this kind can turn up in the room yet. */
export const lets = (s: Sim, kind: Enemy): boolean => s.fight.does.every((h) => rules(h.part).lets?.(s, h, kind) ?? true);
/** Whether something in the room keeps it from hurting her when she touches it. */
export const tame = ({ fight }: Pick<Sim, 'fight'>, e: Growth): boolean => fight.does.some((h) => rules(h.part).tame?.(h, e));
/** Whether nothing in the room has stirred yet. */
export const hushed = ({ fight }: Pick<Sim, 'fight'>): boolean => fight.does.some((h) => rules(h.part).hushed?.(h, fight));
/** Whether one of them stops what she sprays there. */
export const stopped = ({ fight }: Pick<Sim, 'fight'>, at: At): boolean => fight.does.some((h) => !!h.now && !!rules(h.part).stops?.(h, at));
/** Whether it's down behind a part of the room, so what she fires goes over it. */
export const ducked = (s: Sim, e: Growth): boolean => s.fight.does.some((h) => !!rules(h.part).ducks?.(s, h, e));
/** Whether it's lost sight of her because of what the room does. */
export const misses = ({ fight }: Pick<Sim, 'fight'>, e: Growth): boolean => fight.does.some((h) => !!rules(h.part).misses?.(h, e));
/** Whichever growth a jump from one to another passes by. */
export const loners = (s: Sim): number[] => s.fight.growth.filter((e) => s.fight.does.some((h) => !!rules(h.part).lone?.(e, h))).map((e) => e.id);
export const slows = (s: Sim, e: Growth): number => s.fight.does.reduce((share, h) => share * (rules(h.part).slows?.(s, h, e) ?? 1), 1);
/** How many times over a hit hurts growth because of where it is. */
export const softens = (s: Sim, e: Growth): number => s.fight.does.reduce((times, h) => times * (rules(h.part).softens?.(s, h, e) ?? 1), 1);

/** How many moments go by for everything but her in this one. */
export const paces = (s: Sim): number => s.fight.does.reduce((all, h) => all * (rules(h.part).paces?.(s, h) ?? 1), 1);
/** Whether everything in the room has stopped but her. */
export const stills = (s: Sim): boolean => s.fight.does.some((h) => !!rules(h.part).stills?.(s, h));
/** Whether something in the room puts off what she's just hit. */
export const kept = (s: Sim, e: Growth, damage: number, how: Hit): boolean => s.fight.does.some((h) => !!rules(h.part).keeps?.(s, h, e, damage, how));
/** One moment of whatever's always going, even once it's over. With `pacing`, that's only what says how fast the rest goes. */
export function always(s: Sim, dt: number, pacing = false): void { for (const here of s.fight.does) if (!beats(here) && !!rules(here.part).paces === pacing) rules(here.part).step(s, here as never, rules(here.part).waits ? clock(s.fight, dt) : dt); }
/** One moment of whatever comes and goes. */
export function parts(s: Sim, dt: number): void {
	const { fight } = s, does = fight.does.filter(beats);
	for (const here of does) {
		const { part } = here;
		if (here.now || doors.stuck(fight) || (here.wait -= dt) > 0 || warned(fight) || ending(fight, part.warns)) continue;
		here.now = rules(part).start(s, here);
		if (!here.now) continue;
		const says = rules(part).says?.(here) ?? part.says;
		Object.assign(here, { wait: part.every, left: part.warns, turn: here.turn + 1 });
		noise(s, part.sounds?.warns, fight.player);
		if (says) say(s, { type: 'voice', says, x: fight.player.x, y: fight.player.y });
	}
	for (const here of does) if (here.now) {
		const before = here.left, { comes, step } = rules(here.part), { sounds } = here.part;
		here.left -= dt;
		if (before > 0) { if (here.left <= 0) { comes(s, here); noise(s, sounds?.comes, fight.player); } } else if (step(s, here, dt)) { here.now = null; noise(s, sounds?.over, fight.player); }
	}
	for (const here of fight.does) rules(here.part).counts?.(s, here);
}
