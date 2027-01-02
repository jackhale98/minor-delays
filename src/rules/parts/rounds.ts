import { amount, fields, list, maybe, more, number, share, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { apart, clamp, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { parted } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Passages in a loop, all of them downhill, with a wall in the middle. `around` is the line down the middle of them, and everybody goes round it the one way, which is clockwise. The nests are on carts that roll by themselves at `pace`,
 * `apart` from each other, and the first of them starts `starts` of the way round. What they let out goes on ahead of them, `hurries` times as fast as it usually walks, until it comes up behind her. It only goes for her once she's ahead of it, within `sees`.
 * Only this much of a hit gets into a nest from the `front`, and all of it from behind. Each nest that goes makes the rest `lighter`, by that share of their pace. `draws` is the cart with a nest on it, and `draft` is where there's air coming in.
 */
export interface Rounds { do: 'rounds'; draws: string; around: number[]; pace: number; apart: number; starts: number; sees: number; hurries: number; front: number; lighter: number; draft?: At; sounds?: Noises }
/** How far round each nest is, by its id, and how far round she is. */
export interface Rounding { at: Record<number, number>; her: number }
export type Doing = Always<Rounds, Rounding>;
export const shape = { draws: word, around: list(amount, 4), pace: more, apart: more, starts: amount, sees: more, hurries: more, front: share, lighter: number, draft: maybe(fields<At>({ x: amount, y: amount })), sounds };
export function wrong(_: FightContent, { around }: Rounds, room: Room | null): string[] {
	if (!room) return ['passages go in a room, and not along a stretch of line.'];
	const [l = 0, t = 0, r = 0, b = 0] = around;
	return [...(l >= r || t >= b ? ['its way round needs its left and top first, and then its right and bottom.'] : []), ...(l < 0 || r > room.width || t < room.top || b > room.bottom ? ['its way round has to be on the floor.'] : [])];
}
export const spares = true;
export const soon = (): number => Infinity;

/** Which way somebody's going, by which passage they're in. */
export type Way = 'right' | 'down' | 'left' | 'up';
const WAYS: readonly Way[] = ['right', 'down', 'left', 'up'];
const sides = ({ around: [l = 0, t = 0, r = 0, b = 0] }: Rounds) => ({ l, t, r, b, w: r - l, h: b - t });
export const long = (part: Rounds): number => { const { w, h } = sides(part); return 2 * (w + h); };
const wrap = (part: Rounds, far: number): number => ((far % long(part)) + long(part)) % long(part);
/** Somewhere on the way round, by how far along it is from the top left. */
export function spot(part: Rounds, far: number): At {
	const { l, t, r, b, w, h } = sides(part), u = wrap(part, far);
	return u < w ? { x: l + u, y: t } : u < w + h ? { x: r, y: t + u - w } : u < 2 * w + h ? { x: r - (u - w - h), y: b } : { x: l, y: b - (u - 2 * w - h) };
}
/** How far round the nearest bit of it is from anywhere. */
export function along(part: Rounds, { x, y }: At): number {
	const { l, t, r, b, w, h } = sides(part), cx = clamp(x, l, r), cy = clamp(y, t, b), all: [number, number][] = [[Math.abs(y - t), cx - l], [Math.abs(x - r), w + cy - t], [Math.abs(y - b), w + h + r - cx], [Math.abs(x - l), 2 * w + h + b - cy]];
	return wrap(part, all.reduce((best, one) => (one[0] < best[0] ? one : best))[1]);
}
export function wayAt(part: Rounds, far: number): Way { const { w, h } = sides(part), u = wrap(part, far); return WAYS[u < w ? 0 : u < w + h ? 1 : u < 2 * w + h ? 2 : 3]!; }
/** How far on from there it is to somewhere, going the way everybody goes. */
export const onTo = (part: Rounds, from: number, to: number): number => wrap(part, to - from);

export const begins = (): Rounding => ({ at: {}, her: 0 });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, { sounds: made } = part;
	now.her = along(part, fight.player);
	if (rests(fight)) return;
	const nests = fight.growth.filter((e) => e.nest);
	for (const e of nests) if (now.at[e.id] === undefined) { const all = Object.values(now.at); now.at[e.id] = all.length ? Math.min(...all) - part.apart : part.starts; }
	for (const [id, far] of Object.entries(now.at)) {
		const e = nests.find((n) => n.id === +id), pace = part.pace * (1 + part.lighter * (Object.keys(now.at).length - nests.length)), to = far + pace * dt;
		now.at[+id] = to;
		if (!e) continue;
		Object.assign(e, spot(part, to));
		if (wayAt(part, far) !== wayAt(part, to)) noise(s, made?.comes, e);
	}
}
/** How far ahead of somebody she is. */
const ahead = ({ part, now }: Doing, e: At): number => onTo(part, along(part, e), now.her);
/** Whether she's nearer to its back than its front. */
export const behind = (here: Doing, e: At): boolean => ahead(here, e) > long(here.part) / 2;
export const misses = (here: Doing, e: Growth): boolean => !!e.nest && behind(here, e);
/** How far ahead of itself growth looks where it's going, and how far to each side of the middle it keeps. */
const WALKS = { looks: 16, strays: 10 };
export function walks(s: Sim, here: Doing, e: Growth): [number, number] | null {
	const { part } = here, { player } = s.fight;
	if (rests(s.fight) || e.nest || e.stage !== 0 || (ahead(here, e) < part.sees && !parted(s, e, player))) return null;
	const { behavior: b } = s.content.enemies[e.kind]!, to = spot(part, along(part, e) + WALKS.looks), dx = to.x - e.x, dy = to.y + (e.id * 37) % (WALKS.strays * 2 + 1) - WALKS.strays - e.y, d = Math.hypot(dx, dy) || 1, pace = ('speed' in b ? b.speed : 30) * part.hurries;
	return [dx / d * pace, dy / d * pace];
}
export const leads = (e: Growth): boolean => !e.nest;
export const softens = (s: Sim, here: Doing, e: Growth): number => (e.nest && !rests(s.fight) && !behind(here, e) ? here.part.front : 1);
/** How far off she can hit anything from, standing still. */
const reach = ({ content, run }: Sim): number => Math.max(0, ...(content.weapons[run.weapon]!.standing ?? []).map((w) => ('range' in w ? w.range : 0)));
/** She doesn't bother with the front of one while she can get at the back of another. */
export function aims(s: Sim, here: Doing, e: Growth): number {
	const { player, growth } = s.fight;
	if (!e.nest || rests(s.fight) || behind(here, e)) return 0;
	return growth.some((n) => n.nest && n.health > 0 && behind(here, n) && apart(n, player) - s.content.enemies[n.kind]!.size < reach(s) && !parted(s, player, n)) ? -1 : 0;
}
/** How far behind the last of them is a good place to stop, and how far back it is once that one's nearly out of reach. */
const BEHIND = { near: 45, far: 140, wide: 16 };
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight } = s, { player } = fight, back = Math.min(Infinity, ...fight.growth.filter((e) => e.nest).map((e) => onTo(part, now.her, along(part, e))));
	if (rests(fight) || back === Infinity) return [];
	const far = clamp(reach(s) * 0.85 + 8, 30, BEHIND.far), near = Math.min(BEHIND.near, far - 12);
	if (back > near && back < (player.still > 0 ? far : near + 22)) return [{ x: player.x, y: player.y, left: Infinity, wide: BEHIND.wide }];
	return [{ ...spot(part, now.her + clamp(back - near - 12, 12, 36)), left: Infinity, wide: BEHIND.wide }];
}
