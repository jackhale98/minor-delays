import { amount, fields, list, maybe, more, word } from '../../content/shape.ts';
import type { FightContent, Found, Room } from '../content.ts';
import { safe } from '../fight.ts';
import { climbIn, CLIMBS } from '../growth.ts';
import { aloft, missed } from '../habits.ts';
import { apart, die, say } from '../hits.ts';
import { type Beat, ending, type On, warned } from '../parts.ts';
import type { Fight, Growth, Sim } from '../state.ts';

// Doors that open by themselves. None of it hurts her or takes hold of her: she can't go through an open one, and nothing closes on anyone.

/** The side doors open, one pair after the other, for this many seconds. One growth climbs in every `comes` seconds until they close. `joins` are kinds that get in here sooner than they would. `held` is what the train says when something stands in the way. A car has its line's doors, and any other room says how far along its back wall they're `at`. */
export interface Doors extends Beat { do: 'doors'; at?: number[]; open: number; comes: number; joins?: ({ enemy: string } & Found)[]; held: string }
/** A pair that's about to open, or has. `closes` is how long until it does, `next` until something else climbs in, `came` how many times something has, `by` the growth that's holding it, and `holds` how long anything still can. */
export interface Doorway { x: number; closes: number; next: number; came: number; holds: number; by?: number; /** The train has asked it to move. */ asked?: boolean; /** What it holds the doors with has this much health when it can't any more. */ falls?: number; /** How much it had a moment ago. */ had?: number; /** Something's held it, so if this is a train it's standing until they've shut. */ stands?: true; /** She's making for it, going by how far off she's been. */ sought?: boolean; been?: number; /** How many are waiting outside. */ outside?: number; /** That's been dealt with, so they're shutting. */ clears?: boolean }
export type Doing = On<Doors, Doorway>;

export const shape = { at: maybe(list(more, 1)), open: more, comes: more, joins: maybe(list(fields<{ enemy: string } & Found>({ enemy: word, share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) }))), held: word };
export const wrong = (c: FightContent, { joins = [], at }: Doors, room: Room | null): string[] => [
	...joins.filter(({ enemy }) => !Object.hasOwn(c.enemies, enemy)).map(({ enemy }) => `"${enemy}" climbs in at its doors, and there's no content/enemies/${enemy}.json.`),
	...(at || Object.values(c.fleets).some((f) => f.doors) && (!room || room.kind === 'car') ? [] : [room ? 'its doors open, and it doesn\'t say where they\'re "at".' : 'its doors open, and no line\'s cars.json says where any are.']),
	...(room && at?.some((x) => x > room.width) ? ['its doors are outside it.'] : [])
];
/** It does nothing to her. */
export const spares = true;

/** How far to each side of its middle an open doorway goes. What's lost its footing this near it is drawn out by this much, and how close to the wall it's gone. Then how fast counts as knocked off its feet. */
export const DOORWAY = { half: 17, beside: 14, deep: 38, pull: 900, gone: 6, knocked: 45 };
/** How near something has to be to go and stand in a doorway, how near counts as standing in it, and how far it can be shoved before it isn't. How much it takes to put it out, and how far to each side of the doors she can be for that to count. How many seconds of it the doors put up with, and how long they take to close once it's let go. */
const HOLD = { near: 60, at: 9, off: 20, takes: 3, front: 60, most: 30, closes: 1 };
/** How long after something starts holding the doors the rest get by it. From then on it's this much of the usual wait between them, less so much for each second it's stood there, and never less than `least`. */
const RUSH = { after: 1, wait: 0.7, less: 0.08, least: 0.15, fills: 8, more: 0.6 };
/** The rest lose their nerve and go out past it once she's making for the doors, and nothing else gets in. She is if she's this many pixels nearer than she's been, going back about this many seconds, and for as long after that as she's still any nearer. She also is if she's in front of them already, this far to each side and this far off. One's out once it's this near the wall. If she turns away they're all back, this many seconds apart. */
const NERVE = { nearer: 25, over: 1.2, still: 2, beside: 40, deep: 70, gone: 10, apart: 0.15 };
/** Once it's been put out: how long the doors take to shut, and how far to each side and into the car they're rid of everything else. */
export const CLEAR = { in: 0.4, beside: 60, deep: 70 };

type Open = Doing & { now: Doorway };
/** The pairs that are about to open, or have. A room with more than one lot of doors can have more than one. */
export const doorways = ({ does }: Pick<Fight, 'does'>): Open[] => does.filter((h): h is Open => h.part.do === 'doors' && !!h.now);
/** Whether it's standing in a doorway and holding it. */
export const holding = (fight: Pick<Fight, 'does'>, e: Growth): boolean => doorways(fight).some(({ now }) => now.by === e.id);
/** What the train says about standing, if it is because something's held its doors open. It doesn't go anywhere until they've shut. */
export const stuck = (fight: Pick<Fight, 'does' | 'kind' | 'left'>): string | null => (fight.kind === 'car' && !ending(fight) && doorways(fight).find(({ now }) => now.stands)?.part.held) || null;
/** Growth that's off its feet here is drawn out. */
export const soon = ({ fight: { top } }: Sim, { left, now }: Doing, at: { x: number; y: number }): number => (Math.abs(at.x - now!.x) < DOORWAY.half + DOORWAY.beside && at.y - top < DOORWAY.deep ? left : Infinity);

/** Where something stands to hold a doorway. */
const inside = ({ fight }: Pick<Sim, 'fight'>, d: Doorway) => ({ x: d.x, y: fight.top + 8 });
/** Whether somewhere is in a doorway that's open now, a boss's among them. */
export const atDoorway = ({ fight }: Pick<Sim, 'fight'>, at: { x: number; y: number }): boolean => at.y < fight.top + 14 && (doorways(fight).some(({ left, now }) => left <= 0 && Math.abs(at.x - now.x) < DOORWAY.half) || !!fight.boss?.within?.ajar.some(({ x }) => Math.abs(at.x - x) < DOORWAY.half));
/** Whether it's lost its nerve, and is on its way out past whatever's holding the doors. */
const scared = (s: Sim, d: Doorway, e: Growth): boolean => d.by !== undefined && d.by !== e.id && !!d.sought && e.stage === 0 && !e.got && loose(s, e);
/** The doorway it would rather stand in than go after her, or go back out of. */
export function post(s: Sim, e: Growth): { x: number; y: number; at: boolean } | null {
	for (const { left, now: d } of doorways(s.fight)) {
		if (scared(s, d, e)) return { x: d.x, y: s.fight.top + 4, at: false };
		if (left > 0 || d.holds <= 0 || ending(s.fight) || !s.content.enemies[e.kind]!.holds || (d.by !== undefined && d.by !== e.id)) continue;
		const spot = inside(s, d), far = apart(e, spot);
		if (far < HOLD.near) return { ...spot, at: far < HOLD.at };
	}
	return null;
}

/** From the front of the train to the back, so whoever's seen one knows which is next. */
export function start(s: Sim, { part, turn }: Doing): Doorway | null {
	const { run, fight } = s, exits = fight.exits.filter((x) => !doorways(fight).some(({ now }) => now.x === x)), n = exits.length, at = turn % n, x = exits[run.direction ? n - 1 - at : at];
	if (x === undefined) return null;
	say(s, { type: 'chime', x, y: fight.top });
	return { x, closes: part.open, next: 0.25, came: 0, holds: HOLD.most };
}
export const comes = (s: Sim, { now }: Doing): void => say(s, { type: 'opens', x: now!.x, y: s.fight.top });

/** Whether it could be sent out through a doorway. */
const loose = (s: Sim, e: Growth): boolean => e.health > 0 && !e.asleep && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);
/** Whatever held the doors has been dealt with, so they shut. What's on its way in goes back out, and so does whatever has only just got in. */
function clear(s: Sim, d: Doorway): void {
	const { fight } = s, pace = 1.6 / CLEAR.in;
	Object.assign(d, { closes: CLEAR.in, clears: true });
	for (const m of fight.coming) if (atDoorway(s, m)) say(s, { type: 'out', id: 0, kind: m.kind, x: m.x, y: m.y });
	fight.coming = fight.coming.filter((m) => !atDoorway(s, m));
	// They slow down on the way, so they set off faster than they'd need to.
	for (const e of fight.growth) if (loose(s, e) && Math.abs(e.x - d.x) < CLEAR.beside && e.y < fight.top + CLEAR.deep) Object.assign(e, { stun: Math.max(e.stun, CLEAR.in + 0.3), vx: (d.x - e.x) * pace, vy: (fight.top - e.y) * pace });
}

/** Whether she's making for the doors. She gets there by dodging, so it's how much nearer she's come and not which way she's facing. */
function seek({ player: p, top }: Fight, d: Doorway, dt: number): void {
	const far = Math.hypot(d.x - p.x, top + 30 - p.y), been = d.been ?? far;
	d.been = been + (far - been) * Math.min(1, dt / NERVE.over);
	d.sought = (Math.abs(d.x - p.x) < NERVE.beside && far < NERVE.deep) || been - far > (d.sought ? NERVE.still : NERVE.nearer);
}

export function step(s: Sim, { part, now }: Doing, dt: number): boolean {
	const { fight, content } = s, d = now!, train = fight.kind === 'car';
	const spot = inside(s, d), p = fight.player, holder = d.clears || d.holds <= 0 || ending(fight) ? undefined : fight.growth.filter((e) => content.enemies[e.kind]!.holds && e.health > 0 && !e.asleep && (e.id === d.by ? apart(e, spot) < HOLD.off : e.stun <= 0 && apart(e, spot) < HOLD.at)).sort((a, b) => apart(a, spot) - apart(b, spot))[0];
	if (holder) {
		if (!d.asked && !warned(fight)) { d.asked = true; say(s, { type: 'voice', says: part.held, x: p.x, y: p.y }); }
		// Nobody gets by it straight away. Then they keep coming for as long as it stands there, unless she's coming for it.
		if (!d.stands && train) say(s, { type: 'stops', x: d.x, y: fight.top });
		if (d.by !== holder.id) { Object.assign(d, { falls: holder.health - HOLD.takes, had: holder.health, stands: true, been: undefined, sought: false, outside: 0 }); d.next = Math.max(d.next, RUSH.after); }
		// It has its back to the way out, so it goes if it's hit from in front. From along the car it only gets hurt.
		if (Math.abs(p.x - d.x) > HOLD.front) d.falls! -= d.had! - holder.health;
		d.had = holder.health;
		seek(fight, d, dt);
		d.holds -= dt;
		d.closes = Math.max(d.closes, HOLD.closes);
		if (holder.health <= d.falls!) { die(s, holder, true, 'out'); clear(s, d); }
	} else if (d.by !== undefined && d.holds > 0) clear(s, d);
	d.by = d.clears ? undefined : holder?.id;
	d.closes -= dt;
	if (!d.clears && d.holds > 0 && !ending(fight) && !safe(fight)) {
		const long = holder ? HOLD.most - d.holds : 0;
		if ((d.next -= dt) <= 0) { d.next = part.comes * (holder ? Math.max(RUSH.least, RUSH.wait - long * RUSH.less) : 1); d.outside = (d.outside ?? 0) + 1; }
		if (d.outside && !(holder && d.sought) && !fight.coming.some((m) => atDoorway(s, m) && m.left > CLIMBS - NERVE.apart)) { d.outside--; climbIn(s, d.x, fight.top + 7, part.joins, !d.came++, !!holder, Math.max(0, long - RUSH.fills) * RUSH.more); }
	}
	for (const e of [...fight.growth]) {
		// On its own feet, so it's nobody's doing.
		if (scared(s, d, e) && Math.abs(e.x - d.x) < DOORWAY.half && e.y - fight.top < NERVE.gone) { Object.assign(e, { dead: true, health: 0 }); missed(s, e); d.outside!++; say(s, { type: 'out', id: e.id, kind: e.kind, x: e.x, y: e.y }); continue; }
		if (e === holder || !loose(s, e) || (e.stun <= 0 && (Math.hypot(e.vx, e.vy) < DOORWAY.knocked || e.vy > DOORWAY.knocked))) continue;
		const off = Math.abs(e.x - d.x), deep = e.y - fight.top;
		if (off >= DOORWAY.half + DOORWAY.beside || deep >= DOORWAY.deep) continue;
		if (off < DOORWAY.half && deep < DOORWAY.gone) { die(s, e, true, 'out'); continue; }
		e.vy -= DOORWAY.pull * dt;
		e.vx += (d.x - e.x) * 14 * dt;
	}
	if (d.closes > 0) return false;
	say(s, { type: 'shuts', x: d.x, y: fight.top });
	if (d.stands && train) say(s, { type: 'starts', x: d.x, y: fight.top });
	return true;
}
