import { maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Hit, Sim, ThingHere } from '../state.ts';

type At = { x: number; y: number };
/**
 * A clock that runs for so many seconds on one winding: any of the room's own things that's a `thing`. Everything in the room but her goes by it. Just wound it races, `fast` times what's usual, and it gets slower all the way
 * down until it stops, and so does everything else. Whatever she fires then hangs where it is, and so does a hit that needs no shot, until she winds it. It all stays there until she does. She has `hits` seconds from the first
 * of it, and then she's done until it's wound, so there's only so much she can have in the air. Nothing can be finished off while it's stopped, and winding it sets off whatever's left at its fastest, with her right beside it.
 */
export interface Winds { do: 'winds'; thing: string; runs: number; /** How much of that it has left in it as she comes in. */ first?: number; fast: number; hits: number; /** What's on the button that winds it. */ button: string; /** What she's told until she's wound it once: when it stops, and once she's done firing. */ hint?: string; sounds?: Noises }
/** A hit that hasn't landed yet: on whom, and how hard. */
export interface Hung { id: number; damage: number; how: Hit }
/** How many seconds it has left in it, how much of the next moment has gone by, what's been hit and doesn't know it, and whoever has enough on the way to finish them. */
export interface Wound { left: number; /** How many times she's wound it. */ wound: number; /** For how many seconds it's been stopped. */ stood: number; /** For how many seconds there's been something of hers in the air. */ since: number; part: number; hung: Hung[]; done: number[] }
export type Doing = Always<Winds, Wound>;

export const shape = { thing: word, runs: more, first: maybe(more), fast: number, hits: more, button: word, hint: maybe(word), sounds };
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
/** It says it beforehand. */
export const tells = true;
export const soon = (): number => Infinity;

/** How far to each side of it she can wind it from, how far in front, and how far back beside it. */
export const NEAR = { wide: 36, deep: 38, up: 28 };
/** How near something hanging in the air has to be for her to knock it down. */
const KNOCKS = 8;
/** What she fires still goes a little way before it hangs, each of them not quite as far as another, so they aren't all in one place: the least and how much more each time, in seconds, and how many until it starts again. `short` is how near one gets to whoever it would hit. */
const LEAVES = { least: 0.05, each: 0.045, many: 5, short: 10 };
/** How long it takes to get going once it's wound, in seconds, so she can see it coming. */
export const GETS = 1.2;
/** The least of its pace there is before it stops. */
const LAST = 0.3;
/** How long after she's done firing she's told again. */
const LATER = 1.5;
/** How long a bot with nothing to hit stands about for, over what it has for hitting. */
const SPARE = 0.6;

const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
export const clockIn = ({ fight }: Pick<Sim, 'fight'>, { thing }: Winds): ThingHere | undefined => fight.things.find((t) => t.kind === thing);
/** Whether it has stopped, and everything with it. */
export const stopped = ({ fight }: Pick<Sim, 'fight'>, { now }: Doing): boolean => now.left <= 0 && !rests(fight) && !fight.over;
/** How fast everything but her is going, where 1 is the way it always does. */
export const pace = (s: Pick<Sim, 'fight'>, here: Doing): number => (rests(s.fight) || s.fight.over ? 1 : stopped(s, here) ? 0 : Math.max(LAST, here.part.fast * here.now.left / here.part.runs * Math.min(1, (here.part.runs - here.now.left) / GETS)));
/** How much of what one winding does it has done, from 0 to 1. It's done half of that well before half its time, because it's slowing down. */
export const gone = ({ part, now }: Doing): number => 1 - (now.left / part.runs) ** 2;

export const begins = ({ first, runs }: Winds): Wound => ({ left: first ?? runs, wound: 0, stood: 0, since: 0, part: 0, hung: [], done: [] });
/** It goes on without her, and stops without her. What she'd left in the air is on the floor. */
export const back = ({ now }: Doing, away: number): Wound => ({ left: Math.max(0, now.left - away), wound: now.wound, stood: 0, since: 0, part: 0, hung: [], done: [] });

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
		if ((now.left -= dt) <= 0) { now.left = 0; noise(s, part.sounds?.comes, clockIn(s, part) ?? p); hints(s, here); }
		return;
	}
	now.stood += dt;
	const was = now.since;
	if (fight.shots.length || now.hung.length) now.since += dt;
	if (was < part.hits + LATER && now.since >= part.hits + LATER) hints(s, here);
	for (const [i, o] of fight.shots.entries()) {
		const hung = o.hangs ?? 0;
		if (hung < LEAVES.least + LEAVES.each * (i % LEAVES.many) && o.left > dt && !nears(s, o)) { o.x += o.vx * dt; o.y += o.vy * dt; o.left -= dt; }
		o.hangs = hung + dt;
	}
	// What was spat hangs there too, and she can knock it down.
	for (const o of fight.spits) if (far(o, p) < KNOCKS) o.left = 0;
	fight.spits = fight.spits.filter((o) => o.left > 0);
	now.done = [...after(s, here)].flatMap(([e, has]) => (has <= 0 ? [e.id] : []));
}
/** What she's told when it stops, and again once she's done firing, until she's wound it once. The first has to have gone for the second to show. */
const hints = (s: Sim, { part, now }: Doing): void => { const { x, y } = s.fight.player; if (part.hint && !now.wound) say(s, { type: 'hint', of: part.do, says: part.hint, once: false, also: true, x, y }); };
/** Whether it's about to hit somebody, which has to wait. */
const nears = (s: Sim, o: At): boolean => s.fight.growth.some((e) => e.health > 0 && far(e, o) < s.content.enemies[e.kind]!.size + LEAVES.short);
/** What everybody will have left once what's hanging has landed. Nobody's moving, so what each shot will hit is plain to see. */
export function after(s: Pick<Sim, 'fight' | 'content'>, { now }: Doing): Map<Growth, number> {
	const { growth, shots } = s.fight, left = new Map(growth.filter((e) => e.health > 0 && !aloft(s, e)).map((e) => [e, e.health]));
	const takes = (e: Growth, damage: number) => left.set(e, left.get(e)! - damage);
	for (const { id, damage } of now.hung) { const e = growth.find((g) => g.id === id); if (e && left.has(e)) takes(e, damage); }
	for (const o of shots) {
		const fast = Math.hypot(o.vx, o.vy) || 1, along = (e: Growth) => ((e.x - o.x) * o.vx + (e.y - o.y) * o.vy) / fast;
		const [met] = [...left].filter(([e, has]) => has > 0 && along(e) > -s.content.enemies[e.kind]!.size && along(e) < fast * o.left && Math.abs((e.x - o.x) * o.vy - (e.y - o.y) * o.vx) / fast < s.content.enemies[e.kind]!.size + 2).sort(([a], [b]) => along(a) - along(b));
		if (met) takes(met[0], o.damage);
	}
	return left;
}
/** Whether she's had all the time there is for hitting anything before it's wound. */
export const full = (s: Pick<Sim, 'fight'>, here: Doing): boolean => stopped(s, here) && here.now.since >= here.part.hits;
/** She doesn't aim at whoever has enough coming, or at anybody once she's had her time. */
export const aims = (s: Sim, here: Doing, e: Growth): number => (full(s, here) || (here.now.done.includes(e.id) && stopped(s, here)) ? -1 : 0);
/** A hit lands when there's time for it to. */
export function keeps(s: Sim, here: Doing, e: Growth, damage: number, how: Hit): boolean {
	if (!stopped(s, here)) return false;
	if (!full(s, here)) here.now.hung.push({ id: e.id, damage, how });
	return true;
}

/** Once it's stopped she can wind it, from in front of it. */
export const offers = (s: Sim, here: Doing): At | null => { const t = stopped(s, here) ? clockIn(s, here.part) : undefined, { x, y } = s.fight.player; return t && Math.abs(x - t.x) < t.size + NEAR.wide && y > t.y - NEAR.up && y < t.y + NEAR.deep ? t : null; };
export function pressed(s: Sim, here: Doing): void {
	const t = offers(s, here), { part, now } = here;
	if (!t) return;
	const landed = now.hung;
	Object.assign(now, { left: part.runs, wound: now.wound + 1, stood: 0, since: 0, part: 0, hung: [], done: [] });
	noise(s, part.sounds?.over, t);
	for (const o of s.fight.shots) delete o.hangs;
	for (const { id, damage, how } of landed) { const e = s.fight.growth.find((g) => g.id === id); if (e && e.health > 0) hit(s, e, damage, how); }
}
/** Whether there's no more for her to do until it's wound. */
export const worth = (s: Sim, here: Doing): boolean => full(s, here) || (stopped(s, here) && here.now.stood > here.part.hits + SPARE);
export function helps(s: Sim, here: Doing): Help[] {
	const t = clockIn(s, here.part);
	return t && stopped(s, here) ? [{ x: t.x, y: t.y + 12, left: Infinity, must: true, ...(!worth(s, here) && { early: true }) }] : [];
}
