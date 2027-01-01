import type { FightContent, Place, Use } from '../rules/content.ts';
import { homeRooms } from '../rules/home.ts';
import { ahead, lay, type Rails } from '../rules/track.ts';
import type { AlertKind } from '../trains/alerts.ts';
import type { ShiftKind } from '../trains/shift.ts';
import type { Load } from '../trains/types.ts';
import where from '../../content/home.json' with { type: 'json' };
import waiting from '../../content/tries.json' with { type: 'json' };
import { checkHome, checkLine, checkShared } from './check.ts';
import { checkBeyond } from './beyond.ts';
import { checkKeeps } from './checks/keeps.ts';
import { checkCars, checkPlaces } from './checks/lines.ts';
import { balanceOf, checkFight, fightContent } from './fight.ts';
import { checkMap, type DrawnLine, drawn, ground, type Note, notes, system } from './map.ts';
import { checkSwitchboard, type Switchboards, switchboards } from './switchboard.ts';
import type { Home, Line, LineFolder, StationFacts, Timetable, Try, Visit } from './types.ts';

// Every folder in content/lines is a line. Adding one adds it to the game: nothing here names any of them.
const files = import.meta.glob('/content/lines/*/*.json', { eager: true, import: 'default' });

/** Which platforms each way along a line has to itself, if it forks and the map says. */
function apartOn({ id, runs }: Line): Line['apart'] {
	const drawing = Object.values(drawn).find((l) => l.id === id), ways = runs?.map((run) => drawing?.runs.find(({ stops }) => stops?.join() === run.join())?.platforms ?? {}), at = new Set(ways?.flatMap((w) => Object.keys(w)));
	return at.size ? Object.fromEntries([...at].map((station) => [station, ways!.map((w) => w[station] ?? [])])) : undefined;
}
function readLines(): Map<string, LineFolder> {
	const folders = new Set(Object.keys(files).map((path) => path.slice(0, path.lastIndexOf('/'))));
	const lines = new Map<string, LineFolder>();
	for (const folder of [...folders].sort()) {
		const file = (name: string) => {
			const found = files[`${folder}/${name}.json`];
			if (!found) throw new Error(`${folder} has no ${name}.json`);
			return found;
		};
		const read = { line: file('line') as Line, timetable: file('timetable') as Timetable, places: file('places') as Place[], stations: file('stations') as Record<string, StationFacts>, switchboard: files[`${folder}/switchboard.json`] as string[] | undefined };
		if (lines.has(read.line.id)) throw new Error(`Two folders are both the ${read.line.id} line`);
		const apart = apartOn(read.line);
		lines.set(read.line.id, apart ? { ...read, line: { ...read.line, apart } } : read);
	}
	return lines;
}

export const lines = readLines();
export const home: Home = where;
/** Everything a game is made of, apart from the drawings. */
export interface World { home: Home; lines: Map<string, LineFolder>; content: FightContent; /** The lines on the map at home, and what's pinned to it. */ drawn: Record<string, DrawnLine>; notes: Record<string, Note>; /** What grows on a switchboard, and what there is to pick for one. */ switchboards: Switchboards; /** Rides to try on the ?test page, and places to. */ tries?: Try[]; visits?: Visit[] }
const toTry = waiting as (Try | Visit)[];
/** What's in content/, which is what people play. */
export const published: World = { home, lines, content: fightContent, drawn, notes, switchboards, tries: toTry.filter((t): t is Try => 'from' in t), visits: toTry.filter((t): t is Visit => 'at' in t) };
/** The lines she can ever ride: the one home's on, and any that home has a room for. Trips only start from home, so a line with nothing but a folder has to wait. */
export const ridden = ({ home, lines, content }: Pick<World, 'home' | 'lines' | 'content'>): Map<string, LineFolder> => { const rooms = homeRooms(content).map((id) => content.rooms[id]!.line); return new Map([...lines].filter(([id]) => id === home.line || rooms.includes(id))); };
export const rideable = ridden(published);
/** The map on the wall at home: every line there is, and the ones that are open to her. To begin with that's only home's. */
export const mapOf = ({ home, lines, drawn, notes }: World, open: readonly string[] = [home.line]) => system(drawn, new Map([...lines].filter(([id]) => open.includes(id))), notes, ground, lines);
export const map = mapOf(published);

/** Names the numbers the whole game is played with, for trip reports. The build writes the same name in numbers.json. */
export const numbersOf = (world: World): string => balanceOf(world.content, [...ridden(world).values()].flatMap((folder) => folder.places));

/** A line, as the rules want it. */
export const rails = ({ line: { stations, minutes, runs }, places }: LineFolder): Rails => ({ stations: stations.map((s) => s.id), minutes, ...(runs && { runs }), places });

/** Everything real trains can bring, which content/shifts.json has to cover. The compiler keeps these complete. */
const KINDS: Record<ShiftKind, true> = { rush: true, day: true, late: true, owl: true }, LOADS: Record<Load, true> = { quiet: true, busy: true, packed: true }, ALERTS: Record<AlertKind, true> = { dark: true, held: true, live: true };
export const REAL = { kinds: Object.keys(KINDS), loads: Object.keys(LOADS), alerts: Object.keys(ALERTS) };

/** Everything wrong with the content, as sentences. Empty when it is all sound. */
/** Whether something's to be had in one of the rooms off a station. */
const offers = (content: FightContent, at: string, does: Use['does']): boolean => Object.keys(content.beyond[at]?.rooms ?? {}).some((room) => content.rooms[room]!.uses?.some((u) => u.does === does));
export function contentProblems({ home, lines, content, drawn, notes, switchboards, tries = [], visits = [] }: World = published): string[] {
	const stations = [...lines.values()].flatMap((folder) => folder.line.stations.map((s) => s.id));
	return [
		...checkHome(home, lines),
		...checkShared(lines),
		...[...lines.values()].flatMap((folder) => [...checkLine(folder), ...checkPlaces(content, folder.line.name, folder.line.stations.map((s) => s.id), folder.places)]),
		...checkFight(content, REAL),
		...checkKeeps(content, stations),
		...checkCars(content, [...lines.keys()]),
		...checkBeyond(content, stations),
		...tries.filter(({ line, from, way, to }) => { const on = lines.get(line); return !on || !ahead(lay(rails(on)), from, way, to).length; }).map(({ name }) => `tries: "${name}" doesn't go anywhere.`),
		...tries.filter(({ load, tool }) => (load && !Object.hasOwn(content.shifts.loads, load)) || (tool && !Object.hasOwn(content.tools, tool))).map(({ name }) => `tries: "${name}" is on a train or with a tool there isn't.`),
		...visits.filter(({ at, as, line }) => !(line === undefined ? stations : lines.get(line)?.line.stations.map((s) => s.id) ?? []).includes(at) || (as === 'tool' && !(content.beyond[at]?.lights && offers(content, at, 'tool'))) || (as === 'swap' && !offers(content, at, 'swap')) || (as === 'boss' && !content.beyond[at]?.boss)).map(({ name }) => `tries: "${name}" isn't somewhere to go.`),
		...checkMap(drawn, ridden({ home, lines, content }), notes, ground, lines),
		...checkSwitchboard(switchboards, content.enemies, [...lines.values()].map(({ line, switchboard }) => ({ name: line.name, order: switchboard })))
	];
}
export { fightContent };
