import { fields, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { Course, taken } from '../course.ts';
import { bring, mix, roomy } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, frozen, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick } from '../random.ts';
import type { Fight, Growth, Sim } from '../state.ts';
import { TILT, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Rails that go round behind the back wall and come out through it, with flat cars on them and a nest on each. `around` is the whole way round, and only what's
 * in front of the wall is on the floor. She shoves one from beside it and it goes away from her at `speed`, out of the room, round behind the wall `behind` times as fast, and in again on the
 * other side. If there's another in the way, that's knocked along ahead of it, and goes round as well. Nobody can shove another until they're all back, and one with nothing left on it doesn't come back until the fight's over.
 *
 * Each nest has its door shut, and nothing gets in: what hits it bounces off. One at a time one `swells`: `every` so many seconds the next does, and `for` so many seconds after that it lets out `many`. If she sends it
 * round while it's straining like that, nothing else does until it's back, and it comes back with its door open for `opens` seconds. Whatever hits it hurts it up to `weak` times over,
 * less and less until it's shut again, so it's worth being there when it comes in. Whatever hits it gets whoever's still in there as well, one for every `each` of its health. Then
 * the rest of them climb off, and the last of them's always `brings`, if it says. One that goes round at any other time, or only gets knocked along, just goes for a ride. With nobody else about, one of them's shaken off as it goes by the middle way through.
 *
 * They never hurt anybody, and nor does whoever's on them to touch. They push whoever's in the way aside.
 */
export interface Rolls { do: 'rolls'; around: Box; many: number; long: number; wide: number; speed: number; behind: number; button: string; opens: number; weak: number; swells: { every: number; for: number; many: number; each: number }; brings?: string; sounds?: Noises }
/** One of them: how far in along the floor it is from the right-hand way in, which way it's going, and where it'll stop. Whether it's on its way out and round, and whether it's gone. The nest on it, how long until that lets them out if it's swelling, and whether it was sent off like that. How long it has its door open, how many it's holding and the seconds until the next gets off. */
export interface Flat { at: number; way: -1 | 0 | 1; to: number; sent: boolean; gone: boolean; nest: number | null; swell: number; ready: boolean; open: number; many: number; next: number; /** What health it had left a moment ago. */ had?: number; /** How much longer it still counts as swelling, once it's let them out. */ late?: number }
export interface Rolling { flats: Flat[]; /** Whether they know which nest is whose, the seconds until the next one swells, and which one did last. */ set?: true; rest: number; last?: number; /** The one she could shove a moment ago, which way, and how much longer she still can. */ was?: { nest: number; way: 1 | -1; left: number } }
export type Doing = Always<Rolls, Rolling>;

export const shape = { around: list(number, 4), many: whole, long: more, wide: more, speed: more, behind: more, button: word, opens: more, weak: more, swells: fields<Rolls['swells']>({ every: more, for: more, many: whole, each: more }), brings: maybe(word), sounds };

/** It does nothing to her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far off its edge she can still shove one, and one that's straining. */
export const NEAR = 32, STRAINS = 40;
/** How long she can still shove one she's only just been carried off from, in seconds. A thumb's that far behind. */
const LINGERS = 0.4;
/** How long after it's let them out a shove still counts as in time, in seconds. Her thumb was on its way already. */
const SPARES = 0.35;
/** How long it is before another strains, once she's shoved one that wasn't, in seconds. So shoving whatever's there isn't a way to do it. */
export const SETTLES = 8;
/** How fast somebody's pushed aside, how fast anybody works their way round one that's standing still, and how big she is. */
const PUSH = 190, SLIPS = 40, HER = 4;
/** How much floor there is between two that touch. */
const GAP = 6;
/** The nest's this much further up the room than the middle of what it's on. */
const UP = 2;
/** How far in it has to be before it counts as back. */
const BACK = 22;
/** How long from one getting off to the next, how long each can do nothing, how far out they land, and how far from her. */
const OUT = { every: 0.28, stun: 0.6, off: 34, clear: 40 };

const ways = new WeakMap<Box, { top: number; from: number; floor: number; all: number }>();
/** Where the way round comes through the wall on the right, how much of it's on the floor from there to the left, and how long it is altogether. */
export function track({ around }: Rolls, top: number): { from: number; floor: number; all: number } {
	const kept = ways.get(around);
	if (kept?.top === top) return kept;
	const c = Course.of(around, true), on: number[] = [];
	for (let far = 0; far < c.length; far++) if (c.at(far).y >= top) on.push(far);
	const made = { top, from: on[0] ?? 0, floor: on.length, all: c.length };
	ways.set(around, made);
	return made;
}
/** Where each of them stands, and where something that far along is. */
export const stand = (part: Rolls, top: number, i: number): number => track(part, top).floor * (i + 0.5) / part.many;
export function spot(part: Rolls, top: number, at: number): At { const { x, y } = Course.of(part.around, true).at(track(part, top).from + at); return { x, y }; }

export function wrong(c: FightContent, part: Rolls, r: Room | null): string[] {
	if (!r) return ['rails come out of the back wall of a room, and a stretch of line has none.'];
	const { around: [left, top, right, bottom], long, wide, many, brings } = part, deep = wide / 2 / TILT, off = (at: At) => Math.min(...Array.from({ length: 60 }, (_, i) => { const o = spot(part, r.top, i / 59 * track(part, r.top).floor); return Math.max(Math.abs(o.x - at.x) - long / 2, (Math.abs(o.y - at.y) - deep) * TILT); }));
	if (left >= right || top >= r.top || bottom <= r.top) return ['its rails have to go round behind the back wall and out in front of it.'];
	return [
		...(left - long / 2 < WALL || right + long / 2 > r.width - WALL || bottom + deep > r.bottom - 8 ? ['its rails run off the floor.'] : []),
		...(track(part, r.top).floor < many * (long + GAP) ? ['there isn\'t room on its rails for that many.'] : []),
		...taken({ ...r, nests: undefined }).filter((at) => off(at) < 8).map((at) => `${at.what} is in the way of its rails.`),
		...(r.kind === 'beyond' ? r.uses ?? [] : []).filter((u) => off(u) < 4).map((u) => `where she can "${u.does}" is on its rails.`),
		...(brings && !Object.hasOwn(c.enemies, brings) ? [`it brings "${brings}", and there's no content/enemies/${brings}.json.`] : [])
	];
}

const flat = (at: number): Flat => ({ at, way: 0, to: at, sent: false, gone: false, nest: null, swell: 0, ready: false, open: 0, many: 0, next: 0 });
/** The first of them's on its way round as she comes in, so she sees where they go. Where it is needs the room, so that's settled in the first step. */
export const begins = ({ many }: Rolls): Rolling => ({ flats: Array.from({ length: many }, () => flat(0)), rest: 0 });
/** They go on from where they were, with whoever they were holding, and none of them has its door open any more. */
export const back = ({ now }: Doing, _: number, ids: ReadonlyMap<number, number>): Rolling => ({ ...structuredClone(now), was: undefined, flats: now.flats.map((f) => ({ ...f, open: 0, swell: 0, late: 0, nest: f.nest === null ? null : ids.get(f.nest) ?? null })) });

function settle({ fight }: Sim, { part, now }: Doing): void {
	const { top } = fight, { all, floor } = track(part, top);
	if (now.set) return;
	now.set = true;
	const nests = fight.growth.filter((e) => e.nest);
	now.flats.forEach((f, i) => { const at = stand(part, top, i); Object.assign(f, { at, to: at, nest: nests[i]?.id ?? null }); });
	now.rest = part.swells.every;
	if (rests(fight) || !nests.length) return;
	Object.assign(now.flats[0]!, { at: floor + (all - floor) * 0.3, way: 1, sent: true, gone: true, many: 1 });
}
const nestOn = ({ growth }: Fight, f: Flat): Growth | undefined => (f.nest === null ? undefined : growth.find((e) => e.id === f.nest && e.health > 0));
/** Whether it's on its way round. */
const goes = (fight: Fight, f: Flat): boolean => (f.gone ? !!nestOn(fight, f) : f.sent);
export const flatOf = ({ now }: Doing, e: Pick<Growth, 'id'>): Flat | undefined => now.flats.find((f) => f.nest === e.id);
/** One stand along from here. */
const along = (part: Rolls, top: number, at: number, way: number): number => { const each = track(part, top).floor / part.many; return stand(part, top, clamp(Math.round(at / each - 0.5) + way, 0, part.many - 1)); };

/** Whether now's the time to shove it. */
export const ripe = (f: Flat): boolean => f.swell > 0 || (f.late ?? 0) > 0;
/** It holds on to whoever was about to get out while it's moving. If it's the one she shoved, that's what shakes its door open. One that's only knocked along comes in shut, with all of them still on it. */
const holding = (part: Rolls, f: Flat, ready = true): Partial<Flat> => (f.swell > 0 ? { swell: 0, many: part.swells.many, ready } : {});
/** With nobody else about there'd be nothing to do until it's in, so one of them's shaken off through the middle way. */
function sheds(s: Sim, part: Rolls, f: Flat): void {
	const { fight } = s, { enemies } = s.content;
	if (f.many < 1 || fight.coming.length || fight.growth.some((e) => !enemies[e.kind]!.rooted)) return;
	const kind = pick(s.run, mix(s));
	if (!kind) return;
	f.many--;
	bring(s, kind, (part.around[0] + part.around[2]) / 2, fight.top + 6, { stun: OUT.stun }, 0);
}
/** One moment of one of them, and whatever it runs into. */
function rolls(s: Sim, { part, now }: Doing, f: Flat, dt: number): void {
	const { top } = s.fight, { floor, all } = track(part, top);
	if (!f.way) return;
	const was = f.at;
	f.at += f.way * part.speed * (f.gone ? part.behind : 1) * dt;
	if (f.gone) {
		const middle = (floor + all) / 2;
		if (f.ready && (was - middle) * (f.at - middle) <= 0) sheds(s, part, f);
		if (f.at >= all) f.at -= all; else if (f.at < 0) f.at += all;
		// It's in from the other side, and that's as far as she sent it.
		if (f.at > floor) return;
		const from = f.way > 0 ? f.at : floor - f.at;
		if (from > floor / 2) return;
		Object.assign(f, { gone: false, sent: false, to: stand(part, top, f.way > 0 ? 0 : part.many - 1), next: -BACK });
		return;
	}
	if (f.sent && (f.at < 0 || f.at > floor)) { Object.assign(f, { gone: true, open: 0, at: f.at < 0 ? f.at + all : f.at }); return; }
	const into = now.flats.find((o) => o !== f && !o.gone && (o.at - f.at) * f.way > 0 && (o.at - f.at) * f.way < part.long + GAP);
	if (into && !into.way) {
		noise(s, part.sounds?.over, spot(part, top, into.at));
		Object.assign(into, { way: f.way, sent: f.sent, to: along(part, top, into.at, f.way), ...(f.sent && holding(part, into, false)) });
	}
	if (!f.sent && (f.to - f.at) * f.way <= 0) Object.assign(f, { at: f.to, way: 0 });
}
/** Whoever's on or against one goes to one side: out of its way if it's coming, and to the nearest side if it isn't. Growth comes round it on the side she's on, or it'd stand behind it leaning. */
function aside({ fight }: Sim, part: Rolls, f: Flat, who: At, size: number, dt: number, grows = false): void {
	const c = spot(part, fight.top, f.at), dx = who.x - c.x, dy = who.y - c.y, wide = part.long / 2 + size, deep = (part.wide / 2 + size) / TILT, inX = wide - Math.abs(dx), inY = deep - Math.abs(dy);
	if (inX <= 0 || inY <= 0) return;
	const ahead = spot(part, fight.top, f.at + (f.way || 1) * 4), upright = Math.abs(ahead.y - c.y) * TILT > Math.abs(ahead.x - c.x), step = PUSH * dt;
	/** Which side there's floor on. */
	const side = (d: number, reach: number, at: number, low: number, high: number) => { const way = d < 0 ? -1 : 1; return at + way * reach < low || at + way * reach > high ? -way : way; };
	const wayX = side(dx, wide, c.x, WALL, fight.width - WALL), wayY = side(dy, deep, c.y, fight.top + 4, fight.bottom - 1);
	const p = fight.player, roundX = grows ? side(p.x - c.x, wide, c.x, WALL, fight.width - WALL) : wayX, roundY = grows ? side(p.y - c.y, deep, c.y, fight.top + 4, fight.bottom - 1) : wayY;
	// Up against the end of one that's standing still, it's easy to get round.
	if (f.way ? upright : inX < inY * TILT) { who.x += wayX * Math.min(step, wide - dx * wayX); if (!f.way) who.y += roundY * SLIPS * dt; }
	else { who.y += wayY * Math.min(step, deep - dy * wayY); if (grows) who.x += roundX * SLIPS * dt; }
}
/** What she could pick up goes far enough to the front of one to be seen, and to be got at from beside it. */
const FRONT = 12;
function clears({ fight }: Sim, part: Rolls, f: Flat, h: At, dt: number): void {
	const c = spot(part, fight.top, f.at), front = c.y + (part.wide / 2 + HER) / TILT + FRONT;
	if (Math.abs(h.x - c.x) < part.long / 2 + HER && h.y > c.y - part.wide / 2 / TILT - HER && h.y < front) h.y = Math.min(front, fight.bottom - 3, h.y + PUSH * dt);
}
/** Where the next one lands when it climbs off. */
function off(s: Sim, c: At): At {
	const { fight } = s, p = fight.player, all = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return { x: clamp(c.x + Math.cos(a) * OUT.off, 14, fight.width - 14), y: clamp(c.y + Math.sin(a) * OUT.off * 0.7, fight.top + 5, fight.bottom - 4) }; }), free = all.filter((at) => apart(at, p) >= OUT.clear);
	return free.length ? pick(s.run, free.map((at): [At, number] => [at, 1]))! : all.sort((a, b) => apart(b, p) - apart(a, p))[0]!;
}

/** One at a time they swell, a different one each time, and not while there's one she's seeing to. */
function swells(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, { every, for: long, many } = part.swells, on = now.flats.find((f) => f.swell > 0);
	for (const f of now.flats) if (f.late && (f.late -= dt) <= 0) delete f.late;
	if (rests(fight) || fight.over) return;
	if (on) {
		if ((on.swell -= dt) <= 0) Object.assign(on, { swell: 0, many, next: OUT.every, late: SPARES });
		now.rest = every;
	}
	else if (!now.flats.some((f) => f.ready || f.open > 0) && (now.rest -= dt) <= 0) {
		const could = now.flats.filter((f) => !f.way && !f.gone && f.many < 1 && nestOn(fight, f)), others = could.filter((f) => f.nest !== now.last), f = pick(s.run, (others.length ? others : could).map((f): [Flat, number] => [f, 1]));
		if (f) { f.swell = long; now.last = f.nest!; const { x, y } = spot(part, fight.top, f.at); noise(s, part.sounds?.warns, { x, y }); }
	}
}

/** Whatever's standing about where one stops as it comes in, for as long as it has its door open. */
const BY = 80;
function staggers({ content, fight }: Sim, part: Rolls, f: Flat): void {
	const at = spot(part, fight.top, f.to);
	for (const e of fight.growth) if (!content.enemies[e.kind]!.rooted && apart(e, at) < BY) Object.assign(e, { stun: Math.max(e.stun, part.opens), stage: 0, vx: 0, vy: 0 });
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s;
	settle(s, here);
	if (frozen(fight)) return;
	swells(s, here, dt);
	const by = beside(s, here), still = near(s, here);
	if (by && still?.f === by.f) now.was = { nest: by.f.nest!, way: by.way, left: LINGERS }; else if (now.was && (now.was.left -= dt) <= 0) delete now.was;
	for (const f of now.flats) {
		// Nobody needs an empty one, so that waits round there until there's nothing left to fight, and then they come in one at a time.
		if (!f.gone || nestOn(fight, f) || (rests(fight) && f === now.flats.find((o) => o.gone))) rolls(s, here, f, dt);
		if (!f.gone && f.next < 0 && f.way && (f.next += part.speed * dt) >= 0) { if (f.ready) staggers(s, part, f); Object.assign(f, { next: 0, open: f.ready ? part.opens : 0, ready: false }); if (nestOn(fight, f)) noise(s, part.sounds?.comes, spot(part, fight.top, f.at)); }
		const e = nestOn(fight, f), c = spot(part, fight.top, f.at);
		if (!e) Object.assign(f, { nest: null, swell: 0, ready: false, many: 0 });
		else {
			Object.assign(e, { x: c.x, y: c.y - UP });
			if (f.gone) e.rides = 1; else delete e.rides;
			// It holds on while it's moving, and it's no use to anybody with its door open.
			if (f.way || f.open > 0) Object.assign(e, { stun: Math.max(e.stun, 0.1), timer: Math.max(e.timer, 1), second: Math.max(e.second, 1) });
		}
		if (f.open > 0) {
			if (e && f.had !== undefined && e.health < f.had) f.many = Math.max(0, f.many - (f.had - e.health) / part.swells.each);
			f.had = e?.health;
			if ((f.open -= dt) <= 0) { delete f.had; f.many = Math.round(f.many); }
		}
		else if (!f.way && f.next >= 0 && f.many >= 1 && e && !rests(fight) && (f.next -= dt) <= 0) {
			f.next = OUT.every;
			if (roomy(s)) {
				const kind = f.many < 2 && part.brings && !fight.growth.some((o) => o.kind === part.brings) ? part.brings : pick(s.run, mix(s)), at = off(s, c);
				if (kind) bring(s, kind, at.x, at.y, { stun: OUT.stun });
				f.many--;
			}
			if (f.many < 1) Object.assign(f, { many: 0, next: 0 });
		}
		if (f.gone) continue;
		aside(s, part, f, fight.player, HER, dt);
		for (const h of fight.hearts) clears(s, part, f, h, dt);
		for (const o of fight.growth) if (!s.content.enemies[o.kind]!.rooted && !o.flung && !aloft(s, o)) aside(s, part, f, o, s.content.enemies[o.kind]!.size * 0.6, dt, true);
	}
}
/** Once there's nothing left to fight, there's nothing to let go of anything at. */
export const hushed = (_: Doing, fight: Fight): boolean => rests(fight);
/** They're shut in a cabinet, and she has to stand right up against it to shove it. */
export const tame = (here: Doing, e: Growth): boolean => !!flatOf(here, e);
export const closes = ({ now }: Doing, e: Growth): boolean => !!flatOf({ now } as Doing, e)?.gone;
/** With its door open it's what she'd aim at before anything else there is. While there's one of those, or one on its way, she doesn't waste anything on the others. */
export const aims = ({ fight }: Sim, here: Doing, e: Growth): number => {
	const f = flatOf(here, e), mine = here.now.flats.filter((o) => (o.open > 0 || o.ready) && nestOn(fight, o));
	if (!f || !mine.length) return 0;
	return f.open > 0 ? 1 : -1;
};
/** How many times over she hurts it, which is the most the moment it's in. Shut, it isn't hurt at all. */
export const softens = (_: Sim, here: Doing, e: Growth): number => { const { part } = here, f = flatOf(here, e); return !f ? 1 : f.open > 0 ? 1 + (part.weak - 1) * f.open / part.opens : 0; };

/** The one she's beside, and which way it'd go. The one that's straining comes first, and from a bit further off. */
function beside({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): { f: Flat; way: 1 | -1 } | null {
	const p = fight.player, all = now.flats.filter((f) => !f.way && nestOn(fight, f)).map((f) => { const c = spot(part, fight.top, f.at), dx = p.x - c.x, dy = p.y - c.y; return { f, far: Math.hypot(Math.max(0, Math.abs(dx) - part.long / 2), Math.max(0, Math.abs(dy) - part.wide / 2 / TILT)) }; }).filter((o) => o.far < (ripe(o.f) ? STRAINS : NEAR)).sort((a, b) => +ripe(b.f) - +ripe(a.f) || a.far - b.far)[0];
	if (!all) return null;
	const a = spot(part, fight.top, all.f.at - 6), b = spot(part, fight.top, all.f.at + 6), c = spot(part, fight.top, all.f.at);
	return { f: all.f, way: (p.x - c.x) * (b.x - a.x) + (p.y - c.y) * (b.y - a.y) * TILT * TILT > 0 ? -1 : 1 };
}
/** The one she'd shove from here, and which way that'd go. For a moment after a dash or a hit's carried her off it's still that one, and one that's straining goes before any that isn't. */
export function near(s: Pick<Sim, 'fight'>, here: Doing): { f: Flat; way: 1 | -1 } | null {
	const { flats, was } = here.now, f = was && flats.find((o) => o.nest === was.nest);
	if (flats.some((f) => goes(s.fight, f))) return null;
	const at = beside(s, here), still = f && !f.way && nestOn(s.fight, f) ? { f, way: was.way } : null;
	return at && (ripe(at.f) || !still || !ripe(still.f)) ? at : still;
}
export const offers = (s: Sim, here: Doing): At | null => { if (rests(s.fight) || s.fight.over) return null; const at = near(s, here); return at && spot(here.part, s.fight.top, at.f.at); };
export function pressed(s: Sim, here: Doing): void {
	const at = near(s, here);
	if (!at) return;
	delete here.now.was;
	const counts = ripe(at.f);
	if (!counts) here.now.rest = Math.max(here.now.rest, SETTLES);
	Object.assign(at.f, { way: at.way, sent: true, to: at.f.at, ...(counts && { swell: 0, late: 0, many: here.part.swells.many, ready: true }) });
	noise(s, here.part.sounds?.warns, spot(here.part, s.fight.top, at.f.at));
}

/** One that isn't straining only goes for a ride. */
export const quiet = (s: Sim, here: Doing): boolean => !worth(s, here);
/** The one that's swelling is, or was until a moment ago. */
export const worth = (s: Sim, here: Doing): boolean => { const at = near(s, here); return !!at && ripe(at.f); };
/** How far from where one stops is a good place to be, how near that is near enough, and how far off she stops bothering with one she could shove. */
const STANDS = 80, THERE = 55, BESIDE = 38;
/** With growth this close she has other things to do. */
const CLOSE = 46;
/** By where the one that's gone comes in, or beside one there is to shove. Once she's about there, she can get on with it. There's no other way to get at them. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, { top } = fight, p = fight.player, middle = { x: (part.around[0] + part.around[2]) / 2, y: (top + part.around[3]) / 2 };
	if (rests(fight) || fight.growth.some((e) => !s.content.enemies[e.kind]!.rooted && !aloft(s, e) && apart(e, p) < CLOSE)) return [];
	const by = (at: At, off: number): At => { const d = apart(at, middle) || 1; return { x: at.x + (middle.x - at.x) / d * off, y: at.y + (middle.y - at.y) / d * off }; }, loaded = now.flats.filter((f) => nestOn(fight, f)), comes = loaded.find((f) => f.ready || f.open > 0);
	if (comes) { const at = by(comes.ready ? spot(part, top, stand(part, top, comes.way > 0 ? 0 : part.many - 1)) : spot(part, top, comes.to), STANDS); return apart(at, p) < THERE ? [] : [{ ...at, left: Infinity, close: THERE - 5, wide: THERE, must: true }]; }
	const f = loaded.find((f) => f.swell > 0);
	if (!f || now.flats.some((f) => goes(fight, f))) return [];
	return [{ ...by(spot(part, top, f.at), BESIDE), left: Infinity, close: near(s, here)?.f === f ? 2 * BESIDE + part.long : 10, wide: 30, must: true }];
}
