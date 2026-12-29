import type { RoutinePart } from './content.ts';
import { climbIn } from './growth.ts';
import { aloft } from './habits.ts';
import { apart, die, gift, hit, say } from './hits.ts';
import type { Doorway, Growth, Sim } from './state.ts';
import { loosen, roll } from './surroundings.ts';

// What a car does of its own accord, whoever's aboard: its doors open, and trains go by on the next track. Which of it happens, how often
// and what the train says is up to the stretch of line, in places.json. There's always a warning. None of it hurts her or takes hold of
// her: she can't go through an open door, and nothing closes on anyone.

/** How far to each side of its middle an open doorway goes. What's lost its footing this near it is drawn out by this much, and how close to the wall it's gone. Then how fast counts as knocked off its feet. */
export const DOORWAY = { half: 17, beside: 14, deep: 38, pull: 900, gone: 6, knocked: 45 };
/** How near something has to be to go and stand in a doorway, how near counts as standing in it, how long the doors take to close once it isn't, and how many times longer the rest take to squeeze by it. */
const HOLD = { near: 60, at: 9, closes: 1, slows: 2.4 };
/** Nothing new starts, or climbs in, this close to the end of a ride. */
const LAST = 3;
/** How long a train takes to go by. */
export const PASSING = 1.6;

/** Where something stands to hold a doorway. */
const inside = ({ fight }: Pick<Sim, 'fight'>, d: Doorway) => ({ x: d.x, y: fight.top + 8 });
/** Whether somewhere is in a doorway that's open now. */
export const atDoorway = ({ fight: { doorway: d, top } }: Pick<Sim, 'fight'>, at: { x: number; y: number }): boolean => !!d && d.warns <= 0 && Math.abs(at.x - d.x) < DOORWAY.half && at.y < top + 14;
/** The doorway it would rather stand in than go after her. */
export function post(s: Sim, e: Growth): { x: number; y: number; at: boolean } | null {
	const d = s.fight.doorway;
	if (!d || d.warns > 0 || !s.content.enemies[e.kind]!.holds || (d.by !== undefined && d.by !== e.id)) return null;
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
/** How each part starts, when it's time. */
const START: { [K in RoutinePart['do']]: (s: Sim, part: Part<K>, clock: Clock, i: number) => void } = {
	// From the front of the train to the back, so whoever's seen one knows which is next.
	doors({ run, fight }, part, { turn }, i) {
		const n = fight.exits.length, at = turn % n;
		fight.doorway = { x: fight.exits[run.direction ? n - 1 - at : at]!, warns: part.warns, left: part.open, next: 0.25, part: i };
	},
	// The first comes the other way, and the next from behind.
	passes(s, part, { turn }) {
		const ahead = s.run.direction ? 1 : -1, way = turn % 2 ? ahead : -ahead as 1 | -1;
		s.fight.alongside = { way: way as 1 | -1, left: part.warns, of: part.warns };
		say(s, { type: 'nears', way: way as 1 | -1, x: s.fight.player.x, y: s.fight.player.y });
	}
};
const speak = (s: Sim, says: string) => say(s, { type: 'voice', says, x: s.fight.player.x, y: s.fight.player.y });

export function routine(s: Sim, dt: number): void {
	const { fight } = s;
	fight.routine.forEach((clock, i) => {
		const { part } = clock, busy = part.do === 'doors' ? !fight.exits.length || !!fight.doorway : !!fight.alongside;
		// Counted from when the last one was over. It waits for the brakes, or there'd be two warnings at once.
		if (busy || (clock.wait -= dt) > 0 || fight.braking > 0 || fight.left < LAST + part.warns) return;
		(START[part.do] as (s: Sim, part: RoutinePart, clock: Clock, i: number) => void)(s, part, clock, i);
		clock.wait = part.every;
		clock.turn++;
		speak(s, part.says);
		if (fight.doorway && part.do === 'doors') say(s, { type: 'chime', x: fight.doorway.x, y: fight.top });
	});
	if (fight.doorway) doorway(s, fight.doorway, dt);
	const a = fight.alongside;
	if (!a) return;
	const before = a.left;
	a.left -= dt;
	if (before > 0 && a.left <= 0) {
		say(s, { type: 'passes', way: a.way, x: fight.player.x, y: fight.player.y });
		// Only what's on the move goes. Something about to pounce, holding a door or feeding has its feet planted.
		lurch(s, a.way, (e) => e.stun <= 0 && (e.stage === 1 || !!post(s, e)?.at || fight.things.some((t) => t.by === e.id && t.fed)));
	} else if (a.left < -PASSING) fight.alongside = null;
}

function doorway(s: Sim, d: Doorway, dt: number): void {
	const { fight, content } = s, part = fight.routine[d.part]!.part as Part<'doors'>;
	if (d.warns > 0) { if ((d.warns -= dt) <= 0) say(s, { type: 'opens', x: d.x, y: fight.top }); return; }
	const spot = inside(s, d), holder = fight.growth.filter((e) => content.enemies[e.kind]!.holds && e.health > 0 && !e.asleep && e.stun <= 0 && apart(e, spot) < HOLD.at).sort((a, b) => apart(a, spot) - apart(b, spot))[0];
	if (holder && !d.asked) { d.asked = true; speak(s, part.held); }
	d.by = holder?.id;
	d.left -= dt;
	if (holder) d.left = Math.max(d.left, HOLD.closes);
	if ((d.next -= dt) <= 0 && fight.left > LAST) { d.next = part.comes * (holder ? HOLD.slows : 1); climbIn(s, d.x, fight.top + 7, part.joins); }
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || e.asleep || content.enemies[e.kind]!.rooted || aloft(s, e) || (e.stun <= 0 && (Math.hypot(e.vx, e.vy) < DOORWAY.knocked || e.vy > DOORWAY.knocked))) continue;
		const off = Math.abs(e.x - d.x), deep = e.y - fight.top;
		if (off >= DOORWAY.half + DOORWAY.beside || deep >= DOORWAY.deep) continue;
		if (off < DOORWAY.half && deep < DOORWAY.gone) { die(s, e, true, 'out'); continue; }
		e.vy -= DOORWAY.pull * dt;
		e.vx += (d.x - e.x) * 14 * dt;
	}
	if (d.left <= 0) { fight.doorway = null; say(s, { type: 'shuts', x: d.x, y: fight.top }); }
}
