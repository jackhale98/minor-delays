import { fields, maybe, more, number, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * Whatever's finished off comes up as a mushroom, taller than she is, where it fell, but never over her. Walk or dash into the stem of one and it puffs. With any of that in
 * between, nobody sees farther than they could reach. She has a lamp, so she still sees what's within `sees` of her, and growth only sees her
 * within `near`. Whatever's lost her stays about where it was and looks around, spits at nothing, and takes `times` over from a hit it can't see
 * coming. Growth goes round them, and never sets one off. With `most` up, the oldest shrivels when there's another.
 */
export interface Sprouts { do: 'sprouts'; /** The most there can be at once. The oldest goes when there's one more. */ most: number; /** How near another one can come up. */ apart: number; grows: number; /** How far a puff goes, and for how long. */ reach: number; lasts: number; sees: number; near: number; times: number; /** How much of its pace growth has in there, once it's lost her. */ pace: number; /** And one for a hit it can't see coming. */ sounds?: Noises & { hits?: string } }
export interface Cap extends At { id: number; age: number; /** For how many seconds it's been on its way out, once there's one too many. */ goes?: number }
export interface Puff extends At { age: number }
/** What's up, what's in the air, who she can't see, and where each of whoever can't see her was when it lost her. */
export interface Sprouted { ids: number; caps: Cap[]; puffs: Puff[]; hid: number[]; lost: { id: number; x: number; y: number }[]; /** How long until a hit out of it is heard again. */ hush: number; /** The lights have come on. */ lit?: boolean }
export type Doing = Always<Sprouts, Sprouted>;

export const shape = { most: more, apart: more, grows: more, reach: more, lasts: more, sees: more, near: number, times: number, pace: more, sounds: maybe(fields<NonNullable<Sprouts['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), hits: maybe(word) })) };
export function wrong(_: FightContent, { sees, near, reach, times }: Sprouts, r: Room | null): string[] {
	if (!r) return ['it\'s for a room, and not a stretch of line.'];
	return [...(near >= sees ? ['she has a lamp, so she sees farther in it than growth does.'] : []), ...(sees > reach ? ['she can\'t see all the way out of a puff.'] : []), ...(times < 1 ? ['a hit nobody saw coming counts for more, and not less.'] : [])];
}
/** It never hurts her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How near the stem of one she is when she's bumped it, and how far up from its foot that goes. Its cap's over her head. */
export const BUMPS = 13, STEM = 18;
/** How long there's only something stirring in the straw. It doesn't come up while it'd be over her, or she'd be in it: this far to each side of her, and from this far behind her. */
export const STIRS = 0.45, HERS = { beside: 24, behind: 16 };
/** How long a puff takes to get as big as it does, how long it gets thinner for before it goes, which is for her to see, how fast it goes then, and how long a mushroom that's had its time takes to shrivel. */
export const SWELLS = 0.35, THINS = 1, GOES = 0.25, SHRIVELS = 1;
/** The least time from one hit that counts for more being heard to the next. */
const HUSH = 0.16;
/** How far it keeps from the ends of the room, and from the way out and whatever else she'd stop at. */
const EDGE = 18, STAIRS = 30;
/** One doesn't come up in front of a nest either, where its cap would be over the nest's eyes. It's this far to one side, if it's less than that far down the room from it. */
const BESIDE = 32, BEFORE = 46;
/** How far apart it looks along a line for anything in the way. */
const LOOKS = 5;
/** How far round where it was something looks, and how fast. */
const ROUND = { far: 14, fast: 1.3 };

const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
/** How big a puff is now. */
export const wide = ({ reach, lasts }: Sprouts, { age }: Puff): number => reach * Math.max(0, Math.min(1, age / SWELLS, (lasts - age) / GOES));
/** How thick it is. */
export const thick = ({ lasts }: Sprouts, { age }: Puff): number => Math.max(0, Math.min(1, (lasts - age) / THINS));
/** Whether one there would be over her. */
const over = (at: At, p: At): boolean => Math.abs(at.x - p.x) < HERS.beside && at.y > p.y - HERS.behind && at.y < p.y + BEFORE;
const bumped = (c: At, p: At): boolean => Math.hypot(c.x - p.x, Math.max(c.y - STEM - p.y, p.y - c.y, 0)) < BUMPS;
const inside = ({ part, now }: Doing, at: At): boolean => now.puffs.some((p) => far(p, at) < wide(part, p));
/** Whether there's any of it between two spots. */
export function smoky(here: Doing, a: At, b: At): boolean {
	if (!here.now.puffs.length) return false;
	const n = Math.max(1, Math.ceil(far(a, b) / LOOKS));
	for (let i = 0; i <= n; i++) if (inside(here, { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n })) return true;
	return false;
}

export const begins = (): Sprouted => ({ ids: 1, caps: [], puffs: [], hid: [], lost: [], hush: 0 });
/** They're still up when she's been out and come back. What was in the air isn't. */
export const back = ({ now }: Doing): Sprouted => ({ ids: now.ids, caps: now.caps, puffs: [], hid: [], lost: [], hush: 0 });

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player;
	for (const c of now.caps) {
		if (c.age > STIRS || c.age + dt <= STIRS || !over(c, p)) c.age += dt;
		if (c.goes !== undefined) c.goes += dt;
		if (c.age > part.grows && c.goes === undefined && bumped(c, p)) { now.puffs.push({ x: c.x, y: c.y, age: 0 }); c.goes = 0; noise(s, part.sounds?.over, c); }
	}
	now.caps = now.caps.filter((c) => !(c.goes! >= SHRIVELS));
	for (const o of now.puffs) o.age += dt;
	now.puffs = now.puffs.filter((o) => o.age < part.lasts);
	// Everybody gets to see the lights come on.
	if (rests(fight) && !now.lit) Object.assign(now, { puffs: [], lit: true });
	now.hush = Math.max(0, now.hush - dt);
	const was = new Map(now.lost.map((l) => [l.id, l]));
	now.hid = []; now.lost = [];
	if (!now.puffs.length || rests(fight)) return;
	for (const e of fight.growth) if (e.health > 0 && !e.asleep && smoky(here, p, e)) {
		const d = far(p, e) - s.content.enemies[e.kind]!.size;
		if (d > part.sees) now.hid.push(e.id);
		if (d > part.near) now.lost.push(was.get(e.id) ?? { id: e.id, x: e.x, y: e.y });
	}
}
/** Whoever's gone this moment leaves one behind, and whoever's been hit out of the dust says so. */
export function counts(s: Sim, { part, now }: Doing): void {
	const { fight } = s;
	const hard = now.hush > 0 ? undefined : fight.happened.find((h) => h.type === 'hit' && h.weak);
	if (hard?.type === 'hit') { now.hush = HUSH; noise(s, part.sounds?.hits, hard); }
	for (const h of fight.happened) if (h.type === 'die') {
		const at = { x: Math.max(EDGE, Math.min(fight.width - EDGE, h.x)), y: Math.max(fight.top + 4, Math.min(fight.bottom - 2, h.y)) };
		if (over(at, fight.player)) at.x = fight.player.x + (at.x < fight.player.x ? -HERS.beside : HERS.beside);
		for (const e of fight.growth) if (e.health > 0 && s.content.enemies[e.kind]!.rooted && at.y > e.y - 4 && at.y < e.y + BEFORE && Math.abs(at.x - e.x) < BESIDE) at.x = e.x + (at.x < e.x ? -BESIDE : BESIDE);
		if (now.caps.some((c) => far(c, at) < part.apart) || s.content.rooms[fight.room]!.uses?.some((u) => far(u, at) < STAIRS) || fight.things.some(({ box: b }) => b && at.x > b[0] - 6 && at.x < b[2] + 6 && at.y > b[1] - 2 && at.y < b[3] + 6)) continue;
		now.caps.push({ id: now.ids++, ...at, age: 0 });
		noise(s, part.sounds?.comes, at);
		const all = now.caps.filter((c) => c.goes === undefined);
		if (all.length > part.most) all[0]!.goes = 0;
	}
}

export const aims = (_: Sim, { now }: Doing, e: Growth): number => (now.hid.includes(e.id) ? -1 : 0);
export const softens = (_: Sim, { part, now }: Doing, e: Growth): number => (now.lost.some((l) => l.id === e.id) ? part.times : 1);
export const slows = (_: Sim, here: Doing, e: Growth): number => (here.now.lost.some((l) => l.id === e.id) && inside(here, e) ? here.part.pace : 1);
/** Nobody can see to spit at her, or come at her. One that's made up its mind already goes through with it. */
export const misses = ({ now }: Doing, e: Growth): boolean => now.lost.some((l) => l.id === e.id);
export function wants(s: Sim, { now }: Doing, e: Growth): At | null {
	const at = now.lost.find((l) => l.id === e.id), { rooted } = s.content.enemies[e.kind]!;
	if (!at || rooted || e.stage > 0 || aloft(s, e)) return null;
	return far(at, e) > ROUND.far ? { x: at.x, y: at.y } : { x: at.x + Math.cos(e.phase * ROUND.fast + e.id) * ROUND.far, y: at.y + Math.sin(e.phase * ROUND.fast + e.id) * ROUND.far * 0.6 };
}
export const leads = (e: Growth, { now }: Doing): boolean => now.lost.some((l) => l.id === e.id);

/** How far off a nest she stands to hit it in the dark of one, past its edge. */
const STANDS = 24;
/** One with somebody this near it isn't worth running at. */
const CROWDED = 14;
/** Into one that's up beside a nest, and then right up to that nest for as long as it can't see her. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, p = s.fight.player;
	return s.fight.growth.filter((e) => e.health > 0 && !e.asleep && s.content.enemies[e.kind]!.rooted).flatMap((e): Help[] => {
		const gets = s.content.enemies[e.kind]!.size + STANDS;
		const puff = now.puffs.find((o) => far(o, e) < part.reach + gets && o.age < part.lasts - THINS);
		if (puff) { const d = far(puff, e) || 1; return [{ x: e.x + (puff.x - e.x) / d * gets, y: e.y + (puff.y - e.y) / d * gets, left: part.lasts - THINS - puff.age, about: true }]; }
		return now.caps.filter((c) => c.age > part.grows && c.goes === undefined && far(c, e) < part.reach + gets - 10 && far(c, p) < 170 && !s.fight.growth.some((o) => o.health > 0 && !o.asleep && far(o, c) < s.content.enemies[o.kind]!.size + CROWDED)).map((c) => ({ x: c.x, y: c.y, left: Infinity, close: 4 }));
	}).sort((a, b) => Number(!!b.about) - Number(!!a.about) || far(a, p) - far(b, p)).slice(0, 1);
}
