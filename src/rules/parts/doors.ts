import { amount, fields, flag, list, maybe, more, word } from '../../content/shape.ts';
import type { FightContent, Found, Room } from '../content.ts';
import { safe } from '../fight.ts';
import { climbIn, CLIMBS } from '../growth.ts';
import { aloft, missed } from '../habits.ts';
import { apart, die, noise, say } from '../hits.ts';
import { lurch } from '../jolt.ts';
import { type Beat, beats, ending, LAST, type On, rides, warned } from '../parts.ts';
import type { Fight, Growth, Sim } from '../state.ts';

// Doors that open by themselves. None of it hurts her or takes hold of her: she can't go through an open one, and nothing closes on anyone.

/** The side doors open, one pair after the other, for this many seconds. One growth climbs in every `comes` seconds until they close. `joins` are kinds that get in here sooner than they would. `held` is what the train says when something stands in the way. A car has its line's doors, and any other room says how far along its back wall they're `at`. */
export interface Doors extends Beat, Partial<Curb> { do: 'doors'; at?: number[]; open: number; comes: number; joins?: ({ enemy: string } & Found)[]; held: string; /** Instead of taking turns, they open for her once she's this near, and stay open while she is. */ near?: number }
/** What they open for this time, what's said about it, and what's on a car's screens until they've shut. `joins` are kinds that get in here sooner than they would, this time and not the next. */
interface Stop { what: string; says?: string; shows?: string; joins?: ({ enemy: string } & Found)[] }
/** How a bus's doors differ. They all open at once: everybody gets `on` at that one, counted from the left, and it's only at the other that anything goes out. There's that much more of a crowd each time it `grows`, and whatever's lost its footing is drawn out from this far `beside` the doorway. If it `kneels` it leans over to them as they open, and whatever isn't braced slides that way. `stops` is what it stops for, in turn, for the drawings to show, and what's said there if it isn't the usual. `ends` is what's said at the last one. */
interface Curb { on: number; grows: number; beside: number; kneels: boolean; stops: Stop[]; ends: string }
/** A pair that's about to open, or has. `closes` is how long until it does, `next` until something else climbs in, `came` how many times something has, `by` the growth that's holding it, and `holds` how long anything still can. */
export interface Doorway { x: number; /** Where they get on, if it isn't there, and what it has stopped for. */ from?: number; stop?: string; closes: number; next: number; came: number; holds: number; by?: number; /** The train has asked it to move. */ asked?: boolean; /** What it holds the doors with has this much health when it can't any more. */ falls?: number; /** How much it had a moment ago. */ had?: number; /** Something's held it, so if this is a train it's standing until they've shut. */ stands?: true; /** She's making for it, going by how far off she's been. */ sought?: boolean; been?: number; /** How many are waiting outside. */ outside?: number; /** That's been dealt with, so they're shutting. */ clears?: boolean }
export type Doing = On<Doors, Doorway>;

const joiners = maybe(list(fields<{ enemy: string } & Found>({ enemy: word, share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) })));
export const shape = { at: maybe(list(more, 1)), open: more, comes: more, joins: joiners, held: word, near: maybe(more), on: maybe(amount), grows: maybe(amount), beside: maybe(amount), kneels: maybe(flag), stops: maybe(list(fields<Stop>({ what: word, says: maybe(word), shows: maybe(word), joins: joiners }), 1)), ends: maybe(word) };
export const wrong = (c: FightContent, { joins = [], stops = [], at, on, near }: Doors, room: Room | null): string[] => [
	...[...joins, ...stops.flatMap((stop) => stop.joins ?? [])].filter(({ enemy }) => !Object.hasOwn(c.enemies, enemy)).map(({ enemy }) => `"${enemy}" climbs in at its doors, and there's no content/enemies/${enemy}.json.`),
	...(at || Object.values(c.fleets).some((f) => f.doors) && (!room || room.kind === 'car') ? [] : [room ? 'its doors open, and it doesn\'t say where they\'re "at".' : 'its doors open, and no line\'s cars.json says where any are.']),
	...(room && at?.some((x) => x > room.width) ? ['its doors are outside it.'] : []),
	...(near && on !== undefined ? ['its doors open by turns or for her, and not both.'] : []),
	...(on !== undefined && !(at?.length === 2 && on < 2) ? ['they get on at one door and off at the other, so it needs two, and "on" is 0 or 1.'] : [])
];
/** It does nothing to her, but for a bus that leans, and then she's only off her feet if she's moving. */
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
/** At a bus's last stop, how far to each side of either door and into the bus whatever isn't rooted gets off by itself. Once it's been there this many seconds that's this many pixels more every second, so what keeps away from her goes too, and after `all` seconds nothing's left on it whatever it is. */
const EMPTIES = { beside: 34, deep: 44, after: 15, wider: 12, all: 30 };
/** What a bus stops for in the end, for the drawings to show. */
const LAST_STOP = 'station';

type Open = Doing & { now: Doorway };
/** The pairs that are about to open, or have. A room with more than one lot of doors can have more than one. */
export const doorways = ({ does }: Pick<Fight, 'does'>): Open[] => does.filter((h): h is Open => h.part.do === 'doors' && !!h.now);
/** Whether it's standing in a doorway and holding it. */
export const holding = (fight: Pick<Fight, 'does'>, e: Growth): boolean => doorways(fight).some(({ now }) => now.by === e.id);
/** What the train says about standing, or the bus, if it is because something's held its doors open. It doesn't go anywhere until they've shut. */
export const stuck = (fight: Pick<Fight, 'does' | 'kind' | 'left'>): string | null => (rides(fight) && !ending(fight) && doorways(fight).find(({ now }) => now.stands)?.part.held) || null;
/** Growth that's off its feet here is drawn out. */
export const soon = ({ fight: { top } }: Sim, { left, now }: Doing, at: { x: number; y: number }): number => (Math.abs(at.x - now!.x) < DOORWAY.half + DOORWAY.beside && at.y - top < DOORWAY.deep ? left : Infinity);

/** How long doors that open for her stay open once she's walked off. */
const LINGERS = 0.6;
const walksUp = ({ player, top }: Fight, { near }: Doors, x: number): boolean => !!near && apart(player, { x, y: top }) < near;
/** Where something stands to hold a doorway. */
const inside = ({ fight }: Pick<Sim, 'fight'>, d: Doorway) => ({ x: d.x, y: fight.top + 8 });
/** Whether somewhere is in a doorway that's open now, a boss's among them. */
export const atDoorway = ({ fight }: Pick<Sim, 'fight'>, at: { x: number; y: number }): boolean => at.y < fight.top + 14 && (doorways(fight).some(({ left, now }) => left <= 0 && [now.x, now.from ?? now.x].some((x) => Math.abs(at.x - x) < DOORWAY.half)) || !!fight.boss?.within?.ajar.some(({ x }) => Math.abs(at.x - x) < DOORWAY.half));
/** Whether it's lost its nerve, and is on its way out past whatever's holding the doors. On a bus they'd only get on again at the front. */
const scared = (s: Sim, d: Doorway, e: Growth): boolean => d.by !== undefined && d.by !== e.id && !!d.sought && d.from === undefined && e.stage === 0 && !e.got && loose(s, e);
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
	const { run, fight } = s;
	if (part.on !== undefined) {
		// A bus is done with one stop before the next.
		if (ending(fight, part.warns + part.open)) return null;
		const stop = part.stops?.[turn % part.stops.length]?.what, d = { ...curb(fight, part), closes: part.open, next: 0.25, came: 0, holds: HOLD.most, ...(stop && { stop }) };
		say(s, { type: 'chime', x: d.x, y: fight.top });
		return d;
	}
	const exits = fight.exits.filter((x) => !doorways(fight).some(({ now }) => now.x === x)), n = exits.length, at = turn % n, x = part.near ? exits.find((x) => walksUp(fight, part, x)) : exits[run.direction ? n - 1 - at : at];
	if (x === undefined) return null;
	say(s, { type: 'chime', x, y: fight.top });
	return { x, closes: part.open, next: 0.25, came: 0, holds: HOLD.most };
}
/** The pair that opens next, or has: where it is, and the seconds until the chime. It's nothing from then until they've shut. It's for whatever runs to their time. */
export function due({ run, fight }: Pick<Sim, 'run' | 'fight'>): { x: number; left: number; open: boolean } | null {
	return fight.does.flatMap((h) => {
		if (h.part.do !== 'doors' || h.part.on !== undefined || h.part.near) return [];
		const { now, left, wait, turn } = h as Doing, { exits } = fight, n = exits.length, at = turn % n, x = now ? now.x : exits[run.direction ? n - 1 - at : at];
		return x === undefined ? [] : [{ x, left: now ? 0 : Math.max(0, wait), open: !!now && left <= 0 }];
	}).sort((a, b) => a.left - b.left)[0] ?? null;
}
/** What they're open for, or about to be. */
export const stopOf = ({ part: { stops }, turn }: Doing): Stop | undefined => stops?.[Math.max(0, turn - 1) % stops.length];
export const says = ({ part: { stops }, turn }: Doing): string | undefined => stops?.[turn % stops.length]!.says;
export function comes(s: Sim, { part, now }: Doing): void {
	say(s, { type: 'opens', x: now!.x, y: s.fight.top });
	if (part.kneels) { say(s, { type: 'brake', x: now!.x, y: s.fight.top }); lurch(s, 0); }
}

/** Where they get off a bus, and where they get on. */
const curb = ({ exits }: Fight, { on }: Doors): { x: number; from: number } => ({ x: exits.find((_, i) => i !== on)!, from: exits[on!]! });
/** One moment of a bus being at its last stop, or as good as. Nobody gets on, whatever's near the doors gets off, and they stay open until it's empty. */
export function lastStop(s: Sim): void {
	const { fight } = s, p = fight.player, here = fight.does.find((h): h is Doing => h.part.do === 'doors' && h.part.on !== undefined);
	if (!here || fight.left >= here.part.warns) return;
	const { part } = here, at = curb(fight, part), says = part.ends ?? part.says;
	if (!fight.stopping) { say(s, { type: 'chime', x: at.x, y: fight.top }); noise(s, part.sounds?.warns, p); if (says) say(s, { type: 'voice', says, x: p.x, y: p.y }); }
	if (!here.now) Object.assign(here, { left: fight.stopping ? 0.01 : Math.max(0.01, fight.left), now: { ...at, stop: LAST_STOP, closes: 1, next: 1, came: 1, holds: 0 } });
	fight.stopping = true;
	if (!here.now!.clears) here.now!.closes = 1;
}
/** The soonest a bus that's asked to can be at a stop, in seconds: once it's done with the one it's at, and with as long a warning as at any other. */
export function soonest(fight: Fight): number {
	const open = doorways(fight).map(({ left, now }) => Math.max(0, left) + now.closes);
	return open.length ? LAST + Math.max(...open) + 0.5 : Math.max(0, ...fight.does.filter(beats).map(({ part }) => part.warns));
}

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

/** Everything off: whatever's near enough to either door goes out of it, and what's farther in has to be seen to, or waited for. */
function getOff(s: Sim, d: Doorway, e: Growth, dt: number): void {
	const { fight } = s, x = [d.x, d.from!].sort((a, b) => Math.abs(e.x - a) - Math.abs(e.x - b))[0]!, off = Math.abs(e.x - x), deep = e.y - fight.top, been = -fight.left, more = Math.max(0, been - EMPTIES.after) * EMPTIES.wider;
	if (been > EMPTIES.all) return die(s, e, true, 'out');
	if (!loose(s, e) || off >= DOORWAY.half + EMPTIES.beside + more || deep >= EMPTIES.deep + more) return;
	if (off < DOORWAY.half && deep < DOORWAY.gone) return die(s, e, true, 'out');
	e.stun = Math.max(e.stun, 0.2);
	e.vy -= DOORWAY.pull * dt;
	e.vx += (x - e.x) * 14 * dt;
}

export function step(s: Sim, here: Doing, dt: number): boolean {
	const { part, now, turn } = here, { fight, content } = s, d = now!, train = rides(fight);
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
	if (!d.clears && walksUp(fight, part, d.x)) d.closes = Math.max(d.closes, LINGERS);
	d.closes -= dt;
	if (!d.clears && d.holds > 0 && !ending(fight) && !safe(fight)) {
		const long = holder ? HOLD.most - d.holds : 0;
		if ((d.next -= dt) <= 0) { d.next = part.comes / (1 + (part.grows ?? 0) * Math.max(0, turn - 1)) * (holder ? Math.max(RUSH.least, RUSH.wait - long * RUSH.less) : 1); d.outside = (d.outside ?? 0) + 1; }
		if (d.outside && !(holder && d.sought) && !fight.coming.some((m) => atDoorway(s, m) && m.left > CLIMBS - NERVE.apart)) { d.outside--; climbIn(s, d.from ?? d.x, fight.top + 7, [...part.joins ?? [], ...stopOf(here)?.joins ?? []], d.from === undefined ? !d.came++ : 'any', !!holder, Math.max(0, long - RUSH.fills) * RUSH.more); }
	}
	for (const e of [...fight.growth]) {
		// On its own feet, so it's nobody's doing.
		if (scared(s, d, e) && Math.abs(e.x - d.x) < DOORWAY.half && e.y - fight.top < NERVE.gone) { Object.assign(e, { dead: true, health: 0 }); missed(s, e); d.outside!++; say(s, { type: 'out', id: e.id, kind: e.kind, x: e.x, y: e.y }); continue; }
		if (fight.stopping && d.from !== undefined) { getOff(s, d, e, dt); continue; }
		if (e === holder || !loose(s, e) || (e.stun <= 0 && (Math.hypot(e.vx, e.vy) < DOORWAY.knocked || e.vy > DOORWAY.knocked))) continue;
		const off = Math.abs(e.x - d.x), deep = e.y - fight.top;
		if (off >= DOORWAY.half + (part.beside ?? DOORWAY.beside) || deep >= DOORWAY.deep) continue;
		if (off < DOORWAY.half && deep < DOORWAY.gone) { die(s, e, true, 'out'); continue; }
		e.vy -= DOORWAY.pull * dt;
		e.vx += (d.x - e.x) * 14 * dt;
	}
	if (d.closes > 0) return false;
	say(s, { type: 'shuts', x: d.x, y: fight.top });
	if (d.stands && train) say(s, { type: 'starts', x: d.x, y: fight.top });
	return true;
}
