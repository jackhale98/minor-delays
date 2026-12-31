import { amount, list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { throwAt } from '../fling.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, frozen, hit, hurt, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { crosses, edge, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Something big with an engine, and growth at the wheel. It comes for her, from anywhere in the room. There's one at each of `at`. The first starts up `first`
 * seconds after she comes in, and each has `rests` seconds between one go and the next. It turns to face her for `warns` seconds, and for the last `sets` of
 * those it's made up its mind. Then it goes straight that way at `speed`, until it's `past` beyond where she was, or at the end of the floor. It goes over whoever's in its way, which is
 * `wide`. That hurts her, does `damage` to growth and `harm` to growth that's rooted, and whatever it's gone over is flat for `flat` seconds. Anything
 * solid stops it, and so does another of them. Then it's out for `out` seconds. Nothing she does hurts it.
 */
export interface Charges { do: 'charges'; thing: string; at: [number, number][]; /** What she's told the first time it's gone over anything rooted. */ hint?: string; first: number; rests: number; warns: number; sets: number; speed: number; wide: number; past: number; damage: number; harm: number; flat: number; out: number; sounds?: Noises }
/** One of them. The seconds until it does the next thing, which way it's facing, and, once it's starting up or on its way, how far that is, how far it's been and what it's gone over. */
export interface Roller extends At { is: 'rests' | 'warns' | 'goes' | 'out'; left: number; way: At; far: number; been: number; hit: number[] }
export interface Charging { all: Roller[] }
export type Doing = Always<Charges, Charging>;

export const shape = { thing: word, at: list(list(number, 2), 1), hint: maybe(word), first: more, rests: amount, warns: more, sets: more, speed: more, wide: more, past: amount, damage: whole, harm: whole, flat: amount, out: amount, sounds };

/** How much room she takes up. */
const HER = 5;
/** How much of its front has to meet something for that to stop it. */
const MEETS = 0.25;
/** How near growth is when she has other things to do, how far she keeps from a nest on her way round it, and how far behind it she stands to have it gone over. */
const CLOSE = 45, ROUND = 30, BEHIND = { least: 36, most: 130 };

export function wrong(_: FightContent, { warns, sets }: Charges, r: Room | null): string[] {
	if (!r) return ['nothing charges at her along a stretch of line. It needs a room.'];
	return sets >= warns ? ['it makes up its mind before it starts up.'] : [];
}

export const begins = ({ at, first, warns }: Charges): Charging => ({ all: at.map(([x, y], i) => ({ x, y, is: 'rests', left: first + i * warns, way: { x: -1, y: 0 }, far: 0, been: 0, hit: [] })) });

const box = (t: ThingHere): [number, number, number, number] => t.box ?? [t.x - t.size, t.y - t.size / 2, t.x + t.size, t.y + t.size / 2];
const solid = (s: Sim): ThingHere[] => s.fight.things.filter((t) => s.content.things[t.kind]!.solid && t.size > 0);
/** The way it'd go to get to her from there, and on past where she is. */
function toward(s: Sim, part: Charges, o: At, to: At): Pick<Roller, 'way' | 'far'> {
	const { fight } = s, d = apart(o, to) || 1, x = (to.x - o.x) / d, y = (to.y - o.y) / d, room = part.wide / 2;
	const ends = [x > 0 ? (fight.width - WALL - room - o.x) / x : x < 0 ? (WALL + room - o.x) / x : Infinity, y > 0 ? (fight.bottom - 4 - o.y) / y : y < 0 ? (fight.top + 8 - o.y) / y : Infinity];
	return { way: { x, y }, far: Math.max(0, Math.min(d + part.past, ...ends)) };
}
/** How far along the way and how far off to the side of it somewhere is. */
const along = (o: At, way: At, at: At) => { const x = at.x - o.x, y = at.y - o.y; return { on: x * way.x + y * way.y, off: Math.abs(x * way.y - y * way.x) }; };
/** How far it gets that way before something stops it, and what it goes over on the way that's rooted. */
export function ahead(s: Sim, part: Charges, all: Roller[], o: Roller): { far: number; stops: boolean; over: Growth[] } {
	let far = o.far - o.been, stops = false;
	for (const t of solid(s)) for (let at = 0; at < far; at += 4) if (crosses(box(t), { x: o.x + o.way.x * at, y: o.y + o.way.y * at }, o.way.x * 4, o.way.y * 4, part.wide * MEETS) && along(o, o.way, edge(t, o)).on > 0) { far = at; stops = true; }
	for (const r of all) if (r !== o) { const { on, off } = along(o, o.way, r), near = part.wide * 0.9; if (on > 0 && off < near && on - Math.sqrt(near * near - off * off) < far) { far = Math.max(0, on - Math.sqrt(near * near - off * off)); stops = true; } }
	return { far, stops, over: s.fight.growth.filter((e) => e.health > 0 && s.content.enemies[e.kind]!.rooted && !aloft(s, e) && (({ on, off }) => on > 0 && on < far + part.wide / 2 && off < part.wide / 2 + s.content.enemies[e.kind]!.size / 3)(along(o, o.way, e))) };
}

export function step(s: Sim, { part, now: { all } }: Doing, dt: number): void {
	const { fight, content } = s, p = fight.player;
	if (rests(fight) || fight.over) { for (const o of all) Object.assign(o, { is: 'rests', left: part.first }); return; }
	if (frozen(fight)) return;
	const aim = fight.bait ?? p;
	for (const o of all) {
		o.left -= dt;
		if (o.is === 'rests' || o.is === 'out') {
			if (o.left > 0) continue;
			Object.assign(o, { is: 'warns', left: part.warns, been: 0, hit: [], ...toward(s, part, o, aim) });
			noise(s, part.sounds?.warns, o);
		} else if (o.is === 'warns') {
			if (o.left > part.sets) Object.assign(o, toward(s, part, o, aim));
			if (o.left <= 0) { o.is = 'goes'; noise(s, part.sounds?.comes, o); }
		} else {
			const next = ahead(s, part, all, o), far = Math.min(part.speed * dt, next.far);
			o.x += o.way.x * far;
			o.y += o.way.y * far;
			o.been += far;
			const on = (at: At, size: number) => { const { on, off } = along(o, o.way, at); return on > -part.wide / 2 && on < part.wide / 2 + size && off < part.wide / 2 + size; };
			if (on(p, HER)) hurt(s, o, part.thing);
			for (const e of [...fight.growth]) {
				const { rooted, size } = content.enemies[e.kind]!;
				if (e.health <= 0 || o.hit.includes(e.id) || aloft(s, e) || !on(e, rooted ? size / 3 : size / 2)) continue;
				o.hit.push(e.id);
				e.stun = Math.max(e.stun, part.flat);
				if (!rooted) { const side = Math.sign((e.x - o.x) * o.way.y - (e.y - o.y) * o.way.x) || 1; throwAt(s, e, { x: clamp(e.x + side * o.way.y * 40, WALL, fight.width - WALL), y: clamp(e.y - side * o.way.x * 40, fight.top, fight.bottom) }, { damage: 0, harm: 0 }); }
				// Square on it does the most.
				const share = rooted ? clamp((part.wide / 2 + size - along(o, o.way, e).off) / (size * 2), 0, 1) : 1;
				hit(s, e, rooted ? part.harm * share : part.damage, { place: true });
				if (rooted) { say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y }); if (part.hint) say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: p.x, y: p.y }); }
			}
			if (next.stops && far >= next.far) { Object.assign(o, { is: 'out', left: part.out }); noise(s, part.sounds?.over, o); }
			else if (o.been >= o.far - 0.01) Object.assign(o, { is: 'rests', left: part.rests });
		}
	}
}

/** Anywhere along the way one's made up its mind to go, up to whatever stops it. */
export function soon(s: Sim, { part, now: { all } }: Doing, spot: At): number {
	if (rests(s.fight)) return Infinity;
	return Math.min(Infinity, ...all.map((o) => {
		if (o.is !== 'goes' && !(o.is === 'warns' && o.left <= part.sets)) return Infinity;
		const { on, off } = along(o, o.way, spot), room = part.wide / 2 + HER + 2;
		return off > room || on < -room || on > ahead(s, part, all, o).far + room ? Infinity : (o.is === 'warns' ? Math.max(0, o.left) : 0) + Math.max(0, on - room) / part.speed;
	}));
}

/** On the far side of a nest from the next one that's coming. */
export function helps(s: Sim, { part, now: { all } }: Doing): Help[] {
	const { fight, content } = s, p = fight.player, nests = fight.growth.filter((e) => e.health > 0 && content.enemies[e.kind]!.rooted);
	if (rests(fight) || !nests.length) return [];
	const o = all.filter((o) => o.is === 'warns' ? o.left > part.sets : o.is !== 'goes').sort((a, b) => (a.is === 'warns' ? 0 : a.left) - (b.is === 'warns' ? 0 : b.left))[0];
	if (!o) return [];
	// Not with something about to get her.
	if (fight.growth.some((e) => e.health > 0 && !nests.includes(e) && e.stun <= 0 && apart(e, p) < CLOSE)) return [];
	const left = (o.is === 'warns' ? o.left : o.left + part.warns) - part.sets;
	const spots = nests.flatMap((e) => {
		const d = apart(e, o) || 1, x = (e.x - o.x) / d, y = (e.y - o.y) / d, { size } = content.enemies[e.kind]!, { on } = along(e, { x, y }, p), at = (by: number) => ({ x: e.x + x * by, y: e.y + y * by });
		if (d < part.wide) return [];
		// Whichever spot on that line is the shortest walk.
		return [clamp(on, size + BEHIND.least, size + BEHIND.most), size + BEHIND.least].map(at).filter((to) => to.x > WALL + 8 && to.x < fight.width - WALL - 8 && to.y > fight.top + 8 && to.y < fight.bottom - 4 && ahead(s, part, all, { ...o, been: 0, ...toward(s, part, o, to) }).over.includes(e)).slice(0, 1);
	}).sort((a, b) => apart(a, p) - apart(b, p));
	const [to] = spots;
	if (!to) return [];
	// Round any nest that's in the way, on whichever side of it she's on.
	const d = apart(p, to) || 1, go = { x: (to.x - p.x) / d, y: (to.y - p.y) / d }, by = nests.map((e) => ({ e, ...along(p, go, e) })).filter(({ on, off }) => on > 0 && on < d && off < ROUND).sort((a, b) => a.on - b.on)[0];
	if (!by) return [{ ...to, left, wide: 12 }];
	const side = Math.sign((p.x + go.x * by.on - by.e.x) * -go.y + (p.y + go.y * by.on - by.e.y) * go.x) || 1, off = (n: number) => ({ x: by.e.x - go.y * n, y: by.e.y + go.x * n }), fits = ({ y }: At) => y > fight.top + 6 && y < fight.bottom - 2;
	return [{ ...(fits(off(side * (ROUND + 6))) ? off(side * (ROUND + 6)) : off(-side * (ROUND + 6))), left, wide: 12 }];
}
