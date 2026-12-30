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
 * the spot stays where it is, and it's there almost at once. So it only misses somebody who's moving, and the place to stand still is behind something.
 * Anybody within `reach` of it gets it, and growth takes `damage`. A wall in the way gets it instead, and it takes `knocks` off that.
 * Then it needs `every` seconds, or a bit more. None of them lets anything out while they know where she is. When none of them has seen her for a bit, they send something round to look. As she comes in the `first` of the room's
 * nests has something held up already, whether or not it can see her.
 * What stops them wears out, so when there are fewer than `least` of the room's own left standing, somebody tips another one where one used to be, with
 * `warns` seconds' notice.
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

/** The least time one's in the air. Somebody walking is off the spot by then, and somebody who has to see it first isn't. */
const LEAST = 0.34;
/** How different one wait is from the next, and how far apart the first ones are. */
const VARIES = 0.8;
/** How long she can be out of sight before they send anything to look for her. */
const PATIENT = 3;
/** How long there's anything to see of one once it's landed. */
export const BITS = 0.4;
/** How long growth that gets one is down for. */
const STUN = 0.8;
/** How much room she takes up, and how far from her the next one's tipped. */
const HER = 5, CLEAR = 44;
/** How near one she'd stand to fight it and how far off, how closely she looks for somewhere, how far that can be from where she'd hide, how far from the ends of the room, how long before it lets go she's off, and how near will do for a weapon that's no good standing still. How far off anything solid she keeps, and how far in she goes or out. */
const STANDS = { from: 40, to: 100, each: 8, step: 26, edge: 8, goes: 0.8, about: 26 }, OFF = 8, STEPS = [[6, 0], [-6, 0], [0, 6], [0, -6]] as const;

type Own = Room['things'][number];
/** Which of the room's own things wear out. */
export const piles = (c: FightContent, r: Room): Own[] => r.things.filter((t) => { const it = c.things[t.thing ?? '']; return !!t.box && !!it?.health && !!it.stops?.includes('shots'); });
export const own = (s: Sim): Own[] => piles(s.content, s.content.rooms[s.fight.room]!);
const up = ({ fight }: Sim, o: Own): boolean => fight.things.some((t) => t.kind === o.thing && t.x === o.x && t.y === o.y && t.health! > 0);

export function wrong(c: FightContent, { who, tips, first, winds, reach, speed, sees }: Lobs, r: Room | null): string[] {
	if (!r) return ['what lobs things does it in a room, and not along a stretch of line.'];
	const e = c.enemies[who];
	return [
		...(!e ? [`it's ${who} that lobs things, and there's no content/enemies/${who}.json.`] : e.rooted ? [] : [`its ${who} has to be rooted, or it would walk round whatever's in the way.`]),
		...((reach + HER) / SPEED.walk > LEAST ? ['somebody walking wouldn\'t be off the spot before it lands.'] : []),
		...(first !== undefined && first >= (r.nests?.at?.length ?? 0) ? ['the first to lob something isn\'t one of the room\'s nests.'] : []),
		...(tips && piles(c, r).length < tips.least ? [`it tips another once there are fewer than ${tips.least} that stop them, and there were never that many.`] : []),
		...(winds <= 0 || speed <= 0 || sees <= 0 ? ['what lobs things needs time to, and to see her.'] : [])
	];
}

export const begins = (_: Lobs, lit: boolean): Lobbing => ({ all: [], air: [], begun: lit, unseen: 0, gone: [], tips: null });

/** Whether it can see somebody standing there. */
export const spots = (s: Sim, part: Lobs, e: At, at: At): boolean => apart(e, at) < part.sees && !parted(s, e, at);
const throwers = (s: Sim, part: Lobs): Growth[] => s.fight.growth.filter((e) => e.kind === part.who && e.health > 0 && !e.asleep);
/** Where one would land if it let go now: on her, or on whatever's in between. */
function goes(s: Sim, e: At): Spot {
	const { player: p } = s.fight, wall = between(s, e, p);
	return wall ? { x: e.x + (p.x - e.x) * wall.at, y: e.y + (p.y - e.y) * wall.at, on: wall.t.id } : { x: p.x, y: p.y };
}
/** How long it takes to get there. */
const flies = (part: Lobs, from: At, to: At): number => Math.max(LEAST, apart(from, to) / part.speed);

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, run } = s, p = fight.player;
	if (frozen(fight)) return;
	if (rests(fight) || fight.over) { Object.assign(now, { all: [], air: [], tips: null }); return; }
	const all = throwers(s, part);
	now.all = all.map((e, i) => now.all.find(({ id }) => id === e.id) ?? { id: e.id, left: 0.5 + (i + random(run)) * VARIES, sees: false });
	if (!now.begun) { now.begun = true; const at = part.first === undefined ? undefined : now.all[part.first]; if (at) { at.holds = { look: Math.floor(random(run) * 1000), left: part.winds, ...goes(s, all[part.first!]!) }; noise(s, part.sounds?.warns, all[part.first!]!); } }
	now.unseen = all.some((e) => spots(s, part, e, p)) ? 0 : now.unseen + dt;
	for (const [i, e] of all.entries()) {
		const at = now.all[i]!;
		// It doesn't spit as well.
		e.second = Math.max(e.second, 1);
		at.sees = spots(s, part, e, p);
		if (now.unseen < PATIENT) e.timer += dt;
		if (e.stun > 0 || shutIn(s, e)) continue;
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
		const n = now.gone.find((n) => !near(all[n]!, p, CLEAR));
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
/** The rings that are still going along with her, from whichever of them `sees` the spot. */
const rings = (s: Sim, here: Doing, spot: At, sees: (e: Growth) => boolean): number => (rests(s.fight) ? Infinity : Math.min(Infinity, ...falls(s, here, spot), ...here.now.all.flatMap(({ id, holds }) => {
	const e = holds && holds.on === undefined && apart(spot, holds) < here.part.reach + HER + 2 ? s.fight.growth.find((o) => o.id === id) : undefined;
	return e && sees(e) ? [holds!.left + LEAST] : [];
})));
/** What gets her out from under one is moving, or having something in between. */
export const soon = (s: Sim, here: Doing, spot: At): number => rings(s, here, spot, (e) => spots(s, here.part, e, spot));
/** Somebody who hasn't worked that out only moves. */
export const seems = (s: Sim, here: Doing, spot: At): number => rings(s, here, spot, () => true);

/** The floor, in squares, with who can see each one: where only one can, near enough to fight it from and with somewhere to step out of its sight, and where nobody can. */
interface Floor { key: string; edges: { at: At; e: Growth }[]; hidden: At[] }
const kept = new WeakMap<Lobs, Floor>();
function floor(s: Sim, part: Lobs, all: Growth[], key: string): Floor {
	const { fight, content } = s, { things } = fight, alone: Floor['edges'] = [], hidden: At[] = [];
	for (let x = WALL + STANDS.edge; x < fight.width - WALL - STANDS.edge; x += STANDS.each) for (let y = fight.top + 8; y < fight.bottom - 4; y += STANDS.each) {
		const at = { x, y }, by = all.filter((o) => spots(s, part, o, at));
		if (by.length > 1 || things.some((t) => content.things[t.kind]!.solid && beside(t, at, OFF)) || all.some((o) => apart(o, at) < content.enemies[o.kind]!.size + OFF)) continue;
		// Well in or well out, and not on the line between.
		if (!STEPS.every(([dx, dy]) => all.every((o) => spots(s, part, o, { x: x + dx, y: y + dy }) === (o === by[0])))) continue;
		if (!by[0]) hidden.push(at);
		else if (apart(at, by[0]) > STANDS.from && apart(at, by[0]) < STANDS.to) alone.push({ at, e: by[0] });
	}
	return { key, hidden, edges: alone.filter(({ at }) => hidden.some((o) => apart(o, at) < STANDS.step))};
}
const nearest = (all: At[], to: At): At | undefined => all.reduce<At | undefined>((best, o) => (!best || apart(o, to) < apart(best, to) ? o : best), undefined);
/** The edge of something, where only one of them can see her. She fights that one from there, and steps in behind when it's got something held up. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { part, now } = here, p = fight.player, all = rests(fight) ? [] : throwers(s, part), key = [...all, ...fight.things].map(({ id, x, y }) => `${id} ${x} ${y}`).join();
	if (!all.length) return [];
	let it = kept.get(part);
	if (it?.key !== key) kept.set(part, (it = floor(s, part, all, key)));
	const held = now.all.some(({ holds, sees }) => holds && holds.left < STANDS.goes && (sees || holds.on !== undefined)), way = (o: { at: At; e: Growth }) => apart(o.at, p) + o.e.health / o.e.full * STANDS.to;
	const to = held ? nearest(it.hidden, p) : it.edges.reduce<Floor['edges'][number] | undefined>((best, o) => (!best || way(o) < way(best) ? o : best), undefined)?.at;
	return to ? [{ ...to, left: Infinity, ...(!held && { wide: STANDS.about }) }] : [];
}
