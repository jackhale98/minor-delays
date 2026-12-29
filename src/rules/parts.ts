import { type Fields, maybe, more, share, word } from '../content/shape.ts';
import type { FightContent, Room } from './content.ts';
import { say } from './hits.ts';
import * as doors from './parts/doors.ts';
import * as passes from './parts/passes.ts';
import type { Fight, Sim } from './state.ts';

// What a room does of its own accord, whoever's in it. Its file lists the parts in `does`, and so can a stretch of line in places.json for
// the cars that go along it. Any part works in any kind of room. There's always a warning, and nothing traps her or stops a trip from ending.

type At = { x: number; y: number };
/** When something that comes and goes does: how many seconds in it starts, and how long from one to the next. `warns` is how long she has once she's been told, and `says` what the train says then. */
export interface Beat { first: number; every: number; warns: number; says?: string; /** On a ride, only this much of the usual lot comes up in the car, because more gets in some other way. */ inside?: number }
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

// The list of them. A new part is a file here in parts/, one in drawing/parts/, one in tests/parts/, and a line in each of these two.
export type Doing = doors.Doing | passes.Doing;
const list = (): List => ({ doors, passes });

export type Part = Doing['part'];
type List = { [K in Part['do']]: Rules<Extract<Doing, { part: { do: K } }>> };
/** Put together when it's first needed and not before, because the parts need the rest of the rules, which need this. */
let made: List | undefined;
const all = (): List => (made ??= list());

/** What's in the rules of a part. */
interface Rules<D extends Doing> {
	/** What it can say in a file, besides when. */
	shape: Fields<Omit<D['part'], 'do' | keyof Beat>>;
	/** Anything else that's wrong with one, in words. The room is null if it's on a stretch of line. */
	wrong?: (c: FightContent, part: D['part'], room: Room | null) => string[];
	/** It's time to tell her. Returns what to keep track of, or null if there's nowhere for it to happen. */
	start: (s: Sim, here: D) => D['now'];
	/** It happens. */
	comes: (s: Sim, here: D) => void;
	/** What's said this time, if it isn't what it always says. */
	says?: (here: D) => string | undefined;
	/** Every step after that. Returns whether it's over. */
	step: (s: Sim, here: D, dt: number) => boolean;
	/** Where it's about to be dangerous, and when: the seconds until it is for anybody standing there, less than nothing while it is, and Infinity if it won't be. Whatever warns her, the bots and the tests all go by this. */
	soon: (s: Sim, here: D, at: At) => number;
	/** It does nothing to her, only to growth. */
	spares?: boolean;
	/** It throws everybody in the room off their feet, but for whoever's standing still. It's instead of the brakes on the way. */
	jolts?: boolean;
}
const rules = ({ do: kind }: Part) => all()[kind] as unknown as Rules<Doing>;

/** What each of them can say in a file. */
export const shapes = () => Object.fromEntries(Object.entries(all()).map(([id, { shape }]) => [id, { first: more, every: more, warns: more, says: maybe(word), inside: maybe(share), ...shape }])) as unknown as { [K in Part['do']]: Fields<Omit<Extract<Part, { do: K }>, 'do'>> };
/** What's wrong with one, beyond how it's written. */
export const wrong = (c: FightContent, part: Part, room: Room | null): string[] => rules(part).wrong?.(c, part, room) ?? [];

/** These parts as she comes in. */
export const begin = (of: readonly Part[]): Doing[] => of.map((part) => ({ part, wait: part.first, turn: 0, left: 0, now: null }) as Doing);

/** Whether it's a train or a bus on its way somewhere. */
export const rides = ({ kind }: Pick<Fight, 'kind'>): boolean => kind === 'car' || kind === 'bus';
/** Nothing new starts, or climbs in, this close to the end of a ride. */
export const LAST = 3;
export const ending = ({ kind, left }: Pick<Fight, 'kind' | 'left'>, soon = 0): boolean => rides({ kind }) && left <= LAST + soon;

const told = (here: Doing) => !!here.now && here.left > 0;
/** Whether there's a warning up. She's only ever told about one thing at a time. */
export const warned = ({ braking, does }: Fight): boolean => braking > 0 || does.some(told);
/** Whether one of them jolts the room, and whether she's being told to stand still for it now. */
export const jolts = ({ does }: Fight): boolean => does.some((h) => rules(h.part).jolts);
export const bracing = ({ does }: Fight): boolean => does.some((h) => told(h) && rules(h.part).jolts);
/** Everything that's about to happen to her at a spot, or is happening: the seconds until it does, and whether standing still is enough. */
export const soon = (s: Sim, at: At): { left: number; still: boolean }[] => s.fight.does.flatMap((h) => { const { spares, jolts } = rules(h.part), left = h.now && !spares ? rules(h.part).soon(s, h, at) : Infinity; return left < Infinity ? [{ left, still: !!jolts }] : []; });

/** One moment of all of them. */
export function parts(s: Sim, dt: number): void {
	const { fight } = s;
	for (const here of fight.does) {
		const { part } = here;
		if (here.now || doors.stuck(fight) || (here.wait -= dt) > 0 || warned(fight) || ending(fight, part.warns)) continue;
		here.now = rules(part).start(s, here);
		if (!here.now) continue;
		const says = rules(part).says?.(here) ?? part.says;
		Object.assign(here, { wait: part.every, left: part.warns, turn: here.turn + 1 });
		if (says) say(s, { type: 'voice', says, x: fight.player.x, y: fight.player.y });
	}
	for (const here of fight.does) if (here.now) {
		const before = here.left, { comes, step } = rules(here.part);
		here.left -= dt;
		if (before > 0) { if (here.left <= 0) comes(s, here); } else if (step(s, here, dt)) here.now = null;
	}
}
