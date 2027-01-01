import { turns } from './boss.ts';
import type { Behavior, FightContent, Found } from './content.ts';
import { aloft, HABITS, named, overhead, seeks, turn, twistStep } from './habits.ts';
import { apart, arc, clamp, die, dodged, frozen, gift, hit, hurt, say, wake } from './hits.ts';
import { BRUISED } from './hose.ts';
import { between, hash, pick, random } from './random.ts';
import { shutIn } from './key.ts';
import { bracing, led, lets, misses, slows, tame, walks, wants } from './parts.ts';
import { post } from './parts/doors.ts';
import type { Growth, Sim, ThingHere } from './state.ts';
import { beside, clearOf, crash, crosses, edge, ends, keepOut, onFloor, place, shockAt, thing, under, WALL } from './surroundings.ts';
import { ahead, trackOf } from './track.ts';

const SHIFT = (s: Sim) => s.content.shifts.kinds[s.run.kind]!;

/** How many minutes from home you are by train, which is what makes growth tougher. Between two stops it's the nearer one that counts, and on a ride past several it's the middle of the ride, so it's the same going out and coming back. A long way out, each one more counts for less. */
export function farOut({ content, run, fight }: Pick<Sim, 'content' | 'run' | 'fight'>): number {
	const { after, counts } = content.shifts.far.eases, eased = (minutes: number) => (minutes > after ? after + (minutes - after) * counts : minutes), from = (id: string | null) => (id === null ? Infinity : run.out[id] ?? Infinity), here = run.at.station;
	if (fight.kind !== 'car' && fight.kind !== 'tunnel' && fight.kind !== 'bus') return eased(from(here));
	const stops = [here, ...(run.going.length ? run.going : [ahead(trackOf(run), here, run.direction)[0] ?? null])];
	return eased(stops.slice(1).reduce((sum, at, i) => sum + Math.min(from(stops[i]!), from(at)), 0) / (stops.length - 1));
}

export function spawn(s: Sim, kind: string, x: number, y: number, more: Partial<Growth> = {}): Growth {
	const { health, rooted, steady } = s.content.enemies[kind]!, full = steady ? health : health * (1 + farOut(s) * s.content.shifts.far.health) * (rooted ? 1 : SHIFT(s).toughness);
	const e: Growth = {
		id: s.run.ids++, kind, nest: false, dead: false, x, y, vx: 0, vy: 0, health: full, full, face: 1, asleep: false, stun: 0, rust: 0, rusting: 0, thrown: false,
		stage: 0, timer: 0.6 + random(s.run), second: 3 + random(s.run) * 2, phase: random(s.run) * 9, ax: 0, ay: 0, held: 0, ...more
	};
	s.fight.growth.push(e.rides === undefined ? clearOf(s, e, girth(s, e)) : e);
	say(s, { type: 'spawn', id: e.id, kind, x: e.x, y: e.y });
	return e;
}

/** How many nests a room starts with: one for each number it gives that she's at least that many minutes from home. */
export const nestsIn = (s: Sim): number => { const far = farOut(s); return s.content.rooms[s.fight.room]!.nests?.from.filter((m) => m <= far).length ?? 0; };
/** The growth that has to be burned out of a room. It's tougher with every minute. */
export function nest(s: Sim): void {
	const { fight } = s, { nests } = s.content.rooms[fight.room]!, far = farOut(s);
	if (!nests) throw new Error(`${fight.room} has no nests to clear`);
	const count = fight.nests = nestsIn(s), health = s.content.enemies[nests.enemy]!.health + far * nests.perMinute;
	for (let i = 0; i < count; i++) spawn(s, nests.enemy, fight.back?.x ?? nests.at?.[i]?.x ?? fight.width * (0.36 + (i + 0.5) / count * 0.59), fight.back?.y ?? nests.at?.[i]?.y ?? (i % 2 ? fight.bottom - 22 : fight.top + 26), { nest: true, health, full: health, timer: 1.5 + i });
}
/** Which twist one of these has, if any. It only goes by what's already settled, so it never changes what the dice come up with. */
function twistOf(s: Sim, kind: string, id: number): string | undefined {
	const { fight, run, content } = s;
	if (!fight.wears[kind] || content.enemies[kind]!.plain) return undefined;
	let at = hash(`${run.seed}/twist/${id}`) / 4294967296;
	return Object.entries(fight.twists).find(([twist, chance]) => {
		const { hidden, loads } = content.twists[twist]!;
		return !hidden && (!loads || ((fight.kind === 'car' || fight.kind === 'bus') && !!run.train && loads.includes(run.train.load))) && (at -= chance) < 0;
	})?.[0];
}
/** One comes up, with whatever twist it has. If its kind comes in a line, `behind` more are on their way up after it. */
export function bring(s: Sim, kind: string, x: number, y: number, more: Partial<Growth> = {}, behind = (s.content.enemies[kind]!.comes ?? 1) - 1): Growth {
	const e = spawn(s, kind, x, y, { twist: twistOf(s, kind, s.run.ids), ...more });
	if (e.twist === undefined) delete e.twist;
	// Asleep, they're already all there, in a row.
	if (e.asleep) for (let i = 1, last = e.id; i <= behind; i++) last = spawn(s, kind, x + i * 8, y, { ...more, after: last }).id;
	else if (behind > 0) s.fight.coming.push({ kind, x: e.x, y: e.y, left: LINE, more: behind - 1, after: e.id });
	return e;
}
/** How long after one of a line the next comes up. */
const LINE = 0.28;
/** Ten fifths are two, and not a hair less. */
const hundredths = (n: number) => Math.round(n * 100) / 100;
/** How full the room is. A small one doesn't take up a whole place. */
export const crowd = (s: Sim, of: readonly { kind: string; more?: number }[]) => hundredths(of.reduce((sum, { kind, more = 0 }) => sum + (s.content.enemies[kind]!.counts ?? 1) * (1 + more), 0));

/** Whether there's room for more to turn up, if this many more than usual would do. */
export const roomy = (s: Sim, over = 0) => crowd(s, [...s.fight.growth, ...s.fight.coming]) < 9 + over + farOut(s) * s.content.shifts.far.crowd;

/** Which growth could turn up here now, and how likely each is. `more` are kinds that turn up here as well as anywhere they usually would. */
export function mix(s: Sim, more: readonly ({ enemy: string } & Found)[] = []): [string, number][] {
	const { fight } = s, far = farOut(s);
	const share = (f: Found) => (((f.minutes ?? 0) <= far || (f.orRide !== undefined && fight.length > f.orRide)) && (f.wait ?? 0) <= fight.waited ? f.share + (f.perMinute ?? 0) * far : 0);
	const { joins = [], without = [], rail } = s.content.rooms[fight.room]!, has = { door: fight.exits.length > 0, rail: !!rail };
	return Object.entries(s.content.enemies).flatMap(([id, e]): [string, number][] => {
		if (e.hidden || without.includes(id) || !lets(s, e) || (e.needs && !has[e.needs]) || (e.most !== undefined && [...fight.growth, ...fight.coming].filter((o) => o.kind === id).length >= e.most)) return [];
		const weight = [...(e.found[fight.lights ? 'station' : fight.kind === 'bus' ? 'car' : fight.kind] ?? []), ...[...joins, ...more].filter((j) => j.enemy === id)].reduce((sum, f) => sum + share(f), 0);
		return weight > 0 ? [[id, weight]] : [];
	});
}

/** What's on the platform when the nests are in a room off it: whoever that place says is there, or a handful of the usual, over between her and the way in. */
export function guard(s: Sim): void {
	const { content, run, fight } = s, { platform } = content.beyond[run.at.station]!, p = fight.player, down = content.rooms[fight.room]!.uses!.find((u) => u.does === 'down')!;
	if (platform) return platform.forEach(({ kind, x, y }) => void bring(s, kind, x, y));
	const { many, perMinute } = content.shifts.platform, all = Math.round((many + farOut(s) * perMinute) * SHIFT(s).growth);
	for (let i = 0; i < all; i++) {
		const kind = pick(run, mix(s)), spots = Array.from({ length: 12 }, () => ({ x: between(run, WALL + 10, fight.width - WALL - 10), y: between(run, fight.top + 10, fight.bottom - 6) }));
		// None of them near enough to get at her the moment she's off the train, and most of them by the way in.
		const at = spots.filter((o) => apart(o, p) > 165).sort((a, b) => apart(a, down) - apart(b, down))[i % 3];
		if (kind && at) bring(s, kind, at.x, at.y);
	}
}

/** How many come up together on a ride. If only a share of them do, part of one is a chance of one. */
export function swell(s: Sim, share = 1): number {
	const many = (2.6 + farOut(s) * s.content.shifts.far.wave) * SHIFT(s).growth * s.fight.load;
	return share === 1 ? Math.round(many) : Math.floor(many * share + random(s.run));
}
/** How long there's something to see on the floor before one comes up. */
const WARNS = 0.8;
/** A wave: each one gives a moment's warning on the floor before it comes up, away from you but not out of sight. */
export function wave(s: Sim, count: number): void {
	const { run, fight } = s, walls = fight.things.filter((t) => t.box);
	for (let left = count; left > 0 && roomy(s);) {
		const kind = pick(run, mix(s));
		if (!kind) return;
		const { comes = 1, counts = 1 } = s.content.enemies[kind]!;
		left -= comes * counts;
		let x = 0, y = 0;
		for (let k = 0; k < 30; k++) {
			x = between(run, 20, fight.width - 20);
			y = between(run, fight.top + 8, fight.bottom - 6);
			if (apart({ x, y }, fight.player) >= 62 && Math.abs(x - fight.player.x) <= 240 && !walls.some((t) => beside(t, { x, y }, 10))) break;
		}
		fight.coming.push(clearOf(s, { kind, x, y, left: WARNS, ...(comes > 1 && { more: comes - 1 }) }, 10));
	}
}
/** One of these comes up from somewhere it's been shown to be coming, if there's room for it. */
export function comeUp(s: Sim, kind: string, x: number, y: number): void { if (roomy(s)) bring(s, kind, x + between(s.run, -8, 8), y, { stun: 0.4 }); }

/** One of the usual comes up at a spot, with the same moment's warning as a wave, if there's room for it. */
export function comeAt(s: Sim, x: number, y: number): void {
	const kind = roomy(s) ? pick(s.run, mix(s)) : undefined, { comes = 1 } = kind ? s.content.enemies[kind]! : {};
	if (kind) s.fight.coming.push(clearOf(s, { kind, x, y, left: WARNS, ...(comes > 1 && { more: comes - 1 }) }, 10));
}

/** How long it takes one to climb in. */
export const CLIMBS = 0.35;
/** One climbs in through an open door. Nothing that hangs from the rail does. Something that would hold it open only does if it `can`, and never while there's another about, unless this isn't the one they hold and it's `any`. The small ones come one at a time if it's a `squeeze`, and then `over` is how many more than usual there can be. */
export function climbIn(s: Sim, x: number, y: number, more: readonly ({ enemy: string } & Found)[] = [], can: boolean | 'any' = true, squeeze = false, over = 0): void {
	const { enemies } = s.content, held = can !== 'any' && (!can || [...s.fight.growth, ...s.fight.coming].some((e) => enemies[e.kind]!.holds));
	const kind = roomy(s, over) ? pick(s.run, mix(s, more).filter(([id]) => enemies[id]!.needs !== 'rail' && !(held && enemies[id]!.holds))) : undefined;
	if (kind) s.fight.coming.push({ kind, x: x + between(s.run, -6, 6), y, left: CLIMBS, ...(!squeeze && (enemies[kind]!.comes ?? 1) > 1 && { more: enemies[kind]!.comes! - 1 }) });
}

/** What each behavior does in a moment: it returns the way it wants to walk, at what speed. */
type Step = [number, number];
const BEHAVE: { [K in Exclude<Behavior['do'], keyof typeof HABITS>]: (s: Sim, e: Growth, b: Extract<Behavior, { do: K }>, dt: number, to: { dx: number; dy: number; d: number }) => Step } = {
	chase(s, e, b, _, { dx, dy, d }) {
		const speed = (b.speed + farOut(s) * b.perMinute) * SHIFT(s).speed, weave = Math.sin(e.phase * 3) * b.weave;
		return [(dx / d - dy / d * weave) * speed, (dy / d + dx / d * weave) * speed];
	},
	lunge(s, e, b, dt, { dx, dy, d }) {
		e.timer -= dt;
		if (e.stage === 0) {
			if (e.timer < 0 && d < b.range && !e.round && !bracing(s.fight)) Object.assign(e, { stage: 1, timer: b.windup, ax: dx / d, ay: dy / d });
			return [dx / d * b.speed, dy / d * b.speed];
		}
		if (e.stage === 1) {
			if (e.timer > 0.3) { e.ax = dx / d; e.ay = dy / d; }
			if (e.timer < 0) {
				Object.assign(e, { stage: 2, timer: b.lasts, vx: e.ax * b.rush, vy: e.ay * b.rush, second: 0 });
				if (b.shocks) shockAt(s, e.x, e.y);
				say(s, { type: 'dash', x: e.x, y: e.y });
			}
			return [0, 0];
		}
		if (b.leaves && e.timer > 0 && (e.second -= dt) < 0) {
			e.second = 0.09;
			const mine = s.fight.things.filter((t) => t.left !== null);
			if (mine.length > 24) mine[0]!.left = 0;
			const { wet, size } = s.content.things[b.leaves]!, at = wet ? onFloor(s, e, size) : e;
			place(s, b.leaves, at.x, at.y, undefined, 5);
		}
		if (e.timer < -0.25) Object.assign(e, { stage: 0, timer: b.rest + random(s.run) });
		return [0, 0];
	},
	spit(s, e, b, dt, { dx, dy, d }) {
		e.timer -= dt;
		if (e.stage === 1) {
			if (e.timer < 0) {
				Object.assign(e, { stage: 0, timer: b.every });
				const at = Math.atan2(dy, dx);
				for (const off of s.fight.player.still > b.fanAfter ? [-b.fan, 0, b.fan] : [0]) spit(s, e, at + off, b.spitSpeed);
				say(s, { type: 'spit', x: e.x, y: e.y });
			}
			return [0, 0];
		}
		if (e.timer < 0) Object.assign(e, { stage: 1, timer: b.windup });
		const speed = d < b.near ? -b.speed : d > b.far ? b.speed : 0, side = b.strafe * Math.sin(e.phase * 0.7);
		return [dx / d * speed - dy / d * side, dy / d * speed + dx / d * side];
	},
	breed(s, e, b, dt) {
		if (shutIn(s, e)) return [0, 0];
		if (e.nest && apart(e, s.fight.player) > (s.content.rooms[s.fight.room]!.nests?.near ?? Infinity)) return [0, 0];
		e.timer -= dt;
		e.second -= dt;
		if (e.timer < 0 && !(e.nest && s.content.rooms[s.fight.room]!.nests?.still)) {
			e.timer = (s.content.rooms[s.fight.room]!.nests?.every ?? b.every) / SHIFT(s).growth;
			// The rest of a line that's still coming up has its place already.
			const kind = crowd(s, [...s.fight.growth, ...s.fight.coming.filter((c) => c.after !== undefined)]) < (s.content.rooms[s.fight.room]!.nests?.most ?? b.crowd) + farOut(s) * s.content.shifts.far.breed ? pick(s.run, mix(s)) : undefined, a = random(s.run) * Math.PI * 2;
			// In front of it or beside it, where they can be seen coming out.
			if (kind) bring(s, kind, e.x + Math.cos(a) * 18, e.y + Math.abs(Math.sin(a)) * 12, { stun: 0.4 });
		}
		if (e.second < 0 && apart(e, s.fight.player) < b.ringRange && !misses(s, e)) {
			ringOut(s, e, b, random(s.run));
		}
		return [0, 0];
	},
	boss(s, e, b, dt, { dx, dy }) { turns(s, e, b, dt, { x: e.x + dx, y: e.y + dy }); return [0, 0]; }
};

const spit = (s: Sim, e: Growth, angle: number, speed: number) => void s.fight.spits.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, left: 4, by: e.kind });

/** Spits all round, turned by this share of the gap between two of them. */
export function ringOut(s: Sim, e: Growth, b: Extract<Behavior, { do: 'breed' }>, turn: number): void {
	e.second = b.ringEvery;
	for (let i = 0; i < b.ring; i++) spit(s, e, (i + turn) / b.ring * Math.PI * 2, b.spitSpeed);
	say(s, { type: 'spit', x: e.x, y: e.y });
}

export function spits(s: Sim, dt: number): void {
	// A trail only burns spit while you walk, or one step and then standing still would keep you safe for good.
	const { fight } = s, p = fight.player, walls = fight.things.filter((t) => thing(s, t).stops?.includes('spit')), burns = p.still > 0 ? 0 : s.content.weapons[s.run.weapon]!.moving?.find((part) => part.do === 'trail')?.burns ?? 0;
	if (frozen(fight)) return;
	for (const o of fight.spits) {
		o.x += o.vx * dt;
		o.y += o.vy * dt;
		o.left -= dt;
		if (o.x < 10 || o.x > fight.width - 10 || o.y < fight.top - 4 || o.y > fight.bottom + 8 || walls.some((t) => beside(t, o, 0))) o.left = 0;
		else {
			const at = burns ? p.trail.find((t) => apart(o, t) < burns) : undefined;
			if (at) { arc(s, at, o); o.left = 0; dodged(s); } else if (apart(o, p) < 7) { hurt(s, o, o.by); if (p.dashing <= 0) o.left = 0; }
		}
	}
	fight.spits = fight.spits.filter((o) => o.left > 0);
}

/** How close you can get to sleeping growth: creeping is quieter than walking, and dashing wakes everything. In a tunnel it only sleeps soundly once the trains have stopped. */
const noise = (s: Sim, push: number) => { const p = s.fight.player; return (p.still > 0.3 ? 20 : p.dashing > 0 ? 70 : push < 0.6 ? 26 : 42) * (s.fight.kind === 'tunnel' ? SHIFT(s).hears : 1); };

/** How much room it needs around solid things. It squeezes in a little. */
const girth = ({ content }: Pick<Sim, 'content'>, e: Growth) => content.enemies[e.kind]!.size * 0.6;
const blocked = (s: Sim, e: Growth) => s.fight.things.some((t) => thing(s, t).solid && !t.box && apart(e, t) < t.size + girth(s, e));
/** How long it pushes at something solid before it goes around, the least of its pace that counts as getting closer, how much closer it has to be when it comes out the other side, and how long before it climbs over. */
const AROUND = { after: 0.4, closer: 0.2, gains: 4, climbs: 6 };
/** Whether nothing solid is between it and there. */
function clearTo(s: Sim, e: Growth, dx: number, dy: number): boolean {
	const far = dx * dx + dy * dy || 1;
	return !s.fight.things.some((t) => {
		if (t.box) return thing(s, t).solid && crosses(t.box, e, dx, dy, girth(s, e) - 0.5);
		const along = clamp(((t.x - e.x) * dx + (t.y - e.y) * dy) / far, 0, 1);
		return along > 0 && thing(s, t).solid && Math.hypot(e.x + dx * along - t.x, e.y + dy * along - t.y) < t.size + girth(s, e);
	});
}
/** How far over something solid it is while it climbs, from 0 at the edge to 1 in the middle. */
export const over = (content: FightContent, e: Growth, t: ThingHere): number => (e.round?.over && content.things[t.kind]!.solid && !t.box ? Math.max(0, 1 - apart(e, t) / (t.size + girth({ content }, e))) : 0);
/** Which way it walks while it's going around something: along the edge, until there's nothing in the way or that's behind it and it's closer than when it was stopped. Shut in, it climbs over everything until there's nothing in the way. */
function around(s: Sim, e: Growth, [x, y]: Step, dt: number, { dx, dy }: { dx: number; dy: number }): Step {
	const { round } = e, t = round && s.fight.things.find((o) => o.id === round.thing);
	if (!round || !(x || y)) return [x, y];
	const at = t && edge(t, e), ox = at ? e.x - at.x : 0, oy = at ? e.y - at.y : 0;
	// Nothing climbs a wall, so going the long way around one doesn't count.
	if (!t?.box) round.spent += dt;
	round.over ||= round.spent > AROUND.climbs;
	if (!t || x * dx + y * dy <= 0 || (round.over ? !blocked(s, e) && clearTo(s, e, dx, dy) : clearTo(s, e, dx, dy) || (ox * dx + oy * dy > 0 && Math.hypot(dx, dy) < round.within))) { e.round = undefined; return [x, y]; }
	if (round.over && !t.box) return [x, y];
	const pace = Math.hypot(x, y) / (Math.hypot(ox, oy) || 1) * round.way;
	return [-oy * pace, ox * pace];
}
/** Sets off around something. For a wall that's by whichever end of it is the shorter way, out of the ones that aren't shut. Something at the foot of a wall that's in the way too is only the start of it, so that goes by the wall's ends as well. */
function goRound(s: Sim, e: Growth, t: ThingHere, dx: number, dy: number): NonNullable<Growth['round']> {
	const { fight } = s, room = girth(s, e), wall = t.box ? t : fight.things.find((w) => w.box && thing(s, w).solid && beside(w, t, t.size + room * 2) && crosses(w.box, e, dx, dy, room - 0.5));
	const at = edge(wall ?? t, e), ox = e.x - at.x, oy = e.y - at.y;
	let way: 1 | -1 = ox * dy - oy * dx >= 0 ? 1 : -1;
	if (wall) {
		const [left, top, right, bottom] = wall.box!, long = (w: 1 | -1) => {
			const x = oy ? (-oy * w > 0 ? right : left) : at.x, y = oy ? at.y : ox * w > 0 ? bottom : top;
			return x < ends(fight) || x > fight.width - ends(fight) || y < fight.top + 3 || y > fight.bottom ? Infinity : apart(e, { x, y }) + apart({ x, y }, { x: e.x + dx, y: e.y + dy });
		};
		if (long(1) !== long(-1)) way = long(1) < long(-1) ? 1 : -1;
	}
	return { thing: t.id, way, within: Math.hypot(dx, dy) - AROUND.gains, spent: 0, over: false };
}
/** After it has moved: notices when something solid has it stuck, and whatever else it meets on the way around. `was` is how far off it was, and `walls` whether it's up against the edge of the room. */
function heldUp(s: Sim, e: Growth, [x, y]: Step, dt: number, to: { x: number; y: number }, was: number, at: ThingHere | null, walls: boolean): void {
	const { round } = e, dx = to.x - e.x, dy = to.y - e.y, d = Math.hypot(dx, dy) || 1, toward = (x * dx + y * dy) / d * dt;
	if (round) {
		// It can climb over a thing and not over a wall, so it follows the wall and climbs whatever's beside it.
		if (at && round.over) { if (at.id !== round.thing) e.round = { ...goRound(s, e, at, dx, dy), over: true }; return; }
		const side = at && edge(at, e);
		// Something else beside it is the next part of the same edge. The end of the room isn't, so it tries the other way.
		if (at && side && at.id !== round.thing && x * (e.x - side.x) + y * (e.y - side.y) < 0) round.thing = at.id;
		else if (walls) round.way = round.way > 0 ? -1 : 1;
		return;
	}
	if (toward <= 0) return;
	// Wedged between two things it's knocked back and forth, so it's how much closer it gets over a while that counts.
	e.held = Math.max(0, e.held + (at ? 1 - clamp((was - d) / toward, -1, 1) / AROUND.closer : -1) * dt);
	if (!at || e.held < AROUND.after) return;
	e.held = 0;
	e.round = goRound(s, e, at, dx, dy);
}

/** How near something lit growth has to get before it's had what's in it. */
const DRINKS = 12;
/** What it would rather have than her, if there's something like that about. Once it's been, it comes away stronger and goes for her. */
function lured(s: Sim, e: Growth): { x: number; y: number } | null {
	const { lure } = s.fight, { rooted, harmless } = s.content.enemies[e.kind]!;
	if (!lure || e.fed || rooted || harmless || apart(e, lure) > lure.reach) return null;
	if (apart(e, lure) > DRINKS) return lure;
	const more = e.full * lure.health;
	Object.assign(e, { fed: lure.speed, full: e.full + more, health: e.health + more });
	say(s, { type: 'fed', id: e.id, kind: e.kind, x: e.x, y: e.y });
	return null;
}
/** Something climbs out of what it was in. */
export function letOut(s: Sim, { x, y }: { x: number; y: number }, enemy?: string): void {
	const kind = enemy ?? pick(s.run, mix(s));
	if (kind) bring(s, kind, x, y + 12, { stun: 0.6 });
}

export function live(s: Sim, e: Growth, dt: number, push: number): void {
	const { fight } = s, p = fight.player, { size, behavior, rooted, harmless } = s.content.enemies[e.kind]!;
	e.phase += dt;
	const away = aloft(s, e);
	if (e.soaked) e.soaked = Math.max(0, e.soaked - dt);
	if (e.bruised) e.bruised = Math.max(0, e.bruised - dt);
	// Water doesn't stop it, and shut doors do.
	if (e.rusting > 0 && (!away || !rooted || e.under)) {
		e.rusting -= dt;
		e.health -= e.rust * dt;
		if (e.health <= 0) return die(s, e);
	}
	if (e.asleep) { if (apart(e, p) < noise(s, push)) wake(s, e); return; }
	if (e.under || e.rides !== undefined) return;
	if (e.twist) twistStep(s, e, dt);
	if (away && !rooted) return overhead(s, e, dt);
	const rushing = behavior.do === 'lunge' && e.stage === 2, slow = Math.exp(-(rushing ? 0.6 : 6) * dt);
	e.x += e.vx * dt;
	e.y += e.vy * dt;
	e.vx *= slow;
	e.vy *= slow;
	// A doorway to hold or something lit to feed on comes before her. In the doorway it still hits whoever's near.
	const held = post(s, e), lit = fight.things.find((t) => t.by === e.id), spot = held?.at ? null : wants(s, e) ?? held ?? (lit && under(lit));
	const to = spot ?? seeks(s, e) ?? (fight.bait && apart(e, fight.bait) < 170 ? fight.bait : lured(s, e) ?? p);
	let walk: Step = [0, 0], was = 0;
	if (e.stun > 0) e.stun -= dt;
	else {
		const dx = to.x - e.x, dy = to.y - e.y;
		if (!rushing) turn(s, e, dx, dt);
		was = Math.hypot(dx, dy);
		const steps = walks(s, e, dt);
		if (steps) walk = steps;
		else if (spot) { const pace = was < 2 ? 0 : ('speed' in behavior ? behavior.speed : 0) * SHIFT(s).speed / was; walk = [dx * pace, dy * pace]; }
		else walk = ({ ...BEHAVE, ...HABITS }[behavior.do] as (s: Sim, e: Growth, b: Behavior, dt: number, to: { dx: number; dy: number; d: number }) => Step)(s, e, behavior, dt, { dx, dy, d: was || 1 });
		if (held?.at) walk = [0, 0];
		if (e.fed) walk = [walk[0] * e.fed, walk[1] * e.fed];
		if (!rooted) {
			if (!steps) walk = around(s, e, walk, dt, { dx, dy });
			const at = slows(s, e);
			if (at !== 1) walk = [walk[0] * at, walk[1] * at];
			e.x += walk[0] * dt;
			e.y += walk[1] * dt;
			if (!held?.at) for (const other of fight.growth) if (other !== e && !other.asleep && !aloft(s, other)) {
				const d = apart(e, other);
				if (d > 0 && d < (size + s.content.enemies[other.kind]!.size) * 0.85) { e.x += (e.x - other.x) / d * 22 * dt; e.y += (e.y - other.y) / d * 22 * dt; }
			}
		}
	}
	const fast = Math.abs(e.vx) > 90;
	if (!fast) e.thrown = false;
	if (fast && crash(s, e)) slam(s, e);
	// Nothing shifts a boss, or what she hits ends up somewhere it isn't.
	const at = e.id === fight.boss?.id ? null : keepOut(s, e, girth(s, e), e.round?.over, Math.hypot(e.vx, e.vy) > THROWN), { x, y } = e;
	e.x = clamp(e.x, ends(fight), fight.width - ends(fight));
	if (!s.content.enemies[e.kind]!.overhead) e.y = clamp(e.y, fight.top + 3, fight.bottom);
	if (!rooted && !led(s, e)) heldUp(s, e, walk, dt, to, was, at, x !== e.x || y !== e.y);
	const going = Math.hypot(e.vx, e.vy);
	if (x !== e.x && fast) { if (fight.lurch > 0 || e.thrown || e.flung) slam(s, e); e.vx *= -0.2; }
	if (e.shoved) shoved(s, e, !!at || x !== e.x || y !== e.y, going);
	if (e.health > 0 && e.stun <= 0 && !harmless && apart(e, p) < size + 4 && !tame(s, e)) hurt(s, e, named(e));
}
/** How fast it has to be going to slide out over a gap. It doesn't go that fast by itself. */
const THROWN = 60;
/** Going slower than this it only bumps into the wall. */
const BUMP = 40;
/** It's still going from her shove. `into` is whether it's just gone into something solid, and `going` how fast. Water sends it into growth that won't budge as well, and that hurts them both. */
function shoved(s: Sim, e: Growth, into: boolean, going: number): void {
	const fast = going > BUMP, on = fast && e.soaked ? s.fight.growth.find((o) => o !== e && o.health > 0 && s.content.enemies[o.kind]!.rooted && apart(o, e) < s.content.enemies[o.kind]!.size + s.content.enemies[e.kind]!.size) : undefined, hurts = e.shoved!;
	if (fast && !into && !on) return;
	e.shoved = 0;
	if (!fast) return;
	Object.assign(e, { vx: 0, vy: 0, stun: Math.max(e.stun, 0.5), bruised: BRUISED });
	if (on) hit(s, on, hurts, { touch: 'strike', second: true });
	hit(s, e, hurts, { touch: 'strike', second: true });
	say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
}
function slam(s: Sim, e: Growth): void {
	hit(s, e, 2 + gift(s, 'slam'), { touch: 'strike' });
	e.stun = Math.max(e.stun, 0.7);
	e.thrown = false;
	say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
}
