import type { Water, WeaponPart } from './content.ts';
import { aloft } from './habits.ts';
import { apart, clamp, gift, harder, hit, nearest, offFrom, say } from './hits.ts';
import { running } from './parts/pipes.ts';
import { mirrored } from './powered.ts';
import type { Fight, Growth, Player, Sim } from './state.ts';
import { aimed, ducked, stopped, softens } from './parts.ts';
import { beside, nearLine, strikeThing, thing } from './surroundings.ts';

// Water under pressure. Moving builds it, and stopping lets it out. Not much of what it does is the water: it's whatever that sends the
// growth into, which can be a wall, a tank or another growth that won't budge.

type Jet = Extract<WeaponPart, { do: 'jet' }>;
type At = { x: number; y: number };

/** Seconds between one time it hurts and the next, and how long it's held before the first, once she's stopped. */
const EVERY = 0.25;
/** How far to each side of the middle it reaches, and how fast it swings round from one to the next, in radians a second. */
const JET = { wide: 6, swings: 9 };
/** The size of growth it moves as fast as it can. Anything bigger goes slower. How quickly it gets up to that. */
const PUSH = { size: 5, grips: 14 };
/** Growth that won't budge gets all of it, and the bigger it is the more there is to hit. One this size is hurt twice as much. */
const STANDS = 21;
/** How long before it can be hurt again by what it's sent into. */
export const BRUISED = 0.8;
/** How much more shocks hurt whatever's soaked. */
export const SOAKED = 0.5;
/** Something about to touch her comes before whatever it's on. */
const CLOSE = 30;

/** How much pressure she has, out of 1. With anything else in her hands it's how charged she is. */
export const pressure = ({ charge, jet }: Pick<Player, 'charge' | 'jet'>): number => Math.min(1, charge + (jet ? jet.left / jet.of : 0));

/** Whether it's coming out just now. */
export const spraying = ({ player: { still, jet, covered }, over }: Pick<Fight, 'player' | 'over'>): boolean => !over && still > 0 && !covered && jet?.on !== undefined && jet.left > 0;

/** Sends one growth the way the water's going, and soaks it. `share` is how much of the push it gets this moment. */
function shove(s: Sim, e: Growth, way: At, { force, slams, soaks }: Water, share: number, much: number): void {
	const { rooted, size } = s.content.enemies[e.kind]!;
	e.soaked = soaks;
	if (rooted) return;
	const wants = force * Math.min(1, PUSH.size / size), more = Math.max(0, wants - (e.vx * way.x + e.vy * way.y)) * share;
	e.vx += way.x * more;
	e.vy += way.y * more;
	if (!e.bruised) e.shoved = (slams + gift(s, 'wall')) * much;
}

/** How far the water gets before something's in the way, and what that is if it's something it can break. */
export function reaches(s: Sim, from: At, angle: number, range: number): number {
	const { fight } = s, x = Math.cos(angle), y = Math.sin(angle), step = 4, up = fight.growth.find((e) => e.id === fight.player.jet?.on && s.content.enemies[e.kind]!.overhead);
	// Up at something over the floor, there's no wall in the way of it.
	if (up) return apart(up, from);
	for (let far = step; far < range; far += step) {
		const at = { x: from.x + x * far, y: from.y + y * far };
		if (at.x < 8 || at.x > fight.width - 8 || at.y < fight.top - 10 || at.y > fight.bottom + 10) return far;
		if (fight.things.some((t) => (t.health === null || t.health > 0) && thing(s, t).stops?.includes('shots') && beside(t, at, 2)) || stopped(s, at)) return far;
	}
	return range;
}

/** She's stopped, so whatever she's built up is added to what was left. */
export function pumps(s: Sim, part: Jet, charge: number, much: number): void {
	const p = s.fight.player, of = part.lasts * (1 + gift(s, 'pours')), left = Math.min(of, (p.jet?.left ?? 0) + charge * of);
	p.jet = { left, of, harder: much, angle: p.jet?.angle ?? (p.face > 0 ? 0 : Math.PI), next: 0 };
}

/** Which growth it's at. It stays on one until that's dead or out of reach, unless something else is about to touch her. Nothing's wasted on a boss behind its mirrors. */
function aims(s: Sim, range: number): Growth | null {
	const p = s.fight.player, now = s.fight.growth.find((e) => e.id === p.jet!.on), near = nearest(s, p, range), first = near && mirrored(s.fight, near) ? null : near;
	const holds = now && aimed(s, now) >= (first ? Math.max(0, aimed(s, first)) : 0) && now.health > 0 && !mirrored(s.fight, now) && softens(s, now) > 0 && !now.asleep && !aloft(s, now) && !ducked(s, now) && offFrom(s, p, now) < range + s.content.enemies[now.kind]!.size;
	return !holds ? first : first && first !== now && apart(first, p) < CLOSE && apart(now, p) > CLOSE ? first : now;
}

/** One moment of it coming out. Returns whether it is. */
export function sprays(s: Sim, part: Jet, dt: number): boolean {
	const { fight } = s, p = fight.player;
	if (running(fight)) { const of = part.lasts * (1 + gift(s, 'pours')); p.jet = { harder: 1, angle: p.face > 0 ? 0 : Math.PI, next: 0, ...p.jet, left: of, of }; }
	// Whatever charges her while she's standing there goes straight into it.
	if (p.charge > 0) { pumps(s, part, p.charge, 1); p.charge = 0; }
	const { jet } = p;
	if (!jet || jet.left <= 0) return false;
	const e = aims(s, part.range), grows = e ? undefined : fight.things.filter((t) => thing(s, t).grows && apart(t, p) < part.range).sort((a, b) => apart(a, p) - apart(b, p))[0], at = e ?? grows;
	if (!at) { delete jet.on; return false; }
	const starts = jet.on === undefined, to = Math.atan2(at.y - p.y, at.x - p.x), off = Math.atan2(Math.sin(to - jet.angle), Math.cos(to - jet.angle));
	jet.on = at.id;
	jet.angle = starts ? to : jet.angle + clamp(off, -JET.swings * dt, JET.swings * dt);
	jet.left = running(fight) ? jet.of : Math.max(0, jet.left - dt);
	p.face = Math.cos(jet.angle) >= 0 ? 1 : -1;
	if (starts) say(s, { type: 'jet', x: p.x, y: p.y });
	const way = { x: Math.cos(jet.angle), y: Math.sin(jet.angle) }, far = reaches(s, p, jet.angle, part.range), end = { x: p.x + way.x * far, y: p.y + way.y * far }, line = { x: p.x, y: p.y, tipX: end.x, tipY: end.y };
	const hurts = (jet.next -= dt) <= 0, much = jet.harder * harder(s);
	if (hurts) jet.next += EVERY;
	for (const o of [...fight.growth]) {
		if (o.health <= 0 || aloft(s, o) || ducked(s, o) || (o.x - p.x) * way.x + (o.y - p.y) * way.y < 0 || nearLine(o, line) >= s.content.enemies[o.kind]!.size + JET.wide) continue;
		if (hurts && !hit(s, o, part.damage * jet.harder * (s.content.enemies[o.kind]!.rooted ? 1 + s.content.enemies[o.kind]!.size / STANDS : 1), { touch: 'strike', from: { x: p.x, y: p.y } })) continue;
		if (o.health > 0 && !o.asleep) shove(s, o, way, part, Math.min(1, PUSH.grips * dt), much);
	}
	for (const o of fight.spits) if (nearLine(o, line) < JET.wide) o.left = 0;
	washes(s, (t) => nearLine(t, line) < t.size + JET.wide);
	if (hurts) for (const t of [...fight.things]) if (t.health !== null && beside(t, end, JET.wide)) strikeThing(s, t, 'strike', part.damage * jet.harder);
	return true;
}
/** What's grown over a way out goes at once. */
function washes(s: Sim, there: (t: Sim['fight']['things'][number]) => boolean): void {
	const { fight } = s, gone = fight.things.filter((t) => thing(s, t).grows && there(t));
	if (!gone.length) return;
	fight.things = fight.things.filter((t) => !gone.includes(t));
	for (const t of gone) say(s, { type: 'wither', x: t.x, y: t.y, size: t.size });
}

/** What's left in the hose once the pressure's gone. */
export function dribbles(s: Sim, { damage, range, every }: Extract<WeaponPart, { do: 'dribble' }>): void {
	const p = s.fight.player, e = nearest(s, p, range);
	if (p.fire > 0 || !e) return;
	p.fire = every;
	p.face = e.x > p.x ? 1 : -1;
	say(s, { type: 'dribble', x: p.x, y: p.y, toX: e.x, toY: e.y });
	hit(s, e, damage, { touch: 'strike', from: { x: p.x, y: p.y } });
}

/** All round her at once. Returns whether there was anything there to hit. */
export function bursts(s: Sim, part: Extract<WeaponPart, { do: 'burst' }>, much: number): boolean {
	const { fight } = s, p = fight.player, near = [...fight.growth].filter((e) => e.health > 0 && !aloft(s, e) && apart(e, p) < part.reach + s.content.enemies[e.kind]!.size);
	if (!near.length) return false;
	say(s, { type: 'burst', x: p.x, y: p.y, reach: part.reach });
	for (const e of near) {
		const d = apart(e, p) || 1;
		if (!hit(s, e, part.damage * much, { touch: 'strike', from: { x: p.x, y: p.y } }) || e.health <= 0) continue;
		shove(s, e, { x: (e.x - p.x) / d, y: (e.y - p.y) / d }, part, 1, much * harder(s));
	}
	for (const o of fight.spits) if (apart(o, p) < part.reach) o.left = 0;
	washes(s, (t) => apart(t, p) < part.reach);
	for (const t of [...fight.things]) if (t.health !== null && apart(t, p) < part.reach + t.size) strikeThing(s, t, 'strike', part.damage * much);
	return true;
}
