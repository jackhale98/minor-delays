import { fields, list, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { DASH, dashes, SPEED } from '../fight.ts';
import { comeAt } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, been, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';

/**
 * One long `table`, a wall from things/ that a dash goes over, with this many `places` along it. There's something plugged in at each, one of these `things` after another.
 * Growth that's across it from her has to come past one. If that's on, it stays there and feeds till it's off, which takes `lasts` seconds however many there are, and then it goes under.
 * It goes straight under where it's off already. Growth on her own side takes no notice of it. Every `every` seconds the kitchen puts up to `course` of them on again, and rings `warns` seconds before.
 * Growth comes for that: `brings` more are on their way up across the table from her. As she comes in there are `first`. `from` is where the kitchen is, a thing on the wall with a `lit` drawing.
 * With `blows.warns` seconds left a place starts to go, and whatever's feeding there can't let go of it. It `blows` across the side she was on then, and one after another so does every place that's on in a row with it. One that's off already stops that.
 */
export interface Lays { do: 'lays'; table: string; things: string[]; places: number; lasts: number; every: number; warns: number; course: number; brings: number; first?: number; from?: string; blows: Blows; sounds?: Noises & { goes?: string } }
/** How long before it blows it shows, how long after that the next one does, how many sparks come off it, how fast they go and how far, what one does to growth, and how long whatever was feeding there is stunned. */
export interface Blows { warns: number; next: number; sparks: number; speed: number; goes: number; damage: number; stuns: number }
export interface Spark { x: number; y: number; vx: number; vy: number; left: number }
/** What there is left at each place, in seconds, who's at which, which are about to blow, in how long, to which side and with whom stuck to them, the seconds until the kitchen's ready again, and which places that's for once it's rung. */
export interface Laid { left: number[]; at: { id: number; n: number }[]; going: Going[]; sparks: Spark[]; next: number; coming: number[]; begun: boolean }
export interface Going { n: number; left: number; way: number; stuck: number[] }
export type Doing = Always<Lays, Laid>;
type At = { x: number; y: number };

export const shape = {
	table: word, things: list(word, 1), places: whole, lasts: more, every: more, warns: more, course: whole, brings: whole, first: maybe(whole), from: maybe(word),
	blows: fields<Blows>({ warns: more, next: more, sparks: whole, speed: more, goes: more, damage: more, stuns: more }), sounds: maybe(fields<NonNullable<Lays['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), goes: maybe(word) }))
};

/** How fast it goes under, which is faster than anything walks. How far off the near edge and the far one it stands, so all of it shows past the bulbs and past the table, how near is near enough, and how far to the side of what's there, which there's room for one on either side of. */
const UNDER = 95, OFF = 18, BEHIND = 15, NEAR = 5, BESIDE = 15;
/** How much farther it'd go for one that's on, and how much less for each that's at it already. How much it minds how far it is itself, next to how far she is. */
const LURE = 66, CROWDS = 18, ITSELF = 0.4;
/** How near a spark has to come to her, or to the edge of growth, how much room it's given by whoever's keeping out of its way, and how fast they go next to each other. */
const TOUCH = 7, SIDE = 3, SPARE = 2, PACES = [1, 0.8, 0.92];
/** How near the table she has to be to clear it, and how far along it from somewhere that's about to blow it's worth going over for. */
const HER = 6, BY = 50;
/** What's feeding there when it blows is stuck to it, and only something that sends it faster than this gets it off. */
const STUCK = 90;
/** How far past either end of it she can be and still have it between them. */
const ENDS = 40;

export function wrong(c: FightContent, { table, things, places, lasts, course, from, blows }: Lays, r: Room | null): string[] {
	if (!r) return ['a table that\'s laid is in a room, and not along a stretch of line.'];
	const it = c.things[table], own = r.things.find((t) => t.thing === table), deep = SPEED.dash * DASH.lasts * DASH.deep;
	return [
		...(!it?.solid || !it.over ? [`its table is "${table}", and that isn't something in content/things/ that's solid and that she can dash over.`] : []),
		...(!own?.box ? [`there's no ${table} in it that takes up any floor.`] : own.box[3] - own.box[1] + HER * 2 > deep ? ['its table is too deep to dash over.'] : own.box[0] < 40 || own.box[2] > r.width - 40 ? ['there\'s no way round the ends of its table.'] : []),
		...things.filter((id) => !c.things[id]).map((id) => `it has "${id}" on the table, and there's no such thing in content/things/.`),
		...(from && !r.things.some((t) => t.thing === from) ? [`its kitchen is "${from}", and there isn't one in it.`] : []),
		...(course > places ? ['the kitchen has more to put out than there are places.'] : []),
		...(blows.warns >= lasts ? ['a place on its table would be about to blow as soon as it\'s on.'] : [])
	];
}
export const tableOf = ({ fight }: Pick<Sim, 'fight'>, part: Lays): ThingHere | undefined => fight.things.find((t) => t.kind === part.table && t.box);
/** How far along the middle of a place is. */
export const placeAt = (part: Lays, { box }: ThingHere, n: number): number => box![0] + (box![2] - box![0]) * (n + 0.5) / part.places;
/** Which side of it somebody's on: 1 for the near side, -1 for the far one. */
const side = ({ box }: ThingHere, { y }: At): number => (y > (box![1] + box![3]) / 2 ? 1 : -1);
const over = ({ box }: ThingHere, { x, y }: At): boolean => x > box![0] && x < box![2] && y > box![1] && y < box![3];
const girth = (s: Sim, e: Growth): number => s.content.enemies[e.kind]!.size * 0.6;

/** Whether it could be anywhere near a table: it walks, and it isn't in the middle of anything. */
function walker(s: Sim, e: Growth): boolean {
	const { rooted, harmless } = s.content.enemies[e.kind]!;
	return e.health > 0 && !e.asleep && !rooted && !harmless && e.stage === 0 && !aloft(s, e) && !e.got;
}
/** Whether the table's between it and her. Past either end of it there's nothing in the way. */
const across = (s: Sim, t: ThingHere, e: Growth): boolean => { const { player: p } = s.fight, [left, , right] = t.box!; return walker(s, e) && e.x > left - 14 && e.x < right + 14 && p.x > left - ENDS && p.x < right + ENDS && side(t, e) !== side(t, p); };
/** Where one stands at a place, on its own side of the table, and beside what's there so both can be seen. */
export function stands(s: Sim, part: Lays, t: ThingHere, e: Growth, n: number): At {
	const [, top, , bottom] = t.box!, off = girth(s, e);
	return { x: placeAt(part, t, n) + (e.id % 2 ? 1 : -1) * BESIDE, y: side(t, e) > 0 ? bottom + off + OFF : top - off - BEHIND };
}
/** Whatever has its hands on a place. */
export const feeding = (s: Sim, { part, now }: Doing, t: ThingHere, n: number): Growth[] => now.at.flatMap((o) => { const e = o.n === n && s.fight.growth.find(({ id }) => id === o.id); return e && e.stun <= 0 && apart(e, stands(s, part, t, e, n)) <= NEAR * 2 ? [e] : []; });

/** It lets growth in. */
export const waits = true;
export const begins = ({ places, lasts, every }: Lays, lit: boolean): Laid => ({ left: Array.from({ length: places }, () => lasts), at: [], going: [], sparks: [], next: every, coming: [], begun: lit });
/** What was on the table's still there, and what was about to blow has or will. */
export function back({ now }: Doing, away: number, ids: ReadonlyMap<number, number>): Laid {
	const gone = now.going.filter((o) => o.left <= away).map(({ n }) => n);
	return { ...now, left: now.left.map((left, n) => (gone.includes(n) ? 0 : left)), at: now.at.flatMap(({ id, n }) => { const is = ids.get(id); return is === undefined ? [] : [{ id: is, n }]; }), going: now.going.filter(({ n }) => !gone.includes(n)).map((o) => ({ ...o, left: o.left - away, stuck: o.stuck.flatMap((id) => ids.get(id) ?? []) })), sparks: [], next: Math.max(1, now.next - away) };
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, run } = s, p = fight.player, t = tableOf(s, part);
	if (!t || frozen(fight)) return;
	// With the lights on it's all on, and nobody's there to put it out.
	if (rests(fight) || fight.over) { Object.assign(now, { at: [], going: [], sparks: [], coming: [], left: now.left.map(() => part.lasts) }); return; }
	const far = side(t, p) > 0 ? t.box![1] - 16 : t.box![3] + 16;
	if (!now.begun) {
		now.begun = true;
		if (!been(s)) for (let i = 0; i < (part.first ?? 0); i++) comeAt(s, clamp(p.x + 24 + i * 40, t.box![0] + 12, t.box![2] - 12), far);
	}
	fly(s, part, now, t, dt);
	const all = fight.growth.filter((e) => across(s, t, e)), many = (n: number) => now.at.filter((o) => o.n === n).length;
	now.at = now.at.filter(({ id }) => all.some((e) => e.id === id));
	for (const e of all) if (!now.at.some(({ id }) => id === e.id)) {
		const [n] = now.left.map((left, i): [number, number] => { const x = placeAt(part, t, i); return [i, Math.abs(x - e.x) * ITSELF + Math.abs(x - p.x) + (left > 0 ? many(i) * CROWDS - LURE : 0)]; }).reduce((a, b) => (b[1] < a[1] ? b : a));
		now.at.push({ id: e.id, n });
	}
	for (const { id, n } of now.at) { const e = all.find((o) => o.id === id)!; if (e.stun > 0 && Math.hypot(e.vx, e.vy) < STUCK && apart(e, stands(s, part, t, e, n)) <= NEAR * 2) Object.assign(e, { vx: 0, vy: 0 }); }
	for (let n = 0; n < part.places; n++) {
		if (now.left[n]! <= 0 || now.going.some((o) => o.n === n) || !feeding(s, here, t, n).length) continue;
		now.left[n] = Math.max(0, now.left[n]! - dt);
		if (now.left[n]! <= part.blows.warns) starts(s, here, t, n);
	}
	for (const o of now.going) if ((o.left -= dt) <= 0) blows(s, here, t, o);
	now.going = now.going.filter(({ left }) => left > 0);
	kitchen(s, here, t, far, dt, run);
}
/** One's nearly out, so it's going to go, and so is every one that's on in a row with it. */
function starts(s: Sim, here: Doing, t: ThingHere, from: number): void {
	const { part, now } = here, { warns, next, stuns } = part.blows, way = side(t, s.fight.player);
	for (const step of [-1, 1]) for (let n = step < 0 ? from : from + 1; now.left[n]! > 0; n += step) {
		const left = warns + Math.abs(n - from) * next, was = now.going.find((o) => o.n === n);
		if (was) { was.left = Math.min(was.left, left); continue; }
		const stuck = feeding(s, here, t, n);
		for (const e of stuck) e.stun = Math.max(e.stun, left + stuns);
		now.going.push({ n, left, way, stuck: stuck.map(({ id }) => id) });
	}
	noise(s, part.sounds?.goes, { x: placeAt(part, t, from), y: t.y });
}
/** The floor a place blows across, which is just what's lit up beforehand: its left, top, right and bottom. */
export function reaches(part: Lays, { box }: ThingHere, { n, way }: Pick<Going, 'n' | 'way'>): [number, number, number, number] {
	const [left, top, right, bottom] = box!, wide = (right - left) / part.places, { goes } = part.blows;
	return [left + n * wide, way > 0 ? bottom : top - goes, left + (n + 1) * wide, way > 0 ? bottom + goes : top];
}
const on = ([left, top, right, bottom]: readonly number[], { x, y }: At, by = 0): boolean => x >= left! - by && x <= right! + by && y >= top! - by && y <= bottom! + by;
/** What comes off a place that's just gone. They go straight out next to each other, some faster than others, so there's no way through. */
function thrown(part: Lays, t: ThingHere, { n, way }: Pick<Going, 'n' | 'way'>): Spark[] {
	const { sparks, speed, goes } = part.blows, [left, , right] = reaches(part, t, { n, way }), y = way > 0 ? t.box![3] : t.box![1];
	return Array.from({ length: sparks }, (_, i) => { const fast = speed * PACES[i % PACES.length]!; return { x: left + (right - left) * (i + 0.5) / sparks, y, vx: 0, vy: fast * way, left: goes / fast }; });
}
/** The floor one that's flying is for. */
const its = (part: Lays, t: ThingHere, { x, vy }: Spark): [number, number, number, number] => reaches(part, t, { n: Math.floor((x - t.box![0]) / (t.box![2] - t.box![0]) * part.places), way: Math.sign(vy) });
function blows(s: Sim, { part, now }: Doing, t: ThingHere, at: Going): void {
	now.left[at.n] = 0;
	noise(s, part.sounds?.over, { x: placeAt(part, t, at.n), y: t.y });
	now.sparks.push(...thrown(part, t, at));
}
/** They go straight, and each stops at the first thing it touches. Nothing's touched that isn't standing on what was lit up. */
function fly(s: Sim, part: Lays, now: Laid, t: ThingHere, dt: number): void {
	const { fight, content } = s, p = fight.player;
	now.sparks = now.sparks.filter((o) => {
		Object.assign(o, { x: o.x + o.vx * dt, y: o.y + o.vy * dt, left: o.left - dt });
		const floor = its(part, t, o);
		if (o.left <= 0 || o.y < fight.top || o.y > fight.bottom) return false;
		if (on(floor, p) && apart(o, p) < TOUCH) { hurt(s, o, part.table); return false; }
		const e = fight.growth.find((e) => e.health > 0 && !aloft(s, e) && on(floor, e) && apart(o, e) < content.enemies[e.kind]!.size / 2 + SIDE);
		if (e) hit(s, e, part.blows.damage, { place: true });
		return !e;
	});
}
/** The kitchen rings first. With nothing to do, it waits. */
function kitchen(s: Sim, { part, now }: Doing, t: ThingHere, far: number, dt: number, run: Sim['run']): void {
	const was = now.next, dark = now.left.flatMap((left, n) => (left > 0 ? [] : [n]));
	now.next -= dt;
	if (was > part.warns && now.next <= part.warns) {
		if (!dark.length) { now.next = part.warns + dt; return; }
		for (let i = 0; i < part.course && dark.length; i++) now.coming.push(...dark.splice(Math.floor(random(run) * dark.length), 1));
		noise(s, part.sounds?.warns, s.fight.things.find((o) => o.kind === part.from) ?? t);
	}
	if (now.next > 0) return;
	for (const n of now.coming) now.left[n] = part.lasts;
	if (now.coming.length) { noise(s, part.sounds?.comes, { x: placeAt(part, t, now.coming[0]!), y: t.y }); for (let i = 0; i < part.brings; i++) comeAt(s, placeAt(part, t, now.coming[i % now.coming.length]!), far); }
	Object.assign(now, { coming: [], next: part.every });
}

/** The seconds until something's here, from what's already flying and, if she knows what the bulbs are saying, from what's about to blow. */
function lands(s: Sim, { part, now }: Doing, at: At, knows: boolean): number {
	const t = tableOf(s, part);
	if (!t || rests(s.fight) || s.fight.over) return Infinity;
	const flying = now.sparks.map((o) => { const far = (at.y - o.y) * Math.sign(o.vy); return on(its(part, t, o), at, SPARE) && Math.abs(at.x - o.x) < TOUCH + SPARE && far > -TOUCH ? Math.max(0, far - TOUCH) / Math.abs(o.vy) : Infinity; });
	const going = now.going.map((o) => { const edge = o.way > 0 ? t.box![3] : t.box![1]; return on(reaches(part, t, o), at, SPARE) ? o.left + Math.max(0, Math.abs(at.y - edge) - TOUCH) / part.blows.speed : Infinity; });
	return Math.min(Infinity, ...flying, ...(knows ? going : []));
}
export const soon = (s: Sim, here: Doing, at: At): number => lands(s, here, at, true);
/** Somebody who hasn't worked that out only sees what's flying. */
export const seems = (s: Sim, here: Doing, at: At): number => lands(s, here, at, false);

export function wants(s: Sim, { part, now }: Doing, e: Growth): At | null {
	const t = tableOf(s, part), its = now.at.find(({ id }) => id === e.id);
	return !t || !its || rests(s.fight) || s.fight.over || !across(s, t, e) ? null : stands(s, part, t, e, its.n);
}
export function walks(s: Sim, { part, now }: Doing, e: Growth): [number, number] | null {
	const t = tableOf(s, part);
	if (!t || rests(s.fight) || s.fight.over || !walker(s, e)) return null;
	const its = now.at.find(({ id }) => id === e.id), at = its && across(s, t, e) ? stands(s, part, t, e, its.n) : null, there = !!at && apart(e, at) < NEAR;
	const by = !!at && Math.abs(e.x - at.x) < NEAR && (e.y - at.y) * -side(t, e) > -NEAR;
	// Under it goes, and out on her side, even if she's changed her mind about which that is.
	if (over(t, e) || (by && now.left[its!.n]! <= 0)) { Object.assign(e, { vx: 0, vy: side(t, s.fight.player) * UNDER }); return [0, 0]; }
	return there ? [0, 0] : null;
}
export const leads = (e: Growth, { now }: Doing): boolean => now.at.some(({ id }) => id === e.id);

/** Over the table's where it's safe once it's about to blow, and whatever was feeding there is stuck to it. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight } = s, p = fight.player, t = tableOf(s, part);
	if (!t || rests(fight) || fight.over || p.dashing > 0 || dashes(s) < 1) return [];
	const [left, top, right, bottom] = t.box!, way = side(t, p), land = p.y - way * SPEED.dash * DASH.lasts * DASH.deep, x = clamp(p.x, left + 10, right - 10);
	const [first] = now.going.filter((o) => o.way === way && Math.abs(placeAt(part, t, o.n) - p.x) < BY).sort((a, b) => a.left - b.left);
	if (!first) return [];
	if (p.x > left && p.x < right && (way > 0 ? land < top - HER : land > bottom + HER)) return [{ x: p.x, y: land, left: Infinity, dash: true }];
	return [{ x, y: (way > 0 ? bottom : top) + way * (HER + 2), left: first.left }];
}
