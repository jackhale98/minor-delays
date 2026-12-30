import { list, more, sounds, word } from '../../content/shape.ts';
import type { Box } from '../content.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import { between } from '../random.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';

/** Growth sits down in rows and watches whatever's lit up in front of them. The rows are every `thing` in the room, with a seat `each` so many pixels. Each one watches for this many seconds, from the least to the most, and then it comes for her. So does the first row behind her if she stands in their light, once they've had `turns` seconds to turn round and look. So does whoever's hit, and everybody whose picture goes off. A jolt makes the front rows look round. */
export interface Sits { do: 'sits'; thing: string; each: number; watches: number[]; turns: number; sounds?: Noises }
/** Who's sitting where: which row and which seat, how long it'll watch, whether it's got there, how much health it had, and how long until it's up once it's looking round. Then who has been already. */
export interface Seat { id: number; row: number; x: number; left: number; there: boolean; had: number; up?: number }
export interface House { seats: Seat[]; been: number[]; blocks: number }
export type Doing = Always<Sits, House>;
type At = { x: number; y: number };

export const shape = { thing: word, each: more, watches: list(more, 2), turns: more, sounds };
export const wrong = (_: unknown, { watches: [least = 0, most = 0] }: Sits): string[] => (least > most ? ['it says how long they watch with the least first.'] : []);
/** It never does anything to her itself. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far to each side of a row's middle the light on it goes, by the wall and by the row. How long she can be in it. How much room there is past the end of a row, and how fast anything that hardly walks goes to its seat. */
const LIGHT = { wall: 22, side: 4, blocks: 0.3 }, AISLE = 11, PACE = 30;

/** The rows, from the front of the room. Each has the light that falls on it. */
export interface Row { box: Box; /** Its middle, and the lit thing it's in front of, if there is one. */ x: number; lit: ThingHere | null }
export function rowsOf({ fight, content }: Pick<Sim, 'fight' | 'content'>, { thing }: Sits): Row[] {
	const screens = fight.things.filter((t) => content.things[t.kind]!.flashes);
	return fight.things.filter((t) => t.kind === thing && t.box).sort((a, b) => a.box![1] - b.box![1]).map(({ box: b }) => { const box = b!, x = (box[0] + box[2]) / 2; return { box, x, lit: [...screens].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null }; });
}
/** Whether there's anything on to watch. */
const on = ({ lit }: Row) => !lit || lit.spent <= 0;
/** How far to each side of the middle its light goes, this far down the room. */
export const beam = ({ box }: Row, top: number, y: number): number => LIGHT.wall + ((box[2] - box[0]) / 2 + LIGHT.side - LIGHT.wall) * clamp((y - top) / (box[1] - top || 1), 0, 1);
/** Whether somebody's between it and what it's lit by, and in the way. */
export const inLight = ({ fight: { top } }: Pick<Sim, 'fight'>, row: Row, at: At): boolean => on(row) && at.y < row.box[1] && Math.abs(at.x - row.x) < beam(row, top, at.y);
/** Where something sits: behind the back of the row, so only its head's above it. */
const spot = (s: Sim, row: Row, x: number, e: Growth): At => ({ x, y: row.box[1] - s.content.enemies[e.kind]!.size * 0.6 - 1 });

/** Whoever's sitting there, as it's drawn: with its back to her, or looking round. */
export const sitting = ({ now }: Doing, e: Growth): 'back' | 'round' | null => { const seat = now.seats.find((o) => o.id === e.id); return !seat?.there ? null : seat.up === undefined ? 'back' : 'round'; };
const would = (s: Sim, e: Growth): boolean => { const { rooted, size } = s.content.enemies[e.kind]!; return !rooted && size < 20 && e.health > 0 && !e.asleep && !e.got && e.stage === 0 && !aloft(s, e); };

export const begins = (): House => ({ seats: [], been: [], blocks: 0 });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content } = s, rows = rowsOf(s, part), p = fight.player, alive = new Map(fight.growth.map((e) => [e.id, e]));
	if (!rows.length) return;
	now.been = now.been.filter((id) => alive.has(id));
	const leaves = (seat: Seat) => { now.seats = now.seats.filter((o) => o !== seat); now.been.push(seat.id); };
	/** They look round first, so there's a moment to get out of the way. */
	const rouse = (i: number) => {
		const all = now.seats.filter((o) => o.row === i && o.there && o.up === undefined);
		if (all.length) noise(s, part.sounds?.warns, { x: rows[i]!.x, y: rows[i]!.box[1] });
		for (const seat of all) seat.up = part.turns;
		return all.length > 0;
	};
	for (const seat of [...now.seats]) {
		const e = alive.get(seat.id), row = rows[seat.row]!;
		if (!e || !would(s, e)) { leaves(seat); continue; }
		// Being hit is as good as being in the way.
		if (!on(row) || e.health < seat.had - 0.01 && e.rusting <= 0) { leaves(seat); continue; }
		seat.had = e.health;
		if (seat.there && seat.up === undefined && (seat.left -= dt) <= 0) seat.up = part.turns;
		if (seat.up !== undefined && (seat.up -= dt) <= 0) leaves(seat);
	}
	// The first row behind her that has anybody in it. Once they're up it's the next one's turn.
	const inWay = rows.findIndex((row, i) => inLight(s, row, p) && now.seats.some((o) => o.row === i && o.there && o.up === undefined));
	now.blocks = inWay < 0 ? 0 : now.blocks + dt;
	if (now.blocks > LIGHT.blocks && !fight.over) { rouse(inWay); now.blocks = 0; }
	if (fight.lurch > 0.55) for (const [i, row] of rows.entries()) if (!rows.some((o) => o.x === row.x && o.box[1] < row.box[1])) rouse(i);
	for (const e of fight.growth) {
		if (!would(s, e) || now.been.includes(e.id) || now.seats.some((o) => o.id === e.id) || e.stun > 0) continue;
		// The nearest seat with nobody in it, or in the way of it. A big one takes up two.
		const { size } = content.enemies[e.kind]!, all = rows.flatMap((row, i) => (on(row) ? Array.from({ length: Math.round((row.box[2] - row.box[0]) / part.each) }, (_, k) => ({ row: i, x: row.box[0] + (k + 0.5) * part.each, y: row.box[1] })) : []));
		const free = all.filter((o) => !now.seats.some((t) => t.row === o.row && Math.abs(t.x - o.x) < Math.max(part.each * 0.9, (size + content.enemies[alive.get(t.id)!.kind]!.size) * 0.8))).sort((a, b) => apart(a, e) - apart(b, e))[0];
		if (free) now.seats.push({ id: e.id, row: free.row, x: free.x, left: between(s.run, part.watches[0]!, part.watches[1]!), there: false, had: e.health });
	}
}

/** To its seat by the aisle, and along the row without treading on anybody. */
export function walks(s: Sim, { part, now }: Doing, e: Growth, dt: number): [number, number] | null {
	const seat = now.seats.find((o) => o.id === e.id);
	if (!seat || !would(s, e)) return null;
	const rows = rowsOf(s, part), row = rows[seat.row]!, to = spot(s, row, seat.x, e), { behavior } = s.content.enemies[e.kind]!, pace = Math.max(PACE, 'speed' in behavior ? behavior.speed : 0);
	const go = (x: number, y: number): [number, number] => { const d = Math.hypot(x - e.x, y - e.y), fast = Math.min(pace, d / dt); return d < 0.01 ? [0, 0] : [(x - e.x) / d * fast, (y - e.y) / d * fast]; };
	if (seat.there || apart(e, to) < 1.5) {
		// Whatever pushed it out of its seat, it's gone.
		if (seat.there && apart(e, to) > part.each) seat.there = false; else { seat.there = true; e.face = seat.up === undefined ? 1 : s.fight.player.x < e.x ? -1 : 1; return go(to.x, to.y); }
	}
	const between = rows.filter(({ box: [l, t, r, b] }) => e.x > l - AISLE + 1 && e.x < r + AISLE - 1 && Math.min(e.y, to.y) < b && Math.max(e.y, to.y) > t);
	if (!between.length || Math.abs(e.y - to.y) < 3) return Math.abs(e.y - to.y) < 3 || seat.x === e.x ? go(to.x, to.y) : go(e.x, to.y);
	const [l, , r] = between[0]!.box, left = l - AISLE, right = r + AISLE;
	return go((left > 14 && Math.abs(e.x - left) + Math.abs(to.x - left) < Math.abs(e.x - right) + Math.abs(to.x - right)) || right > s.fight.width - 14 ? left : right, e.y);
}
export const leads = (e: Growth, { now }: Doing): boolean => now.seats.some((o) => o.id === e.id);
