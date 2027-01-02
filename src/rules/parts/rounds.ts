import { more, number, list, maybe, share, sounds } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { clamp } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { parted } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Passages in a loop around a wall, and everybody goes round them the one way, which is clockwise. `around` is the line down the middle of them. The nests are on a truck that rolls round by itself at `pace`, `apart` from each
 * other, the first of them `starts` of the way round. Whatever they let out goes on ahead of them, all the way round. Nobody looks back: it's only what's ahead of them, within `sees`, that they go for.
 */
export interface Rounds { do: 'rounds'; around: number[]; pace: number; apart: number; starts: number; sees: number; walks: number; /** How much of a hit gets in from in front. */ front: number; /** And from behind. */ back: number; /** How much faster it goes for each one that's gone off it. */ lighter: number; /** Whether a nest spits behind it too. */ rings?: number; sounds?: Noises }
/** How far round each nest is, by its id, and how far round she is. */
export interface Rounding { at: Record<number, number>; her: number }
export type Doing = Always<Rounds, Rounding>;
export const shape = { around: list(number, 4), pace: number, apart: more, starts: number, sees: more, walks: more, front: share, back: more, lighter: number, rings: maybe(number), sounds };
export const wrong = (_: FightContent, __: Rounds, r: Room | null): string[] => (r ? [] : ['it\'s for a room, and not a stretch of line.']);
export const spares = true;
export const soon = (): number => Infinity;

const sides = ({ around: [l = 0, t = 0, r = 0, b = 0] }: Rounds) => ({ l, t, r, b, w: r - l, h: b - t });
export const long = (part: Rounds): number => { const { w, h } = sides(part); return 2 * (w + h); };
export function spot(part: Rounds, far: number): At {
	const { l, t, r, b, w, h } = sides(part), u = ((far % long(part)) + long(part)) % long(part);
	return u < w ? { x: l + u, y: t } : u < w + h ? { x: r, y: t + u - w } : u < 2 * w + h ? { x: r - (u - w - h), y: b } : { x: l, y: b - (u - 2 * w - h) };
}
export function along(part: Rounds, { x, y }: At): number {
	const { l, t, r, b, w, h } = sides(part), cx = clamp(x, l, r), cy = clamp(y, t, b);
	const all = [[Math.abs(y - t), cx - l], [Math.abs(x - r), w + cy - t], [Math.abs(y - b), w + h + r - cx], [Math.abs(x - l), 2 * w + h + b - cy]] as [number, number][];
	return all.reduce((a, c) => (c[0] < a[0] ? c : a))[1];
}
/** How far on round `to` is from there. */
export const on = (part: Rounds, from: number, to: number): number => (((to - from) % long(part)) + long(part)) % long(part);

export const begins = (): Rounding => ({ at: {}, her: 0 });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s;
	now.her = along(part, fight.player);
	if (rests(fight)) return;
	const nests = fight.growth.filter((e) => e.nest);
	for (const e of nests) {
		// One that's only just there goes on the back.
		if (now.at[e.id] === undefined) { const all = Object.values(now.at); now.at[e.id] = all.length ? Math.min(...all) - part.apart : part.starts; }
	}
	const pace = part.pace * (1 + part.lighter * (Object.keys(now.at).length - nests.length));
	for (const id of Object.keys(now.at)) now.at[+id]! += pace * dt;
	for (const e of nests) Object.assign(e, spot(part, now.at[e.id]!));
}
const ahead = ({ part, now }: Doing, e: At): number => on(part, along(part, e), now.her);
const sees = (s: Sim, here: Doing, e: Growth): boolean => ahead(here, e) < here.part.sees && !parted(s, e, s.fight.player);
const behind = (here: Doing, e: Growth): boolean => ahead(here, e) > long(here.part) / 2;
export const misses = (here: Doing, e: Growth): boolean => !here.part.rings && behind(here, e);
export function walks(s: Sim, here: Doing, e: Growth): [number, number] | null {
	if (rests(s.fight) || e.nest || e.stage !== 0 || sees(s, here, e)) return null;
	const b = s.content.enemies[e.kind]!.behavior, off = ((e.id * 37) % 21) - 10, u = along(here.part, e), to = spot(here.part, u + 16), dx = to.x - e.x, dy = to.y + off - e.y, d = Math.hypot(dx, dy) || 1, pace = ('speed' in b ? b.speed : 30) * here.part.walks;
	return [dx / d * pace, dy / d * pace];
}
export const softens = (s: Sim, here: Doing, e: Growth): number => (!e.nest || rests(s.fight) ? 1 : behind(here, e) ? here.part.back : here.part.front);
export const leads = (e: Growth): boolean => !e.nest;
/** Behind the last of them. */
const BEHIND = { from: 45, to: 140 };
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { part, now } = here;
	if (rests(fight)) return [];
	const far = Math.min(Infinity, ...fight.growth.filter((e) => e.nest).map((e) => on(part, now.her, along(part, e))));
	if (far === Infinity) return [];
	const reach = Math.max(0, ...(s.content.weapons[s.run.weapon]!.standing ?? []).map((w) => ('range' in w ? w.range : 0))), to_ = clamp(reach * 0.85 + 8, 30, BEHIND.to), from = Math.min(BEHIND.from, to_ - 12), mode = (globalThis as { MODE?: string }).MODE;
	if (mode === 'wrong') return far > long(part) - to_ && far < long(part) - from ? [{ x: fight.player.x, y: fight.player.y, left: Infinity, wide: 16 }] : [{ ...spot(part, now.her - 30), left: Infinity, wide: 16 }];
	if (far > from && far < (fight.player.still > 0 ? to_ : from + 22)) return [{ x: fight.player.x, y: fight.player.y, left: Infinity, wide: 16 }];
	const to = spot(part, now.her + clamp(far - from - 12, 12, 36));
	return [{ ...to, left: Infinity, wide: 16 }];
}
