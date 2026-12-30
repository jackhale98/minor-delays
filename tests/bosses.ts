import { fightContent, home, lines, rails } from '../src/content/index.ts';
import { toEnd } from '../src/play/trial.ts';
import { openPassage, passagesOf, roomFor } from '../src/rules/home.ts';
import type { Shift } from '../src/rules/shift.ts';
import { f, run, start } from './rules.ts';

// Every boss in the game that has a tune, and how to get to it. It's asleep when she comes in.

export const LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
const { beyond, rooms, enemies } = fightContent;
export const tuned = (kind?: string): boolean => !!kind && !!enemies[kind]!.tune;
const FIRST = roomFor(fightContent, home.line), lineOf = (station: string) => Object.keys(LINES).find((l) => LINES[l]!.stations.includes(station))!;

/** On a station's platform, with its lights on. */
export function at(station: string, opened: string[] = []): Shift {
	const s = start(undefined, { lights: true, lines: LINES, line: home.line, home: home.station, lit: [home.station, station], tools: Object.keys(fightContent.tools), opened }, fightContent);
	s.run.at = { line: lineOf(station), station, platform: 'both' };
	if (s.run.lines[s.run.at.line] === undefined) throw new Error(`Nobody can get to ${station}`);
	s.run.been.push(station);
	return s;
}
/** Its name, and a shift that's just come in where it is. */
export const ways: [string, () => Shift][] = [
	...Object.entries(beyond).filter(([, b]) => tuned(b.boss)).map(([id, b]): [string, () => Shift] => [enemies[b.boss!]!.name!, () => { const s = at(id); toEnd(s); return s; }]),
	...passagesOf(fightContent, FIRST).flatMap((id) => Object.entries(rooms[id]!.leads!).filter(([, l]) => tuned(rooms[rooms[l.room]!.before ?? '']?.boss)).map(([way, l]): [string, () => Shift] => [enemies[rooms[rooms[l.room]!.before!]!.boss!]!.name!, () => {
		const s = at(home.station);
		openPassage({ content: s.content, run: s.run, fight: f(s) }, id);
		const { x, y } = Object.values(rooms[id]!.leads!).find((to) => to.room === FIRST)!;
		Object.assign(f(s).player, { x, y: y + 14 });
		run(s, 1, { x: 0, y: -1 });
		run(s, 0.1);
		Object.assign(f(s).player, { x: way === 'back' ? rooms[id]!.back! : way === 'left' ? 14 : f(s).width - 14, y: way === 'back' ? f(s).top + 12 : f(s).player.y });
		run(s, 1, way === 'back' ? { x: 0, y: -1 } : { x: way === 'left' ? -1 : 1, y: 0 });
		run(s, 0.1);
		return s;
	}]))
];
