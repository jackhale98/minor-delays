import { fields, list, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { climbIn } from '../growth.ts';
import { clamp, noise, say } from '../hits.ts';
import { type Beat, ending, type On, warned } from '../parts.ts';
import { between, random } from '../random.ts';
import type { Fight, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

/** A star goes from one numbered spot to the next, and then it's gone, and she has to remember where. `at` is how far along the spots are, and with none of its own it's at the doors. It moves from the first to the second of `hops` times, once more each round, and each takes `hop` seconds. Then she has `thinks` seconds, and whichever she's within `near` of is her answer. If it's `right` she gets so many cells, and if it's `wrong` that many growth get in there. */
export interface Guesses extends Beat { do: 'guesses'; at?: number[]; hops: number[]; hop: number; thinks: number; near: number; asks?: string; right: Tells & { gives: number }; wrong: Tells & { lets: number }; moves?: string }
/** What's said, and what's heard. */
interface Tells { says?: string; sound?: string }
/** Which spot it's at and which it was at before, how many times it has still to move, how long until the next thing happens, and what that is. Then what she said. */
export interface Round { at: number; was: number; hops: number; left: number; doing: 'moves' | 'asks' | 'tells'; pick: number | null; /** Something that hasn't been said yet, because she was being warned of something else. */ says?: string }
export type Doing = On<Guesses, Round>;

const tells = { says: maybe(word), sound: maybe(word) };
export const shape = { at: maybe(list(more, 2)), hops: list(whole, 2), hop: more, thinks: more, near: more, asks: maybe(word), right: fields<Guesses['right']>({ ...tells, gives: whole }), wrong: fields<Guesses['wrong']>({ ...tells, lets: whole }), moves: maybe(word) };
export const wrong = (c: FightContent, { at, hops: [least = 0, most = 0] }: Guesses, room: Room | null): string[] => [
	...(least > most ? ['it says how often it moves with the least first.'] : []),
	...(!at && (!room || room.kind !== 'car' || !Object.values(c.fleets).some((f) => f.doors)) ? ['it hasn\'t any doors to go by, so it has to say where it\'s "at".'] : []),
	...(room && at?.some((x) => x > room.width) ? ['one of its spots is outside it.'] : [])
];
/** It never does anything to her itself. */
export const spares = true;
export const soon = (): number => Infinity;
/** Where the star went, for as long as she has to get there. */
export const helps = ({ fight }: Sim, { part, now }: Doing) => (now?.doing === 'asks' ? [{ x: spots(fight, part)[now.at]!, y: fight.top + FLOOR, left: now.left }] : []);

/** How long the answer's up for, and how far down the floor from the wall the prize is, and the middle of a spot. */
const TELLS = 1.8, PRIZE = 42, FLOOR = 52;

export const spots = (fight: Pick<Fight, 'exits'>, { at }: Guesses): number[] => at ?? fight.exits;
/** Which one she's by, or none. */
export function by(fight: Pick<Fight, 'exits' | 'player'>, part: Guesses): number | null {
	const all = spots(fight, part), i = all.reduce((best, x, i) => (Math.abs(x - fight.player.x) < Math.abs(all[best]! - fight.player.x) ? i : best), 0);
	return all.length && Math.abs(all[i]! - fight.player.x) < part.near ? i : null;
}
const moves = ({ hops: [least = 1, most = 1] }: Guesses, turn: number): number => Math.min(most, least + turn);
const tell = (s: Sim, r: Round, says: string | undefined, sound?: string) => { r.says = says; noise(s, sound, s.fight.player); };

/** Only if there's time to finish it. */
export function start(s: Sim, { part, turn }: Doing): Round | null {
	const { fight, run } = s, many = spots(fight, part).length, hops = moves(part, turn);
	if (many < 2 || ending(fight, part.warns + hops * part.hop + part.thinks + 1)) return null;
	const at = Math.floor(random(run) * many);
	return { at, was: at, hops, left: 0, doing: 'moves', pick: null };
}
export function comes(): void {}
export function step(s: Sim, { part, now }: Doing, dt: number): boolean {
	const { fight, run } = s, r = now!, all = spots(fight, part);
	if (r.says && !warned(fight)) { say(s, { type: 'voice', says: r.says, x: fight.player.x, y: fight.player.y }); r.says = undefined; }
	if ((r.left -= dt) > 0) return false;
	if (r.doing === 'moves' && r.hops > 0) {
		// Anywhere but where it is.
		const to = Math.floor(random(run) * (all.length - 1));
		Object.assign(r, { was: r.at, at: to >= r.at ? to + 1 : to, hops: r.hops - 1, left: part.hop });
		noise(s, part.moves, { x: all[r.at]!, y: fight.top });
	} else if (r.doing === 'moves') {
		Object.assign(r, { was: r.at, doing: 'asks', left: part.thinks });
		tell(s, r, part.asks);
	} else if (r.doing === 'asks') {
		Object.assign(r, { doing: 'tells', left: TELLS, pick: by(fight, part) });
		if (r.pick === null) return false;
		const x = all[r.pick]!, y = fight.top + PRIZE, won = r.pick === r.at, { right, wrong } = part;
		tell(s, r, won ? right.says : wrong.says, won ? right.sound : wrong.sound);
		if (won) for (let i = 0; i < right.gives; i++) fight.hearts.push({ x: clamp(x + (i - (right.gives - 1) / 2) * 18, WALL + 8, fight.width - WALL - 8), y, left: 10 });
		else for (let i = 0; i < wrong.lets; i++) climbIn(s, clamp(x + between(run, -8, 8), WALL + 8, fight.width - WALL - 8), fight.top + 7);
	} else return true;
	return false;
}
