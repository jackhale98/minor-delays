import type { Home, Line, LineFolder, Timetable } from './types.ts';

const DAYS = ['weekday', 'saturday', 'sunday'] as const;

/** What is wrong with content/home.json. */
export function checkHome({ line, station }: Home, all: Map<string, LineFolder>): string[] {
	const on = all.get(line);
	if (!on) return [`Home: there's no line called "${line}".`];
	return on.line.stations.some((s) => s.id === station) ? [] : [`Home: "${station}" isn't on the ${on.line.name}.`];
}

/** What is wrong with a line's folder, in sentences someone adding content can act on. */
export function checkLine({ line, timetable, stations }: LineFolder): string[] {
	const problems: string[] = [];
	const say = (text: string) => problems.push(`${line.name}: ${text}`);

	if (!/^#[0-9A-F]{6}$/i.test(line.color)) say(`the color "${line.color}" should look like #003DA5.`);
	if (line.ends.length !== 2 || line.ends.some((end) => !end)) say('it needs a destination for each direction.');

	if (line.minutes?.length !== line.stations.length || line.minutes.some((m, i) => (i ? !(m > line.minutes[i - 1]!) : m !== 0))) say('"minutes" needs a number for each station, starting from 0 and going up.');

	const ids = new Set<string>(), platforms = new Map<string, string>();
	for (const station of line.stations) {
		if (ids.has(station.id)) say(`${station.name} is listed twice.`);
		ids.add(station.id);
		if (!station.platforms.length) say(`${station.name} has no platforms, so live trains can't be matched to it.`);
		for (const platform of station.platforms) {
			if (platforms.has(platform)) say(`platform ${platform} belongs to both ${platforms.get(platform)} and ${station.name}.`);
			platforms.set(platform, station.name);
		}
		const page = stations[station.id];
		if (!page) { say(`${station.name} has no page in stations.json.`); continue; }
		if (!page.note.trim()) say(`${station.name}'s page has no note.`);
		if (!page.facts.length) say(`${station.name}'s page has no facts.`);
		if (page.facts.some((fact) => !/[.!?]$/.test(fact.trim()))) say(`${station.name}'s facts should each be a full sentence.`);
		if (!/^https:\/\/\S+$/.test(page.source)) say(`${station.name}'s facts have no source.`);
	}
	for (const id of Object.keys(stations)) if (!ids.has(id)) say(`stations.json has a page for ${id}, which isn't on the line.`);

	return [...problems, ...checkTimetable(line, timetable)];
}

/** Where two folders disagree about a station they share. Each line has its own copy, so one can be changed and the other forgotten. */
export function checkShared(all: Map<string, LineFolder>): string[] {
	const problems: string[] = [], first = new Map<string, LineFolder>();
	for (const folder of all.values()) for (const station of folder.line.stations) {
		const other = first.get(station.id);
		if (!other) { first.set(station.id, folder); continue; }
		const twin = other.line.stations.find((s) => s.id === station.id)!, differ = (what: string) => problems.push(`${twin.name}: the ${other.line.name} and the ${folder.line.name} have different ${what} for it.`);
		if (station.name !== twin.name) differ('names');
		// Each folder has only the platforms for its own kind of train, so a subway line and a trolley line may have none in common.
		if (station.platforms.some((p) => twin.platforms.includes(p)) && [...station.platforms].sort().join() !== [...twin.platforms].sort().join()) differ('platforms');
		const page = ({ stations }: LineFolder) => { const { opened, note, facts, source } = stations[station.id] ?? {}; return JSON.stringify([opened, note, facts, source]); };
		if (page(folder) !== page(other)) differ('pages');
	}
	return problems;
}

/** What is wrong with a timetable. A phone runs this on each one it downloads, too, before trusting it. */
export function checkTimetable(line: Line, timetable: Timetable): string[] {
	const problems: string[] = [];
	const say = (text: string) => problems.push(`${line.name}: ${text}`);
	if (!timetable?.days || !timetable.dates || !Array.isArray(timetable.stations)) return [`${line.name}: that isn't a timetable.`];
	if (timetable.stations.join() !== line.stations.map((s) => s.id).join()) say("the timetable is for a different list of stations.");
	// A day with no trains is fine: some ferries don't run at the weekend. A day that's missing isn't.
	for (const day of DAYS) if (!Array.isArray(timetable.days[day])) say(`the timetable has nothing for ${day}.`);
	if (!DAYS.some((day) => timetable.days[day]?.length)) say('the timetable has no trains at all.');
	for (const [date, day] of Object.entries(timetable.dates)) if (!timetable.days[day]) say(`${date} runs as "${day}", which isn't in the timetable.`);
	for (const [day, patterns] of Object.entries(timetable.days)) {
		for (const [n, p] of (Array.isArray(patterns) ? patterns : []).entries()) {
			const where = `${day} pattern ${n + 1}`;
			if (p.stops.length < 2 || p.stops.length !== p.minutes.length) say(`${where} needs a time for each of its stops.`);
			if (p.stops.some((stop) => !line.stations[stop])) say(`${where} calls at a station that isn't in the list.`);
			if (p.stops.some((stop, i) => i > 0 && (p.direction ? stop <= p.stops[i - 1]! : stop >= p.stops[i - 1]!))) say(`${where} runs against the order of the station list.`);
			if (p.minutes.some((m, i) => i > 0 && m < p.minutes[i - 1]!)) say(`${where} goes back in time between stops.`);
			if (!p.starts.length || p.starts.some((s, i) => i > 0 && s < p.starts[i - 1]!)) say(`${where} needs its starting times in order.`);
		}
	}
	return problems;
}
