import { amount, list, more, number, sounds } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { mix, roomy, spawn } from '../growth.ts';
import { frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick, random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/** Paintings along the back wall, `at` these places and this far `up` it, that growth gets into. Each nest puts something in an empty one every `every` seconds. What's in one stays there while she's facing it from within `sees`, and for `waits` seconds after that, and then it climbs out. A hit on it in there counts this many times over, `twice`. */
export interface Blinks { do: 'blinks'; at: number[]; up: number; every: number; sees: number; waits: number; twice: number; sounds?: Noises }
/** Who's in which, and how long until it climbs out. */
export interface Hung { in: { id: number; frame: number; left: number }[]; next: number }
export type Doing = Always<Blinks, Hung>;

export const shape = { at: list(number, 1), up: more, every: more, sees: more, waits: more, twice: amount, sounds };
export const wrong = (_: FightContent, { at }: Blinks, r: Room | null): string[] => (r && at.some((x) => x < 20 || x > r.width - 20) ? ['one of its paintings is off the wall.'] : []);
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** How far behind her she can still see. */
const CORNER = 8;
export const hung = ({ now }: Doing, e: Growth) => now.in.find(({ id }) => id === e.id);
export const spotOf = ({ top }: { top: number }, { at, up }: Blinks, frame: number): At => ({ x: at[frame]!, y: top - up });
export const sees = ({ fight: { player: p } }: Pick<Sim, 'fight'>, { sees }: Blinks, x: number): boolean => (x - p.x) * p.face > -CORNER && Math.abs(x - p.x) < sees;

export const begins = (part: Blinks): Hung => ({ in: [], next: part.every });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s;
	if (rests(fight)) { now.in = []; return; }
	if (frozen(fight)) return;
	now.in = now.in.filter(({ id }) => fight.growth.some((e) => e.id === id && e.health > 0));
	const nests = fight.growth.filter((e) => e.nest).length;
	if (nests && (now.next -= dt) <= 0) {
		now.next += part.every * 4 / (nests + 1);
		const free = part.at.flatMap((_, i) => (now.in.some((o) => o.frame === i) ? [] : [i])), frame = free[Math.floor(random(s.run) * free.length)], kind = free.length && roomy(s) ? pick(s.run, mix(s).filter(([id]) => (s.content.enemies[id]!.comes ?? 1) === 1 && s.content.enemies[id]!.needs !== 'rail')) : undefined;
		if (kind && frame !== undefined) { const at = spotOf(fight, part, frame), e = spawn(s, kind, at.x, at.y); now.in.push({ id: e.id, frame, left: part.waits }); }
	}
	for (const o of now.in) {
		const e = fight.growth.find(({ id }) => id === o.id)!, at = spotOf(fight, part, o.frame);
		o.left = sees(s, part, at.x) ? part.waits : o.left - dt;
		if (o.left > 0) Object.assign(e, { ...at, vx: 0, vy: 0, stun: Math.max(e.stun, 0.1) });
		else { Object.assign(e, { x: at.x, y: fight.top + 6, stun: 0.5 }); noise(s, part.sounds?.comes, e); }
	}
	now.in = now.in.filter((o) => o.left > 0);
}
export const leads = (e: Growth, here: Doing): boolean => !!hung(here, e);
export const softens = (_: Sim, here: Doing, e: Growth): number => (hung(here, e) ? here.part.twice : 1);

/** Beside the nearest nest, on the side that leaves the fewest paintings with something in them behind her. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight } = s, p = fight.player, nests = fight.growth.filter((e) => e.nest).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)), [nest] = nests;
	if (rests(fight) || !nest) return [];
	// Something behind her is about to climb out, so she turns round for a moment.
	const [late] = now.in.filter((o) => o.left < 0.9).map((o) => part.at[o.frame]!).filter((x) => Math.abs(x - p.x) < part.sees);
	if (late !== undefined) return [{ x: p.x + Math.sign(late - p.x) * 14, y: p.y, left: 1, wide: 60 }];
	const behind = (side: number) => part.at.filter((x) => (x - (nest.x + side * 50)) * side > 0).length, side = behind(-1) <= behind(1) ? -1 : 1;
	return [{ x: Math.max(24, Math.min(fight.width - 24, nest.x + side * 50)), y: fight.top + 50, left: 9, wide: 60 }];
}
