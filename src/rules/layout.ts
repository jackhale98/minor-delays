import type { Barrier, Beyond, Door, Recipe, Room, Way } from './content.ts';
import { hash, random, settled } from './random.ts';

// Puts a place together from the rooms in content/rooms/. It's done once, by `npm run beyond`, and what comes out is a file. The game
// only reads that file, so a room added later can't move a door somebody remembers.

/** The next room lies the matching way on, so left and right, and back and front, always lead back again. */
export const OTHER: Record<Way, Way> = { left: 'right', right: 'left', back: 'front', front: 'back' };
export const WAYS = Object.keys(OTHER) as Way[];
const GOES: Record<Way, [number, number]> = { left: [-1, 0], right: [1, 0], back: [0, -1], front: [0, 1] };

interface Cell { x: number; y: number; fits: NonNullable<Room['fits']>; ways: Partial<Record<Way, { to?: Cell; by?: string; barred?: boolean }>> }

/** Whether a room has the doorways it would need here. */
const suits = (r: Room, cell: Cell) => r.fits === cell.fits && (!cell.ways.back || r.back !== undefined) && (!cell.ways.front || r.front !== undefined);

/**
 * The way in is dry. Past the water it's a walk round to the end, which is just behind the way in, with a door between them that only
 * opens from the end's side. So the last thing you see from the end is where you started.
 */
function attempt(recipe: Recipe, rooms: Record<string, Room>, from: { seed: number }): Pick<Beyond, 'in' | 'rooms'> | null {
	const cells: Cell[] = [], at = (x: number, y: number) => cells.find((c) => c.x === x && c.y === y), any = <T>(all: readonly T[]) => all[Math.floor(random(from) * all.length)];
	const add = (x: number, y: number, fits: Cell['fits']): Cell => { const c: Cell = { x, y, fits, ways: {} }; cells.push(c); return c; };
	const join = (a: Cell, way: Way, b: Cell, by?: string, barred = false) => { a.ways[way] = { to: b, ...(by && { by }), ...(barred && { barred }) }; b.ways[OTHER[way]] = { to: a, ...(by && { by }) }; };
	const free = (c: Cell): Way[] => WAYS.filter((w) => !at(c.x + GOES[w][0], c.y + GOES[w][1]));
	const go = (c: Cell, way: Way, fits: Cell['fits']) => add(c.x + GOES[way][0], c.y + GOES[way][1], fits);

	const first = add(0, 0, 'in'), wet: Way = random(from) < 0.5 ? 'left' : 'right', end = add(0, -1, 'end');
	let here = first;
	for (let i = 1; i < recipe.path; i++) {
		const way = i === 1 ? wet : any(free(here));
		if (!way) return null;
		const next = go(here, way, 'on');
		join(here, way, next, i === 1 ? recipe.water : undefined);
		here = next;
	}
	const last = WAYS.find((w) => here.x + GOES[w][0] === end.x && here.y + GOES[w][1] === end.y);
	if (!last || here === first) return null;
	join(here, last, end);
	join(first, 'back', end, recipe.shortcut, true);

	const beyond = cells.filter((c) => c.fits === 'on');
	let dry = first;
	for (let i = 0; i < recipe.dry; i++) {
		const way = i ? any(free(dry)) : OTHER[wet];
		if (!way || !free(dry).includes(way)) return null;
		const next = go(dry, way, 'dry');
		join(dry, way, next);
		dry = next;
	}
	for (let i = 0; i < recipe.spurs; i++) {
		const base = any(beyond.filter((c) => free(c).length && Object.keys(c.ways).length < 3));
		if (!base) return null;
		const way = any(free(base))!, spur = go(base, way, 'on');
		join(base, way, spur);
		// The last of them has the door that leads out of here altogether.
		if (i === recipe.spurs - 1) { if (spur.ways.back || at(spur.x, spur.y - 1)) return null; spur.ways.back = { by: recipe.locked }; }
	}

	// The ones that need a doorway choose first. It goes by what they need and never by what there is, so a room that isn't used can't change anything.
	const fussy = (c: Cell) => Number(!!c.ways.back) + Number(!!c.ways.front);
	const named = new Map<Cell, string>(), open = (c: Cell) => Object.keys(rooms).sort().filter((id) => rooms[id]!.theme === recipe.theme && !rooms[id]!.hidden && suits(rooms[id]!, c) && ![...named.values()].includes(id));
	for (const c of cells.toSorted((a, b) => fussy(b) - fussy(a))) {
		const id = settled(`${recipe.seed}/${c.x}/${c.y}`, open(c));
		if (!id) return null;
		named.set(c, id);
	}
	// Somewhere she can always get to has the station's page, and somewhere has the thing to take home.
	const spots = (does: 'read' | 'take') => cells.filter((c) => rooms[named.get(c)!]!.uses?.some((u) => u.does === does)), [page, ...pages] = spots('read');
	if (!page || pages.length || page.fits === 'on' || page.fits === 'end' || spots('take').length !== 1) return null;
	const door = ({ to, by, barred }: NonNullable<Cell['ways'][Way]>): Door => ({ ...(to && { to: named.get(to)! }), ...(by && { by }), ...(barred && { barred }) });
	return { in: named.get(first)!, rooms: Object.fromEntries(cells.map((c) => [named.get(c)!, Object.fromEntries(WAYS.filter((w) => c.ways[w]).map((w) => [w, door(c.ways[w]!)]))])) };
}

/** Makes a place from its recipe. The same recipe and the same rooms always make the same one. */
export function lay(recipe: Recipe, rooms: Record<string, Room>): Pick<Beyond, 'in' | 'rooms'> {
	const from = { seed: hash(recipe.seed) | 0 };
	for (let i = 0; i < 2000; i++) { const made = attempt(recipe, rooms, from); if (made) return made; }
	throw new Error(`Nothing fits the recipe for ${recipe.seed}. It may need more rooms, one with somewhere to read and one with somewhere to take, or a path with an odd number of them.`);
}

/** Whether these tools are enough to get by. */
export const enough = (barrier: Barrier | undefined, tools: readonly string[]): boolean => !barrier || barrier.needs.every((id) => tools.includes(id));

/** How a place is laid out once it has turned. */
export const after = ({ in: way, rooms, turns }: Beyond): Pick<Beyond, 'in' | 'rooms'> => ({ in: way, rooms: { ...rooms, ...turns?.rooms } });
/** Every room she can get to with these tools, opening whatever she can on the way. */
export function reach(place: Pick<Beyond, 'in' | 'rooms'>, barriers: Record<string, Barrier>, tools: readonly string[], from = place.in): Set<string> {
	const been = new Set([from]);
	for (const id of been) for (const { to, by, barred } of Object.values(place.rooms[id] ?? {})) if (to && !barred && enough(by ? barriers[by] : undefined, tools)) been.add(to);
	return been;
}
