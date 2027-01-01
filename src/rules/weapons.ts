import type { WeaponPart } from './content.ts';
import { aloft } from './habits.ts';
import { apart, arc, gift, hit, nearest, push, say } from './hits.ts';
import { bursts, dribbles, pumps, sprays } from './hose.ts';
import { ducked, loners, offShot } from './parts.ts';
import { random } from './random.ts';
import { comesDown, swings } from './heft.ts';
import type { Fight, Growth, Sim } from './state.ts';
import { beside, blastThings, clearOf, nearLine, shockAt, strikeThing, thing } from './surroundings.ts';

type Part<K extends WeaponPart['do']> = Extract<WeaponPart, { do: K }>;
/** How charged the release is, and how much harder it hits. */
interface Release { charge: number; harder: number }

const SHOVE = { from: 0.35, reach: 46, each: 14, force: 190 };
/** How long after a trail goes off it goes off again. */
const AGAIN = 0.8;

const aim = (s: Sim, e: Growth) => Math.atan2(e.y - s.fight.player.y, e.x - s.fight.player.x);
function shoot(s: Sim, angle: number, damage: number, { heavy = false, around = false, through = 0, keeps = 1 } = {}): void {
	const { player: p, shots } = s.fight, x = Math.cos(angle), y = Math.sin(angle), shot = { x: p.x + x * 7, y: p.y + y * 5, vx: x * 270, vy: y * 270, left: 0.85, damage, heavy, around, through, keeps, passed: [] };
	shots.push(shot);
	// It starts a little way off. Whoever's on top of her is already in its way, unless they're behind her. On her very spot, that's to the right, as it is for aiming.
	into(s, shot, (e) => ((e.x - p.x || 0.01) * x + (e.y - p.y) * y > 0 ? nearLine(e, { x: p.x, y: p.y, tipX: shot.x, tipY: shot.y }) : Infinity));
}
/** Whether it has got as far as it looks like it should. It's as good as a hit once it's this near, so it lands before it goes past or runs out. */
function lands(s: Sim, shot: Fight['shots'][number], e: Growth): boolean {
	const { skin } = s.content.enemies[e.kind]!;
	return skin === undefined || shot.left < 0.02 || apart(shot, e) < skin || (e.x - shot.x) * shot.vx + (e.y - shot.y) * shot.vy <= 0;
}
/** Hits whatever growth a shot touches. `off` is how far away each one is from it. */
function into(s: Sim, shot: Fight['shots'][number], off: (e: Growth) => number): void {
	for (const e of [...s.fight.growth]) {
		if (shot.left <= 0 || e.health <= 0 || shot.passed.includes(e.id) || aloft(s, e) || ducked(s, e) || off(e) >= s.content.enemies[e.kind]!.size + 3 || !lands(s, shot, e)) continue;
		// It's where it was fired from that says whether anything's in the way.
		const through = hit(s, e, shot.damage, { touch: 'strike', pushX: shot.vx * 0.13, pushY: shot.vy * 0.1, from: { x: shot.x - shot.vx, y: shot.y - shot.vy } });
		if (through && shot.through-- > 0) { shot.passed.push(e.id); shot.damage *= shot.keeps; } else shot.left = 0;
	}
}
/** A trail goes off: everything near any of it is hit once. */
function setOff(s: Sim, trail: { x: number; y: number }[], reach: number, damage: number): void {
	const seen: number[] = [];
	trail.forEach((at, i) => { if (i) arc(s, trail[i - 1]!, at); });
	for (const at of trail) {
		shockAt(s, at.x, at.y);
		for (const t of [...s.fight.things]) if (t.health !== null && apart(t, at) < reach + t.size && !seen.includes(t.id)) { seen.push(t.id); strikeThing(s, t, 'shock', damage); }
		for (const e of [...s.fight.growth]) if (!seen.includes(e.id) && apart(e, at) < reach + s.content.enemies[e.kind]!.size) { seen.push(e.id); hit(s, e, damage, { touch: 'shock' }); }
	}
}
const face = (s: Sim, e: Growth) => { s.fight.player.face = e.x > s.fight.player.x ? 1 : -1; };

/** What each part does, in the order a weapon's file lists them. One that finds nothing to do returns false. */
const DO: { [K in WeaponPart['do']]: (s: Sim, part: Part<K>, release: Release) => boolean | void } = {
	shoot(s, part) {
		const p = s.fight.player, e = nearest(s, p, part.range);
		if (p.fire > 0 || !e) return;
		p.fire = part.every - part.settling * Math.min(1, p.still / 2.5);
		shoot(s, aim(s, e), part.damage);
		face(s, e);
		say(s, { type: 'shoot', x: p.x, y: p.y });
	},
	volley(s, { shots, damage, range, every, spread }, { charge, harder }) {
		s.fight.player.volley = { left: Math.round(charge * shots) + (charge > 0.3 ? gift(s, 'shots') : 0), next: 0.02, range, every, spread, damage: damage * harder };
	},
	around(s, part, { harder }) {
		for (let i = 0; i < part.shots; i++) shoot(s, i / part.shots * Math.PI * 2, part.damage * harder, { heavy: true, around: true, through: part.through });
	},
	zap(s, part) {
		const p = s.fight.player, e = nearest(s, p, part.range);
		if (p.fire > 0 || !e) return;
		p.fire = part.every;
		arc(s, p, e);
		hit(s, e, part.damage, { touch: 'shock', from: p });
		face(s, e);
		say(s, { type: 'shoot', x: p.x, y: p.y });
	},
	trail(s, part) {
		const { x, y, trail } = s.fight.player, last = trail.at(-1), snags = gift(s, 'snags');
		if (!last || apart(last, { x, y }) > part.gap) trail.push({ x, y });
		while (trail.length > part.length + gift(s, 'trail')) trail.shift();
		// Growth that steps on it is stopped, and puts that much of it out.
		if (snags) for (const e of s.fight.growth) {
			if (e.asleep || e.stun > 0 || s.content.enemies[e.kind]!.rooted || aloft(s, e)) continue;
			const on = trail.findIndex((t) => apart(t, e) < s.content.enemies[e.kind]!.size);
			if (on < 0) continue;
			arc(s, trail[on]!, e);
			trail.splice(on, 1);
			e.stun = snags;
		}
	},
	'set-off'(s, part, { charge, harder }) {
		const p = s.fight.player, { trail } = p, damage = (part.damage + part.charged * charge) * harder, more = gift(s, 'again');
		p.trail = [];
		if (trail.length < 3) return;
		p.fire = 0.4;
		setOff(s, trail, part.reach, damage);
		if (more) p.again.push({ left: AGAIN, damage: damage * more, reach: part.reach, trail });
		say(s, { type: 'volley', x: p.x, y: p.y });
	},
	chain(s, part, { harder }) {
		const p = s.fight.player, passed: number[] = [];
		let from: { x: number; y: number } = p;
		for (let i = 0; i < part.hits; i++) {
			const e = nearest(s, from, i ? part.next : part.first, i ? [...passed, ...loners(s)] : passed);
			if (!e) break;
			arc(s, from, e);
			if (hit(s, e, part.damage * harder, { touch: 'shock', from: { x: from.x, y: from.y } })) e.stun = Math.max(e.stun, part.stun);
			passed.push(e.id);
			from = e;
		}
		return passed.length > 0;
	},
	jet(s, part, { charge, harder }) { pumps(s, part, charge, harder); },
	dribble: dribbles,
	burst: (s, part, { harder }) => bursts(s, part, harder),
	slam: (s, part, { charge, harder }) => comesDown(s, part, charge, harder),
	swing: swings
};

/** Returns whether any of the parts did something. */
function run(s: Sim, parts: WeaponPart[] = [], release: Release = { charge: 0, harder: 1 }): boolean {
	return parts.map((part) => (DO[part.do] as (s: Sim, part: WeaponPart, release: Release) => boolean | void)(s, part, release) !== false).includes(true);
}
const weapon = (s: Sim) => s.content.weapons[s.run.weapon]!;

export function moving(s: Sim): boolean { delete s.fight.player.jet?.on; return run(s, weapon(s).moving); }

/** Whether what she's stored comes down with something heavy, in its own time, and doesn't go off the moment she stops. */
export const holds = (s: Pick<Sim, 'content' | 'run'>): boolean => !!s.content.weapons[s.run.weapon]!.lands;
/** Stopping: everything stored by moving goes off at once. */
export function release(s: Sim): void {
	const p = s.fight.player, { charge } = p, shove = gift(s, 'shove'), shock = gift(s, 'shoveShock'), wall = gift(s, 'wall');
	const primed = p.primed && charge > SHOVE.from;
	run(s, weapon(s).stop ?? weapon(s).lands, { charge, harder: 1 + gift(s, 'release') + (primed ? gift(s, 'transfer') : 0) });
	if (primed) p.primed = false;
	if (shove && charge > SHOVE.from) {
		const reach = SHOVE.reach + SHOVE.each * shove;
		say(s, { type: 'ring', x: p.x, y: p.y, reach });
		for (const e of [...s.fight.growth]) {
			if (apart(e, p) >= reach + s.content.enemies[e.kind]!.size || aloft(s, e)) continue;
			push(s, e, p, SHOVE.force);
			e.shoved = wall;
			if (shock) { arc(s, p, e); hit(s, e, shock, { touch: 'shock', second: true, from: p }); }
		}
	}
	p.charge = 0;
}

/** Standing still: the rest of a release, then steady fire. */
export function standing(s: Sim, dt: number): void {
	const p = s.fight.player;
	if (p.still < 0.05 || p.thrown > 0) return;
	const v = p.volley;
	if (v && v.left > 0) {
		if ((v.next -= dt) > 0) return;
		const e = nearest(s, p, v.range), pierce = gift(s, 'pierce');
		v.next = v.every;
		v.left--;
		if (e) face(s, e);
		shoot(s, (e ? aim(s, e) : p.face > 0 ? 0 : Math.PI) + (random(s.run) - 0.5) * v.spread, v.damage, { heavy: true, through: pierce ? 1 : 0, keeps: pierce });
		say(s, { type: 'volley', x: p.x, y: p.y });
		return;
	}
	p.volley = null;
	const jet = weapon(s).stop?.find((part) => part.do === 'jet');
	if (jet && sprays(s, jet, dt)) return;
	p.fire -= dt;
	run(s, weapon(s).standing);
}

export function special(s: Sim): void {
	const p = s.fight.player, { wait, parts } = weapon(s).special;
	if (p.specialWait > 0) return;
	// Set first, because kills bring it closer.
	p.specialWait = wait * Math.max(0.2, 1 - gift(s, 'specialSooner'));
	if (!run(s, parts)) { p.specialWait = 0.6; return; } // nothing in reach, so it isn't wasted
	p.primed = gift(s, 'transfer') > 0;
	s.run.log.specials++;
	say(s, { type: 'special', x: p.x, y: p.y });
}

/** Shots in the air. They hit growth, and whatever in the room is in the way. One that breaks something carries on through it. They go as high as there's growth to hit, which can be on its way down some stairs. */
export function shots(s: Sim, dt: number): void {
	const { fight } = s, swats = gift(s, 'swats'), high = fight.growth.reduce((y, e) => Math.min(y, e.y), fight.top), low = fight.growth.reduce((y, e) => Math.max(y, e.y), fight.bottom);
	for (const shot of fight.shots) {
		shot.x += shot.vx * dt;
		shot.y += shot.vy * dt;
		shot.left -= dt;
		if (shot.x < 8 || shot.x > fight.width - 8 || shot.y < high - 10 || shot.y > low + 10) shot.left = 0;
		for (const t of [...fight.things]) {
			if (shot.left <= 0 || (t.health !== null && t.health <= 0) || !thing(s, t).stops?.includes('shots') || !beside(t, shot, 2)) continue;
			if (!strikeThing(s, t, 'strike', shot.damage)) shot.left = 0;
		}
		if (swats && shot.left > 0) for (const o of fight.spits) if (o.left > 0 && apart(shot, o) < swats) { o.left = 0; arc(s, shot, o); }
		into(s, shot, (e) => offShot(s, shot, e));
	}
	fight.shots = fight.shots.filter((shot) => shot.left > 0);
}

/** The second time each trail goes off, wherever she's got to by then and however many she's laid since. */
export function again(s: Sim, dt: number): void {
	const p = s.fight.player, owed = p.again;
	for (const old of owed) old.left -= dt;
	p.again = owed.filter((old) => old.left > 0);
	for (const old of owed) if (old.left <= 0) setOff(s, old.trail, old.reach, old.damage);
}

/** Bait: the growth goes for it, then it blows. Whoever has it in their hands gets it twice as hard. */
const BAIT = { wait: 13, lasts: 3.4, reach: 44, damage: 6, trips: 16 };
export function throwBait(s: Sim): void {
	const { fight } = s, p = fight.player;
	if (p.baitWait > 0) return;
	p.baitWait = BAIT.wait * Math.max(0.2, 1 - gift(s, 'baitSooner'));
	s.run.log.baits++;
	fight.bait = clearOf(s, { x: Math.min(fight.width - 16, Math.max(16, p.x + p.dx * 46)), y: Math.min(fight.bottom - 4, Math.max(fight.top + 6, p.y + p.dy * 34)), left: BAIT.lasts }, 4);
	say(s, { type: 'bait', x: fight.bait.x, y: fight.bait.y });
}
export function bait(s: Sim, dt: number): void {
	const { bait: b, player: p } = s.fight, fuse = b && p.dashing > 0 && apart(p, b) < BAIT.trips ? gift(s, 'fuse') : 0;
	if (!b || ((b.left -= dt) > 0 && !fuse)) return;
	const damage = BAIT.damage * (1 + fuse);
	s.fight.bait = null;
	if (b.copy) return;
	say(s, { type: 'blast', x: b.x, y: b.y });
	for (const e of [...s.fight.growth]) if (apart(e, b) < BAIT.reach + s.content.enemies[e.kind]!.size) hit(s, e, damage * (b.by === e.id ? 2 : 1));
	blastThings(s, b.x, b.y, BAIT.reach, damage);
}
