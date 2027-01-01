import { amount, fields, list, maybe, more, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Found, Room } from '../content.ts';
import { bring, mix, roomy } from '../growth.ts';
import { hit, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

/**
 * The room's an elevator. It goes up past so many floors a second and comes down again, and at each of its `stops` one of the doors in its back wall opens for `opens` seconds, or with `also` every one of them does. A nest lives
 * out on each of those floors, in one doorway, and nothing reaches it until that door's open. Floors that are burned out are passed by. It takes `least` seconds to get anywhere, however near that is, and `first` to get to the first.
 *
 * What's `waiting` is squashed in there in front of it, nose to tail, and gets on after `packs` seconds. Until it does, whatever hits one of them goes on through the lot, if she's straight in front of that door.
 *
 * Once it's turned round, a nest that's still there when it comes back gets on too, and stays on. So nobody's there all night.
 */
export interface Lifts { do: 'lifts'; /** What the floors, the doors and the shaft are drawn with. */ draws: string; doors: number[]; stops: Stop[]; speed: number; least: number; first: number; opens: number; packs: number; sounds?: Noises }
/** A floor it stops at: its number, the door its nest is at, counted from the left, what's out there, for the drawings, how many are waiting with the nest, and who's more common among them. `also` is how many are at each of the other doors. */
export interface Stop { floor: number; door: number; has: string; waiting: number; also?: number; joins?: ({ enemy: string } & Found)[] }
/**
 * Which stop it's at or on its way to, and where from. `left` is the seconds until the door opens, or until it shuts, out of `of`. `up` is the way it's going, and `turned` whether it's been to the top. `packed` is whoever's still in
 * a doorway, with how much they had a moment ago and which door it is. `went` is the door something's just gone through the lot of them at, and how many seconds ago. `nests` is whose floor each one is, or 0 once it's gone, and `on` the ones that have got on.
 */
export interface Lift { to: number; from: number; open: boolean; left: number; of: number; up: boolean; turned: boolean; packed: [id: number, had: number, door: number][]; went: { door: number; ago: number } | null; nests: number[] | null; on: number[] }
export type Doing = Always<Lifts, Lift>;

const joiners = maybe(list(fields<{ enemy: string } & Found>({ enemy: word, share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) })));
export const shape = {
	draws: word, doors: list(more, 1), stops: list(fields<Stop>({ floor: whole, door: amount, has: word, waiting: whole, also: maybe(whole), joins: joiners }), 2), speed: more, least: more, first: more, opens: more, packs: more,
	sounds
};
export const wrong = (c: FightContent, { doors, stops }: Lifts, room: Room | null): string[] => !room ? ['an elevator is a room, and not along a stretch of line.'] : [
	...doors.filter((x) => x < HALF + 8 || x > room.width - HALF - 8).map((x) => `its door at ${x} isn't in the back wall.`),
	...stops.filter(({ door }) => !(door in doors)).map(({ floor }) => `floor ${floor} opens a door it hasn't got.`),
	...(stops.some(({ floor }, i) => i && floor <= stops[i - 1]!.floor) ? ['its stops go from the bottom up.'] : []),
	...stops.flatMap(({ joins = [] }) => joins).filter(({ enemy }) => !Object.hasOwn(c.enemies, enemy)).map(({ enemy }) => `"${enemy}" gets on, and there's no content/enemies/${enemy}.json.`)
];
/** It does nothing to her. What gets on does. */
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** Half as wide as a door is, and how far in front of it she aims out of it. */
export const HALF = 26, FRONT = 74;
/** How long before a door opens somebody who knows gets moving, to be charged up. */
const WINDS = 1.6;
/** How far in a nest in the doorway is, and the first of whoever's in front of it, how far apart they are, how many there's room for side by side, and how many more than usual there can be about. */
const SILL = 3, PACK = { in: 10, across: 13, down: 7, row: 3, more: 4 };
/** How far in a nest that's got on goes to, and how far to the side if there's one there, how fast it goes, and how much sooner it spits all round from then on. */
const ABOARD = { in: 32, apart: 30, speed: 70, hurries: 1 };
/** How hard the lot of them are knocked back when something goes through them, and how long it shows. */
const KNOCK = 34;
export const WENT = 0.3;

export const begins = ({ first }: Lifts): Lift => ({ to: 0, from: -1, open: false, left: first, of: first, up: true, turned: false, packed: [], went: null, nests: null, on: [] });
/** It's gone on without her, and it's shut. */
export const back = ({ part, now }: Doing, _: number, ids: ReadonlyMap<number, number>): Lift => ({ ...now, packed: [], went: null, open: false, left: part.least, of: part.least, nests: now.nests && now.nests.map((id) => ids.get(id) ?? 0), on: now.on.flatMap((id) => ids.get(id) ?? []) });

const nestAt = ({ fight }: Pick<Sim, 'fight'>, now: Lift, i: number): Growth | undefined => fight.growth.find((e) => e.id === now.nests?.[i] && e.health > 0);
/** Where the floor of the elevator is now, in floors. */
export function floorOf({ part, now }: Doing): number {
	const to = part.stops[now.to]!.floor, from = now.from < 0 ? 1 : part.stops[now.from]!.floor, far = now.open ? 1 : 1 - Math.max(0, now.left) / now.of, smooth = far * far * (3 - 2 * far);
	// With only the one left it goes up or down a floor and comes back.
	return from === to ? to - Math.sin(smooth * Math.PI) : from + (to - from) * smooth;
}
/** The next stop the way it's going where there's still a nest, or the first back the other way. */
function sends(s: Sim, { part, now }: Doing): void {
	const left = part.stops.map((_, i) => i).filter((i) => nestAt(s, now, i)), ahead = (up: boolean) => (up ? left.filter((i) => i > now.to) : left.filter((i) => i < now.to).reverse());
	const on = ahead(now.up)[0], to = on ?? ahead(!now.up)[0] ?? now.to;
	if (on === undefined) Object.assign(now, { up: !now.up, turned: true });
	const of = Math.max(part.least, Math.abs(part.stops[to]!.floor - part.stops[now.to]!.floor) / part.speed);
	Object.assign(now, { from: now.to, to, open: false, left: of, of, packed: [] });
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s;
	if (!now.nests) now.nests = fight.growth.filter((e) => e.nest).slice(0, part.stops.length).map((e) => e.id);
	// With everything gone it still gets to where it was going, and stops there with its doors open.
	if (rests(fight)) {
		if (now.left > 0 && (!now.open || now.left > now.of / 2)) now.left -= dt;
		if (!now.open && now.left <= 0) { Object.assign(now, { open: true, left: part.opens, of: part.opens }); noise(s, part.sounds?.comes, { x: part.doors[part.stops[now.to]!.door]!, y: fight.top }); }
		Object.assign(now, { packed: [], went: null });
		return;
	}
	if (now.went && (now.went.ago += dt) > WENT) now.went = null;
	part.stops.forEach((_, i) => { const e = nestAt(s, now, i); if (e) keeps(s, here, e, i, dt); });
	now.left -= dt;
	const stop = part.stops[now.to]!, nest = nestAt(s, now, now.to), at = { x: part.doors[stop.door]!, y: fight.top };
	if (now.left <= 0) {
		noise(s, now.open ? part.sounds?.over : part.sounds?.comes, at);
		if (now.open) { sends(s, here); noise(s, part.sounds?.warns, at); return; }
		Object.assign(now, { open: true, left: part.opens, of: part.opens });
		if (nest && !now.on.includes(nest.id)) { delete nest.under; nest.second = Math.max(nest.second, part.packs + 0.6); now.packed.push([nest.id, nest.health, stop.door]); }
		part.doors.forEach((_, door) => gathers(s, here, door, door === stop.door ? stop.waiting : stop.also ?? 0));
	}
	shares(s, here);
	if (part.opens - now.left < part.packs || !now.open) return;
	now.packed = [];
	if (now.turned && nest && !now.on.includes(nest.id)) now.on.push(nest.id);
}
/** A nest's in its doorway, and out of reach behind the door, until it gets on. Then it's pushed in, clear of any that's there already. */
function keeps({ fight }: Sim, { part, now }: Doing, e: Growth, i: number, dt: number): void {
	const x = part.doors[part.stops[i]!.door]!, on = now.on.indexOf(e.id);
	if (on < 0) { Object.assign(e, { x, y: fight.top + SILL }); if (now.open && now.to === i) delete e.under; else e.under = true; return; }
	const before = now.on.slice(0, on).filter((id) => part.stops[now.nests!.indexOf(id)]?.door === part.stops[i]!.door).length, to = { x: x + [0, 1, -1][before % 3]! * ABOARD.apart, y: fight.top + ABOARD.in }, far = Math.hypot(to.x - e.x, to.y - e.y), goes = Math.min(1, ABOARD.speed * dt / (far || 1));
	delete e.under;
	e.second -= dt * ABOARD.hurries;
	e.x += (to.x - e.x) * goes;
	e.y += (to.y - e.y) * goes;
}
/** So many of them in a doorway, squashed up against each other. */
function gathers(s: Sim, { part, now }: Doing, door: number, many: number): void {
	const { fight } = s;
	for (let i = 0; i < many && roomy(s, PACK.more); i++) {
		const kind = pick(s.run, mix(s, part.stops[now.to]!.joins).filter(([id]) => s.content.enemies[id]!.needs !== 'rail')), all = fight.growth.length, row = Math.floor(i / PACK.row), wide = Math.min(PACK.row, many - row * PACK.row);
		if (!kind) return;
		bring(s, kind, part.doors[door]! + (i % PACK.row - (wide - 1) / 2) * PACK.across, fight.top + PACK.in + row * PACK.down, {}, 0);
		for (const e of fight.growth.slice(all)) now.packed.push([e.id, e.health, door]);
	}
}
/** What one of them in a doorway has lost since a moment ago, so do the rest, if she's in front of it. */
function shares(s: Sim, { part, now }: Doing): void {
	part.doors.forEach((_, door) => {
		const all = now.packed.filter(([, , at]) => at === door).map(([id, had]) => { const e = s.fight.growth.find((g) => g.id === id); return { e, lost: Math.max(0, had - Math.max(0, e?.health ?? 0)) }; }), sum = all.reduce((n, { lost }) => n + lost, 0);
		if (sum <= 0 || all.length < 2 || !fronts(s, part, door)) return;
		now.went = { door, ago: 0 };
		for (const { e, lost } of all) if (e && e.health > 0) { e.vy = -KNOCK; if (sum > lost) hit(s, e, sum - lost, { place: true }); }
	});
	now.packed = now.packed.flatMap(([id, , door]) => { const e = s.fight.growth.find((g) => g.id === id && g.health > 0); return e ? [[id, e.health, door] as [number, number, number]] : []; });
}
/** They can't move for each other. */
export const walks = (_: Sim, { now }: Doing, e: Growth): [number, number] | null => (now.packed.some(([id]) => id === e.id) ? [0, 0] : null);
/** Whether she's straight in front of that door. */
export const fronts = ({ fight: { player: p } }: Pick<Sim, 'fight'>, { doors }: Lifts, door: number): boolean => Math.abs(p.x - doors[door]!) < HALF;
/** In front of an open door she aims out of it, past whatever's in here with her. Anywhere else she doesn't. */
export function aims(s: Sim, { part, now }: Doing, e: Growth): number {
	const packed = now.packed.find(([id]) => id === e.id);
	return now.open && (packed ? fronts(s, part, packed[2]) : e.id === now.nests?.[now.to] && !now.on.includes(e.id) && !now.packed.length && fronts(s, part, part.stops[now.to]!.door)) ? 1 : 0;
}
/** In front of the door that the next nest's at, by the time it opens, and for as long as it's open. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const nest = nestAt(s, now, now.to);
	if (rests(s.fight) || !nest || now.on.includes(nest.id)) return [];
	return [{ x: part.doors[part.stops[now.to]!.door]!, y: Math.min(s.fight.bottom - 12, s.fight.top + FRONT * 0.7), left: now.open ? Math.max(0.3, now.left) : now.left + 1, wide: HALF - 4, ...(!now.open && now.left > 0.1 && now.left < WINDS && { charged: now.left }) }];
}
