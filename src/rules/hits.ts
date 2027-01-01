import type { Beyond, FightContent, Gift } from './content.ts';
import { aloft, gone, guarded } from './habits.ts';
import { SOAKED } from './hose.ts';
import { mirrored } from './powered.ts';
import { shutIn } from './key.ts';
import { aimed, ducked, kept, loners, softens } from './parts.ts';
import { doorways } from './parts/doors.ts';
import { random } from './random.ts';
import type { Fight, Growth, Happened, Hit, Run, Sim } from './state.ts';
import { flash, parted, shockAt, unseen } from './surroundings.ts';

export const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v);
export const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const say = (s: Sim, what: Happened) => void s.fight.happened.push(what);
/** One of the room's own sounds, if its file has one for this. */
export const noise = (s: Sim, sound: string | undefined, { x, y }: { x: number; y: number }): void => { if (sound) say(s, { type: 'sound', sound, x, y }); };

const JUMP = { reach: 52, share: 0.5, atLeast: 0.7 }, RUST = 3, BURST = 34;
/** How long she stays angry, and how long standing still goes on making her hit harder, in seconds. */
export const ANGRY = 5, SETTLES = 4;

const opens = new WeakMap<Beyond, string[]>();
/** The tools that open something in a place. */
function keysTo(content: FightContent, place: Beyond): string[] {
	let ids = opens.get(place);
	if (!ids) opens.set(place, (ids = [...new Set([...(place.by ? content.barriers[place.by]?.needs ?? [] : []), ...[...Object.values(place.rooms), ...Object.values(place.turns?.rooms ?? {})].flatMap((ways) => Object.values(ways).flatMap((d) => (d?.by ? content.barriers[d.by]?.needs ?? [] : [])))])]));
	return ids;
}
/** The tool she's brought. Down below it's also any of hers that opens something there, since she's just come through with it. */
function using({ run, content }: Pick<Sim, 'run' | 'content'>): string[] {
	const place = run.beyond && content.beyond[run.beyond.place], keys = place ? keysTo(content, place).filter((id) => id !== run.tool && run.tools.includes(id)) : [];
	return run.tool ? [run.tool, ...keys] : keys;
}

/** Whether a power does anything for what she's holding, and she has whatever it needs. What her weapon does by itself counts as having it. */
export function suits({ run, content }: { run: Pick<Run, 'weapon' | 'powers'>; content: FightContent }, power: string): boolean {
	const { without = [] } = content.weapons[run.weapon]!;
	return !without.includes(power) && (content.powers[power]!.needs ?? []).every((n) => run.powers[n] || without.includes(n));
}
/** How much of something the powers you've taken, the things you've bought and the tools you're using add up to. */
export function gift({ run, content }: Pick<Sim, 'run' | 'content'>, name: Gift): number {
	let sum = using({ run, content }).reduce((all, id) => all + (content.tools[id]?.gives[name] ?? 0), 0);
	for (const [id, level] of Object.entries(run.powers)) sum += (content.powers[id]?.gives[name] ?? 0) * level;
	for (const id of run.owns) { const u = content.upgrades[id]; if (u && (!u.weapon || u.weapon === run.weapon)) sum += u.gives[name] ?? 0; }
	return sum;
}

/** It only lies there, and there's no harm in it. */
export const idle = (s: Pick<Sim, 'content'>, e: Growth): boolean => { const { rooted, harmless, behavior } = s.content.enemies[e.kind]!; return !!rooted && !!harmless && behavior.do !== 'boss'; };
/** How much further off something that's asleep counts as, and how much nearer something is when it goes before everything. */
const LATER = 60, FIRST = 1e4;
/** How far off something is for a weapon. What's up over the floor is as far off as the floor under it. */
export const offFrom = (s: Pick<Sim, 'content'>, from: { x: number; y: number }, e: Growth): number => (s.content.enemies[e.kind]!.overhead ? Math.abs(from.x - e.x) : apart(from, e));
/** The nearest growth within reach, with no wall in the way. Sleeping growth is only picked if there's nothing else near, and so is any that would only stop it. A part of the room can put its own first, or leave it out. */
export function nearest(s: Sim, from: { x: number; y: number }, reach: number, skip: number[] = []): Growth | null {
	let best: Growth | null = null, closest = reach, behind: Growth | null = null, nearly = reach;
	const holds = doorways(s.fight).map(({ now }) => now.by);
	for (const e of s.fight.growth) {
		if (e.health <= 0 || skip.includes(e.id) || aloft(s, e) || unseen(s, e) || shutIn(s, e) || ducked(s, e)) continue;
		const off = offFrom(s, from, e), { size } = s.content.enemies[e.kind]!, turn = aimed(s, e);
		if (turn < 0 || (turn > 0 && off - size >= reach)) continue;
		const d = turn > 0 ? off - FIRST * turn : off - size + (e.asleep ? LATER : 0) - (holds.includes(e.id) && apart(from, e) < 70 && !guarded(s, e, from) ? 40 : 0);
		if (d >= Math.max(closest, nearly) || parted(s, from, e)) continue;
		if (guarded(s, e, from) || mirrored(s.fight, e) || softens(s, e) <= 0) { if (d < nearly) { nearly = d; behind = e; } } else if (d < closest) { closest = d; best = e; }
	}
	return best ?? behind;
}

export function wake(s: Sim, e: Growth): void {
	if (!e.asleep) return;
	Object.assign(e, { asleep: false, timer: 0.5, stun: 0.35 });
	say(s, { type: 'wake', id: e.id, kind: e.kind, x: e.x, y: e.y });
	for (const other of s.fight.growth) if (other.asleep && apart(other, e) < 46) { other.asleep = false; other.stun = 0.6; }
}

export const arc = (s: Sim, from: { x: number; y: number }, to: { x: number; y: number }) => say(s, { type: 'arc', x: from.x, y: from.y, toX: to.x, toY: to.y });

/** How much harder than usual everything she does hits just now. */
export function harder(s: Sim): number {
	const { sore, still } = s.fight.player;
	return 1 + (sore > 0 ? gift(s, 'anger') : 0) + (still > 0 ? gift(s, 'settle') * Math.min(SETTLES, still) : 0);
}

/** Something hurts a growth. What it touches with decides what else happens there. Returns whether it got through. */
export function hit(s: Sim, e: Growth, damage: number, how: Hit = {}): boolean {
	if (e.health <= 0 || aloft(s, e)) return false;
	if (!how.place && kept(s, e, damage, how)) return true;
	const stops = (): void => { const { x, y } = how.from ?? s.fight.player; say(s, { type: 'block', id: e.id, kind: e.kind, x: e.x, y: e.y, fromX: x, fromY: y }); }, times = shutIn(s, e) || mirrored(s.fight, e) || (how.from && guarded(s, e, how.from)) ? 0 : softens(s, e);
	// None of it gets in at all.
	if (times <= 0) { stops(); return false; }
	wake(s, e);
	// What a hit jumps on with has had it already.
	if (!how.place && !how.second) damage *= harder(s);
	if (how.touch === 'shock' || how.current) damage *= (s.content.enemies[e.kind]!.rubber ?? 1) * (e.soaked ? 1 + SOAKED : 1);
	e.health -= damage * times;
	say(s, { type: 'hit', id: e.id, kind: e.kind, x: e.x, y: e.y, ...(times > 1 && { weak: true }), ...(times < 1 && { hard: true }) });
	// Most of it stays outside.
	if (times < 1) stops();
	if (!s.content.enemies[e.kind]!.rooted) { e.vx += how.pushX ?? 0; e.vy += how.pushY ?? 0; }
	if (how.touch === 'shock') shockAt(s, e.x, e.y);
	else if (how.touch || s.fight.things.some((t) => t.fed && t.by === e.id)) flash(s, e);
	const rust = how.place ? 0 : gift(s, 'rust');
	if (rust) { e.rust = rust; e.rusting = RUST; }
	if (!how.place && !how.second) {
		let from = e;
		const passed = [e.id, ...loners(s)];
		for (let i = gift(s, 'jumps'); i > 0; i--) {
			const next = nearest(s, from, JUMP.reach, passed);
			if (!next) break;
			arc(s, from, next);
			passed.push(next.id);
			hit(s, next, Math.max(JUMP.atLeast, damage * JUMP.share), { touch: 'shock', second: true, from: { x: from.x, y: from.y } });
			from = next;
		}
	}
	if (e.health <= 0) die(s, e, how.place);
	return true;
}

/** How long a cell lies there once nothing's going to come for her: for as long as she's about. */
export const STAYS = 1e9;

/** `how` is `out` for something that's gone through a door and isn't there to be seen. */
export function die(s: Sim, e: Growth, byPlace = false, how: 'die' | 'out' = 'die'): void {
	// A hit can jump to something that bursts and kills the one it came from, which gets here twice.
	if (e.dead) return;
	Object.assign(e, { dead: true, health: Math.min(0, e.health) });
	const { run, fight, content } = s, kind = content.enemies[e.kind]!, burst = gift(s, 'rustBurst');
	run.killed++;
	if (byPlace) run.log.byPlace++;
	fight.player.specialWait = Math.max(0, fight.player.specialWait - 0.35);
	say(s, { type: how, id: e.id, kind: e.kind, x: e.x, y: e.y, ...(softens(s, e) > 1 && { weak: true }) });
	if (burst && e.rusting > 0) {
		say(s, { type: 'ring', x: e.x, y: e.y, reach: BURST });
		for (const other of [...fight.growth]) if (other !== e && other.health > 0 && apart(other, e) < BURST) hit(s, other, burst, { second: true });
	}
	if (e.nest) {
		fight.pause = 0.12;
		for (const side of [-6, 6]) fight.hearts.push({ x: e.x + side, y: e.y + 6, left: 14 });
	} else if (random(run) < kind.drops) fight.hearts.push({ x: e.x, y: e.y, left: 9 });
	gone(s, e);
}

/** Something would have hurt her. If she's dashing it can't, and that may be worth something. */
export function dodged(s: Sim): void {
	const { fight } = s, p = fight.player;
	if (p.dashing <= 0 || p.charge >= 1 || fight.over || fight.calm || !gift(s, 'dodge')) return;
	p.charge = 1;
	say(s, { type: 'full', x: p.x, y: p.y });
}
/** Something hurts you. A dash passes through anything, and there's a moment's grace after each hit. */
export function hurt(s: Sim, from: { x: number; y: number }, by: string): void {
	const { run, fight } = s, p = fight.player;
	dodged(s);
	if (p.safe > 0 || p.dashing > 0 || fight.over || fight.calm) return;
	run.health--;
	run.log.hurtBy[by] = (run.log.hurtBy[by] ?? 0) + 1;
	// Somewhere she's safe there's nothing written down.
	const here = run.log.rooms.at(-1);
	if (here) here.lost++;
	p.safe = 1.1;
	fight.pause = 0.07;
	const d = apart(p, from) || 1;
	p.vx += (p.x - from.x) / d * 130;
	p.vy += (p.y - from.y) / d * 90;
	say(s, { type: 'hurt', x: p.x, y: p.y });
	if (gift(s, 'anger')) p.sore = ANGRY;
	if (run.health === 1) freeze(s);
	if (run.health > 0) return;
	if (run.risen < gift(s, 'rises')) return rise(s);
	fight.over = 'down';
	fight.ending = 0.9;
	say(s, { type: 'down', x: p.x, y: p.y });
}

/** Whether everything's still stopped. */
export const frozen = (fight: Fight): boolean => fight.time < (fight.froze ?? 0);
/** How much of a moment goes by for whatever stops along with the growth. */
export const clock = (fight: Fight, dt: number): number => (frozen(fight) ? 0 : dt);
/** Everything stops where it is, and so does whatever it's already started or thrown. Once a fight. */
function freeze(s: Sim): void {
	const { fight } = s, seconds = gift(s, 'freeze');
	if (!seconds || fight.froze !== undefined) return;
	fight.froze = fight.time + seconds;
	for (const e of fight.growth) if (!e.asleep) e.stun = Math.max(e.stun, seconds);
	say(s, { type: 'freeze', x: fight.player.x, y: fight.player.y });
}

/** Back on your feet with some of your health, a moment's grace and some room. */
const RISE = { health: 1 / 3, safe: 2.5, reach: 70, force: 260, stun: 0.9 };
function rise(s: Sim): void {
	const { run, fight } = s, p = fight.player;
	run.risen++;
	run.health = Math.max(1, Math.round(run.full * RISE.health));
	Object.assign(p, { safe: RISE.safe, vx: 0, vy: 0 });
	fight.pause = 0.25;
	say(s, { type: 'ring', x: p.x, y: p.y, reach: RISE.reach });
	say(s, { type: 'rise', x: p.x, y: p.y });
	for (const e of fight.growth) {
		const d = apart(e, p) || 1;
		if (d >= RISE.reach + s.content.enemies[e.kind]!.size || aloft(s, e)) continue;
		wake(s, e);
		push(s, e, p, RISE.force);
		e.stun = Math.max(e.stun, RISE.stun);
	}
}
/** Sends growth away from a spot, unless it's rooted. */
export function push(s: Sim, e: Growth, from: { x: number; y: number }, force: number): void {
	const d = apart(e, from) || 1;
	if (!s.content.enemies[e.kind]!.rooted) { e.vx += (e.x - from.x) * force / d; e.vy += (e.y - from.y) * force / d; }
}
