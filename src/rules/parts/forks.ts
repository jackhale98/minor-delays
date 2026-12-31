import { amount, fields, list, maybe, more, number, share, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { bring, mix } from '../growth.ts';
import { aloft, missed, spill } from '../habits.ts';
import { apart, frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick, random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A brook that comes out at `from`, and at `board` it goes down one of two `beds`. Each is the way it runs from the board to where it goes out, and it's
 * `wide` across. She kicks the board over and it goes down the other one, all at once. That takes whatever growth's in the way with it, `rushes`
 * pixels a second, and out at the end. Then it has to back up behind the board for `fills` seconds before she can do it again.
 *
 * In the one it's in, growth wades at `slows` of its pace and gets carried `drifts` pixels a second. A nest there is shut: nothing gets out of it and
 * nothing gets in. The water wears it down by `wears` of its health a second, but never below `leaves` of it, so she has to turn the brook away again to
 * finish it. Whatever it would have let out by then it's been holding back, one every `every` seconds and `most` at the most, and that comes out all
 * together once the water's gone. The water never does anything to her.
 */
export interface Forks { do: 'forks'; from: At; board: At; beds: At[][]; wide: number; button: string; hint?: string; fills: number; rushes: number; drifts: number; slows: number; wears: number; leaves: number; holds: { every: number; most: number }; sounds?: Noises }
/** Which bed it's in, how far down that it's got, and how far down the other one the last of it has. The seconds until it's backed up again, who it has hold of, what each nest is holding back, and when the next of that comes out. */
export interface Forked { bed: number; head: number; tail: number; fills: number; on: number[]; held: Record<string, number>; next: number }
export type Doing = Always<Forks, Forked>;

const spot = fields<At>({ x: number, y: number });
export const shape = { from: spot, board: spot, beds: list(list(spot)), wide: more, button: word, hint: maybe(word), fills: more, rushes: more, drifts: amount, slows: share, wears: amount, leaves: share, holds: fields<Forks['holds']>({ every: more, most: more }), sounds };

/** It does nothing to her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How near the board she has to be. */
export const NEAR = 32;
/** How far behind the front of it growth still gets caught, and how long one that has been can do nothing. */
const CREST = 26, HELD = 0.25;
/** The seconds between one that's been held back and the next, coming out. */
const OUT = 0.22;
/** How many in the dry bed make it worth kicking, for a bot, and how many make it worth going over there. */
const WORTH = 2, WALKS = 3;

/** How long a bed is, where somewhere along it is, and how far along it and how far off the middle of it a spot is. */
export const long = (bed: At[]): number => bed.slice(1).reduce((sum, b, i) => sum + apart(bed[i]!, b), 0);
export function along(bed: At[], far: number): At {
	for (let i = 1; i < bed.length; i++) { const a = bed[i - 1]!, b = bed[i]!, d = apart(a, b); if (far <= d || i === bed.length - 1) return { x: a.x + (b.x - a.x) * far / d, y: a.y + (b.y - a.y) * far / d }; far -= d; }
	return bed[0]!;
}
export function on(bed: At[], { x, y }: At): { far: number; off: number } {
	let best = { far: 0, off: Infinity }, been = 0;
	for (let i = 1; i < bed.length; i++) {
		const a = bed[i - 1]!, b = bed[i]!, d = apart(a, b), t = Math.max(0, Math.min(d, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / d)), off = Math.hypot(x - a.x - (b.x - a.x) * t / d, y - a.y - (b.y - a.y) * t / d);
		if (off < best.off) best = { far: been + t, off };
		been += d;
	}
	return best;
}
const inside = (part: Forks, bed: number, at: At): number | null => { const { far, off } = on(part.beds[bed]!, at); return off <= part.wide / 2 ? far : null; };
/** Whether there's water there, in the bed it's in or the last of it in the other. */
export function wet({ part, now }: Doing, at: At): boolean {
	const a = inside(part, now.bed, at), b = inside(part, 1 - now.bed, at);
	return (a !== null && a <= now.head) || (b !== null && b > now.tail);
}

export function wrong(_: FightContent, { beds, wide, board }: Forks, r: Room | null): string[] {
	if (!r) return ['a brook runs across a room, and not along a stretch of line.'];
	return [
		...(beds.length === 2 && beds.every((b) => b.length > 1) ? [] : ['it has two beds, and each goes from somewhere to somewhere.']),
		...(beds.some((b) => b[0] && apart(b[0], board) > 1) ? ['both its beds start at the board.'] : []),
		...(board.x < 14 || board.x > r.width - 14 || board.y < r.top || board.y > r.bottom ? ['its board has to be somewhere she can get to.'] : []),
		...taken(r).filter((o) => o.what !== 'a nest' && o.what !== 'where she starts' && beds.some((b) => b.length > 1 && on(b, o).off < wide / 2)).map(({ what }) => `${what} is in one of its beds.`)
	];
}

export const begins = ({ beds: [a, b] }: Forks): Forked => ({ bed: 0, head: long(a!), tail: long(b!), fills: 0, on: [], held: {}, next: 0 });

/** Whatever it could take with it. */
const loose = (s: Pick<Sim, 'content'>, e: Growth): boolean => e.health > 0 && !e.asleep && !e.flung && e.rides === undefined && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, done = rests(fight) || !!fight.over, bed = part.beds[now.bed]!, end = long(bed), was = now.head;
	if (frozen(fight)) return;
	if (now.fills > 0) now.fills -= dt;
	now.head = Math.min(end, now.head + part.rushes * dt);
	now.tail = Math.min(long(part.beds[1 - now.bed]!), now.tail + part.rushes * dt);
	if (done) { now.on = []; return; }
	const rushing = was < end, took: number[] = [];
	now.next -= dt;
	for (const e of [...fight.growth]) {
		const far = inside(part, now.bed, e);
		if (e.nest && s.content.enemies[e.kind]!.rooted) {
			// A nest stays where it is, and it's worn away.
			if (e.health <= 0) continue;
			if (far === null || far > now.head) {
				// The water's gone, so out they come, one after another.
				if ((now.held[e.id] ?? 0) >= 1 && now.next <= 0 && !wet(here, e)) { now.held[e.id]! -= 1; now.next = OUT; const a = random(s.run) * Math.PI, kind = pick(s.run, mix(s)); if (kind) bring(s, kind, e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 12, { stun: 0.4 }); }
				continue;
			}
			now.held[e.id] = Math.min(part.holds.most, (now.held[e.id] ?? 0) + dt / part.holds.every);
			e.health = Math.max(Math.min(e.health, e.full * part.leaves), e.health - e.full * part.wears * dt);
			continue;
		}
		if (far === null || !loose(s, e)) continue;
		if (now.on.includes(e.id) || (rushing && far <= now.head && far > was - CREST)) {
			const to = Math.max(far, was) + part.rushes * dt, at = along(bed, to), from = along(bed, far);
			took.push(e.id);
			Object.assign(e, { x: e.x + at.x - from.x, y: e.y + at.y - from.y, vx: 0, vy: 0, stage: 0, stun: Math.max(e.stun, HELD) });
			if (to >= end - 2) { spill(s, e); missed(s, e); Object.assign(e, { dead: true, health: 0 }); }
		} else if (far < now.head) { const at = along(bed, far + part.drifts * dt), from = along(bed, far); e.x += at.x - from.x; e.y += at.y - from.y; }
	}
	now.on = took;
}
/** A nest under the water. */
export const shuts = ({ part, now }: Doing, e: Growth): boolean => { if (!e.nest) return false; const far = inside(part, now.bed, e); return far !== null && far <= now.head; };
/** Growth wades. */
export const slows = (s: Sim, { part, now }: Doing, e: Growth): number => { const far = inside(part, now.bed, e); return far !== null && far <= now.head && !aloft(s, e) ? part.slows : 1; };
/** What it has hold of isn't stuck, as far as anything that sees to that knows. */
export const leads = (e: Growth, { now }: Doing): boolean => now.on.includes(e.id);

export const ready = ({ now }: Doing): boolean => now.fills <= 0;
export const offers = ({ fight }: Sim, here: Doing): At | null => (!ready(here) || rests(fight) || fight.over || apart(fight.player, here.part.board) > NEAR ? null : here.part.board);
export function pressed(s: Sim, { part, now }: Doing): void { Object.assign(now, { bed: 1 - now.bed, head: 0, tail: 0, fills: part.fills, on: [] }); noise(s, part.sounds?.warns, part.board); }

/** Who'd go if she kicked it now. */
export const crowd = (s: Sim, { part, now }: Doing): number => s.fight.growth.filter((e) => loose(s, e) && inside(part, 1 - now.bed, e) !== null).length;
/** Whether every nest that's left is under the water, so there's nothing for it but to turn the brook. */
const stuck = ({ fight }: Sim, here: Doing): boolean => { const nests = fight.growth.filter((e) => e.nest); return !!nests.length && nests.every((e) => shuts(here, e)); };
export const worth = (s: Sim, here: Doing): boolean => crowd(s, here) >= WORTH || stuck(s, here);
/** By the board, on the side away from the beds, once there are a few about. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { board, beds } = here.part, must = stuck(s, here);
	if (rests(fight) || (!must && (!ready(here) || crowd(s, here) < WALKS))) return [];
	const away = beds.reduce((sum, b) => sum + Math.sign(b.at(-1)!.x - board.x), 0) <= 0 ? 1 : -1;
	return [{ x: board.x + away * 14, y: board.y + 10, left: Infinity, ...(must && { must: true as const }) }];
}
