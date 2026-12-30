import { amount, fields, list, maybe, more, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Found, Room } from '../content.ts';
import { climbIn, CLIMBS, farOut } from '../growth.ts';
import { noise, say } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Sim } from '../state.ts';

/**
 * Doors in the back wall that stand open, and growth comes in at every one of them until the nests are gone: one through each door every `comes` seconds.
 * She can lock one with the right tool, and from then on it's only the others. None of it hurts her or takes hold of her, and a door that's locked keeps growth out and never her in.
 * With a `rush` it isn't over when the lights come on: once she has the tool that's in this place they're all thrown open again, as she takes it or as she comes back in with it.
 */
export interface Locks { do: 'locks'; ways: number[]; comes: number; joins?: ({ enemy: string } & Found)[]; rush?: Rush; sounds?: Noises }
/** How many come, and how many more for each minute from home. How long between two of them at the same door, the most there can be in here at once, and what every so many of them is, so there's no waiting it out beside the door she's locked. */
export interface Rush { many: number; perMinute: number; comes: number; most: number; brings: { enemy: string; every: number } }
/** A door: whether it stands open, and the seconds until something else comes through. */
export interface Way { x: number; open: boolean; next: number }
/** `by` is the one she's just taken the bar off, or come in by. She has to walk away from that before she can lock it. */
export interface Locking { ways: Way[]; by?: number }
export type Doing = Always<Locks, Locking>;
declare module '../state.ts' {
	interface Fight {
		/** They've been thrown open again, with the lights on: how many have still to come in, and how many have. */
		rush?: { left: number; came: number };
	}
}

export const shape = {
	ways: list(more, 2), comes: more, joins: maybe(list(fields<{ enemy: string } & Found>({ enemy: word, share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) }))),
	rush: maybe(fields<Rush>({ many: whole, perMinute: amount, comes: more, most: more, brings: fields<Rush['brings']>({ enemy: word, every: more }) })), sounds
};
export function wrong(c: FightContent, { ways, joins = [], rush }: Locks, room: Room | null): string[] {
	const kinds = [...joins.map(({ enemy }) => enemy), ...(rush ? [rush.brings.enemy] : [])];
	return [
		...kinds.filter((kind) => !Object.hasOwn(c.enemies, kind)).map((kind) => `"${kind}" comes in at its doors, and there's no content/enemies/${kind}.json.`),
		...(!room ? ['doors to lock go in a room, and not along a stretch of line.'] : ways.some((x) => x < DOORWAY || x > room.width - DOORWAY) ? ['its doors are outside it.'] : []),
		...(rush && !room?.uses?.some((u) => u.does === 'unbar') ? ['they\'re thrown open again once she has the tool, so it needs an "unbar" spot in case she goes down first.'] : [])
	];
}
/** Nothing it does is to her. */
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** How far to each side of its middle one of them goes. */
export const DOORWAY = 20;
/** How near one of them she has to be to lock it, along and down. */
export const NEAR = { wide: 44, deep: 46 };
/** The first ones are in a moment after they open, and one door after the other. */
const FIRST = { in: 0.5, apart: 0.7 };

export const begins = ({ ways, comes }: Locks, lit: boolean): Locking => ({ ways: ways.map((x, i) => ({ x, open: !lit, next: comes * (i + 1) / ways.length })) });

/** The doors like that in a room, if it has any. */
export const locks = ({ does }: Pick<Sim['fight'], 'does'>): Doing | undefined => does.find((h): h is Doing => h.part.do === 'locks');
/** Whether the way in there is one she's locked. */
export const locked = ({ key }: Pick<Sim['fight'], 'key'>, x: number): boolean => key?.on === 'way' && key.x === x;

const near = ({ player: { x, y }, top }: Sim['fight'], way: number) => Math.abs(x - way) < NEAR.wide && y < top + NEAR.deep;
/** She takes the bar off the one she's at, or she's just come in by it. */
export function letDown(fight: Sim['fight']): void { const here = locks(fight), way = here?.now.ways.find((w) => near(fight, w.x)); if (way) here!.now.by = way.x; }
/** They're all thrown open, whatever the lights are doing. */
export function rush(s: Sim, { part: { rush }, now }: Doing): void {
	const { fight } = s;
	// However long she's stood there, it takes her as long again to get the bar across.
	fight.player.still = 0;
	fight.rush = { left: Math.round(rush!.many + farOut(s) * rush!.perMinute), came: 0 };
	now.ways.forEach((w, i) => { Object.assign(w, { open: true, next: FIRST.in + i * FIRST.apart }); say(s, { type: 'break', x: w.x, y: fight.top, size: 14 }); });
}
/** One comes in through it, if there's room. */
function comesIn(s: Sim, { part }: Doing, way: Way): void {
	const { fight } = s, y = fight.top + 7;
	if (!fight.rush) return climbIn(s, way.x, y, part.joins, 'any');
	const { most, brings } = part.rush!, { rush } = fight;
	if (rush.left <= 0 || fight.growth.length + fight.coming.length >= most) return;
	if ((rush.came + 1) % brings.every === 0) fight.coming.push({ kind: brings.enemy, x: way.x, y, left: CLIMBS });
	else { const was = fight.coming.length; climbIn(s, way.x, y, part.joins, 'any'); if (fight.coming.length === was) return; }
	rush.left--;
	rush.came++;
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { fight } = s, { part, now } = here, { rush } = fight, over = !!fight.over || (!fight.nests && !rush);
	if (now.by !== undefined && !near(fight, now.by)) delete now.by;
	// Whatever was out there goes with the rest, and the doors swing to.
	if (over) { if (fight.over !== 'down' && fight.key?.on === 'way') delete fight.key; for (const w of now.ways) if (w.open && fight.over !== 'down') { w.open = false; say(s, { type: 'shuts', x: w.x, y: fight.top }); } return; }
	for (const w of now.ways) {
		const shut = locked(fight, w.x);
		if (w.open === shut) { w.open = !shut; if (w.open) { w.next = Math.max(w.next, FIRST.in); say(s, { type: 'break', x: w.x, y: fight.top, size: 14 }); } }
		if (shut) {
			// What was on its way in through it is still out there.
			const caught = fight.coming.filter((m) => m.y < fight.top + 14 && Math.abs(m.x - w.x) < DOORWAY);
			if (caught.length) { fight.coming = fight.coming.filter((m) => !caught.includes(m)); if (rush) { rush.left += caught.length; rush.came -= caught.length; } }
			continue;
		}
		if ((w.next -= dt) > 0) continue;
		w.next = rush ? part.rush!.comes : part.comes;
		noise(s, part.sounds?.comes, { x: w.x, y: fight.top });
		comesIn(s, here, w);
	}
}
/** Whether they've all come, and she's seen to every one. */
export const rushed = ({ rush, growth, coming }: Sim['fight']): boolean => !!rush && rush.left <= 0 && !growth.length && !coming.length;
/** How much of it is over, out of 1. */
export const seenTo = ({ rush, growth, coming }: Sim['fight']): number => (rush ? Math.max(0, rush.came - growth.length - coming.length) / (rush.left + rush.came || 1) : 0);
/** The door she's near enough to lock, whichever way she's facing. */
export function byWay({ fight }: Pick<Sim, 'fight'>): Way | undefined {
	const { ways, by } = locks(fight)?.now ?? { ways: [] }, far = (w: Way) => Math.abs(w.x - fight.player.x);
	return ways.filter((w) => w.open && w.x !== by && near(fight, w.x)).sort((a, b) => far(a) - far(b))[0];
}
