import type { Find, FightContent } from './content.ts';
import { between, random, settled } from './random.ts';
import type { Run } from './state.ts';

// What people left behind on the trains, which is what a trip earns. The growth itself is worth nothing, so there's nothing to farm.

/** Something found at a stop. `worth` is cents, or a place in its list of zones. */
export interface Found { find: string; worth: number }
/** Everything brought home and not yet spent. */
export interface Purse { cents: number; /** How many tickets for each zone, by its name. */ tickets: Record<string, number> }

const every = (content: FightContent, ok: (f: Find) => boolean = () => true) => Object.keys(content.finds).filter((id) => { const f = content.finds[id]!; return !f.hidden && ok(f); });
/** What's being carried, by the service a train runs. The same one carries the same thing for everyone, on the feed or the timetable. On foot it's whatever's lying in the tunnels. */
export const cargo = (content: FightContent, service: string | null): string => (service === null ? settled('', every(content, (f) => !!f.onFoot)) : settled(service, every(content).flatMap((id) => Array.from({ length: content.finds[id]!.trains ?? 1 }, (_, i) => `${id}/${i}`)))!.split('/')[0])!;
/** Whether something from a save is really a find. */
export function isFind(content: FightContent, f: unknown): f is Found {
	const { find, worth } = (f ?? {}) as Partial<Found>, w = typeof find === 'string' ? content.finds[find]?.worth : undefined;
	return !!w && Number.isSafeInteger(worth) && worth! >= 0 && (w.do !== 'zone' || worth! < w.zones.length);
}

/** Finds one of these at the stop you've just come to. There's more to find farther from home. */
export function look(content: FightContent, run: Run, find: string): Found {
	const { worth } = content.finds[find]!, far = run.out[run.at.station]!;
	if (worth.do === 'cents') return { find, worth: Math.round(between(run, worth.from, worth.to + far * worth.perMinute) / 5) * 5 };
	return { find, worth: Math.min(worth.zones.length - 1, Math.floor(far / worth.every) + (random(run) < worth.luck ? 1 : 0)) };
}

/** What she gets for clearing the growth out of a lit station this many minutes from home. It's the same for everyone, so it can be said beforehand. */
export function fixing({ finds, shifts: { fixing: { find, many, nearest } } }: FightContent, far: number): Found {
	const { worth } = finds[find]!;
	return { find, worth: worth.do === 'cents' ? Math.max(1, Math.round(many * ((worth.from + worth.to) / 2 + far * worth.perMinute) / nearest)) * nearest : 0 };
}

/** Everything there is to find at the end of a ride in one car, by how full it is, and `more` if there's a reason for it. In the tunnels there's one thing. */
export function leftIn(content: FightContent, service: string | null, load: string | null, more = 0): string[] {
	const best = cargo(content, service), { most = Infinity } = content.finds[best]!;
	return Array.from({ length: load === null ? 1 : content.shifts.loads[load]!.finds + more }, (_, i) => (i < most ? best : cargo(content, null)));
}

/** What's still in your pockets when a trip ends: all of it if you got home, and every other one if you went down or gave up, best first. */
export function kept(run: Pick<Run, 'found' | 'end'>): Found[] {
	if (run.end === 'home') return [...run.found];
	const best = run.found.toSorted((a, b) => b.worth - a.worth);
	return [...new Set(run.found.map((f) => f.find))].flatMap((find) => best.filter((f) => f.find === find).filter((_, i) => i % 2 === 0));
}
/** Tickets by zone, nearest first. An object would put 1A after 10. */
export function byZone(content: FightContent, tickets: Purse['tickets']): [zone: string, n: number][] {
	const zones = Object.values(content.finds).flatMap(({ worth }) => (worth.do === 'zone' ? worth.zones : [])), at = (zone: string) => { const i = zones.indexOf(zone); return i < 0 ? zones.length : i; };
	return Object.entries(tickets).sort(([a], [b]) => at(a) - at(b));
}
export function pocket(content: FightContent, purse: Purse, found: Found[]): Purse {
	const { tickets } = purse, all = { cents: purse.cents, tickets: { ...tickets } };
	for (const { find, worth } of found) {
		const w = content.finds[find]?.worth, zone = w?.do === 'zone' ? w.zones[worth] : undefined;
		if (w?.do === 'cents') all.cents += worth;
		else if (zone) all.tickets[zone] = (all.tickets[zone] ?? 0) + 1;
	}
	return all;
}
