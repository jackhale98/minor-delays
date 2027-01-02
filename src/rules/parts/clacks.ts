import { fields, maybe, more, number, share, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { fixing } from '../finds.ts';
import { bring } from '../growth.ts';
import { hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * A row of `many` boxes hung side by side over the track, each `wide` across, from `x` on, with a post at each end. Growth wants the lids off and isn't after her at all. It goes up the nearer post, which takes `climbs` seconds,
 * walks along the tops to the nearest box that's shut and has nobody on it, and has the lid off in `opens`. Nothing of hers gets to it up there. Then it comes down, and it's after her. Once there's no box left for the rest to want, they are too, a few at a time.
 * She can push the row, toward whichever end she's nearer, from anywhere under it. Every lid drops shut, everybody up there slides one box along, and whoever was on the last one is thrown off onto the platform. The fall takes `falls` of all the health it has, and it doesn't hold that against her. They're down for `dazes` seconds,
 * and everything hurts them `times` over till they're up. Then they want another go at it. It's `settles` seconds before she can push it again.
 * Only whoever's hurt is after her from then on. If it's a nest, so are the nearest `calls.many` on the floor within `calls.reach` of it, and it's `calls.rests` seconds before it gets any more. They stop and look round for `turns` seconds first. A lid coming off brings more of them running, and whoever had it off is `gets.health` of themselves stronger and `gets.speed` times as fast.
 * A nest that's lost `slams.at` of all it had since it last did slams its door and keeps it shut for `slams.stays` seconds. Nothing gets in or out of it until then, and she can't aim at it. A push knocks every shut one open, so that's what there is to do about it.
 * There's something to find on every box, for her. It goes with the lid, and she gets whatever's still there once the lights are on. `usual` of them come to what she'd get for seeing to trouble at a lit station as far out as this.
 */
export interface Clacks { do: 'clacks'; x: number; many: number; wide: number; climbs: number; opens: number; settles: number; dazes: number; falls: number; times: number; calls: { reach: number; many: number; rests: number }; turns: number; slams: { at: number; stays: number }; gets: { health: number; speed: number }; /** Who the noise of a lid coming off brings in, from both ends of the platform. They're after her from the start. */ brings: { enemy: string; many: number }; /** Who's there as she comes in: so many at the lids and so many on the floor. */ first: { enemy: string; up: number; floor: number }; usual: number; button: string; hint?: string; sounds?: Noises }
export interface Row {
	/** How far up each lid is, from 0 to 1. At 1 it's off. */ lids: number[];
	/** Who's up there: on which box or on their way to it, how far along, and how much of the climb is left. */ up: { id: number; box: number; x: number; climb: number }[];
	/** Whoever's after her. */ cross: number[]; /** What everybody had a moment ago. */ had: [number, number][];
	/** Who's on their back, and for how long. */ dazed: { id: number; left: number }[]; /** Who's just turned, and has still to come. */ turned: { id: number; left: number }[]; /** Who has what, by the box it came out of. */ has: { id: number; box: number }[];
	/** What each nest had when it was last open, how long it's shut for, and how long until it gets anybody else. */ nests: { id: number; had: number; left: number; calls: number }[];
	/** How many seconds until it hangs still, which way it went, and how many she's thrown off. */ left: number; way: -1 | 1; thrown: number; /** Whether the ones who were here first are. */ came?: boolean; /** With no box left, how long until the next few of them turn. */ bored?: number; /** How long the lights have been on, until she has what was still on the boxes. */ lit?: number; /** Whether she has it. */ paid?: true;
}
export type Doing = Always<Clacks, Row>;

export const shape = { x: number, many: whole, wide: whole, climbs: more, opens: more, settles: more, dazes: more, falls: share, times: more, calls: fields<Clacks['calls']>({ reach: more, many: whole, rests: more }), turns: more, slams: fields<Clacks['slams']>({ at: more, stays: more }), gets: fields<Clacks['gets']>({ health: more, speed: more }), brings: fields<Clacks['brings']>({ enemy: word, many: whole }), first: fields<Clacks['first']>({ enemy: word, up: whole, floor: whole }), usual: more, button: word, hint: maybe(word), sounds };
export const wrong = (_: FightContent, { x, many, wide }: Clacks, r: Room | null): string[] => (!r ? ['it\'s something in a room, and not a stretch of line.'] : x - OUT < 0 || x + many * wide + OUT > r.width ? ['the row doesn\'t fit in there.'] : []);
export const spares = true;
export const soon = (): number => Infinity;

/** How far past the last box the post is, how fast they walk along the tops, and how far down the platform they get up and down. */
const OUT = 13, WALKS = 44, FOOT = 24;
/** Where they land: how far past the end, and how far down the platform. */
export const LANDS = { out: 12, down: 42 };
/** How long after the lights come on she has them. */
export const GETS = 1.5;
/** How far down the platform she can push it from. */
export const REACH = 30;
const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
export const middle = ({ x, wide }: Clacks, box: number): number => x + (box + 0.5) * wide;
export const posts = ({ x, many, wide }: Clacks): [number, number] => [x - OUT, x + many * wide + OUT];
const nearer = (part: Clacks, x: number): number => { const [a, b] = posts(part); return Math.abs(a - x) < Math.abs(b - x) ? a : b; };
const calm = (s: Sim, { now }: Doing, e: Growth): boolean => e.health > 0 && !e.asleep && !now.cross.includes(e.id) && !s.content.enemies[e.kind]!.rooted;
/** The nearest box to there that's shut and that nobody's on. */
const free = ({ part, now }: Doing, x: number): number => now.lids.map((lid, i) => ({ i, d: lid < 1 && !now.up.some((u) => u.box === i) ? Math.abs(middle(part, i) - x) : Infinity })).reduce((a, b) => (b.d < a.d ? b : a), { i: -1, d: Infinity }).i;

export const begins = ({ many }: Clacks, lit: boolean): Row => ({ lids: Array<number>(many).fill(0), up: [], cross: [], had: [], dazed: [], turned: [], has: [], nests: [], left: 0, way: 1, thrown: 0, ...(lit && { paid: true }) });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, { growth } = fight;
	if (rests(fight) || fight.over) { for (const u of now.up) { const e = growth.find((g) => g.id === u.id); if (e) e.under = false; } now.up = []; now.lids = now.lids.map((lid) => (lid < 1 ? 0 : 1)); if (fight.over === 'lit' && !now.paid) pays(s, here, dt); return; }
	if (!now.came) {
		now.came = true;
		// A platform with nobody living on it is left alone.
		const { enemy } = part.first, [up, floor] = fight.nests ? [part.first.up, part.first.floor] : [0, 0];
		for (let i = 0; i < up; i++) { const box = i % 2 ? part.many - 1 - (i >> 1) : i >> 1, e = bring(s, enemy, middle(part, box), fight.top + FOOT); e.under = true; now.up.push({ id: e.id, box, x: e.x, climb: 0 }); now.lids[box] = 0.45 - i * 0.15; }
		for (let i = 0; i < floor; i++) bring(s, enemy, fight.width * (i + 1) / (floor + 1), fight.top + 22 + (i % 2) * 18);
	}
	now.left = Math.max(0, now.left - dt);
	const had = new Map(now.had);
	const turns = (o: Growth): void => {
		if (o.under || now.cross.includes(o.id)) return;
		now.cross.push(o.id);
		if (!o.nest) { o.stun = Math.max(o.stun, part.turns); now.turned.push({ id: o.id, left: part.turns }); }
	};
	for (const n of now.nests) n.calls = Math.max(0, n.calls - dt);
	for (const e of growth) if (e.health < (had.get(e.id) ?? e.health)) {
		turns(e);
		const nest = now.nests.find((n) => n.id === e.id && n.calls <= 0), by = nest ? growth.filter((o) => !o.nest && calm(s, here, o) && !o.under && far(o, e) < part.calls.reach).sort((a, b) => far(a, e) - far(b, e)).slice(0, part.calls.many) : [];
		if (by.length) { nest!.calls = part.calls.rests; by.forEach(turns); }
	}
	for (const list of [now.dazed, now.turned]) for (const d of list) d.left -= dt;
	now.dazed = now.dazed.filter((d) => d.left > 0); now.turned = now.turned.filter((d) => d.left > 0); now.has = now.has.filter((h) => growth.some((e) => e.id === h.id));
	if (now.lids.every((lid) => lid >= 1) && (now.bored = (now.bored ?? 0) - dt) <= 0) { now.bored = part.calls.rests; growth.filter((e) => !e.nest && !e.under && calm(s, here, e)).sort((a, b) => far(a, fight.player) - far(b, fight.player)).slice(0, part.calls.many).forEach(turns); }
	now.had = growth.map((e) => [e.id, e.health]);
	now.cross = now.cross.filter((id) => growth.some((e) => e.id === id));
	now.up = now.up.filter((u) => growth.some((e) => e.id === u.id && e.health > 0));
	for (const e of growth) if (e.nest) {
		let n = now.nests.find((o) => o.id === e.id);
		if (!n) now.nests.push(n = { id: e.id, had: e.health, left: 0, calls: 0 });
		if (n.left > 0) { if ((n.left -= dt) <= 0) n.had = e.health; } else if (e.health > 0 && n.had - e.health >= e.full * part.slams.at) { n.left = part.slams.stays; noise(s, part.sounds?.warns, e); }
	}
	for (const e of growth) {
		// Nobody spits at her until she's hurt it.
		if (e.nest && !now.cross.includes(e.id)) e.second = Math.max(e.second, 1);
		if (e.under || e.stun > 0 || !calm(s, here, e)) continue;
		const x = nearer(part, e.x);
		if (Math.abs(e.x - x) > 7 || e.y > fight.top + FOOT + 7) continue;
		const box = free(here, x);
		if (box < 0) continue;
		now.up.push({ id: e.id, box, x, climb: part.climbs });
		Object.assign(e, { under: true, vx: 0, vy: 0, x });
	}
	for (const u of [...now.up]) {
		const e = growth.find((g) => g.id === u.id)!, to = middle(part, u.box);
		if (u.climb > 0) { u.climb -= dt; continue; }
		if (now.lids[u.box]! >= 1) { const box = free(here, u.x); if (box < 0) { down(s, here, u.id, u.x, 0); continue; } u.box = box; continue; }
		if (Math.abs(to - u.x) > 1) { u.x += Math.sign(to - u.x) * Math.min(WALKS * dt, Math.abs(to - u.x)); e.x = u.x; continue; }
		if (now.left <= 0 && (now.lids[u.box] = Math.min(1, now.lids[u.box]! + dt / part.opens)) >= 1) { noise(s, part.sounds?.comes, e); opened(s, here, e, u.box); down(s, here, u.id, u.x, 0); }
	}
}
/** What one of them is worth. */
export const each = ({ content, run }: Pick<Sim, 'content' | 'run'>, { usual }: Clacks): { find: string; worth: number } => { const { find, worth } = fixing(content, run.out[run.at.station] ?? 0); return { find, worth: Math.max(5, Math.round(worth / usual / 5) * 5) }; };
/** They come down to her, and she has them all at once. */
function pays(s: Sim, { part, now }: Doing, dt: number): void {
	const { player: { x, y } } = s.fight;
	if ((now.lit = (now.lit ?? 0) + dt) < GETS) return;
	now.paid = true;
	const all = now.lids.filter((lid) => lid < 1).map(() => each(s, part));
	s.run.found.push(...all);
	if (all.length) say(s, { type: 'found', x, y });
}
/** It has what was in there, and it's stronger for it. */
function opened(s: Sim, { part: { gets, brings }, now }: Doing, e: Growth, box: number): void {
	const more = e.full * gets.health;
	Object.assign(e, { fed: gets.speed, full: e.full + more, health: e.health + more });
	now.has.push({ id: e.id, box });
	for (let i = 0; i < brings.many; i++) now.cross.push(bring(s, brings.enemy, i % 2 ? s.fight.width - 12 : 12, s.fight.top + 8 + i * 6).id);
	say(s, { type: 'fed', id: e.id, kind: e.kind, x: e.x, y: e.y });
}
/** It's back on the platform. If it has something out of a box it's after her. */
function down(s: Sim, { now }: Doing, id: number, x: number, dazed: number): void {
	const e = s.fight.growth.find((g) => g.id === id)!;
	now.up = now.up.filter((u) => u.id !== id);
	if (now.has.some((h) => h.id === id) && !now.cross.includes(id)) now.cross.push(id);
	Object.assign(e, { under: false, x, y: s.fight.top + (dazed ? LANDS.down : FOOT), vx: 0, vy: 0, stun: Math.max(0.5, dazed) });
	if (dazed) now.dazed.push({ id, left: dazed });
}

export const wants = (s: Sim, here: Doing, e: Growth): At | null => (!rests(s.fight) && calm(s, here, e) ? { x: nearer(here.part, e.x), y: s.fight.top + FOOT } : null);
export const leads = (e: Growth, { now }: Doing): boolean => !now.cross.includes(e.id);
export const tame = ({ now }: Doing, e: Growth): boolean => !now.cross.includes(e.id);
/** Whether a nest has its door shut. */
export const closes = ({ now }: Doing, e: Growth): boolean => now.nests.some((n) => n.id === e.id && n.left > 0);
export const softens = (_: Sim, { part, now }: Doing, e: Growth): number => (now.dazed.some((d) => d.id === e.id) ? part.times : 1);
/** She goes for nests and whoever's after her before anybody who's minding their own business. */
export const aims = (_: Sim, { now }: Doing, e: Growth): number => (e.nest || now.cross.includes(e.id) ? 1 : 0);

/** Which way a push from there goes. */
export const way = ({ x, many, wide }: Clacks, at: number): -1 | 1 => (at < x + many * wide / 2 ? -1 : 1);
export const offers = (s: Sim, { part, now }: Doing): At | null => { const { x, y } = s.fight.player; return !rests(s.fight) && !s.fight.over && s.fight.growth.length > 0 && now.left <= 0 && y < s.fight.top + REACH && x > part.x - 4 && x < part.x + part.many * part.wide + 4 ? { x, y: s.fight.top } : null; };
export function pressed(s: Sim, here: Doing): void {
	if (!offers(s, here)) return;
	const { part, now } = here, to = way(part, s.fight.player.x), last = to > 0 ? part.many - 1 : 0;
	now.left = part.settles; now.way = to;
	now.lids = now.lids.map((lid) => (lid < 1 ? 0 : 1));
	noise(s, part.sounds?.over, { x: middle(part, last), y: s.fight.top });
	for (const n of now.nests) if (n.left > 0) Object.assign(n, { left: 0, had: s.fight.growth.find((e) => e.id === n.id)?.health ?? n.had });
	for (const u of [...now.up]) {
		if (u.climb > 0) continue;
		const on = Math.max(0, Math.min(part.many - 1, Math.floor((u.x - part.x) / part.wide)));
		if (on === last) {
			const e = s.fight.growth.find((g) => g.id === u.id)!;
			now.thrown++;
			down(s, here, u.id, posts(part)[to > 0 ? 1 : 0] + to * LANDS.out, part.dazes);
			hit(s, e, e.full * part.falls / part.times, { place: true });
			now.had = now.had.map(([id, had]) => [id, id === e.id ? e.health : had]);
		} else { u.box = on + to; u.x = middle(part, u.box); }
	}
}
/** Whether a push does anything: there's somebody up there, or a nest's shut. */
const useful = ({ now }: Doing): boolean => now.up.some((u) => u.climb <= 0) || now.nests.some((n) => n.left > 0);
export const quiet = (_: Sim, here: Doing): boolean => !useful(here);
/** Who a push from that end would throw off, and how soon the first lid on the row goes. */
const due = ({ part, now }: Doing, to: -1 | 1): { on: boolean; left: number } => ({ on: now.up.some((u) => u.climb <= 0 && Math.abs(u.x - middle(part, to > 0 ? part.many - 1 : 0)) < part.wide / 2), left: Math.min(Infinity, ...now.up.filter((u) => u.climb <= 0 && now.lids[u.box]! < 1).map((u) => (1 - now.lids[u.box]!) * part.opens)) });
export function worth(s: Sim, here: Doing): boolean { const { on, left } = due(here, way(here.part, s.fight.player.x)); return left < 2.5 || (on && left < 5) || here.now.nests.some((n) => n.left > 0); }
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here;
	if (rests(s.fight) || !useful(here)) return [];
	const shut = now.nests.some((n) => n.left > 0);
	return ([-1, 1] as const).map((to) => ({ to, ...due(here, to) })).filter(({ left }) => shut || left < 4).map(({ to, left }) => ({ x: middle(part, to > 0 ? part.many - 2 : 1), y: s.fight.top + REACH / 2, left: Math.max(left, now.left), close: 12 }));
}
