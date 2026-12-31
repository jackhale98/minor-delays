import type { Art, Folder } from '../src/art/check.ts';
import type { Frame, Notes } from '../src/art/grids.ts';
import { art as drawings } from '../src/art/index.ts';
import { carOf, type Layout } from '../src/art/places.ts';
import { wears } from '../src/art/wear.ts';
import { published, type World } from '../src/content/index.ts';
import type { LineFolder, Pattern } from '../src/content/types.ts';
import type { Place, Room } from '../src/rules/content.ts';
import { lay } from '../src/rules/layout.ts';
import { homeRooms } from '../src/rules/home.ts';

// A game with more in it than today's. It starts as what's published, so nothing here has to change when that does, and adds one of
// everything a finished game has more of, each picked by what it is and never by its name. None of it is ever written to a file.

/** The line she rides, the one that crosses it, and home, where they meet. */
export const RIDDEN = 'Mauve', OTHER = 'Teal', HOME = 'made-cross';
/** Stations with something of their own: one with a tool to find at the end of the line, one with a place below and everything there is to find in it, one with a room of its own, the other end, one with a place on the other line, and the end of its branch. */
export const TOOL_AT = 'made-quay', BELOW = 'made-mill', ARENA = 'made-hill', FAR = 'made-end', ACROSS = 'made-fen', BRANCH = 'made-moor';
/** The id of the new weapon, power, monster, twist, keep, tool and door, and of what there is to buy for the weapon. */
export const MADE = 'made', PART = 'made-part';
/** What comes with the new piece of home. */
export const PIECE = 'made-piece';
/** The tool that's down in the place, past what the other one opens. It opens the way on the other line. */
export const DEEPER = 'made-deeper';

type Stop = [id: string, minutes: number];
/** A train each way every ten minutes on every branch. `runs` are the stops of each, by their places in the list, and the line only says what they are if there's more than one. */
function line(id: string, color: string, stops: Stop[], runs: number[][], places: Place[]): LineFolder {
	const title = (stop: string) => stop.replace('made-', '').replace(/^./, (c) => c.toUpperCase());
	const patterns = runs.flatMap((run, n) => ([1, 0] as const).map((direction): Pattern => {
		const calls = direction ? run : run.toReversed(), first = stops[calls[0]!]![1];
		return { direction, stops: calls, minutes: calls.map((i) => Math.abs(stops[i]![1] - first)), starts: Array.from({ length: 120 }, (_, i) => 300 + i * 10 + n * 5) };
	}));
	return {
		line: { id, name: `${id} Line`, color, ends: [title(stops[0]![0]), title(stops.at(-1)![0])], timezone: 'America/New_York', stations: stops.map(([stop]) => ({ id: stop, name: title(stop), platforms: [`${stop}-${id}-0`, `${stop}-${id}-1`] })), minutes: stops.map(([, m]) => m), ...(runs.length > 1 && { runs: runs.map((run) => run.map((i) => stops[i]![0])) }) },
		timetable: { from: '2026-01-01', to: '2026-12-31', stations: stops.map(([stop]) => stop), days: { weekday: patterns, saturday: patterns, sunday: patterns }, dates: {} },
		places, stations: Object.fromEntries(stops.map(([stop]) => [stop, { note: 'Made up for a test.', facts: ['Nobody has ever been here.'], source: 'https://example.test/' }]))
	};
}

/** `forks` gives the other line a branch, which leaves from home and ends nearer than the rest of it does. */
export function madeUp({ forks = false } = {}): { world: World; art: Art } {
	const art = structuredClone(drawings), content = structuredClone(published.content), lines = structuredClone(published.lines), { rooms, enemies, things, tools, barriers, beyond } = content;
	const first = (all: object, fits: (id: string) => unknown = () => true) => Object.keys(all).find(fits)!;
	const copy = <T,>(all: Record<string, T>, of: string, more: Partial<T> = {}, id = MADE) => { all[id] = { ...structuredClone(all[of]!), ...more }; };
	const was = lines.get(published.home.line)!, stretch = was.places[0]!, kept = Object.values(content.keeps).find((k) => k.thing)!.thing!, dug = Object.values(tools).find((t) => t.from)!.thing!;

	// Something to fight with, to pick, to buy, to fight and to bring home.
	const weapon = first(content.weapons, (id) => !content.weapons[id]!.from), twist = first(content.twists), monster = first(enemies, (id) => !enemies[id]!.hidden && enemies[id]!.found.car && enemies[id]!.found.beyond && wears(art.enemies[id]!));
	copy(content.weapons, weapon, { name: 'Made weapon', price: { cents: 500 } });
	copy(art.weapons, weapon);
	copy(content.powers, first(content.powers, (id) => !content.powers[id]!.needs), { name: 'Made power' });
	copy(content.upgrades, first(content.upgrades, (id) => content.upgrades[id]!.weapon), { name: 'Made part', weapon: MADE }, PART);
	copy(enemies, monster);
	copy(art.enemies, monster);
	copy(content.twists, twist);
	copy(art.twists, twist);
	copy(things, kept);
	copy(art.things, kept);
	// The place below is made of rooms there are already, and one can have a spot for this. So it's like any that's in one: in nobody's way, with nothing on it.
	things[MADE] = { size: things[MADE]!.size };
	for (const note of ['sign', 'light', 'bright']) delete art.things[MADE]!.notes[note];
	delete art.things[MADE]!.frames.glint;
	content.keeps[MADE] = { name: 'the made thing', at: BELOW, thing: MADE };
	// Home has a room for each line. One that forks can't have one yet: up close, the map only shows one way.
	const [own, second] = homeRooms(content);
	rooms[own!]!.line = RIDDEN;
	if (!forks) rooms[second!]!.line = OTHER;
	/** Clear floor, whatever size the room is: about halfway from one door to the other. */
	const between = (r: Room) => Math.round((r.doors![0]! + r.doors![1]!) / 2);
	for (const r of Object.values(rooms)) if (r.kind === 'home') r.things.push({ thing: MADE, x: between(r), y: 150, has: MADE });
	// Another piece of home to put up, which brings something of its own.
	const chalk = first(things, (id) => Object.values(rooms).some((r) => r.builds?.some((b) => b.chalk?.thing === id)));
	copy(things, chalk, {}, PIECE); copy(art.things, chalk, {}, PIECE);
	for (const [i, r] of Object.values(rooms).filter((r) => r.builds).entries()) { const x = between(r) - 30, id = i ? `${PIECE}-${i + 1}` : PIECE; r.builds!.push({ id, name: 'Made piece', price: { cents: 100 }, x, y: 150, reach: 14, chalk: { thing: PIECE, x, y: 150, floor: [x - 20, 136, x + 20, 160] } }); r.things.push({ thing: PIECE, x, y: 158, up: id }); }

	// A tool, and what it gets her past: a door, something on the floor and something in the air.
	for (const id of ['made-tool', DEEPER]) { copy(things, dug, {}, id); copy(art.things, dug, {}, id); }
	tools[MADE] = { name: 'Made tool', text: 'Gets you by.', gives: {}, thing: 'made-tool', from: TOOL_AT };
	tools[DEEPER] = { name: 'Deeper tool', text: 'Gets you farther.', gives: {}, thing: DEEPER, from: BELOW };
	copy(barriers, first(barriers, (id) => barriers[id]!.door && barriers[id]!.needs.length), { needs: [MADE] });
	for (const [id, fills, needs] of [['made-gap', 'floor', DEEPER], ['made-smoke', 'air', MADE]] as const) {
		things[id] = { size: 30 };
		art.things[id] = { notes: { fills: [fills] }, frames: { whole: { notes: {}, rows: ['kKk.', 'KkkK', '.kKk'] } } };
		barriers[id] = { needs: [needs], says: 'Not without something', fills: { thing: id, reach: 60 } };
	}
	// A place below a station on each line, out of rooms there are already, each with a boss and a weapon to find of its own.
	const there = Object.values(beyond).find((place) => place.boss)!, { theme } = there.recipe!, found = first(content.weapons, (id) => content.weapons[id]!.from);
	for (const [id, water] of [[BELOW, 'made-smoke'], [ACROSS, 'made-gap']] as const) {
		const recipe = { ...there.recipe!, seed: id, water, locked: MADE }, boss = `boss-${id}`;
		copy(enemies, there.boss!, { hidden: false, name: 'Made Up' }, boss);
		copy(art.places[theme]!, there.boss!, {}, boss);
		copy(content.weapons, found, { name: 'Found weapon', from: id }, `arms-${id}`);
		for (const all of [art.weapons, art.things]) copy(all, found, {}, `arms-${id}`);
		beyond[id] = { ...there, recipe, boss, ...lay(recipe, rooms) };
	}

	// Past the way that takes a tool, where nothing stands on it.
	const lies = rooms[first(beyond[BELOW]!.rooms, (id) => rooms[id]!.fits === 'on' && rooms[id]!.lying?.length && !rooms[id]!.uses && beyond[ACROSS]!.rooms[id])]!, { x, y } = lies.lying![0]!;
	lies.uses = [{ does: 'tool', x, y, reach: 24 }];

	// A station that looks like nowhere else, and has a fight of its own in a wider room.
	const usual = first(rooms, (id) => rooms[id]!.kind === 'station' && !rooms[id]!.hidden && !rooms[id]!.at), landmark = first(art.rooms, (id) => (art.rooms[id]!.station as Layout | undefined)?.width === rooms[usual]!.width);
	const station = art.rooms[landmark]!.station as Layout, [bay] = station.bays, wider = art.places[landmark]![bay![0]!]!.rows[0]!.length;
	copy(rooms, usual, { at: ARENA, width: rooms[usual]!.width + wider }, 'made-arena');
	art.rooms[ARENA] = { ...art.rooms[landmark], station: { ...station, width: station.width + wider, bays: [...station.bays, bay!] } };
	art.places[ARENA] = art.places[landmark]!;

	// Two lines that meet at home. The one she rides has its cars drawn, and the other makes do with stand-ins.
	const place = (from: string, to: string, open: boolean): Place => ({ id: from, from, to, open, madeOf: stretch.madeOf, wears: stretch.wears, twists: { [MADE]: 0.3 } });
	// The trains at the station with a place below are due in the same minute both ways.
	lines.set(RIDDEN, line(RIDDEN, '#8A5A83', [[TOOL_AT, 0], [BELOW, 3], [HOME, 6], [ARENA, 9], [FAR, 16]], [[0, 1, 2, 3, 4]], [place(TOOL_AT, HOME, false), place(ARENA, FAR, true)]));
	const stops: Stop[] = [['made-dock', 0], [HOME, 4], [ACROSS, 9], ...(forks ? [[BRANCH, 7] as Stop] : [])];
	lines.set(OTHER, line(OTHER, '#1F7A78', stops, forks ? [[0, 1, 2], [0, 1, 3]] : [[0, 1, 2]], [place('made-dock', stops.at(-1)![0], false)]));
	// Every line says what the new monster wears, as it would for any other.
	for (const { places } of lines.values()) for (const p of places) if (p.wears?.[monster]) p.wears = { ...p.wears, [MADE]: p.wears[monster] };
	const fleet = content.fleets[was.line.id]!, car = carOf(was.line.id);
	content.fleets[RIDDEN] = fleet;
	content.fleets[OTHER] = { numbers: [['0001', '0040']], source: fleet.source, ordinary: fleet.ordinary, each: 0, special: {}, own: {} };
	for (const all of [art.places, art.rooms, art.trains, art.views, art.rides] as Record<string, unknown>[]) if (all[car]) all[carOf(RIDDEN)] = all[car];

	// The published lines are still on the map, though she doesn't ride any of them here.
	const drawn = structuredClone(published.drawn), stem: [number, number, string][] = [[120, 100, 'made-dock'], [120, 130, HOME]];
	drawn[RIDDEN] = { id: RIDDEN, colors: ['#8a5a83', '#5c3b57', '#3a2537'], runs: [{ route: RIDDEN, path: [[60, 130, TOOL_AT], [120, 130, HOME], [180, 130, FAR]] }] };
	drawn[OTHER] = {
		id: OTHER, colors: ['#1f7a78', '#145250', '#0d3534'],
		runs: [{ route: OTHER, stops: ['made-dock', HOME, ACROSS], path: [...stem, [120, 165, ACROSS]] }, ...(forks ? [{ route: `${OTHER}-2`, stops: ['made-dock', HOME, BRANCH], path: [...stem, [150, 165, BRANCH] as [number, number, string]] }] : [])]
	};
	const switchboards = structuredClone(published.switchboards);
	switchboards.growth[MADE] = Object.values(switchboards.growth).find((g) => g.does)!;
	switchboards.picks[MADE] = Object.values(switchboards.picks)[0]!;
	return { world: { home: { line: RIDDEN, station: HOME }, lines, content, drawn, notes: {}, switchboards }, art };
}

/** Every drawing half as big again, and every spot its notes point at moved to match. The rooms stay the size they are. */
export function bigger(art: Art): Art {
	type Round = (n: number) => number;
	const notes = (all: Notes, up: Round): Notes => Object.fromEntries(Object.entries(all).map(([name, v]) => [name, v.map((w) => (typeof w === 'number' ? up(w * 1.5) : w))]));
	const frames = (all: Record<string, Frame>, size: Round = Math.round, spot: Round = Math.round) => Object.fromEntries(Object.entries(all).map(([name, { rows, notes: n }]) => {
		const [across, down] = [rows[0]?.length ?? 0, rows.length].map((n) => Array.from({ length: size(n * 1.5) }, (_, i) => Math.min(n - 1, Math.floor(i / 1.5)))) as [number[], number[]];
		return [name, { notes: notes(n, spot), rows: down.map((y) => across.map((x) => rows[y]![x]).join('')) }];
	}));
	const folder = (all: Folder, size: Round = Math.round, spot: Round = Math.round): Folder => Object.fromEntries(Object.entries(all).map(([id, s]) => [id, { notes: notes(s.notes, spot), frames: frames(s.frames, size, spot) }]));
	const { people, weapons, tools, enemies, shells, twists, things, pages, map, notes: pinned } = art;
	return {
		...art, places: Object.fromEntries(Object.entries(art.places).map(([id, all]) => [id, frames(all)])), home: { ...art.home, sheet: frames(art.home.sheet) },
		// Whatever wears a shell is rounded up and the shell down, so it never ends up through the floor.
		enemies: folder(enemies, Math.ceil, Math.floor), shells: folder(shells, Math.floor, Math.ceil),
		people: folder(people), weapons: folder(weapons), tools: folder(tools), twists: folder(twists), things: folder(things), pages: folder(pages), map: folder(map), notes: folder(pinned)
	};
}
