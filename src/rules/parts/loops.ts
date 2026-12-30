import { more, sounds } from '../../content/shape.ts';
import { toFind } from '../beyond.ts';
import { bossOf, slain } from '../boss.ts';
import type { FightContent, Room } from '../content.ts';
import { noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Sim } from '../state.ts';

/**
 * A train with nobody driving goes round and round outside the back wall, and slows to a stand at a ramp each time. `at` is where that is, `every` how long it takes to come round
 * again and `stays` how long it stands there. While it does she can get on. Once whatever has it is dead it doesn't go anywhere.
 */
export interface Loops { do: 'loops'; at: number; every: number; stays: number; sounds?: Noises }
/** How many seconds it is since it last came to a stand. */
export interface Looping { since: number }
export type Doing = Always<Loops, Looping>;

export const shape = { at: more, every: more, stays: more, sounds };
/** How long it takes to come in, and to get away again. */
export const COMES = 3.2;
export function wrong(_: FightContent, { at, every, stays }: Loops, room: Room | null): string[] {
	return [
		...(!room ? ['a train that goes round goes by a room, and not along a stretch of line.'] : at > room.width ? ['its ramp is outside it.'] : []),
		...(every < stays + COMES * 2 ? ['it\'s back before it\'s gone.'] : [])
	];
}
/** It's on the far side of the wall. */
export const spares = true;
export const soon = (): number => Infinity;

/** She sees it come in, whenever she gets there. */
export const begins = ({ every }: Loops): Looping => ({ since: every - COMES * 1.4 });
const loops = ({ does }: Pick<Sim['fight'], 'does'>): Doing | undefined => does.find((h): h is Doing => h.part.do === 'loops');
/** Whether it's hers, or whatever had it is dead. */
export const rests = ({ content, run }: Pick<Sim, 'content' | 'run'>): boolean => { const place = run.beyond?.place, boss = place && bossOf(content, place); return !!boss && slain(run, place!, boss); };
/** Whether there's anything aboard for her: whatever has it, or what that had. */
export const wanted = (s: Pick<Sim, 'content' | 'run'>): boolean => !rests(s) || !!toFind(s.content, s.run);
/** Whether it's standing at the ramp, so she can get on. */
export function atRamp(s: Pick<Sim, 'content' | 'run' | 'fight'>): boolean { const here = loops(s.fight); return !here || rests(s) || here.now.since < here.part.stays; }

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	if (rests(s)) return;
	const was = now.since;
	now.since += dt;
	if (was < part.every - COMES && now.since >= part.every - COMES) noise(s, part.sounds?.warns, { x: part.at, y: s.fight.top });
	if (was < part.stays && now.since >= part.stays) noise(s, part.sounds?.over, { x: part.at, y: s.fight.top });
	if (now.since < part.every) return;
	now.since -= part.every;
	noise(s, part.sounds?.comes, { x: part.at, y: s.fight.top });
}
