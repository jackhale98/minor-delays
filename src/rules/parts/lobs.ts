import { fields, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { aloft } from '../habits.ts';
import { apart, frozen, hit, hurt, noise } from '../hits.ts';
import { shutIn } from '../key.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';
import { beside, between, parted, place, strikeThing, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Growth that can't leave where it is throws things at her whenever it can see her, which is when she could hit it: there's no wall in between and she's within
 * `sees`. `who` is which kind. It holds something up for `winds` seconds with its eye on her, and where that would land goes along with her. Then it lets go,
 * the spot stays where it is, and it's there as soon as it's flown that far. From across the room that's long enough to walk away. From near by it isn't, and what
 * keeps it off her is something in between, which there's `winds` to get behind, or a dash.
 * Anybody within `reach` of it gets it, and growth takes `damage`. A wall in the way gets it instead, and it takes `knocks` off that.
 * Then it needs `every` seconds, or a bit more. Whatever stops it makes it drop what it's got, and it starts again when it can. None of them lets anything out while they know where she is. When none of them has seen her for a bit, they send something round to look. As she comes in the `first` of the room's
 * nests has something held up already, whether or not it can see her.
 * What stops them wears out, so when there are fewer than `least` of the room's own left standing, somebody tips another one where one used to be, with
 * `warns` seconds' notice. It can be right beside her, and not where she's standing.
 */
export interface Lobs { do: 'lobs'; who: string; every: number; winds: number; speed: number; reach: number; sees: number; damage: number; knocks: number; first?: number; tips?: { least: number; warns: number }; sounds?: Noises & { tips?: string } }
/** One of them: the seconds until its next, whether it can see her, and what it's holding up, for how much longer and where that would go now. */
export interface Thrower { id: number; left: number; sees: boolean; holds?: { look: number; left: number } & Spot }
/** Where one will land, or what'll be in the way there. */
export interface Spot extends At { on?: number }
/** In the air: where it's from, where it's going, what's in the way there, how much longer it takes and how long it takes altogether. It's less than nothing while it's in bits. */
export interface Lobbed extends Spot { look: number; from: At; left: number; of: number }
export interface Lobbing { all: Thrower[]; air: Lobbed[]; begun: boolean; /** How long it is since any of them saw her. */ unseen: number; /** Which of the room's own have gone, the longest gone first, and the one that's on its way back. */ gone: number[]; tips: { n: number; left: number } | null }
export type Doing = Always<Lobs, Lobbing>;

export const shape = {
	who: word, every: more, winds: more, speed: more, reach: more, sees: more, damage: whole, knocks: more, first: maybe(whole),
	tips: maybe(fields<NonNullable<Lobs['tips']>>({ least: more, warns: more })), sounds: maybe(fields<NonNullable<Lobs['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), tips: maybe(word) }))
};

/** How long somebody needs to see it and get behind something. */
const DUCKS = 1;
/** The least time one's in the air, or nobody'd see it go. */
const LEAST = 0.12;
/** How different one wait is from the next, and how far apart the first ones are. */
const VARIES = 0.8;
/** How long she can be out of sight before they send anything to look for her. */
const PATIENT = 3;
/** How long there's anything to see of one once it's landed. */
export const BITS = 0.4;
/** How long growth that gets one is down for. */
const STUN = 0.8;
/** How much room she takes up. */
const HER = 5;
/** How near one she'd stand to fight it and how far off, how closely she looks for somewhere, how far that can be from where she'd hide, how far from the ends of the room, how long before it lets go she's off, how near will do for a weapon that's no good standing still, and how much farther she'd go for one pair of eyes fewer. How far off anything solid she keeps, and how far in she goes or out. */
const STANDS = { from: 40, to: 140, each: 8, step: 26, edge: 8, goes: 1, about: 26, more: 12 }, OFF = 8, FAR = 1000, STEPS = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]] as const;

type Own = Room['things'][number];
/** Which of the room's own things wear out. */
export const piles = (c: FightContent, r: Room): Own[] => r.things.filter((t) => { const it = c.things[t.thing ?? '']; return !!t.box && !!it?.health && !!it.stops?.includes('shots'); });
export const own = (s: Sim): Own[] => piles(s.content, s.content.rooms[s.fight.room]!);
const up = ({ fight }: Sim, o: Own): boolean => fight.things.some((t) => t.kind === o.thing && t.x === o.x && t.y === o.y && t.health! > 0);

export function wrong(c: FightContent, { who, tips, first, winds, speed, sees }: Lobs, r: Room | null): string[] {
	if (!r) return ['what lobs things does it in a room, and not along a stretch of line.'];
	const e = c.enemies[who];
	return [
		...(!e ? [`it's ${who} that lobs things, and there's no content/enemies/${who}.json.`] : e.rooted ? [] : [`its ${who} has to be rooted, or it would walk round whatever's in the way.`]),
		...(winds < DUCKS ? ['nobody could get behind anything before it lets go.'] : []),
		...(first !== undefined && first >= (r.nests?.at?.length ?? 0) ? ['the first to lob something isn\'t one of the room\'s nests.'] : []),
		...(tips && piles(c, r).length < tips.least ? [`it tips another once there are fewer than ${tips.least} that stop them, and there were never that many.`] : []),
		...(speed <= 0 || sees <= 0 ? ['what lobs things needs to see her, and to throw them.'] : [])
	];
}

export const begins = (_: Lobs, lit: boolean): Lobbing => ({ all: [], air: [], begun: lit, unseen: 0, gone: [], tips: null });

/** Whether it can see somebody standing there. */
export const spots = (s: Sim, part: Lobs, e: At, at: At): boolean => apart(e, at) < part.sees && !parted(s, e, at);
const throwers = (s: Sim, part: Lobs): Growth[] => s.fight.growth.filter((e) => e.kind === part.who && e.health > 0 && !e.asleep);
/** How long it takes to get there. */
const flies = (part: Lobs, from: At, to: At): number => Math.max(LEAST, apart(from, to) / part.speed);
/** Where one would land if it let go now: on her, or on whatever's in between. */
function goes(s: Sim, e: At): Spot {
	const { player: p } = s.fight, wall = between(s, e, p);
	return wall ? { x: e.x + (p.x - e.x) * wall.at, y: e.y + (p.y - e.y) * wall.at, on: wall.t.id } : { x: p.x, y: p.y };
}

/** It's been stopped, so whatever it had up comes down by its own feet. If it kept that, it'd let go the moment it could, wherever she'd got to by then. */
function drops(s: Sim, { part, now }: Doing, at: Thrower): void {
	const e = at.holds && s.fight.growth.find(({ id }) => id === at.id);
	if (e) { const here = { x: e.x, y: e.y + 1 }; now.air.push({ ...here, look: at.holds!.look, from: here, left: 0, of: 1 }); noise(s, part.sounds?.over, here); }
	delete at.holds;
	at.left = 0;
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, run } = s, p = fight.player;
	if (frozen(fight)) { for (const at of now.all) if (at.holds) drops(s, here, at); return; }
	if (rests(fight) || fight.over) { Object.assign(now, { all: [], air: [], tips: null }); return; }
	const all = throwers(s, part);
	now.all = all.map((e, i) => now.all.find(({ id }) => id === e.id) ?? { id: e.id, left: 0.5 + (i + random(run)) * VARIES, sees: false });
	if (!now.begun) { now.begun = true; const at = part.first === undefined ? undefined : now.all[part.first]; if (at) { at.holds = { look: Math.floor(random(run) * 1000), left: part.winds, ...goes(s, all[part.first!]!) }; noise(s, part.sounds?.warns, all[part.first!]!); } }
	now.unseen = all.some((e) => spots(s, part, e, p)) ? 0 : now.unseen + dt;
	for (const [i, e] of all.entries()) {
		const at = now.all[i]!;
		at.sees = spots(s, part, e, p);
		// It doesn't spit as well.
		e.second = Math.max(e.second, 1);
		if (now.unseen < PATIENT) e.timer += dt;
		if (e.stun > 0 || shutIn(s, e)) { if (at.holds) drops(s, here, at); continue; }
		if (at.holds) {
			const { look, left } = at.holds;
			if (left > dt) { at.holds = { look, left: left - dt, ...goes(s, e) }; continue; }
			const to = goes(s, e), takes = flies(part, e, to);
			now.air.push({ ...to, look, from: { x: e.x, y: e.y }, left: takes, of: takes });
			delete at.holds;
			at.left = part.every + random(run) * VARIES;
			noise(s, part.sounds?.comes, e);
		} else if (at.sees && !fight.calm && (at.left -= dt) <= 0) { at.holds = { look: Math.floor(random(run) * 1000), left: part.winds, ...goes(s, e) }; noise(s, part.sounds?.warns, e); }
	}
	for (const o of now.air) { const was = o.left; o.left -= dt; if (was > 0 && o.left <= 0) lands(s, part, o); }
	now.air = now.air.filter(({ left }) => left > -BITS);
	tips(s, part, now, dt);
}

/** Whatever was in its way gets it, and if nothing is any more, whoever's there does. */
function lands(s: Sim, part: Lobs, o: Lobbed): void {
	const { fight, content } = s, p = fight.player, wall = fight.things.find((t) => t.id === o.on);
	noise(s, part.sounds?.over, o);
	if (wall) { strikeThing(s, wall, 'both', part.knocks); return; }
	if (apart(p, o) < part.reach + HER) hurt(s, o, part.who);
	for (const e of [...fight.growth]) {
		if (e.health <= 0 || content.enemies[e.kind]!.rooted || aloft(s, e) || apart(e, o) >= part.reach + content.enemies[e.kind]!.size / 2) continue;
		e.stun = Math.max(e.stun, STUN);
		hit(s, e, part.damage, { place: true });
	}
}

/** Somebody's still dumping here. */
function tips(s: Sim, part: Lobs, now: Lobbing, dt: number): void {
	if (!part.tips) return;
	const { fight, content } = s, p = fight.player, all = own(s);
	now.gone = [...now.gone.filter((n) => !up(s, all[n]!)), ...all.map((_, n) => n).filter((n) => !now.gone.includes(n) && !up(s, all[n]!))];
	if (!now.tips) {
		if (all.length - now.gone.length >= part.tips.least) return;
		const n = now.gone.find((n) => !near(all[n]!, p, HER));
		if (n !== undefined) { now.tips = { n, left: part.tips.warns }; noise(s, part.sounds?.tips, all[n]!); }
		return;
	}
	if ((now.tips.left -= dt) > 0) return;
	const o = all[now.tips.n]!;
	now.tips = null;
	if (near(o, p, HER)) hurt(s, o, part.who);
	for (const e of [...fight.growth]) if (e.health > 0 && !content.enemies[e.kind]!.rooted && !aloft(s, e) && near(o, e, 2)) { e.stun = Math.max(e.stun, STUN); hit(s, e, part.damage, { place: true }); }
	place(s, o.thing!, o.x, o.y, o.size, null, o.box);
	noise(s, part.sounds?.over, o);
}
/** Whether somewhere's within this much of where one of them goes. */
const near = ({ box }: Own, at: At, by: number): boolean => { const [left, top, right, bottom] = box!; return at.x > left - by && at.x < right + by && at.y > top - by && at.y < bottom + by; };

/** What's on its way there, whoever it was for. */
const falls = (s: Sim, { part, now }: Doing, spot: At): number[] => [
	...now.air.filter((o) => o.left > 0 && apart(spot, o) < part.reach + HER + 2 && !s.fight.things.some((t) => t.id === o.on)).map(({ left }) => left),
	...(now.tips && near(own(s)[now.tips.n]!, spot, HER + 3) ? [now.tips.left] : [])
];
/** Whether somebody walking can't be off the spot by the time one gets there. */
const quick = (part: Lobs, e: At, at: At): boolean => flies(part, e, at) < (part.reach + HER) / SPEED.walk;
/** What's in the air, and what's still held up, if `there` says that one's a danger to somebody standing there. */
const rings = (s: Sim, here: Doing, spot: At, there: (e: Growth, ring: Spot) => boolean): number => (rests(s.fight) ? Infinity : Math.min(Infinity, ...falls(s, here, spot), ...here.now.all.flatMap(({ id, holds }) => {
	const e = holds && s.fight.growth.find((o) => o.id === id);
	return e && there(e, holds) ? [holds.left + flies(here.part, e, spot)] : [];
})));
const inside = ({ part }: Doing, ring: Spot, spot: At): boolean => ring.on === undefined && apart(spot, ring) < part.reach + HER + 2;
/** From near by it's no use walking, so it's anywhere that one can see. From farther off it's only where the ring is. */
export const soon = (s: Sim, here: Doing, spot: At): number => rings(s, here, spot, (e, ring) => spots(s, here.part, e, spot) && (inside(here, ring, spot) || quick(here.part, e, spot)));
/** Somebody who hasn't worked that out only gets out of the ring. */
export const seems = (s: Sim, here: Doing, spot: At): number => rings(s, here, spot, (_, ring) => inside(here, ring, spot));

/** A bit of the floor: which of them might see her there, a step either way, and how many certainly do. */
interface Bit { at: At; might: number[]; does: number }
/** The floor, in squares, and the good places on it: where one of them can see her, or two if that's all there is, near enough to fight it from and with somewhere to step out of its sight. */
interface Floor { key: string; all: Bit[]; edges: (Bit & { e: Growth })[] }
const kept = new WeakMap<Lobs, Floor>();
function floor(s: Sim, part: Lobs, them: Growth[], key: string): Floor {
	const { fight, content } = s, { things } = fight, all: Bit[] = [], edges: Floor['edges'] = [];
	for (let x = WALL + STANDS.edge; x < fight.width - WALL - STANDS.edge; x += STANDS.each) for (let y = fight.top + 8; y < fight.bottom - 4; y += STANDS.each) {
		const at = { x, y };
		if (things.some((t) => content.things[t.kind]!.solid && beside(t, at, OFF)) || them.some((o) => apart(o, at) < content.enemies[o.kind]!.size + OFF)) continue;
		const seen = them.map((o) => STEPS.filter(([dx, dy]) => spots(s, part, o, { x: x + dx, y: y + dy })).length);
		all.push({ at, might: them.filter((_, i) => seen[i]).map(({ id }) => id), does: seen.filter((n) => n === STEPS.length).length });
	}
	for (const bit of all) {
		const e = bit.does && bit.does === bit.might.length ? them.filter(({ id }) => bit.might.includes(id)).reduce((a, b) => (apart(b, bit.at) < apart(a, bit.at) ? b : a)) : undefined;
		if (e && apart(e, bit.at) > STANDS.from && apart(e, bit.at) < STANDS.to && all.some((o) => apart(o.at, bit.at) < STANDS.step && !o.might.some((id) => bit.might.includes(id)))) edges.push({ ...bit, e });
	}
	return { key, all, edges };
}
const least = <T>(all: T[], by: (it: T) => number): T | undefined => all.reduce<{ it?: T; is: number }>((best, it) => { const is = by(it); return is < best.is ? { it, is } : best; }, { is: Infinity }).it;
/** The edge of something, where only one of them can see her. She fights that one from there, and gets something in between when one's got something held up. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { part, now } = here, p = fight.player, all = rests(fight) ? [] : throwers(s, part), key = [...all, ...fight.things].map(({ id, x, y }) => `${id} ${x} ${y}`).join();
	if (!all.length) return [];
	let it = kept.get(part);
	if (it?.key !== key) kept.set(part, (it = floor(s, part, all, key)));
	const far = Math.max(0, ...(s.content.weapons[s.run.weapon]!.stop ?? []).map((w) => ('range' in w ? w.range : STANDS.to)));
	const held = now.all.filter(({ holds, sees }) => holds && holds.left < STANDS.goes && (sees || holds.on !== undefined)).map(({ id }) => id);
	const to = held.length ? least(it.all, (o) => (o.might.some((id) => held.includes(id)) ? Infinity : apart(o.at, p) + o.might.length * STANDS.more)) : least(it.edges, (o) => (apart(o.at, o.e) > far ? FAR : 0) + apart(o.at, p) + (o.might.length - 1) * STANDS.more * 4 + o.e.health / o.e.full * STANDS.to);
	return to ? [{ ...to.at, left: Infinity, ...(!held.length && { wide: STANDS.about }) }] : [];
}
