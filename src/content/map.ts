import wall from '../../content/map/ground.json' with { type: 'json' };
import { folder } from './fight.ts';
import { amount, color, each, expected, type Fields, fields, flag, list, maybe, more, oneOf, word } from './shape.ts';
import type { LineFolder, Station } from './types.ts';

/** A corner of a line, in the map's own pixels. One with a station's id is where that station goes. */
export type Bend = [number, number] | [number, number, string];
/** Where a name goes from its stop, up close. */
export type Side = 'below' | 'below right' | 'above right';

/** One way a line's trains go. A branch is a run of its own, and shares its stations with the others where they share a track. */
export interface DrawnRun {
	/** The MBTA's id for the route, as its feed has it. */
	route: string;
	/** Its stations, so that 1 runs toward the end, as on every line. A line with a folder can leave them out, since that has them. */
	stops?: string[];
	/** The ones along its path that aren't given a place are spaced evenly between those that are. */
	path: Bend[];
	/** Where each branch has platforms of its own at a station they share, the ones that are this run's. */
	platforms?: Record<string, string[]>;
}
/** A line on the map, whether or not you can ride it yet. */
export interface DrawnLine {
	/** The same as its folder's in content/lines, if it has one. */
	id: string;
	/** Where the wall is lit, where it's dark, and darker still. */
	colors: string[];
	/** A pale stripe along the middle, to tell it from another line of the same color. */
	stripe?: boolean;
	runs: DrawnRun[];
	/** Its stations, until it has a folder that says what they are. */
	stations?: Record<string, Omit<Station, 'id'>>;
	/** How it's laid out up close. Without this it's level all the way, and slides sideways if it's too long for the screen. */
	close?: {
		/** The stop where it leaves the level and starts to climb, one step for each stop. */
		climbs?: string;
		/** There's water below the line from this stop on. */
		shore?: string;
		names?: Record<string, { at?: Side; /** The name on two lines. */ lines?: string[] }>;
	};
}
/** The wall the lines are drawn on. */
export interface Ground {
	/** How much room the lines and names take up, and the middle of that. */
	size: number[]; middle: number[];
	sea: number[][];
	river: { wide: number; path: number[][] };
}
/** A drawing taped up by a stop, for something you can do there. Its picture is in art/notes, with the same name. */
export interface Note { station: string; /** What the card says about it. */ text: string }

/** A run with everything filled in. `open` is its line's folder, if you can ride it. */
export interface Run { line: DrawnLine; open: LineFolder | null; route: string; stations: Station[]; path: Bend[] }
/** Everything on the map. */
export interface System { ground: Ground; runs: Run[]; /** Every station's name. */ names: Map<string, string>; notes: Map<string, Note> }

export const ground: Ground = wall;
export const drawn = folder<DrawnLine>(import.meta.glob('/content/map/lines/*.json', { eager: true, import: 'default' }));
export const notes = folder<Note>(import.meta.glob('/content/map/notes/*.json', { eager: true, import: 'default' }));

/** Puts the map together. `lines` are the folders of the ones you can ride, which go on top. `folders` are all there are, and they know what their stations are called whether you can ride them or not. */
export function system(from: Record<string, DrawnLine>, lines: Map<string, LineFolder>, pinned: Record<string, Note> = {}, on = ground, folders = lines): System {
	const runs = Object.values(from).flatMap((line) => line.runs.map((run): Run => {
		const open = lines.get(line.id) ?? null, known = new Map((open ?? folders.get(line.id))?.line.stations.map((s) => [s.id, s]));
		// Until you can ride it, what's written with its drawing comes first.
		for (const [id, station] of Object.entries(line.stations ?? {})) if (!open || !known.has(id)) known.set(id, { id, ...station });
		const stations = (run.stops ?? [...known.keys()]).map((id) => ({ ...(known.get(id) ?? { id, name: id, platforms: [] }), ...(run.platforms?.[id] && { platforms: run.platforms[id] }) }));
		return { line, open, route: run.route, stations, path: run.path };
	}));
	const all = [...runs.filter((r) => !r.open), ...runs.filter((r) => r.open)];
	return { ground: on, runs: all, names: new Map(all.flatMap((r) => r.stations.map((s) => [s.id, s.name] as const))), notes: new Map(Object.entries(pinned)) };
}

const point = expected('two numbers, across and down', (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n)));
const bend = expected('two numbers, across and down, and maybe a station', (v) => Array.isArray(v) && (v.length === 2 || (v.length === 3 && typeof v[2] === 'string')) && v.slice(0, 2).every((n) => Number.isFinite(n)));
const LINE: Fields<DrawnLine> = {
	id: word, colors: list(color, 1), stripe: maybe(flag),
	runs: list(fields<DrawnRun>({ route: word, stops: maybe(list(word, 1)), path: list(bend, 1), platforms: maybe(each(list(word, 1))) }), 1),
	stations: maybe(each(fields<Omit<Station, 'id'>>({ name: word, platforms: list(word, 1) }))),
	close: maybe(fields<NonNullable<DrawnLine['close']>>({ climbs: maybe(word), shore: maybe(word), names: maybe(each(fields<{ at?: Side; lines?: string[] }>({ at: maybe(oneOf('below', 'below right', 'above right')), lines: maybe(list(word, 1)) }))) }))
};
const GROUND: Fields<Ground> = { size: list(more, 2), middle: list(amount, 2), sea: list(point, 3), river: fields<Ground['river']>({ wide: more, path: list(point, 2) }) };
/** Any more than this many drawings at once and the names are hard to find. */
const NOTES = 2;

/** Everything wrong with the map, as sentences. `lines` are the ones you can ride, and `folders` all there are. */
export function checkMap(from: Record<string, DrawnLine>, lines: Map<string, LineFolder>, pinned: Record<string, Note>, on: Ground, folders = lines): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	fields(GROUND)(on, 'content/map/ground', say);
	for (const [file, line] of Object.entries(from)) fields(LINE)(line, `content/map/lines/${file}`, say);
	// The rest would trip over a file that's the wrong shape.
	if (problems.length) return problems;

	for (const { line } of lines.values()) if (!Object.values(from).some((d) => d.id === line.id)) say(`The map: the ${line.name} needs a file in content/map/lines, so it can be drawn.`);
	const all = system(from, lines, pinned, on, folders), places = new Map<string, [number, number]>(), ids = new Set<string>();
	for (const [file, line] of Object.entries(from)) {
		const where = `content/map/lines/${file}`, open = lines.get(line.id), runs = all.runs.filter((r) => r.line === line), on = new Set(runs.flatMap((r) => r.stations.map((s) => s.id)));
		if (ids.has(line.id)) say(`${where}: another file is the ${line.id} line too.`);
		ids.add(line.id);
		if (line.colors.length !== 3) say(`${where}: it needs three colors.`);
		// Up close there's one run at a time, so between them they have to have every way its trains go, with every stop.
		if (open) {
			const ways = (open.line.runs ?? [open.line.stations.map((s) => s.id)]).map((way) => way.join()), its = runs.map((r) => r.stations.map((s) => s.id).join());
			if (!open.line.runs ? its[0] !== ways[0] : ways.some((way) => !its.includes(way)) || its.some((way) => !ways.includes(way))) say(`${where}: its ${open.line.runs ? 'runs need' : 'first run needs'} the same stations as the ${open.line.name}'s folder, in the same order.`);
		}
		for (const id of [line.close?.climbs, line.close?.shore, ...Object.keys(line.close?.names ?? {})]) if (id && !on.has(id)) say(`${where}: "${id}" isn't on the line.`);
		for (const { route, stations, path } of runs) {
			const stops = stations.map((s) => s.id), given = path.flatMap((b) => b[2] ?? []);
			// Two lines can stop at a station, and it's only called one thing.
			for (const s of stations) if (all.names.get(s.id) !== s.name) say(`${where}: "${s.name}" is ${all.names.get(s.id)} on another line.`);
			for (const s of stations) if (!s.platforms.length) say(`${where}: ${s.name} needs its name and platforms in "stations".`);
			if (new Set(stops).size < stops.length) say(`${where}: ${route} calls at a station twice.`);
			if (path[0]?.[2] !== stops[0] || path.at(-1)?.[2] !== stops.at(-1)) say(`${where}: ${route}'s path should start at its first station and end at its last.`);
			if (given.some((id, i) => stops.indexOf(id) <= (i ? stops.indexOf(given[i - 1]!) : -1))) say(`${where}: ${route}'s path has a station that isn't on it, or is out of order.`);
			for (const [x, y, id] of path) {
				if (!id) continue;
				const other = places.get(id) ?? [x, y];
				if (Math.hypot(other[0] - x, other[1] - y) > 10) say(`The map: the lines at ${all.names.get(id)} don't meet.`);
				places.set(id, other);
			}
		}
	}
	for (const r of all.runs) for (const { id, name } of r.stations) if (!r.path.some((b) => b[2] === id) && all.runs.some((o) => o.line !== r.line && o.stations.some((s) => s.id === id))) say(`The map: ${name} is on two lines, so ${r.route}'s path has to say where it is.`);

	for (const [id, note] of Object.entries(pinned)) {
		const where = `content/map/notes/${id}`;
		fields<Note>({ station: word, text: word })(note, where, say);
		if (!all.runs.some((r) => r.open && r.stations.some((s) => s.id === note.station))) say(`${where}: "${note.station}" isn't a station on a line you can ride.`);
	}
	for (const { line } of lines.values()) if (Object.values(pinned).filter((n) => line.stations.some((s) => s.id === n.station)).length > NOTES) say(`The map: the ${line.name} has more than ${NOTES} notes, which is too many to read past.`);
	return problems;
}
