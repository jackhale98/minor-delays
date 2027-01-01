import { stands } from '../../rules/builds.ts';
import { downThere } from '../../rules/beyond.ts';
import type { FightContent, Room } from '../../rules/content.ts';
import { gatesOf, homeRooms, passagesOf } from '../../rules/home.ts';
import { costs, knows, type Say, USES } from './shared.ts';

/** What she can't do without even on her first night at home. */
const NEEDED: readonly string[] = ['map', 'lights'];
/** What's only there to be looked at, so it can come with a piece she has to pay for. */
const EXTRA: readonly string[] = ['lamps'];
/** What can change about a room at home while she's in it: the pieces she builds in it, and the gates out of it. */
const changes = (c: FightContent, id: string): string[] => [...(c.rooms[id]!.builds ?? []).map((b) => b.id), ...[id, ...(c.rooms[id]!.kind === 'platform' ? homeRooms(c).filter((h) => c.rooms[h]!.uses?.some((u) => u.does === 'lights')) : [])].flatMap((room) => gatesOf(c, room))];
/** Every way home could be, part built and part opened up. She can put its pieces up in any order. */
const everyWay = (all: string[]): string[][] => all.reduce<string[][]>((ways, id) => [...ways, ...ways.map((w) => [...w, id])], [[]]);

/** What's wrong with what there is to do at home or on a lit platform, and with the fight there before. */
export function checkUses(c: FightContent, id: string, r: Room, say: Say): void {
	const known = knows(say);
	if (r.kind === 'home' || r.kind === 'stop') {
		// Once a station has a place to explore, everything to find there is down in it.
		const below = r.at !== undefined && Object.hasOwn(c.beyond, r.at) && downThere(c.rooms, c.beyond[r.at]), does: readonly string[] = below ? ['camp', 'down', 'bus'] : USES[r.kind], found = [...Object.values(c.keeps), ...Object.values(c.tools)].map((k) => k.thing);
		if (below && (r.uses?.some((u) => ['read', 'take', 'tool'].includes(u.does)) || r.things.some((t) => t.role === 'page' || t.role === 'keep' || t.role === 'tool' || (t.thing && found.includes(t.thing))))) say(`rooms/${id}: everything to find at ${r.at} is in the place below it, and this platform still has something to collect.`);
		// Home's rooms share these out between them, but each has its own way up to the street, because the bus is for its own line.
		const elsewhere = (d: string) => r.kind === 'home' && d !== 'bus' && !r.uses?.some((u) => u.does === d) && homeRooms(c).some((other) => c.rooms[other]!.uses?.some((u) => u.does === d));
		for (const d of does) for (const built of elsewhere(d) ? [] : r.kind === 'home' ? everyWay(changes(c, id)) : [[]]) {
			const spots = (r.uses ?? []).filter((u) => u.does === d), n = spots.filter((u) => stands(u, built)).length;
			// Some can come with a piece she hasn't put up yet, and that has to be free, or somebody could be stuck without it, unless she never could be.
			const waits = !NEEDED.includes(d) && n === 0 && spots.some((u) => r.builds?.some((b) => b.id === u.up && (!b.price || EXTRA.includes(d))));
			if (n !== 1 && !waits) { say(`rooms/${id}: a ${r.kind} needs exactly one spot for ${d}${built.length ? `, and it has ${n} once ${built.join(' and ')} ${built.length > 1 ? 'are' : 'is'} up` : ''}.`); break; }
		}
		for (const u of r.uses ?? []) if (!does.includes(u.does)) say(`rooms/${id}: a ${r.kind} has no use for ${u.does}.`);
		for (const u of r.uses ?? []) if (u.x > r.width || u.y < r.top || u.y > r.bottom) say(`rooms/${id}: she can't get to its ${u.does}.`);
		known(c.rooms, r.before, `rooms/${id}`, 'room');
		const was = r.before === undefined ? undefined : c.rooms[r.before];
		if (was && (was.kind !== 'station' || !was.hidden)) say(`rooms/${id}: what it was before has to be a hidden station.`);
		const part = was?.part;
		if (was && (part === undefined ? was.width !== r.width : part < 0 || part + was.width > r.width || (part === 0 && was.width === r.width))) say(part === undefined ? `rooms/${id}: ${r.before} has to be the same size, because she's standing in it when the lights come on.` : `rooms/${id}: ${r.before} is "part" of it, so it has to be narrower and fit inside it from there.`);
		if (was && (was.top !== r.top || was.bottom !== r.bottom)) say(`rooms/${id}: ${r.before} has to be as deep as it is, because she's standing in it when the lights come on.`);
		// Something she brings home only turns up long after that.
		const from = part ?? 0, boxes = (of: Room, by = 0) => of.things.flatMap((t) => (t.box && !t.has && stands(t, []) ? [[t.box[0]! + by, t.box[1], t.box[2]! + by, t.box[3]]] : [])).filter(([left, , right]) => part === undefined || (right! > from && left! < from + was!.width)).map((b) => JSON.stringify(b));
		// One that's only part of it can have more, to close it off with. That burns back with the rest.
		const had = was ? boxes(was, from) : [], has = boxes(r);
		if (was && (part === undefined ? had.join() !== has.join() : has.some((b) => !had.includes(b)))) say(`rooms/${id}: ${r.before} has to have the same walls, or she could be standing in one when the lights come on.`);
		const only = r.kind === 'home' ? 'lights' : 'down', to = (of: Room) => { const u = of.uses?.find((u) => u.does === only); return JSON.stringify([u?.x, u?.y]); };
		if (to(r) !== '[null,null]' && r.kind === 'home') for (const p of Object.values(c.rooms)) if (p.kind === 'platform' && !p.hidden && (['width', 'top', 'bottom'] as const).some((k) => p[k] !== r[k])) say(`rooms/${id}: it has to be the size of the platform, because the switch swaps them under her feet.`);
		// At home without a switch, the lights come on by themselves once the nests are gone.
		if (was && (r.kind === 'stop' || to(r) !== '[null,null]' ? was.uses?.length !== 1 || was.uses[0]!.does !== only : was.uses)) say(`rooms/${r.before}: it needs ${r.kind === 'home' ? `the switch that's in ${id}, if there is one` : 'a way in to its nests'}, and nothing else.`);
		if (was && r.kind === 'stop' && (was.nests || to(was) !== to(r))) say(`rooms/${r.before}: it's quiet, so it can't have nests, and its way in has to be where it is on ${id}.`);
	} else if (r.uses && r.kind !== 'beyond' && !Object.values(c.rooms).some((h) => h.before === id)) say(`rooms/${id}: only a home or a stop has things to do in it.`);
	if (r.builds && r.kind !== 'home') say(`rooms/${id}: only home has anything to build in it.`);
	for (const spot of [...r.things, ...(r.uses ?? []), ...(r.roams ?? [])]) for (const piece of [spot.up ?? [], spot.until ?? []].flat()) if (!changes(c, id).includes(piece) && !Object.hasOwn(c.keeps, piece)) say(`rooms/${id}: something waits for "${piece}", and that isn't one of its "builds", a gate in it or something to bring home.`);
}
/** What's wrong with a passage at home, and where it goes. */
export function checkPassages(c: FightContent, id: string, r: Room, say: Say): void {
	const known = knows(say);
	if ((r.kind === 'passage') !== !!r.leads) say(`rooms/${id}: a passage needs "leads", for where it goes, and nothing else has them.`);
	if (r.by && (r.part === undefined || !r.things.some(({ box }) => box && r.by!.x - 13 >= box[0] && r.by!.x + 13 <= box[2] && r.by!.y === box[3]))) say(`rooms/${id}: "by" is the foot of a way in that's grown over, in a fight on "part" of a room.`);
	if ((r.needs || r.open) && r.kind !== 'passage') say(`rooms/${id}: only a passage "needs" anything to open it, or is "open" all along.`);
	if (r.needs && r.open) say(`rooms/${id}: it's "open" all along, so there's nothing it "needs".`);
	if (r.kind === 'passage' && Object.hasOwn(c.keeps, id)) say(`rooms/${id}: there's something to bring home with that id, and nothing at home could tell which it's waiting for.`);
	for (const tool of r.needs ?? []) { const t = c.tools[tool]; known(c.tools, tool, `rooms/${id}`, 'tool'); if (t && (!t.from || t.hidden)) say(`rooms/${id}: nobody could open it, because the ${t.name.toLowerCase()} isn't anywhere to be found.`); }
	for (const [way, { room, x, y, way: heads, at, takes }] of Object.entries(r.leads ?? {})) {
		const to = c.rooms[room], where = `rooms/${id}: its ${way} way`;
		if (way === 'front' || (way === 'back' && r.back === undefined)) say(`${where} needs a doorway, and there's only a "back" for one.`);
		if (to?.kind !== 'home' || to.hidden || !to.line) { say(`${where} goes to ${room}, and that isn't a room at home with a "line".`); continue; }
		if (at && (way === 'back' || at.x > r.width || at.y < r.top || at.y > r.bottom)) say(`${where} is the top of some stairs, so it has to be "left" or "right", and inside the room.`);
		if (!heads && (at || takes)) say(`${where}: only stairs have an "at", for the top of them, or take any time, and those need the "way" she's heading.`);
		const first = to.before === undefined ? undefined : c.rooms[to.before];
		if (first?.part !== undefined && room !== homeRooms(c)[0] && !first.by) say(`${where} is into ${to.before} until she's won it, so that has to say where the way in is "by".`);
		if (heads) { if (!to.things.some(({ box, up, until }) => box && (!up || (up === id && r.needs)) && !until && x === box[heads === 'right' ? 0 : 2] && y > box[1] && y < box[3])) say(`${where} is onto stairs at ${x}, ${y} in ${room}, and there's nothing there with that edge.`); }
		else if (!to.things.some(({ box }) => box && x - 13 >= box[0] && x + 13 <= box[2] && y === box[3])) say(`${where} comes out at ${x}, ${y} in ${room}, and there's no arch with its foot there.`);
	}
	if (r.kind === 'home' && !r.hidden && passagesOf(c, id).length && !r.before) say(`rooms/${id}: a passage goes there, so it needs a "before", for what it was like until she took it back.`);
}
/** What's wrong with what she can build there. */
export function checkBuilds(c: FightContent, id: string, r: Room, say: Say): void {
	const known = knows(say);
	const pieces = Object.values(c.rooms).flatMap((r) => r.builds?.map((b) => b.id) ?? []);
	for (const b of r.builds ?? []) {
		const where = `rooms/${id}: ${b.id}`;
		if (!/^[a-z][a-z0-9-]*$/.test(b.id)) say(`${where}: this is an id, so use small letters, numbers and dashes.`);
		if (Object.hasOwn(c.keeps, b.id)) say(`${where}: there's something to bring home with that id, and nothing at home could tell which it's waiting for.`);
		if (pieces.filter((other) => other === b.id).length > 1) say(`${where}: there are two pieces of home with this id, and a save couldn't tell them apart.`);
		if (b.price) costs(c, say)(where, b.price, true);
		if (!b.price === !b.needs) say(`${where}: it needs either a "price" or "needs", for one that's free.`);
		if (b.needs?.some((n) => !Object.keys(n).length)) say(`${where}: one of its "needs" asks for nothing.`);
		if (b.x > r.width || b.y < r.top || b.y > r.bottom) say(`${where}: she'd be standing outside the room to build it.`);
		known(c.things, b.chalk?.thing, where, 'thing');
		if (b.chalk && (b.chalk.floor[0] >= b.chalk.floor[2] || b.chalk.floor[1] >= b.chalk.floor[3])) say(`${where}: its "floor" is left, top, right and bottom, in that order.`);
		for (const t of r.things) if (!t.box && t.thing && c.things[t.thing]?.solid && Math.hypot(t.x - b.x, t.y - b.y) < (t.size ?? c.things[t.thing]!.size) + 4) say(`${where}: she'd be standing in its ${t.thing} to build it.`);
		if (!r.things.some((t) => t.up === b.id)) say(`${where}: nothing in the room comes with it.`);
	}
}
