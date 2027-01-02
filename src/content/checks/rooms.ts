import { together } from '../../rules/builds.ts';
import type { Box, Build, FightContent, Found, Room, Standing, Use } from '../../rules/content.ts';
import { homeRooms } from '../../rules/home.ts';
import { WAYS } from '../../rules/layout.ts';
import { shapes, wrong } from '../../rules/parts.ts';
import { housed } from '../beyond.ts';
import { checkBuilds, checkPassages, checkUses } from './home.ts';
import { braces, does, found, knows, price, ROOMS, type Say, USES } from './shared.ts';
import { amount, each, fields, flag, list, maybe, more, oneOf, whole, word } from '../shape.ts';

/** One word, or a list of them. */
const words = (v: unknown, where: string, say: (text: string) => void) => (typeof v === 'string' ? word : list(word, 1))(v, where, say);
type Lead = NonNullable<NonNullable<Room['leads']>[(typeof WAYS)[number]]>;
export const roomShape = fields<Room>({
	kind: oneOf(...ROOMS), name: maybe(word), at: maybe(word), line: maybe(word), leads: maybe(each(fields<Lead>({ room: word, x: amount, y: amount, way: maybe(oneOf('left', 'right')), at: maybe(fields<NonNullable<Lead['at']>>({ x: amount, y: amount })), takes: maybe(more) }), WAYS)), needs: maybe(list(word, 1)), open: maybe(flag), width: more, top: amount, bottom: more, dark: maybe(amount), darkOpen: maybe(amount), shorts: maybe(flag), doors: maybe(list(amount, 1)), load: maybe(word), takes: maybe(fields<NonNullable<Room['takes']>>({ times: more, least: more, most: more })), cord: maybe(word), rail: maybe(flag), hidden: maybe(flag), toTheTracks: maybe(flag),
	before: maybe(word), part: maybe(amount), by: maybe(fields<NonNullable<Room['by']>>({ x: amount, y: amount })), says: maybe(word), start: maybe(fields<NonNullable<Room['start']>>({ x: amount, y: amount })), wakes: maybe(fields<NonNullable<Room['wakes']>>({ x: amount, y: amount })),
	uses: maybe(list(fields<Use & Standing>({ does: oneOf(...USES.home, ...USES.stop, ...USES.beyond), x: amount, y: amount, reach: more, across: maybe(more), up: maybe(word), until: maybe(words), build: maybe(word), passage: maybe(word), shares: maybe(word), steps: maybe(list(list(amount, 2), 1)), way: maybe(fields<NonNullable<Use['way']>>({ thing: word, x: amount, y: amount, box: maybe(list(amount, 4)), sign: maybe(fields<NonNullable<NonNullable<Use['way']>['sign']>>({ thing: word, x: amount, y: amount, box: list(amount, 4) })) })) }))),
	builds: maybe(list(fields<Build>({
		id: word, name: word, price: maybe(price), needs: maybe(list(fields<NonNullable<Build['needs']>[number]>({ cents: maybe(whole), tickets: maybe(whole), read: maybe(whole), tools: maybe(whole) }), 1)), wants: maybe(word), button: maybe(word), after: maybe(amount),
		x: amount, y: amount, reach: more, chalk: maybe(fields<NonNullable<Build['chalk']>>({ thing: word, x: amount, y: amount, floor: list(amount, 4) }))
	}))),
	theme: maybe(word), fits: maybe(oneOf('in', 'dry', 'on', 'end')), back: maybe(more), front: maybe(more), sides: maybe(fields<NonNullable<Room['sides']>>({ left: maybe(more), right: maybe(more) })), boss: maybe(word), lair: maybe(fields<NonNullable<Room['lair']>>({ x: amount, y: amount })), holds: maybe(amount), sleeps: maybe(list(fields<NonNullable<Room['sleeps']>[number]>({ kind: word, x: amount, y: amount, once: maybe(flag) }), 1)), quiet: maybe(flag), unlisted: maybe(flag), lying: maybe(list(fields<NonNullable<Room['lying']>[number]>({ x: amount, y: amount, heals: maybe(flag) }))),
	things: list(fields<{ x: number; y: number; size?: number; box?: number[]; fills?: number[]; has?: string; thing?: string; role?: string } & Standing>({ x: amount, y: amount, size: maybe(more), box: maybe(list(amount, 4)), fills: maybe(list(amount, 2)), has: maybe(word), up: maybe(word), until: maybe(words), thing: maybe(word), role: maybe(word) })),
	roams: maybe(list(fields<NonNullable<Room['roams']>[number]>({ has: list(word), up: maybe(word), until: maybe(words), thing: maybe(word), x: maybe(amount), y: maybe(amount) }))),
	joins: maybe(list(fields<{ enemy: string } & Found>({ enemy: word, ...found }))), without: maybe(list(word, 1)),
	does, changes: maybe(each(braces, Object.keys(shapes()))), nests: maybe(fields<NonNullable<Room['nests']>>({ enemy: word, from: list(amount, 1), perMinute: amount, near: maybe(more), every: maybe(more), most: maybe(whole), still: maybe(flag), at: maybe(list(fields<{ x: number; y: number }>({ x: amount, y: amount }), 1)), or: maybe(fields<{ x: number; y: number }>({ x: amount, y: amount })) }))
});

/** Whether it's beside the tracks. */
const byTracks = (r: Room): boolean => r.kind === 'platform' || r.kind === 'home' || r.kind === 'stop';
/** What's wrong with the walls, and with whatever else she could walk into or get stuck behind. */
function checkWalls(c: FightContent, id: string, r: Room, say: Say): void {
	const known = knows(say);
	// Nothing stands beside the tracks. It wouldn't in real life, and she'd catch on it walking along the edge.
	const stops = byTracks(r);
	const walls = [...r.things, ...(r.uses ?? []).flatMap((u) => (u.way ? [u.way, ...(u.way.sign ? [u.way.sign] : [])] : []))].flatMap(({ thing, box, up, until }: Partial<Room['things'][number]>) => (box ? [{ thing, box, up, until }] : [])), before = Object.values(c.rooms).some((h) => h.kind === 'home' && h.before === id), inside = ({ x, y }: { x: number; y: number }, [left, top, right, bottom]: Box, by: number) => x > left - by && x < right + by && y > top - by && y < bottom + by;
	if (stops) for (const { thing, y, size, box } of r.things) if (thing && !box && c.things[thing]?.solid && y - (size ?? c.things[thing]!.size) < r.top + 8) say(`rooms/${id}: its ${thing} is too close to the edge of the platform.`);
	if (stops) for (const { thing, y, size, box } of r.things) if (thing && c.things[thing]?.solid && (box ? box[3]! : y + (size ?? c.things[thing]!.size)) > r.bottom - 8) say(`rooms/${id}: its ${thing} is too close to the bottom edge of the platform.`);
	if (r.toTheTracks && r.kind !== 'home' && r.kind !== 'platform' && !before) say(`rooms/${id}: only home can have walls up to the tracks.`);
	for (const wall of walls) {
		const { thing, box } = wall;
		if (!thing || !c.things[thing]?.solid) say(`rooms/${id}: its ${thing} has a box, and it isn't solid.`);
		// The fastest anything goes is about 9 in one step. Whatever's thrown that hard can go over something low, but not through a wall.
		const least = c.things[thing!]?.stops ? 16 : 6;
		if (box.length !== 4 || box[2] - box[0] < least || box[3] - box[1] < least) { say(`rooms/${id}: its ${thing} is too thin to keep anyone out. A box is its left, top, right and bottom.`); continue; }
		// In a room off a station or off home it can be right up against the back wall, with no way in behind it. So can something the room runs itself, like stairs that growth comes down. Stairs go up from the wall, and nobody gets behind them.
		if (r.kind !== 'car' && r.kind !== 'tunnel' && r.kind !== 'bus' && !r.toTheTracks && box[1] < r.top + 8 && !c.things[thing!]?.stairs && !r.uses?.some((u) => u.way?.sign?.thing === thing) && !((r.kind === 'beyond' || r.kind === 'passage' || r.does?.some((p) => 'thing' in p && p.thing === thing)) && box[1] <= r.top)) say(`rooms/${id}: its ${thing} is too close to the edge of the platform.`);
		for (const x of r.doors ?? []) if (box[0] < x + 16 && box[2] > x - 16 && (box[1] < r.top + 40 || (r.kind !== 'bus' && box[3] > r.bottom - 14))) say(`rooms/${id}: its ${thing} shuts the door at ${x}.`);
		for (const u of r.uses ?? []) if (together(u, wall) && inside(u, box, 4)) say(`rooms/${id}: she can't get to its ${u.does}, because its ${thing} is there.`);
		for (const b of r.builds ?? []) if (inside(b, box, 4)) say(`rooms/${id}: she'd be standing in its ${thing} to build the ${b.id}.`);
		if ([r.start, ...(r.nests?.at ?? [])].some((at) => at && inside(at, box, 8))) say(`rooms/${id}: its ${thing} is where she starts, or where a nest is.`);
	}
	if (stops) for (const door of r.doors ?? []) for (const edge of [r.top + 4, r.bottom - 1]) for (const u of [...(r.uses ?? []), ...(r.builds ?? []).map((b) => ({ ...b, does: `spot for the ${b.id}` }))]) {
		if (Math.hypot(Math.max(0, Math.abs(u.x - door) - 13), u.y - edge) <= u.reach) say(`rooms/${id}: its ${u.does} is where she'd board at ${door}.`);
	}
	for (const u of r.uses ?? []) {
		known(c.things, u.way?.thing, `rooms/${id}`, 'thing');
		known(c.things, u.way?.sign?.thing, `rooms/${id}`, 'thing');
		if ((u.does === 'bus') !== (u.way !== undefined)) say(`rooms/${id}: only the way to the bus says what shows it, with a "way".`);
		if (u.shares !== undefined && (u.does !== 'bus' || !c.rooms[u.shares]?.name || !Object.values(c.rooms[u.shares]!.leads ?? {}).some((l) => l.room === id && l.way))) say(`rooms/${id}: its ${u.does} "shares" the stairs to ${u.shares}. That has to be a room with a "name", and stairs to it from here.`);
		if (u.way && !u.way.box && u.way.x < r.width + 20 && !(!c.things[u.way.thing]?.solid && walls.some(({ up, until, box: [left, , right, bottom] }) => !up && !until && u.way!.x >= left && u.way!.x <= right && u.way!.y <= bottom))) say(`rooms/${id}: its ${u.way.thing} needs a box, or she'd walk through it. Only past the right end can it do without, or flat on a wall that's always there.`);
	}
}
/** What's wrong with a room. */
function checkRoom(c: FightContent, id: string, r: Room, say: Say): void {
	const known = knows(say);
	/** Whether a room's where a place's boss is, on its own, with the nests somewhere else. */
	const alone = (room: string) => Object.values(c.beyond).some((place) => room in place.rooms && !!place.boss && (!!place.lights || place.in === room));
	if (!r.quiet && (r.bottom - r.top < 60 || r.width < 120)) say(`rooms/${id}: it's too small to fight in. Is its bottom below its top?`);
	if (r.nests && r.width < 300) say(`rooms/${id}: its nests need a width of at least 300, to keep them away from where you start.`);
	if (r.nests && c.enemies[r.nests.enemy]?.hidden) say(`rooms/${id}: its nests are ${r.nests.enemy}, which is hidden.`);
	for (const spot of r.roams ?? []) {
		known(c.things, spot.thing, `rooms/${id}`, 'thing');
		for (const has of spot.has) known(c.keeps, has, `rooms/${id}`, 'thing to bring home');
		if (spot.thing && !(spot.x! <= r.width && spot.y! >= r.top && spot.y! <= r.bottom)) say(`rooms/${id}: its ${spot.thing} needs an x and a y inside the room.`);
	}
	for (const spot of r.things) {
		known(c.things, spot.thing, `rooms/${id}`, 'thing');
		known(c.keeps, spot.has, `rooms/${id}`, 'thing to bring home');
		if (!spot.thing === !spot.role) say(`rooms/${id}: the spot at ${spot.x}, ${spot.y} needs either a thing or a role.`);
		if (spot.x > r.width || spot.y < r.top || spot.y > r.bottom) say(`rooms/${id}: something is outside the room, at ${spot.x}, ${spot.y}.`);
	}
	if (r.lair) {
		if (!r.boss && (r.fits !== 'end' || (!r.nests && !alone(id)))) say(`rooms/${id}: a boss sleeps until the nests are gone, so it needs to be an end with nests in it, or name its boss.`);
		if (r.lair.x > r.width || r.lair.y < r.top || r.lair.y > r.bottom) say(`rooms/${id}: its lair is outside it.`);
	}
	known(c.enemies, r.boss, `rooms/${id}`, 'enemy');
	if (r.boss !== undefined && c.enemies[r.boss]) {
		if (!homeRooms(c).some((home) => c.rooms[home]!.before === id)) say(`rooms/${id}: only a room at home before she takes it back names a boss. Anywhere else, its place does.`);
		housed(c, r.boss, [id], `rooms/${id}`, say);
	}
	for (const j of r.joins ?? []) known(c.enemies, j.enemy, `rooms/${id}`, 'enemy');
	known(c.enemies, r.nests?.enemy, `rooms/${id}`, 'enemy');
	if (r.at !== undefined && r.kind !== 'station' && r.kind !== 'stop' && !(r.kind === 'home' && r.line)) say(`rooms/${id}: only a station, dark or lit, or a line's room at home, can be for one place. This is a ${r.kind}.`);
	if (r.line !== undefined && r.kind !== 'home' && !(r.at && (r.kind === 'station' || r.kind === 'stop'))) say(`rooms/${id}: only a room at home, or a station's own, is for one line.`);
	if (r.kind === 'home' && !r.hidden && homeRooms(c).some((other) => other !== id && c.rooms[other]!.line === r.line)) say(`rooms/${id}: there are two rooms at home for ${r.line ?? 'no line'}.`);
	if (r.kind === 'station' && !r.nests && (!r.boss || c.enemies[r.boss]?.hidden) && !Object.values(c.rooms).some((h) => h.kind === 'stop' && h.before === id)) say(`rooms/${id}: a station needs nests, or there's nothing to clear.`);
	if (r.kind === 'stop' && r.nests?.at?.length !== 1) say(`rooms/${id}: a lit platform needs "nests" with one spot, for when the growth's back.`);
	checkWalls(c, id, r, say);
	if (r.kind === 'bus') {
		known(c.shifts.loads, r.load, `rooms/${id}`, 'train load');
		if (!r.start || !r.load || !r.takes || !r.cord) say(`rooms/${id}: a bus needs where she gets on, how full it is, how long it takes and what's said when she pulls the cord.`);
	} else if (r.load || r.takes || r.cord) say(`rooms/${id}: only a bus has a load, a cord or takes its time.`);
	// It's the same platform with its lights on, and she's standing in it when they come on.
	if (r.kind === 'stop' && !r.hidden) for (const [was, d] of Object.entries(c.rooms)) {
		if (d.kind !== 'station' || d.hidden || d.at !== r.at) continue;
		if ((['width', 'top', 'bottom'] as const).some((k) => d[k] !== r[k])) say(`rooms/${id}: it has to be the same size as ${was}, because she's standing in it when the lights come on.`);
		for (const { thing, x, y, size } of d.things) if (thing && c.things[thing]?.solid && !r.things.some((t) => t.thing === thing && t.x === x && t.y === y && t.size === size)) say(`rooms/${id}: ${was} has a ${thing} at ${x}, ${y}, and it would be gone when the lights come on.`);
		for (const [role, what] of [['page', 'read'], ['keep', 'take home'], ['tool', 'open the way with']]) {
			const there = (of: Room) => JSON.stringify(of.things.flatMap((t) => (t.role === role ? [[t.x, t.y]] : [])));
			if (there(d) !== there(r)) say(`rooms/${id}: what there is to ${what} has to be in the same place in ${was}, because it's there in the dark too.`);
		}
	}
	if (byTracks(r) && r.doors?.length !== 2) say(`rooms/${id}: a ${r.kind} needs two doors, one into each car.`);
	checkUses(c, id, r, say);
	checkPassages(c, id, r, say);
	checkBuilds(c, id, r, say);
	for (const kind of r.without ?? []) known(c.enemies, kind, `rooms/${id}`, 'enemy');
	if (r.nests?.at && (r.nests.at.length !== r.nests.from.length || r.nests.at.some((n) => n.x > r.width || n.y < r.top || n.y > r.bottom))) say(`rooms/${id}: every one of its nests needs a spot inside the room.`);
	for (const part of r.does ?? []) for (const what of wrong(c, part, r)) say(`rooms/${id}: ${what}`);
	if (r.changes && r.kind !== 'car') say(`rooms/${id}: only a car changes what its line does.`);
	if (r.start && (r.start.x > r.width || r.start.y < r.top || r.start.y > r.bottom)) say(`rooms/${id}: she'd start outside it.`);
	if (r.doors?.some((x) => x > r.width)) say(`rooms/${id}: one of its doors is outside the room.`);
}
/** What's wrong with the rooms. What a room does is a part, and each part checks its own. */
export function checkRooms(c: FightContent, say: Say): void {
	for (const [id, r] of Object.entries(c.rooms)) checkRoom(c, id, r, say);
	for (const kind of ROOMS) if (kind !== 'passage' && !Object.values(c.rooms).some((r) => r.kind === kind && !r.hidden && r.at === undefined)) say(`rooms: there's no ${kind}${kind === 'station' || kind === 'stop' ? ' for a station with none of its own' : ''}.`);
}
