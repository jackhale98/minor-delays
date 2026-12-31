import { amount, fields, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { lob } from '../fling.ts';
import { climbIn } from '../growth.ts';
import { aloft } from '../habits.ts';
import { clamp, frozen, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { place, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
type Place = Pick<Sim, 'content' | 'fight'>;
/** One gate: where its post is, and how far along the room its arm comes to when it's down. */
export interface Arm { x: number; y: number; to: number }
/**
 * Gates at a crossing, for a train that never comes. A bell rings for `warns` seconds, the arms come down along the room for `shut` seconds, and
 * then they're up for `open`. The first bell's `first` seconds after she comes in. While it rings, `many` more
 * growth comes running out at `from`. While they're down nobody walks through them, and she can duck under with a dash. The first `holds` of the
 * growth that gets to them waits there like traffic, across from her, too low down for her to shoot, and the rest looks for a way round. When they go up they toss whatever's waiting, over everything and `far` back the way it came, in `takes` seconds. A nest within `aims`
 * of there gets it on its head instead. That does `harm` to the nest, and `damage` to what was tossed wherever it comes down. An arm never comes
 * down on her. `thing` is what's in the way while an arm's down, and `post` is what it turns on.
 */
export interface Splits { do: 'splits'; thing: string; post: string; arms: Arm[]; /** What she's told the first time they toss anything. */ hint?: string; first: number; warns: number; shut: number; open: number; from?: { x: number; y: number; many: number }; holds: number; far: number; takes: number; aims: number; harm: number; damage: number; sounds?: Noises & { /** They're about to go up. */ lifts?: string } }
/** Seconds until the bell, or the arms, or until they're up again, whichever's next. Then what's in the way while they're down, who's waiting, in the order they got there, and how many are still to come running out. */
export interface Gates { is: 'up' | 'ringing' | 'down'; left: number; ids: number[]; line: number[]; more: number; next: number }
export type Doing = Always<Splits, Gates>;

export const shape = { thing: word, post: word, arms: list(fields<Arm>({ x: number, y: number, to: number }), 1), hint: maybe(word), first: more, warns: more, shut: more, open: more, from: maybe(fields<NonNullable<Splits['from']>>({ x: number, y: number, many: whole })), holds: whole, far: more, takes: more, aims: more, harm: amount, damage: amount, sounds: maybe(fields<NonNullable<Splits['sounds']>>({ warns: maybe(word), comes: maybe(word), lifts: maybe(word), over: maybe(word) })) };
/** It never does her any harm. */
export const spares = true;
export const soon = (): number => Infinity;
/** More come running out while the bell rings. */
export const waits = true;

/** How deep an arm is on the floor, to each side of its middle, and how much room she needs to be clear of it. */
const DEEP = 4, HER = 4;
/** The least there has to be past the end of the arms, for her and for growth, and in front of them and behind. */
const GAP = 40, ROOMY = 14;
/** For this long before they're down, whoever's under one is moved out from under it. */
const NUDGES = 0.4;
/** How far from an arm growth stops, how fast it goes along it to keep up with her, how near counts as across from her, and how far short of the end of it they stay. */
const STOPS = 9, SIDLES = 85, ACROSS = 5, SHORT = 10;
/** For this long before they go up they shake and their lamps all flash, so she can tell it's now. */
export const LIFTS = 1;
/** How long growth that an arm came down on is no use for. */
const BUMPED = 1.5;
/** How long there is between one that comes running out and the next, and how far over the usual crowd they can go. */
const APART = 0.3, OVER = 2;

/** The short end of an arm sticks out this far behind its post. */
export const TAIL = 19;

const box = ({ x, y, to }: Arm): Box => (x < to ? [x - TAIL, y - DEEP, to, y + DEEP] : [to, y - DEEP, x + TAIL, y + DEEP]);
/** What the arms shut off from left to right, with any that meet as one. */
export const shuts = ({ arms }: Splits): Box[] => arms.map(box).sort((a, b) => a[0] - b[0]).reduce<Box[]>((all, b) => { const last = all.at(-1); return last && Math.abs(b[0] - last[2]) < 1 ? [...all.slice(0, -1), [last[0], last[1], b[2], last[3]]] : [...all, b]; }, []);
/** What's shut off between there and the other side, if anything is, and how far to each side of it still counts. */
const behind = (part: Splits, x: number, more = 0): Box | undefined => shuts(part).find((b) => x > b[0] - more && x < b[2] + more);
/** The ways round and between them, from one side of the room to the other. */
const gaps = (part: Splits, width: number): number[] => { const all = shuts(part); return [...all.map(([left], i) => left - (all[i - 1]?.[2] ?? WALL)), width - WALL - all.at(-1)![2]]; };

export function wrong(c: FightContent, part: Splits, r: Room | null): string[] {
	if (!r) return ['gates come down in a room, and not along a stretch of line.'];
	const { thing, arms } = part, kind = c.things[thing], { y } = arms[0]!, all = arms.map(box), ways = gaps(part, r.width);
	return [
		...(kind?.solid && kind.over && !kind.stops?.includes('shots') ? [] : [`its gates are "${thing}", and that has to be solid, let a dash "over" and not stop shots.`]),
		...(c.things[part.post] ? [] : [`its gates turn on "${part.post}", and there's no content/things/${part.post}.json.`]),
		...(arms.every((a) => a.y === y) && all.every((b) => b[0] < b[2] && b[0] >= 0 && b[2] <= r.width) && ways.slice(1, -1).every((wide) => wide >= 0) && y - DEEP > r.top + ROOMY && y + DEEP < r.bottom - ROOMY ? [] : ['its gates have to come down across the floor in one row, with room on both sides of them.']),
		...(Math.max(...ways) < GAP ? ['its gates leave no way round.'] : []),
		...[...taken(r), ...r.things.flatMap((t) => ('thing' in t && t.thing && t.thing !== part.post && c.things[t.thing]?.solid ? [{ x: t.x, y: t.y, what: `a ${t.thing}` }] : []))].filter((t) => all.some((b) => t.x > b[0] - 12 && t.x < b[2] + 12 && t.y > b[1] - 12 && t.y < b[3] + 12)).map(({ what }) => `${what} is in the way of its gates.`)
	];
}

/** Which side of the gates somewhere is on: -1 is the back of the room. */
const side = ({ arms }: Splits, { y }: At): -1 | 1 => (y < arms[0]!.y ? -1 : 1);
const rooted = ({ content }: Pick<Sim, 'content'>, e: Growth): boolean => !!content.enemies[e.kind]!.rooted;
/** Growth that's up and about, and walks. */
const walker = (s: Place, e: Growth): boolean => e.health > 0 && !e.asleep && !e.flung && e.rides === undefined && !rooted(s, e) && !aloft(s, e);
/** Whether it's right up against a gate that she's on the other side of. */
function stopped(s: Place, part: Splits, e: Growth): boolean {
	return walker(s, e) && side(part, e) !== side(part, s.fight.player) && Math.abs(e.y - part.arms[0]!.y) < s.content.enemies[e.kind]!.size + STOPS + DEEP && !!behind(part, e.x);
}
/** Where one that's waiting comes down if the gates go up now: on a nest's head, or on its back in the street. */
export function lands(s: Place, part: Splits, e: At): At & { nest?: number } {
	const { fight } = s, y = part.arms[0]!.y + side(part, e) * part.far, [nest] = fight.growth.filter((o) => o.health > 0 && rooted(s, o) && !aloft(s, o) && side(part, o) === side(part, e) && Math.hypot(o.x - e.x, o.y - y) < part.aims).sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x));
	return nest ? { x: nest.x, y: nest.y, nest: nest.id } : { x: e.x, y: clamp(y, fight.top + 9, fight.bottom - 6) };
}

export const begins = ({ first }: Splits): Gates => ({ is: 'up', left: first, ids: [], line: [], more: 0, next: 0 });
/** She comes back to them up, however she left them, and the bell's due when it would have been, or in `first` seconds if that's later. */
export const back = ({ part, now: { is, left } }: Doing, away: number): Gates => ({ ...begins(part), left: Math.max(part.first, left + (is === 'up' ? 0 : part.open) + (is === 'ringing' ? part.shut : 0) - away) });
/** The gates go up. */
function lift({ fight }: Sim, { part, now }: Doing): void { fight.things = fight.things.filter((t) => !now.ids.includes(t.id)); Object.assign(now, { is: 'up', left: part.open, ids: [], line: [] }); }
/** They come down. */
function drop(s: Sim, { part, now }: Doing): void {
	const { fight } = s;
	Object.assign(now, { is: 'down', left: part.shut });
	// Two that meet are one thing to go round.
	for (const b of shuts(part)) {
		const x = (b[0] + b[2]) / 2, y = b[1] + DEEP;
		for (const e of fight.growth) if (walker(s, e) && e.x > b[0] && e.x < b[2] && Math.abs(e.y - y) < DEEP + HER) e.stun = Math.max(e.stun, BUMPED);
		place(s, part.thing, x, y, undefined, null, b);
		now.ids.push(fight.things.at(-1)!.id);
	}
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player, { y } = part.arms[0]!, at = { x: p.x, y };
	if (rests(fight)) { if (now.is !== 'up') lift(s, here); now.more = 0; return; }
	if (frozen(fight)) return;
	if (now.is === 'ringing' && now.left < NUDGES && behind(part, p.x, HER) && Math.abs(p.y - y) < DEEP + HER) p.y += (p.y < y ? -1 : 1) * (DEEP + HER) / NUDGES * dt;
	if (now.is === 'down') {
		const all = fight.growth.filter((e) => stopped(s, part, e)).map((e) => e.id);
		now.line = [...now.line.filter((id) => all.includes(id)), ...all.filter((id) => !now.line.includes(id))].slice(0, part.holds);
	}
	if (now.more > 0 && (now.next -= dt) <= 0) { climbIn(s, part.from!.x, part.from!.y, [], true, true, OVER); now.more--; now.next += APART; }
	if (now.is === 'down' && now.left > LIFTS && now.left - dt <= LIFTS) noise(s, part.sounds?.lifts, at);
	if ((now.left -= dt) > 0) return;
	if (now.is === 'up') { Object.assign(now, { is: 'ringing', left: part.warns, more: part.from?.many ?? 0, next: 0 }); noise(s, part.sounds?.warns, at); }
	else if (now.is === 'ringing') { drop(s, here); noise(s, part.sounds?.comes, at); }
	else {
		const line = fight.growth.filter((e) => now.line.includes(e.id));
		lift(s, here);
		noise(s, part.sounds?.over, at);
		for (const e of line) lob(s, e, lands(s, part, e), part.takes, part);
		if (line.length && part.hint) say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: p.x, y: p.y });
	}
}
/** They're right down behind the arm, so what she fires over it goes over them as well. */
export const ducks = (_: Sim, { now }: Doing, e: Growth): boolean => now.line.includes(e.id);
/** It keeps across from her while it waits, or as near to that as the arm goes. */
export function walks(s: Sim, { part, now }: Doing, e: Growth): [number, number] | null {
	const b = now.line.includes(e.id) && behind(part, e.x);
	if (!b) return null;
	const along = clamp(s.fight.player.x, b[0] + SHORT, b[2] - SHORT) - e.x;
	return [Math.abs(along) < ACROSS ? 0 : Math.sign(along) * SIDLES, 0];
}

/** How far from the arm she stands, how near growth has to be before she'd duck under, how far off she can be to do it, and the least time that's worth it for. */
const STANDS = 30, CLOSE = 90, DUCKS = 34, WORTH = 1.5;
/** Under the arm if they're on her side, and across from a nest once they aren't, for them to come down on. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight } = s, p = fight.player;
	if (rests(fight) || now.is !== 'down') return [];
	const { y } = part.arms[0]!, on = side(part, p), far = (e: At) => Math.hypot(e.x - p.x, e.y - p.y), who = fight.growth.filter((e) => walker(s, e)), mine = who.filter((e) => side(part, e) === on);
	if (mine.some((e) => far(e) < CLOSE)) return mine.length > who.length / 2 && now.left > WORTH && behind(part, p.x) && Math.abs(p.y - y) < DUCKS ? [{ x: p.x, y: y - on * STANDS, left: now.left, dash: true }] : [];
	const [nest] = fight.growth.filter((e) => e.health > 0 && rooted(s, e) && side(part, e) !== on && behind(part, e.x)).sort((a, b) => far(a) - far(b));
	return nest ? [{ x: nest.x, y: y + on * STANDS, left: now.left, wide: 16 }] : [];
}
