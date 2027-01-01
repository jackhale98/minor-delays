import { amount, fields, flag, list, maybe, more, number, parts, share, whole, word } from '../../content/shape.ts';
import { body } from '../boss.ts';
import type { FightContent, Room } from '../content.ts';
import { DASH, SPEED } from '../fight.ts';
import { CLIMBS, crowd } from '../growth.ts';
import { clamp, clock, hit, hurt, noise, say } from '../hits.ts';
import type { Always, Help } from '../parts.ts';
import { between, pick, random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';
import { gather, leave, type Side, stand, type Waiter } from '../waiting.ts';

/**
 * A boss in a train, on a platform with a track along each edge, and its room's boss has to be one that's `afoot`. The train has these `cars`, and
 * it's in one of them, counted from 0. There are `waiting` others about, who always know where it's coming. Nothing aims at them. What it does in
 * each of its stages is in `stages`, one turn after another, and each turn is made of these:
 *
 * - `comes`: it goes by and doesn't stop. A voice `says` which track, with the number in place of {track}, and `warns` seconds later it's here,
 *   going `pace` a second. What's streaming out of its doors has the floor as far as `reach` from that edge, which is past the middle, so nowhere's
 *   out of both. It can only be got at while the car it's in goes past. `lies` is how often what's said isn't so. The first lie goes by with its doors
 *   shut. Whoever's waiting starts for the right side `knows` seconds after it's said, and its light's on the rails `lamp` seconds before it gets to
 *   her. One that `follows` is on the other track from the one before.
 * - `stops`: it comes in with its doors shut and stands there, on the other track from the last. Nothing about it hurts. Its doors are at `doors`,
 *   back to front. A voice `says` which one opens, with its name out of `names` in place of {door}, and that door's sign comes on. It's so the first
 *   time and not the second, and after that it `lies` this often. Whoever's waiting lines up at the one that does open, `opens` seconds later, for
 *   `stands` seconds. It's right inside, and that's the only way to get at it. Luggage comes out of the other two, in one of the `ways`, and rolls
 *   across to the far edge and off it. Each piece has its way across marked for `warns` seconds first, and only once the door's open, or it would give
 *   away which that is. In the end one of `leaves` gets off by another door, if there are fewer than `most` about.
 * - `throws`: something's thrown off a train that's going by, onto the side that's safe. It lands where she is or `ahead` of her, or `on` this far
 *   along from her and in from that side's edge. Before its light's on the rails it waits, because it would give away which side that is.
 * - `boards`: some of it gets off one that's going by.
 *
 * Dead, the last one rolls in along the top with nothing in it and stays there. `over` is what the voice says then.
 */
export interface Expresses { do: 'expresses'; cars: string[]; in: number; reach: number; waiting: number; doors: number[]; names: string[]; over: string; ways: Case[][]; stages: Phase[]; sounds?: { stands?: string; goes?: string; rolls?: string; spills?: string } }
interface Phase { rest: number; dark?: number; /** How many cells it leaves her as this begins. */ drops?: number; says?: string; turns: Does[][] }
type Does =
	| { do: 'comes'; at: number; warns: number; knows: number; lamp: number; pace: number; says: string; lies?: number; follows?: boolean }
	| { do: 'stops'; at: number; says: string; lies: number; opens: number; stands: number; warns: number; leaves: string; most: number }
	| { do: 'throws'; at: number; warns: number; reach: number; ahead?: number; on?: number[] }
	| { do: 'boards'; at: number; kinds: string[]; most: number };
/** One piece of luggage: how long after the door's opened its way is marked, and which of the other two doors it comes out of, the nearer (0) or the farther (1). It goes right across, to a spot this far along from its own door (`own`) or from the open one (`to`), or else along the platform, past the open one, this `deep` in from the train's edge. */
interface Case { at: number; from: number; own?: number; to?: number; deep?: number }

type Spot = { x: number; y: number };
/** One that goes by: the side it's on and the side it was said to be on. `left` is the seconds until its front's in the room, and less than nothing is how long it's been. */
export interface Coming { side: Side; said: Side; left: number; of: number; knows: number; lamp: number; pace: number; shut: boolean; /** How long its light's been on the rails, once it is. */ lit?: number; /** Whether it's hit her already. It only does once. */ caught?: true; /** The growth it's hit already. */ swept: number[] }
/** One that stands there: which door opens and which one's sign is on, counted from the back. `been` is how long it's been in sight, and it `opens` and `shuts` that long after it was. `way` is which of the `ways` its luggage comes, and `done` how much of it has. */
export interface Standing { side: Side; door: number; said: number; been: number; opens: number; shuts: number; way: number; done: number; warns: number; leaves: string; most: number; says: string }
/** Luggage on its way across: where it starts, which way it goes in a second, how long until it does, and how far it's got. */
export interface Rolling { x: number; y: number; vx: number; vy: number; left: number; of: number; been: number; far: number; hit: number[] }
export interface Nonstop {
	trains: Coming[]; stands: Standing[]; cases: Rolling[]; crowd: Waiter[] | null;
	/** What it's doing, which stage that's in and which turn, how far on it is, and how long until the next. */
	is: 'asleep' | 'wakes' | 'rests' | 'turn' | 'gone'; stage: number; turn: number; since: number; done: number; left: number;
	/** The side the last one was on, how many running have been on it, how often what's said hasn't been so, the last door and how many times it's stood there. */
	last: Side; same: number; lied: number; door: number; stops: number;
	/** Its growth, whether there's any getting at it now, and from where to where along the room it is then. */
	id: number | null; there: boolean; on: [number, number];
}
export type Doing = Always<Expresses, Nonstop>;


const turn = list(parts<Does>({
	comes: { at: amount, warns: more, knows: amount, lamp: more, pace: more, says: word, lies: maybe(share), follows: maybe(flag) },
	stops: { at: amount, says: word, lies: share, opens: more, stands: more, warns: more, leaves: word, most: whole },
	throws: { at: amount, warns: more, reach: more, ahead: maybe(amount), on: maybe(list(number, 2)) },
	boards: { at: amount, kinds: list(word, 1), most: whole }
})(), 1);
export const shape = {
	cars: list(word, 1), in: amount, reach: more, waiting: whole, doors: list(more, 3), names: list(word, 3), over: word,
	ways: list(list(fields<Case>({ at: amount, from: amount, own: maybe(number), to: maybe(number), deep: maybe(more) }), 1), 1),
	stages: list(fields<Phase>({ rest: amount, dark: maybe(share), drops: maybe(whole), says: maybe(word), turns: list(turn, 1) }), 1),
	sounds: maybe(fields<NonNullable<Expresses['sounds']>>({ stands: maybe(word), goes: maybe(word), rolls: maybe(word), spills: maybe(word) }))
};

/** The track along the top is 1, and the one along the bottom is 2. */
export const track = (side: Side): 1 | 2 => (side < 0 ? 1 : 2);
/** How long a car is, from one to the next, and how far its first door is from its back. */
export const CAR = { long: 460, pitch: 466, door: 90 };
/** How far behind the last car it still reaches, and how far it is over the edge to the middle of it, on each side. */
const TRAILS = 24, OVER = { top: 22, bottom: 30 };
/** This near to her, in seconds, a dash is the only way out from under it, and it costs her whatever she's loaded. */
const CLOSE = 0.75;
/** What it does to growth on the side it's on, and how hard it shoves it along. */
const SWEEPS = { damage: 6, pushes: 220 };
/** How much of a car has to be in the room before it can be got at. */
const SHOWS = 12;
/** How long it takes to come in and stand, when the voice says which door, how far off it starts, how long after its doors shut it goes, and how long until it's out of sight. */
export const STANDS = { comes: 1.5, says: 1.2, far: 560, waits: 0.3, goes: 1.7 };
/** How far each side of the middle of an open door it can be hit. */
const OPEN = 4;
/** How long before its doors shut the last of it gets off, and how long until it's out. */
const LAST = 0.9;
/** How wide luggage is, each side of its middle, how fast it rolls, how far in from the edge it starts, and what it does to growth. */
export const CASE = { wide: 10, pace: 210, in: 4, damage: 4, pushes: 200 };
/** How long after it's dead it says so, when whoever's waiting gives up, when it starts to come in, how long that takes, and how long it's stood there when that's that. */
const ENDS = { says: 1.6, goes: 2.8, comes: 2, takes: 4.2, stands: 1 };
/** The one that goes by as it wakes, with its doors shut. By the time it's up that's gone. */
const FIRST = { knows: 0.5, lamp: 1.4, pace: 560 };
/** How long before the first turn, and between two stages. */
const BEGINS = 0.9, BETWEEN = 1.6;
/** How long until the last of whoever's waiting has noticed. */
const NOTICED = 0.3;

const orders = (part: Expresses): Does[] => part.stages.flatMap((s) => s.turns.flat());
export const wrong = (c: FightContent, part: Expresses, r: Room | null): string[] => {
	if (!r) return ['a train with something in it needs a platform, and not a stretch of line.'];
	const walks = part.reach / (SPEED.walk * SPEED.deep);
	return [
		...orders(part).flatMap((d) => (d.do === 'boards' ? d.kinds : d.do === 'stops' ? [d.leaves] : [])).filter((id) => !c.enemies[id]).map((id) => `"${id}" gets off its train, and there's no content/enemies/${id}.json.`),
		...orders(part).flatMap((d) => (d.do === 'comes' && (d.lamp >= d.warns || d.lamp < 0.35 + (d.lies ? DASH.lasts : walks)) ? [`the light of one that ${d.lies ? 'lies has to be on the rails long enough to dash' : "doesn't lie has to be on the rails long enough to walk"} clear of it, and not before it's said to be coming.`] : [])),
		...(part.names.length === part.doors.length && part.doors.length === 3 ? [] : ['its train needs three doors, and a name for each.']),
		...(part.ways.flat().some((w) => w.from > 1 || +(w.own !== undefined) + +(w.to !== undefined) + +(w.deep !== undefined) !== 1) ? ['luggage comes "from" 0 or 1, and heads for a spot along from its "own" door, or from the open one ("to"), or goes along the platform this "deep" in.'] : []),
		...(part.reach * 2 > r.bottom - r.top ? [] : ['it has to reach past the middle of the floor.'])
	];
};

/** Where its front and its back end are along the room, and the car that matters. It's always on its way right. */
export function along({ left, pace }: Pick<Coming, 'left' | 'pace'>, { cars, in: at }: Pick<Expresses, 'cars' | 'in'>): { front: number; back: number; car: [number, number] } {
	const front = -left * pace, to = front - at * CAR.pitch;
	return { front, back: front - cars.length * CAR.pitch, car: [to - CAR.long, to] };
}
/** Where the front of one that stands there is, which puts the doors of the car that matters where the room has them. */
export function frontOf({ been, shuts }: Pick<Standing, 'been' | 'shuts'>, { in: at, doors }: Pick<Expresses, 'in' | 'doors'>): number {
	const out = Math.max(0, been - shuts - STANDS.waits);
	return doors[0]! + CAR.long - CAR.door + at * CAR.pitch - Math.max(0, 1 - been / STANDS.comes) ** 2 * (CAR.long + STANDS.far) + out ** 2 * 620;
}
/** How far its door's open, out of 1. */
export const openness = ({ been, opens, shuts }: Pick<Standing, 'been' | 'opens' | 'shuts'>): number => clamp(Math.min(been - opens, shuts - been) * 5 + (been < opens ? 0 : 0.2), 0, 1);
export const isOpen = ({ been, opens, shuts }: Pick<Standing, 'been' | 'opens' | 'shuts'>): boolean => been >= opens && been < shuts;
/** How deep the half is that's covered, from whichever edge it's on. */
export const covered = ({ top, bottom }: { top: number; bottom: number }, side: Side, reach: number): [number, number] => (side < 0 ? [top, top + reach] : [bottom - reach, bottom + 4]);
const edgeOf = ({ top, bottom }: { top: number; bottom: number }, side: Side): number => (side < 0 ? top : bottom);
/** Whether there's still one to come, or the car that matters hasn't gone by yet, or one's still standing there. What's behind that can still be going past when the next is announced. */
const busy = (width: number, part: Expresses, now: Nonstop): boolean => now.trains.some((t) => along(t, part).car[0] < width) || now.stands.some((t) => t.been < t.shuts + STANDS.waits);

export const begins = (_: Expresses, lit: boolean): Nonstop => ({ trains: [], stands: [], cases: [], crowd: lit ? [] : null, is: lit ? 'gone' : 'asleep', stage: 0, turn: -1, since: 0, done: 0, left: 0, last: 1, same: 0, lied: 0, door: -1, stops: 0, id: null, there: false, on: [0, 0] });

/** The voice says which track. */
function announce(s: Sim, now: Nonstop, { warns, knows, lamp, pace, lies = 0, follows, says }: Extract<Does, { do: 'comes' }>): void {
	const before = follows ? now.trains.at(-1) : undefined, other = random(s.run) < 0.5 !== now.last > 0, wrong = random(s.run) < lies;
	const side = (before ? -before.side : now.same > 1 || other ? -now.last : now.last) as Side, taught = !!lies && !now.lied && !now.trains.some((t) => t.side !== t.said && t.left > 0), lie = before ? before.side !== before.said : taught || wrong;
	// The first time it isn't true, nothing comes of it.
	now.trains.push({ side, said: (lie ? -side : side) as Side, left: warns, of: warns, knows, lamp, pace, shut: taught, swept: [] });
	Object.assign(now, { last: side, same: side === now.last ? now.same + 1 : 1 });
	voice(s, says.replace('{track}', `${track((lie ? -side : side) as Side)}`));
}
const voice = (s: Sim, says: string): void => { const { player: p, boss } = s.fight; say(s, { type: 'voice', says, x: boss?.x ?? p.x, y: boss?.y ?? p.y }); };
/** One's coming in to stand on the other track, and it isn't the same door as last time. */
function standsAt(s: Sim, { part, now }: Doing, { says, lies, opens, stands, warns, leaves, most }: Extract<Does, { do: 'stops' }>): void {
	const all = part.doors.map((_, i) => i), door = Number(pick(s.run, all.map((i): [string, number] => [`${i}`, i === now.door ? 0 : 1]))), lie = now.stops === 1 || (now.stops > 1 && random(s.run) < lies), side = -now.last as Side;
	const said = lie ? Number(pick(s.run, all.map((i): [string, number] => [`${i}`, i === door ? 0 : 1]))) : door;
	now.stands.push({ side, door, said, been: 0, opens: STANDS.says + opens, shuts: STANDS.says + opens + stands, way: now.stops % part.ways.length, done: 0, warns, leaves, most, says: says.replace('{door}', part.names[said]!) });
	Object.assign(now, { last: side, same: 1, door, stops: now.stops + 1 });
}
/** The other two doors, the nearer to the one that's open first. In the middle they're as near as each other, and it takes turns. */
const others = ({ doors }: Expresses, { door, way, opens }: Standing): number[] => doors.map((_, i) => i).filter((i) => i !== door).sort((a, b) => Math.abs(doors[a]! - doors[door]!) - Math.abs(doors[b]! - doors[door]!) || (way % 2 ? b - a : a - b) * Math.sign(opens));

/** Which train something would be thrown off now, if it takes this long to land. */
const thrower = (width: number, part: Expresses, { trains }: Nonstop, warns: number): Coming | undefined => trains.find((t) => along(t, part).back + warns * t.pace < width) ?? trains[0];
/** Whether that has to wait. */
const holds = ({ fight }: Sim, { part, now }: Doing, { warns }: { warns: number }): boolean => { const t = thrower(fight.width, part, now, warns); return !!t && t.lit === undefined; };
/** It lands on the half the train hasn't got covered. */
function throws({ fight }: Sim, { part, now }: Doing, { warns, reach, ahead = 0, on }: Extract<Does, { do: 'throws' }>): void {
	const { player: p, top, bottom, width, bait } = fight, side = thrower(width, part, now, warns)?.side ?? now.last, to = bait ?? p;
	const lead = p.still > 0 || bait ? 0 : ahead * SPEED.walk, x = on ? p.x + on[0]! : to.x + p.dx * lead, y = on ? (side < 0 ? bottom - on[1]! : top + on[1]!) : to.y + p.dy * lead * SPEED.deep;
	fight.boss!.marks.push({ do: 'strike', x: clamp(on && (x < WALL || x > width - WALL) ? p.x - on[0]! : x, WALL, width - WALL), y: side < 0 ? clamp(y, top + part.reach + 4, bottom) : clamp(y, top + 4, bottom - part.reach - 4), reach, left: warns, of: warns, by: 'throws' });
}
const about = (s: Sim, { id }: Nonstop): number => crowd(s, [...s.fight.growth.filter((e) => e.id !== id), ...s.fight.coming]);
const climbs = ({ fight, content }: Sim, kind: string, x: number, side: Side, left: number): void => void fight.coming.push({ kind, x: clamp(x, WALL + 8, fight.width - WALL - 8), y: side < 0 ? fight.top + 8 : fight.bottom - 4, left, ...((content.enemies[kind]!.comes ?? 1) > 1 && { more: content.enemies[kind]!.comes! - 1 }) });
/** Some of it's got off one that's going by, on the side it went by, a little way from her. */
function boards(s: Sim, now: Nonstop, { kinds, most }: Extract<Does, { do: 'boards' }>): void {
	const { player: p, width } = s.fight, side = now.trains[0]?.side ?? now.last;
	if (about(s, now) > most) return;
	const from = p.x > width / 2 ? between(s.run, 40, width / 2 - 20) : between(s.run, width / 2 + 10, width - 60);
	kinds.forEach((kind, i) => climbs(s, kind, from + i * 34, side, 0.3 + CLIMBS + i * 0.35));
}
/** What hasn't got as far as its light yet isn't coming after all, and one that's standing there shuts its doors. */
function calls(now: Nonstop): void {
	now.trains = now.trains.filter((t) => t.lit !== undefined);
	for (const t of now.stands) if (t.been < t.shuts) Object.assign(t, { shuts: t.been, opens: Math.min(t.opens, t.been) });
	now.cases = now.cases.filter((c) => c.left <= 0);
}
/** If she's already standing there wound up when there's something to shoot at, that goes off now. */
function looses({ fight: { player: p } }: Sim): void { if (p.still > 0 && p.charge > 0 && p.dashing <= 0) Object.assign(p, { still: 0, moved: 1 }); }

export function step(s: Sim, here: Doing, moment: number): void {
	const { part, now } = here, { fight } = s, { boss } = fight, e = body(fight), dt = clock(fight, moment);
	// It's been beaten, and everybody's been let on something that does stop.
	if (now.is === 'asleep' && !boss) Object.assign(now, { is: 'gone', crowd: [] });
	now.crowd ??= gather(s, part.waiting);
	now.there = false;
	if (now.is === 'gone' && boss?.gone === undefined) { now.crowd = leave(now.crowd, dt); return; }
	if (now.is === 'asleep' && boss && boss.wakes !== null) { const left = passing(fight.width, part, boss.wakes); Object.assign(now, { is: 'wakes', last: -1, same: 1 }); now.trains.push({ side: -1, said: -1, left, of: left, knows: FIRST.knows, lamp: FIRST.lamp, pace: FIRST.pace, shut: true, swept: [] }); }
	if (now.is === 'wakes' && e) Object.assign(now, { is: 'rests', left: BEGINS, id: e.id });
	if (now.is === 'wakes') for (const t of now.trains) t.left = passing(fight.width, part, boss?.wakes ?? 0) + dt;
	for (const t of now.trains) goesBy(s, here, t, e, dt);
	for (const t of now.stands) stays(s, here, t, e, dt);
	for (const c of now.cases) slides(s, c, dt);
	now.trains = now.trains.filter((t) => along(t, part).back < fight.width + 80);
	now.stands = now.stands.filter((t) => t.been < t.shuts + STANDS.waits + STANDS.goes);
	now.cases = now.cases.filter((c) => c.been * CASE.pace < c.far);
	if (e && boss?.id === e.id) {
		// Nowhere near anything.
		if (!now.there) Object.assign(e, { x: -2000, y: fight.top, vx: 0, vy: 0 });
		if (!fight.over) turns(s, here, e, dt);
	} else if (now.id !== null) return coasts(s, here, dt);
	waits(s, here, dt);
}
/** How long until the first one's in the room, if it's to be through it by the time the boss is up. */
const passing = (width: number, { cars }: Expresses, wakes: number): number => wakes - (width + cars.length * CAR.pitch + 80) / FIRST.pace;
/** Everybody who's waiting. Once the car that matters has gone by one of them, it's got its mind on the next. */
function waits(s: Sim, { part, now }: Doing, dt: number): void {
	const groups = new Map<Coming | null, Waiter[]>(), there = now.stands.find((t) => t.been < t.shuts);
	if (there) return stand(s, now.crowd!, there.been > STANDS.says ? { side: there.side, known: there.been - STANDS.says, front: frontOf(there, part), doors: [part.doors[there.door]!] } : null, dt);
	for (const w of now.crowd!) { const t = now.trains.find((t) => along(t, part).car[0] < w.x) ?? null; groups.set(t, [...groups.get(t) ?? [], w]); }
	for (const [t, all] of groups) stand(s, all, t && { side: t.side, known: t.of - t.left - t.knows, front: along(t, part).front }, dt);
}
/** One that doesn't stop, a moment on. */
function goesBy(s: Sim, { part, now }: Doing, t: Coming, e: Growth | undefined, dt: number): void {
	const { fight, run } = s, { player: p, width } = fight, { side } = t, before = t.left, edge = edgeOf(fight, side), here = before - dt + p.x / t.pace, by = `${fight.boss!.kind}/comes`;
	t.left -= dt;
	if (t.lit !== undefined) t.lit += dt; else if (here <= t.lamp) { t.lit = 0; say(s, { type: 'nears', way: 1, x: p.x, y: p.y }); }
	if (before > 0 && t.left <= 0) { if (side !== t.said) now.lied++; say(s, { type: 'passes', way: 1, x: p.x, y: p.y }); }
	const { front, back, car: [from, to] } = along(t, part), [high, low] = covered(fight, side, part.reach);
	if (t.shut || fight.boss!.gone !== undefined) return;
	if (p.x > back - TRAILS && p.y > high - 1 && p.y < low) {
		// She's off the floor for the length of a dash, and there's no holding on to anything.
		if (p.dashing > 0 && here < CLOSE && (p.charge > 0 || p.trail.length)) { if (p.charge > 0.3 || p.trail.length > 2) noise(s, part.sounds?.spills, p); Object.assign(p, { charge: 0, trail: [] }); }
		const had = run.log.hurtBy[by] ?? 0;
		if (p.x < front && !t.caught) hurt(s, { x: p.x - 6, y: edge + side * 30 }, by);
		if ((run.log.hurtBy[by] ?? 0) > had) t.caught = true;
	}
	for (const o of [...fight.growth]) if (o.id !== now.id && !t.swept.includes(o.id) && o.x < front && o.x > back && o.y > high - 1 && o.y < low) { t.swept.push(o.id); hit(s, o, SWEEPS.damage, { place: true, pushX: SWEEPS.pushes }); }
	if (e && to >= SHOWS && from <= width - SHOWS) puts(s, now, e, clamp(p.x, Math.max(from, 0) + 10, Math.min(to, width) - 10), side, [from, to]);
}
/** It can be got at there, this moment. */
function puts({ fight }: Sim, now: Nonstop, e: Growth, x: number, side: Side, on: [number, number]): void {
	Object.assign(now, { there: true, on });
	Object.assign(e, { x, y: side < 0 ? fight.top - OVER.top : fight.bottom + OVER.bottom, vx: 0, vy: 0 });
	Object.assign(fight.boss!, { x: e.x, y: e.y });
}
/** One that stands there, a moment on. */
function stays(s: Sim, { part, now }: Doing, t: Standing, e: Growth | undefined, dt: number): void {
	const { fight, run } = s, { top, bottom, width, boss } = fight, was = t.been, edge = edgeOf(fight, t.side), x = part.doors[t.door]!, at = (when: number) => was < when && t.been >= when;
	t.been += dt;
	if (!was) noise(s, part.sounds?.stands, { x: fight.player.x, y: edge });
	if (at(t.shuts + STANDS.waits)) noise(s, part.sounds?.goes, { x: fight.player.x, y: edge });
	if (boss?.gone !== undefined || was >= t.shuts) return;
	if (at(STANDS.says)) voice(s, t.says);
	if (at(t.opens)) { say(s, { type: 'opens', x, y: edge }); looses(s); }
	if (at(t.shuts)) return say(s, { type: 'shuts', x, y: edge });
	if (!isOpen(t)) return;
	if (e) puts(s, now, e, x, t.side, [x - OPEN, x + OPEN]);
	const [near, far] = others(part, t), all = part.ways[t.way]!, deep = bottom - top;
	for (; all[t.done] && t.been >= t.opens + all[t.done]!.at; t.done++) {
		const { from, own, to = 0, deep: level } = all[t.done]!, door = part.doors[(from ? far : near)!]!, goes = own === undefined ? x + to - door : own, down = level ? 0 : deep, d = Math.hypot(goes, down), vx = goes / d, vy = -t.side * down / d;
		// Some of it goes along the platform, and the rest goes over the far edge of it.
		now.cases.push({ x: door, y: edge - t.side * (level ?? CASE.in), vx, vy, left: t.warns, of: t.warns, been: 0, far: level ? (vx > 0 ? width - door : door) + 20 : d, hit: [] });
	}
	if (at(t.shuts - LAST) && about(s, now) < t.most) climbs(s, t.leaves, part.doors[random(run) < 0.5 ? near! : far!]!, t.side, CLIMBS);
}
/** Where a piece of luggage is now. */
export const caseAt = ({ x, y, vx, vy, been }: Rolling): Spot => ({ x: x + vx * been * CASE.pace, y: y + vy * been * CASE.pace });
function slides(s: Sim, c: Rolling, dt: number): void {
	const { fight } = s, p = fight.player, was = c.left;
	c.left -= dt;
	if (c.left > 0 || fight.boss?.gone !== undefined) return;
	if (was > 0) noise(s, its(s)?.sounds?.rolls, c);
	c.been += dt;
	const at = caseAt(c);
	if (Math.hypot(p.x - at.x, p.y - at.y) < CASE.wide) hurt(s, { x: at.x - c.vx * 4, y: at.y - c.vy * 4 }, `${fight.boss!.kind}/rolls`);
	for (const o of [...fight.growth]) if (o.id !== fight.boss!.id && !c.hit.includes(o.id) && Math.hypot(o.x - at.x, o.y - at.y) < CASE.wide + 4) { c.hit.push(o.id); hit(s, o, CASE.damage, { place: true, pushX: c.vx * CASE.pushes, pushY: c.vy * CASE.pushes }); }
}
const its = ({ fight }: Sim): Expresses | undefined => (fight.does.find((h) => h.part.do === 'expresses') as Doing | undefined)?.part;
/** How many seconds until a piece of luggage gets to a spot, or Infinity if it doesn't, or has been. */
function reached(c: Rolling, at: Spot, spare = 1): number {
	const on = (at.x - c.x) * c.vx + (at.y - c.y) * c.vy, off = Math.abs((at.x - c.x) * c.vy - (at.y - c.y) * c.vx), gone = c.been * CASE.pace;
	return off > CASE.wide + spare || on < gone - CASE.wide || on > c.far + CASE.wide ? Infinity : Math.max(0, c.left) + Math.max(0, on - CASE.wide - gone) / CASE.pace;
}

/** What it does, one turn after another. */
function turns(s: Sim, here: Doing, e: Growth, dt: number): void {
	const { part, now } = here, { fight, run, content } = s, { behavior: b } = content.enemies[e.kind]!, next = b.do === 'boss' ? b.stages.findLastIndex(({ from }) => e.health <= e.full * from) : 0;
	if (next > now.stage) return drinks(s, here, next);
	const { rest, turns: all } = part.stages[now.stage]!;
	if (now.is !== 'turn') {
		if ((now.left -= dt) > 0 || busy(fight.width, part, now)) return;
		Object.assign(now, { is: 'turn', turn: Number(pick(run, all.map((_, i): [string, number] => [`${i}`, i === now.turn && all.length > 1 ? 0 : 1]))), since: 0, done: 0 });
	}
	const does = all[now.turn]!;
	now.since += dt;
	for (let d = does[now.done]; d && d.at <= now.since && !(d.do === 'throws' && holds(s, here, d)); d = does[now.done]) {
		now.done++;
		if (d.do === 'comes') announce(s, now, d); else if (d.do === 'stops') standsAt(s, here, d); else if (d.do === 'boards') boards(s, now, d); else throws(s, here, d);
	}
	// It isn't over until everything it started has landed.
	if (now.done < does.length || now.since < Math.max(...does.map((d) => d.at + ('warns' in d && d.do !== 'stops' ? d.warns : 0))) || busy(fight.width, part, now) || now.cases.length || fight.boss!.marks.some((m) => m.left > 0)) return;
	Object.assign(now, { is: 'rests', left: rest });
}
/** On to its next stage. */
function drinks(s: Sim, { part, now }: Doing, stage: number): void {
	const { fight } = s, boss = fight.boss!, { dark, drops = 0, says } = part.stages[stage]!;
	Object.assign(now, { stage, is: 'rests', left: BETWEEN, turn: -1 });
	Object.assign(boss, { stage, marks: [] });
	calls(now);
	fight.pause = 0.15;
	if (dark !== undefined) fight.dark = Math.max(fight.dark, dark);
	for (let i = 0; i < drops; i++) fight.hearts.push({ x: clamp(boss.x + (i - (drops - 1) / 2) * 16, WALL, fight.width - WALL), y: clamp(boss.y + 26, fight.top, fight.bottom), left: 14 });
	say(s, { type: 'drink', x: boss.x, y: boss.y });
	if (says) voice(s, says);
}
/** Dead. What's on its way through goes on through with nothing in it, and then the last one comes in along the top, slows down and stops. */
function coasts(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, boss = fight.boss;
	if (!boss) return;
	const was = boss.gone ?? 0, x = fight.width / 2, at = (t: number) => was < t && boss.gone! >= t;
	if (boss.gone === undefined) {
		for (const e of fight.growth) say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y });
		Object.assign(fight, { growth: [], spits: [], coming: [], wires: [], sparks: [] });
		Object.assign(now, { is: 'gone', cases: [] });
		fight.player.safe = 99;
		fight.pause = 0.3;
		say(s, { type: 'gives', x: boss.x, y: boss.y });
		calls(now);
	}
	// It waits until the last one's out of the way.
	boss.gone = Math.max(0.001, now.trains.length || now.stands.length ? Math.min(was + dt, ENDS.says - 0.1) : was + dt);
	if (at(ENDS.says)) voice(s, part.over);
	if (at(ENDS.comes + ENDS.takes)) say(s, { type: 'chime', x, y: fight.top });
	if (boss.gone > ENDS.goes) now.crowd = leave(now.crowd!, dt); else waits(s, { part, now }, dt);
}
/** Whether the last one's in. */
export const settled = ({ fight }: Sim, { now }: Doing): boolean => now.is === 'gone' && (fight.boss?.gone ?? Infinity) > ENDS.comes + ENDS.takes + ENDS.stands;
/** How far the last one still has to come, out of 1. */
export const rolls = (gone: number | undefined): number => (1 - clamp(((gone ?? Infinity) - ENDS.comes) / ENDS.takes, 0, 1)) ** 2;

/** Whether it can't be got at, because it isn't there. */
export const closes = ({ now }: Doing, e: Growth): boolean => now.id === e.id && !now.there;
/** It fills its whole car, and a whole doorway. */
export const spans = ({ now }: Doing, e: Growth): [number, number] | null => (now.id === e.id ? now.on : null);
/** What streams out of it has its half of the floor as it goes by. */
export function lies({ fight }: Sim, { part, now }: Doing, e: Growth): [number, number, number, number] | null {
	const t = now.id === e.id && now.there ? now.trains.find((t) => !t.shut && Math.sign(e.y - fight.top) === t.side && along(t, part).car[1] > 0) : undefined;
	if (!t) return null;
	const [high, low] = covered(fight, t.side, part.reach);
	return [now.on[0], high, now.on[1], Math.min(low, fight.bottom)];
}
/** With a train standing there and its door still shut, she holds on to what she's wound up until it opens. */
export const hushed = ({ now }: Doing, { growth }: { growth: Growth[] }): boolean => !now.there && now.stands.some((t) => t.been < t.opens) && !growth.some((e) => e.id !== now.id && e.health > 0);

/** The half it's coming on once its light's on the rails, until it's gone by, and the way of every piece of luggage. */
export const soon = (s: Sim, { part, now }: Doing, at: Spot): number => (s.fight.boss?.gone !== undefined ? Infinity : Math.min(Infinity, ...now.cases.map((c) => reached(c, at)), ...now.trains.map((t) => (t.lit === undefined ? Infinity : sweeps(s, part, t, t.side, at)))));
/** Until there's a light, somebody who doesn't look at the others has it on the side it's said to be. */
export const seems = (s: Sim, here: Doing, at: Spot): number => Math.min(soon(s, here, at), ...here.now.trains.map((t) => (t.lit === undefined ? sweeps(s, here.part, t, t.said, at) : Infinity)));
function sweeps({ fight }: Sim, part: Expresses, t: Coming, side: Side, { x, y }: Spot): number {
	const [high, low] = covered(fight, side, part.reach);
	return t.shut || y < high - 2 || y > low + 1 || along(t, part).back - TRAILS > x ? Infinity : t.left + Math.max(0, x / t.pace);
}
/** Across from where they've all gone to wait, or right at the door they're standing by. */
export function helps({ fight }: Sim, { part, now }: Doing): Help[] {
	const { player: p, top, bottom, width } = fight, { reach } = part;
	return [
		...now.stands.flatMap((t) => (t.been > STANDS.says + NOTICED + 0.25 && t.been < t.shuts ? [{ x: part.doors[t.door]!, y: t.side < 0 ? top + 30 : bottom - 26, left: t.shuts - t.been, close: 12, wide: 24 }] : [])),
		...now.trains.flatMap((t) => { const [high, low] = covered(fight, t.side, reach), left = t.left + Math.max(0, p.x / t.pace); return t.shut || t.of - t.left < t.knows + NOTICED + 0.25 || p.y < high - 2 || p.y > low + 2 || along(t, part).back - TRAILS > p.x ? [] : [{ x: clamp(p.x, WALL + 6, width - WALL - 6), y: t.side < 0 ? Math.min(low + 7, bottom) : Math.max(high - 7, top), left: Math.max(0.1, left), close: 4 }]; })
	].sort((a, b) => a.left - b.left);
}
