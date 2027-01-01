import { maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { hit, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Hit, Sim, ThingHere } from '../state.ts';

type At = { x: number; y: number };
/**
 * A clock that runs for so many seconds on one winding: any of the room's own things that's a `thing`. Everything in the room but her goes by it. Just wound it races, `fast` times what's usual, and it gets slower all the way
 * down until it stops, and so does everything else. Whatever she fires then hangs where it is, and so does a hit that needs no shot, until she winds it. Nothing hangs for longer than `hangs` seconds, so there's only so much
 * she can have in the air. Nothing can be finished off while it's stopped, and winding it sets off whatever's left at its fastest, with her right beside it.
 */
export interface Winds { do: 'winds'; thing: string; runs: number; /** How much of that it has left in it as she comes in. */ first?: number; fast: number; hangs: number; /** What's on the button that winds it. */ button: string; sounds?: Noises }
/** A hit that hasn't landed yet: on whom, how hard, and for how many seconds it's hung there. */
export interface Hung { id: number; damage: number; how: Hit; age: number }
/** How many seconds it has left in it, how much of the next moment has gone by, what's been hit and doesn't know it, and whoever has enough on the way to finish them. */
export interface Wound { left: number; /** How many times she's wound it. */ wound: number; /** For how many seconds it's been stopped. */ stood: number; part: number; hung: Hung[]; done: number[] }
export type Doing = Always<Winds, Wound>;

export const shape = { thing: word, runs: more, first: maybe(more), fast: number, hangs: more, button: word, sounds };
export function wrong(_: FightContent, { thing, runs, first = runs, fast }: Winds, r: Room | null): string[] {
	if (!r) return ['it\'s something in a room, and not a stretch of line.'];
	return [
		...(r.things.some((t) => t.thing === thing) ? [] : [`there's no ${thing} in there to wind.`]),
		...(first > runs ? ['it can\'t have more left in it than it runs for.'] : []),
		...(fast < 1 ? ['just wound, it goes faster than usual.'] : [])
	];
}
/** It never does anything to her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far to each side of it she can wind it from, and how far in front. */
export const NEAR = { wide: 22, deep: 30, up: 4 };
/** How near something hanging in the air has to be for her to knock it down. */
const KNOCKS = 8;
/** What she fires still goes a little way before it hangs, each of them not quite as far as another, so they aren't all in one place: the least and how much more each time, in seconds, and how many until it starts again. `short` is how near one gets to whoever it would hit. */
const LEAVES = { least: 0.05, each: 0.045, many: 5, short: 10 };
/** How long it takes to get going once it's wound, in seconds, so she can see it coming. */
export const GETS = 0.7;
/** What she's about to lose starts to sink this long before it's gone, and how fast it falls by then. */
export const DROOPS = 1.2;
/** The least of its pace there is before it stops. */
const LAST = 0.3;
/** How long a bot leaves to get back to it with, over what the walk takes, and how fast it walks. */
const SPARE = 0.6, WALKS = 82;

const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
export const clockIn = ({ fight }: Pick<Sim, 'fight'>, { thing }: Winds): ThingHere | undefined => fight.things.find((t) => t.kind === thing);
/** Whether it has stopped, and everything with it. */
export const stopped = ({ fight }: Pick<Sim, 'fight'>, { now }: Doing): boolean => now.left <= 0 && !rests(fight) && !fight.over;
/** How fast everything but her is going, where 1 is the way it always does. */
export const pace = (s: Pick<Sim, 'fight'>, here: Doing): number => (rests(s.fight) || s.fight.over ? 1 : stopped(s, here) ? 0 : Math.max(LAST, here.part.fast * here.now.left / here.part.runs * Math.min(1, (here.part.runs - here.now.left) / GETS)));
/** How much of what one winding does it has done, from 0 to 1. It's done half of that well before half its time, because it's slowing down. */
export const gone = ({ part, now }: Doing): number => 1 - (now.left / part.runs) ** 2;

export const begins = ({ first, runs }: Winds): Wound => ({ left: first ?? runs, wound: 0, stood: 0, part: 0, hung: [], done: [] });
/** It goes on without her, and stops without her. What she'd left in the air is on the floor. */
export const back = ({ now }: Doing, away: number): Wound => ({ left: Math.max(0, now.left - away), wound: now.wound, stood: 0, part: 0, hung: [], done: [] });

export const stills = (s: Sim, here: Doing): boolean => stopped(s, here);
/** How many moments go by in the room in this one of hers. */
export function paces(s: Sim, here: Doing): number {
	const { now } = here, all = now.part + pace(s, here), whole = Math.floor(all + 1e-9);
	now.part = Math.max(0, all - whole);
	return whole;
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { fight } = s, { part, now } = here, p = fight.player;
	if (rests(fight) || fight.over) { if (now.hung.length) Object.assign(now, { hung: [], done: [] }); return; }
	if (!stopped(s, here)) {
		if ((now.left -= dt) <= 0) { now.left = 0; noise(s, part.sounds?.comes, clockIn(s, part) ?? p); }
		return;
	}
	now.stood += dt;
	for (const [i, o] of fight.shots.entries()) {
		const hung = o.hangs ?? 0;
		if (hung < LEAVES.least + LEAVES.each * (i % LEAVES.many) && o.left > dt && !nears(s, o)) { o.x += o.vx * dt; o.y += o.vy * dt; o.left -= dt; }
		if ((o.hangs = hung + dt) > part.hangs) o.left = 0;
		o.sinks = Math.max(0, 1 - (part.hangs - o.hangs) / DROOPS);
	}
	for (const h of now.hung) h.age += dt;
	now.hung = now.hung.filter((h) => h.age <= part.hangs);
	// What was spat hangs there too, and she can knock it down.
	for (const o of fight.spits) if (far(o, p) < KNOCKS) o.left = 0;
	fight.shots = fight.shots.filter((o) => o.left > 0);
	fight.spits = fight.spits.filter((o) => o.left > 0);
	now.done = finished(s, here);
}
/** Whether it's about to hit somebody, which has to wait. */
const nears = (s: Sim, o: At): boolean => s.fight.growth.some((e) => e.health > 0 && far(e, o) < s.content.enemies[e.kind]!.size + LEAVES.short);
/** Whoever won't be there any more once what's hanging has landed. Nobody's moving, so what each shot will hit is plain to see. */
function finished(s: Sim, { now }: Doing): number[] {
	const { growth, shots } = s.fight, left = new Map(growth.filter((e) => e.health > 0 && !aloft(s, e)).map((e) => [e, e.health]));
	const takes = (e: Growth, damage: number) => left.set(e, left.get(e)! - damage);
	for (const { id, damage } of now.hung) { const e = growth.find((g) => g.id === id); if (e && left.has(e)) takes(e, damage); }
	for (const o of shots) {
		const fast = Math.hypot(o.vx, o.vy) || 1, along = (e: Growth) => ((e.x - o.x) * o.vx + (e.y - o.y) * o.vy) / fast;
		const [met] = [...left].filter(([e, has]) => has > 0 && along(e) > -s.content.enemies[e.kind]!.size && along(e) < fast * o.left && Math.abs((e.x - o.x) * o.vy - (e.y - o.y) * o.vx) / fast < s.content.enemies[e.kind]!.size + 2).sort(([a], [b]) => along(a) - along(b));
		if (met) takes(met[0], o.damage);
	}
	return [...left].flatMap(([e, has]) => (has <= 0 ? [e.id] : []));
}
/** She doesn't aim at whoever has enough coming. */
export const aims = (s: Sim, here: Doing, e: Growth): number => (here.now.done.includes(e.id) && stopped(s, here) ? -1 : 0);
/** A hit lands when there's time for it to. */
export function keeps(s: Sim, here: Doing, e: Growth, damage: number, how: Hit): boolean {
	if (!stopped(s, here)) return false;
	here.now.hung.push({ id: e.id, damage, how, age: 0 });
	return true;
}

/** Once it's stopped she can wind it, from in front of it. */
export const offers = (s: Sim, here: Doing): At | null => { const t = stopped(s, here) ? clockIn(s, here.part) : undefined, { x, y } = s.fight.player; return t && Math.abs(x - t.x) < t.size + NEAR.wide && y > t.y - NEAR.up && y < t.y + NEAR.deep ? t : null; };
export function pressed(s: Sim, here: Doing): void {
	const t = offers(s, here), { part, now } = here;
	if (!t) return;
	const landed = now.hung;
	Object.assign(now, { left: part.runs, wound: now.wound + 1, stood: 0, part: 0, hung: [], done: [] });
	noise(s, part.sounds?.over, t);
	for (const o of s.fight.shots) { delete o.hangs; delete o.sinks; }
	for (const { id, damage, how } of landed) { const e = s.fight.growth.find((g) => g.id === id); if (e && e.health > 0) hit(s, e, damage, how); }
}
/** The longest anything of hers has been hanging there. */
const oldest = ({ fight }: Sim, { now }: Doing): number => Math.max(0, ...fight.shots.map((o) => o.hangs ?? 0), ...now.hung.map((h) => h.age));
/** Whether she'd lose some of it if she left it any longer, or she's had as long as there is to get it up there. */
export const worth = (s: Sim, here: Doing): boolean => { const t = clockIn(s, here.part); return !!t && stopped(s, here) && (here.now.stood > here.part.hangs + SPARE || here.part.hangs - oldest(s, here) < far(s.fight.player, t) / WALKS + SPARE); };
export function helps(s: Sim, here: Doing): Help[] {
	const t = clockIn(s, here.part);
	return t && stopped(s, here) ? [{ x: t.x, y: t.y + 12, left: Infinity, must: true, ...(!worth(s, here) && { early: true }) }] : [];
}
