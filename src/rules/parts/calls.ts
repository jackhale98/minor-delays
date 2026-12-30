import { amount, fields, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { type Bend, Course, misplaced, rides, struck } from '../course.ts';
import { aloft } from '../habits.ts';
import { clamp, hit, noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Sim } from '../state.ts';
import { TILT } from '../surroundings.ts';
import { due, stuck } from './doors.ts';

/** A little train on a loop of track in the floor that runs to the real one's time. It's at whichever doors open next `early` seconds before they chime, with its own doors open, and stays until they've shut. It goes the way the train goes, at this `pace`. While it's moving it `trips` whoever's on the track, for that many seconds, and that costs growth some health and her none. Standing still it does nothing. `cars` of it are this `long` with a `gap` between them, and `wide` is the floor it takes up, seen from right above. A second line along the front, with its middle at `other`, has a train on it just before one goes by outside. */
export interface Calls { do: 'calls'; thing: string; cars: number; long: number; gap: number; wide: number; around: Box; pace: number; early: number; trips: { growth: number; her: number; damage: number; sounds?: Noises }; other?: number; sounds?: Noises }
/** How far round the car that stops at the doors is, or null until it's out. How fast it's going, whether its doors are open, and who it tripped a moment ago. */
export interface Running { at: number | null; speed: number; open: boolean; hit: { id: number; wait: number }[] }
export type Doing = Always<Calls, Running>;

type At = { x: number; y: number };
/** Its track, measured along the floor, so its cars stay as far apart on the bends. */
export const round = ({ around }: Pick<Calls, 'around'>): Course => Course.of(around, true);

export const shape = { thing: word, cars: whole, long: more, gap: amount, wide: more, around: list(number, 4), pace: more, early: more, trips: fields<Calls['trips']>({ growth: more, her: more, damage: amount, sounds }), other: maybe(more), sounds };
export const wrong = (_: FightContent, { thing, around, wide, other, cars, long, gap }: Calls, room: Room | null): string[] => [
	...(room ? misplaced(room, thing, around, wide) : ['its track goes in a room, and not along a stretch of line.']),
	...(room && other !== undefined && (other - wide / 2 / TILT < room.top || other + wide / 2 / TILT > room.bottom) ? [`its other line runs off the floor.`] : []),
	...(cars * (long + gap) > round({ around }).length / 2 ? [`its ${thing} is too long for its track.`] : [])
];

/** How fast it gets going, and stops. How fast it has to be to trip anyone. How long before it can again, and how far to the side they're knocked. */
const GOES = { gains: 90, trips: 14, again: 1.1, aside: 130 };
/** How much further than its side it can touch her, and how much of its pace it can lose or gain to be on time. */
const NEAR = 5, KEEPS = { least: 0.7, most: 1.35 };

/** The way it goes round, which is the way the train's going. */
export const wayOf = ({ run }: Pick<Sim, 'run'>): 1 | -1 => (run.direction ? 1 : -1);
/** Which of its cars stops at the doors, counted from the front. */
export const stopsAt = ({ cars }: Pick<Calls, 'cars'>): number => Math.floor((cars - 1) / 2);
/** Where each of its cars is and which way it points, from the front. */
export const carsOf = (s: Pick<Sim, 'run'>, { part, now }: Doing): Bend[] => (now.at === null ? [] : Array.from({ length: part.cars }, (_, i) => rides(round(part), part.long, now.at! + (stopsAt(part) - i) * (part.long + part.gap) * wayOf(s), wayOf(s))));

/** How far it has to go to the doors that are next, and the seconds until it has to be there. With no doors it never stops. */
function ahead(s: Sim, { part, now }: Doing): { far: number; left: number } {
	const c = round(part), next = due(s);
	if (!next) return { far: Infinity, left: 0 };
	const far = c.wrap((c.near({ x: next.x, y: part.around[1] }).far - (now.at ?? 0)) * wayOf(s));
	return { far: far > c.length - 1 ? 0 : far, left: next.left - part.early };
}
/** Whether it's stopped for good: the lights are on, and nobody needs it. */
const done = ({ fight }: Sim): boolean => fight.over === 'lit' || fight.lights === 'on';

/** When the front of it gets there, if that's before it stops, or less than nothing for as long as it's going by. */
export function soon(s: Sim, here: Doing, at: At): number {
	const { part, now } = here, c = round(part), { far, off } = c.near(at);
	if (now.at === null || done(s) || off >= part.wide / 2 + NEAR) return Infinity;
	const each = part.long + part.gap, front = stopsAt(part) * each + part.long / 2 + NEAR, whole = part.cars * each + NEAR * 2, to = ahead(s, here), going = now.speed > GOES.trips, waits = going || to.far === Infinity ? 0 : Math.max(0, to.left - to.far / part.pace);
	if (!going && !to.far) return Infinity;
	const gone = c.wrap((far - now.at) * wayOf(s) - front), under = gone > c.length - whole;
	if (under) return going ? gone - c.length : waits;
	return gone < to.far ? waits + gone / part.pace : Infinity;
}

export const begins = (_: Calls, lit: boolean): Running => ({ at: lit ? 0 : null, speed: 0, open: false, hit: [] });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player, c = round(part), way = wayOf(s);
	// It comes in already on its way, and on time.
	if (now.at === null) { now.at = 0; const { far, left } = ahead(s, here); now.at = c.wrap(far === Infinity ? 0 : (far * way) - Math.min(c.length * 0.8, Math.max(0, left) * part.pace) * way); now.speed = part.pace; }
	const { far, left } = ahead(s, here), held = done(s) || !!stuck(fight), was = now.speed;
	// It sets off when it has to. If the doors are late it slows down, and waits for them there.
	const goes = !held && far > 0 && (was > 0 || left <= far / part.pace), wants = !goes ? 0 : far === Infinity ? part.pace : Math.min(clamp(far / Math.max(0.01, left), part.pace * KEEPS.least, part.pace * KEEPS.most), Math.sqrt(2 * GOES.gains * far) + 6);
	now.speed = was < wants ? Math.min(wants, was + GOES.gains * dt) : Math.max(wants, was - GOES.gains * 2 * dt);
	if (!was && now.speed) noise(s, part.sounds?.warns, carsOf(s, here)[0]!);
	const goesBy = Math.min(now.speed * dt, far);
	if (goesBy === far) now.speed = 0;
	now.at = c.wrap(now.at + goesBy * way);
	const open = !now.speed && far - goesBy < 0.5 && !done(s);
	if (open && !now.open) noise(s, part.sounds?.comes, c.at(now.at));
	now.open = open;
	for (const t of now.hit) t.wait -= dt;
	now.hit = now.hit.filter((t) => t.wait > 0);
	if (now.speed < GOES.trips || fight.over) return;
	const cars = carsOf(s, here), { trips } = part;
	/** Where somebody's knocked to: off to whichever side they were on. */
	const aside = (who: At, size: number): At | null => { for (const on of cars) { const side = struck(part, on, who, size); if (side !== null) { const to = Math.sign(side || 1) * GOES.aside; return { x: -on.dy * to + on.dx * now.speed * 0.5, y: on.dx * to / TILT }; } } return null; };
	const again = (id: number) => { now.hit.push({ id, wait: GOES.again }); };
	for (const e of [...fight.growth]) {
		const { rooted, size } = content.enemies[e.kind]!;
		if (rooted || e.asleep || e.flung || aloft(s, e) || now.hit.some((t) => t.id === e.id)) continue;
		const to = aside(e, size * 0.6);
		if (!to) continue;
		again(e.id);
		noise(s, trips.sounds?.comes, e);
		Object.assign(e, { stun: Math.max(e.stun, trips.growth), vx: e.vx + to.x, vy: e.vy + to.y });
		hit(s, e, trips.damage, { place: true });
	}
	const to = p.dashing > 0 || p.thrown > 0 || now.hit.some((t) => t.id === 0) ? null : aside(p, 2);
	if (!to) return;
	again(0);
	noise(s, trips.sounds?.comes, p);
	Object.assign(p, { vx: to.x, vy: to.y, thrown: trips.her, charge: 0, trail: [] });
}
