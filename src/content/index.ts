import type { FightContent, Place } from '../rules/content.ts';
import type { Rails } from '../rules/track.ts';
import type { AlertKind } from '../trains/alerts.ts';
import type { ShiftKind } from '../trains/shift.ts';
import type { Load } from '../trains/types.ts';
import where from '../../content/home.json' with { type: 'json' };
import waiting from '../../content/tries.json' with { type: 'json' };
import { checkHome, checkLine, checkShared } from './check.ts';
import { checkBeyond } from './beyond.ts';
import { balanceOf, checkCars, checkFight, checkKeeps, checkPlaces, fightContent } from './fight.ts';
import { checkMap, type DrawnLine, drawn, ground, type Note, notes, system } from './map.ts';
import { checkSwitchboard, type Switchboards, switchboards } from './switchboard.ts';
import type { Home, Line, LineFolder, StationFacts, Timetable, Try, Visit } from './types.ts';

// Every folder in content/lines is a line. Adding one adds it to the game: nothing here names any of them.
const files = import.meta.glob('/content/lines/*/*.json', { eager: true, import: 'default' });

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
		lines.set(read.line.id, read);
	}
	return lines;
}

export const lines = readLines();
export const home: Home = where;
/** Everything a game is made of, apart from the drawings. */
export interface World { home: Home; lines: Map<string, LineFolder>; content: FightContent; /** The lines on the map at home, and what's pinned to it. */ drawn: Record<string, DrawnLine>; notes: Record<string, Note>; /** What grows on a switchboard, and what there is to pick for one. */ switchboards: Switchboards; /** Rides to try on the ?test page, and places to. */ tries?: Try[]; visits?: Visit[] }
const toTry = waiting as (Try | Visit)[];
/** What's in content/, which is what people play. */
export const published: World = { home, lines, content: fightContent, drawn, notes, switchboards, tries: toTry.filter((t): t is Try => 'line' in t), visits: toTry.filter((t): t is Visit => 'at' in t) };
/** The lines you can ride, which are the ones the map opens. Trips only start from home, so a line with nothing but a folder has to wait. */
export const ridden = (all: Map<string, LineFolder>, from = home): Map<string, LineFolder> => new Map([...all].filter(([id]) => id === from.line));
export const rideable = ridden(lines);
/** The map on the wall at home: every line there is, and the ones you can ride. */
export const mapOf = ({ home, lines, drawn, notes }: World) => system(drawn, ridden(lines, home), notes, ground, lines);
export const map = mapOf(published);

/** Names the numbers the whole game is played with, for trip reports. The build writes the same name in numbers.json. */
export const numbersOf = ({ home, lines, content }: World): string => balanceOf(content, [...ridden(lines, home).values()].flatMap((folder) => folder.places));

/** A line, as the rules want it. */
export const rails = ({ line: { stations, minutes, runs }, places }: LineFolder): Rails => ({ stations: stations.map((s) => s.id), minutes, ...(runs && { runs }), places });

/** Everything real trains can bring, which content/shifts.json has to cover. The compiler keeps these complete. */
const KINDS: Record<ShiftKind, true> = { rush: true, day: true, late: true, owl: true }, LOADS: Record<Load, true> = { quiet: true, busy: true, packed: true }, ALERTS: Record<AlertKind, true> = { dark: true, held: true, live: true };
export const REAL = { kinds: Object.keys(KINDS), loads: Object.keys(LOADS), alerts: Object.keys(ALERTS) };

/** Everything wrong with the content, as sentences. Empty when it is all sound. */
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
		...tries.filter(({ line, from, way }) => { const all = lines.get(line)?.line.stations.map((s) => s.id) ?? []; return !all[all.indexOf(from) + (way ? 1 : -1)] || !all.includes(from); }).map(({ name }) => `tries: "${name}" doesn't go anywhere.`),
		...visits.filter(({ at, as }) => !lines.get(home.line)!.line.stations.some((s) => s.id === at) || (as === 'tool' && !(content.beyond[at]?.lights && content.rooms[content.beyond[at].in]!.uses?.some((u) => u.does === 'tool')))).map(({ name }) => `tries: "${name}" isn't somewhere to go.`),
		...checkMap(drawn, ridden(lines, home), notes, ground, lines),
		...checkSwitchboard(switchboards, content.enemies, [...lines.values()].map(({ line, switchboard }) => ({ name: line.name, order: switchboard })))
	];
}
export { fightContent };
