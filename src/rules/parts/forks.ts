import { amount, fields, list, maybe, more, number, share, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { bring, mix, roomy } from '../growth.ts';
import { aloft, missed, spill } from '../habits.ts';
import { apart, clamp, frozen, noise, say } from '../hits.ts';
import { shutIn } from '../key.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick } from '../random.ts';
import type { Fight, Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A brook that comes out at `from`, and at `board` it goes down one of two `beds`. Each is the way it runs from the board to where it goes out, and it's
 * `wide` across. She kicks the board over and it goes down the other one, all at once. That takes whatever growth's in the way with it, `rushes`
 * pixels a second, and out at the end. Then it has to back up behind the board for `fills` seconds before she can do it again.
 *
 * Up the dry one, growth goes `hurries` times as fast as it would on the floor. In the one it's in, it wades at `slows` of its pace and gets carried
 * `drifts` pixels a second. A nest there is shut: nothing gets out of it and
 * nothing gets in. The water wears it down by `wears` of its health a second, but never below `leaves` of it, so she has to turn the brook away again to
 * finish it. Whatever it would have let out by then it's been holding back, one every `every` seconds and `most` at the most. Once the water's gone the
 * door gives, and they come out one after another, never right by her. The water never does anything to her.
 */
export interface Forks { do: 'forks'; from: At; board: At; beds: At[][]; wide: number; button: string; hint?: string; fills: number; rushes: number; drifts: number; slows: number; hurries: number; wears: number; leaves: number; holds: { every: number; most: number }; sounds?: Noises }
/** Which bed it's in, how far down that it's got, and how far down the other one the last of it has. The seconds until it's backed up again, who it has hold of, and what each nest is holding back, with the seconds until the next of that comes out. Whether she's been told, and whether she's ever kicked it. */
export interface Forked { bed: number; head: number; tail: number; fills: number; on: number[]; held: Held[]; shown?: true; kicked?: true }
interface Held { id: number; many: number; next: number }
export type Doing = Always<Forks, Forked>;

const spot = fields<At>({ x: number, y: number });
export const shape = { from: spot, board: spot, beds: list(list(spot)), wide: more, button: word, hint: maybe(word), fills: more, rushes: more, drifts: amount, slows: share, hurries: more, wears: amount, leaves: share, holds: fields<Forks['holds']>({ every: more, most: more }), sounds };

/** It does nothing to her. */
export const spares = true;
export const tells = true;
export const soon = (): number => Infinity;

/** How near the board she has to be. */
export const NEAR = 48;
/** How far behind the front of it growth still gets caught, and how long one that has been can do nothing. */
const CREST = 26, HELD = 0.25;
/** How long after the water's gone the first that's been held back comes out, the seconds between one and the next, how long one that's further down the bed lets a nearer one go first, how long each can do nothing, how far from the nest they come out and how far from her. */
const OUT = { waits: 0.7, every: 0.24, stun: 0.6, off: 20, clear: 40, queues: 2 };
/** A nest that's been under does nothing of its own for this long after. */
const SPUTTERS = 1.6;
/** She's told about the board once she's been there this long and it's on her screen. On a small phone, that shows her this much of the room to each side of her, and it goes this far past the right end. It has to be this far in from the edge. */
const TELLS = 1.2, SCREEN = { half: 189, past: 100, edge: 18 };
/** How many in the dry bed make it worth kicking, for a bot, and how many make it worth going over there. */
const WORTH = 2, WALKS = 3, STANDS = 27;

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

/** Which way it's running at somebody's feet, if they're in it. */
export function inWater(here: Doing, at: At): { way: At } | null {
	if (!wet(here, at)) return null;
	const { part, now } = here, far = inside(part, now.bed, at), bed = part.beds[far !== null && far <= now.head ? now.bed : 1 - now.bed]!, from = on(bed, at).far, a = along(bed, Math.max(0, from - 2)), b = along(bed, from + 2), d = apart(a, b) || 1;
	return { way: { x: (b.x - a.x) / d, y: (b.y - a.y) / d } };
}

export function wrong(_: FightContent, { beds, wide, board }: Forks, r: Room | null): string[] {
	if (!r) return ['a brook runs across a room, and not along a stretch of line.'];
	return [
		...(beds.length === 2 && beds.every((b) => b.length > 1) ? [] : ['it has two beds, and each goes from somewhere to somewhere.']),
		...(beds.some((b) => b[0] && apart(b[0], board) > 1) ? ['both its beds start at the board.'] : []),
		...(board.x < 14 || board.x > r.width - 14 || board.y < r.top || board.y > r.bottom ? ['its board has to be somewhere she can get to.'] : []),
		...(r.kind === 'beyond' ? r.uses ?? [] : []).filter((u) => beds.some((b) => b.length > 1 && on(b, u).off < wide / 2)).map((u) => `where she can "${u.does}" is in one of its beds.`)
	];
}

export const begins = ({ beds: [a, b] }: Forks): Forked => ({ bed: 0, head: long(a!), tail: long(b!), fills: 0, on: [], held: [] });
/** It goes on running while she's out of the room, and backs up again. */
export const back = ({ part, now }: Doing, away: number, ids: ReadonlyMap<number, number>): Forked => ({
	bed: now.bed, head: long(part.beds[now.bed]!), tail: long(part.beds[1 - now.bed]!), fills: Math.max(0, now.fills - away), on: [], ...(now.shown && { shown: true as const }), ...(now.kicked && { kicked: true as const }),
	held: now.held.flatMap((h) => { const id = ids.get(h.id); return id === undefined ? [] : [{ ...h, id }]; })
});
/** How full a nest is of what it's holding back, out of 1. */
export const full = ({ part, now }: Doing, e: Pick<Growth, 'id'>): number => (now.held.find((h) => h.id === e.id)?.many ?? 0) / part.holds.most;
/** Where the next one comes out of a nest: in front of it or to the side, and never on her. */
function outOf(s: Sim, e: Growth): At {
	const { fight } = s, p = fight.player, spots = Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return { x: clamp(e.x + Math.cos(a) * OUT.off, 12, fight.width - 12), y: clamp(e.y + 4 + Math.sin(a) * OUT.off * 0.6, fight.top + 4, fight.bottom - 4) }; }), free = spots.filter((at) => apart(at, p) >= OUT.clear);
	return free.length ? pick(s.run, free.map((at): [At, number] => [at, 1]))! : spots.sort((a, b) => apart(b, p) - apart(a, p))[0]!;
}

/** Whether a nest nearer the board, in the same bed, still has some to let out. */
function behind({ fight }: Sim, { part, now }: Doing, e: Growth, bed: number): boolean {
	const far = on(part.beds[bed]!, e).far;
	return fight.growth.some((o) => { const at = o.nest && o.id !== e.id && o.health > 0 && now.held.some((h) => h.id === o.id && h.many >= 1) ? inside(part, bed, o) : null; return at !== null && at < far; });
}
/** Whether something's on her screen, on the smallest phone. */
const onScreen = ({ player, width }: Fight, { x }: At): boolean => Math.abs(clamp(player.x, SCREEN.half, width - SCREEN.half + SCREEN.past) - x) < SCREEN.half - SCREEN.edge;

/** Whatever it could take with it. */
const loose = (s: Pick<Sim, 'content'>, e: Growth): boolean => e.health > 0 && !e.asleep && !e.flung && e.rides === undefined && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, done = rests(fight) || !!fight.over, bed = part.beds[now.bed]!, end = long(bed), was = now.head;
	if (frozen(fight)) return;
	if (now.fills > 0 && (now.fills -= dt) <= 0 && !done) noise(s, part.sounds?.comes, part.board);
	now.head = Math.min(end, now.head + part.rushes * dt);
	now.tail = Math.min(long(part.beds[1 - now.bed]!), now.tail + part.rushes * dt);
	if (done) { Object.assign(now, { on: [], held: [] }); return; }
	if (part.hint && !now.kicked && ready(here)) {
		const hint = { type: 'hint' as const, of: part.do, says: part.hint, once: true, x: part.board.x, y: part.board.y };
		// There's nothing else for it now, so it's up until she does.
		if (stuck(s, here)) say(s, { ...hint, again: true });
		else if (!now.shown && fight.time > TELLS && onScreen(fight, part.board)) { now.shown = true; say(s, hint); }
	}
	const rushing = was < end, took: number[] = [];
	now.held = now.held.filter((h) => fight.growth.some((e) => e.id === h.id && e.health > 0));
	for (const e of [...fight.growth]) {
		const far = inside(part, now.bed, e);
		if (e.nest && s.content.enemies[e.kind]!.rooted) {
			// A nest stays where it is, and it's worn away.
			if (e.health <= 0) continue;
			if (far === null || far > now.head) {
				// The water's gone, so out they come, one after another.
				const h = wet(here, e) ? undefined : now.held.find((h) => h.id === e.id);
				if (!h || shutIn(s, e)) continue;
				// It needn't wait for a nearer one that's done.
				if (!behind(s, here, e, 1 - now.bed)) h.next = Math.min(h.next, OUT.waits);
				if ((h.next -= dt) > 0) continue;
				h.next = OUT.every;
				if (h.many >= 1 && !roomy(s)) continue;
				const kind = h.many >= 1 ? pick(s.run, mix(s)) : undefined, at = outOf(s, e);
				if (kind) bring(s, kind, at.x, at.y, { stun: OUT.stun });
				if ((h.many -= 1) < 1) now.held = now.held.filter((o) => o !== h);
				continue;
			}
			let h = now.held.find((h) => h.id === e.id);
			if (!h) now.held.push(h = { id: e.id, many: 0, next: 0 });
			Object.assign(h, { many: Math.min(part.holds.most, h.many + dt / part.holds.every), next: OUT.waits + (behind(s, here, e, now.bed) ? OUT.queues : 0) });
			Object.assign(e, { timer: Math.max(e.timer, SPUTTERS), second: Math.max(e.second, SPUTTERS) });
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
export const closes = ({ part, now }: Doing, e: Growth): boolean => { if (!e.nest) return false; const far = inside(part, now.bed, e); return far !== null && far <= now.head; };
/** Growth wades, and it's clear going up a bed that's dry. */
export const slows = (s: Sim, here: Doing, e: Growth): number => (aloft(s, e) ? 1 : wet(here, e) ? here.part.slows : inside(here.part, 1 - here.now.bed, e) !== null ? here.part.hurries : 1);
/** What it has hold of isn't stuck, as far as anything that sees to that knows. */
export const leads = (e: Growth, { now }: Doing): boolean => now.on.includes(e.id);

export const ready = ({ now }: Doing): boolean => now.fills <= 0;
export const offers = ({ fight }: Sim, here: Doing): At | null => (!ready(here) || rests(fight) || fight.over || apart(fight.player, here.part.board) > NEAR ? null : here.part.board);
export function pressed(s: Sim, { part, now }: Doing): void { Object.assign(now, { bed: 1 - now.bed, head: 0, tail: 0, fills: part.fills, on: [], kicked: true }); noise(s, part.sounds?.warns, part.board); }

/** Who'd go if she kicked it now. */
export const crowd = (s: Sim, { part, now }: Doing): number => s.fight.growth.filter((e) => loose(s, e) && inside(part, 1 - now.bed, e) !== null).length;
/** Whether every nest that's left is under the water, so there's nothing for it but to turn the brook. */
const stuck = ({ fight }: Sim, here: Doing): boolean => { const nests = fight.growth.filter((e) => e.nest); return !!nests.length && nests.every((e) => closes(here, e)); };
export const worth = (s: Sim, here: Doing): boolean => crowd(s, here) >= WORTH || stuck(s, here);
/** By the board, as far out of the beds as she can be, once there are a few about. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { board, beds } = here.part, must = stuck(s, here);
	if (rests(fight) || (!must && (!ready(here) || crowd(s, here) < WALKS))) return [];
	const off = (at: At) => Math.min(...beds.map((b) => on(b, at).off)), spots = Array.from({ length: 12 }, (_, i) => ({ x: board.x + Math.cos(i / 6 * Math.PI) * STANDS, y: board.y + Math.sin(i / 6 * Math.PI) * STANDS })).filter(({ x, y }) => x > 12 && x < fight.width - 12 && y > fight.top + 4 && y < fight.bottom - 4);
	const best = spots.sort((a, b) => off(b) - off(a))[0];
	return best ? [{ ...best, left: Infinity, ...(must && { must: true as const }) }] : [];
}
