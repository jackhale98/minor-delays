import { fields, list, maybe, more, number, share, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { aloft } from '../habits.ts';
import { frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * Cars with no brakes, on a ramp that goes down from left to right. One rolls in and stops with its back wheels `at` a spot, and its headlights come on. Where they shine is where it's going. It waits there for the
 * rest of `warns`, and whoever leans on the front of it turns it, up to `turns` degrees either way from straight down. Then off it goes, `speed` to begin with and `gathers` more every second, until it's out of the room at the bottom.
 * Whoever's in front of it is hurt. Growth takes `damage` and is thrown aside, and what's rooted loses `harm` of all it had. The first is pointing at one of those as she comes in. The rest just miss.
 */
export interface Coasts { do: 'coasts'; first: number; rests: number; warns: number; sounds?: Noises & { /** Somebody's turning it. */ leans?: string }; thing: string; at: [number, number]; long: number; wide: number; turns: number; speed: number; gathers: number; damage: number; harm: number }
/** Which way it's pointing, in radians from straight along the room, and whether she's turning it. The seconds until it goes, or less than nothing for how long it's been going. How far that is, and what it's hit. */
export interface Car { way: number; leans: -1 | 0 | 1; left: number; gone: number; hit: number[] }
/** The seconds until the next, and how many there have been. */
export interface Coasting { wait: number; turn: number; car: Car | null }
export type Doing = Always<Coasts, Coasting>;

export const shape = { thing: word, at: list(number, 2), long: more, wide: more, turns: more, speed: more, gathers: more, damage: whole, harm: share, first: more, rests: more, warns: more, sounds: maybe(fields<NonNullable<Coasts['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), leans: maybe(word) })) };

/** How long it takes to roll in and stop, and how long before it goes its brakes have had it, and there's no more turning it. */
export const COMES = 0.7, SURE = 0.45;
/** How big she is, and how fast it turns with all her weight on it. Nearer the back than this she can't shift it. */
const HER = 5, TURN = 0.55, FRONT = 14;
/** How much it takes to one side of it to hit something, as a share of half its width. How close to the sides of the ramp it gets. */
const EDGE = { top: 9, bottom: 5 }, UP = 5;
/** How far it throws growth, and how long that's down for. */
const KNOCKS = { along: 150, aside: 170, stun: 0.7 };
/** How far it is from pointing at something rooted, at the least and the most. */
const MISSES = [0.03, 0.12] as const;
/** How long before the next she's better off up there. */
const AHEAD = 1.2;
/** How far past the end of the room it goes. */
const OUT = 30, RAD = Math.PI / 180;

export const wrong = (_: FightContent, { at: [x, y], long, warns }: Coasts, r: Room | null): string[] => (!r ? ['what rolls down a ramp does it in a room, and not along a stretch of line.'] : [
	...(x < 0 || x + long > r.width - 60 || y < r.top + EDGE.top || y > r.bottom - EDGE.bottom ? ['it stops somewhere that isn\'t at the top of the room\'s floor.'] : []),
	...(warns < COMES + SURE + 1 ? ['there\'s no time to get out of its way, or to turn it.'] : [])
]);

/** Where its back wheels are when they've come this far that way. Up against the side of the ramp it goes along that. */
export function where(s: Pick<Sim, 'fight'>, { at: [x, y] }: Coasts, way: number, gone: number): At { const { top, bottom } = s.fight; return { x: x + Math.cos(way) * gone, y: Math.min(bottom - EDGE.bottom, Math.max(top + EDGE.top, y + Math.sin(way) * gone)) }; }
/** How far short of where it stops it is, on its way in. */
export const comesIn = ({ warns }: Coasts, left: number): number => -((Math.max(0, left - warns + COMES) / COMES) ** 2) * 100;
/** Which way it's pointing once it's there. */
export const heading = (s: Pick<Sim, 'fight'>, part: Coasts, way: number, gone: number): number => { const a = where(s, part, way, gone), b = where(s, part, way, gone + 4); return Math.atan2(b.y - a.y, b.x - a.x); };
/** How long it takes to go that far. */
const takes = ({ speed, gathers }: Coasts, far: number): number => (Math.sqrt(speed * speed + 2 * gathers * Math.max(0, far)) - speed) / gathers;
/** How far along the way and off to the side of it somewhere is, from its back wheels where it starts. Off to the side is where the side of the ramp leaves it. */
function off(s: Pick<Sim, 'fight'>, part: Coasts, way: number, { x, y }: At): { on: number; by: number } {
	const on = (x - part.at[0]) * Math.cos(way) + (y - part.at[1]) * Math.sin(way), here = where(s, part, way, on), a = heading(s, part, way, on);
	return { on, by: -(x - here.x) * Math.sin(a) + (y - here.y) * Math.cos(a) };
}
/** Everything rooted it'd hit that way. */
export function over(s: Sim, part: Coasts, way: number): Growth[] {
	return s.fight.growth.filter((e) => { if (e.health <= 0 || !s.content.enemies[e.kind]!.rooted) return false; const { on, by } = off(s, part, way, { x: e.x, y: e.y - UP }); return on > part.long && Math.abs(by) < part.wide / 2 + 3; });
}
const most = ({ turns }: Coasts): number => turns * RAD;
const straight = (part: Coasts, e: Growth): number => Math.atan2(e.y - UP - part.at[1], e.x - part.at[0]);

export const begins = ({ first }: Coasts): Coasting => ({ wait: first, turn: 0, car: null });
function sends(s: Sim, { part, now: { turn } }: Doing): Car {
	const { run } = s, far = most(part), nests = s.fight.growth.filter((e) => e.health > 0 && s.content.enemies[e.kind]!.rooted), at = nests.length > 0;
	let way = (random(run) * 2 - 1) * far;
	if (at && !turn) { const [near] = nests.toSorted((a, b) => a.x - b.x); way = straight(part, near!); }
	// Wherever it's nearly pointing at one and there's nothing it'd hit.
	else if (at) { const all = Array.from({ length: 61 }, (_, i) => far * (i / 30 - 1)), hits = all.filter((a) => over(s, part, a).length), near = all.filter((a) => !hits.includes(a) && hits.some((b) => Math.abs(a - b) < MISSES[1]) && !hits.some((b) => Math.abs(a - b) < MISSES[0])); if (near.length) way = near[Math.floor(random(run) * near.length)]!; }
	return { way: Math.min(far, Math.max(-far, way)), leans: 0, left: part.warns, gone: 0, hit: [] };
}

/** Where somebody is from its back wheels, along it and across it. */
function from(o: At, way: number, { x, y }: At): { on: number; by: number } { const dx = x - o.x, dy = y - o.y; return { on: dx * Math.cos(way) + dy * Math.sin(way), by: -dx * Math.sin(way) + dy * Math.cos(way) }; }
const BACK = 12;
/** Out of the side of it they're on, or off the front. */
function clears(s: Sim, o: At, part: Coasts, way: number, who: At, size: number): void {
	const { on, by } = from(o, way, who), deep = part.wide / 2 + size - Math.abs(by), ahead = part.long + size - on;
	if (deep <= 0 || ahead <= 0 || on < -BACK - size) return;
	const out = (b: number) => ({ x: who.x - Math.sin(way) * b, y: who.y + Math.cos(way) * b });
	if (ahead < deep) { who.x += Math.cos(way) * ahead; who.y += Math.sin(way) * ahead; }
	else {
		const side = by < 0 ? -1 : 1, { y } = out(side * deep);
		// With no room on that side, it's the front.
		if (y < s.fight.top || y > s.fight.bottom) { who.x += Math.cos(way) * ahead; who.y += Math.sin(way) * ahead; } else Object.assign(who, out(side * deep));
	}
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player;
	if (frozen(fight)) return;
	if (!now.car) {
		if (rests(fight) || (now.wait -= dt) > 0) return;
		now.car = sends(s, here);
		now.turn++;
		noise(s, part.sounds?.warns, { x: part.at[0], y: part.at[1] });
	}
	const o = now.car, was = o.left, left = o.left -= dt;
	if (left > 0) {
		const at = where(s, part, o.way, comesIn(part, left)), { on, by } = from(at, o.way, p), deep = part.wide / 2 + HER - Math.abs(by);
		o.leans = 0;
		if (left > SURE && left < part.warns - COMES && deep > 0 && on > FRONT && on < part.long + 2 && p.dashing <= 0) {
			o.leans = by < 0 ? 1 : -1;
			o.way = Math.min(most(part), Math.max(-most(part), o.way + o.leans * Math.min(TURN * dt, deep / on)));
		}
		if (p.dashing <= 0) clears(s, at, part, o.way, p, HER);
		for (const e of fight.growth) if (e.health > 0 && !content.enemies[e.kind]!.rooted && !aloft(s, e)) clears(s, at, part, o.way, e, content.enemies[e.kind]!.size * 0.7);
		return;
	}
	if (was > 0) noise(s, part.sounds?.comes, { x: part.at[0], y: part.at[1] });
	o.leans = 0;
	o.gone = part.speed * -left + part.gathers * left * left / 2;
	rolls(s, part, o);
	if (where(s, part, o.way, o.gone).x > fight.width + OUT) Object.assign(now, { car: null, wait: part.rests });
}
/** Whoever's in its way gets it. */
function rolls(s: Sim, part: Coasts, o: Car): void {
	const { fight, content } = s, p = fight.player, at = where(s, part, o.way, o.gone), way = heading(s, part, o.way, o.gone), under = (who: At, size: number) => { const { on, by } = from(at, way, who); return on > -BACK && on < part.long + size && Math.abs(by) < part.wide / 2 + size; };
	if (!o.hit.includes(0) && under(p, HER - 3)) { o.hit.push(0); hurt(s, { x: at.x + Math.cos(way) * part.long / 2, y: at.y + Math.sin(way) * part.long / 2 }, part.thing); }
	for (const e of [...fight.growth]) {
		const { rooted, size } = content.enemies[e.kind]!;
		if (e.health <= 0 || aloft(s, e) || o.hit.includes(e.id) || !under({ x: e.x, y: rooted ? e.y - UP : e.y }, rooted ? 3 : size / 2)) continue;
		o.hit.push(e.id);
		const side = from(at, way, e).by < 0 ? -1 : 1;
		e.stun = Math.max(e.stun, KNOCKS.stun);
		hit(s, e, rooted ? Math.ceil(e.full * part.harm) : part.damage, { place: true, pushX: Math.cos(way) * KNOCKS.along - Math.sin(way) * side * KNOCKS.aside, pushY: Math.sin(way) * KNOCKS.along + Math.cos(way) * side * KNOCKS.aside });
	}
}

/** How long until it's there. */
export function soon(s: Sim, { part, now: { car: now } }: Doing, at: At): number {
	if (!now) return Infinity;
	const { left } = now;
	const { on, by } = off(s, part, now.way, at);
	if (on < -BACK || Math.abs(by) > part.wide / 2 + HER) return Infinity;
	// Beside it is all right, while it's standing there.
	const when = Math.max(0, left) + takes(part, Math.max(0, on - part.long - HER)) + Math.min(0, left);
	if (left > 0) return when;
	return on < now.gone - BACK ? Infinity : on < now.gone + part.long ? -1 : when;
}

/** What she leans on to turn it: up by the front, on the side it has to turn away from. */
export function helps(s: Sim, { part, now: { car: now, wait } }: Doing): Help[] {
	const p = s.fight.player, left = now?.left ?? 0;
	// One's on its way in, so she's up there for it.
	if (!now ? !rests(s.fight) && wait < AHEAD : left > part.warns - COMES) { const way = now?.way ?? 0, side = p.y < part.at[1] ? -1 : 1, { x, y } = where(s, part, way, 0), on = part.long - 8, by = side * (part.wide / 2 + HER + 6); return [{ x: x + Math.cos(way) * on - Math.sin(way) * by, y: y + Math.sin(way) * on + Math.cos(way) * by, left: Infinity, close: 10, hits: true }]; }
	if (!now || left <= SURE) return [];
	const far = most(part), ways = Array.from({ length: 41 }, (_, i) => -far + far * i / 20), worth = (a: number) => over(s, part, a).reduce((n, e) => n + Math.min(e.health, e.full * part.harm), 0), has = worth(now.way);
	const on = part.long - 8, spot = (to: number, side = to > now.way ? -1 : 1, out = 0): At => { const { x, y } = where(s, part, now.way, 0), c = Math.cos(now.way), n = Math.sin(now.way), by = side * (part.wide / 2 + out); return { x: x + c * on - n * by, y: y + n * on + c * by }; };
	const reach = (to: number) => { const at = spot(to); return Math.abs(to - now.way) / TURN + Math.max(0, Math.hypot(at.x - p.x, at.y - p.y) - HER) / SPEED.walk < left - SURE - 0.1; };
	const best = ways.filter((a) => worth(a) > has * 1.05 + 1 && reach(a)).sort((a, b) => worth(b) - worth(a) || Math.abs(a - now.way) - Math.abs(b - now.way))[0];
	// It's pointing at the best there is, so she gets off it and stays off.
	if (best === undefined) { const at = from(where(s, part, now.way, 0), now.way, p); return has && at.on > FRONT && Math.abs(at.by) < part.wide / 2 + HER + 14 ? [{ ...spot(now.way, at.by < 0 ? -1 : 1, 20), left: Infinity, close: 6, hits: true }] : []; }
	return [{ ...spot(best), left: Infinity, close: 1, hits: true }];
}
