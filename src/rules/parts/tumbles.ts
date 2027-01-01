import { list, maybe, more, share, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Sim } from '../state.ts';

type At = { x: number; y: number };
/** Barrels, or anything else that rolls, come down the room from the top of it. Up to `most` of them are side by side, and there's a new lot `every` so many seconds. Each is at the top for `warns` seconds before it comes, and this `share` of them are over where she is. A wall stops one, and it goes back up the way it came, unless it's low enough to go over and lets shots by. `wide` is across it. `damage` is what growth takes, except for the kinds they roll straight past, in `misses`. */
export interface Tumbles { do: 'tumbles'; thing: string; every: number; warns: number; speed: number; wide: number; most: number; share: number; damage: number; misses?: string[]; sounds?: Noises }
/** One of them. It waits at the top for `left` seconds, and then its foot is at `y`. It's `back` once something has stopped it. */
export interface Barrel extends At { left: number; back: boolean; hit: number[] }
export interface Barrels { next: number; all: Barrel[] }
export type Doing = Always<Tumbles, Barrels>;

export const shape = { thing: word, every: more, warns: more, speed: more, wide: more, most: whole, share, damage: more, misses: maybe(list(word)), sounds };
export const wrong = (c: FightContent, { thing, wide, most, misses = [] }: Tumbles, r: Room | null): string[] => misses.some((id) => !c.enemies[id]) ? [`its ${thing} misses "${misses.find((id) => !c.enemies[id])}", which is no kind of growth.`] : (!r ? [`its ${thing} goes in a room, and not along a stretch of line.`] : most * wide > r.width / 3 ? [`${most} of its ${thing} are too many side by side to get out of the way of.`] : []);

/** How deep one is on the floor, how big she is, and how far past the bottom it's gone. How long before the first of them. */
const DEEP = 8, HER = 4, GONE = 24, FIRST = 1.2;
/** How much of its pace one has on the way back up. */
export const BACK = 0.55;
/** How far it knocks growth, and for how long that stays down. */
const KNOCKS = { along: 120, aside: 90, stun: 0.6 };

/** How far down the room one at `x` gets before a wall stops it, from `y`. */
export function stopsAt({ fight, content }: Pick<Sim, 'fight' | 'content'>, { wide }: Tumbles, { x, y }: At): number {
	return Math.min(Infinity, ...fight.things.flatMap((t) => { const { solid, stops, over } = content.things[t.kind]!; return t.box && solid && (stops?.includes('shots') || !over) && x > t.box[0] - wide / 2 && x < t.box[2] + wide / 2 && t.box[1] >= y - DEEP ? [t.box[1]] : []; }));
}
export const begins = ({ every }: Tumbles): Barrels => ({ next: Math.min(every, FIRST), all: [] });

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content, run } = s, p = fight.player, { wide, speed } = part;
	if (frozen(fight)) return;
	if (!rests(fight) && !fight.calm && (now.next -= dt) <= 0) {
		now.next = part.every;
		const many = 1 + Math.floor(random(run) * part.most), half = many * wide / 2, over = random(run) < part.share ? p.x + (random(run) - 0.5) * wide : half + random(run) * (fight.width - half * 2), x = Math.min(fight.width - half, Math.max(half, over));
		// Never where there's one already.
		const each = Array.from({ length: many }, (_, i) => x + (i - (many - 1) / 2) * wide).filter((x) => !now.all.some((b) => Math.abs(b.x - x) < wide && b.y < fight.top + wide));
		for (const x of each) now.all.push({ x, y: fight.top, left: part.warns, back: false, hit: [] });
		if (each.length) noise(s, part.sounds?.warns, { x, y: fight.top });
	}
	for (const b of now.all) {
		if (b.left > 0) { b.left -= dt; if (b.left <= 0) noise(s, part.sounds?.comes, b); continue; }
		if (b.back) { b.y -= speed * BACK * dt; continue; }
		const stop = stopsAt(s, part, b);
		b.y += speed * dt;
		if (b.y >= stop) { Object.assign(b, { y: stop, back: true }); noise(s, part.sounds?.over, b); continue; }
		const over = (o: At, size: number) => Math.abs(o.x - b.x) < wide / 2 + size && o.y > b.y - DEEP - size && o.y < b.y + size / 2;
		if (over(p, HER)) hurt(s, { x: b.x, y: b.y - DEEP }, part.thing);
		for (const e of [...fight.growth]) {
			const { rooted, size } = content.enemies[e.kind]!;
			if (rooted || part.misses?.includes(e.kind) || aloft(s, e) || b.hit.includes(e.id) || !over(e, size * 0.6)) continue;
			b.hit.push(e.id);
			e.stun = Math.max(e.stun, KNOCKS.stun);
			hit(s, e, part.damage, { place: true, pushX: (e.x < b.x ? -1 : 1) * KNOCKS.aside, pushY: KNOCKS.along });
		}
	}
	now.all = now.all.filter((b) => b.y < fight.bottom + GONE && !(b.back && b.y < fight.top - DEEP));
}

/** When the front of one gets there, if nothing's in its way. */
export function soon(s: Sim, { part, now }: Doing, at: At): number {
	let best = Infinity;
	for (const b of now.all) {
		if (b.back || Math.abs(at.x - b.x) > part.wide / 2 + HER + 1 || b.y - DEEP - HER > at.y || stopsAt(s, part, b) <= at.y) continue;
		best = Math.min(best, b.y > at.y - HER ? -0.05 : Math.max(0, b.left) + (at.y - HER - b.y) / part.speed);
	}
	return best;
}
