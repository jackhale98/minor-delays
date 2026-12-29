import type { RoutinePart } from './content.ts';
import { climbIn, CLIMBS } from './growth.ts';
import { aloft, missed } from './habits.ts';
import { apart, die, gift, hit, say } from './hits.ts';
import type { Alongside, Doorway, Fight, Growth, Sim } from './state.ts';
import { loosen, roll } from './surroundings.ts';

// What a car does of its own accord, whoever's aboard: its doors open, and trains go by on the next track. Which of it happens, how often
// and what the train says is up to the stretch of line, in places.json. There's always a warning. None of it hurts her or takes hold of
// her: she can't go through an open door, and nothing closes on anyone.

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
/** Nothing new starts, or climbs in, this close to the end of a ride. */
const LAST = 3;
/** How long a train takes to go by. */
export const PASSING = 1.6;

/** Where something stands to hold a doorway. */
const inside = ({ fight }: Pick<Sim, 'fight'>, d: Doorway) => ({ x: d.x, y: fight.top + 8 });
/** Whether somewhere is in a doorway that's open now. */
export const atDoorway = ({ fight: { doorway: d, top } }: Pick<Sim, 'fight'>, at: { x: number; y: number }): boolean => !!d && d.warns <= 0 && Math.abs(at.x - d.x) < DOORWAY.half && at.y < top + 14;
/** Whether it's lost its nerve, and is on its way out past whatever's holding the doors. */
const scared = (s: Sim, d: Doorway, e: Growth): boolean => d.by !== undefined && d.by !== e.id && !!d.sought && e.stage === 0 && !e.got && loose(s, e);
/** The doorway it would rather stand in than go after her, or go back out of. */
export function post(s: Sim, e: Growth): { x: number; y: number; at: boolean } | null {
	const d = s.fight.doorway;
	if (d && scared(s, d, e)) return { x: d.x, y: s.fight.top + 4, at: false };
	if (!d || d.warns > 0 || d.holds <= 0 || s.fight.left <= LAST || !s.content.enemies[e.kind]!.holds || (d.by !== undefined && d.by !== e.id)) return null;
	const spot = inside(s, d), far = apart(e, spot);
	return far < HOLD.near ? { ...spot, at: far < HOLD.at } : null;
}

/** The car jolts, and everything goes that way but what's braced. She is if she's standing still. */
export function lurch(s: Sim, way: 1 | -1, braced: (e: Growth) => boolean = () => false): void {
	const { fight } = s, p = fight.player, damage = gift(s, 'brakeHit');
	fight.lurch = 0.6;
	for (const e of [...fight.growth]) {
		if (aloft(s, e) || braced(e)) continue;
		e.stun = Math.max(e.stun, 0.6);
		if (!s.content.enemies[e.kind]!.rooted) { e.vx += way * 330; e.thrown = true; }
		if (damage) hit(s, e, damage, { second: true });
	}
	loosen(s);
	roll(s, way);
	if (p.still < 0.12 && p.dashing <= 0) { p.vx += way * 300; p.thrown = 0.5; p.charge = 0; p.trail = []; } else p.charge = 1;
}

type Part<K extends RoutinePart['do']> = Extract<RoutinePart, { do: K }>;
type Clock = Sim['fight']['routine'][number];
/** What each part is: whether it's still at it, whether she's only been warned of it so far, how it starts when it's time, and what it does from then until it's over. A new one goes here and in RoutinePart. */
const PARTS: { [K in RoutinePart['do']]: { busy: (s: Sim) => boolean; coming: (s: Sim) => boolean; start: (s: Sim, part: Part<K>, clock: Clock, i: number) => void; step: (s: Sim, dt: number) => void } } = {
	doors: {
		busy: ({ fight }) => !fight.exits.length || !!fight.doorway,
		coming: ({ fight }) => !!fight.doorway && fight.doorway.warns > 0,
		// From the front of the train to the back, so whoever's seen one knows which is next.
		start(s, part, { turn }, i) {
			const { run, fight } = s, n = fight.exits.length, at = turn % n, x = fight.exits[run.direction ? n - 1 - at : at]!;
			fight.doorway = { x, warns: part.warns, left: part.open, next: 0.25, came: 0, holds: HOLD.most, part: i };
			say(s, { type: 'chime', x, y: fight.top });
		},
		step(s, dt) { if (s.fight.doorway) doorway(s, s.fight.doorway, dt); }
	},
	passes: {
		busy: ({ fight }) => !!fight.alongside,
		coming: ({ fight }) => !!fight.alongside && fight.alongside.left > 0,
		// The first comes the other way, and the next from behind.
		start(s, part, { turn }) {
			const ahead = s.run.direction ? 1 : -1, way = turn % 2 ? ahead : -ahead as 1 | -1;
			s.fight.alongside = { way, left: part.warns, of: part.warns };
			say(s, { type: 'nears', way, x: s.fight.player.x, y: s.fight.player.y });
		},
		step(s, dt) { if (s.fight.alongside) alongside(s, s.fight.alongside, dt); }
	}
};
const speak = (s: Sim, says: string) => say(s, { type: 'voice', says, x: s.fight.player.x, y: s.fight.player.y });

/** Whether the train's standing, because something's held its doors open. It doesn't go anywhere until they've shut. */
export const stuck = ({ doorway: d, left }: Pick<Fight, 'doorway' | 'left'>): boolean => !!d?.stands && left > LAST;
/** Whether there's a warning up. She's only ever told about one thing at a time. */
export const warned = (s: Sim): boolean => s.fight.braking > 0 || s.fight.routine.some((c) => PARTS[c.part.do].coming(s));

export function routine(s: Sim, dt: number): void {
	const { fight } = s;
	fight.routine.forEach((clock, i) => {
		const { part } = clock, { busy, start } = PARTS[part.do] as { busy: (s: Sim) => boolean; start: (s: Sim, part: RoutinePart, clock: Clock, i: number) => void };
		// Counted from when the last one was over.
		if (busy(s) || stuck(fight) || (clock.wait -= dt) > 0 || warned(s) || fight.left < LAST + part.warns) return;
		start(s, part, clock, i);
		clock.wait = part.every;
		clock.turn++;
		speak(s, part.says);
	});
	for (const what of new Set(fight.routine.map((c) => c.part.do))) PARTS[what].step(s, dt);
}

function alongside(s: Sim, a: Alongside, dt: number): void {
	const { fight } = s, before = a.left;
	a.left -= dt;
	if (before > 0 && a.left <= 0) {
		say(s, { type: 'passes', way: a.way, x: fight.player.x, y: fight.player.y });
		// Only what's on the move goes. Something about to pounce, holding a door or feeding has its feet planted.
		lurch(s, a.way, (e) => e.id === fight.doorway?.by || (e.stun <= 0 && (e.stage === 1 || !!post(s, e)?.at || fight.things.some((t) => t.by === e.id && t.fed))));
	} else if (a.left < -PASSING) fight.alongside = null;
}

/** Whether it could be sent out through a doorway. */
const loose = (s: Sim, e: Growth): boolean => e.health > 0 && !e.asleep && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);
/** Whatever held the doors has been dealt with, so they shut. What's on its way in goes back out, and so does whatever has only just got in. */
function clear(s: Sim, d: Doorway): void {
	const { fight } = s, pace = 1.6 / CLEAR.in;
	Object.assign(d, { left: CLEAR.in, clears: true });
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

function doorway(s: Sim, d: Doorway, dt: number): void {
	const { fight, content } = s, part = fight.routine[d.part]!.part as Part<'doors'>;
	if (d.warns > 0) { if ((d.warns -= dt) <= 0) say(s, { type: 'opens', x: d.x, y: fight.top }); return; }
	const spot = inside(s, d), p = fight.player, holder = d.clears || d.holds <= 0 || fight.left <= LAST ? undefined : fight.growth.filter((e) => content.enemies[e.kind]!.holds && e.health > 0 && !e.asleep && (e.id === d.by ? apart(e, spot) < HOLD.off : e.stun <= 0 && apart(e, spot) < HOLD.at)).sort((a, b) => apart(a, spot) - apart(b, spot))[0];
	if (holder) {
		if (!d.asked && !warned(s)) { d.asked = true; speak(s, part.held); }
		// Nobody gets by it straight away. Then they keep coming for as long as it stands there, unless she's coming for it.
		if (!d.stands) say(s, { type: 'stops', x: d.x, y: fight.top });
		if (d.by !== holder.id) { Object.assign(d, { falls: holder.health - HOLD.takes, had: holder.health, stands: true, been: undefined, sought: false, outside: 0 }); d.next = Math.max(d.next, RUSH.after); }
		// It has its back to the way out, so it goes if it's hit from in front. From along the car it only gets hurt.
		if (Math.abs(p.x - d.x) > HOLD.front) d.falls! -= d.had! - holder.health;
		d.had = holder.health;
		seek(fight, d, dt);
		d.holds -= dt;
		d.left = Math.max(d.left, HOLD.closes);
		if (holder.health <= d.falls!) { die(s, holder, true, 'out'); clear(s, d); }
	} else if (d.by !== undefined && d.holds > 0) clear(s, d);
	d.by = d.clears ? undefined : holder?.id;
	d.left -= dt;
	if (!d.clears && d.holds > 0 && fight.left > LAST) {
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
	if (d.left <= 0) {
		fight.doorway = null;
		say(s, { type: 'shuts', x: d.x, y: fight.top });
		if (d.stands) say(s, { type: 'starts', x: d.x, y: fight.top });
	}
}
