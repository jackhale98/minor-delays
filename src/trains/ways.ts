import type { Direction, Line, Timetable } from '../content/types.ts';
import { scheduled } from './timetable.ts';

// The ways a line's trains go, by its stations' places in the list. One that doesn't fork has one way, which is the whole list, and
// anything that goes along a line should go along one of these: on a line that forks, the next in the list can be on another branch.

type Forks = Pick<Line, 'stations' | 'runs'>;
/** A stretch of track between two stations that are next to each other, the one nearer the start of the list first. */
export type Between = readonly [from: number, to: number];
interface Ways { runs: readonly (readonly number[])[]; stretches: readonly Between[]; along: readonly (readonly number[])[] }

const known = new WeakMap<Line['stations'], Ways>();
function read({ stations, runs }: Forks): Ways {
	const was = known.get(stations);
	if (was) return was;
	const all = runs?.map((run) => run.map((id) => stations.findIndex((s) => s.id === id))) ?? [stations.map((_, i) => i)], pairs = new Map<string, Between>(), name = (a: number, b: number) => `${a} ${b}`;
	for (const run of all) for (const [n, b] of run.entries()) if (n) pairs.set(name(run[n - 1]!, b), [run[n - 1]!, b]);
	// Each branch stays together, so the one that leads onto it goes with it and not with the others that start from the same station.
	const splits = (a: number) => [...pairs.values()].filter(([from]) => from === a).length > 1, place = ([a, b]: Between) => (splits(a) ? b - 0.5 : a);
	const stretches = [...pairs.values()].sort((one, other) => place(one) - place(other));
	const made = { runs: all, stretches, along: all.map((run) => run.slice(1).map((b, n) => stretches.findIndex(([from, to]) => from === run[n] && to === b))) };
	known.set(stations, made);
	return made;
}
/** The stations along each way its trains go. */
export const runsOf = (line: Forks): Ways['runs'] => read(line).runs;
/** Every stretch of a line, from the start of the list to the end, a branch at a time. */
export const stretchesOf = (line: Forks): Ways['stretches'] => read(line).stretches;
/** Which of those each way goes over, in order. */
export const alongOf = (line: Forks): Ways['along'] => read(line).along;

/** How many stops it is from one station to another, changing where the line forks if they're on different branches. */
export function stopsApart(line: Forks, one: number, other: number): number {
	const far = new Map([[one, 0]]);
	for (const at of far.keys()) { if (at === other) break; for (const [a, b] of stretchesOf(line)) for (const [from, to] of [[a, b], [b, a]] as const) if (from === at && !far.has(to)) far.set(to, far.get(at)! + 1); }
	return far.get(other) ?? Infinity;
}

/** The two ends of a stretch of a line, by its stations' ids. Where it takes in a fork, one end is a station on each branch, and it comes second. */
export function endsOf(line: Forks, stretch: readonly string[]): string[][] {
	const all = runsOf(line).map((run) => run.map((i) => line.stations[i]!.id).filter((id) => stretch.includes(id))), parts = all.filter((a, i) => a.length > 1 && !all.some((b, j) => i !== j && a.every((id) => b.includes(id)) && (b.length > a.length || j < i)));
	return parts.length ? [parts.map((p) => p[0]!), parts.map((p) => p.at(-1)!)].map((some) => [...new Set(some)]).sort((a, b) => a.length - b.length) : [];
}

/**
 * Which way a train goes, by the stations it calls at from the next one on. One that's past where the line forks could have come from
 * more than one. Then it's the one its platform says, which is `own`, or else what the timetable does: `planned` is when it was due at the
 * next. If neither does, it's the first.
 */
export function wayOf(line: Forks & Line, timetable: Timetable, direction: Direction, stops: readonly number[], planned: number | null, own?: number): number {
	const runs = runsOf(line), could = runs.flatMap((run, r) => (stops.every((i) => run.includes(i)) ? [r] : [])), next = stops[0]!, before = (r: number) => runs[r]![runs[r]!.indexOf(next) - (direction ? 1 : -1)], all = new Set(could.map(before));
	if (all.size > 1 && own !== undefined && could.includes(own)) return own;
	if (all.size > 1 && planned !== null) for (const r of could) { const from = before(r); if (from !== undefined && scheduled(line, timetable, from, planned - 30 * 6e4, planned).some((d) => d.direction === direction && Math.abs((d.stops.get(next) ?? 0) - planned) < 3e4)) return r; }
	return could[0] ?? 0;
}
