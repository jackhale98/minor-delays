import { fields, list, maybe, more, number, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { clamp, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * Two platforms with the tracks between them, from one of the `rails` down to the other. Growth climbs over them to get to her, and she can't cross. Any of the `stairs` takes her up to the street and
 * down the other side, and comes out as far along as she went in. That's `takes` seconds with nothing able to touch her, and then they're no use for `waits`.
 * Every `gap` seconds a train goes through without stopping, `long` from end to end, and it's all gone in `lasts`. It can be seen coming for `seen`. Nothing gets past it where it is, and nobody's ever
 * under it: whoever's on the tracks gets off on the nearer side. It takes all the power there is, and the nests live on that. Until it's in sight they let growth out with their doors shut, and nothing
 * she does hurts them. While it's going by they hang open, let nothing out and spit at nobody.
 * With only one nest left the next train's `last` seconds off at the most.
 */
export interface Crosses {
	do: 'crosses';
	rails: number[]; stairs: number[]; takes: number; waits: number;
	starts: number; gap: number; last: number; seen: number; lasts: number; long: number; cars: number;
	button: string; sounds?: Noises & { goes?: string; clacks?: string };
}
/** `up` is her on her way round: which stairs she took, for how long, and whether she's on her way down the other side yet. `left` is until the train's in, or until it's gone once it's `in`. */
export interface Crossing { far: boolean | null; up: { x: number; ago: number; down: boolean } | null; rest: number; left: number; in: boolean; way: 1 | -1; trains: number }
export type Doing = Always<Crosses, Crossing>;

export const shape = {
	rails: list(number, 2), stairs: list(number, 1), takes: more, waits: more, starts: more, gap: more, last: more, seen: more, lasts: more, long: more, cars: more, button: word,
	sounds: maybe(fields<NonNullable<Crosses['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), goes: maybe(word), clacks: maybe(word) }))
};
export function wrong(_: FightContent, { rails: [a = 0, b = 0], stairs, starts, gap, last, seen, takes }: Crosses, r: Room | null): string[] {
	if (!r) return ['it\'s for a room, and not a stretch of line.'];
	return [
		...(a - r.top < LEAST || r.bottom - b < LEAST || b <= a ? ['there has to be a platform on each side of its tracks.'] : []),
		...(stairs.some((x) => x < 20 || x > r.width - 20) ? ['its stairs are off the end of the room.'] : []),
		...(Math.min(starts, gap, last) < seen ? ['a train would be there before it could be seen coming.'] : []),
		...(takes < OUT * 2 ? ['she\'d be down the other side before she was up.'] : [])
	];
}
/** The narrowest a platform can be. */
const LEAST = 16;
/** It never hurts her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How long she's seen going up the steps, and then coming down the others. */
export const OUT = 0.45;
/** How long before it's there nobody steps down on the tracks any more, and how fast whoever's down there gets off. */
const CLEAR = 1, HOPS = 70;
/** How soon after it's gone by somebody on the other side can start on her again. */
const AGAIN = 0.6;
/** How near she has to be to the stairs, along the platform and up or down it, and how far from the edge of the floor their bottom step is. */
const NEAR = 20, DEEP = 26, FOOT = { far: 10, near: 9 };

export const begins = ({ starts }: Crosses): Crossing => ({ far: null, up: null, rest: 0, left: starts, in: false, way: 1, trains: 0 });

const middle = ({ rails }: Crosses): number => (rails[0]! + rails[1]!) / 2;
/** Whether that's the platform across the top. */
export const isFar = (part: Crosses, { y }: { y: number }): boolean => y < middle(part);
const foot = ({ fight }: Sim, far: boolean): number => (far ? fight.top + FOOT.far : fight.bottom - FOOT.near);
/** Where its front is along the room, which goes on past the end, and how fast it goes. */
export const speed = ({ long, lasts }: Crosses, width: number): number => (long + width) / lasts;
export const front = ({ part, now }: Doing, width: number): number => { const gone = (part.lasts - now.left) * speed(part, width); return now.way > 0 ? gone : width - gone; };
/** Whether it's in the way at that spot along the tracks. */
export function blocks(here: Doing, width: number, x: number): boolean {
	if (!here.now.in) return false;
	const at = front(here, width);
	return here.now.way > 0 ? x <= at && x >= at - here.part.long : x >= at && x <= at + here.part.long;
}
/** Nobody steps down with one this near. */
const shut = ({ now }: Doing): boolean => now.in || now.left < CLEAR;
/** Whether it's between two spots on different platforms. */
function between(here: Doing, width: number, a: At, b: At): boolean {
	if (!here.now.in || isFar(here.part, a) === isFar(here.part, b)) return false;
	return blocks(here, width, a.x + (b.x - a.x) * (middle(here.part) - a.y) / (b.y - a.y));
}
const across = (here: Doing, e: At): boolean => isFar(here.part, e) !== !!here.now.far;
const open = ({ now }: Doing): boolean => now.in;

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, { player: p, width } = fight, [a, b] = part.rails as [number, number], over = rests(fight) || !!fight.over;
	now.far ??= isFar(part, p);
	now.rest = Math.max(0, now.rest - dt);
	if (over) now.in = false; else train(s, here, dt);
	if (now.up) round(s, here, dt); else p.y = now.far ? Math.min(p.y, a - 1) : Math.max(p.y, b + 3);
	if (over) return;
	const off = shut(here);
	for (const e of [...fight.growth, ...fight.coming, ...(fight.bait ? [fight.bait] : [])]) {
		const far = isFar(part, e);
		if (off && e.y > a && e.y < b) e.y = far ? Math.max(a, e.y - HOPS * dt) : Math.min(b + 1, e.y + HOPS * dt);
		if (now.in) e.y = far ? Math.min(e.y, a) : Math.max(e.y, b + 1);
	}
	// What lands on the tracks would be out of her reach.
	for (const h of fight.hearts) if (h.y > a - 2 && h.y < b + 4) h.y = isFar(part, h) ? a - 2 : b + 4;
	if (!now.in) return;
	// Whatever somebody on the other side was about to do at her, they can't with that in the way.
	for (const e of fight.growth) if (!e.nest && e.stage < 2 && between(here, width, p, e)) Object.assign(e, { stage: 0, timer: Math.max(e.timer, AGAIN) });
	const stops = (o: { x: number; y: number; vx: number; vy: number }): boolean => {
		const y = o.y - o.vy * dt, near = y >= b;
		if (!(near ? o.y < b : y <= a && o.y > a) || !blocks(here, width, o.x)) return o.y > a && o.y < b && blocks(here, width, o.x);
		say(s, { type: 'glances', x: o.x, y: near ? b : a, fromX: o.x - o.vx * dt * 4, fromY: o.y - o.vy * dt * 4 });
		return true;
	};
	fight.shots = fight.shots.filter((o) => !stops(o));
	fight.spits = fight.spits.filter((o) => !stops(o));
}
/** The next train: it comes into sight, goes through and is gone. */
function train(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, { player: p } = fight, was = now.left, nests = fight.growth.filter((e) => e.nest), cars = part.lasts / part.cars;
	if (!now.in && nests.length === 1) now.left = Math.min(now.left, part.last);
	now.left -= dt;
	if (!now.in && was > part.seen && now.left <= part.seen) { now.way = now.trains % 2 ? -1 : 1; noise(s, part.sounds?.warns, p); }
	if (now.in && Math.floor(was / cars) !== Math.floor(now.left / cars)) noise(s, part.sounds?.clacks, p);
	if (now.left <= 0) {
		now.in = !now.in;
		now.left = now.in ? part.lasts : part.gap;
		if (now.in) {
			now.trains++;
			noise(s, part.sounds?.comes, p);
			fight.wires = fight.wires.filter((w) => isFar(part, w) === isFar(part, { y: w.tipY }));
		}
	}
	// From when it's in sight there isn't the power to let anything out, or to spit.
	if (now.in || now.left < part.seen) for (const e of nests) { e.timer = Math.max(e.timer, 0.4); e.second = Math.max(e.second, 0.8); }
}
/** Her on her way up to the street, along it and down the other side. */
function round(s: Sim, { part, now }: Doing, dt: number): void {
	const { player: p } = s.fight, up = now.up!;
	up.ago += dt;
	if (!up.down && up.ago >= part.takes - OUT) { up.down = true; now.far = !now.far; }
	Object.assign(p, { x: up.x, y: foot(s, !!now.far), vx: 0, vy: 0, dashing: 0, volley: null, trail: [], fire: Math.max(p.fire, 0.2) });
	p.safe = Math.max(p.safe, 0.5);
	if (up.ago < part.takes) return;
	now.up = null;
	now.rest = part.waits;
}

/** With a train coming nobody steps down. They stand along the edge, as near to her as they can get. */
export const wants = (s: Sim, here: Doing, e: Growth): At | null => (!rests(s.fight) && !e.nest && shut(here) && across(here, e) ? { x: clamp(s.fight.player.x + ((e.id * 37) % 90) - 45, 14, s.fight.width - 14), y: isFar(here.part, e) ? here.part.rails[0]! - 2 : here.part.rails[1]! + 4 } : null);
export const leads = (e: Growth, here: Doing): boolean => !e.nest && shut(here) && across(here, e);
export const aims = ({ fight }: Sim, here: Doing, e: Growth): number => (!rests(fight) && (here.now.up || (e.nest && !open(here)) || between(here, fight.width, fight.player, e)) ? -1 : 0);
/** Nothing gets in at all while the door's shut. */
export const softens = ({ fight }: Sim, here: Doing, e: Growth): number => (e.nest && !open(here) && !rests(fight) ? 0 : 1);
export const misses = ({ now }: Doing): boolean => !!now.up;
export const tame = ({ now }: Doing): boolean => !!now.up;
/** Something big enough to reach across doesn't, with a train in between. */
export const keeps = ({ fight }: Sim, here: Doing, e: Growth): boolean => between(here, fight.width, fight.player, e);
export const stops = ({ part, now }: Doing, { y }: At): boolean => now.in && y > part.rails[0]! && y < part.rails[1]!;

/** The stairs she's by, on the side she's on. */
export function offers(s: Sim, { part, now }: Doing): At | null {
	const { x, y } = s.fight.player, far = isFar(part, { y }), at = part.stairs.find((n) => Math.abs(n - x) < NEAR);
	return now.up || now.rest > 0 || at === undefined || s.fight.over || Math.abs(y - foot(s, far)) > DEEP ? null : { x: at, y: foot(s, far) };
}
export function pressed(s: Sim, here: Doing): void {
	const at = offers(s, here);
	if (!at) return;
	here.now.far = isFar(here.part, s.fight.player);
	here.now.up = { x: at.x, ago: 0, down: false };
	noise(s, here.part.sounds?.goes, at);
}
/** Where she has to go round from to get to a spot on the other side. */
export const past = (s: Sim, { part }: Doing, to: At): At | null => { const p = s.fight.player, far = isFar(part, p); return isFar(part, to) === far ? null : { x: [...part.stairs].sort((i, j) => Math.abs(i - p.x) - Math.abs(j - p.x))[0]!, y: foot(s, far) }; };

/** How many of them have come over before it's worth leaving them there, and how long she gives herself to get to the stairs. */
const ENOUGH = 2, WALKS = 4.5;
const about = ({ fight }: Sim, here: Doing): number => fight.growth.filter((e) => !e.nest && e.health > 0 && !across(here, e)).length;
/** What she's in here for: the nests, or something big. */
const after = ({ fight }: Sim): At[] => { const nests = fight.growth.filter((e) => e.nest); return nests.length || !fight.boss ? nests : [fight.boss]; };
/** Whether any of that's on the side she's on. */
const home = (s: Sim, here: Doing): boolean => after(s).some((e) => !across(here, e));
/** On the wrong side it's time to go when the train would be there as she comes down the other. On the right one it's once it's gone and they've come over, if there's time to do it again. */
export function worth(s: Sim, here: Doing): boolean {
	const { part, now } = here, on = home(s, here);
	if (s.fight.boss) return !on;
	if (!on) return now.in ? now.left > part.takes + 2.5 : now.left < part.takes + 0.4;
	return !now.in && about(s, here) >= ENOUGH && now.left > part.takes * 2 + part.waits + 1;
}
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { player: p } = s.fight, nests = after(s);
	if (rests(s.fight) || now.up || now.far === null || !nests.length) return [];
	const on = home(s, here), off = (x: number) => Math.abs(x - p.x) + (on ? 0 : 3 * Math.min(...nests.map((e) => Math.abs(e.x - x)))), x = [...part.stairs].sort((i, j) => off(i) - off(j))[0]!, at = { x, y: foot(s, now.far), left: Infinity, wide: 16 };
	// There's no winning from the wrong side, whoever she is.
	if (!on) return [{ ...at, must: true, early: true }, ...(worth(s, here) || now.left < part.takes + WALKS ? [{ ...at, must: true as const }] : [])];
	return worth(s, here) ? [at] : [];
}
