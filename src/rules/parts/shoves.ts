import { list, more, number, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { taken } from '../course.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, hit, hurt, noise } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { strikeThing, TILT, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/** Heavy things on wheels, each somewhere in `at`. Lean on one, or dash into it, and it rolls away from her along the room until it hits something. Growth that one's holding up shoves it at her, once enough of it has leaned on it for `takes` seconds. `long` and `wide` are measured on the floor. It does `damage` to growth it knocks out of the way, and `harm` to anything rooted or in the way that breaks. */
export interface Shoves { do: 'shoves'; thing: string; at: [number, number][]; long: number; wide: number; speed: number; takes: number; damage: number; harm: number; sounds?: Noises }
/** One of them, and how fast it's going, right when that's above 0. It `rolls` until it hits something, and after that it only rolls back a little. It can't hurt her if it was her that shoved it. */
export interface Cart extends At { speed: number; rolls: boolean; hers: boolean; hit: number[]; /** How long she's leaned on it, and how long growth has, and which way it'll go once that's been long enough. */ leans: number; pressed: number; way: 1 | -1 }
export interface Carts { carts: Cart[] }
export type Doing = Always<Shoves, Carts>;

export const shape = { thing: word, at: list(list(number, 2), 1), long: more, wide: more, speed: more, takes: more, damage: more, harm: more, sounds };

/** Seconds of leaning before it gives: on one end of it, and on its side, which is harder. */
const LEANS = { end: 0.12, side: 0.5 };
/** How fast it comes back off whatever it hit, how soon that stops, and how slow counts as stopped. */
const BACK = { speed: 90, slows: 3, stops: 8 };
/** With less room than this it doesn't go that way. How big she is, and how fast somebody gets round the end of one that won't go. */
const ROOM = 4, HER = 4, SLIPS = 60;
/** How hard growth's knocked along and aside. A crowd shoves faster than one alone, up to this many. Growth weaves about, so it's still leaning from this close, and one it's let go of only settles at this share of the pace. */
const KNOCKS = { along: 260, aside: 90 }, CROWD = 1.5, LEANING = 2, EASES = 0.4;
/** How far she keeps from one to walk round it, and how close growth is when she has other things to do. */
const ROUND = 10, CLOSE = 48;

const halves = ({ long, wide }: Shoves) => ({ long: long / 2, deep: wide / 2 / TILT });
export const wrong = (c: FightContent, part: Shoves, r: Room | null): string[] => {
	if (!r) return [`its ${part.thing} goes in a room, and not along a stretch of line.`];
	const { long, deep } = halves(part), all = part.at.map(([x, y]) => ({ x, y })), what = (o: At, by: number, or = by) => (all.some((t) => Math.abs(t.x - o.x) < long + by && Math.abs(t.y - o.y) < deep + or));
	return [
		...all.filter(({ x, y }) => x < WALL + long + ROOM || x > r.width - WALL - long - ROOM || y - deep < r.top || y + deep > r.bottom).map(({ x, y }) => `its ${part.thing} at ${x}, ${y} isn't all on the floor.`),
		...all.filter((t, i) => all.some((o, j) => i < j && Math.abs(t.x - o.x) < part.long && Math.abs(t.y - o.y) < deep * 2)).map(({ x, y }) => `two of its ${part.thing} are at ${x}, ${y}.`),
		...taken(r).filter((o) => what(o, o.what === 'a nest' ? 20 : 8)).map((o) => `${o.what} is in the way of its ${part.thing}.`),
		...r.things.filter((t) => t.thing && c.things[t.thing]?.solid && !t.box && what(t, t.size ?? c.things[t.thing]!.size)).map((t) => `its ${part.thing} is in its ${t.thing}.`)
	];
};

export const begins = ({ at }: Shoves): Carts => ({ carts: at.map(([x, y]) => ({ x, y, speed: 0, rolls: false, hers: false, hit: [], leans: 0, pressed: 0, way: 1 })) });

/** What one meets next, going one way, and how far off that is. It's the end wall if it's nothing else. */
interface Meets { far: number; cart?: Cart; growth?: Growth; thing?: ThingHere }
/** With `through` it's what stops it for good, past anything it'll break or finish off. */
function meets(s: Sim, part: Shoves, carts: Cart[], c: Cart, way: number, through = false): Meets {
	const { fight, content } = s, { long, deep } = halves(part);
	let best: Meets = { far: way > 0 ? fight.width - WALL - long - c.x : c.x - WALL - long };
	/** How far its front is from something round, or from the near side of a wall. */
	const round = (o: At, size: number) => { const aside = Math.max(0, Math.abs(o.y - c.y) - deep); return aside >= size || (o.x - c.x) * way <= 0 ? Infinity : (o.x - c.x) * way - long - Math.sqrt(size * size - aside * aside); };
	const see = (far: number, what: Omit<Meets, 'far'>) => { if (far < best.far) best = { far, ...what }; };
	for (const o of carts) if (o !== c && Math.abs(o.y - c.y) < deep * 2 && (o.x - c.x) * way > 0) see((o.x - c.x) * way - part.long, { cart: o });
	for (const e of fight.growth) { const { rooted, size } = content.enemies[e.kind]!; if (rooted && !e.under && e.health > (through ? part.harm : 0) && !aloft(s, e)) see(round(e, size), { growth: e }); }
	for (const t of fight.things) {
		const { solid, hurtBy } = content.things[t.kind]!;
		if (!solid || t.fills || (t.health !== null && t.health <= (through && hurtBy?.includes('strike') ? part.harm : 0))) continue;
		if (!t.box) { see(round(t, t.size), { thing: t }); continue; }
		const [left, top, right, bottom] = t.box, near = way > 0 ? left - c.x : c.x - right;
		if (top < c.y + deep && bottom > c.y - deep && near > 0) see(near - long, { thing: t });
	}
	return best;
}
/** Whether somebody's up against one, or in it. `x` and `y` are which way they are from it, and `end` is whether that's one end of it and not its side. */
function touches(part: Shoves, c: Cart, at: At, size: number): { x: 1 | -1; y: 1 | -1; end: boolean } | null {
	const { long, deep } = halves(part), dx = at.x - c.x, dy = at.y - c.y, inX = long + size - Math.abs(dx), inY = deep + size / TILT - Math.abs(dy);
	return inX > 0 && inY > 0 ? { x: dx < 0 ? -1 : 1, y: dy < 0 ? -1 : 1, end: inX < inY * TILT } : null;
}
type On = NonNullable<ReturnType<typeof touches>>;
/** Puts somebody back beside one: past its end or its side, whichever they're nearer to, as long as there's floor there. */
function besides({ fight }: Sim, part: Shoves, c: Cart, at: At, size: number, on: On): void {
	const { long, deep } = halves(part), x = c.x + on.x * (long + size), y = c.y + on.y * (deep + size / TILT), fits = (y: number) => y >= fight.top + 3 && y <= fight.bottom;
	if (on.end && x >= WALL && x <= fight.width - WALL) at.x = x;
	else at.y = fits(y) ? y : c.y - on.y * (deep + size / TILT);
}
/** One that won't go lets whoever's leaning on the end of it round. */
function slips({ fight }: Sim, part: Shoves, c: Cart, at: At, size: number, dt: number): void {
	const past = halves(part).deep + size / TILT, side = at.y < c.y ? -1 : 1, open = (way: number) => c.y + way * past >= fight.top + 4 && c.y + way * past <= fight.bottom - 1;
	at.y += (open(side) ? side : -side) * SLIPS * dt;
}
/** Which way it goes for somebody there, or null if it can't. From its side it goes away from whichever end they're at, or else the other way. */
function gives(s: Sim, part: Shoves, carts: Cart[], c: Cart, on: On): 1 | -1 | null {
	const away = on.x > 0 ? -1 : 1;
	if (meets(s, part, carts, c, away).far >= ROOM) return away;
	return !on.end && meets(s, part, carts, c, -away).far >= ROOM ? (away > 0 ? -1 : 1) : null;
}
function shove(s: Sim, part: Shoves, c: Cart, way: 1 | -1, hers: boolean): void {
	Object.assign(c, { speed: way * part.speed, rolls: true, hers, hit: [], leans: 0, pressed: 0, way });
	noise(s, part.sounds?.comes, c);
}
/** It's hit something, and comes back off it a little. That leaves room to get behind it. */
function stops(s: Sim, part: Shoves, c: Cart, way: number): void {
	if (c.rolls) noise(s, part.sounds?.over, c);
	Object.assign(c, { speed: c.rolls ? -way * BACK.speed : 0, rolls: false, hit: [] });
}
function rolls(s: Sim, part: Shoves, carts: Cart[], c: Cart, dt: number): void {
	const { fight, content } = s, p = fight.player, way = Math.sign(c.speed), step = Math.abs(c.speed) * dt;
	// It goes on through whatever that breaks, and there may be something else right behind.
	for (let far = step, i = 0; far > 0 && i < 4; i++) {
		const next = meets(s, part, carts, c, way), goes = clamp(next.far, 0, far);
		c.x += goes * way;
		if (next.far > far) break;
		far -= goes;
		if (c.rolls && next.growth && hit(s, next.growth, part.harm, { place: true }) && next.growth.health <= 0) continue;
		if (c.rolls && next.thing && strikeThing(s, next.thing, 'strike', part.harm)) continue;
		// The next one takes it from there.
		if (c.rolls && next.cart) Object.assign(next.cart, { speed: c.speed, rolls: true, hers: c.hers, hit: [...c.hit], leans: 0, pressed: 0 });
		return stops(s, part, c, way);
	}
	const on = touches(part, c, p, HER);
	if (on && on.x === way) {
		if (c.rolls && !c.hers) hurt(s, { x: c.x, y: p.y }, part.thing);
		// It never pushes her along in front of it.
		if (p.dashing <= 0) return stops(s, part, c, way);
	}
	if (!c.rolls) { c.speed *= Math.exp(-BACK.slows * dt); if (Math.abs(c.speed) < BACK.stops) c.speed = 0; return; }
	for (const e of [...fight.growth]) {
		const { rooted, size } = content.enemies[e.kind]!;
		if (rooted || aloft(s, e) || c.hit.includes(e.id) || !touches(part, c, e, size)) continue;
		c.hit.push(e.id);
		hit(s, e, part.damage, { place: true, pushX: way * KNOCKS.along, pushY: (e.y < c.y ? -1 : 1) * KNOCKS.aside });
	}
}

export function step(s: Sim, { part, now: { carts } }: Doing, dt: number): void {
	const { fight, content } = s, p = fight.player, after = fight.bait ?? p;
	for (const c of carts) {
		const on = touches(part, c, p, HER);
		if (on && p.dashing > 0) {
			// Straight back where it came from.
			if (c.rolls && !c.hers) hurt(s, c, part.thing);
			const way = gives(s, part, carts, c, on);
			if (way && (!c.rolls || !c.hers)) shove(s, part, c, way, true);
		} else if (on && p.still === 0 && (on.end ? p.dx * on.x : p.dy * on.y) < -0.5 && !c.rolls) {
			c.leans += dt;
			const way = gives(s, part, carts, c, on);
			if (!way) { if (on.end) slips(s, part, c, p, HER, dt); } else if (c.leans >= LEANS[on.end ? 'end' : 'side']) shove(s, part, c, way, true);
		} else c.leans = 0;
		if (on) besides(s, part, c, p, HER, on);
		for (const h of fight.hearts) { const by = touches(part, c, h, HER); if (by) besides(s, part, c, h, HER, by); }
		// Nothing's spat through one.
		for (const o of fight.spits) if (touches(part, c, o, 0)) o.left = 0;

		let crowd = 0, way: 1 | -1 | null = null;
		for (const e of fight.growth) {
			const { rooted, size, counts = 1 } = content.enemies[e.kind]!, by = rooted || e.flung || aloft(s, e) ? null : touches(part, c, e, size + LEANING);
			if (!by) continue;
			// It's between this and what this is after.
			if (!e.asleep && e.stun <= 0 && !c.speed && (by.end ? (after.x - c.x) * by.x : (after.y - c.y) * by.y) < 0) {
				const goes = gives(s, part, carts, c, by);
				if (goes) { crowd += counts; way = goes; } else if (by.end) slips(s, part, c, e, size, dt);
			}
			const on = touches(part, c, e, size);
			if (on) besides(s, part, c, e, size, on);
		}
		if (!way) { c.pressed = Math.max(0, c.pressed - dt * EASES); continue; }
		if (!c.pressed) noise(s, part.sounds?.warns, c);
		c.way = way;
		if ((c.pressed += Math.min(CROWD, crowd) * dt) >= part.takes) shove(s, part, c, way, false);
	}
	for (const c of carts) if (c.speed) rolls(s, part, carts, c, dt);
}

/** Whether growth's about to shove it at somebody. */
export const rocks = ({ pressed, speed }: Cart): boolean => pressed > 0 && !speed;
/** The way one goes that growth's shoved or is about to, and then the next one's if it hits that: where the middle of it is now and where it stops, and the seconds until it sets off. */
export function paths(s: Sim, { part, now: { carts } }: Doing): { cart: Cart; way: number; to: number; left: number }[] {
	return carts.flatMap((first) => {
		if (first.rolls ? first.hers : !rocks(first)) return [];
		const all: ReturnType<typeof paths> = [], way = first.rolls ? Math.sign(first.speed) : first.way;
		for (let cart: Cart | undefined = first, left = first.rolls ? 0 : part.takes - first.pressed; cart && all.every((o) => o.cart !== cart);) {
			const { far, cart: next } = meets(s, part, carts, cart, way, true), goes = Math.max(0, far);
			all.push({ cart, way, to: cart.x + goes * way, left });
			left += goes / part.speed;
			cart = next;
		}
		return all;
	});
}
/** All along the way ahead of one that's coming at her, or is about to. */
export function soon(s: Sim, here: Doing, at: At): number {
	const { long, deep } = halves(here.part);
	let best = Infinity;
	for (const { cart, way, to, left } of paths(s, here)) {
		const ahead = (at.x - cart.x) * way, near = long + HER;
		if (Math.abs(at.y - cart.y) > deep + HER || ahead < (cart.rolls ? -near : 0) || ahead > (to - cart.x) * way + near) continue;
		best = Math.min(best, cart.rolls && ahead < near ? -0.1 : left + Math.max(0, ahead - near) / here.part.speed);
	}
	return best;
}
/** Behind one that'd roll into something rooted or something that breaks, and then the middle of it. She walks round it to get there, once nothing's close to her. */
export function helps(s: Sim, { part, now: { carts } }: Doing): (At & { left: number })[] {
	const { fight, content } = s, p = fight.player, { long, deep } = halves(part);
	if (fight.growth.some((e) => !e.asleep && !content.enemies[e.kind]!.rooted && !aloft(s, e) && apart(e, p) < CLOSE)) return [];
	return carts.flatMap((c) => (c.speed ? [] : ([1, -1] as const).flatMap((way) => {
		const { growth, thing, far } = meets(s, part, carts, c, way), behind = c.x - way * (long + ROUND + 2), aside = p.y - c.y, over = deep + ROUND * 2;
		if (!(growth && !growth.asleep) && !(thing && thing.health !== null) || far < ROOM || behind < WALL || behind > fight.width - WALL) return [];
		const side = (aside < 0 && c.y - over > fight.top + 4) || c.y + over > fight.bottom - 1 ? -over : over;
		const spot = (c.x - p.x) * way > long ? { x: Math.abs(aside) < deep + 2 ? c.x : behind, y: c.y } : Math.abs(aside) < deep + ROUND ? { x: p.x, y: c.y + side } : { x: behind - way * ROUND, y: p.y };
		return [{ ...spot, left: Infinity, far: apart(p, c) }];
	}))).sort((a, b) => a.far - b.far).map(({ x, y, left }) => ({ x, y, left }));
}
