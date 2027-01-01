import type { Attack, Behavior, FightContent, Room, Stage } from './content.ts';
import { SPEED } from './fight.ts';
import { bring, spawn } from './growth.ts';
import { aloft } from './habits.ts';
import { apart, arc, clamp, frozen, hit, hurt, say } from './hits.ts';
import { begin as within, departs, doors, goIn, hangs, isOut, lean, LEANS, looks, onward, peers, plan, pour, reaches } from './inside.ts';
import { begin as perches, climbs, goesOn, lane, moves, stranded, stuck, wakesAt } from './roosts.ts';
import { blocks, roofOf, shake } from './parts/glazes.ts';
import { begin as powers, pulls, run as power, start as starts } from './powered.ts';
import { between, pick } from './random.ts';
import { begin as boarded, boards, brake, crowds, lands, LANE, rollsOut, runs, spent, stow, swerve } from './runaway.ts';
import type { Boss, Fight, Growth, Mark, Run, Sim } from './state.ts';
import { fromWater, inWater, past, rim, shockAt, thing, WALL } from './surroundings.ts';

// The big one at the end of a place, or holding a room. The place or the room says which it is, the room says where it's rooted, and its file in
// content/enemies/ says how it fights: a few stages, each a list of turns, each made of attacks. Every attack marks the floor first, and what's
// marked is what it hits. One that isn't rooted, but inside something, has more to it in inside.ts, one with a train of its own
// has it in runaway.ts, and one that lives in a roof has it in roosts.ts.

type Spot = { x: number; y: number };
type Its = Extract<Behavior, { do: 'boss' }>;

/** How near she has to come to wake one whose nests are gone already. */
const NEAR = 150;
/** Floors are seen at an angle, so what lands on one is wider than it's tall. */
export const FLAT = 0.6;
/** How far each side of the front of a sweep it still gets her. */
export const FRONT = 8;
/** How long after it's landed an arm is still lying there. It does nothing any more. */
export const LIES = 0.3;
/** As shares of its size: how far what she can't walk into reaches to each side, and out onto the floor, and about how far out its hands are. */
const BODY = { wide: 2, deep: 0.4, hands: 2.3 };
/** How long she has to push at a way out while it's awake, in seconds. */
const LEAVES = 0.5;
/** How long before it's up it has a name, and its health starts to fill. It has been getting up for a third of the time by then. */
const OPENS = 3.81;
/** It takes a moment before the first turn, and between two stages. */
const FIRST = 0.9, BETWEEN = 1.6;
/** How long what's let go of a ride lies where it landed, in seconds. */
const LANDS = 0.5;
/** How hard a ride shoves the growth it hits. */
const SHOVES = 160;
/** How long it takes anybody to notice, in seconds. */
const REACTS = 0.35;
/** How far apart patches of live floor are, and how far from it. */
const PATCH = { apart: 46, clear: 44, tries: 20, far: 12, warns: 1.1 };
/** What a fire does to growth, how long after it catches before the water can go live, and how much longer than she needs she has to get out of the water again. */
const FIRE = { damage: 4, gap: 0.3, spare: 0.1 };

/** How long it takes to get out of the way of it, up to her knees in water. The shortest way out is always toward her or away from her, and never along the room. */
const out = (part: Attack) => (part.do === 'strike' ? part.reach * FLAT : part.do === 'sweep' ? part.deep / 2 : part.do === 'shorts' ? PATCH.far : part.do === 'brakes' ? LANE * 3 : part.do === 'crowds' ? part.deep : 0) / (SPEED.wade * SPEED.deep);
/** Whether anybody could, half asleep. */
export const dodges = (part: Attack): boolean => !out(part) || !('warns' in part) || part.warns >= REACTS + out(part);
/** What else in a turn comes too soon for its fire. She can't leave the water until that's out, and puddles are small, so nothing can land before she's had time to. Water that goes live waits until it's plain that the floor's what was coming. */
export function rushes(turn: Attack[]): Attack[] {
	return turn.flatMap((fire) => (fire.do !== 'fire' ? [] : turn.filter((part) => {
		const lands = part.at + ('warns' in part ? part.warns : PATCH.warns), burning = fire.at + fire.warns;
		return part.do === 'surge' ? part.at < burning + FIRE.gap : part !== fire && lands < burning + fire.burns + out(part) + FIRE.spare;
	})));
}
/** How long it takes to walk from one spot to another, in seconds. */
export const walk = (from: Spot, to: Spot): number => Math.hypot(to.x - from.x, (to.y - from.y) / SPEED.deep) / SPEED.walk;
/** The longest it takes to walk to water from anywhere in a room, in seconds. */
export function toWater({ things }: FightContent, { width, top, bottom, things: here = [] }: Room): number {
	const water = here.flatMap(({ thing: kind, x, y, size }) => (kind && things[kind]!.wet ? [{ x, y, size: size ?? things[kind]!.size }] : [])), edges = water.flatMap(rim);
	let longest = 0;
	for (let x = WALL; x <= width - WALL; x += 6) for (let y = top + 4; y < bottom; y += 6) if (!water.some((t) => past(t, { x, y }) < 0)) longest = Math.max(longest, Math.min(Infinity, ...edges.map((e) => walk({ x, y }, e))));
	return longest;
}
/** Whether she'd make it from there, once she's noticed. */
export const inTime = (content: FightContent, room: Room, part: Attack): boolean => part.do !== 'fire' || Math.min(part.warns, part.first ?? Infinity) >= REACTS + toWater(content, room);
export const isBoss = ({ enemies }: FightContent, kind: string): boolean => enemies[kind]!.behavior.do === 'boss';
/** Whether it's up, and on its feet. Then there's no walking out on it: the way out could be what she pressed for when she meant something else. */
export const afoot = ({ content, fight }: Pick<Sim, 'content' | 'fight'>): boolean => !!body(fight) && !!behaves(content, fight.boss!.kind).afoot;
const behaves = ({ enemies }: FightContent, kind: string) => enemies[kind]!.behavior as Its, its = (s: Sim, boss: Pick<Boss, 'kind'>) => behaves(s.content, boss.kind);
/** What she's done with, in a save. */
export const bossMark = (place: string, kind: string): string => `${place}/${kind}`;
/** The one a place has. One that isn't in the game yet doesn't count. */
export function bossOf({ beyond, enemies }: FightContent, place: string): string | undefined { const kind = beyond[place]?.boss; return kind && !enemies[kind]!.hidden ? kind : undefined; }
/** What's in this room, and where: the one its place has, or the one it names itself. With `still` it isn't in the game yet, so it's only a drawing on the wall. */
export function bossIn({ beyond, enemies, rooms }: FightContent, place: string | undefined, room: string): { kind: string; x: number; y: number; still: boolean } | undefined {
	const { fits, lair, boss } = rooms[room]!, kind = boss ?? (fits === 'end' ? beyond[place ?? '']?.boss : undefined);
	return kind && lair ? { kind, ...lair, still: !!enemies[kind]!.hidden } : undefined;
}
/** Whether a place's nests are all in its first room, and its boss is on its own farther in. Then each of them pays what it pays. */
export const apartFrom = ({ beyond }: Pick<FightContent, 'beyond'>, place: string): boolean => !!beyond[place]?.lights;
/** What clearing the end of a place is worth, with whatever its boss adds. Where they're apart, `boss` says whether it's for that, and without it it's for both. */
export function worth(content: FightContent, place: string, boss?: boolean) { const alone = apartFrom(content, place) && boss !== undefined, { powers, ...rest } = (!(alone && boss) && content.beyond[place]!.pays) || { powers: 0, finds: 0, skips: 0 }, more = alone && !boss ? undefined : content.enemies[bossOf(content, place) ?? '']?.pays; return { ...rest, powers: powers + (more?.powers ?? 0), also: more?.also ?? [] }; }
/** Its growth, once it's up. */
export const body = ({ boss, growth }: Fight): Growth | undefined => (boss?.id == null ? undefined : growth.find((e) => e.id === boss.id));
/** Whether it's up, or on its way. */
export const awake = ({ boss }: Fight): boolean => !!boss && boss.wakes !== null;

/** How much longer it has no name, in seconds, once it's waking. */
export const nameless = ({ boss }: Fight): number => (boss?.id == null && boss?.wakes ? Math.max(0, boss.wakes - OPENS) : 0);
/** Whether there's something there to have a name and any health. */
export const seen = ({ boss }: Fight): boolean => boss?.id != null || (boss?.wakes ?? Infinity) <= OPENS;
/** How much of its health it has, out of 1. On the way up, it's how far up it is. */
export function vigor(fight: Fight): number {
	const { boss } = fight, e = body(fight);
	return e ? Math.max(0, e.health / e.full) : boss?.wakes && boss.id === null ? clamp(1 - boss.wakes / OPENS, 0, 1) : 0;
}

/** Puts it where it sleeps. */
export function settle(s: Sim): void {
	const at = bossIn(s.content, s.run.beyond?.place, s.fight.room);
	if (!at || at.still) return;
	const boss: Boss = s.fight.boss = { kind: at.kind, x: at.x, y: at.y, wakes: null, id: null, stage: 0, turn: -1, since: 0, done: 0, taken: 0, doing: 'rests', left: FIRST, marks: [], leaving: 0, taught: false, alone: false }, { inside, powered, rides, roosts } = its(s, boss);
	if (roosts && roofOf(s.fight)) boss.roost = perches(s.fight, at.x);
	if (inside) boss.within = within(inside);
	if (powered) boss.power = powers(s.run, its(s, boss));
	if (rides) boarded(s, boss);
}
/** Puts out what's still there once it's dead. */
export function remains(s: Sim): void {
	const at = bossIn(s.content, s.run.beyond?.place, s.fight.room), { rides } = at && !at.still ? its(s, at) : {};
	if (rides) stow(s, rides);
}
/** It wakes. Whatever else is alive in here goes into it. */
export function stir(s: Sim): void {
	const { fight } = s, boss = fight.boss!, { wakes, says, stages } = its(s, boss);
	boss.wakes = wakes;
	if (boss.within) plan(s, boss, stages[0]!);
	for (const e of fight.growth) say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y, into: { x: boss.x, y: boss.y } });
	Object.assign(fight, { growth: [], spits: [], coming: [] });
	say(s, { type: 'stir', x: boss.x, y: boss.y });
	if (says) say(s, { type: 'voice', says, x: boss.x, y: boss.y });
}

/** Keeps her from walking into it, asleep or not. Whatever one was behind is still there once it's gone. */
export function keepOff({ content, fight, run }: Pick<Sim, 'content' | 'fight'> & { run?: Run }, p: Spot): void {
	// One that's on its feet sees to that itself.
	if (fight.boss && fight.boss.id !== null && behaves(content, fight.boss.kind).afoot) return;
	const { top } = fight, was = run && !fight.boss ? bossIn(content, run.beyond?.place, fight.room) : undefined, { behavior } = content.enemies[was?.kind ?? ''] ?? {}, boss = fight.boss ?? (behavior?.do === 'boss' && behavior.powered ? { ...was!, gone: undefined, within: undefined, riding: undefined } : null);
	if (!boss || boss.gone !== undefined || boss.riding || (boss.within && !isOut(fight))) return;
	const { out } = boss.within ?? {}, { size } = content.enemies[boss.kind]!, off = Math.max(0, Math.abs(p.x - boss.x) - (out?.wide ?? 0)) / (size * BODY.wide), far = out ? Math.min(1, out.since / LEANS) : 1;
	if (off < 1) p.y = Math.max(p.y, top + 4 + (boss.y + size * BODY.deep - top - 4) * Math.cos(off * Math.PI / 2) * far);
}
/** Whether it's coming, up, or not out of there yet, so she has more to think about than a way out. */
export const underway = (fight: Fight): boolean => awake(fight) && (fight.boss!.id === null || !!body(fight) || fight.boss!.gone !== undefined);
/** Whether she really means to leave. */
export function leaves({ boss }: Fight, pushing: boolean, dt: number): boolean {
	if (!boss || !awake({ boss } as Fight)) return pushing;
	boss.leaving = pushing ? boss.leaving + dt : 0;
	return boss.leaving >= LEAVES;
}

/** Everything about it besides its turns. `ready` is whether the nests are gone, and `overhead` whether a train goes over this moment. Returns whether it has just died. */
export function loom(s: Sim, ready: boolean, overhead: boolean, dt: number): boolean {
	const { fight } = s, { boss, player: p } = fight;
	if (!boss) return false;
	if (boss.wakes === null) { if (boss.within) peers(s, boss); if (ready && (overhead || boss.riding || apart(p, boss) < (boss.roost ? wakesAt(s, boss) : its(s, boss).inside?.near ?? its(s, boss).powered?.wakes ?? NEAR))) stir(s); return false; }
	if (boss.riding) runs(s, boss, dt, boss.id === null ? vigor(fight) : 1);
	if (boss.id === null) {
		if (boss.within) looks(s, boss, its(s, boss).stages[0]!.turns, dt);
		if ((boss.wakes -= dt) <= 0) { boss.id = spawn(s, boss.kind, boss.x, boss.y).id; say(s, { type: 'drink', x: boss.x, y: boss.y }); }
		return false;
	}
	if (!body(fight)) { const { leaves } = its(s, boss); boss.marks = []; return boss.riding ? rollsOut(s, boss, dt) : !leaves || departs(s, boss, leaves, dt); }
	if (overhead) feed(s, boss);
	doors(boss, dt);
	if (boss.power) pulls(s, boss, dt);
	if (!frozen(fight)) for (const m of boss.marks) land(s, boss, m, dt);
	boss.marks = boss.marks.filter((m) => (m.do === 'strike' ? m.left > -LIES : m.do === 'fire' ? m.left > -m.burns : m.do !== 'sweep' ? !spent(m) : m.left > 0 || crossing(fight, m)));
	return false;
}
/** One that's holding a room. If there were nests, it wakes as the last one goes, wherever she is. Returns whether she's rid of it, or there never was one. */
export const rid = (s: Sim, dt: number): boolean => !s.fight.boss || loom(s, true, s.fight.nests > 0 && !awake(s.fight), dt);
/** There's more to be had up there than down here. */
function feed(s: Sim, boss: Boss): void {
	const { feeds } = its(s, boss);
	if (!feeds) return;
	Object.assign(boss, { doing: 'feeds', left: feeds, taken: 0, marks: boss.marks.filter((m) => m.left <= 0) });
	const far = Math.round(s.content.enemies[boss.kind]!.size * BODY.hands);
	for (const x of [boss.x - far, boss.x + far]) arc(s, { x, y: 0 }, { x, y: 14 });
}

/** One of its marks, a moment on. It hits her once: after that there's the usual grace. */
function land(s: Sim, boss: Boss, m: Mark, dt: number): void {
	const { fight } = s, p = fight.player, before = m.left, by = `${boss.kind}/${m.by ?? m.do}`;
	m.left -= dt;
	if (lands(s, boss, m, before) || m.left > 0 || m.do === 'brakes' || m.do === 'swerves' || m.do === 'crowds') return;
	if (m.do === 'strike') {
		if (before <= 0) return;
		say(s, { type: 'land', x: m.x, y: m.y, size: m.reach });
		if (Math.hypot(p.x - m.x, (p.y - m.y) / FLAT) < m.reach) {
			// One that comes down out of the roof lands on whatever she's holding up. The rest are too, for anybody who's under one.
			if (blocks(s)) m.stopped = { x: p.x, y: p.y }; else hurt(s, m, by);
		}
		if (m.drops && fight.growth.length <= (m.most ?? Infinity)) bring(s, m.drops, m.x, m.y, { stun: LANDS }, 0);
		shockAt(s, m.x, m.y);
		return;
	}
	if (m.do === 'fire') {
		if (before > 0) {
			boss.taught = true;
			say(s, { type: 'burn', x: m.x, y: m.y });
			for (const e of [...fight.growth]) if (e.id !== boss.id && !aloft(s, e) && fromWater(s, e) > 0) hit(s, e, FIRE.damage, { place: true });
		}
		// It's all round her, so it doesn't push her any way in particular.
		if (fromWater(s, p) > 0) hurt(s, p, by);
		return;
	}
	if (before > 0) say(s, { type: 'dash', x: m.x, y: m.y });
	m.x += m.speed * dt;
	if (inWater(s, m)) shockAt(s, m.x, m.y);
	const under = (at: Spot, wide = 0) => { const behind = (m.x - at.x) * Math.sign(m.speed); return behind > -FRONT - wide && behind < FRONT + wide + (m.long ?? 0) && Math.abs(at.y - m.y) < m.deep / 2; };
	if (under(p)) hurt(s, m, by);
	if (m.harms) for (const e of [...fight.growth]) if (e.id !== boss.id && !m.hit!.includes(e.id) && !aloft(s, e) && under(e, s.content.enemies[e.kind]!.size)) { m.hit!.push(e.id); hit(s, e, m.harms, { place: true, pushX: Math.sign(m.speed) * SHOVES }); }
	// It swings back the way it came.
	if (m.returns && !crossing(fight, m)) Object.assign(m, { x: m.speed > 0 ? fight.width : 0, speed: -m.speed, left: m.returns, of: m.returns, returns: undefined, ...(m.hit && { hit: [] }) });
}
/** Whether any of it's still in the room. */
const crossing = ({ width }: Fight, { x, speed, long = 0 }: Extract<Mark, { do: 'sweep' }>): boolean => (speed > 0 ? x - long < width : x + long > 0);

/** Its turns. Growth does this when nothing has stunned it. `to` is where she is, or her bait. */
export function turns(s: Sim, e: Growth, b: Its, dt: number, to: Spot): void {
	const { boss } = s.fight;
	if (boss?.id !== e.id || s.fight.over || b.afoot) return;
	const next = stranded(s.fight, boss) ? b.stages.length - 1 : b.stages.findLastIndex(({ from }) => e.health <= e.full * from), stage = b.stages[Math.max(boss.stage, next)]!;
	if (next > boss.stage) { boss.stage = next; return drink(s, boss, stage); }
	if (boss.within) { hangs(s, boss, e, dt); looks(s, boss, stage.turns, dt); }
	if (boss.power) return power(s, boss, stage, dt, (part, by) => { const n = boss.marks.length; begin(s, boss, part, to); for (const m of boss.marks.slice(n)) m.by = by; });
	if (boss.roost && climbs(s, boss, e, dt)) return;
	if (boss.doing !== 'turn') {
		if ((boss.left -= dt) > 0) return;
		// It gets its breath back, and goes up where nothing can get at it.
		if (boss.roost && !boss.roost.low && boss.doing === 'slumps') { moves(s, boss); Object.assign(boss, { doing: 'rests', left: stage.rest }); return; }
		if (boss.doing === 'drinks' && stage.picks) {
			// Off a platform each is hers for the trip as soon as she's picked it, so going back in for another go doesn't pay it twice.
			const had = `${s.fight.room}/${boss.kind}/${boss.stage}`, got = s.run.beyond?.taken;
			if (!got?.includes(had)) { got?.push(had); boss.owes = stage.picks; }
		}
		// It has to get to the next door before it can do anything there.
		if (boss.within && boss.doing !== 'rests') { if (boss.doing === 'slumps') { goIn(s, boss, e); plan(s, boss, stage); } Object.assign(boss, { doing: 'rests', left: stage.rest }); return; }
		const { turn } = boss, all = stage.turns.map((_, i): [string, number] => [`${i}`, i === turn && stage.turns.length > 1 ? 0 : 1]), next = boss.within?.next ?? Number(pick(s.run, all.filter(([, share]) => share)));
		Object.assign(boss, { doing: 'turn', turn: next, since: 0, done: 0, alone: !boss.taught && lesson(stage.turns[next]!).length > 0 });
	}
	const parts = boss.alone ? lesson(stage.turns[boss.turn]!) : stage.turns[boss.turn]!;
	// A fire waits until there's nothing else on the floor, so there's only one thing to get away from.
	if (!boss.done && parts[0]!.do === 'fire' && boss.marks.length) return;
	boss.since += dt;
	while (boss.done < parts.length && parts[boss.done]!.at <= boss.since) begin(s, boss, parts[boss.done++]!, to);
	// It isn't over until everything it started has landed.
	if (boss.done < parts.length || boss.since < Math.max(...parts.map((part) => part.at + ('warns' in part ? part.warns : 0) + (part.do === 'lean' ? part.lasts : 0))) || boss.marks.some((m) => m.left > 0 || (m.do !== 'strike' && m.do !== 'sweep'))) return;
	// With glass on its way down onto it, it doesn't get to go anywhere first.
	if (stuck(s.fight, boss)) return;
	const tired = ++boss.taken >= stage.tires && (!boss.within || isOut(s.fight));
	if (tired && boss.roost && !boss.roost.low) { if (boss.roost.fell) moves(s, boss); Object.assign(boss, { doing: 'rests', left: stage.rest, taken: 0 }); return; }
	Object.assign(boss, tired ? { doing: 'slumps', left: stage.slumps, taken: 0 } : { doing: 'rests', left: stage.rest });
	if (boss.within && !tired) { goIn(s, boss, e); plan(s, boss, stage); }
}
/** What the first one of these in a fight is. */
const lesson = (turn: Attack[]): Attack[] => turn.flatMap((part) => (part.do === 'fire' && part.first ? [{ ...part, at: 0, warns: part.first }] : []));
/** On to its next stage: it stops whatever it was doing, and drinks what light there is. */
function drink(s: Sim, boss: Boss, stage: Stage): void {
	const { fight } = s, { dark, drops = 0, says } = stage;
	Object.assign(boss, { doing: 'drinks', left: BETWEEN, turn: -1, taken: 0, marks: [] });
	fight.pause = 0.15;
	if (dark !== undefined) fight.dark = Math.max(fight.dark, dark);
	// One that's at the end of a room is past where she can go, so they land where she can get them.
	for (let i = 0; i < drops; i++) fight.hearts.push({ x: clamp(boss.x + (i - (drops - 1) / 2) * 16, WALL, fight.width - WALL), y: clamp(boss.y + 26, fight.top, fight.bottom), left: 14 });
	say(s, { type: 'drink', x: boss.x, y: boss.y });
	if (says) say(s, { type: 'voice', says, x: boss.x, y: boss.y });
	if (boss.within) { goIn(s, boss, body(fight)!); plan(s, boss, stage); }
	if (boss.power) starts(s, boss, stage);
	if (boss.roost) goesOn(s, boss, stage);
}

const DO: { [K in Attack['do']]: (s: Sim, boss: Boss, part: Extract<Attack, { do: K }>, to: Spot) => void } = {
	strike(s, boss, { warns, reach, ahead = 0, on: place, drops, most }, to) {
		const { fight } = s, p = fight.player, on = p.still > 0 || to.x !== p.x || to.y !== p.y ? 0 : ahead * SPEED.walk, at = place ? { x: boss.x + place[0] * onward(fight, boss), y: fight.top + place[1] } : { x: to.x + p.dx * on, y: to.y + p.dy * on * SPEED.deep }, x = clamp(at.x, WALL, fight.width - WALL);
		boss.marks.push({ do: 'strike', x, y: clamp(at.y, fight.top + 4, fight.bottom), reach, left: warns, of: warns, ...(drops && { drops, most }), ...(boss.within && { from: reaches(s, boss, x, warns) }) });
	},
	sweep(s, boss, { warns, deep, speed, back, down, returns, long, harms }, to) {
		const { fight } = s, right = to.x < fight.width / 2 !== !!back, at = boss.roost ? lane(s, boss, to.y, deep) : down === undefined ? to.y : fight.top + down;
		if (at === null) return;
		boss.marks.push({ do: 'sweep', x: right ? fight.width : 0, y: clamp(at, fight.top + deep / 2, fight.bottom - deep / 2), deep, speed: right ? -speed : speed, left: warns, of: warns, ...(returns && { returns }), ...(long && { long }), ...(harms && { harms, hit: [] }) });
	},
	lean(s, boss, part) {
		const { x, y } = lean(s, boss, part);
		Object.assign(boss, { x });
		say(s, { type: 'chime', x, y });
	},
	pour(s, boss, part) { pour(s, boss, part); },
	brakes(s, boss, part) { brake(s, boss, part); },
	swerves(s, boss, part) { swerve(s, boss, part); },
	crowds(s, boss, part) { crowds(s, boss, part); },
	boards(s, boss, part) { boards(s, boss, part); },
	fire(s, boss, { warns, burns }) {
		boss.marks.push({ do: 'fire', x: boss.x, y: boss.y, burns, left: warns, of: warns });
		say(s, { type: 'smolder', x: boss.x, y: boss.y });
	},
	surge(s, _, { warns }) {
		for (const t of s.fight.things) if (thing(s, t).wet && t.live === null) { t.live = warns; say(s, { type: 'splash', x: t.x, y: t.y, size: t.size }); }
	},
	shakes(s, _, { warns }) { const roof = roofOf(s.fight); if (roof) shake(s, roof, warns); },
	shorts(s, boss, { many }, to) {
		const { fight, run } = s, all = [{ x: to.x, y: to.y }];
		for (let i = 0; i < PATCH.tries && all.length < many; i++) {
			const at = { x: between(run, 24, fight.width - 24), y: between(run, fight.top + 10, fight.bottom - 8) };
			if (apart(at, boss) > PATCH.clear && Math.abs(at.x - to.x) < 170 && all.every((o) => apart(o, at) > PATCH.apart)) all.push(at);
		}
		for (const at of all) fight.sparks.push({ ...at, left: 2.6, hit: false, by: `${boss.kind}/shorts` });
	}
};
const begin = (s: Sim, boss: Boss, part: Attack, to: Spot) => (DO[part.do] as (s: Sim, boss: Boss, part: Attack, to: Spot) => void)(s, boss, part, to);

/** Whether she's done with it, for good. */
export const slain = (run: Run, place: string, kind: string): boolean => run.opened.includes(bossMark(place, kind));
