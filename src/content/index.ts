import type { Place } from '../rules/content.ts';
import type { AlertKind } from '../trains/alerts.ts';
import type { ShiftKind } from '../trains/shift.ts';
import type { Load } from '../trains/types.ts';
import where from '../../content/home.json' with { type: 'json' };
import { checkHome, checkLine, checkShared } from './check.ts';
import { checkBeyond } from './beyond.ts';
import { checkCars, checkFight, checkKeeps, checkPlaces, fightContent } from './fight.ts';
import { checkMap, drawn, ground, notes, system } from './map.ts';
import type { Home, Line, LineFolder, StationFacts, Timetable } from './types.ts';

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
		const read = { line: file('line') as Line, timetable: file('timetable') as Timetable, places: file('places') as Place[], stations: file('stations') as Record<string, StationFacts> };
		if (lines.has(read.line.id)) throw new Error(`Two folders are both the ${read.line.id} line`);
		lines.set(read.line.id, read);
	}
	return lines;
}

export const lines = readLines();
export const home: Home = where;
/** The lines you can ride, which are the ones the map opens. Trips only start from home, so a line with nothing but a folder has to wait. */
export const ridden = (all: Map<string, LineFolder>): Map<string, LineFolder> => new Map([...all].filter(([id]) => id === home.line));
export const rideable = ridden(lines);
/** The map on the wall at home: every line there is, and the ones you can ride. */
export const map = system(drawn, rideable, notes);

/** Everything real trains can bring, which content/shifts.json has to cover. The compiler keeps these complete. */
const KINDS: Record<ShiftKind, true> = { rush: true, day: true, late: true, owl: true }, LOADS: Record<Load, true> = { quiet: true, busy: true, packed: true }, ALERTS: Record<AlertKind, true> = { dark: true, held: true, live: true };
export const REAL = { kinds: Object.keys(KINDS), loads: Object.keys(LOADS), alerts: Object.keys(ALERTS) };

/** Everything wrong with the content, as sentences. Empty when it is all sound. */
export const contentProblems = (): string[] => [
	...checkHome(home, lines),
	...checkShared(lines),
	...[...lines.values()].flatMap((folder) => [...checkLine(folder), ...checkPlaces(fightContent, folder.line.name, folder.line.stations.map((s) => s.id), folder.places)]),
	...checkFight(fightContent, REAL),
	...checkKeeps(fightContent, [...lines.values()].flatMap((folder) => folder.line.stations.map((s) => s.id))),
	...checkCars(fightContent, [...lines.keys()]),
	...checkBeyond(fightContent, [...lines.values()].flatMap((folder) => folder.line.stations.map((s) => s.id))),
	...checkMap(drawn, rideable, notes, ground)
];
export { fightContent };
