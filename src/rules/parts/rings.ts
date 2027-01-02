import { fields, list, maybe, more, number, share, whole, word } from '../../content/shape.ts';
import type { FightContent, Found, Room } from '../content.ts';
import { bring, mix, roomy } from '../growth.ts';
import { clamp, frozen, hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

export type At = { x: number; y: number };
/**
 * A row of `many` pipes hangs behind the track along the top of the room, `from` here `to` there, with a hammer by each. Any of the `levers` swings the hammers, and they swing by themselves from then on, there and back in `period` seconds, a bit less each time.
 * A push as the lever gets to her end swings them further. One at any other time takes some of it away. It's the first push in each swing that counts. Once they swing far enough they hit the pipes.
 *
 * Every `each` seconds `crowd` growth comes over the track, and one more of them every `grows` times, straight across from wherever she is. Whatever goes by a pipe that's being hit is rung by it: it hums for `hums` seconds, which does it `hurts` damage a second. Each one that
 * brushes against a nest rings that as well, for `nests` damage, and it hums for `holds` seconds. So all of them walking into it is worth a lot more than one going by. There's no harm in touching one that hums. A nest keeps its door shut, and what hits it then does only this `shut` share of what it would. One that hums has it shaken open: it lets nothing out, then or for `quiets` seconds after, and hits count `times` over. So she wants one in between her and the pipes.
 */
export interface Rings { do: 'rings'; /** What the pipes, hammers and levers are drawn with. */ draws: string; from: number; to: number; many: number; levers: At[]; period: number; fades: number; first: number; each: number; warns: number; crowd: number; grows: number; hums: number; hurts: number; nests: number; holds: number; quiets: number; shut: number; times: number; joins?: ({ enemy: string } & Found)[]; button: string; hint?: string; /** What each pipe sounds like, from the longest. */ notes: string[]; sounds?: Noises & { knocks?: string; opens?: string } }
/** How far they swing, out of 1, and how long since the lever was last at her end. Whether she's pushed it this time, what came of the last push and how long ago. The seconds until the next lot are over, how many lots there have been, and where they cross, once that's settled. Who hums, for how long and which pipe it got it from, and the nests it's rung already, and how long ago each pipe rang, which is less than nothing if it's about to. */
export interface Ringing { swing: number; at: number; pushed: boolean; last: { good: boolean; ago: number } | null; wait: number; turn: number; lane: number | null; hums: { id: number; left: number; pipe: number; gave: number[] }[]; rang: number[] }
export type Doing = Always<Rings, Ringing>;

const spot = fields<At>({ x: number, y: number });
export const shape = {
	draws: word, from: number, to: number, many: whole, levers: list(spot, 1), period: more, fades: more, first: more, each: more, warns: more, crowd: whole, grows: more, hums: more, hurts: more, nests: more, holds: more, quiets: more, shut: share, times: more,
	joins: maybe(list(fields<{ enemy: string } & Found>({ enemy: word, share: more, perMinute: maybe(more), minutes: maybe(more), orRide: maybe(more), wait: maybe(more) }))), button: word, hint: maybe(word), notes: list(word, 1),
	sounds: maybe(fields<NonNullable<Rings['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), knocks: maybe(word), opens: maybe(word) }))
};
export const wrong = (c: FightContent, { from, to, levers, joins = [] }: Rings, r: Room | null): string[] => (!r ? ['its pipes are in a room, and not along a stretch of line.'] : [
	...(from < 12 || to > r.width - 12 || to - from < 60 ? ['its pipes don\'t fit along the track.'] : []),
	...levers.filter(({ x, y }) => x < 20 || x > r.width - 20 || y < r.top || y > r.bottom - 10).map(({ x, y }) => `there's no getting to its lever at ${x}, ${y}.`),
	...joins.filter(({ enemy }) => !Object.hasOwn(c.enemies, enemy)).map(({ enemy }) => `"${enemy}" comes across, and there's no content/enemies/${enemy}.json.`)
]);
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** How near a lever she can push it from: to the side, in front and behind. */
export const NEAR = { wide: 26, deep: 30, up: 8 };
/** How far they have to swing to hit the pipes, how far the first push swings them, what each good one adds, and what a bad one takes. Below `still` they may as well be hanging there. */
export const SWING = { rings: 0.5, first: 0.36, good: 0.28, bad: 0.14, still: 0.12 };
/** How long either side of the lever being at her end is a good push. */
export const GOOD = 0.3;
/** How close is brushing against something, past the two of them touching. How far apart they come across. */
const BRUSH = 6, APART = 11;
/** With the lights on they ring for her: every other pipe one way and the rest on the way back, this long after each other. */
const RUNS = 0.09;
/** Where so many of them come over, if that's the middle of it. */
export const spread = (lane: number, many: number): number[] => Array.from({ length: many }, (_, i) => lane + (i - (many - 1) / 2) * APART);
/** How near she has to be for her to shoot at somebody that's humming, which she'd rather leave to it. */
const LEAVE = 34;
/** How far behind a nest is a good place to have it in the way. */
const BEHIND = 50;

export const begins = ({ first, many }: Rings): Ringing => ({ swing: 0, at: 0, pushed: false, last: null, wait: first, turn: 0, lane: null, hums: [], rang: Array.from({ length: many }, () => 99) });
export const back = ({ part, now }: Doing, away: number): Ringing => ({ ...begins(part), swing: Math.max(0, now.swing - part.fades * away), at: (now.at + away) % part.period });

/** Seconds from the nearest time it's at her end. */
export const off = ({ part, now }: Doing): number => Math.min(now.at, part.period - now.at);
export const sounding = ({ now }: Pick<Doing, 'now'>): boolean => now.swing >= SWING.rings;
export const pipeAt = ({ from, to, many }: Rings, x: number): number => clamp(Math.floor((x - from) / (to - from) * many), 0, many - 1);
export const hum = ({ now }: Pick<Doing, 'now'>, e: Growth) => now.hums.find((h) => h.id === e.id);

/** How many are in the next lot. */
export const manyOf = ({ part, now }: Doing): number => part.crowd + Math.floor(now.turn / part.grows);

/** Hurts one without it showing as a hit, since what shows is that it hums. */
function wears(s: Sim, e: Growth, damage: number): void { if (e.health > damage) e.health -= damage; else hit(s, e, damage, { place: true }); }

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s;
	if (now.last) now.last.ago += dt;
	now.rang = now.rang.map((ago, i) => { if (ago < 0 && ago + dt >= 0) noise(s, part.notes[i], { x: part.from + (i + 0.5) * (part.to - part.from) / part.many, y: fight.top }); return ago + dt; });
	const was = now.at;
	now.at = (now.at + dt) % part.period;
	// Halfway round is when one swing's over and the next begins.
	if (was < part.period / 2 && now.at >= part.period / 2) now.pushed = false;
	now.swing = Math.max(0, now.swing - part.fades * dt);
	// Every time the hammers land, all of it sounds.
	const lands = was > now.at ? 1 : was < part.period / 2 && now.at >= part.period / 2 ? 0 : null;
	if (sounding(here) && lands !== null) {
		noise(s, part.sounds?.comes, { x: (part.from + part.to) / 2, y: fight.top });
		if (rests(fight)) now.rang = now.rang.map((ago, i) => (i % 2 === lands ? -0.001 - Math.floor((lands ? i : part.many - 1 - i) / 2) * RUNS : ago));
	}
	if (rests(fight)) { Object.assign(now, { hums: [], lane: null }); return; }
	if (frozen(fight)) return;
	const size = (e: Growth) => content.enemies[e.kind]!.size;
	// A nest takes it up from whoever brings it over, and none of the others do, or it'd be all over the room wherever she stood.
	for (const h of [...now.hums]) {
		const e = fight.growth.find((g) => g.id === h.id);
		if (!e || e.nest || e.health <= 0) continue;
		for (const o of fight.growth) if (o.nest && o.health > 0 && !h.gave.includes(o.id) && Math.hypot(o.x - e.x, o.y - e.y) < size(o) + size(e) + BRUSH) {
			const on = hum(here, o);
			h.gave.push(o.id);
			if (on) Object.assign(on, { left: part.holds, pipe: h.pipe });
			else {
				// Its door's shaken open, all at once.
				now.hums.push({ id: o.id, left: part.holds, pipe: h.pipe, gave: [] });
				say(s, { type: 'slam', id: o.id, kind: o.kind, x: o.x, y: o.y, on: o.id, took: Math.min(part.nests, o.health) / o.full });
				noise(s, part.sounds?.opens, o);
			}
			wears(s, o, part.nests);
			noise(s, part.notes[h.pipe], o);
		}
	}
	now.hums = now.hums.filter((h) => {
		const e = fight.growth.find((g) => g.id === h.id);
		h.left -= dt;
		if (!e || e.health <= 0) return false;
		if (e.nest) for (const wait of ['timer', 'second'] as const) e[wait] = Math.max(e[wait], part.quiets);
		if (h.left <= 0) return false;
		const times = Math.floor((h.left + dt) * 4) - Math.floor(h.left * 4);
		// It shakes them to bits without a mark on them, until the last of it.
		if (times && !e.nest) wears(s, e, part.hurts / 4 * times);
		return e.health > 0;
	});
	now.wait -= dt;
	if (now.lane === null && now.wait < part.warns) noise(s, part.sounds?.warns, fight.player);
	// It's wherever she is, until just before.
	if (now.wait < part.warns && now.wait > 0.5) now.lane = clamp(fight.player.x, part.from + APART, part.to - APART);
	if (now.wait > 0) return;
	const lane = now.lane ?? clamp(fight.player.x, part.from + APART, part.to - APART), loud = sounding(here), many = manyOf(here);
	for (const x of spread(lane, many)) {
		if (!roomy(s, 4)) break;
		const kind = pick(s.run, mix(s, part.joins).filter(([id]) => !content.enemies[id]!.needs && !content.enemies[id]!.rooted && !content.enemies[id]!.harmless));
		if (!kind) break;
		const e = bring(s, kind, x, fight.top + 3, {}, 0), pipe = pipeAt(part, x);
		if (loud) { now.hums.push({ id: e.id, left: part.hums, pipe, gave: [] }); now.rang[pipe] = 0; noise(s, part.notes[pipe], e); }
	}
	Object.assign(now, { wait: part.each, turn: now.turn + 1, lane: null });
}

/** They're shaking too hard to do anything to her. */
export const tame = (here: Doing, e: Growth): boolean => !!hum(here, e);
/** With its door shut a nest hardly feels it. */
export const softens = (s: Sim, here: Doing, e: Growth): number => (!e.nest || rests(s.fight) ? 1 : hum(here, e) ? here.part.times : here.part.shut);
/** It isn't worth a shot at one that hums, unless it's right there. */
export const aims = (s: Sim, here: Doing, e: Growth): number => (!e.nest && hum(here, e) && Math.hypot(e.x - s.fight.player.x, e.y - s.fight.player.y) > LEAVE ? -1 : 0);

export const offers = ({ fight }: Sim, { part }: Doing): At | null => (fight.over ? null : part.levers.find((l) => Math.abs(fight.player.x - l.x) < NEAR.wide && fight.player.y > l.y - NEAR.up && fight.player.y < l.y + NEAR.deep) ?? null);
export function pressed(s: Sim, here: Doing): void {
	const { part, now } = here;
	if (!offers(s, here)) return;
	if (now.swing < SWING.still) Object.assign(now, { swing: SWING.first, at: 0, pushed: true, last: { good: true, ago: 0 } });
	else if (now.pushed) return;
	else {
		const good = off(here) <= GOOD;
		// Whatever she does to it before it's halfway back is still to do with the last time.
		Object.assign(now, { swing: clamp(now.swing + (good ? SWING.good : -SWING.bad), 0, 1), pushed: true, last: { good, ago: 0 } });
	}
	noise(s, now.last!.good ? part.sounds?.over : part.sounds?.knocks, s.fight.player);
}
/** The button's filled in when it's time, and only an outline the rest of the swing. */
export const quiet = (_: Sim, here: Doing): boolean => here.now.swing >= SWING.still && (here.now.pushed || off(here) > GOOD);
/** The pipes hang where the board does. */
export const high = true;
export const worth = (s: Sim, here: Doing): boolean => !!offers(s, here) && (here.now.swing < SWING.still || (!here.now.pushed && here.now.swing < 0.95 && here.now.at < 0.1));
/** At a lever until they're swinging well, and then with a nest between her and where they cross. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, { player: p } = fight;
	if (rests(fight)) return [];
	if (now.swing < (offers(s, here) ? 0.92 : 0.66)) return part.levers.map((l) => ({ x: l.x, y: l.y + 12, left: Infinity, wide: 16 })).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 1);
	return fight.growth.filter((e) => e.nest && e.health > 0).map((e) => {
		const from = { x: clamp(e.x, part.from + APART, part.to - APART), y: fight.top }, d = Math.max(1, Math.hypot(e.x - from.x, e.y - from.y));
		return { x: clamp(e.x + (e.x - from.x) / d * BEHIND, 14, fight.width - 14), y: clamp(e.y + (e.y - from.y) / d * BEHIND, fight.top + 10, fight.bottom - 6), left: Infinity, wide: 16 };
	}).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 1);
}
