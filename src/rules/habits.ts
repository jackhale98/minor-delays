import type { Behavior, Enemy } from './content.ts';
import { bring, farOut } from './growth.ts';
import { apart, arc, clamp, gift, hit, hurt, say } from './hits.ts';
import type { Fight, Growth, Sim } from './state.ts';
import { ends, inside, nearLine, onFloor, parted, place, shockAt, strikeThing } from './surroundings.ts';

// The habits that take more than walking up to her: keeping in line, stealing, hiding behind a door, mending, and hanging out of reach.
// growth.ts runs them along with the simpler ones. What a twist does is here too.

type Spot = { x: number; y: number };
type Step = [number, number];
type Habit = 'follow' | 'steal' | 'bash' | 'mend' | 'hang';
type With<K extends Behavior['do']> = Extract<Behavior, { do: K }>;

const what = (s: Sim, e: Growth): Enemy => s.content.enemies[e.kind]!;
const pace = (s: Sim) => s.content.shifts.kinds[s.run.kind]!.speed;
const find = (fight: Fight, id: number | undefined) => (id === undefined ? undefined : fight.growth.find((e) => e.id === id && e.health > 0));
const nearestTo = <T extends Spot>(at: Spot, all: readonly T[]): T | undefined => all.reduce<T | undefined>((best, one) => (!best || apart(one, at) < apart(best, at) ? one : best), undefined);

/** Her way as someone following remembers it: how far apart the spots are, how many there are, and how close counts as having got to one. */
const PATH = { apart: 9, most: 70, near: 5, sees: 44 };
/** How near it has to be to pick something up, how long it takes to get out of a door, and how far off it waits while there's nothing to take. */
const THIEF = { picks: 10, out: 0.9, waits: 74 };
/** How far in front of it a door comes down. */
const SWING = 15;
/** How long the plug takes to go out and back, how close it has to come, how much longer a cord can get than it was when it was plugged in, and how near she has to dash to pull it out. */
const CORD = { out: 0.4, hits: 9, gives: 1.35, cut: 8 };
/** How near she has to dash for her hook to catch, and how long whatever it catches is stunned, in seconds. */
export const HOOK = { reach: 32, stuns: 2 };

/** How the plug has gone so far, from the one swinging it. */
export function plug(e: Growth, b: With<'mend'>): Spot { const out = b.range * (1 - Math.abs(clamp(e.timer / CORD.out, 0, 1) * 2 - 1)); return { x: e.x + e.ax * out, y: e.y + e.ay * out }; }
/** Out of reach: up under the ceiling, inside something or under water. Nothing hits it, and nothing aims at it. */
export const aloft = (s: Pick<Sim, 'content'>, e: Growth): boolean => { const { behavior: b } = s.content.enemies[e.kind]!; return !!e.under || ((b.do === 'hang' || (b.do === 'boss' && !!b.inside)) && e.stage !== REACHED && !e.asleep); };
/** The stage at which it can be got at after all. */
export const REACHED = 3;
const DOWN = REACHED;
/** Whether what it's holding is between it and there. While it's lifted to hit her, or it's been knocked silly, it isn't. */
export function guarded(s: Sim, e: Growth, from: Spot): boolean {
	return !!what(s, e).guard && !e.pried && !e.asleep && e.stun <= 0 && e.stage !== 1 && (from.x - e.x) * e.face > Math.abs(from.y - e.y) * 0.5;
}
/** It faces what it's after. One with something to hide behind takes a while to bring it round. */
export function turn(s: Sim, e: Growth, dx: number, dt: number): void {
	const face = dx > 0 ? 1 : -1, { guard } = what(s, e);
	if (!guard) { e.face = face; return; }
	e.second = face === e.face ? guard.turns : Math.min(e.second, guard.turns) - (e.stage === 1 ? 0 : dt);
	if (e.second < 0) { e.face = face; e.second = guard.turns; }
}

/** What it's after, when that isn't her or the bait. */
export function seeks(s: Sim, e: Growth): Spot | null {
	const { fight } = s, p = fight.player, b = what(s, e).behavior, bait = fight.bait && apart(e, fight.bait) < 170 ? fight.bait : null;
	// However far off it lands, bait is something else to hit.
	if (b.do === 'boss') return fight.bait;
	if (b.do === 'follow') return find(fight, e.after) ?? bait ?? (apart(e, p) < PATH.sees ? p : e.path?.[0] ?? p);
	if (b.do === 'mend') return find(fight, e.on) ?? (fight.bait === bait && bait ? bait : patient(s, e, b)) ?? null;
	if (b.do === 'steal') return e.stage >= 2 ? { x: nearestTo(e, fight.exits.map((x) => ({ x, y: e.y })))?.x ?? e.x, y: fight.top + 3 } : e.stage === 1 ? p : nearestTo(e, fight.hearts.filter((h) => h.left > 0.3)) ?? (fight.bait && fight.bait.by === undefined ? fight.bait : p);
	return null;
}
/** Who most needs mending, of those it could get to. Not another that mends, or two of them would never be beaten, and nobody who's one of several that came together. */
function patient(s: Sim, e: Growth, b: With<'mend'>): Growth | undefined {
	const worth = s.fight.growth.filter((o) => o !== e && o.health > 0 && !o.asleep && !what(s, o).rooted && (what(s, o).comes ?? 1) === 1 && what(s, o).behavior.do !== 'mend' && !aloft(s, o) && apart(o, e) < b.cord * 2), need = (o: Growth) => o.health / o.full + apart(o, e) / b.cord * 0.3;
	return worth.reduce<Growth | undefined>((best, o) => (!best || need(o) < need(best) ? o : best), undefined);
}

export const HABITS: { [K in Habit]: (s: Sim, e: Growth, b: With<K>, dt: number, to: { dx: number; dy: number; d: number }) => Step } = {
	follow(s, e, b, _, { dx, dy, d }) {
		const speed = (b.speed + farOut(s) * b.perMinute) * pace(s), p = s.fight.player;
		// The further it falls behind, the more it hurries.
		if (find(s.fight, e.after)) { const hurry = Math.min(speed * 1.7, Math.max(0, d - b.gap) * 8); return [dx / d * hurry, dy / d * hurry]; }
		const path = (e.path ??= []);
		if (!path.length || apart(path.at(-1)!, p) > PATH.apart) path.push({ x: p.x, y: p.y });
		if (path.length > PATH.most || (path.length > 1 && apart(path[0]!, e) < PATH.near)) path.shift();
		return [dx / d * speed, dy / d * speed];
	},
	steal(s, e, b, dt, { dx, dy, d }) {
		const { fight } = s, p = fight.player, got = (e.got ??= { hearts: 0, charge: 0 }), run: Step = [dx / d * b.flees * pace(s), dy / d * b.flees * pace(s)];
		const off = () => { e.stage = 2; return [0, 0] as Step; }, mine = fight.bait?.by === e.id;
		if (mine) Object.assign(fight.bait!, { x: e.x, y: e.y });
		// Knocked away from the door, it has to get back to it. It won't go out with something lit in its hands.
		if (e.stage === 3 && d > THIEF.picks * 2) e.stage = 2;
		if (e.stage === 3) { if (!mine && (e.timer -= dt) < 0) away(s, e); return [0, 0]; }
		if (e.stage === 2) { if (d < 7) Object.assign(e, { stage: 3, timer: THIEF.out }); return run; }
		if (e.stage === 1) {
			if ((e.timer -= dt) > 0) return [0, 0];
			if (d > b.reach * 1.4 || p.dashing > 0 || !p.charge) { Object.assign(e, { stage: 0, timer: b.rest }); return [0, 0]; }
			got.charge = p.charge;
			p.charge = 0;
			say(s, { type: 'take', x: p.x, y: p.y, toX: e.x, toY: e.y });
			return off();
		}
		e.timer -= dt;
		// With nothing worth having for long enough, it goes and tries the next car.
		if ((e.wait = (e.wait ?? b.patience) - dt) < 0) return off();
		const here = fight.hearts.filter((h) => h.left > 0.3 && apart(h, e) < THIEF.picks);
		for (const h of here) { h.left = 0; got.hearts++; say(s, { type: 'take', x: h.x, y: h.y, toX: e.x, toY: e.y }); }
		if (here.length) return off();
		if (fight.hearts.some((h) => h.left > 0.3)) return [dx / d * b.speed * pace(s), dy / d * b.speed * pace(s)];
		if (fight.bait && fight.bait.by === undefined) {
			if (d < THIEF.picks) { fight.bait.by = e.id; say(s, { type: 'take', x: fight.bait.x, y: fight.bait.y, toX: e.x, toY: e.y }); return off(); }
			return [dx / d * b.speed * pace(s), dy / d * b.speed * pace(s)];
		}
		if (d < b.reach && e.timer < 0 && p.charge > 0.2) { Object.assign(e, { stage: 1, timer: b.windup }); return [0, 0]; }
		// It hangs about until there's something to take.
		const near = p.charge > 0.35 && e.timer < 0 ? 0 : THIEF.waits, side = Math.sin(e.phase * 0.8) * 0.8, close = d < near - 8 ? -1 : d > near ? 1 : 0;
		return [(dx / d * close - dy / d * side) * b.speed * pace(s) * 0.8, (dy / d * close + dx / d * side) * b.speed * pace(s) * 0.8];
	},
	bash(s, e, b, dt, { dx, dy, d }) {
		e.timer -= dt;
		if (e.stage === 1) {
			if (e.timer > 0) return [0, 0];
			const at = { x: e.x + e.face * SWING, y: e.y }, { player } = s.fight;
			Object.assign(e, { stage: 2, timer: b.rest });
			say(s, { type: 'land', x: at.x, y: at.y, size: b.reach });
			if (apart(at, player) < b.reach) hurt(s, e, named(e));
			for (const t of [...s.fight.things]) if (apart(t, at) < b.reach + t.size) strikeThing(s, t, 'strike', 6);
			return [0, 0];
		}
		if (e.stage === 2) { if (e.timer < 0) e.stage = 0; return [0, 0]; }
		if (d < b.range && dx * e.face > 0) { Object.assign(e, { stage: 1, timer: b.windup }); return [0, 0]; }
		const speed = (b.speed + farOut(s) * b.perMinute) * pace(s);
		return [dx / d * speed, dy / d * speed];
	},
	mend(s, e, b, dt, { dx, dy, d }) {
		const { fight } = s, p = fight.player, fed = find(fight, e.on);
		e.timer -= dt;
		if (fed) {
			const cut = p.dashing > 0 && nearLine(p, { x: e.x, y: e.y, tipX: fed.x, tipY: fed.y }) < CORD.cut;
			if (cut || d > b.cord * CORD.gives || aloft(s, fed)) {
				Object.assign(e, { on: undefined, stage: 0, timer: b.again, stun: cut ? 0.6 : 0 });
				say(s, { type: 'cut', x: e.x, y: e.y, toX: fed.x, toY: fed.y });
				return [0, 0];
			}
			fed.health = Math.min(fed.full, fed.health + b.mends * dt);
			// It stays on the far side of whoever it's feeding.
			const from = Math.hypot(e.x - p.x, e.y - p.y) || 1;
			return d > b.cord * 0.6 ? [dx / d * b.speed, dy / d * b.speed] : from < 80 ? [(e.x - p.x) / from * b.speed, (e.y - p.y) / from * b.speed] : [0, 0];
		}
		// Whoever it was feeding is dead, so it takes a while to find somebody else.
		if (e.on !== undefined) { e.on = undefined; e.timer = b.again; }
		if (e.stage === 2) {
			const tip = plug(e, b), far = e.timer <= CORD.out / 2;
			if (apart(tip, p) < CORD.hits && !parted(s, e, p)) hurt(s, tip, named(e));
			// It's live, so it does to water what anything live does.
			if (far && e.second > 0) { e.second = 0; shockAt(s, tip.x, tip.y); }
			if (e.timer < 0) Object.assign(e, { stage: 0, timer: b.rest });
			return [0, 0];
		}
		if (e.stage === 1) {
			if (e.timer > 0.3) { e.ax = dx / d; e.ay = dy / d; }
			if (e.timer < 0) { Object.assign(e, { stage: 2, timer: CORD.out, second: 1 }); say(s, { type: 'dash', x: e.x, y: e.y }); }
			return [0, 0];
		}
		const next = patient(s, e, b);
		if (next) {
			if (e.timer < 0 && apart(next, e) < b.cord && !parted(s, e, next)) { e.on = next.id; say(s, { type: 'plug', x: e.x, y: e.y, toX: next.x, toY: next.y }); return [0, 0]; }
			return [dx / d * b.speed, dy / d * b.speed];
		}
		if (d < b.range * 0.9) { if (e.timer < 0) Object.assign(e, { stage: 1, timer: b.windup, ax: dx / d, ay: dy / d }); return [0, 0]; }
		return [dx / d * b.speed, dy / d * b.speed];
	},
	// Down on the floor, with what it dropped. The rest of what it does is in `overhead`.
	hang(_, e, b, dt) {
		if ((e.timer -= dt) < 0) Object.assign(e, { stage: DOWN + 1, timer: b.climbs });
		return [0, 0];
	}
};

/** Everything it does while it's out of reach: along the rail until it's over her, a warning, the drop, and the climb down for what it dropped. Then back up. */
export function overhead(s: Sim, e: Growth, dt: number): void {
	const b = what(s, e).behavior as With<'hang'>, { fight } = s, p = fight.player;
	Object.assign(e, { vx: 0, vy: 0, thrown: false });
	e.timer -= dt;
	if (e.stun > 0) { e.stun -= dt; return; }
	if (e.stage === 1) {
		// It's made up its mind where. All she has to do is not be there.
		e.x += (e.ax - e.x) * Math.min(1, dt * 9);
		e.y += (e.ay - e.y) * Math.min(1, dt * 9);
		if (e.timer > 0) return;
		const at = { x: e.ax, y: e.ay };
		Object.assign(e, { ...at, stage: 2, timer: b.climbs });
		say(s, { type: 'land', ...at, size: b.reach });
		if (apart(at, p) < b.reach) hurt(s, at, named(e));
		// It isn't careful who's under it.
		for (const other of [...fight.growth]) if (other !== e && apart(other, at) < b.reach) hit(s, other, b.damage, { place: true });
		for (const t of [...fight.things]) if (apart(t, at) < b.reach) strikeThing(s, t, 'strike', b.damage);
		return;
	}
	if (e.stage === 2) { if (e.timer < 0) Object.assign(e, { stage: DOWN, timer: b.down }); return; }
	if (e.stage > DOWN) { if (e.timer < 0) Object.assign(e, { stage: 0, timer: b.rest, wait: b.patience }); return; }
	const to = fight.bait && apart(e, fight.bait) < 170 ? fight.bait : p, dx = to.x - e.x, dy = to.y - e.y, d = Math.hypot(dx, dy), go = Math.min(b.speed * pace(s), d * 4) / (d || 1);
	e.wait = (e.wait ?? b.patience) - dt;
	e.face = dx > 0 ? 1 : -1;
	e.x = clamp(e.x + dx * go * dt, ends(fight), fight.width - ends(fight));
	e.y = clamp(e.y + dy * go * dt, fight.top + 3, fight.bottom);
	// It waits for her to stand still. If she never does, it loses patience.
	if (d < 14 && e.timer < 0 && (to !== p || p.still > b.still || e.wait < 0)) Object.assign(e, { stage: 1, timer: b.windup, ax: to.x, ay: to.y });
}

/** Out of the door with it. */
function away(s: Sim, e: Growth): void {
	Object.assign(e, { health: 0, dead: true });
	say(s, { type: 'leave', id: e.id, kind: e.kind, x: e.x, y: e.y });
}

/** What her hook could catch from here: whatever's hanging from the rail, and whatever steals. */
export const hookable = (s: Sim, e: Growth): boolean => { const { behavior: b, size } = what(s, e); return ((b.do === 'hang' && aloft(s, e)) || b.do === 'steal') && e.health > 0 && !e.asleep && !e.under && e.stun <= 0 && apart(e, s.fight.player) < HOOK.reach + size; };
/** With a hook and line, dashing near enough to one pulls it down off the rail, or gets back whatever it took. */
export function hooks(s: Sim): void {
	const { fight } = s, p = fight.player;
	if (!gift(s, 'hooks')) return;
	for (const e of fight.growth) {
		if (!hookable(s, e)) continue;
		const { behavior: b } = what(s, e);
		say(s, { type: 'hook', x: p.x, y: p.y, toX: e.x, toY: e.y });
		if (b.do === 'hang') Object.assign(e, { stage: DOWN, timer: b.down });
		if (b.do === 'steal') {
			spill(s, e);
			p.charge = Math.min(1, p.charge + (e.got?.charge ?? 0));
			if (fight.bait?.by === e.id) fight.bait.by = undefined;
			Object.assign(e, { got: { hearts: 0, charge: 0 }, stage: 0, timer: b.rest });
		}
		e.stun = HOOK.stuns;
	}
}

/** How near she has to dash to get the bar behind what it's holding, and how long it stands there without it. */
export const PRY = { reach: 26, stuns: 1 };
/** With a pry bar, dashing near enough to one that's hiding behind something has that off it, for good. */
export function pries(s: Sim): void {
	const { fight } = s, p = fight.player;
	if (!gift(s, 'pries')) return;
	for (const e of fight.growth) {
		const { guard, size } = what(s, e);
		if (!guard || e.pried || e.health <= 0 || e.asleep || e.under || apart(e, p) >= PRY.reach + size) continue;
		Object.assign(e, { pried: true, stage: 0, stun: PRY.stuns });
		for (const type of ['pry', 'block'] as const) say(s, { type, id: e.id, kind: e.kind, x: e.x, y: e.y, fromX: p.x, fromY: p.y });
	}
}

/** What it's called in a report. */
export const named = ({ kind, twist }: { kind: string; twist?: string }): string => (twist ? `${kind}/${twist}` : kind);
/** What a twist does while it's alive. */
export function twistStep(s: Sim, e: Growth, dt: number): void {
	for (const part of s.content.twists[e.twist!]?.does ?? []) if (part.do === 'leave' && (e.drip = (e.drip ?? part.every) - dt) < 0) {
		e.drip = part.every;
		// Up to the knees in it, there's nothing to leave.
		if (!s.fight.things.some((t) => t.fills && inside(t, e))) leave(s, part.leaves, e, part.size, part.lasts);
	}
}
/** Puts something on the floor for a while. There's only ever so much of it. */
export function leave(s: Sim, thing: string, spot: Spot, size: number | undefined, lasts: number): void {
	const all = s.fight.things.filter((t) => t.left !== null), its = s.content.things[thing]!, { x, y } = its.wet ? onFloor(s, spot, size ?? its.size) : spot;
	if (all.length > 24) all[0]!.left = 0;
	place(s, thing, x, y, size, lasts);
}
/** Nothing's behind it any more, or has hold of the bait for it. */
export function missed({ fight }: Sim, e: Growth): void {
	for (const o of fight.growth) if (o.after === e.id) Object.assign(o, { after: e.after, path: e.path });
	if (fight.bait?.by === e.id) fight.bait.by = undefined;
}
/** The cells it took, back on the floor. */
export function spill({ fight }: Sim, { got, x, y }: Growth): void { for (let i = 0; i < (got?.hearts ?? 0); i++) fight.hearts.push({ x: x + (i - (got!.hearts - 1) / 2) * 9, y, left: 9 }); }
/** What's left once it's dead: whoever was behind it, everything it took, and whatever its twist does. */
export function gone(s: Sim, e: Growth): void {
	const { fight } = s, p = fight.player;
	missed(s, e);
	spill(s, e);
	if (e.got?.charge) { p.charge = Math.min(1, p.charge + e.got.charge); arc(s, e, p); }
	for (const part of s.content.twists[e.twist!]?.does ?? []) {
		if (part.do === 'short') fight.sparks.push({ x: e.x, y: e.y, left: 2.6, hit: false, by: named(e) });
		if (part.do === 'let-out') { const other = bring(s, e.kind, e.x, e.y, { twist: undefined, stun: 0.8, face: e.face }); other.health = other.full *= part.health; }
	}
}
