import { amount, list, maybe, more, number, sounds, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { DASH, SPEED } from '../fight.ts';
import { comeAt } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, die, frozen, hurt, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, been, rests } from '../parts.ts';
import type { Sim } from '../state.ts';
import { place } from '../surroundings.ts';

/**
 * This much of the floor is loose, in pieces `wide` and `deep`. When she dashes off one it goes `holds` seconds later, with whatever's on it,
 * and it's back up `out` seconds after that. The one she lands on stays. While it's gone there's a `gap` from things/ there, and nobody can
 * walk over that. A dash carries her across if she lands past it. If she doesn't, she goes in as well. A piece with a nest on it, or anything
 * else that's in the way, stays put. The one at `first` goes by itself as she comes in, with something on it, so she's seen it happen.
 */
export interface Dips { do: 'dips'; box: Box; gap: string; wide: number; deep: number; holds: number; out: number; first?: [number, number]; sounds?: Noises }
/** A piece that's come loose: which, the seconds until it goes, or less than nothing for how long it's been gone, and the gap that's there then. */
export interface Loose { n: number; left: number; gap: number | null }
/** The piece she was on, or -1 on firm floor, whether she was dashing, every piece that's going or gone, and whether the first one's still to go. */
export interface Boards { on: number; dashed: boolean; loose: Loose[]; first: boolean }
export type Doing = Always<Dips, Boards>;

type At = { x: number; y: number };

export const shape = { box: list(amount, 4), gap: word, wide: more, deep: more, holds: more, out: more, first: maybe(list(number, 2)), sounds };

/** How far a dash goes, along the room and up or down it. */
export const reach = (): [number, number] => [SPEED.dash * DASH.lasts, SPEED.dash * DASH.lasts * DASH.deep];
/** How far past the edge she has to land to go in. Any less and she makes it. */
export const EDGE = 6;
/** How long it takes her to climb out, and how much firm floor there has to be past each end. */
const CLIMBS = 0.35, BESIDE = 24;
/** How long the first one has before it goes. Whatever comes up on it is there for the last bit of that. */
const FIRST = 1.3;

/** How many pieces there are along it and down it. */
export const pieces = ({ box: [l, t, r, b], wide, deep }: Dips): [number, number] => [Math.round((r - l) / wide), Math.round((b - t) / deep)];
/** Which piece somewhere's on, counted along the back row first, or -1 on firm floor. */
export function pieceAt(part: Dips, { x, y }: At): number {
	const { box: [l, t, r, b], wide, deep } = part, [along, down] = pieces(part);
	return x <= l || x >= r || y < t - 4 || y > b + 4 ? -1 : Math.max(0, Math.min(down - 1, Math.floor((y - t) / deep))) * along + Math.min(along - 1, Math.floor((x - l) / wide));
}
/** The floor a piece takes up. */
export function boxOf(part: Dips, n: number): Box { const { box: [l, t], wide, deep } = part, [along] = pieces(part), x = l + (n % along) * wide, y = t + Math.floor(n / along) * deep; return [x, y, x + wide, y + deep]; }
const inBox = ([l, t, r, b]: Box, { x, y }: At, by = 0): boolean => x > l + by && x < r - by && y > t + by && y < b - by;
/** Whether there's something on this one that keeps it there for good. */
export function fixed(c: FightContent, part: Dips, room: Room, n: number): boolean {
	const box = boxOf(part, n), { nests, things } = room;
	return (nests?.at ?? []).some((at) => inBox(box, at, -c.enemies[nests!.enemy]!.size)) || things.some((o) => o.thing && c.things[o.thing]!.solid && !o.box && inBox(box, o, -(o.size ?? c.things[o.thing]!.size)));
}

export function wrong(c: FightContent, part: Dips, r: Room | null): string[] {
	if (!r) return ['a floor that goes is in a room, and not along a stretch of line.'];
	const { box: [left, top, right, bottom], wide, deep, first } = part, gap = c.things[part.gap], [along, down] = reach(), [many, rows] = pieces(part), shows = first && pieceAt(part, { x: first[0], y: first[1] });
	if (left >= right || top >= bottom) return ['its loose floor is left, top, right and bottom, in that order.'];
	return [
		...(gap?.solid && gap.over ? [] : [`its floor leaves "${part.gap}", and that isn't something in content/things/ that's solid and that she can dash over.`]),
		...(wide > along - EDGE || deep > down - EDGE ? [`its pieces are too big to dash across. They can be ${Math.floor(along - EDGE)} by ${Math.floor(down - EDGE)}.`] : []),
		...(Math.abs(many * wide - (right - left)) + Math.abs(rows * deep - (bottom - top)) > 0.01 ? ['its loose floor isn\'t a whole number of pieces along and down.'] : []),
		...(left < BESIDE || right > r.width - BESIDE || top < r.top || bottom > r.bottom ? [`its loose floor needs ${BESIDE} pixels of firm floor past each end.`] : []),
		...(shows !== undefined && (shows < 0 || fixed(c, part, r, shows)) ? ['the first piece to go isn\'t one that can.'] : []),
		...[...taken(r).filter((at) => at.what !== 'a nest'), ...(r.uses ?? []).map((u) => ({ ...u, what: `where she'd stand to use "${u.does}"` }))].filter((at) => inBox(part.box, at)).map(({ what }) => `${what} is on its loose floor.`),
		...r.things.filter((t) => t.box && t.thing && c.things[t.thing]?.solid && t.box[0] < right && t.box[2] > left && t.box[1] < bottom && t.box[3] > top).map((t) => `its ${t.thing} is a wall on its loose floor.`)
	];
}

/** Only for whoever's on a piece that's going, or where one's gone. */
export function soon({ fight }: Sim, { part, now }: Doing, at: At): number { const n = pieceAt(part, at), on = n < 0 ? undefined : now.loose.find((o) => o.n === n); return !on || rests(fight) ? Infinity : on.left > 0 ? on.left : -1; }

/** A dash off a piece, or right across one, drops whatever's on it in the sea, as long as she comes down on floor herself. The first is the one that takes the most with it. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight, content } = s, { part, now } = here, p = fight.player, room = content.rooms[fight.room]!, [along, down] = reach();
	if (rests(fight)) return [];
	const others = fight.growth.filter((e) => e.health > 0 && !e.asleep && !aloft(s, e)), walking = others.filter((e) => !content.enemies[e.kind]!.rooted && apart(e, p) < along + CLOSE);
	return !walking.length ? [] : Array.from({ length: 16 }, (_, i): Help & { takes: number } => {
		const way = { x: Math.cos(i * Math.PI / 8) * along, y: Math.sin(i * Math.PI / 8) * down }, at = (share: number) => ({ x: p.x + way.x * share, y: p.y + way.y * share }), to = at(1), last = pieceAt(part, to);
		const go = new Set([0, 0.2, 0.4, 0.6, 0.8].map((share) => pieceAt(part, at(share))).filter((n) => n >= 0 && n !== last && !now.loose.some((o) => o.n === n) && !fixed(content, part, room, n)));
		return { ...to, left: Infinity, dash: true, takes: walking.filter((e) => [...go].some((n) => inBox(boxOf(part, n), e, -content.enemies[e.kind]!.size))).reduce((sum, e) => sum + e.health, 0) };
	}).filter((to) => to.takes >= WORTH && to.x > 12 && to.x < fight.width - 12 && to.y > fight.top + 4 && to.y < fight.bottom - 2 && soon(s, here, to) > 1 && others.every((e) => apart(e, to) - content.enemies[e.kind]!.size > 12)).sort((a, b) => b.takes - a.takes);
}
/** How far past the end of a dash it still looks, and how much health there has to be on what goes. */
const CLOSE = 14, WORTH = 5;

/** The nearest spot on floor that's staying there, this far in from its edge. */
function firm({ part, now }: Doing, width: number, who: At, inside = EDGE): At {
	const { box: [left, , right] } = part, [along, down] = pieces(part), away = new Set(now.loose.map((o) => o.n)), within = (at: number, from: number, to: number) => Math.max(from + inside, Math.min(to - inside, at));
	return [{ x: within(who.x, left - BESIDE, left), y: who.y }, { x: within(who.x, right, Math.min(width, right + BESIDE)), y: who.y }, ...Array.from({ length: along * down }, (_, n) => n).filter((n) => !away.has(n)).map((n) => { const [l, t, r, b] = boxOf(part, n); return { x: within(who.x, l, r), y: within(who.y, t, b) }; })].sort((a, b) => apart(a, who) - apart(b, who))[0]!;
}

export const begins = ({ first }: Dips): Boards => ({ on: -1, dashed: false, loose: [], first: !!first });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player, over = rests(fight), on = pieceAt(part, p), dashing = p.dashing > 0;
	if (now.first && !over) {
		const [x, y] = part.first!;
		now.first = false;
		now.loose.push({ n: pieceAt(part, { x, y }), left: FIRST, gap: null });
		if (!been(s)) comeAt(s, x, y);
		noise(s, part.sounds?.warns, { x, y });
	}
	if (!over && (dashing || now.dashed) && now.on >= 0 && now.on !== on && !now.loose.some((o) => o.n === now.on) && !fixed(content, part, content.rooms[fight.room]!, now.on)) {
		const [l, t, r, b] = boxOf(part, now.on);
		now.loose.push({ n: now.on, left: part.holds, gap: null });
		noise(s, part.sounds?.warns, { x: (l + r) / 2, y: (t + b) / 2 });
	}
	Object.assign(now, { on, dashed: dashing });
	for (const o of now.loose) {
		const was = o.left, box = boxOf(part, o.n), at = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 };
		// With nothing left to fight, they're all put back. While everything's stopped, so are they.
		o.left = over ? -part.out : frozen(fight) ? o.left : o.left - dt;
		if (!over && was > 0 && o.left <= 0) {
			place(s, part.gap, at.x, at.y, undefined, null, box);
			o.gap = fight.things.at(-1)!.id;
			say(s, { type: 'splash', ...at, size: part.wide / 2 });
			noise(s, part.sounds?.comes, at);
		}
		if (o.left > -part.out) continue;
		const gap = fight.things.find((t) => t.id === o.gap);
		if (gap) { gap.left = 0; noise(s, part.sounds?.over, at); }
	}
	now.loose = now.loose.filter((o) => o.left > -part.out);
	// Where there's nothing to stand on. The line between two that are gone is as wet as the rest of it.
	const gone = (at: At) => { const n = pieceAt(part, at); return now.loose.some((o) => o.left <= 0 && o.n === n); };
	// What she could pick up is never out of reach.
	for (const h of [...fight.hearts, ...fight.bait && fight.bait.by === undefined ? [fight.bait] : []]) if (gone(h)) Object.assign(h, firm(here, fight.width, h));
	for (const { n, left } of now.loose) if (left <= 0) {
		// It takes whatever has so much as a foot on it. After that it's only what's knocked or thrown in.
		const box = boxOf(part, n), just = left > -dt;
		for (const e of [...fight.growth]) if (e.health > 0 && !content.enemies[e.kind]!.rooted && !aloft(s, e) && inBox(box, e, just ? -content.enemies[e.kind]!.size : 0)) { say(s, { type: 'splash', x: e.x, y: e.y, size: 8 }); die(s, e, true); }
	}
	if (dashing || !gone(p)) return;
	// If she's nearly on floor that's there, she makes it.
	const at = { x: p.x, y: p.y };
	if (apart(firm(here, fight.width, at, 0), at) <= EDGE) Object.assign(p, firm(here, fight.width, at, 4));
	else {
		say(s, { type: 'splash', ...at, size: 10 });
		hurt(s, at, part.gap);
		Object.assign(p, firm(here, fight.width, at), { vx: 0, vy: 0, thrown: CLIMBS });
	}
	now.on = pieceAt(part, p);
}
