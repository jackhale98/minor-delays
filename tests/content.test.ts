import { expect, test } from 'vitest';
import { checkLine } from '../src/content/check.ts';
import { contentProblems, lines } from '../src/content/index.ts';
import type { LineFolder } from '../src/content/types.ts';

test('all the content is sound', () => {
	expect(lines.size).toBeGreaterThan(0);
	expect(contentProblems()).toEqual([]);
});

const broken = (change: (folder: LineFolder) => void) => { const folder = structuredClone([...lines.values()][0]!); change(folder); return checkLine(folder).join('\n'); };

test.each<[string, (f: LineFolder) => void, RegExp]>([
	['a station with no page', (f) => { delete f.stations[f.line.stations[2]!.id]; }, /has no page/],
	['a fact with no source', (f) => { f.stations[f.line.stations[2]!.id]!.source = ''; }, /no source/],
	['a page with no facts', (f) => { f.stations[f.line.stations[2]!.id]!.facts = []; }, /no facts/],
	['a page for somewhere else', (f) => { f.stations['place-nowhere'] = f.stations[f.line.stations[2]!.id]!; }, /isn't on the line/],
	['a station listed twice', (f) => { f.line.stations.push(f.line.stations[0]!); }, /listed twice/],
	['a platform in two places', (f) => { f.line.stations[1]!.platforms.push(f.line.stations[0]!.platforms[0]!); }, /belongs to both/],
	['a holiday that runs as nothing', (f) => { f.timetable.dates['2027-02-15'] = 'moonday'; }, /isn't in the timetable/],
	['a train to a station that isn\'t there', (f) => { f.timetable.days.weekday[0]!.stops[0] = 99; }, /isn't in the list/],
	['a day with no trains', (f) => { f.timetable.days.sunday = []; }, /no sunday trains/]
])('the check catches %s', (_, change, expected) => expect(broken(change)).toMatch(expected));
