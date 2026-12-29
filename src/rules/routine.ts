import type { RoutinePart } from './content.ts';
import { climbIn } from './growth.ts';
import { aloft } from './habits.ts';
import { apart, clamp, die, gift, hit, say } from './hits.ts';
import type { Alongside, Curve, Doorway, Growth, Sim } from './state.ts';
import { loosen, roll, thing } from './surroundings.ts';

// What a car does of its own accord, whoever's aboard: its doors open, and trains go by on the next track. Which of it happens, how often
// and what the train says is up to the stretch of line, in places.json. There's always a warning. None of it hurts her or takes hold of
// her: she can't go through an open door, and nothing closes on anyone.

/** How far to each side of its middle an open doorway goes. What's lost its footing this near it is drawn out by this much, and how close to the wall it's gone. Then how fast counts as knocked off its feet. */
export const DOORWAY = { half: 17, beside: 14, deep: 38, pull: 900, gone: 6, knocked: 45 };
/** How near something has to be to go and stand in a doorway, how near counts as standing in it, and how long the doors take to close once it isn't. How many seconds of it they put up with, and how many times longer the rest take to squeeze by. */
const HOLD = { near: 60, at: 9, closes: 1, most: 9, slows: 4 };
/** Nothing new starts, or climbs in, this close to the end of a ride. */
const LAST = 3;
/** How long a train takes to go by. */
export const PASSING = 1.6;
/** How long a bend lasts, how hard it pulls on her and on growth, and how long it takes to get going. How near a pole she can hold it from. How far something has to have slid for the wall to hurt, and how long that stuns it. */
export const BEND = { lasts: 1.8, her: 520, growth: 560, builds: 0.35, grip: 20, far: 16, stun: 0.9, hit: 0.4 };

/** Where something stands to hold a doorway. */
const inside = ({ fight }: Pick<Sim, 'fight'>, d: Doorway) => ({ x: d.x, y: fight.top + 8 });
/** Whether somewhere is in a doorway that's open now. */
export const atDoorway = ({ fight: { doorway: d, top } }: Pick<Sim, 'fight'>, at: { x: number; y: number }): boolean => !!d && d.warns <= 0 && Math.abs(at.x - d.x) < DOORWAY.half && at.y < top + 14;
/** The doorway it would rather stand in than go after her. */
export function post(s: Sim, e: Growth): { x: number; y: number; at: boolean } | null {
	const d = s.fight.doorway;
	if (!d || d.warns > 0 || d.holds <= 0 || !s.content.enemies[e.kind]!.holds || (d.by !== undefined && d.by !== e.id)) return null;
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
	},
	curves: {
		busy: ({ fight }) => !!fight.curve,
		coming: ({ fight }) => !!fight.curve && fight.curve.left > 0,
		start(s, part, { turn }) {
			const way = part.ways[turn % part.ways.length]!;
			s.fight.curve = { way, left: part.warns, of: part.warns, from: {}, her: 0, held: false, bumped: false };
			say(s, { type: 'squeals', way, x: s.fight.player.x, y: s.fight.player.y });
		},
		step(s, dt) { if (s.fight.curve) curve(s, s.fight.curve, dt); }
	}
};
const speak = (s: Sim, says: string) => say(s, { type: 'voice', says, x: s.fight.player.x, y: s.fight.player.y });

/** Whether there's a warning up. She's only ever told about one thing at a time. */
export const warned = (s: Sim): boolean => s.fight.braking > 0 || s.fight.routine.some((c) => PARTS[c.part.do].coming(s));

export function routine(s: Sim, dt: number): void {
	const { fight } = s;
	fight.routine.forEach((clock, i) => {
		const { part } = clock, { busy, start } = PARTS[part.do] as { busy: (s: Sim) => boolean; start: (s: Sim, part: RoutinePart, clock: Clock, i: number) => void };
		// Counted from when the last one was over.
		if (busy(s) || (clock.wait -= dt) > 0 || warned(s) || fight.left < LAST + part.warns) return;
		start(s, part, clock, i);
		clock.wait = part.every;
		clock.turn++;
		speak(s, part.says);
	});
	for (const what of new Set(fight.routine.map((c) => c.part.do))) PARTS[what].step(s, dt);
}

/** The poles there are to hold. */
const poles = (s: Sim) => s.fight.things.filter((t) => thing(s, t).grip);
/** Everything slides to the outside of the bend. Whoever has a pole stays put, and so does whoever's against that wall already. */
function curve(s: Sim, c: Curve, dt: number): void {
	const { fight } = s, p = fight.player, before = c.left, near = c.way > 0 ? fight.bottom : fight.top;
	c.left -= dt;
	c.held = p.still > 0 && p.thrown <= 0 && poles(s).some((t) => apart(t, p) < BEND.grip);
	if (before > 0 && c.left <= 0) { c.her = p.y; for (const e of fight.growth) c.from[e.id] = e.y; say(s, { type: 'leans', way: c.way, x: p.x, y: p.y }); }
	if (c.left > 0) return;
	if (c.left < -BEND.lasts) { fight.curve = null; return; }
	const pull = c.way * Math.min(1, -c.left / BEND.builds) * dt;
	if (c.held) { c.her = p.y; p.vy = 0; }
	else {
		if (p.dashing <= 0) p.vy += BEND.her * pull;
		// Into the wall: she loses her charge and her footing, and that's all.
		if (!c.bumped && Math.abs(p.y - near) < 6 && Math.abs(p.y - c.her) > BEND.far) { c.bumped = true; p.thrown = 0.4; p.charge = 0; p.trail = []; say(s, { type: 'bump', x: p.x, y: p.y }); }
	}
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || e.asleep || s.content.enemies[e.kind]!.rooted || aloft(s, e)) continue;
		e.vy += BEND.growth * pull;
		const from = c.from[e.id] ??= e.y;
		if (Math.abs(e.y - near) > 6 || Math.abs(e.y - from) < BEND.far) continue;
		c.from[e.id] = e.y;
		hit(s, e, BEND.hit + gift(s, 'slam'), { touch: 'strike' });
		e.stun = Math.max(e.stun, BEND.stun);
		say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
	}
	for (const t of fight.things) if (thing(s, t).rolls) t.y = clamp(t.y + c.way * 58 * Math.min(1, -c.left / BEND.builds) * dt, fight.top + 6, fight.bottom - 3);
}

function alongside(s: Sim, a: Alongside, dt: number): void {
	const { fight } = s, before = a.left;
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
	const spot = inside(s, d), holder = d.holds <= 0 ? undefined : fight.growth.filter((e) => content.enemies[e.kind]!.holds && e.health > 0 && !e.asleep && e.stun <= 0 && apart(e, spot) < HOLD.at).sort((a, b) => apart(a, spot) - apart(b, spot))[0];
	if (holder) {
		// It's the first of the lot to get in, and nobody gets by it straight away. That's her chance.
		if (!d.asked && !warned(s)) { d.asked = true; speak(s, part.held); }
		if (d.holds === HOLD.most) d.next = Math.max(d.next, part.comes * HOLD.slows);
		// It lets go in the end, and comes after her with the rest.
		d.holds -= dt;
		d.left = Math.max(d.left, HOLD.closes);
	}
	d.by = holder?.id;
	d.left -= dt;
	if ((d.next -= dt) <= 0 && d.holds > 0 && fight.left > LAST) { d.next = part.comes * (holder ? HOLD.slows : 1); climbIn(s, d.x, fight.top + 7, part.joins, !d.came++, !!holder); }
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
