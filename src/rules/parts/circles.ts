import { amount, list, more, number, some, sounds, way, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { type Bend, Course, misplaced, sideOf } from '../course.ts';
import { throwAt } from '../fling.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, hit, hurt, noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { TILT } from '../surroundings.ts';

/** Something on rails set in the floor goes round and round, and hits whatever's on them. `around` is a box with its ends rounded off, going right along the top when `way` is 1. It can go out through the ends of the room and behind its back wall. It lights the rails up for `warns` seconds ahead of its middle, and rings if she's on them. `long` and `wide` are the floor it takes up, seen from right above. Growth it hits is flung ahead of it, into a nest if there's one that way within `flings`, and does the nest `harm`. Growth waits at the rails for it to go by, unless it's within `heels` of her, and then it doesn't look. Getting over the rails takes it a while, at `slows` of its pace. */
export interface Circles { do: 'circles'; thing: string; around: Box; way: 1 | -1; speed: number; long: number; wide: number; warns: number; damage: number; flings: number; harm: number; heels: number; slows: number; sounds?: Noises }
/** How far round it is, what it hit a moment ago, whether she's been told it's coming, and how much of its speed it has. That runs down once the nests are gone. */
export interface Round { at: number; hit: { id: number; wait: number }[]; told: boolean; going: number }
export type Doing = Always<Circles, Round>;

type At = { x: number; y: number };

export const shape = { thing: word, around: list(number, 4), way, speed: more, long: more, wide: more, warns: more, damage: more, flings: more, harm: more, heels: amount, slows: some, sounds };
export const wrong = (_: FightContent, { thing, around, wide, long }: Circles, room: Room | null): string[] => (room ? misplaced(room, thing, around, wide, long) : ['rails go in a room, and not along a stretch of line.']);

/** Seconds after it hits something before it can again. By then it's gone by. */
const AGAIN = 1.2;
/** How long it takes to roll to a stop, once there's nothing keeping it going. It does that a quarter of the way along the back, out of her way. */
const ROLLS = 2.4, parks = (c: Course) => c.straight / 4;
/** How long before it's due growth stops for it, and how far from the edge of the rails. */
const WAITS = { soon: 1.7, near: 13 };
/** How much further than its side it can touch her. */
const NEAR = 6;

/** How far ahead of its middle it lights the rails. */
export const ahead = ({ speed, warns }: Circles): number => speed * warns;
/** The front of it gets there, and then it's there for as long as it takes the rest to go by. */
export function soon(_: Sim, { part, now }: Doing, at: At): number {
	const c = Course.of(part.around), { far, off } = c.near(at), half = part.long / 2, left = c.wrap((far - now.at) * part.way);
	return off < part.wide / 2 + NEAR && now.going === 1 ? ((left > c.length - half ? left - c.length : left) - half) / part.speed : Infinity;
}

/** Where it is: its middle, and which way it points on a floor seen from right above. Its wheels are on the rails, so its middle cuts the corner. */
export function rider({ part, now: { at } }: Doing): Bend {
	const c = Course.of(part.around), a = c.at(at + part.long * 0.3 * part.way), b = c.at(at - part.long * 0.3 * part.way), dx = a.x - b.x, dy = (a.y - b.y) * TILT, d = Math.hypot(dx, dy) || 1;
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dx: dx / d, dy: dy / d };
}
/** How far to one side of it somebody is, if they're touching it, or null. */
function struck({ long, wide }: Circles, on: Bend, who: At, size: number): number | null {
	const x = who.x - on.x, y = (who.y - on.y) * TILT, side = -x * on.dy + y * on.dx;
	return Math.abs(x * on.dx + y * on.dy) < long / 2 + size && Math.abs(side) < wide / 2 + size ? side : null;
}
/** Sends growth flying on ahead and off to the side it was on, or into something rooted that's near enough and not behind it. */
function fling(s: Sim, e: Growth, part: Circles, on: Bend, aside: number): void {
	const { fight, content } = s, side = Math.sign(aside || 1), to = { x: -on.dy * side + on.dx, y: (on.dx * side + on.dy) / TILT };
	const into = fight.growth.filter((o) => o !== e && content.enemies[o.kind]!.rooted && apart(o, e) < part.flings && (o.x - e.x) * on.dx + (o.y - e.y) * TILT * on.dy > -part.wide).sort((a, b) => apart(a, e) - apart(b, e))[0];
	throwAt(s, e, into ?? { x: e.x + to.x, y: e.y + to.y }, part);
}

/** With the lights on it's stopped already. */
export const begins = ({ around }: Circles, lit: boolean): Round => ({ at: lit ? parks(Course.of(around)) : 0, hit: [], told: false, going: lit ? 0 : 1 });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player, c = Course.of(part.around), was = now.at;
	if (fight.over === 'lit' || fight.lights === 'on') {
		const left = c.wrap((parks(c) - was) * part.way), side = struck(part, rider(here), p, 4);
		now.going = !now.going || left < 1 ? 0 : clamp(Math.sqrt(left * 2 / (part.speed * ROLLS)), 0.05, 0.9);
		now.at = c.wrap(was + part.speed * now.going * part.way * dt);
		now.told = false;
		// It can't hurt her any more, and she can't walk through it.
		if (side !== null) p.y += (Math.sign(side || 1) * (part.wide / 2 + 5) - side) * rider(here).dx / TILT;
		return;
	}
	now.at = c.wrap(was + part.speed * part.way * dt);
	for (const t of now.hit) t.wait -= dt;
	now.hit = now.hit.filter((t) => t.wait > 0);
	const on = rider(here), aside = (side: number) => ({ x: -on.dy * Math.sign(side || 1), y: on.dx * Math.sign(side || 1) / TILT });
	for (const e of [...fight.growth]) {
		if (e.asleep || e.flung || aloft(s, e) || now.hit.some((t) => t.id === e.id)) continue;
		const aside = struck(part, on, e, s.content.enemies[e.kind]!.size);
		if (aside === null) continue;
		now.hit.push({ id: e.id, wait: AGAIN });
		if (s.content.enemies[e.kind]!.rooted) hit(s, e, part.damage, { place: true }); else fling(s, e, part, on, aside);
	}
	const side = struck(part, on, p, 4), to = aside(side ?? 0);
	// Off to whichever side she's on, and never along in front of it.
	if (side !== null) hurt(s, { x: p.x - to.x, y: p.y - to.y }, part.thing);
	// Until its middle's gone by.
	const left = soon(s, here, p) * part.speed + part.long / 2, inWay = left >= 0 && left < ahead(part);
	// It rings for her, and coming out of each end, so its time round can be learned by ear.
	if ((inWay && !now.told) || Math.floor(was / (c.length / 2)) !== Math.floor(now.at / (c.length / 2))) noise(s, part.sounds?.warns, on);
	now.told = inWay;
}

/** Growth's slower on the rails, and it stops by the side of them with something coming, unless it's after her or some bait and too close to look. */
export function slows({ fight }: Pick<Sim, 'fight'>, { part, now: { at, going } }: Doing, e: At): number {
	const c = Course.of(part.around), { far, off } = c.near(e), to = fight.bait ?? fight.player;
	if (off < part.wide / 2) return part.slows;
	if (off < part.wide / 2 + WAITS.near * TILT && going && apart(e, to) > part.heels && sideOf(c, far, to) * sideOf(c, far, e) < 0) { const left = c.wrap((far - at) * part.way); if (left < part.speed * WAITS.soon + part.long / 2 || left > c.length - part.long) return 0; }
	return 1;
}
