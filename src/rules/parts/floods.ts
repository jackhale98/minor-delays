import { amount, fields, list, maybe, more, number, share, some, sounds, way, whole, word } from '../../content/shape.ts';
import { look } from '../finds.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { safe } from '../fight.ts';
import { apart, gift, noise, say } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import { between, random } from '../random.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { keepOut, place, WALL } from '../surroundings.ts';

/** Water comes in over the floor and goes out again, over and over. `way` is 1 if it comes from the left end and -1 from the right. `low` and `high` are how far along its edge is when it's out and when it's in, halfway up the floor, and `lean` is how much farther right that is for every row up. It's out for `out` seconds, shows that it's turning for `warns`, takes `comes` to come in, is in for `stays` and takes `goes` to go. `water` is something wet from things/, so what's in it is what that does: current, if it's live, and boots stop that. It never pushes her. It carries cells in ahead of it, and covers any nest it gets to. */
export interface Floods {
	do: 'floods'; water: string; way: 1 | -1; low: number; high: number; lean: number; out: number; warns: number; comes: number; stays: number; goes: number;
	/** How much of its pace growth has in the water, and whatever swims has out of it. It can't lunge from there either. */
	slows: number; strands: number;
	/** What comes in with it, and how many there can be at once. */
	brings?: { enemy: string; many: number };
	/** What it leaves on the floor it's been over: so many cells, and one time in so many a find as well. */
	leaves?: { cells: number; find: string; luck: number };
	/** Past the back of the floor it can be seen as far up as this row, leaning this much. */
	far?: [number, number];
	sounds?: Noises;
}
/** Something it'll leave: where, and how far in the water has to be to cover that. */
interface Left { x: number; y: number; in: number; find?: string }
/** How many seconds into it this one is, how far in it is from 0 to 1, the water itself, what it's still to leave, and what it has left that isn't a cell. */
export interface Tide { time: number; at: number; water: number | null; leaves: Left[]; left: number[] }
export type Doing = Always<Floods, Tide>;

type At = { x: number; y: number };

export const shape = {
	water: word, way, low: number, high: number, lean: number, out: more, warns: more, comes: more, stays: more, goes: more, slows: some, strands: some,
	brings: maybe(fields<NonNullable<Floods['brings']>>({ enemy: word, many: whole })), leaves: maybe(fields<NonNullable<Floods['leaves']>>({ cells: whole, find: word, luck: share })), far: maybe(list(amount, 2)), sounds
};

/** How much floor has to stay dry on every row, and how far from the water's edge she starts. */
const DRY = 40;
/** How far past the edge it gets her, how far out the ones that come with it are, and how fast it carries what floats. */
const NEAR = 2, OUT = [26, 60] as const, FLOATS = 46;
/** How long what it brought can't lunge once it's stranded, over and over, and how near she has to be to pick something up. */
const FLOPS = 0.5, PICKS = 14;

const middle = ({ top, bottom }: Pick<Room, 'top' | 'bottom'>): number => (top + bottom) / 2;
/** How far along its edge is on a row, when it's this far in. */
export const edge = ({ low, high, lean }: Floods, room: Pick<Room, 'top' | 'bottom'>, at: number, y: number): number => low + (high - low) * at + (middle(room) - y) * lean;
/** How far in it has to be to get to a spot. Nothing or less is always in it, and more than 1 never is. */
export const reaches = (part: Floods, room: Pick<Room, 'top' | 'bottom'>, { x, y }: At): number => (x - edge(part, room, 0, y)) / (part.high - part.low);
/** How far into the water somewhere is, in pixels. Less than nothing is dry. */
export const deep = ({ part, now }: Doing, room: Pick<Room, 'top' | 'bottom'>, { x, y }: At): number => (edge(part, room, now.at, y) - x) * part.way;

export function wrong(c: FightContent, part: Floods, r: Room | null): string[] {
	if (!r) return ['water comes in over a room, and not along a stretch of line.'];
	const { water, way, low, high, brings, leaves } = part, dry = (y: number) => { const x = edge(part, r, 1, y); return way > 0 ? r.width - x : x; };
	return [
		...(c.things[water]?.wet ? [] : [`its water is "${water}", and there's nothing wet called that in content/things/.`]),
		...((high - low) * way <= 0 || low < 0 || low > r.width ? ['its water has to come farther in from its own end of the room, and start inside it.'] : []),
		...(Math.min(dry(r.top), dry(r.bottom)) < DRY ? [`its water leaves less than ${DRY} pixels dry on some rows.`] : []),
		...taken(r).filter((at) => at.what !== 'a nest' && reaches(part, r, at) < 1 + DRY / 2 / Math.abs(high - low)).map(({ what }) => `its water gets to ${what}.`),
		...(brings && !c.enemies[brings.enemy]?.swims ? [`its water brings "${brings.enemy}", which can't swim.`] : []),
		...(leaves && !c.finds[leaves.find]?.thing ? [`its water leaves "${leaves.find}", which nobody could see lying there.`] : [])
	];
}

const all = ({ out, warns, comes, stays, goes }: Floods): number => out + warns + comes + stays + goes;
/** How far in it is, this many seconds after it was last out. */
function tide({ out, warns, comes, stays, goes }: Floods, time: number): number {
	const t = time - out - warns;
	return t < 0 ? 0 : t < comes ? t / comes : t < comes + stays ? 1 : Math.max(0, 1 - (t - comes - stays) / goes);
}
/** What it's doing: out, about to turn, coming in, in, or going out. */
export function doing({ part: { out, warns, comes, stays }, now: { time } }: Doing): 'out' | 'turning' | 'coming' | 'in' | 'going' {
	return time < out ? 'out' : time < out + warns ? 'turning' : time < out + warns + comes ? 'coming' : time < out + warns + comes + stays ? 'in' : 'going';
}
/** The lights are on, so it's only going out, and there's no current in it. */
const over = ({ fight }: Pick<Sim, 'fight'>): boolean => fight.over === 'lit' || fight.lights === 'on';

/** Nothing in it can hurt her. That's so on any platform that's lit as well. */
const calm = (s: Pick<Sim, 'fight'>): boolean => over(s) || safe(s.fight);

/** The water gets there at the pace it comes in. With boots on it doesn't matter. */
export function soon(s: Sim, { part, now }: Doing, at: At): number {
	const { out, warns, comes } = part, on = reaches(part, s.fight, { x: at.x - NEAR * part.way, y: at.y }), next = out + warns + on * comes - now.time;
	if (on >= 1 || calm(s) || !s.content.things[part.water]!.live || gift(s, 'boots')) return Infinity;
	if (now.at > on || on <= 0) return -1;
	return next > 0 ? next : next + all(part);
}

export const begins = (): Tide => ({ time: 0, at: 0, water: null, leaves: [], left: [] });

/** What there is to find once it's gone: some cells, and now and then something better. */
function leave(s: Sim, { part, now }: Doing): void {
	const { run, fight } = s, { cells, find, luck } = part.leaves!, some = Array.from({ length: cells + (random(run) < luck ? 1 : 0) }, (_, i): Left => {
		const on = between(run, 0.15, 0.85), y = between(run, fight.top + 14, fight.bottom - 10), spot = { x: edge(part, fight, on, y), y };
		keepOut(s, spot, 6);
		return { x: Math.min(fight.width - WALL, Math.max(WALL, spot.x)), y: spot.y, in: on, ...(i === cells && { find }) };
	});
	now.leaves = some;
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { run, fight } = s, { way, brings, leaves } = part, p = fight.player, mid = middle(fight), before = doing(here), was = now.at;
	if (over(s)) now.at = Math.max(0, now.at - dt / part.goes);
	else { now.time = (now.time + dt) % all(part); now.at = tide(part, now.time); }
	let water = fight.things.find((t): t is ThingHere => t.id === now.water);
	if (!water) { place(s, part.water, way > 0 ? 0 : fight.width, mid); water = fight.things.at(-1)!; now.water = water.id; water.lean = part.lean; }
	const x = Math.min(fight.width, Math.max(0, edge(part, fight, now.at, mid)));
	water.fills = way > 0 ? [0, x] : [x, fight.width];
	if (calm(s)) water.still = true;
	const is = doing(here);
	if (is !== before && !over(s)) {
		if (is === 'turning') noise(s, part.sounds?.warns, p);
		if (is === 'coming') {
			noise(s, part.sounds?.comes, p);
			// Nothing gets in where it's safe.
			if (brings && !safe(fight)) for (let n = brings.many - fight.growth.filter((e) => e.kind === brings.enemy).length; n > 0; n--) { const y = between(run, fight.top + 10, fight.bottom - 8), x = edge(part, fight, 0, y) - way * between(run, ...OUT); fight.coming.push({ kind: brings.enemy, x: Math.min(fight.width - WALL, Math.max(WALL, x)), y, left: 0.8 }); }
		}
		if (is === 'going') { noise(s, part.sounds?.over, p); if (leaves) leave(s, here); }
	}
	// Cells float, so they come in with it and are left where it got to.
	if (now.at >= was) for (const h of [...fight.hearts, ...fight.bait && fight.bait.by === undefined ? [fight.bait] : []]) if (deep(here, fight, h) > 0) { h.x += way * Math.min(FLOATS * dt, deep(here, fight, h)); if (h !== fight.bait) h.left += dt; }
	for (const o of now.leaves) if (o.in > now.at) {
		if (!o.find) fight.hearts.push({ x: o.x, y: o.y, left: all(part) - part.stays });
		else { place(s, s.content.finds[o.find]!.thing!, o.x, o.y); now.left.push(fight.things.at(-1)!.id); }
	}
	now.leaves = now.leaves.filter((o) => o.in <= now.at);
	for (const t of fight.things) if (now.left.includes(t.id)) {
		// It goes out with the next one.
		if (deep(here, fight, t) > 0) t.left = 0;
		else if (apart(t, p) < PICKS) { t.left = 0; run.found.push(look(s.content, run, leaves!.find)); say(s, { type: 'found', x: t.x, y: t.y }); }
	}
	now.left = now.left.filter((id) => fight.things.some((t) => t.id === id && t.left !== 0));
	for (const e of fight.growth) {
		const wet = deep(here, fight, e) > 0;
		if (e.nest) { if (wet) e.under = true; else delete e.under; } else if (!wet && !e.stage && s.content.enemies[e.kind]!.swims) e.timer = Math.max(e.timer, FLOPS);
	}
}
/** Growth wades, and what swims can hardly move without it. */
export const slows = (s: Sim, here: Doing, e: Growth): number => (s.content.enemies[e.kind]!.swims ? (deep(here, s.fight, e) > 0 ? 1 : here.part.strands) : deep(here, s.fight, e) > 0 ? here.part.slows : 1);
