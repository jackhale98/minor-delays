import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { HOME } from '../src/bots/balance.ts';
import { checkHome, checkLine, checkShared } from '../src/content/check.ts';
import { contentProblems, home, lines } from '../src/content/index.ts';
import type { LineFolder } from '../src/content/types.ts';
import { along } from '../src/trains/timetable.ts';
import { runsOf } from '../src/trains/ways.ts';

test('how far along the line each station is matches the real timetable, short trips and all', () => {
	for (const { line, timetable } of lines.values()) along(timetable.days.weekday, line.stations.length, runsOf(line)).forEach((m, i) => expect(Math.abs(m - line.minutes[i]!), `${line.name}: ${line.stations[i]!.name}`).toBeLessThan(2));
	// Two trips out take 2 and 4 minutes, and one that turns back halfway takes 3.
	expect(along([{ direction: 1, stops: [0, 1, 2], minutes: [0, 2, 6], starts: [1] }, { direction: 0, stops: [2, 1, 0], minutes: [0, 6, 10], starts: [1] }, { direction: 1, stops: [0, 1], minutes: [0, 3], starts: [1] }], 3)).toEqual([0, 3, 8]);
	expect(() => along([{ direction: 1, stops: [0, 1], minutes: [0, 3], starts: [1] }], 3)).toThrow('between stations 1 and 2');
	// Two branches that meet at 2, one of them longer. Each is only ever timed by its own trains, and both are as far from the end they share.
	expect(along([{ direction: 1, stops: [0, 2, 3], minutes: [0, 5, 7], starts: [1] }, { direction: 1, stops: [1, 2, 3], minutes: [0, 2, 4], starts: [1] }], 4, [[1, 2, 3], [0, 2, 3]])).toEqual([-3, 0, 2, 4].map((m) => m + 3));
});
test('all the content is sound', () => {
	expect(lines.size).toBeGreaterThan(0);
	expect(contentProblems()).toEqual([]);
});

test('CLAUDE.md only names folders and files there are', () => {
	const named = [...readFileSync('CLAUDE.md', 'utf8').matchAll(/`((?:art|content|docs|feel-test|play|public|src|tests)\/[\w./-]*)`/g)].map((m) => m[1]!);
	expect(named.length).toBeGreaterThan(10);
	expect(named.filter((path) => !existsSync(path))).toEqual([]);
});

test('home has to be a station on a line there is', () => {
	expect(checkHome({ line: 'Blue', station: 'place-sstat' }, lines).join()).toContain("isn't on the Blue Line");
	expect(checkHome({ line: 'Mauve', station: 'place-state' }, lines).join()).toContain('Mauve');
});
test('the bot sets off from home', () => {
	expect(lines.get(home.line)!.line.stations[HOME]!.id).toBe(home.station);
});
const broken = (change: (folder: LineFolder) => void) => { const folder = structuredClone([...lines.values()][0]!); change(folder); return checkLine(folder).join('\n'); };

test.each<[string, (f: LineFolder) => void, RegExp]>([
	['a station with no minutes', (f) => { f.line.minutes.pop(); }, /"minutes" needs a number for each station/],
	['minutes that go down', (f) => { f.line.minutes[3] = 0.5; }, /starting from 0 and going up/],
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

/** Two lines that share a station, with something changed in the second one's folder. */
const shared = (change: (folder: LineFolder, id: string) => void) => {
	const one = structuredClone([...lines.values()][0]!), two = structuredClone(one), { id } = one.line.stations[2]!;
	Object.assign(two.line, { id: 'Mauve', name: 'Mauve Line', stations: two.line.stations.filter((s) => s.id === id) });
	change(two, id);
	return checkShared(new Map([one, two].map((f) => [f.line.id, f])));
};
test('a station on two lines is the same in both folders', () => expect(shared((f) => { f.line.stations[0]!.platforms.reverse(); })).toEqual([]));
test('a trolley line has platforms of its own at a station it shares with a subway', () => expect(shared((f) => { f.line.stations[0]!.platforms = ['99998', '99999']; })).toEqual([]));
test.each<[string, (f: LineFolder, id: string) => void, RegExp]>([
	['another name', (f) => { f.line.stations[0]!.name = 'Elsewhere'; }, /and the Mauve Line have different names/],
	['a platform missing', (f) => { f.line.stations[0]!.platforms.pop(); }, /different platforms/],
	['a platform of its own', (f) => { f.line.stations[0]!.platforms.push('99999'); }, /different platforms/],
	['another note', (f, id) => { f.stations[id]!.note += ' Or so they say.'; }, /different pages/],
	['a fact changed', (f, id) => { f.stations[id]!.facts[0] = 'It never opened.'; }, /different pages/],
	['another source', (f, id) => { f.stations[id]!.source += '#History'; }, /different pages/],
	['no page', (f, id) => { delete f.stations[id]; }, /different pages/]
])('a station on two lines is caught with %s in one of them', (_, change, expected) => {
	const problems = shared(change);
	expect(problems).toHaveLength(1);
	expect(problems[0]).toMatch(expected);
});
