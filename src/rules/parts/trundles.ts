import { amount, fields, flag, list, maybe, more, sounds, whole, word } from '../../content/shape.ts';
import type { Box, FightContent } from '../content.ts';
import { aloft } from '../habits.ts';
import { clamp, frozen, hit, hurt, noise } from '../hits.ts';
import { type Always, ending, type Noises, rests, warned } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';
import { beside, keepOut, place, RATTLE, strikeThing, TILT, WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * What somebody was moving, loose in the room. This `many` of what it `has` are in there, and they take turns. One shakes for `warns` seconds, goes until something stops
 * it, and stays there. Then there's nothing for `rests` seconds. She can stand behind one, and nobody walks through it.
 */
export interface Trundles { do: 'trundles'; has: Piece[]; many: number; first: number; rests: number; warns: number }
/**
 * One of them: what it is, how much floor it takes up, and how fast it sets off. It goes straight along the room and hurts whoever's in front of it, with `damage` for growth.
 *
 * One that `gathers` goes that much faster every second, and it gets into line with her before it sets off. One that `bounces` can go any way there is, and when it hits something it spins and goes off some other way,
 * that many times over. One that `slides` hurts nobody. It pushes them along, and whatever's fired or spat at it sticks in it. The next one doesn't wait for it to stop.
 */
export interface Piece { thing: string; long: number; wide: number; speed: number; damage?: number; gathers?: number; bounces?: number; slides?: boolean; sounds?: Noises }
/** One in the room, and the middle of the floor it's on. `id` is the thing it is while it's standing there, or sliding. `left` is how long until it goes, and `sure` is once it won't change its mind about where. */
export interface Loose extends At { piece: number; id: number | null; is: 'rests' | 'warns' | 'goes'; left: number; sure: boolean; way: At; speed: number; bounced: number; hit: number[]; /** What's stuck in it: how far along it, how far up, and whether that was spat. */ stuck: { x: number; up: number; spat: boolean }[] }
export interface Moving { set: boolean; wait: number; turn: number; all: Loose[] }
export type Doing = Always<Trundles, Moving>;

export const shape = { has: list(fields<Piece>({ thing: word, long: more, wide: more, speed: more, damage: maybe(more), gathers: maybe(more), bounces: maybe(whole), slides: maybe(flag), sounds }), 1), many: whole, first: amount, rests: amount, warns: more };
export const wrong = (c: FightContent, { has, many, warns }: Trundles): string[] => [
	...has.filter(({ thing }) => !c.things[thing]?.solid).map(({ thing }) => `its ${thing} has to be something "solid" in content/things/.`),
	...(many < 1 || many > has.length ? [`it has ${has.length} to choose from, and can't have ${many} of them.`] : []),
	...(warns <= SETS ? [`it has to shake for longer than ${SETS} seconds.`] : [])
];

/** How long before it goes it's made up its mind, and how fast it gets into line with her before that. */
export const SETS = 0.9;
const LINES = 42;
/** How long it spins before it's off again. It's as fast as it gets after this many pixels a second. */
const SPINS = 0.65, MOST = 420;
/** How big she is. How near the top and the bottom of the floor one gets, and how much floor there is round one to begin with. */
const HER = 4, EDGE = { top: 3, bottom: 1 }, CLEAR = 4, FROM_HER = 50;
/** How much farther in from the end of the room it tries each time there's something there already. With less room than this it doesn't go that way. */
const IN = 14, ROOM = 50;
/** How far it knocks growth, and for how long that's down. */
const KNOCKS = { along: 190, aside: 90, stun: 0.6 };
/** How many ways it looks before it picks one. How straight up the room one can go, as a share of how far along. */
const LOOKS = 12, STEEP = 1.2;
/** How much stays stuck in one. */
const STICKS = 16;

export const halves = ({ long, wide }: Piece) => ({ long: long / 2, deep: wide / 2 / TILT });
export const pieceOf = ({ has }: Trundles, { piece }: Loose): Piece => has[piece]!;
export const begins = ({ first }: Trundles): Moving => ({ set: false, wait: first, turn: 0, all: [] });

const boxAt = (piece: Piece, { x, y }: At): Box => { const { long, deep } = halves(piece); return [x - long, y - deep, x + long, y + deep]; };
/** The floor something takes up, more or less. */
const floorOf = ({ box, x, y, size }: Pick<ThingHere, 'box' | 'x' | 'y' | 'size'>): Box => box ?? [x - size, y - size / TILT, x + size, y + size / TILT];
const meets = (a: Box, b: Box, by = 0): boolean => a[0] < b[2] + by && a[2] > b[0] - by && a[1] < b[3] + by && a[3] > b[1] - by;
/** How far one goes that way before it touches some floor. Nothing it's in already is in its way. */
function until(from: Box, [left, top, right, bottom]: Box, way: At): number {
	let first = -Infinity, last = Infinity;
	for (const [go, near, far] of [[way.x, left - from[2], right - from[0]], [way.y, top - from[3], bottom - from[1]]] as const) {
		if (!go) { if (near >= 0 || far <= 0) return Infinity; continue; }
		first = Math.max(first, Math.min(near / go, far / go));
		last = Math.min(last, Math.max(near / go, far / go));
	}
	return first < last - 1e-6 && first > -1e-6 ? Math.max(0, first) : Infinity;
}
/** Whether one of these stops it. What rolls about by itself only gets knocked along. */
const solid = (s: Sim, t: ThingHere): boolean => { const { solid, rolls } = s.content.things[t.kind]!; return !!solid && !rolls && !t.fills; };
/** How far it gets that way, and what stops it there. It's the edge of the floor if it's nothing else. */
function ahead(s: Sim, piece: Piece, o: Loose, way = o.way): { far: number; thing?: ThingHere; growth?: Growth } {
	const { fight, content } = s, from = boxAt(piece, o), ends = [way.x > 0 ? (fight.width - WALL - from[2]) / way.x : way.x < 0 ? (WALL - from[0]) / way.x : Infinity, way.y > 0 ? (fight.bottom - EDGE.bottom - from[3]) / way.y : way.y < 0 ? (fight.top + EDGE.top - from[1]) / way.y : Infinity];
	let best: ReturnType<typeof ahead> = { far: Math.max(0, Math.min(...ends)) };
	for (const thing of fight.things) if (thing.id !== o.id && solid(s, thing)) { const far = until(from, floorOf(thing), way); if (far < best.far) best = { far, thing }; }
	for (const growth of fight.growth) if (content.enemies[growth.kind]!.rooted && growth.health > 0 && !aloft(s, growth)) { const far = until(from, floorOf({ ...growth, size: content.enemies[growth.kind]!.size }), way); if (far < best.far) best = { far, growth }; }
	return best;
}
/** Whether there's nothing standing where it would be. */
const fits = (s: Sim, piece: Piece, o: Pick<Loose, 'x' | 'y' | 'id'>, by = 0): boolean => {
	const { fight, content } = s, box = boxAt(piece, o);
	return box[1] >= fight.top + EDGE.top && box[3] <= fight.bottom - EDGE.bottom && !fight.things.some((t) => t.id !== o.id && solid(s, t) && meets(box, floorOf(t), by)) && !fight.growth.some((e) => content.enemies[e.kind]!.rooted && meets(box, floorOf({ ...e, size: content.enemies[e.kind]!.size }), by));
};

/** Nobody's left inside one, and nor is anything for her to pick up. Growth sees to that itself. */
function makesWay(s: Sim): void {
	const { player: p, hearts, top, bottom, width } = s.fight;
	for (const at of [p, ...hearts]) { const { x, y } = at; if (keepOut(s, at, HER) && (at.x !== x || at.y !== y)) Object.assign(at, { x: clamp(at.x, WALL, width - WALL), y: clamp(at.y, top + 4, bottom - 1) }); }
}
/** It's something that's standing there now. */
function stands(s: Sim, piece: Piece, o: Loose): void {
	place(s, piece.thing, o.x, o.y + halves(piece).deep, undefined, null, boxAt(piece, o));
	o.id = s.fight.things.at(-1)!.id;
	makesWay(s);
}
const thingOf = ({ fight }: Pick<Sim, 'fight'>, o: Loose): ThingHere | undefined => (o.id === null ? undefined : fight.things.find((t) => t.id === o.id));
function shifts(s: Sim, piece: Piece, o: Loose): void { const t = thingOf(s, o); if (t) Object.assign(t, { x: o.x, y: o.y + halves(piece).deep, box: boxAt(piece, o) }); makesWay(s); }

/** Which of them are in here, and where each one is to begin with. They're up against one end of the room or the other, and one that slides is where there's the most floor in front of it. */
function settle(s: Sim, { part, now }: Doing): void {
	const { fight, run } = s, left = part.has.map((_, i) => i);
	now.set = true;
	if (rests(fight)) return;
	for (let n = 0; n < part.many; n++) {
		const [piece] = left.splice(Math.floor(random(run) * left.length), 1) as [number], it = part.has[piece]!, { long, deep } = halves(it), first = (n + Math.floor(random(run) * 2)) % 2, from = random(run), rows: number[] = [], middle = (fight.top + fight.bottom) / 2;
		for (let y = fight.top + EDGE.top + deep + 1; y <= fight.bottom - EDGE.bottom - deep; y += 4) rows.push(y);
		const spots = [first, 1 - first].flatMap((end) => [0, 1, 2, 3].flatMap((k) => rows.map((y, i) => {
			const far = WALL + long + k * IN, o: Loose = { piece, id: null, x: end ? fight.width - far : far, y, is: 'rests', left: 0, sure: false, way: { x: end ? -1 : 1, y: 0 }, speed: 0, bounced: 0, hit: [], stuck: [] };
			// As much floor in front of it as there is, and as near the middle as that allows. Any other one can be anywhere.
			return { o, worth: it.slides ? Math.min(ahead(s, it, o).far, fight.width * 0.6) - Math.abs(y - middle) : -(i + Math.floor(from * rows.length)) % rows.length };
		}))).filter(({ o }) => fits(s, it, o, CLEAR) && Math.abs(o.x - fight.player.x) > long + FROM_HER).sort((a, b) => b.worth - a.worth), [best] = spots;
		if (!best) continue;
		now.all.push(best.o);
		stands(s, it, best.o);
	}
	// What slides is first to go, so it's out in the room by the time there's anything to stand behind it for.
	now.all.sort((a, b) => Number(!!pieceOf(part, b).slides) - Number(!!pieceOf(part, a).slides));
}

/** A way for it to go with some room that way, toward her if it can be. */
function off(s: Sim, piece: Piece, o: Loose, hers: boolean): At | null {
	const { fight: { player: p }, run } = s, d = Math.hypot(p.x - o.x, p.y - o.y) || 1, at = { x: (p.x - o.x) / d, y: (p.y - o.y) / d };
	if (!piece.bounces) {
		const [near, far] = [at.x < 0 ? -1 : 1, at.x < 0 ? 1 : -1].map((x) => ({ x, y: 0 })) as [At, At];
		if (piece.slides) return [near, far].sort((a, b) => ahead(s, piece, o, b).far - ahead(s, piece, o, a).far).find((way) => ahead(s, piece, o, way).far >= ROOM) ?? null;
		return [near, far].find((way) => ahead(s, piece, o, way).far >= ROOM) ?? null;
	}
	if (hers && Math.abs(at.y) < Math.abs(at.x) * STEEP && ahead(s, piece, o, at).far >= Math.min(ROOM, d)) return at;
	const ways = Array.from({ length: LOOKS }, () => { const a = random(run) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a) / TILT, d = Math.hypot(x, y); return { x: x / d, y: y / d }; });
	return ways.find((way) => Math.abs(way.y) < Math.abs(way.x) * STEEP && ahead(s, piece, o, way).far >= ROOM) ?? null;
}
/** It's come to rest, and there's nothing for a bit. */
function halts(s: Sim, { part, now }: Doing, o: Loose): void {
	const piece = pieceOf(part, o);
	Object.assign(o, { is: 'rests', speed: 0, left: 0, sure: false, bounced: 0, hit: [] });
	if (!piece.slides) { stands(s, piece, o); now.wait = part.rests; }
}
/** It's hit something. One that bounces goes off some other way if it has any left. */
function bumps(s: Sim, here: Doing, o: Loose): void {
	const piece = pieceOf(here.part, o), way = (piece.bounces ?? 0) > o.bounced ? off(s, piece, o, false) : null;
	noise(s, piece.sounds?.over, o);
	if (way) Object.assign(o, { is: 'warns', way, left: SPINS, sure: true, bounced: o.bounced + 1, hit: [] });
	else halts(s, here, o);
}
function goes(s: Sim, here: Doing, o: Loose, dt: number): void {
	const { fight, content } = s, p = fight.player, piece = pieceOf(here.part, o), { damage = 0 } = piece;
	o.speed = Math.min(MOST, o.speed + (piece.gathers ?? 0) * dt);
	const next = ahead(s, piece, o), far = Math.min(next.far, o.speed * dt);
	o.x += o.way.x * far;
	o.y += o.way.y * far;
	if (piece.slides) shifts(s, piece, o);
	const box = boxAt(piece, o), on = (at: At, size: number) => meets(box, floorOf({ ...at, size }));
	for (const t of fight.things) { const { rolls } = content.things[t.kind]!; if (rolls && !t.rolling && on(t, t.size)) t.rolling = { speed: rolls.speed * (o.way.x < 0 ? -1 : 1), hit: [] }; }
	if (!piece.slides) {
		let met = false;
		if (on(p, HER) && p.dashing <= 0) { hurt(s, { x: o.x, y: p.y }, piece.thing); met = true; }
		for (const e of [...fight.growth]) {
			const { rooted, size } = content.enemies[e.kind]!;
			if (rooted || e.health <= 0 || aloft(s, e) || o.hit.includes(e.id) || !on(e, size * 0.6)) continue;
			o.hit.push(e.id);
			met = true;
			e.stun = Math.max(e.stun, KNOCKS.stun);
			hit(s, e, damage, { place: true, pushX: (o.way.x < 0 ? -1 : 1) * KNOCKS.along, pushY: (e.y < o.y ? -1 : 1) * KNOCKS.aside });
		}
		if (met && piece.bounces) return bumps(s, here, o);
	}
	if (next.far > o.speed * dt) return;
	if (!piece.slides && next.growth) hit(s, next.growth, damage, { place: true });
	// It goes on through whatever that breaks.
	else if (!piece.slides && next.thing && strikeThing(s, next.thing, 'strike', damage)) return;
	bumps(s, here, o);
}
/** Whatever's about to go into it stays there. */
function sticks(s: Sim, piece: Piece, o: Loose, dt: number): void {
	const t = thingOf(s, o), { shots, spits } = s.fight;
	if (!t) return;
	for (const [all, spat] of [[shots, false], [spits, true]] as const) for (const f of all) {
		if (f.left <= 0 || !beside(t, { x: f.x + f.vx * dt, y: f.y + f.vy * dt }, 3)) continue;
		f.left = 0;
		o.stuck.push({ x: Math.round(clamp(f.x - o.x, -piece.long / 2 + 4, piece.long / 2 - 4)), up: 9 + (o.stuck.length * 11 + Math.floor(Math.abs(f.x))) % 24, spat });
		if (o.stuck.length > STICKS) o.stuck.shift();
	}
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player;
	if (!now.set) settle(s, here);
	if (rests(fight) || fight.over) { for (const o of now.all) if (o.is !== 'rests') halts(s, here, o); return; }
	for (const o of now.all) { const piece = pieceOf(part, o); if (piece.slides) sticks(s, piece, o, dt); }
	if (frozen(fight)) return;
	for (const o of now.all) {
		const piece = pieceOf(part, o);
		if (o.is === 'goes') { goes(s, here, o, dt); continue; }
		if (o.is === 'rests') continue;
		const t = thingOf(s, o);
		if (t) t.rattles = RATTLE.every;
		o.left -= dt;
		if (!o.sure) {
			if (piece.gathers) {
				const y = o.y + clamp(p.y - o.y, -LINES * dt, LINES * dt);
				if (fits(s, piece, { ...o, y })) { o.y = y; shifts(s, piece, o); }
			}
			o.sure = o.left <= SETS;
		}
		if (o.left > 0) continue;
		if (t) delete t.rattles;
		if (!piece.slides && t) { fight.things = fight.things.filter((other) => other !== t); o.id = null; }
		Object.assign(o, { is: 'goes', speed: piece.speed, hit: [] });
		noise(s, piece.sounds?.comes, o);
	}
	// One at a time, but for what only slides.
	if (now.all.some((o) => o.is !== 'rests' && (o.is === 'warns' || !pieceOf(part, o).slides)) || (now.wait -= dt) > 0 || ending(fight, part.warns) || warned(fight)) return;
	for (let n = 0; n < now.all.length; n++) {
		const o = now.all[now.turn++ % now.all.length]!, piece = pieceOf(part, o), way = o.is === 'rests' ? off(s, piece, o, true) : null;
		if (!way) continue;
		Object.assign(o, { is: 'warns', left: part.warns, sure: !piece.gathers, way, bounced: 0 });
		if (piece.slides) now.wait = part.rests;
		noise(s, piece.sounds?.warns, o);
		return;
	}
	now.wait = 1;
}

/** How long one takes to get that far. */
const takes = ({ gathers = 0 }: Piece, speed: number, far: number): number => { if (!gathers) return far / speed; const most = (MOST ** 2 - speed ** 2) / 2 / gathers; return far > most ? (MOST - speed) / gathers + (far - most) / MOST : (Math.sqrt(speed ** 2 + 2 * gathers * far) - speed) / gathers; };
/** The way one's about to go, or is going, as far as whatever stops it. Not until it's made up its mind. */
export function path(s: Sim, { part }: Doing, o: Loose): { far: number; way: At } | null { return o.is === 'rests' ? null : { far: ahead(s, pieceOf(part, o), o).far, way: o.way }; }
/** All along the way ahead of it. What only slides is no danger to anybody. */
export function soon(s: Sim, { part, now }: Doing, at: At): number {
	let best = Infinity;
	for (const o of now.all) {
		const piece = pieceOf(part, o);
		if (o.is === 'rests' || !o.sure || piece.slides) continue;
		const box = boxAt(piece, o), her = floorOf({ ...at, size: HER + 1 }), wait = o.is === 'warns' ? Math.max(0, o.left) : 0;
		if (meets(box, her)) { best = Math.min(best, wait || -0.05); continue; }
		const far = until(box, her, o.way);
		if (far <= ahead(s, piece, o).far) best = Math.min(best, wait + takes(piece, o.is === 'goes' ? o.speed : piece.speed, far));
	}
	return best;
}
