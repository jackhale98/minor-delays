import { fields, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { spawn } from '../growth.ts';
import { apart, clamp, noise } from '../hits.ts';
import { type Always, type Help, type Noises, been, rests } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { clearOf, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/** A pair of growth in a yoke hauls something big along the room, toward the right, until its middle is at `to`. It's one of the room's own things, with a box, so it's a wall that moves. It goes at this `pace`, or half that with only one of them. Once there's nobody in the yoke it stops, and `again` seconds later two more come in from the right end of the room to take over, for as long as there's anybody else here. The nearer it gets, the more whoever's `inside` throws themselves at the doors. If it gets there the doors fly open and they come out one after another, and the two in the yoke are out of it. */
export interface Hauls { do: 'hauls'; thing: string; enemy: string; to: number; pace: number; inside: number; again: number; sounds?: Noises & { stops?: string } }
/** Who's in the yoke or on the way to it, and how long until the next two set out. Whether it's nearly there, and whether it is. How long it's been standing still, and since whoever's inside last threw themselves at the doors. How many are still in there once it's arrived, and the seconds until the next gets out. */
export interface Hauled { team: number[]; next: number; near: boolean; there: boolean; begun: boolean; still: number; since: number; left: number; door: number }
export type Doing = Always<Hauls, Hauled>;

export const shape = { thing: word, enemy: word, to: more, pace: more, inside: whole, again: more, sounds: maybe(fields<NonNullable<Hauls['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), stops: maybe(word) })) };

/** How far in front of it the yoke is, and how far apart the two in it are. How fast they get to it, and how near is near enough to pull. How long whoever gets out at the end takes to find their feet, how far to each side of the middle of the doors they do, how far in front, and how fast they come. How long the doors have been open before the first one does, and then from each to the next. */
const YOKE = { ahead: 26, side: 8 }, RUNS = 64, PULLS = 5, OUT = { stun: 0.7, side: 8, off: 3, push: 90, first: 0.7, each: 0.45 };
/** How many seconds from the end they start throwing themselves at the doors, and how long from one go to the next, at first and by the end. */
const THUMPS = { from: 40, slow: 3.4, fast: 0.55 };
/** How many seconds from the end she's told. How far from it she stands, how far back from the front, and how much floor there has to be on every side of it. */
const NEAR = 4, LEE = { side: 14, in: 14, sees: 60, doors: 40 }, ROOM = 26;

const thingOf = ({ things }: { things: ThingHere[] }, { thing }: Hauls): ThingHere | undefined => things.find((t) => t.kind === thing && t.box);
export const wrong = (c: FightContent, part: Hauls, r: Room | null): string[] => {
	if (!r) return [`its ${part.thing} goes in a room, and not along a stretch of line.`];
	const it = r.things.find((t) => t.thing === part.thing);
	const nobody = c.enemies[part.enemy] ? undefined : part.enemy;
	if (nobody !== undefined) return [`there's "${nobody}" with its ${part.thing}, and no content/enemies/${nobody}.json.`];
	if (!it?.box) return [`it hauls its ${part.thing}, so that has to be one of the room's things, with a box.`];
	const [left, top, right, bottom] = it.box, far = part.to - it.x, end = right + far, inWay = ({ x, y }: At, by: number) => x > left - by && x < end + YOKE.ahead + by && y > top - by && y < bottom + by;
	return [
		...(far <= 0 ? [`its ${part.thing} is hauled to the right, and ${part.to} isn't.`] : []),
		...(end + YOKE.ahead > r.width - WALL || left < WALL + ROOM ? [`its ${part.thing} has no floor past one end of it.`] : []),
		...(top < r.top + ROOM || bottom > r.bottom - ROOM ? [`its ${part.thing} needs ${ROOM} pixels of floor on both sides of it.`] : []),
		...taken(r).filter((o) => inWay(o, 20)).map((o) => `${o.what} is in the way of its ${part.thing}.`),
		...(r.uses ?? []).filter((u) => inWay(u, 6)).map((u) => `its ${part.thing} goes over where she'd "${u.does}".`),
		...r.things.filter((t) => t !== it && t.thing && c.things[t.thing]?.solid && (t.box ? t.box[0] < end + YOKE.ahead + 10 && t.box[2] > left - 10 && t.box[1] < bottom + 10 && t.box[3] > top - 10 : inWay(t, (t.size ?? c.things[t.thing]!.size) + 10))).map((t) => `its ${t.thing} is in the way of its ${part.thing}.`)
	];
};

/** Where each of the two goes. */
export const placeIn = (t: ThingHere, i: number): At => ({ x: t.box![2] + YOKE.ahead, y: (t.box![1] + t.box![3]) / 2 + (i % 2 ? YOKE.side : -YOKE.side) });
/** Those who are in it and pulling. */
export function pulling({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): Growth[] {
	const t = thingOf(fight, part);
	return t ? fight.growth.filter((e) => { const i = now.team.indexOf(e.id); return i >= 0 && e.stun <= 0 && !e.flung && apart(e, placeIn(t, i)) < PULLS; }) : [];
}
/** How far it still has to go. */
export const left = ({ fight }: Pick<Sim, 'fight'>, { part }: Doing): number => { const t = thingOf(fight, part); return t ? Math.max(0, part.to - t.x) : 0; };

/** What comes out of its doors waits as well, when everything's stopped. */
export const waits = true;
/** It never hurts anybody. */
export const soon = (): number => Infinity;
export const begins = (_: Hauls, lit: boolean): Hauled => ({ team: [], next: 0, near: lit, there: lit, begun: false, still: 9, since: 9, left: 0, door: 0 });

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, t = thingOf(fight, part);
	if (!t) return;
	const box = t.box!, { size } = content.enemies[part.enemy]!, along = (by: number) => { t.x += by; box[0] += by; box[2] += by; };
	// With the lights on it got there a while ago.
	if (now.there && !now.begun) { now.begun = true; along(part.to - t.x); }
	now.since += dt;
	if (now.there && now.left > 0 && !rests(fight) && (now.door -= dt) <= 0) {
		now.door = OUT.each;
		spawn(s, part.enemy, t.x + (now.left-- % 2 ? OUT.side : -OUT.side), box[3] + size + OUT.off, { stun: OUT.stun, vy: OUT.push });
	}
	if (now.there || rests(fight)) return;
	const send = (x: number | null) => { now.team = [0, 1].map((i) => { const to = placeIn(t, i); return spawn(s, part.enemy, x ?? to.x, to.y, { face: x === null ? 1 : -1 }).id; }); };
	// Nobody comes for the yoke when there's nobody else left, or she'd never be done here.
	const team = fight.growth.some((e) => e.health > 0 && now.team.includes(e.id)), others = fight.coming.length > 0 || fight.growth.some((e) => e.health > 0 && !now.team.includes(e.id));
	if (!now.begun && others) {
		now.begun = true;
		now.next = part.again;
		// The ones who had it before are still about, and they take it up again.
		const had = been(s) ? fight.growth.filter((e) => e.kind === part.enemy && e.health > 0).slice(0, 2) : [];
		if (had.length) now.team = had.map(({ id }) => id); else send(null);
	}
	else if (now.begun && !team && others && (now.next -= dt) <= 0) { now.next = part.again; send(fight.width - WALL); }
	const by = Math.min(part.pace * pulling(s, here).length / 2 * dt, part.to - t.x);
	if (by <= 0) { if (!now.still && !team) noise(s, part.sounds?.stops, t); if (now.still || !team) now.still += dt; return; }
	now.still = 0;
	along(by);
	const togo = (part.to - t.x) / part.pace / THUMPS.from;
	if (togo < 1 && now.since > THUMPS.fast + (THUMPS.slow - THUMPS.fast) * togo) { now.since = 0; noise(s, part.sounds?.comes, t); }
	// Whatever's lying on the track goes to one side. Nobody could get at it under there.
	for (const o of [...fight.hearts, ...fight.bait ? [fight.bait] : []]) clearOf(s, o, 4);
	if (!now.near && part.to - t.x < part.pace * NEAR) { now.near = true; noise(s, part.sounds?.warns, t); }
	if (part.to - t.x > 0.01) return;
	Object.assign(now, { there: true, team: [], left: part.inside, door: OUT.first });
	noise(s, part.sounds?.over, t);
}

/** Into the yoke, and along with it. */
export function walks({ fight }: Sim, { part, now }: Doing, e: Growth, dt: number): [number, number] | null {
	const i = now.there ? -1 : now.team.indexOf(e.id), t = thingOf(fight, part);
	if (i < 0 || !t) return null;
	const to = placeIn(t, i), d = apart(e, to), fast = Math.min(RUNS, d / dt);
	e.face = d < PULLS || to.x > e.x ? 1 : -1;
	return d < 0.01 ? [0, 0] : [(to.x - e.x) / d * fast, (to.y - e.y) / d * fast];
}
export const leads = (e: Growth, { now }: Doing): boolean => !now.there && now.team.includes(e.id);

/** Back beside it, so it's between her and whatever comes down the room, and along with it, and out from in front of the doors once they're about to open. Once it's got there, that's only while there's a nest near enough to hit from there. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { fight } = s, t = thingOf(fight, part), p = fight.player;
	if (!t || rests(fight)) return [];
	const [l, , r, bottom] = t.box!, clear = (now.near && !now.there) || now.left > 0 ? Math.max(0, LEE.doors - Math.abs(p.x - t.x)) * (p.x < t.x ? -1 : 1) : 0, x = clamp(p.x + clear, l + LEE.in, r - LEE.in), y = Math.max(p.y, bottom + LEE.side);
	return (x === p.x && y === p.y) || (now.there && !fight.growth.some((e) => e.nest && e.x > l - LEE.sees && e.x < r + LEE.sees)) ? [] : [{ x, y, left: Infinity, about: true }];
}
