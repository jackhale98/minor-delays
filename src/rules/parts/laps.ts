import { amount, fields, list, maybe, more, sounds, way, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { beside, Course, misplaced, sideOf } from '../course.ts';
import { throwAt } from '../fling.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, hit, noise, say } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { inside, TILT } from '../surroundings.ts';

/** Growth runs laps on a track `wide` across, in a pack, and not at her. `around` is a box with its ends rounded off, going right along the top when `way` is 1. Whatever's in the way trips it, and it's in the way of the ones behind: that does `damage`, and it's `down` for so many seconds. A hit trips it too. One that goes over with a nest straight ahead of it, within `flings`, goes on into it and does the nest `harm`. Every `peels` seconds one that's passing her leaves the track, and goes for her for `loose` seconds. She can hear them `warns` seconds off, if she's on it. */
export interface Laps { do: 'laps'; around: Box; way: 1 | -1; speed: number; wide: number; warns: number; damage: number; down: number; flings: number; harm: number; peels: number; loose: number; gate?: Gate; sounds?: Noises }
/** Something across the track, seen from the front, so it's where the track comes toward you. Growth stops at it, and once some's been waiting for `holds` seconds it opens for all of it. It says so `warns` seconds before. */
export interface Gate { thing: string; x: number; y: number; holds: number; sounds?: Noises }
/** Seconds until the next one leaves the track, whether she's been told they're coming, whether there's any running, and for how many seconds growth's been waiting at the gate. That counts on while it's open, and starts again once it's shut. */
export interface Lapping { peels: number; told: boolean; going: boolean; gate: number }
export type Doing = Always<Laps, Lapping>;
declare module '../state.ts' {
	interface Growth {
		/** Running laps: how far round it is, its health a moment ago, and for how many seconds. */
		lap?: { far: number; health: number; ran: number; /** It's waiting at the gate. */ held?: boolean };
		/** How many more seconds it isn't running laps, and goes for her instead. */
		loose?: number;
		/** It's gone over, and hasn't got up yet. */
		down?: boolean;
	}
}

type At = { x: number; y: number };

export const shape = { around: list(amount, 4), way, speed: more, wide: more, warns: more, damage: more, down: more, flings: more, harm: more, peels: more, loose: more, gate: maybe(fields<Gate>({ thing: word, x: amount, y: amount, holds: more, sounds })), sounds };
export function wrong(c: FightContent, { around, way, wide, gate }: Laps, room: Room | null): string[] {
	if (!room) return ['a track goes in a room, and not along a stretch of line.'];
	const problems = misplaced(room, 'track', around, wide);
	if (!gate || around[0] >= around[2] || around[1] >= around[3]) return problems;
	const round = Course.of(around), { far, off } = round.near(gate), { dx, dy } = round.at(far);
	// It's drawn from the front, so the way through it has to come toward you.
	return [...problems, ...(off > 3 || dy * way < 0.9 || Math.abs(dx) > 0.35 ? ['its gate has to stand where the track comes straight toward you.'] : []), ...(Object.hasOwn(c.things, gate.thing) ? [] : [`there's no thing called "${gate.thing}".`])];
}

/** How growth keeps together on a track: how far apart they like to be, how much quicker one runs that's been left behind, and how much slower the one in front does. */
const PACK = { apart: 13, near: 34, behind: 1.4, front: 0.8 };
/** How far ahead of it growth on a track looks, how far off it cuts across to her, how quickly it gets to a track, and how long it has to have been running before anything trips it. Without that, a heap of it would never get up. */
const RUN = { looks: 20, cuts: 130, joins: 0.8, steady: 0.6 };
/** Seconds a gate stays open, how far off it growth stands, how far back a line for it goes, and how far apart they stand in one. */
const GATE = { opens: 1.4, stands: 9, line: 90, apart: 11 };
/** How straight ahead of it a nest has to be for growth that's gone over to end up in it. */
const AHEAD = 0.85;

/** Whether there's a gate that growth can't get through, and whether it's about to open. */
export const shut = ({ part: { gate }, now }: Doing): boolean => !!gate && now.going && now.gate < gate.holds;
export const rings = ({ part: { gate, warns }, now }: Doing): boolean => !!gate && now.gate > gate.holds - warns && now.gate < gate.holds;
/** How far growth on the track is from a gate that's shut, or null if there's nothing in its way. */
function toGate(here: Doing, far: number): number | null { const { part } = here, c = Course.of(part.around); return shut(here) ? c.wrap((c.near(part.gate!).far - far) * part.way) : null; }
/** Whether growth's waiting at the gate. */
const held = (here: Doing, e: Growth): boolean => { const left = e.lap ? toGate(here, e.lap.far) : null; return left !== null && left < GATE.line && !!e.lap!.held; };
/** Seconds until some growth's running past somewhere, by how far round that is. */
export function until({ fight }: Pick<Sim, 'fight'>, here: Doing, far: number): number {
	const { part, now } = here, c = Course.of(part.around), left = (from: number) => c.wrap((far - from) * part.way);
	return Math.min(
		...fight.growth.flatMap((e) => { if (!e.lap || e.stun > 0 || held(here, e)) return []; const stops = toGate(here, e.lap.far), off = left(e.lap.far); return stops !== null && stops < off ? [] : [off / part.speed]; }),
		// They'll be off as soon as it opens.
		rings(here) ? part.gate!.holds - now.gate + left(c.near(part.gate!).far) / part.speed : Infinity
	);
}
/** Once they're there they're growth like any other. */
export function soon(s: Sim, here: Doing, at: At): number { const { far, off } = Course.of(here.part.around).near(at); return off < here.part.wide / 2 + 6 ? until(s, here, far) : Infinity; }

/** Where growth steps if it's running laps, or on its way to. Null if it's doing whatever it usually does. */
export function walks(s: Sim, here: Doing, e: Growth, dt: number): [number, number] | null {
	const { rooted, size } = s.content.enemies[e.kind]!, p = s.fight.player;
	if (rooted || e.stage > 0) return null;
	e.down = false;
	if (e.loose && (e.loose -= dt) > 0) return null;
	const { part } = here, c = Course.of(part.around), { far, off } = c.near(e), room = part.wide / 2 - size / 2;
	let pace = part.speed * RUN.joins, side = ((e.id * 7) % 5 - 2) / 2 * room;
	if (off < part.wide / 2 + 3) {
		const left = toGate(here, far), line = s.fight.growth.filter((o) => o !== e && o.lap?.held && Math.abs(((o.id * 7) % 5) - ((e.id * 7) % 5)) < 2).map((o) => c.wrap((o.lap!.far - far) * part.way)).filter((n) => n < c.length / 2), stands = left === null || left > GATE.line ? Infinity : Math.min(left - GATE.stands, ...line.map((n) => n - GATE.apart));
		e.lap = { far, health: e.lap?.health ?? e.health, ran: (e.lap?.ran ?? 0) + dt, held: stands < 3 };
		if (e.lap.held) return [0, 0];
		const ahead = Math.min(...s.fight.growth.map((o) => (o !== e && o.lap && o.stun <= 0 ? c.wrap((o.lap.far - far) * part.way) : Infinity)));
		pace = part.speed * (ahead === Infinity ? 1 : ahead > c.length / 2 ? PACK.front : ahead > PACK.near ? PACK.behind : ahead < PACK.apart ? 0.95 : 1);
		// She's on the track, and there's time to get to her side of it.
		const her = c.near(p);
		if (her.off < part.wide / 2 + 5 && c.wrap((her.far - far) * part.way) < RUN.cuts) side = clamp(sideOf(c, her.far, p), -room, room);
	} else e.lap = undefined;
	const to = beside(c, far + RUN.looks * part.way, side), x = to.x - e.x, y = to.y - e.y, d = Math.hypot(x, y * TILT) || 1;
	return [x / d * pace, y / d * pace];
}
export const leads = (e: Growth): boolean => !!e.lap;
/** Over it goes, and slides. It's in the way until it's up, unless there's a nest ahead of it to go into. */
function fall(s: Sim, e: Growth, part: Laps): void {
	const on = Course.of(part.around).at(e.lap!.far), dx = on.dx * part.way, dy = on.dy * TILT * part.way, d = Math.hypot(dx, dy) || 1;
	const into = s.fight.growth.filter((o) => { const x = o.x - e.x, y = (o.y - e.y) * TILT, off = Math.hypot(x, y) || 1; return s.content.enemies[o.kind]!.rooted && off < part.flings && (x * dx + y * dy) / d / off > AHEAD; }).sort((a, b) => apart(a, e) - apart(b, e))[0];
	Object.assign(e, { lap: undefined, loose: 0, down: true, stun: Math.max(e.stun, part.down), vx: on.dx * part.way * part.speed, vy: on.dy * part.way * part.speed });
	say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
	if (into) throwAt(s, e, into, part); else hit(s, e, part.damage, { place: true });
}

export const begins = ({ peels }: Laps, lit: boolean): Lapping => ({ peels, told: false, going: !lit, gate: 0 });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player, c = Course.of(part.around), size = (e: Growth) => content.enemies[e.kind]!.size, { gate } = part;
	if (gate && Math.abs(p.x - gate.x) < part.wide / 2 + 6 && Math.abs(p.y - gate.y) < 7) p.y = gate.y + (p.y < gate.y ? -7 : 7);
	if (fight.over === 'lit' || fight.lights === 'on') { now.going = false; return; }
	if (gate && (now.gate > 0 || fight.growth.some((e) => held(here, e)))) {
		const was = now.gate, at = now.gate + dt, by = (n: number) => was < n && at >= n;
		now.gate = at > gate.holds + GATE.opens ? 0 : at;
		if (by(gate.holds - part.warns)) noise(s, gate.sounds?.warns, gate);
		if (by(gate.holds)) noise(s, gate.sounds?.comes, gate);
	}
	for (const e of [...fight.growth]) {
		if (!e.lap || e.health <= 0) continue;
		if (held(here, e)) { e.lap.health = e.health; e.lap.ran = 0; continue; }
		const { far, health, ran } = e.lap, ahead = (o: At) => { const n = c.wrap((c.near(o).far - far) * part.way); return n < c.length / 2; };
		const over = e.stun > 0 || ran > RUN.steady && (e.health < health
			|| fight.growth.some((o) => o !== e && o.stun > 0 && !o.lap && !aloft(s, o) && apart(o, e) < (size(o) + size(e)) * 0.9 && ahead(o))
			|| (fight.bait && apart(fight.bait, e) < size(e) + 4)
			|| fight.things.some((t) => { const { solid, wet } = content.things[t.kind]!; return (solid ? apart(t, e) < t.size + size(e) + 2 : wet && !content.enemies[e.kind]!.swims && inside(t, e)); }));
		if (over) fall(s, e, part); else e.lap.health = e.health;
	}
	if ((now.peels -= dt) <= 0) {
		const e = fight.growth.filter((e) => e.lap && e.stun <= 0 && !held(here, e) && apart(e, p) < 100).sort((a, b) => apart(a, p) - apart(b, p))[0];
		if (e) { Object.assign(e, { lap: undefined, loose: part.loose }); now.peels = part.peels; }
	}
	const coming = soon(s, here, p) < part.warns;
	if (coming && !now.told) noise(s, part.sounds?.warns, p);
	now.told = coming;
}
