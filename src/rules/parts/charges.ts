import { amount, fields, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { throwAt } from '../fling.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, frozen, hit, hurt, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { crosses, edge, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * Something big with an engine, and growth at the wheel. It's parked `at` a spot when she comes in, and it comes for her, or for her bait. It starts up `first`
 * seconds after she comes in, and `rests` seconds after each go. It turns to face her for `warns` seconds, and for the last `sets` of those it's made up
 * its mind. Then it goes straight that way at `speed`, until it's `past` beyond where she was, or up against the end of the floor or something solid. Whoever's
 * in the strip it goes along, which is `wide`, is hurt. It does `damage` to growth and throws it aside. Going square over a nest does `harm` to it and leaves it flat for `flat`
 * seconds. Only catching the side of one knocks it shut for `shuts`. Nothing she does hurts it, and there's no walking through it.
 *
 * If it's stopped against her or over a nest, it backs off before it does anything else. Then it waits longer than usual
 * once it's made up its mind, if she's still near, so there's time to walk out of its way from the corner of the floor.
 */
export interface Charges { do: 'charges'; thing: string; at: [number, number]; /** What she's told the first time it's gone over a nest. */ hint?: string; first: number; rests: number; warns: number; sets: number; speed: number; wide: number; past: number; damage: number; harm: number; flat: number; shuts: number; sounds?: Noises & { /** Backing off. */ backs?: string } }
/** Where it is, the seconds until it does the next thing, and which way it's facing. Once it's starting up or on its way, how far that is, how far it's been and what it's gone over. When it's backing off, `far` is how far along it's going back to. `sure` is once it's made up its mind, and `tight` is if it was stopped against her. `came` is for when she's only just back in the room. `quit` is how long ago whoever's driving gave up, which is from when she'd done everything in there. */
export interface Charging extends At { is: 'rests' | 'backs' | 'warns' | 'goes'; left: number; way: At; far: number; been: number; hit: number[]; sure?: boolean; tight?: boolean; came?: boolean; busy?: boolean; quit?: number }
export type Doing = Always<Charges, Charging>;

export const shape = { thing: word, at: list(number, 2), hint: maybe(word), first: more, rests: amount, warns: more, sets: more, speed: more, wide: more, past: amount, damage: whole, harm: whole, flat: more, shuts: more, sounds: maybe(fields<NonNullable<Charges['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), backs: maybe(word) })) };

/** Half its length, and how far out from its middle there's no standing, along the room and up and down it. */
export const BODY = { long: 22, x: 22, y: 15 };
/** How far ahead of its middle somebody's hit, which is as far as the corner of the floor when it's as near as it gets. */
export const FRONT = 28;
/** How near its middle gets to where she can't go. It's never so near that she can't get by, or so far that she'd be safe there. */
const ENDS = { x: 22, y: 17 };
/** The top and the bottom of where she can stand, from the floor's. */
const FLOOR = { top: 4, bottom: 1 };
/** How much of its front has to meet something for that to stop it. */
const MEETS = 0.25;
/** How far in from the side of its strip a nest's middle has to be for it to go square over it. */
const EDGE = 5;
/** How far up from its foot the middle of a nest is, on the ground. */
const UP = 5;
/** How fast it moves her out of where it's stopped, and how much room a nest gets when it does. */
const SHOVES = 200, NEST = 8;
/** How far from a nest's middle it'd rather stop, along the room and up and down it, so it isn't parked on top of one. It goes on a bit to manage that. */
const PARKS = { x: 40, y: 22 };
/** What it'd cover up from where it's parked: this far to either side of it, this far behind it and this far in front. And how fast it rolls on out of the way. */
const COVERS = { x: 50, up: 56, down: 22 }, ROLLS = 140;
/** How near she is when it's stopped against her, out of where there's no standing. How far it backs off if there's room, the most it ever does, how fast, and how long it's stopped first. */
const BACKS = { near: 1.7, far: 62, most: 110, speed: 105, stops: 0.15 };
/** The least time there is between it making up its mind and getting to her, if it was stopped against her or she's right beside it. */
const WALKS = 1;
/** How far off it is when she comes back in. */
const CLEAR = 110;
/** How near growth is when she has other things to do, how far she keeps from a nest on her way round it, and how far behind it she stands to have it gone over. */
const CLOSE = 45, ROUND = 30, BEHIND = { least: 36, most: 130 };

export const wrong = (_: FightContent, { warns, sets }: Charges, r: Room | null): string[] => [...(r ? [] : ['nothing charges at her along a stretch of line. It needs a room.']), ...(sets >= warns ? ['it makes up its mind before it starts up.'] : [])];

const parks = ({ first }: Charges, x: number, y: number, way: At = { x: -1, y: 0 }): Charging => ({ x, y, is: 'rests', left: first, way, far: 0, been: 0, hit: [] });
export const begins = (part: Charges): Charging => parks(part, ...part.at);
/** Long enough for whoever was driving to be a long way off. */
export const GONE = 9;
/** It's wherever it got to without her, and it has to start up all over again. */
export function back({ part, now }: Doing): Charging { const more = now.is === 'goes' ? now.far - now.been : 0; return { ...parks(part, now.x + now.way.x * more, now.y + now.way.y * more, now.way), came: true, ...(now.quit === undefined ? {} : { quit: GONE }) }; }

/** The nearest its middle can get to somewhere. */
const within = ({ fight }: Pick<Sim, 'fight'>, { x, y }: At): At => ({ x: clamp(x, WALL + ENDS.x, fight.width - WALL - ENDS.x), y: clamp(y, fight.top + FLOOR.top + ENDS.y, fight.bottom - FLOOR.bottom - ENDS.y) });
const box = (t: ThingHere): [number, number, number, number] => t.box ?? [t.x - t.size, t.y - t.size / 2, t.x + t.size, t.y + t.size / 2];
const solid = (s: Sim): ThingHere[] => s.fight.things.filter((t) => s.content.things[t.kind]!.solid && t.size > 0);
/** The way it'd go to get to somewhere from there, and on past it. */
function toward(s: Sim, { past }: Charges, o: At, at: At): Pick<Charging, 'way' | 'far'> {
	const to = within(s, at), d = apart(o, to), near = d < 1, off = near ? apart(o, at) : d, x = off ? ((near ? at : to).x - o.x) / off : 1, y = off ? ((near ? at : to).y - o.y) / off : 0, low = within(s, { x: -Infinity, y: -Infinity }), high = within(s, { x: Infinity, y: Infinity });
	const ends = [x > 0 ? (high.x - o.x) / x : x < 0 ? (low.x - o.x) / x : Infinity, y > 0 ? (high.y - o.y) / y : y < 0 ? (low.y - o.y) / y : Infinity];
	const end = Math.max(0, Math.min(...ends)), most = Math.min(d + past, end), on = (at: number) => s.fight.growth.some((e) => e.health > 0 && s.content.enemies[e.kind]!.rooted && Math.abs(e.x - o.x - x * at) < PARKS.x && Math.abs(middle(e).y - o.y - y * at) < PARKS.y);
	let far = most;
	while (far < end && on(far)) far = Math.min(end, far + 4);
	return { way: { x, y }, far: on(far) ? most : far };
}
/** How far along the way and how far off to the side of it somewhere is. */
const along = (o: At, way: At, at: At) => { const x = at.x - o.x, y = at.y - o.y; return { on: x * way.x + y * way.y, off: Math.abs(x * way.y - y * way.x) }; };
/** The middle of what a nest stands on. */
export const middle = ({ x, y }: At): At => ({ x, y: y - UP });
/** Whether going by that far off to the side of a nest is square over it. Any further and it only catches it. */
export const squarely = ({ wide }: Charges, off: number): boolean => off < wide / 2 - EDGE;
/** How far it gets that way before something stops it, and which nests it goes square over. */
export function ahead(s: Sim, part: Charges, o: Charging): { far: number; stops: boolean; over: Growth[] } {
	let far = o.far - o.been, stops = false;
	for (const t of solid(s)) for (let at = 0; at < far; at += 4) if (crosses(box(t), { x: o.x + o.way.x * at, y: o.y + o.way.y * at }, o.way.x * 4, o.way.y * 4, part.wide * MEETS) && along(o, o.way, edge(t, o)).on > 0) { far = at; stops = true; }
	return { far, stops, over: s.fight.growth.filter((e) => e.health > 0 && s.content.enemies[e.kind]!.rooted && !aloft(s, e) && (({ on, off }) => on > 0 && on < far + FRONT && squarely(part, off))(along(o, o.way, middle(e)))) };
}

/** Whether it's more or less on top of a nest there. */
const covers = (s: Sim, at: At): boolean => s.fight.growth.some((e) => e.health > 0 && s.content.enemies[e.kind]!.rooted && Math.abs(e.x - at.x) < PARKS.x && Math.abs(middle(e).y - at.y) < PARKS.y);
/** Whether backing up to there from where it is would be into her, or into a nest that's standing. */
const into = (s: Sim, o: At, to: At): boolean => (inside(to, s.fight.player) > 0 && inside(to, s.fight.player) > inside(o, s.fight.player)) || s.fight.growth.some((e) => e.health > 0 && e.stun <= 0 && s.content.enemies[e.kind]!.rooted && inside(to, middle(e)) > Math.max(0, inside(o, middle(e))));
/** Whether it's stopped right up against somewhere. */
const against = (o: At, at: At): boolean => inside(o, at) > 1 - BACKS.near;
/** How far it backs off from where it's stopped: as near to a length or so as it can, and not onto a nest. It's nothing if there's no call to, or no room. */
function room(s: Sim, o: Charging): number {
	if (!against(o, s.fight.player) && !covers(s, o)) return 0;
	let best = 0;
	for (let by = 4; by <= BACKS.most; by += 4) {
		const to = { x: o.x - o.way.x * by, y: o.y - o.way.y * by }, fits = within(s, to);
		if (Math.abs(fits.x - to.x) > 0.5 || Math.abs(fits.y - to.y) > 0.5 || into(s, o, to) || solid(s).some((t) => crosses(box(t), to, o.way.x * 4, o.way.y * 4, BODY.y))) break;
		if (!covers(s, to) && Math.abs(by - BACKS.far) < Math.abs(best - BACKS.far)) best = by;
	}
	return best;
}

/** How far into where it's standing somewhere is, out of 1, or less than nothing outside it. */
const inside = (o: At, { x, y }: At): number => 1 - Math.hypot((x - o.x) / BODY.x, (y - o.y) / BODY.y);
/** Nothing she fires gets through it. */
export const stops = ({ now }: Pick<Doing, 'now'>, at: At): boolean => inside(now, at) > 0;
/** Out of where it's standing by the shortest way there's floor for, and not onto a nest that'd hurt her. */
function clears(s: Sim, o: At, who: At, dt: number): void {
	const { fight, content } = s, deep = inside(o, who);
	if (deep <= 0) return;
	const from = Math.atan2((who.y - o.y) / BODY.y, (who.x - o.x) / BODY.x);
	let best: { to: At; d: number } | null = null;
	for (let i = 0; i < 24; i++) {
		const a = from + Math.PI / 12 * i, to = { x: o.x + Math.cos(a) * BODY.x, y: o.y + Math.sin(a) * BODY.y }, d = apart(to, who);
		if (d >= (best?.d ?? Infinity) || to.x < WALL - 0.01 || to.x > fight.width - WALL + 0.01 || to.y < fight.top + FLOOR.top - 0.01 || to.y > fight.bottom - FLOOR.bottom + 0.01) continue;
		if (fight.growth.some((e) => e.health > 0 && e.stun <= 0 && content.enemies[e.kind]!.rooted && apart(e, to) < content.enemies[e.kind]!.size + NEST)) continue;
		best = { to, d };
	}
	if (!best || !best.d) return;
	// Walking into it stops her dead. Being under it when it stops moves her out over a moment.
	const go = deep < 0.35 ? 1 : Math.min(1, SHOVES * dt / best.d);
	who.x += (best.to.x - who.x) * go;
	who.y += (best.to.y - who.y) * go;
}

/** Once she's won it rolls on a bit, if it'd be parked in front of what there is to pick up in there. */
function leaves(s: Sim, o: Charging, dt: number): void {
	const spots = (s.content.rooms[s.fight.room]?.uses ?? []).filter(({ does }) => does === 'take' || does === 'tool');
	const free = (x: number) => !spots.some((u) => Math.abs(u.x - x) < COVERS.x && u.y > o.y - COVERS.up && u.y < o.y + COVERS.down) && !solid(s).some((t) => crosses(box(t), { x, y: o.y }, 0, 0, BODY.x)) && within(s, { x, y: o.y }).x === x;
	if (free(o.x)) return;
	for (let by = 1; by < s.fight.width; by++) for (const way of [o.way.x < 0 ? -1 : 1, o.way.x < 0 ? 1 : -1]) if (free(o.x + way * by)) {
		const far = Math.min(by, ROLLS * dt);
		Object.assign(o, { x: o.x + way * far, been: o.been + far, way: { x: way, y: 0 } });
		return;
	}
}

export function step(s: Sim, { part, now: o }: Doing, dt: number): void {
	const { fight, content } = s, p = fight.player;
	if (o.came) {
		// It isn't on top of her when she comes back in.
		if (apart(o, p) < CLEAR) Object.assign(o, within(s, { x: p.x + (p.x < fight.width / 2 ? 1 : -1) * CLEAR, y: o.y }));
		delete o.came;
	}
	const stands = () => {
		clears(s, o, p, dt);
		for (const e of fight.growth) if (e.health > 0 && !e.flung && !content.enemies[e.kind]!.rooted && !aloft(s, e)) clears(s, o, e, dt);
	};
	const glances = () => { for (const shot of fight.shots) if (shot.left > 0 && stops({ now: o }, shot)) { shot.left = 0; say(s, { type: 'glances', x: shot.x, y: shot.y, fromX: shot.x - shot.vx, fromY: shot.y - shot.vy }); } };
	if (rests(fight) || fight.over) {
		if (o.is !== 'rests') Object.assign(o, { is: 'rests', left: part.first, sure: false });
		glances();
		if (rests(fight)) { o.quit = o.busy ? Math.min(GONE, (o.quit ?? 0) + dt) : GONE; if (o.busy) leaves(s, o, dt); }
		stands();
		return;
	}
	o.busy = true;
	glances();
	if (frozen(fight)) return;
	const aim = fight.bait ?? p;
	o.left -= dt;
	if (o.is === 'backs') {
		// It's resting all this time, so it isn't any longer before it comes for her again.
		if (o.left < part.rests - BACKS.stops) {
			const by = Math.min(BACKS.speed * dt, o.been - o.far), to = { x: o.x - o.way.x * by, y: o.y - o.way.y * by };
			if (by <= 0.01 || into(s, o, to)) o.is = 'rests';
			else { Object.assign(o, to); o.been -= by; }
		}
	} else if (o.is === 'rests') {
		if (o.left <= 0) { Object.assign(o, { is: 'warns', left: part.warns, been: 0, hit: [], sure: false, ...toward(s, part, o, aim) }); noise(s, part.sounds?.warns, o); }
	} else if (o.is === 'warns') {
		if (!o.sure) {
			Object.assign(o, toward(s, part, o, aim));
			if (o.left <= part.sets) Object.assign(o, { sure: true, left: o.tight || against(o, aim) ? Math.max(part.sets, WALKS - Math.max(0, apart(o, aim) - FRONT) / part.speed) : part.sets });
		}
		if (o.left <= 0) { o.is = 'goes'; noise(s, part.sounds?.comes, o); }
	} else {
		const next = ahead(s, part, o), far = Math.min(part.speed * dt, next.far);
		o.x += o.way.x * far;
		o.y += o.way.y * far;
		o.been += far;
		const on = (at: At, size = 0) => { const { on, off } = along(o, o.way, at); return on > -BODY.long && on < FRONT + size && off < part.wide / 2 + size; };
		if (on(p)) hurt(s, o, part.thing);
		for (const e of [...fight.growth]) {
			const { rooted, size } = content.enemies[e.kind]!;
			if (e.health <= 0 || o.hit.includes(e.id) || aloft(s, e) || !on(rooted ? middle(e) : e, size / 2)) continue;
			o.hit.push(e.id);
			if (!rooted) {
				const side = Math.sign((e.x - o.x) * o.way.y - (e.y - o.y) * o.way.x) || 1;
				e.stun = Math.max(e.stun, part.shuts);
				throwAt(s, e, { x: clamp(e.x + side * o.way.y * 40, WALL, fight.width - WALL), y: clamp(e.y - side * o.way.x * 40, fight.top, fight.bottom) }, { damage: 0, harm: 0 });
				hit(s, e, part.damage, { place: true });
			} else if (squarely(part, along(o, o.way, middle(e)).off)) {
				e.stun = Math.max(e.stun, part.flat);
				hit(s, e, part.harm, { place: true });
				say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
				noise(s, part.sounds?.over, e);
				if (part.hint) say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: p.x, y: p.y });
			} else e.stun = Math.max(e.stun, part.shuts);
		}
		if (o.been >= o.far - 0.01 || far >= next.far) {
			const by = room(s, o);
			Object.assign(o, { is: by ? 'backs' : 'rests', left: part.rests, far: o.been - by, sure: false, tight: against(o, p) });
			if (by) noise(s, part.sounds?.backs, o);
		}
	}
	if (o.is !== 'goes') stands();
}

/** Anywhere in the strip once it's made up its mind, up to whatever stops it. */
export function soon(s: Sim, { part, now: o }: Doing, spot: At): number {
	if (rests(s.fight) || !set(part, o)) return Infinity;
	const { on, off } = along(o, o.way, spot);
	return off > part.wide / 2 + 1 || on < -BODY.long || on > ahead(s, part, o).far + FRONT ? Infinity : (o.is === 'warns' ? Math.max(0, o.left) : 0) + Math.max(0, on - FRONT) / part.speed;
}
/** Whether it's made up its mind, or it's on its way already. */
export const set = (_: Charges, { is, sure }: Charging): boolean => is === 'goes' || (is === 'warns' && !!sure);

/** On the far side of a nest from it. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	// From where it's going to be, if it's backing off.
	const more = now.is === 'backs' ? now.been - now.far : 0, o = { ...now, x: now.x - now.way.x * more, y: now.y - now.way.y * more };
	const { fight, content } = s, p = fight.player, nests = fight.growth.filter((e) => e.health > 0 && content.enemies[e.kind]!.rooted);
	if (rests(fight) || !nests.length || set(part, o)) return [];
	// Not with something about to get her.
	if (fight.growth.some((e) => e.health > 0 && !nests.includes(e) && e.stun <= 0 && apart(e, p) < CLOSE)) return [];
	const left = (o.is === 'warns' ? o.left : o.left + part.warns) - part.sets;
	const [to] = nests.flatMap((e) => {
		const m = middle(e), d = apart(m, o) || 1, x = (m.x - o.x) / d, y = (m.y - o.y) / d, { size } = content.enemies[e.kind]!, { on } = along(m, { x, y }, p), at = (by: number) => ({ x: m.x + x * by, y: m.y + y * by });
		if (d < BODY.long) return [];
		// Whichever spot on that line is the shortest walk.
		return [clamp(on, size + BEHIND.least, size + BEHIND.most), size + BEHIND.least].map(at).filter((to) => to.x > WALL + 8 && to.x < fight.width - WALL - 8 && to.y > fight.top + 8 && to.y < fight.bottom - 4 && ahead(s, part, { ...o, been: 0, ...toward(s, part, o, to) }).over.includes(e)).slice(0, 1);
	}).sort((a, b) => apart(a, p) - apart(b, p));
	if (!to) return [];
	// Round any nest that's in the way, on whichever side of it she's on.
	const d = apart(p, to) || 1, go = { x: (to.x - p.x) / d, y: (to.y - p.y) / d }, by = nests.map((e) => ({ e, ...along(p, go, e) })).filter(({ on, off }) => on > 0 && on < d && off < ROUND).sort((a, b) => a.on - b.on)[0];
	if (!by) return [{ ...to, left, wide: 12 }];
	const side = Math.sign((p.x + go.x * by.on - by.e.x) * -go.y + (p.y + go.y * by.on - by.e.y) * go.x) || 1, off = (n: number) => ({ x: by.e.x - go.y * n, y: by.e.y + go.x * n }), fits = ({ y }: At) => y > fight.top + 6 && y < fight.bottom - 2;
	return [{ ...(fits(off(side * (ROUND + 6))) ? off(side * (ROUND + 6)) : off(-side * (ROUND + 6))), left, wide: 12 }];
}
