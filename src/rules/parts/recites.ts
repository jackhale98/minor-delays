import { list, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { apart, noise, say } from '../hits.ts';
import { type Always, type Noises, rests } from '../parts.ts';
import type { Sim } from '../state.ts';

type At = { x: number; y: number };
/** An old recording that's still in the machine. Once there's nothing left to fight she can play it from within `reach` of `at`, as often as she likes, and it takes this many seconds. `source` is where what it `says` can be checked. */
export interface Recites { do: 'recites'; at: number[]; reach: number; button: string; says: string; source: string; lasts: number; sounds?: Noises }
/** The seconds of it there are left. */
export interface Tape { left: number }
export type Doing = Always<Recites, Tape>;

export const shape = { at: list(number, 2), reach: more, button: word, says: word, source: word, lasts: more, sounds };
const spot = ({ at: [x = 0, y = 0] }: Recites): At => ({ x, y });
export function wrong(_: FightContent, part: Recites, r: Room | null): string[] {
	const { x, y } = spot(part);
	return !r ? ['a recording plays in a room, and not along a stretch of line.'] : x < 0 || x > r.width || y < r.top || y > r.bottom ? ['where she plays its recording from is off the floor.'] : [];
}
/** It never does anything to anybody. */
export const spares = true;
export const soon = (): number => Infinity;

export const begins = (): Tape => ({ left: 0 });
export const back = ({ now }: Doing, away: number): Tape => ({ left: Math.max(0, now.left - away) });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	if (now.left <= 0) return;
	now.left = Math.max(0, now.left - dt);
	if (!now.left) noise(s, part.sounds?.over, spot(part));
}
export const offers = ({ fight }: Sim, { part, now }: Doing): At | null => (rests(fight) && !fight.over && now.left <= 0 && apart(fight.player, spot(part)) <= part.reach ? spot(part) : null);
export function pressed(s: Sim, { part, now }: Doing): void {
	const at = spot(part);
	now.left = part.lasts;
	noise(s, part.sounds?.comes, at);
	say(s, { type: 'voice', says: part.says, for: part.lasts, ...at });
}
