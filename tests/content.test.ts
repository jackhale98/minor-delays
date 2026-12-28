import { expect, test } from 'vitest';
import { tally } from '../src/bots/balance.ts';
import { checkHome, checkLine } from '../src/content/check.ts';
import { contentProblems, home, lines } from '../src/content/index.ts';
import type { LineFolder } from '../src/content/types.ts';

test('all the content is sound', () => {
	expect(lines.size).toBeGreaterThan(0);
	expect(contentProblems()).toEqual([]);
});

test('home has to be a station on a line there is', () => {
	expect(checkHome({ line: 'Blue', station: 'place-sstat' }, lines).join()).toContain("isn't on the Blue Line");
	expect(checkHome({ line: 'Mauve', station: 'place-state' }, lines).join()).toContain('Mauve');
});
test('the bot sets off from home', () => {
	const at = lines.get(home.line)!.line.stations.findIndex((s) => s.id === home.station);
	expect(tally('rivet-gun', at + 1, 1).stops).toBe(1);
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
	['a day that\'s missing', (f) => { delete (f.timetable.days as Record<string, unknown>).sunday; }, /nothing for sunday/],
	['a timetable with no trains', (f) => { f.timetable.days.weekday = f.timetable.days.saturday = f.timetable.days.sunday = []; }, /no trains at all/],
	['a timetable for other stations', (f) => { f.timetable.stations.splice(3, 1); }, /different list of stations/],
	['a line listed the wrong way round', (f) => { for (const p of f.timetable.days.weekday) p.direction = p.direction ? 0 : 1; }, /against the order/]
])('the check catches %s', (_, change, expected) => expect(broken(change)).toMatch(expected));

test('a line can have a day with no trains, as some ferries do', () => expect(broken((f) => { f.timetable.days.saturday = []; })).toBe(''));
