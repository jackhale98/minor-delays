import { fields, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { apart, hurt, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Everybody in the room is waiting for a train, and nobody knows which of the two `ways` down it'll come to until the sign lights. That's only once its doors are open. It's gone `stands` seconds later, and there's another `every` so many seconds. They
 * all run for it, `turns` seconds after the sign lights, at `pace`, and by then they've mostly missed it and come back up. But for `warns` seconds before there's a train in there's a light coming up that way, and nobody else has noticed.
 *
 * They'll also run if somebody else does. When she dashes for the way the light's coming up they all go after her, and so does whatever was chasing her. Whoever's down there when the doors open gets on, and is gone. Somebody else comes in from the
 * street every `joins` seconds, until there are `many`. If she dashes at a dark one a few of them only turn their heads.
 *
 * Nobody aims at them, and nothing hurts them. They stand round the nests, and with one of them between her and a nest they catch all but `among` of a hit. Running, they run into her. With hardly anybody left a nest only stares after them: nothing
 * comes out of it, and it doesn't spit. With company it spits `eggs` times as often as usual. They've each got a train to catch, so nobody's there all night: from the third train on, `quits` of them give up after each one and go home.
 */
export interface Hurries { do: 'hurries'; ways: number[]; /** What's over each of them. */ names: string[]; /** Where the sign is, along the back wall, and what's on it. */ sign: number; board: string; many: number; quits: number; joins: number; starts: number; every: number; warns: number; stands: number; turns: number; pace: number; among: number; eggs: number; hint?: string; sounds?: Noises & { /** A few of them turn their heads. */ heads?: string; /** They're on, and the doors shut. */ on?: string } }
/** One of them: which, where, which way it's looking, whether it's walking, how slow it is to notice, and what it's doing. `way` is the one it's running for or has gone down, and `left` how long until it sets off or comes back up. */
export interface Folk extends At { who: number; face: 1 | -1; goes: boolean; slow: number; is: 'waits' | 'runs' | 'below' | 'quits'; way: number; left: number }
/** The seconds until its doors open, less than nothing since. Which way it's at, how many there have been and how many the same. Everybody, and how long until the next. Whether she's had them after her since the last train. */
export interface Hurry { left: number; way: number; turn: number; same: number; folk: Folk[] | null; next: number; who: number; led: boolean; /** Whatever was after her and is running with them, and how long until it's down there or back. */ after: { id: number; way: number; is: 'runs' | 'below'; left: number }[]; /** Which dark way a few of them have just looked at, and for how much longer. */ heads: { way: number; left: number } | null; /** How many got on the last one, and how long ago its doors shut. */ on: number; ago: number }
export type Doing = Always<Hurries, Hurry>;

export const shape = { ways: list(number, 2), names: list(word, 2), sign: number, board: word, many: whole, quits: whole, joins: more, starts: more, every: more, warns: more, stands: more, turns: more, pace: more, among: more, eggs: more, hint: maybe(word), sounds: maybe(fields<NonNullable<Hurries['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), heads: maybe(word), on: maybe(word) })) };
export function wrong(_: FightContent, { ways, names, every, warns, stands, among }: Hurries, r: Room | null): string[] {
	if (!r) return ['it goes in a room, and not along a stretch of line.'];
	return [...(among > 1 ? ['they can only make less of a hit, not more.'] : []), ...(names.length !== 2 ? ['each of the two ways has its name over it.'] : []), ...(ways.length !== 2 || ways.some((x) => x < WALL + 20 || x > r.width - WALL - 20) ? ['there are two ways down, and both are in the back wall.'] : []), ...(every < warns + stands ? ['one train has to be gone before the light of the next.'] : [])];
}

/** How near to one of them she has to be dashing for it to look like she's running for a train, and how near is through it. */
export const MOUTH = { near: 72, in: 9, y: 6 };
/** Round a nest: how many in front, how far out, and how far behind those the next row is. */
const STANDS = { ring: 5, near: 16, behind: 13 };
/** How many there have to be about for the nests to have company. */
export const COMPANY = 5;
/** How straight at a way she has to be dashing, from further off, for them to look, and how long they look for. */
export const HEADS = { aimed: 0.86, lasts: 1.3 };
const BACK = { after: 0.9, each: 0.16 }, WALKS = 62, PATH = 13, HITS = 10, WIDE = 8;

const mouth = ({ fight }: Pick<Sim, 'fight'>, part: Hurries, way: number): At => ({ x: part.ways[way]!, y: fight.top + MOUTH.y });
export const lit = ({ part, now }: Doing): boolean => now.left <= part.warns && now.left > -part.stands;
export const open = ({ part, now }: Doing): boolean => now.left <= 0 && now.left > -part.stands;
const nests = ({ fight }: Pick<Sim, 'fight'>): Growth[] => fight.growth.filter((e) => e.nest && e.health > 0);
/** Where the one in this spot stands: in front of one nest and then the next, and behind those once there's no room. */
export function spotOf(s: Pick<Sim, 'fight'>, { sign }: Hurries, i: number): At {
	const all = nests(s), at = all[i % (all.length || 1)] ?? { x: sign, y: s.fight.top + 24 }, n = Math.floor(i / (all.length || 1)), r = n < STANDS.ring ? 0 : 1, a = r ? n - STANDS.ring : n, many = STANDS.ring + r * 2, turn = (a % 2 ? 1 : -1) * Math.ceil(a / 2) / many * Math.PI * 1.1 + Math.PI / 2, far = STANDS.near + r * STANDS.behind;
	return { x: at.x + Math.cos(turn) * far, y: at.y + Math.max(-6, Math.sin(turn) * far * 0.85) };
}
export const begins = ({ starts, warns, joins }: Hurries): Hurry => ({ left: starts + warns, way: 0, turn: 0, same: 0, folk: null, next: joins, who: 0, led: false, after: [], heads: null, on: 0, ago: 1e3 });

/** They went on without her. However many had had enough by then have gone home, and there's as long to wait as there is when she first comes in. */
export const back = ({ part, now: { turn } }: Doing): Hurry => ({ ...begins(part), turn });

/** In the way of any of them that's about to run, or running. */
export const soon = (s: Sim, { part, now }: Doing, at: At): number => (rests(s.fight) ? Infinity : Math.min(Infinity, ...[...(now.folk ?? []).filter((w) => w.is === 'runs'), ...now.after.flatMap((a) => { const e = a.is === 'runs' && s.fight.growth.find((o) => o.id === a.id); return e ? [{ x: e.x, y: e.y, way: a.way, left: a.left }] : []; })].map((w) => {
	const to = mouth(s, part, w.way), d = apart(w, to) || 1, ux = (to.x - w.x) / d, uy = (to.y - w.y) / d, along = (at.x - w.x) * ux + (at.y - w.y) * uy, off = Math.abs((at.x - w.x) * uy - (at.y - w.y) * ux);
	return off < PATH && along > -4 && along < d + 8 ? Math.max(0, w.left) + Math.max(0, along) / part.pace : Infinity;
})));
/** Whether one of them's between her and there. */
export function between({ now }: Doing, from: At, to: At): Folk | undefined {
	const d = apart(from, to) || 1, ux = (to.x - from.x) / d, uy = (to.y - from.y) / d;
	return now.folk?.find((w) => { if (w.is === 'below' || w.is === 'quits') return false; const along = (w.x - from.x) * ux + (w.y - from.y) * uy; return along > 4 && along < d && Math.abs((w.x - from.x) * uy - (w.y - from.y) * ux) < WIDE; });
}
/** Whoever catches most of what she's aimed at a nest. */
export const catches = (s: Sim, here: Doing, e: Growth, from: At): Folk | undefined => (e.nest && !rests(s.fight) ? between(here, from, e) : undefined);
export const softens = (s: Sim, here: Doing, e: Growth): number => (catches(s, here, e, s.fight.player) ? here.part.among : 1);
/** To the way the light's coming up, in time for them all to get down there, and then a dash at it. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	if (rests(s.fight) || now.led || now.left > part.warns || now.left < 0.3 || (now.folk?.length ?? 0) < 3) return [];
	const to = mouth(s, part, now.way), side = Math.sign(part.sign - to.x);
	// With something right behind her and time to spare, she deals with that first.
	const p = s.fight.player, room = now.left - apart(p, to) / 82;
	if (s.fight.growth.some((e) => goes(s, e) && apart(e, p) < (room > 1.6 ? 62 : 44))) return [];
	if (apart(p, to) < 104) return [{ x: to.x, y: to.y + 4, left: now.left, dash: true, hits: true }];
	return [{ x: to.x + side * 48, y: to.y + 72, left: now.left + 1, close: 12 }];
}

function off(s: Sim, { part, now }: Doing, way: number): void {
	for (const w of now.folk!) if (w.is === 'waits') Object.assign(w, { is: 'runs', way, left: part.turns + w.slow });
	noise(s, part.sounds?.comes, { x: part.sign, y: s.fight.top });
}
const goes = (s: Sim, e: Growth): boolean => !e.nest && !s.content.enemies[e.kind]!.rooted && e.health > 0 && !e.asleep && !aloft(s, e);
/** How many will put up with it by now. */
const room = ({ part, now }: Doing): number => Math.max(0, part.many - part.quits * Math.max(0, now.turn - 2));
const fresh = (s: Sim, { now }: Doing, at: At): Folk => ({ who: now.who++, x: at.x, y: at.y, face: 1, goes: false, slow: random(s.run) * 0.25, is: 'waits', way: 0, left: 0 });
export function step(s: Sim, here: Doing, dt: number): void {
	const { fight } = s, { part, now } = here, p = fight.player;
	if (!now.folk) { now.folk = []; for (const e of fight.growth) if (e.under) e.under = false; if (!rests(fight)) for (let i = 0, all = room(here); i < all; i++) now.folk.push(fresh(s, here, spotOf(s, part, i))); }
	// There's nothing left here to wait for.
	if ((rests(fight) || fight.over) && now.after.length) { for (const { id } of now.after) { const e = fight.growth.find((o) => o.id === id); if (e) e.under = false; } now.after = []; }
	if (rests(fight) || fight.over) { for (const w of now.folk) Object.assign(w, { is: 'waits', x: w.x - 120 * dt, face: -1, goes: true }); now.folk = now.folk.filter((w) => w.x > -12); return; }
	const was = now.left, at = (t: number) => was > t && now.left <= t;
	now.left -= dt;
	if (at(part.warns)) {
		const way = now.same >= 2 || random(s.run) < 0.5 ? 1 - now.way : now.way;
		Object.assign(now, { same: way === now.way ? now.same + 1 : 1, way, turn: now.turn + 1 });
		noise(s, part.sounds?.warns, mouth(s, part, way));
	}
	if (at(0)) { now.on = 0; off(s, here, now.way); }
	now.ago += dt;
	if (now.left <= -part.stands) { now.left += part.every; now.led = false; now.ago = 0; noise(s, now.on ? part.sounds?.on : part.sounds?.over, mouth(s, part, now.way)); }
	if (now.heads && (now.heads.left -= dt) <= 0) now.heads = null;
	// Somebody's running. She must know something, if there's any light that way.
	if (!now.led && !open(here) && p.dashing > 0) for (const way of [0, 1]) {
		const to = mouth(s, part, way), d = apart(p, to) || 1, at = (p.dx * (to.x - p.x) + p.dy * (to.y - p.y)) / d;
		if (now.led || at < (d < MOUTH.near ? 0 : HEADS.aimed)) continue;
		if (d < MOUTH.near && way === now.way && lit(here)) { now.led = true; now.heads = null; off(s, here, way); now.after.push(...fight.growth.filter((e) => goes(s, e) && !now.after.some((a) => a.id === e.id)).map((e) => ({ id: e.id, way, is: 'runs' as const, left: part.turns + (e.id % 5) * 0.06 }))); }
		else if (!now.heads) { now.heads = { way, left: HEADS.lasts }; noise(s, part.sounds?.heads, { x: part.sign, y: fight.top }); }
	}
	if (now.folk.filter((w) => w.is !== 'quits').length < room(here) && (now.next -= dt) <= 0) { now.next = part.joins; const from = random(s.run) < 0.5; now.folk.push(fresh(s, here, { x: from ? -8 : fight.width + 8, y: fight.bottom - 20 })); }
	if (part.eggs > 1 && !alone(s, here)) for (const e of nests(s)) e.second -= dt * (part.eggs - 1);
	// Once they've all trudged back to their places a few of them have had enough.
	if (!lit(here) && now.folk.every((w) => w.is !== 'below' && w.is !== 'runs')) now.folk.filter((w) => w.is === 'waits').slice(room(here)).forEach((w) => { w.is = 'quits'; });
	let n = 0;
	for (const a of [...now.after]) {
		const e = fight.growth.find((o) => o.id === a.id), drop = () => { now.after = now.after.filter((o) => o !== a); };
		if (!e || e.health <= 0) { drop(); continue; }
		if (a.is === 'runs') { if ((a.left -= dt) <= 0 && apart(e, mouth(s, part, a.way)) < MOUTH.in + 3) { e.under = true; Object.assign(a, { is: 'below', left: 0 }); } continue; }
		if (a.way === now.way && open(here)) { fight.growth = fight.growth.filter((o) => o !== e); drop(); now.on++; continue; }
		if (a.way === now.way && lit(here)) continue;
		if (a.left <= 0) a.left = BACK.after + BACK.each * n++;
		if ((a.left -= dt) <= 0) { e.under = false; drop(); }
	}
	const going = now.folk.find((w) => w.is === 'runs' && w.left <= 0);
	for (const [i, w] of [...now.folk].entries()) {
		if (w.is === 'quits') { const to = w.x < fight.width / 2 ? -1 : 1; Object.assign(w, { x: w.x + to * WALKS * 1.3 * dt, y: w.y + Math.sign(fight.bottom - 14 - w.y) * 20 * dt, face: to, goes: true }); if (w.x < -10 || w.x > fight.width + 10) now.folk = now.folk.filter((o) => o !== w); continue; }
		if (w.is === 'below') {
			if (w.way === now.way && open(here)) { now.folk = now.folk.filter((o) => o !== w); now.on++; continue; }
			if (w.way === now.way && lit(here)) continue;
			if (w.left <= 0) { w.left = BACK.after + BACK.each * n++; }
			if ((w.left -= dt) <= 0) Object.assign(w, { is: 'waits', left: 0 });
			continue;
		}
		if (w.is === 'waits' && going && lit(here) && going.way === now.way) Object.assign(w, { is: 'runs', way: going.way, left: 0.8 });
		if (w.is === 'runs') {
			if ((w.left -= dt) > 0) { w.goes = false; w.face = part.ways[w.way]! > w.x ? 1 : -1; continue; }
			const to = mouth(s, part, w.way), d = apart(w, to);
			w.goes = true;
			if (d < MOUTH.in) { Object.assign(w, { is: 'below', left: 0 }); continue; }
			w.x += (to.x - w.x) / d * part.pace * dt; w.y += (to.y - w.y) / d * part.pace * dt;
			if (apart(w, p) < HITS) hurt(s, w, 'crowd');
			continue;
		}
		const to = spotOf(s, part, i), d = apart(w, to), go = Math.min(d, WALKS * dt);
		w.goes = d > 1.5;
		if (w.goes) { w.x += (to.x - w.x) / d * go; w.y += (to.y - w.y) / d * go; w.face = to.x > w.x ? 1 : -1; }
	}
}
/** After her, and past her, and down. */
export function walks(s: Sim, { part, now }: Doing, e: Growth): [number, number] | null {
	const a = now.after.find((o) => o.id === e.id);
	if (!a || a.is !== 'runs') return null;
	if (a.left > 0) return [0, 0];
	const to = mouth(s, part, a.way), d = apart(e, to) || 1;
	return [(to.x - e.x) / d * part.pace, (to.y - e.y) / d * part.pace];
}
export const leads = (e: Growth, { now }: Doing): boolean => now.after.some((o) => o.id === e.id);
/** With hardly anybody left the nests only stare after them. Nothing comes out of one, and they don't notice her. */
export const alone = (s: Pick<Sim, 'fight'>, { now }: Doing): boolean => !rests(s.fight) && !!now.folk && now.folk.filter((w) => w.is === 'waits').length < COMPANY;
export const lets = (s: Sim, here: Doing): boolean => !alone(s, here);
export const misses = ({ now }: Doing, e: Growth): boolean => e.nest && !!now.folk && now.folk.filter((w) => w.is === 'waits').length < COMPANY;
