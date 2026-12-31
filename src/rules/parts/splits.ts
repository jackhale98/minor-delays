import { fields, list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { aloft } from '../habits.ts';
import { clamp, hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { place, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/** One gate: where its post is, and how far along the room its arm comes to when it's down. */
export interface Arm { x: number; y: number; to: number }
/**
 * Gates at a crossing, for a train that never comes. A bell rings for `warns` seconds, the arms come down along the room and they're down for
 * `shut` seconds, and up for `open`. The first bell's `first` seconds after she comes in. Nobody walks through one and shots go over. She can
 * duck under with a dash. Growth waits at one like traffic, across from her. It gets set to go for the last `sets` seconds, and when the arms
 * go up it's straight over at this `pace`. Any that runs into a nest hurts it by `rams`. An arm never comes down on her, and growth that's
 * under one is knocked silly for `stuns` seconds, as it is when it hits something. `thing` is what's in the way while an arm's down.
 */
export interface Splits { do: 'splits'; thing: string; /** What each arm turns on. */ post: string; arms: Arm[]; /** What she's told the first time they come down. */ hint?: string; first: number; open: number; warns: number; shut: number; sets: number; pace: number; rams: number; stuns: number; sounds?: Noises }
/** Seconds until the bell, or the arms, or until they're up again, whichever's next, and what's in the way while they're down. Then who's set to go or on the way over, and which way that is. */
export interface Gates { is: 'up' | 'ringing' | 'down'; left: number; ids: number[]; off: { id: number; way: 1 | -1 }[] }
export type Doing = Always<Splits, Gates>;

export const shape = { thing: word, post: word, arms: list(fields<Arm>({ x: number, y: number, to: number }), 1), hint: maybe(word), first: more, open: more, warns: more, shut: more, sets: more, pace: more, rams: more, stuns: more, sounds };

/** How deep an arm is on the floor, to each side of its middle, and how much room she needs to be clear of it. */
const DEEP = 4, HER = 4;
/** The least there has to be between one arm and whatever's next, for growth and for her. */
const GAP = 40;
/** For this long before they're down, whoever's under one is moved out from under it. */
const NUDGES = 0.4;
/** How far from an arm growth stops, how fast it goes along it to keep up with her, and how near counts as across from her. */
const STOPS = 9, SIDLES = 85, ACROSS = 5;
/** How long whoever's thrown goes on for. */
const FLIES = 0.4;

const box = ({ x, y, to }: Arm): Box => [Math.min(x, to), y - DEEP, Math.max(x, to), y + DEEP];
export function wrong(c: FightContent, { thing, arms, sets, shut }: Splits, r: Room | null): string[] {
	if (!r) return ['gates come down in a room, and not along a stretch of line.'];
	const kind = c.things[thing], y = arms[0]!.y;
	// What's across the room at that row, from left to right, and the gaps there are in it.
	const across = [...arms.map(box), ...r.things.flatMap((t) => ('box' in t && t.box && t.box[1]! <= y && t.box[3]! >= y ? [t.box as Box] : []))].sort((a, b) => a[0] - b[0]), gaps = [...across.map(([left], i) => left - Math.max(WALL, ...across.slice(0, i).map((b) => b[2]))), r.width - WALL - Math.max(...across.map((b) => b[2]))];
	return [
		...(kind?.solid && kind.over && !kind.stops?.includes('shots') ? [] : [`its gates are "${thing}", and that has to be solid, let a dash "over" and not stop shots.`]),
		...(arms.every((a) => { const [left, top, right, bottom] = box(a); return a.y === y && left < right && left >= 0 && right <= r.width && top > r.top + 20 && bottom < r.bottom - 20; }) ? [] : ['its gates have to come down across the floor, all in one row, with room on both sides of them.']),
		...(gaps.some((wide) => wide >= GAP) ? [] : ['its gates leave no way round.']),
		...(sets < shut ? [] : ['growth is set to go before its gates are down.']),
		...taken(r).filter(({ x, y }) => arms.some((a) => { const [left, top, right, bottom] = box(a); return x > left - 12 && x < right + 12 && y > top - 12 && y < bottom + 12; })).map(({ what }) => `${what} is in the way of its gates.`)
	];
}

/** Which side of the gates somewhere is on: -1 is the back of the room. */
export const side = ({ arms }: Splits, { y }: At): -1 | 1 => (y < arms[0]!.y ? -1 : 1);
/** Growth that's up and about, and walks. */
const walker = ({ content, ...s }: Sim, e: Growth): boolean => e.health > 0 && !e.asleep && !content.enemies[e.kind]!.rooted && !aloft({ content, ...s }, e);
/** Whether it's come up to a gate that's down, with her on the other side. */
const queues = (s: Sim, { part, now }: Doing, e: Growth): boolean => now.is === 'down' && walker(s, e) && side(part, e) !== side(part, s.fight.player) && part.arms.some((a) => { const [left, top, right, bottom] = box(a), off = s.content.enemies[e.kind]!.size + STOPS; return e.x > left && e.x < right && e.y > top - off && e.y < bottom + off; });
const setToGo = ({ part, now }: Doing): boolean => now.is === 'down' && now.left <= part.sets;

export const begins = ({ first }: Splits): Gates => ({ is: 'up', left: first, ids: [], off: [] });
/** The gates go up. */
const lift = ({ fight }: Sim, { now }: Doing): void => { fight.things = fight.things.filter((t) => !now.ids.includes(t.id)); now.ids = []; };
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player;
	if (rests(fight)) { if (now.is !== 'up') { lift(s, here); Object.assign(now, { is: 'up', left: part.open, off: [] }); } return; }
	if (now.is === 'ringing' && now.left < NUDGES) for (const a of part.arms) { const [left, top, right, bottom] = box(a); if (p.x > left - HER && p.x < right + HER && p.y > top - HER && p.y < bottom + HER) p.y += (p.y < a.y ? -1 : 1) * (DEEP + HER) / NUDGES * dt; }
	const set = setToGo(here);
	now.left -= dt;
	// Whoever's there now goes when it lifts, wherever she is by then.
	if (!set && setToGo(here)) (globalThis as any).T3 = ((globalThis as any).T3 ?? 0) + fight.growth.filter((e) => queues(s, here, e)).length;
	if (!set && setToGo(here)) now.off = fight.growth.filter((e) => queues(s, here, e)).map(({ id, y }) => ({ id, way: side(part, { x: 0, y }) }));
	if (now.is !== 'down') now.off = now.off.filter(({ id, way }) => {
		const e = fight.growth.find((o) => o.id === id && o.health > 0 && o.stun <= 0);
		if (!e) return false;
		const { size } = content.enemies[e.kind]!, nest = fight.growth.find((o) => o.health > 0 && content.enemies[o.kind]!.rooted && Math.hypot(o.x - e.x, o.y - e.y) < size + content.enemies[o.kind]!.size + 4);
		if (!nest) { if ((way > 0 ? e.y < fight.bottom - 4 : e.y > fight.top + 7) && (now.is === 'up' && now.left > part.open - FLIES)) return true; e.stun = Math.max(e.stun, part.stuns / 2); return false; }
		hit(s, nest, part.rams, { touch: 'strike', place: true });
		Object.assign(e, { vy: -way * 90, stun: Math.max(e.stun, part.stuns) });
		hit(s, e, part.rams / 2, { touch: 'strike', place: true });
		(globalThis as any).T2 = ((globalThis as any).T2 ?? 0) + 1;
		return false;
	});
	if (now.left > 0) return;
	const at = { x: p.x, y: part.arms[0]!.y };
	if (now.is === 'up') { Object.assign(now, { is: 'ringing', left: part.warns }); noise(s, part.sounds?.warns, at); }
	else if (now.is === 'ringing') {
		Object.assign(now, { is: 'down', left: part.shut, off: [] });
		for (const a of part.arms) {
			const b = box(a);
			for (const e of fight.growth) if (walker(s, e) && e.x > b[0] && e.x < b[2] && e.y > b[1] - HER && e.y < b[3] + HER) e.stun = Math.max(e.stun, part.stuns);
			place(s, part.thing, (a.x + a.to) / 2, a.y, undefined, null, b);
			now.ids.push(fight.things.at(-1)!.id);
		}
		noise(s, part.sounds?.comes, at);
		if (part.hint) say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: p.x, y: p.y });
	} else { lift(s, here); Object.assign(now, { is: 'up', left: part.open }); noise(s, part.sounds?.over, at); }
}
/** It waits, and keeps across from her until it's set. Then it's straight over. */
export function walks(s: Sim, here: Doing, e: Growth): [number, number] | null {
	const { part, now } = here, off = now.off.find(({ id }) => id === e.id), along = s.fight.player.x - e.x;
	if (off && now.is !== 'down') return [0, off.way * part.pace];
	if (off) return [0, 0];
	return queues(s, here, e) ? [setToGo(here) || Math.abs(along) < ACROSS ? 0 : Math.sign(along) * SIDLES, 0] : null;
}
export const leads = (e: Growth, { now }: Doing): boolean => now.off.some(({ id }) => id === e.id);

/** It never does her any harm. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far from the arm she stands, how near growth has to be before she'd duck under. */
const WAITS = 30, CLOSE = 90;
/** Under it once they're on her side, and across from a nest once they aren't, for them to be thrown into. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight, content } = s, p = fight.player;
	if (rests(fight) || now.is !== 'down') return [];
	const { y } = part.arms[0]!, on = side(part, p), left = Math.min(...part.arms.map((a) => box(a)[0])), right = Math.max(...part.arms.map((a) => box(a)[2])), far = (e: At) => Math.hypot(e.x - p.x, e.y - p.y);
	const crowd = (which: -1 | 1) => fight.growth.filter((e) => walker(s, e) && side(part, e) === which), after = crowd(on), over = crowd(-on as -1 | 1);
	const nests = (which: -1 | 1) => fight.growth.filter((e) => e.health > 0 && content.enemies[e.kind]!.rooted && side(part, e) === which && e.x > left && e.x < right).sort((a, b) => far(a) - far(b))[0], over2 = nests(-on as -1 | 1);
	const near = after.filter((e) => far(e) < CLOSE);
	if (near.length && after.length > over.length && now.left > 1.5 && p.x > left + 4 && p.x < right - 4) return Math.abs(p.y - y) < 34 ? [{ x: p.x, y: y - on * WAITS, left: now.left, dash: true }] : [];
	return over2 && !near.length ? [{ x: clamp(over2.x, left + 8, right - 8), y: y + on * WAITS, left: now.left, wide: 40 }] : [];
}
