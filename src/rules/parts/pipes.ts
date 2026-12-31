import { fields, list, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { bring, crowd, mix } from '../growth.ts';
import { noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import { pick } from '../random.ts';
import type { Fight, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

/**
 * Pipes in the back wall with growth in them. Nothing happens until something starts the pumps. Then one after another they shake for `warns` seconds and out it comes, one from the next pipe `every` so many seconds,
 * `many` in all. While they're running, a hose in here never runs out. They stop once she's left the room, and go on with the rest when she's back.
 */
export interface Pipes { do: 'pipes'; /** Where each of them is along the wall. */ at: number[]; many: number; every: number; warns: number; sounds?: Noises & { starts?: string } }
/** Whether the pumps are running, how many are still to come, seconds until the next, and which pipe that's out of. */
export interface Pumping { on: boolean; left: number; next: number; from: number }
export type Doing = Always<Pipes, Pumping>;

export const shape = { at: list(more, 1), many: whole, every: more, warns: more, sounds: maybe(fields<NonNullable<Pipes['sounds']>>({ starts: maybe(word), warns: maybe(word), comes: maybe(word), over: maybe(word) })) };
export const wrong = (_: FightContent, { at, every, warns }: Pipes, room: Room | null): string[] => [
	...(room && at.some((x) => x < WALL || x > room.width - WALL) ? ['one of its pipes is past the end of the wall.'] : []),
	...(warns > every ? ['a pipe would have to shake before the last one\'s done.'] : [])
];
/** What comes out of them can hurt her, and they can't. */
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** How many can be about before the next holds off, and how hard one's thrown out. */
const FULL = 9, THROWN = 210;
/** How long it is before the first of them, once the pumps start. */
const STARTS = 1.4;

export const begins = ({ many }: Pipes): Pumping => ({ on: false, left: many, next: STARTS, from: 0 });
/** With some still to come they start up again as she comes back in. */
export const back = ({ part, now }: Doing): Pumping => (!now.on ? { ...begins(part), left: now.left } : { ...now, on: now.left > 0, next: STARTS });
/** Starts the pumps. */
export function flows(s: Sim): void { for (const h of s.fight.does) if (h.part.do === 'pipes') { h.now = { ...begins(h.part), on: true }; noise(s, h.part.sounds?.starts, s.fight.player); } }
/** Whether there's water in the pipes, so whatever she has hold of can't run dry. */
export const running = ({ does }: Pick<Fight, 'does'>): boolean => does.some((h) => h.part.do === 'pipes' && !!(h as Doing).now.on);
/** The pipe something's about to come out of, and how far on it is, out of 1. */
export const shakes = ({ part, now }: Doing): { x: number; far: number } | null => (now.on && now.left > 0 && now.next < part.warns ? { x: part.at[now.from]!, far: 1 - Math.max(0, now.next) / part.warns } : null);

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, run } = s;
	if (!now.on || now.left <= 0 || fight.over) return;
	const was = now.next, x = part.at[now.from]!, y = fight.top + 8;
	// With the room full it waits, before anything's shaking.
	if (was >= part.warns && was - dt < part.warns) { if (crowd(s, [...fight.growth.filter((e) => !e.asleep), ...fight.coming]) >= FULL) return; noise(s, part.sounds?.warns, { x, y }); }
	if ((now.next -= dt) > 0) return;
	const kind = pick(run, mix(s));
	if (kind) bring(s, kind, x, y, { stun: 0.55, vy: THROWN });
	noise(s, part.sounds?.comes, { x, y });
	Object.assign(now, { left: now.left - 1, next: part.every, from: (now.from + 1) % part.at.length });
	if (!now.left) noise(s, part.sounds?.over, { x, y });
}
