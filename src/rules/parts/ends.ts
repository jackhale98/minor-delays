import { list, maybe, more, share, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent } from '../content.ts';
import { climbIn } from '../growth.ts';
import { noise, say } from '../hits.ts';
import { type Always, ending, type Noises, rests, warned } from '../parts.ts';
import type { Fight, Sim } from '../state.ts';

/**
 * The doors to the next cars, one at each end of this one. Every so often whatever doesn't fit in there shoves them both open and `each` come in at either end, one every `comes` seconds, and then they swing to. They're thumped on for `knocks` seconds first.
 * Whoever has the key can lock one, and nothing gets in at that end until she wants the padlock back. It never hurts her, and she isn't going through them herself.
 */
export interface Ends { do: 'ends'; /** Only when the real train's this full. */ loads?: string[]; first: number; every: number; knocks: number; each: number; comes: number; /** This much of the usual lot comes up in the car, because the rest gets in here. */ inside?: number; says?: string; sounds?: Noises }
/** Seconds until they're shoved open, and how many have still to come at each end once they are. `next` is how long until another does. `told` is once she's been warned, and `said` once the train has said something about it, which it does once a ride. */
export interface Shoved { wait: number; open: boolean; left: number; next: number; told: boolean; said: boolean }
export type Doing = Always<Ends, Shoved>;

export const shape = { loads: maybe(list(word, 1)), first: more, every: more, knocks: more, each: whole, comes: more, inside: maybe(share), says: maybe(word), sounds };
export const wrong = (c: FightContent, { loads = [], first, every, knocks, each, comes }: Ends): string[] => [
	...loads.filter((load) => !Object.hasOwn(c.shifts.loads, load)).map((load) => `its end doors are for a train that's "${load}", and there's no such load in shifts.json.`),
	...(first < knocks || every < knocks + each * comes ? ['its end doors would have to open again before they\'ve been shut and warned about.'] : [])
];
/** Nothing it does is to her. */
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** Where they are down the room, out of 1, and how far to each side of that they go. Anything on its way up nearer the end than `deep` is coming through one, as a wave never comes up that near. `steps` is how far in it gets. */
export const DOOR = { at: 0.45, half: 24, deep: 20, steps: 13 };
/** How near one she has to be to lock it. It's far enough that she sees the button while there's still time to use it. */
export const NEAR = 84;

export const begins = ({ first }: Ends): Shoved => ({ wait: first, open: false, left: 0, next: 0, told: false, said: false });

/** The end doors of the car she's in, if they do that here. */
export const ends = ({ does }: Pick<Fight, 'does'>): Doing | undefined => does.find((h): h is Doing => h.part.do === 'ends');
export const middle = ({ top, bottom }: Pick<Fight, 'top' | 'bottom'>): number => top + (bottom - top) * DOOR.at;
/** Where each of them is along the room, and whether that one's locked. */
export const both = ({ width, key }: Pick<Fight, 'width' | 'key'>): { x: number; shut: boolean }[] => [0, width].map((x) => ({ x, shut: key?.on === 'end' && key.x === x }));
/** The one she's near enough to lock. */
export const byEnd = (fight: Fight): number | undefined => (ends(fight) ? both(fight).find(({ x, shut }) => !shut && Math.abs(x - fight.player.x) < NEAR)?.x : undefined);
/** The ends where something's coming in, or about to. */
export const crowded = (fight: Fight): number[] => { const now = ends(fight)?.now; return now && (now.open || now.told) ? both(fight).flatMap(({ x, shut }) => (shut ? [] : [x])) : []; };

/** The end something's coming in at, if it is. */
export const comesAt = (fight: Fight, m: { x: number; y: number }): number | undefined => (ends(fight) && Math.abs(m.y - middle(fight)) <= DOOR.half ? both(fight).find(({ x }) => Math.abs(m.x - x) < DOOR.deep)?.x : undefined);

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, { player: p } = fight, y = middle(fight);
	const shuts = () => { Object.assign(now, { open: false, told: false, left: 0, wait: part.every }); noise(s, part.sounds?.over, p); };
	if (fight.over || rests(fight)) { if (now.open) shuts(); return; }
	// What was on its way in at one she's just locked is still out there.
	const locked = both(fight).find(({ shut }) => shut);
	if (locked) fight.coming = fight.coming.filter((m) => comesAt(fight, m) !== locked.x);
	if (now.open) {
		if ((now.next -= dt) > 0) return;
		if (now.left <= 0) return shuts();
		now.left--;
		now.next = part.comes;
		for (const { x, shut } of both(fight)) if (!shut) climbIn(s, Math.abs(x - DOOR.steps), y + (now.left % 2 ? -1 : 1) * DOOR.half / 3, [], false, true);
		return;
	}
	// One thing at a time, and nothing new near the end of a ride.
	if (!now.told && now.wait - dt <= part.knocks && (warned(fight) || ending(fight, part.knocks + part.each * part.comes))) return;
	now.wait -= dt;
	if (!now.told && now.wait <= part.knocks) {
		now.told = true;
		noise(s, part.sounds?.warns, p);
		if (part.says && !now.said) { now.said = true; say(s, { type: 'voice', says: part.says, x: p.x, y: p.y }); }
	}
	if (now.wait <= 0) { Object.assign(now, { open: true, told: false, left: part.each, next: 0, wait: part.every }); noise(s, part.sounds?.comes, p); }
}
