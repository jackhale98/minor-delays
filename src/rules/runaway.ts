import type { Attack, Behavior, Rides } from './content.ts';
import { CLIMBS, crowd } from './growth.ts';
import { clamp, clock, hit, hurt, say } from './hits.ts';
import { lurch } from './jolt.ts';
import { between, pick } from './random.ts';
import type { Boss, Fight, Growth, Mark, Sim } from './state.ts';
import { place, WALL } from './surroundings.ts';

// A boss at the front of a train that she's riding on the back of. It's shut in the cab, and nothing she has gets through the doors of that. What does is
// whatever the brakes throw into it: the drum that rolls up and down the deck, or growth that wasn't holding on. The room goes along with the train,
// so its front is the right end. boss.ts does the rest. Nobody else is aboard, it never leaves its yard and it never hits anything.

type Its = Extract<Behavior, { do: 'boss' }>;
type Part<K extends Attack['do']> = Extract<Attack, { do: K }>;
export type Brakes = Extract<Mark, { do: 'brakes' }>;

/** How fast it slows down for the brakes, rolls to a stand and picks up speed again: how much of its usual speed in a second. */
const PACE = { brakes: 2.6, stops: 0.3, starts: 0.7 };
/** What the drum has to each side of it, along its lane and across it. The line on the deck is this wide. */
export const LANE = 6;
/** How the drum goes back down the deck as the train pulls away, and across it to another lane, in pixels a second. */
const BACK = { speed: 330, across: 46 };
/** How far from the back end of the deck it comes to rest, and how near the front end counts as hitting that. */
const ENDS = { rear: 30, front: 6 };
/** How much of the time the drum gets it open for growth does. */
const LESS = 0.5;
/** These brakes are harder than any other train's: how fast she slides, and how near the front is into it. */
const SLIDES = 330, INTO = 10;
/** How long it's been standing when that's that. */
const STANDS = 1;
/** How far apart along the deck those that jump on land. */
const APART = 34;

const its = (s: Pick<Sim, 'content'>, boss: Boss): Rides => (s.content.enemies[boss.kind]!.behavior as Its).rides!;
export const brakes = ({ boss }: Pick<Fight, 'boss'>): Brakes | undefined => boss?.marks.find((m): m is Brakes => m.do === 'brakes');
/** The drum, wherever it's got to. */
export const drumOf = (s: Pick<Sim, 'content' | 'fight'>) => { const { boss, things } = s.fight; return boss?.riding && things.find((t) => t.kind === its(s, boss).drum); };
/** How far ahead of where it stands at the ramp it is, in seconds at full speed. While it's alive that's behind her, and once it's dead it's where the train's going to stop. */
export const ramp = ({ boss }: Pick<Fight, 'boss'>): number => (boss?.riding ? (boss.gone === undefined ? -boss.riding.gone : Math.max(0, boss.riding.ramp ?? 0)) : 0);
/** Whether it can be got at. Until something's hit the front, it can't. */
export const shutUp = ({ boss }: Pick<Fight, 'boss'>, { id }: Pick<Growth, 'id'>): boolean => !!boss?.riding && boss.id === id && boss.riding.open <= 0;

/** Standing at the ramp, with the drum at the back. */
export function begin(s: Sim, boss: Boss): void {
	boss.riding = { speed: 0, gone: 0, open: 0, drum: 'rests', lane: stow(s, its(s, boss)), to: 1 };
}
/** The drum, at the back of the deck. Returns which lane it's in. */
export function stow(s: Sim, { drum, lanes }: Rides): number {
	const lane = lanes.length >> 1;
	place(s, drum, ENDS.rear, s.fight.top + lanes[lane]!);
	return lane;
}

/** The lamps come on. The line says where the drum will go. */
export function brake(s: Sim, boss: Boss, { warns, holds, throws }: Part<'brakes'>): void {
	const t = drumOf(s), { lanes } = its(s, boss), r = boss.riding!;
	boss.marks.push({ do: 'brakes', x: t?.x ?? 0, y: s.fight.top + lanes[r.lane]!, deep: (t?.size ?? 0) + LANE, loose: !!t && r.drum !== 'front', holds, throws, left: warns, of: warns });
	say(s, { type: 'warning', x: s.fight.player.x, y: s.fight.player.y });
}
/** The signal says which way it'll go at the switch. */
export function swerve(s: Sim, boss: Boss, { warns }: Part<'swerves'>): void {
	const r = boss.riding!, { lanes } = its(s, boss), way = r.lane === 0 ? 1 : r.lane === lanes.length - 1 ? -1 : (Number(pick(s.run, [['1', 1], ['-1', 1]])) as 1 | -1);
	boss.marks.push({ do: 'swerves', x: s.fight.width / 2, y: (s.fight.top + s.fight.bottom) / 2, way, left: warns, of: warns });
	say(s, { type: 'signal', x: s.fight.player.x, y: s.fight.top, way });
}
/** Parked cars go by along the edge she's nearer to, with growth leaning out of them. */
export function crowds(s: Sim, boss: Boss, { warns, lasts, deep }: Part<'crowds'>): void {
	const { top, bottom, player: p, width } = s.fight, { pace } = its(s, boss), side = p.y < (top + bottom) / 2 ? -1 : 1;
	boss.marks.push({ do: 'crowds', x: width + pace * warns, y: side < 0 ? top : bottom, side, deep, long: pace * lasts, left: warns, of: warns });
	say(s, { type: 'horn', x: width, y: top });
}
/** Some of it jumps on, a little way from her. */
export function boards(s: Sim, boss: Boss, { kinds, most }: Part<'boards'>): void {
	const { fight, content, run } = s, { player: p, width } = fight;
	if (crowd(s, [...fight.growth.filter((e) => e.id !== boss.id), ...fight.coming]) > most) return;
	const from = p.x > width / 2 ? between(run, 40, width / 2 - 20) : between(run, width / 2 + 10, width - 60);
	kinds.forEach((kind, i) => fight.coming.push({ kind, x: clamp(from + (i - (kinds.length - 1) / 2) * APART, WALL + 8, width - WALL - 8), y: fight.top + 7, left: 0.3 + CLIMBS + i * 0.35, ...((content.enemies[kind]!.comes ?? 1) > 1 && { more: content.enemies[kind]!.comes! - 1 }), ...(!i && { got: { hearts: 1, charge: 0 } }) }));
}

/** Something heavy's hit the front. */
function bang(s: Sim, boss: Boss, y: number, damage: number, lasts: number): void {
	const r = boss.riding!, e = s.fight.growth.find((o) => o.id === boss.id), x = s.fight.width;
	if (!e) return;
	if (r.open <= 0) say(s, { type: 'opens', x, y });
	r.open = Math.max(r.open, lasts);
	say(s, { type: 'bangs', x, y });
	hit(s, e, damage, { place: true });
}

/** One of its marks, a moment on. Returns whether it was one of these. */
export function lands(s: Sim, boss: Boss, m: Mark, before: number): boolean {
	const { fight } = s, p = fight.player, r = boss.riding, now = before > 0 && m.left <= 0;
	if (!r) return false;
	if (m.do === 'brakes') {
		if (now) {
			const t = drumOf(s), moving = p.still < 0.12 && p.dashing <= 0;
			say(s, { type: 'brake', x: p.x, y: p.y });
			lurch(s, 1, (e) => e.id === boss.id);
			if (t && m.loose) Object.assign(r, { drum: 'rolls', got: false });
			// It has nothing to roll to from there.
			else if (t) t.rolling = undefined;
			if (moving) r.flies = p.x + m.throws;
		}
		if (before > -m.holds && m.left <= -m.holds) say(s, { type: 'starts', x: p.x, y: p.y });
		return true;
	}
	if (m.do === 'swerves') {
		if (now) {
			const t = drumOf(s), { lanes } = its(s, boss);
			say(s, { type: 'swerve', x: p.x, y: p.y, way: m.way });
			lurch(s, 0, (e) => e.id === boss.id, { down: m.way });
			if (t && r.drum === 'rests') r.lane = clamp(r.lane + m.way, 0, lanes.length - 1);
		}
		return true;
	}
	if (m.do === 'crowds') {
		// They're standing still. It's the train that isn't.
		m.x -= (before - m.left) * r.speed * its(s, boss).pace;
		if (p.x > m.x && p.x < m.x + m.long && Math.abs(p.y - m.y) < m.deep) hurt(s, { x: p.x, y: m.y }, `${boss.kind}/crowds`);
		return true;
	}
	return false;
}
/** Whether a mark's done with. */
export const spent = (m: Mark): boolean => (m.do === 'brakes' ? m.left <= -m.holds : m.do === 'swerves' ? m.left <= 0 : m.do === 'crowds' && m.x + m.long < 0);

/** Everything about the train itself, for as long as it's going and until it's stopped. `up` is how far up the boss is, from 0 to 1, and it pulls away as that goes. */
export function runs(s: Sim, boss: Boss, dt: number, up = 1): void {
	const { fight } = s, r = boss.riding!, p = fight.player, { lanes, opens, hit: harm, thrown } = its(s, boss), t = drumOf(s), on = brakes(fight), braking = !!on && on.left <= 0, over = boss.gone !== undefined;
	const to = over || braking ? 0 : r.to * up;
	if (!over) r.speed = r.speed < to ? Math.min(to, r.speed + PACE.starts * dt) : Math.max(to, r.speed - PACE.brakes * dt);
	if (!r.gone && r.speed) say(s, { type: 'starts', x: boss.x, y: boss.y });
	r.gone += r.speed * dt;
	// With everything stopped, it doesn't shut either.
	if (r.open > 0 && !over && (r.open -= clock(fight, dt)) <= 0) say(s, { type: 'shuts', x: fight.width, y: boss.y });
	// The brakes have thrown her, and that's what was in the way.
	if (r.flies !== undefined) {
		if (p.x > fight.width - WALL - INTO) { hurt(s, { x: fight.width + 20, y: p.y }, `${boss.kind}/brakes`); delete r.flies; }
		else if (braking && p.x < r.flies) { p.vx = Math.max(p.vx, SLIDES); p.thrown = Math.max(p.thrown, 0.15); }
		else { p.vx *= 0.25; delete r.flies; }
	}
	if (!over) for (const h of [...fight.happened]) if (h.type === 'slam' && h.x > fight.width - WALL - 2) bang(s, boss, h.y, thrown, opens * LESS);
	if (!t) return;
	// It pulls away again, and whatever rolled up to the front goes back, over to another lane.
	if (r.drum === 'front' && !on && !over) {
		Object.assign(r, { drum: 'back', lane: Number(pick(s.run, lanes.map((_, i): [string, number] => [`${i}`, i === r.lane ? 0 : 1]))) });
		t.rolling = { speed: -BACK.speed, hit: [] };
	}
	const lane = fight.top + lanes[r.lane]!;
	if (r.drum !== 'rolls' && t.y !== lane) t.y = Math.abs(lane - t.y) < BACK.across * dt ? lane : t.y + Math.sign(lane - t.y) * BACK.across * dt;
	if (r.drum === 'rolls') {
		// It rolls away from anybody standing behind it.
		if (!r.got && p.x > t.x - LANE && p.x < t.x + t.size + LANE && Math.abs(p.y - t.y) < t.size + LANE && !over) { r.got = true; hurt(s, t, `${boss.kind}/drum`); }
		if (t.rolling) return;
		r.drum = 'front';
		if (t.x > fight.width - WALL - ENDS.front && !over) bang(s, boss, t.y, harm, opens);
	} else if (r.drum === 'back' && (!t.rolling || t.x <= ENDS.rear)) { t.rolling = undefined; t.x = Math.max(t.x, ENDS.rear); r.drum = 'rests'; }
}

/** It's dead. It rolls on as far as the ramp all by itself, and the lights come on. Returns whether it has stopped. */
export function rollsOut(s: Sim, boss: Boss, dt: number): boolean {
	const { fight } = s, { stops, says } = its(s, boss), r = boss.riding!, was = boss.gone ?? 0, x = fight.width, { y } = boss;
	boss.gone = was + dt;
	if (was === 0) {
		for (const e of fight.growth) say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y });
		Object.assign(fight, { growth: [], spits: [], coming: [], wires: [], sparks: [] });
		fight.player.safe = 99;
		fight.pause = 0.3;
		say(s, { type: 'gives', x, y });
	}
	const left = r.ramp ?? stops;
	if (left <= 0) { r.speed = 0; r.ramp = left - dt; return r.ramp <= -STANDS; }
	// However fast it was going, it only ever goes as fast as it can and still stop there.
	r.speed = Math.min(1, r.speed + PACE.starts * dt, Math.sqrt(2 * PACE.stops * left));
	r.ramp = left - r.speed * dt < 0.004 ? 0 : left - r.speed * dt;
	if (!r.ramp) { say(s, { type: 'chime', x, y }); say(s, { type: 'voice', says, x, y }); }
	return false;
}
