import type { Behavior, Found } from './content.ts';
import { apart, arc, clamp, die, gift, hit, hurt, say, wake } from './hits.ts';
import { between, pick, random } from './random.ts';
import type { Growth, Sim } from './state.ts';
import { crash, keepOut, place, shockAt, thing, WALL } from './surroundings.ts';

const SHIFT = (s: Sim) => s.content.shifts.kinds[s.run.kind]!;

/** How many minutes from home you are by train, which is what makes growth tougher. Between two stops it's the nearer one that counts, and on a ride past several it's the middle of the ride, so it's the same going out and coming back. */
export function farOut({ run, fight }: Pick<Sim, 'run' | 'fight'>): number {
	const from = (at: number) => run.out[at] ?? Infinity;
	if (fight.kind !== 'car' && fight.kind !== 'tunnel') return from(run.at);
	const stops = [run.at, ...(run.going.length ? run.going : [run.at + (run.direction ? 1 : -1)])];
	return stops.slice(1).reduce((sum, at, i) => sum + Math.min(from(stops[i]!), from(at)), 0) / (stops.length - 1);
}

export function spawn(s: Sim, kind: string, x: number, y: number, more: Partial<Growth> = {}): Growth {
	const { health, rooted } = s.content.enemies[kind]!, full = health * (1 + farOut(s) * s.content.shifts.far.health) * (rooted ? 1 : SHIFT(s).toughness);
	const e: Growth = {
		id: s.run.ids++, kind, nest: false, dead: false, x, y, vx: 0, vy: 0, health: full, full, face: 1, asleep: false, stun: 0, rust: 0, rusting: 0, thrown: false,
		stage: 0, timer: 0.6 + random(s.run), second: 3 + random(s.run) * 2, phase: random(s.run) * 9, ax: 0, ay: 0, ...more
	};
	s.fight.growth.push(e);
	say(s, { type: 'spawn', id: e.id, kind, x, y });
	return e;
}

/** Which growth could turn up here now, and how likely each is. */
export function mix(s: Sim): [string, number][] {
	const { fight } = s, far = farOut(s);
	const share = (f: Found) => (((f.minutes ?? 0) <= far || (f.orRide !== undefined && fight.length > f.orRide)) && (f.wait ?? 0) <= fight.waited ? f.share + (f.perMinute ?? 0) * far : 0);
	const joins = s.content.rooms[fight.room]!.joins ?? [];
	return Object.entries(s.content.enemies).flatMap(([id, e]): [string, number][] => {
		if (e.hidden) return [];
		const weight = [...(e.found[fight.kind] ?? []), ...joins.filter((j) => j.enemy === id)].reduce((sum, f) => sum + share(f), 0);
		return weight > 0 ? [[id, weight]] : [];
	});
}

/** A wave: each one gives a moment's warning on the floor before it comes up, away from you but not out of sight. */
export function wave(s: Sim, count: number): void {
	const { run, fight } = s, options = mix(s), most = 9 + farOut(s) * s.content.shifts.far.crowd;
	for (let i = 0; i < count && fight.growth.length + fight.coming.length < most; i++) {
		const kind = pick(run, options);
		if (!kind) return;
		let x = 0, y = 0;
		for (let k = 0; k < 30; k++) {
			x = between(run, 20, fight.width - 20);
			y = between(run, fight.top + 8, fight.bottom - 6);
			if (apart({ x, y }, fight.player) >= 62 && Math.abs(x - fight.player.x) <= 240) break;
		}
		fight.coming.push({ kind, x, y, left: 0.8 });
	}
}

/** What each behavior does in a moment: it returns the way it wants to walk, at what speed. */
type Step = [number, number];
const BEHAVE: { [K in Behavior['do']]: (s: Sim, e: Growth, b: Extract<Behavior, { do: K }>, dt: number, to: { dx: number; dy: number; d: number }) => Step } = {
	chase(s, e, b, _, { dx, dy, d }) {
		const speed = (b.speed + farOut(s) * b.perMinute) * SHIFT(s).speed, weave = Math.sin(e.phase * 3) * b.weave;
		return [(dx / d - dy / d * weave) * speed, (dy / d + dx / d * weave) * speed];
	},
	lunge(s, e, b, dt, { dx, dy, d }) {
		e.timer -= dt;
		if (e.stage === 0) {
			if (e.timer < 0 && d < b.range) Object.assign(e, { stage: 1, timer: b.windup, ax: dx / d, ay: dy / d });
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
			place(s, b.leaves, e.x, e.y, undefined, 5);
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
		e.timer -= dt;
		e.second -= dt;
		if (e.timer < 0) {
			e.timer = b.every / SHIFT(s).growth;
			const kind = s.fight.growth.length < b.crowd + farOut(s) * s.content.shifts.far.breed ? pick(s.run, mix(s)) : undefined, a = random(s.run) * Math.PI * 2;
			// In front of it or beside it, where they can be seen coming out.
			if (kind) spawn(s, kind, e.x + Math.cos(a) * 18, e.y + Math.abs(Math.sin(a)) * 12, { stun: 0.4 });
		}
		if (e.second < 0 && apart(e, s.fight.player) < b.ringRange) {
			e.second = b.ringEvery;
			const turn = random(s.run);
			for (let i = 0; i < b.ring; i++) spit(s, e, (i + turn) / b.ring * Math.PI * 2, b.spitSpeed);
			say(s, { type: 'spit', x: e.x, y: e.y });
		}
		return [0, 0];
	}
};

const spit = (s: Sim, e: Growth, angle: number, speed: number) => void s.fight.spits.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, left: 4, by: e.kind });

export function spits(s: Sim, dt: number): void {
	// A trail only burns spit while you walk, or one step and then standing still would keep you safe for good.
	const { fight } = s, p = fight.player, walls = fight.things.filter((t) => thing(s, t).stops?.includes('spit')), burns = p.still > 0 ? 0 : s.content.weapons[s.run.weapon]!.moving?.find((part) => part.do === 'trail')?.burns ?? 0;
	for (const o of fight.spits) {
		o.x += o.vx * dt;
		o.y += o.vy * dt;
		o.left -= dt;
		if (o.x < 10 || o.x > fight.width - 10 || o.y < fight.top - 4 || o.y > fight.bottom + 8 || walls.some((t) => apart(o, t) < t.size)) o.left = 0;
		else {
			const at = burns ? p.trail.find((t) => apart(o, t) < burns) : undefined;
			if (at) { arc(s, at, o); o.left = 0; } else if (apart(o, p) < 7 && p.dashing <= 0) { hurt(s, o, o.by); o.left = 0; }
		}
	}
	fight.spits = fight.spits.filter((o) => o.left > 0);
}

/** How close you can get to sleeping growth: creeping is quieter than walking, and dashing wakes everything. */
const noise = (s: Sim, push: number) => { const p = s.fight.player; return p.still > 0.3 ? 20 : p.dashing > 0 ? 70 : push < 0.6 ? 26 : 42; };

export function live(s: Sim, e: Growth, dt: number, push: number): void {
	const { fight } = s, p = fight.player, { size, behavior, rooted } = s.content.enemies[e.kind]!;
	e.phase += dt;
	if (e.rusting > 0) {
		e.rusting -= dt;
		e.health -= e.rust * dt;
		if (e.health <= 0) return die(s, e);
	}
	if (e.asleep) { if (apart(e, p) < noise(s, push)) wake(s, e); return; }
	const rushing = behavior.do === 'lunge' && e.stage === 2, slow = Math.exp(-(rushing ? 0.6 : 6) * dt);
	e.x += e.vx * dt;
	e.y += e.vy * dt;
	e.vx *= slow;
	e.vy *= slow;
	if (e.stun > 0) e.stun -= dt;
	else {
		const to = fight.bait && apart(e, fight.bait) < 170 ? fight.bait : p, dx = to.x - e.x, dy = to.y - e.y;
		if (!rushing) e.face = dx > 0 ? 1 : -1;
		const [x, y] = (BEHAVE[behavior.do] as (s: Sim, e: Growth, b: Behavior, dt: number, to: { dx: number; dy: number; d: number }) => Step)(s, e, behavior, dt, { dx, dy, d: Math.hypot(dx, dy) || 1 });
		if (!rooted) {
			e.x += x * dt;
			e.y += y * dt;
			for (const other of fight.growth) if (other !== e && !other.asleep) {
				const d = apart(e, other);
				if (d > 0 && d < (size + s.content.enemies[other.kind]!.size) * 0.85) { e.x += (e.x - other.x) / d * 22 * dt; e.y += (e.y - other.y) / d * 22 * dt; }
			}
		}
	}
	const fast = Math.abs(e.vx) > 90;
	if (!fast) e.thrown = false;
	if (fast && crash(s, e)) slam(s, e);
	keepOut(s, e, size * 0.6);
	const x = e.x;
	e.x = clamp(e.x, WALL, fight.width - WALL);
	e.y = clamp(e.y, fight.top + 3, fight.bottom);
	if (x !== e.x && fast) { if (fight.lurch > 0 || e.thrown) slam(s, e); e.vx *= -0.2; }
	if (e.health > 0 && e.stun <= 0 && apart(e, p) < size + 4) hurt(s, e, e.kind);
}
function slam(s: Sim, e: Growth): void {
	hit(s, e, 2 + gift(s, 'slam'), { touch: 'strike' });
	e.stun = 0.7;
	e.thrown = false;
	say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
}
