import { amount, fields, flag, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { comeAt } from '../growth.ts';
import { aloft } from '../habits.ts';
import { frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, type Help, type Noises, been, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Sim } from '../state.ts';
import { strikeThing, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/** Something flat, as it lies on the floor: how far it goes along the room and up it, with its corners cut off if it's `round`, and its holes. Each is how far along and down from the middle, and how wide and deep. */
export interface Flat { thing: string; wide: number; deep: number; round?: boolean; holes: [along: number, down: number, wide: number, deep: number][] }
/**
 * Every so many seconds, something enormous and flat lands on the room. Its shadow's on the floor for `warns` seconds before that, and it's too
 * big to run out of. Whoever's in one of the holes is fine. It comes down with a hole close to her, and never with one over her. It `lies`
 * there a while and does nothing more. `damage` is what growth takes. The one at `first` is on its way as she comes in, with growth under it
 * and in the hole, so she's seen it happen. `from` is what it comes off, and how far down the wall that goes along.
 */
export interface Drops { do: 'drops'; falls: Flat[]; first?: number; every: number; warns: number; lies: number; damage: number; from?: { thing: string; row: number }; sounds?: Noises }
/** Which one's coming down, where its middle is, and the seconds until it lands, or less than nothing for how long it's been lying there. */
export interface Coming { n: number; x: number; left: number }
export interface Fallen { next: number; last: number; at: Coming | null; first: boolean }
export type Doing = Always<Drops, Fallen>;

export const shape = {
	falls: list(fields<Flat>({ thing: word, wide: more, deep: more, round: maybe(flag), holes: list(list(number, 4), 1) as never }), 1),
	first: maybe(amount), every: more, warns: more, lies: more, damage: whole, from: maybe(fields<NonNullable<Drops['from']>>({ thing: word, row: more })), sounds
};

/** How much room she needs in a hole, on each side of her. */
const HER = 5;
/** How far in from the edge of a hole her feet have to be. */
export const SAFE = 4;
/** How near her the middle of the hole is, at the nearest and at the farthest, and how far off the edge is if it can be. How long somebody takes to see it, if they're a bit slow. */
const NEAR = { from: 44, to: 70, edge: 66 }, SEES = 0.75;
/** The first one lands this long after she comes in. The rest start this long after that. */
const FIRST = 1.9, REST = 1.4;
/** How long growth that lives through one is down for. */
const STUN = 0.9;

/** Whether she'd fit in it. */
export const fits = ([, , wide, deep]: Flat['holes'][number]): boolean => wide / 2 > HER + 3 && deep / 2 > HER + 1;
const round = (x: number, y: number, wide: number, deep: number): number => (wide <= 0 || deep <= 0 ? Infinity : (x / wide * 2) ** 2 + (y / deep * 2) ** 2);
/** The middle of the floor, which is where they land. */
const middle = ({ top, bottom }: { top: number; bottom: number }): number => (top + bottom) / 2;
/** Whether one with its middle at `x` is over somewhere, for something this big. */
export function under(room: { top: number; bottom: number }, it: Pick<Flat, 'wide' | 'deep' | 'round' | 'holes'>, x: number, at: At, by: number): boolean {
	const dx = at.x - x, dy = at.y - middle(room);
	if (it.round ? round(dx, dy, it.wide + by * 2, it.deep + by * 2) >= 1 : Math.abs(dx) >= it.wide / 2 + by || Math.abs(dy) >= it.deep / 2 + by) return false;
	return !it.holes.some(([along, down, wide, deep]) => round(dx - along, dy - down, wide - by * 2, deep - by * 2) < 1);
}
/** How long it takes her to walk this far. */
const walks = (x: number, y: number): number => Math.hypot(x, y / SPEED.deep) / SPEED.walk;

export function wrong(_: FightContent, { falls, first, warns, lies, every }: Drops, r: Room | null): string[] {
	if (!r) return ['what drops lands in a room, and not along a stretch of line.'];
	const half = (r.bottom - r.top) / 2;
	return [
		...falls.flatMap((it) => {
			const good = it.holes.filter(fits), far = Math.max(0, ...good.map(([, down]) => walks(NEAR.to, half + Math.abs(down))));
			return [
				...(good.length ? [] : [`its ${it.thing} has no hole that's big enough for her.`]),
				...(far + SEES > warns ? [`its ${it.thing} gives her ${warns} seconds, and she can need ${(far + SEES).toFixed(1)}.`] : []),
				...(good.some(([, down]) => Math.abs(down) > half - 6) ? [`its ${it.thing} has a hole that isn't over the floor.`] : []),
				...(it.holes.some(([along, down, wide, deep]) => Math.abs(along) + wide / 2 >= it.wide / 2 || Math.abs(down) + deep / 2 >= it.deep / 2) ? [`its ${it.thing} has a hole that goes over the edge of it.`] : [])
			];
		}),
		...(every <= lies ? ['the next of what drops is down before the last one has gone.'] : []),
		...(first !== undefined && (first < 0 || first > r.width) ? ['the first thing it drops isn\'t in the room.'] : [])
	];
}

export const begins = ({ first }: Drops): Fallen => ({ next: REST, last: -1, at: null, first: first !== undefined });

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content, run } = s, p = fight.player, over = rests(fight);
	if (frozen(fight)) return;
	if (now.first && !over) {
		const it = part.falls[0]!, x = part.first!, y = middle(fight);
		Object.assign(now, { first: false, last: 0, at: { n: 0, x, left: FIRST } });
		// One in the hole, and one on each side of it.
		if (!been(s)) for (const [along, down] of [it.holes.find(fits)!, [-it.wide / 3, 0], [it.wide / 3, 0]] as const) comeAt(s, x + along, y + down);
		noise(s, part.sounds?.warns, { x, y });
	}
	const { at } = now;
	if (!at) {
		if (over || fight.calm || (now.next -= dt) > 0) return;
		// Not the same one twice, if there's another.
		const n = (now.last + 1 + (part.falls.length > 2 ? Math.floor(random(run) * (part.falls.length - 1)) : 0)) % part.falls.length, it = part.falls[n]!;
		// Every way there is to have a hole beside her and the edge of it a long way off, or else any way at all.
		const by = NEAR.from + random(run) * (NEAR.to - NEAR.from), ways = it.holes.filter(fits).flatMap(([along, , wide]) => [-by, by].map((off) => ({ hole: p.x + off, x: p.x + off - along, wide }))).filter(({ hole, wide }) => hole > WALL + wide / 2 && hole < fight.width - WALL - wide / 2);
		const deep = ways.filter(({ x }) => it.wide / 2 - Math.abs(p.x - x) > NEAR.edge), from = deep.length ? deep : ways, x = from.length ? from[Math.floor(random(run) * from.length)]!.x : fight.width / 2;
		Object.assign(now, { next: part.every, last: n, at: { n, x, left: part.warns } });
		noise(s, part.sounds?.warns, { x, y: middle(fight) });
		return;
	}
	// There's nobody left for one that's still up there.
	if (over && at.left > 0) { now.at = null; return; }
	const was = at.left, it = part.falls[at.n]!;
	now.next -= dt;
	at.left -= dt;
	if (at.left <= -part.lies) now.at = null;
	if (was <= 0 || at.left > 0) return;
	noise(s, part.sounds?.comes, { x: at.x, y: middle(fight) });
	if (under(fight, it, at.x, p, SAFE)) hurt(s, { x: at.x, y: middle(fight) }, it.thing);
	for (const t of [...fight.things]) if (t.health !== null && under(fight, it, at.x, t, 0)) strikeThing(s, t, 'strike', part.damage);
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || aloft(s, e) || !under(fight, it, at.x, e, content.enemies[e.kind]!.size / 2)) continue;
		if (!content.enemies[e.kind]!.rooted) e.stun = Math.max(e.stun, STUN);
		hit(s, e, part.damage, { place: true });
	}
}

/** When the one that's coming lands, for anywhere that's under it. */
export const soon = ({ fight }: Sim, { part, now: { at } }: Doing, spot: At): number => (at && at.left > 0 && !rests(fight) && under(fight, part.falls[at.n]!, at.x, spot, HER) ? at.left : Infinity);

/** To somebody who hasn't noticed the holes, it's the whole of it. */
export const seems = ({ fight }: Sim, { part, now: { at } }: Doing, spot: At): number => (at && at.left > 0 && !rests(fight) && under(fight, { ...part.falls[at.n]!, holes: [] }, at.x, spot, HER) ? at.left : Infinity);

/** The nearest hole she fits in, once it's nearly time to be going. Until then she's better off fighting. */
export function helps({ fight }: Sim, { part, now: { at } }: Doing): Help[] {
	if (!at || at.left <= 0 || rests(fight)) return [];
	const p = fight.player, y = middle(fight), far = (h: At) => walks(h.x - p.x, h.y - p.y);
	const [to] = part.falls[at.n]!.holes.filter(fits).map(([along, down]) => ({ x: at.x + along, y: y + down, left: at.left, about: true as const })).filter((h) => h.x > WALL && h.x < fight.width - WALL && far(h) < at.left).sort((a, b) => far(a) - far(b));
	return to && at.left < far(to) + EARLY ? [to] : [];
}
/** How much sooner than she has to she'd set off. */
const EARLY = 0.9;
