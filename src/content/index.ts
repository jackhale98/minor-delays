import { checkLine } from './check.ts';
import type { Line, LineFolder, StationFacts, Timetable } from './types.ts';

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
		const read = { line: file('line') as Line, timetable: file('timetable') as Timetable, stations: file('stations') as Record<string, StationFacts> };
		if (lines.has(read.line.id)) throw new Error(`Two folders are both the ${read.line.id} line`);
		lines.set(read.line.id, read);
	}
	return lines;
}

export const lines = readLines();

/** Everything wrong with the content, as sentences. Empty when it is all sound. */
export const contentProblems = (): string[] => [...lines.values()].flatMap(checkLine);
