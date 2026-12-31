import type { Build, FightContent, Room, Standing } from './content.ts';
import type { Purse } from './finds.ts';
import { random } from './random.ts';
import { affords, pay } from './shop.ts';
import type { Fight, Run, Sim } from './state.ts';
import { place } from './surroundings.ts';

// Home starts as an empty platform, and she puts it up piece by piece. Which pieces there are, and what each one takes, is in home's
// room in content/rooms. A thing in there says which piece it comes with, and so does a use, so nothing here names one.

/** What decides whether she can put something up: what she has to spend, and what she's done. */
export interface Means { purse: Purse; /** How many stations' pages she's read, and how many tools she has. */ read: number; tools: number }

/** How long it takes to put one up, in seconds, and how many blows that is. The first part of it is getting into place. */
const RAISE = 1.25, STEPS = 0.2, BLOWS = 4;

/** Every piece of home there is. */
export const pieces = (content: FightContent): Build[] => Object.values(content.rooms).flatMap((r) => (r.hidden ? [] : r.builds ?? []));
/** Whether something at home goes when this does, or comes when it does. */
const goes = ({ until }: Standing, id: string | undefined): boolean => id !== undefined && [until ?? []].flat().includes(id);
/** What there is at home by now: what she's built, which passages from it are open, and what she's brought back. */
export const upNow = ({ built, opened, has }: Pick<Run, 'built' | 'opened' | 'has'>): string[] => [...built, ...opened, ...has];
/** Whether something at home is there, by what's up now. */
export const stands = (spot: Standing, up: readonly string[]): boolean => (spot.up === undefined || up.includes(spot.up)) && !up.some((id) => goes(spot, id));
/** Whether she's standing on a piece's outline. */
export const on = ({ chalk }: Build, { x, y }: { x: number; y: number }): boolean => { const [left, top, right, bottom] = chalk?.floor ?? [0, 0, -1, -1]; return x >= left && x <= right && y >= top && y <= bottom; };
/** Whether two things are ever there at the same time. */
export const together = (a: Standing, b: Standing): boolean => !goes(b, a.up) && !goes(a, b.up);

const done = ({ needs = [] }: Build, { purse, read, tools }: Means): boolean => {
	const tickets = Object.values(purse.tickets).reduce((sum, n) => sum + n, 0);
	return needs.some((n) => purse.cents >= (n.cents ?? 0) && tickets >= (n.tickets ?? 0) && read >= (n.read ?? 0) && tools >= (n.tools ?? 0));
};
/** What she could put up now, out of what isn't up yet. */
export const ready = (content: FightContent, built: readonly string[], means: Means): string[] => pieces(content).filter((b) => !built.includes(b.id) && (b.price ? affords(content, means.purse, b.price) : done(b, means))).map((b) => b.id);
/** Pays for a piece, or null if she can't have it. What's left and what's up come back together, so they're kept together. */
export function build(content: FightContent, built: readonly string[], means: Means, id: string): { purse: Purse; built: string[] } | null {
	const piece = pieces(content).find((b) => b.id === id);
	if (!piece || !ready(content, built, means).includes(id)) return null;
	return { purse: piece.price ? pay(content, means.purse, piece.price) : means.purse, built: [...built, id] };
}
/** What she's marked out on the floor of a room: the next few, by how much of it is up, and anything free she can have right now. */
export function plans(room: Room | undefined, { built, ready }: Pick<Run, 'built' | 'ready'>): Build[] {
	const all = room?.builds ?? [], up = all.filter((b) => built.includes(b.id)).length;
	return all.filter((b) => !built.includes(b.id) && (up >= (b.after ?? 0) || (!b.price && ready.includes(b.id))));
}
/**
 * What's up already in a save from before there was anything to build in a room. If she's brought something back to that room, all of it is, so
 * nothing of hers is put away until she's paid for it. `knew` is the pieces there were when she last played, and before that was kept, only
 * the first room had any.
 */
export const given = (content: FightContent, first: string, { has, knew }: { has: readonly string[]; knew: readonly string[] | null }): string[] => Object.entries(content.rooms).flatMap(([id, r]) => (!r.hidden && r.things.some((t) => t.has && has.includes(t.has)) ? (r.builds ?? []).map((b) => b.id).filter((b) => (knew ? !knew.includes(b) : id !== first)) : []));

/** A piece has gone up, or a passage has been opened, in the room she's in. What was there until then goes, and what it brings is there. */
export function comes(s: Sim, id: string): void {
	const { fight, run, content } = s, room = content.rooms[fight.room]!, gone = [...room.things, ...(room.roams ?? [])].filter((spot) => goes(spot, id)), roams = room.roams?.[fight.roam ?? -1];
	fight.things = fight.things.filter((t) => !gone.some((spot) => spot.thing === t.kind && spot.x === t.x && spot.y === t.y));
	for (const spot of room.things) if (spot.thing && spot.up === id && stands(spot, upNow(run)) && (!spot.has || run.has.includes(spot.has))) place(s, spot.thing, spot.x, spot.y, spot.size, null, spot.box);
	if (roams && goes(roams, id)) { fight.roam = null; settleDown(s, room); }
}
/** Whatever won't stay put picks a spot, out of the ones it could be in. */
export function settleDown(s: Sim, room: Room): void {
	const { run, fight } = s, could = (room.roams ?? []).flatMap((spot, i) => (spot.has.every((id) => run.has.includes(id)) && stands(spot, upNow(run)) ? [i] : []));
	fight.roam ??= could.length ? could[Math.floor(random(run) * could.length)]! : null;
	const spot = room.roams?.[fight.roam ?? -1];
	if (spot?.thing) place(s, spot.thing, spot.x!, spot.y!);
}

/** Starts on a piece. She gets herself into place in front of it first, so nothing ever goes up where she's standing. */
export function start(fight: Fight, id: string): void { fight.raising = { id, left: RAISE, x: fight.player.x, y: fight.player.y }; }
/** A step of putting something up. */
export function hammer(s: Sim, dt: number): void {
	const { fight, run, content } = s, { raising, player: p } = fight, room = content.rooms[fight.room]!, piece = room.builds?.find((b) => b.id === raising!.id);
	if (!raising || !piece) { fight.raising = null; return; }
	const was = RAISE - raising.left, now = was + dt, part = Math.min(1, now / STEPS), blow = (t: number) => Math.floor((t - STEPS) / (RAISE - STEPS) * BLOWS);
	raising.left -= dt;
	Object.assign(p, { x: raising.x + (piece.x - raising.x) * part, y: raising.y + (piece.y - raising.y) * part, vx: 0, vy: 0, dashing: 0, face: 1, still: part < 1 ? 0 : p.still + dt });
	if (now >= STEPS && blow(now) > (was < STEPS ? -1 : blow(was)) && raising.left > 0) fight.happened.push({ type: 'knock', build: piece.id, x: p.x, y: p.y });
	if (raising.left > 0) return;
	fight.raising = null;
	run.built.push(piece.id);
	run.ready = run.ready.filter((id) => id !== piece.id);
	comes(s, piece.id);
	fight.happened.push({ type: 'built', build: piece.id, x: p.x, y: p.y });
}
