import type { Place } from './content.ts';
import type { Here, Platform, Position, Run, Track } from './state.ts';

// Where she is on the railway, which way it goes from there, and how far that is from home. It's all by id. A station can be on several
// lines and a line can fork, so nothing here counts along a list to find what's next.

/** A line, as its files have it. Every station here is an MBTA id. */
export interface Rails {
	/** Its stations in order, and how many minutes along the line each one is by train. */
	stations: string[]; minutes: number[];
	/** The stations along each way its trains go, if it forks. Without this they all go along the whole list. */
	runs?: string[][];
	/** The platforms at a station, if there's more than one for both ways. */
	platforms?: Record<string, Platform[]>;
	/** The places along it. */
	places: Place[];
}

/** What a station's rooms are made of: whatever its stretch of the line is, but for what's different there. And what the growth there has on. */
export function placeAt(places: readonly Place[], stations: readonly string[], i: number): Here {
	const p = places.find((q) => stations.indexOf(q.from) <= i && i <= stations.indexOf(q.to));
	if (!p) throw new Error(`No place covers ${stations[i]}`);
	return { open: p.open, madeOf: { ...p.madeOf, ...p.but?.[stations[i]!] }, wears: { ...places[0]!.wears, ...p.wears }, twists: p.twists ?? {}, does: p.does ?? [] };
}
/** A line, ready to go along. A station that says nothing about its platforms has one, and trains both ways leave from it. */
export function lay({ stations, minutes, runs = [stations], platforms = {}, places }: Rails): Track {
	const each = <T,>(of: (id: string, i: number) => T): Record<string, T> => Object.fromEntries(stations.map((id, i) => [id, of(id, i)]));
	return { stations: [...stations], minutes: [...minutes], runs: runs.map((r) => [...r]), platforms: each((id) => platforms[id]?.map((p) => ({ ...p, ways: [...p.ways] })) ?? [{ id: 'both', ways: [0, 1] }]), places: each((_, i) => placeAt(places, stations, i)) };
}

/** The line she's on. */
export const trackOf = (run: Run): Track => run.lines[run.at.line]!;
/** The platform she's on. */
export const platformOf = (run: Run): Platform => trackOf(run).platforms[run.at.station]!.find((p) => p.id === run.at.platform)!;
/** On the platform where trains going this way leave from, which is the one they come in at too. If there's none, it's the only one there is. */
export function stand(lines: Record<string, Track>, line: string, station: string, way: 0 | 1 = 1): Position {
	const all = lines[line]!.platforms[station]!;
	return { line, station, platform: (all.find((p) => p.ways.includes(way)) ?? all[0]!).id };
}
/** The stations after this one, going this way, to the end of the line or only as far as `to`. If the line forks first and there's no `to`, it's along the branch that's listed first. There are none if `to` isn't this way. */
export function ahead({ runs }: Track, station: string, way: 0 | 1, to?: string): string[] {
	for (const run of runs) {
		const from = run.indexOf(station), end = to === undefined ? (way ? run.length - 1 : 0) : run.indexOf(to);
		if (from >= 0 && end >= 0 && (way ? end > from : end < from)) return way ? run.slice(from + 1, end + 1) : run.slice(end, from).reverse();
	}
	return [];
}

/** The ways on from a station, each by the last station along it. There's one, unless the line forks right there: then there's one for each station that could be next. At the end of the line there are none. */
export function onward({ runs }: Track, station: string, way: 0 | 1): string[] {
	const ends = new Map<string, string>();
	for (const run of runs) { const next = run[run.indexOf(station) + (way ? 1 : -1)]; if (run.includes(station) && next !== undefined && !ends.has(next)) ends.set(next, way ? run.at(-1)! : run[0]!); }
	return [...ends.values()];
}

/** Whether it's buses and not trains between two stations that are next to each other. They have to be in the same stretch: where one ends and another begins, trains run. */
export const bused = (buses: Run['buses'], one: string, other: string): boolean => buses.some((stretch) => !stretch.length || (stretch.includes(one) && stretch.includes(other)));
/** The stations ahead that she can get to without changing between a train and a bus. Trains turn back where the buses start, and buses go no farther than they have to. */
export const rideable = (run: Run, station: string, way: 0 | 1, to?: string, bus = false): string[] => reach(trackOf(run), run.buses, station, way, to, bus);
/** The same on any line, with the buses there are on it. */
export function reach(track: Track, buses: Run['buses'], station: string, way: 0 | 1, to?: string, bus = false): string[] {
	const all = ahead(track, station, way, to), end = all.findIndex((id, i) => bused(buses, all[i - 1] ?? station, id) !== bus);
	return end < 0 ? all : all.slice(0, end);
}

/** How many stops every station is from the nearest of these, over all the lines, changing wherever two of them meet. */
export function stopsFrom(homes: readonly string[], lines: Record<string, Pick<Rails, 'stations' | 'runs'>>): Record<string, number> {
	const out = new Map(homes.map((id) => [id, 0])), runs = Object.values(lines).flatMap(({ stations, runs = [stations] }) => runs);
	for (const [at, far] of out) for (const run of runs) { const i = run.indexOf(at); if (i >= 0) for (const id of [run[i - 1], run[i + 1]]) if (id !== undefined && !out.has(id)) out.set(id, far + 1); }
	return Object.fromEntries(out);
}
/** The way to go along a line from one station to another and the stations on it, or null if that takes a change where the line forks. */
export function between(track: Track, from: string, to: string): { way: 0 | 1; stops: string[] } | null {
	for (const way of [1, 0] as const) { const stops = ahead(track, from, way, to); if (stops.length) return { way, stops }; }
	return null;
}
/** Where she'd get on a line, coming from home: there, if it's on it, and otherwise at the nearest of her other platforms, or where she'd change for it. */
export const joins = (run: Pick<Run, 'lines' | 'out' | 'home'>, line: string): string => run.lines[line]!.stations.includes(run.home) ? run.home : run.lines[line]!.stations.reduce((best, id) => (run.out[id]! < run.out[best]! ? id : best));

/**
 * How many minutes every station is by train from the nearest of these, by the quickest way over all the lines. Changing lines takes `change` more, and
 * crossing to the other platform nothing, so both sides of a station are as hard. It goes by the lines' own minutes and never by today's
 * trains, so a station stays as hard as it is.
 */
export function minutesFrom(homes: readonly string[], lines: Record<string, Pick<Rails, 'stations' | 'minutes' | 'runs'>>, change: number): Record<string, number> {
	const far = new Map<string, number>(), next: { line: string; station: string }[] = [], name = (line: string, station: string) => `${line} ${station}`;
	// Two ways that come to the same can differ by a hair, and then the first one stands.
	const reach = (line: string, station: string, minutes: number) => { if (minutes < (far.get(name(line, station)) ?? Infinity) - 1e-9) { far.set(name(line, station), minutes); next.push({ line, station }); } };
	for (const home of homes) for (const [id, { stations }] of Object.entries(lines)) if (stations.includes(home)) reach(id, home, 0);
	for (const { line, station } of next) {
		const from = far.get(name(line, station))!, { stations, minutes, runs = [stations] } = lines[line]!, at = (id: string) => minutes[stations.indexOf(id)]!;
		for (const run of runs) if (run.includes(station)) for (const id of run) reach(line, id, from + Math.abs(at(id) - at(station)));
		for (const [id, other] of Object.entries(lines)) if (id !== line && other.stations.includes(station)) reach(id, station, from + change);
	}
	const out: Record<string, number> = {};
	for (const [line, { stations }] of Object.entries(lines)) for (const id of stations) out[id] = Math.min(out[id] ?? Infinity, far.get(name(line, id)) ?? Infinity);
	return out;
}
