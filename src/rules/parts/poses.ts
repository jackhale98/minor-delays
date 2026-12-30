import { amount, list, more, sounds, word } from '../../content/shape.ts';
import type { FightContent } from '../content.ts';
import { aloft } from '../habits.ts';
import { apart, noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { parted } from '../surroundings.ts';

/** Growth of these `kinds` stands stock still while she's facing it from this near, `sees`, with nothing in the way that'd stop a shot, and for `waits` seconds more. The rest of the time it goes this much faster than it would, `quick`. */
export interface Poses { do: 'poses'; kinds: string[]; sees: number; waits: number; quick: number; sounds?: Noises }
/** Who's standing still, and how much longer they'll go on for if she's looked away. */
export interface Posing { still: { id: number; left: number }[] }
export type Doing = Always<Poses, Posing>;

export const shape = { kinds: list(word, 1), sees: more, waits: amount, quick: more, sounds };
export const wrong = (c: FightContent, { kinds }: Poses): string[] => kinds.filter((id) => !Object.hasOwn(c.enemies, id)).map((id) => `"${id}" stands still while she's looking, and there's no content/enemies/${id}.json.`);
/** It never does anything to her itself. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far behind her she can still see, so it doesn't matter which side of her something right in front is on. */
const CORNER = 8;
const would = (s: Sim, { part }: Doing, e: Growth): boolean => part.kinds.includes(e.kind) && e.health > 0 && !e.asleep && e.stun <= 0 && !aloft(s, e) && !s.content.enemies[e.kind]!.rooted;
const seen = (s: Sim, { part }: Doing, e: Growth): boolean => { const { player: p } = s.fight; return (e.x - p.x) * p.face > -CORNER && apart(e, p) < part.sees && !parted(s, p, e); };

/** Whether it's standing still. */
export const posing = ({ now }: Doing, e: Growth): boolean => now.still.some(({ id }) => id === e.id);
export const begins = (): Posing => ({ still: [] });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, was = now.still;
	now.still = fight.growth.filter((e) => would(s, here, e)).flatMap((e) => {
		const left = fight.over ? 0 : seen(s, here, e) ? part.waits : (was.find(({ id }) => id === e.id)?.left ?? 0) - dt;
		return left > 0 ? [{ id: e.id, left }] : [];
	});
	const stops = now.still.find(({ id }) => !was.some((o) => o.id === id));
	if (stops) noise(s, part.sounds?.comes, fight.growth.find((e) => e.id === stops.id)!);
}
export const slows = (s: Sim, here: Doing, e: Growth): number => (posing(here, e) ? 0 : would(s, here, e) ? here.part.quick : 1);
export const leads = (e: Growth, here: Doing): boolean => posing(here, e);
