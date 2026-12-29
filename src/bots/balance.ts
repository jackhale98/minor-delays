import { fightContent, home, lines, rails } from '../content/index.ts';
import type { FightContent } from '../rules/content.ts';
import { Shift } from '../rules/shift.ts';
import { type Sale, shelf } from '../rules/shop.ts';
import { Bot, play, type Result } from './bot.ts';

const folder = lines.get(home.line)!, stations = folder.line.stations.map((s) => s.id);
export const HOME = stations.indexOf(home.station), LAST = stations.length - 1;

/**
 * What to send a bot out with: nothing, everything, half (the cheaper half of what the money buys and of what the tickets do) or a list
 * of ids. Only what counts with that weapon in hand.
 */
export function owned(content: FightContent, what: string, weapon: string): string[] {
	const all = shelf(content, []).filter((s) => (s.weapon ? s.weapon === weapon : s.price.tickets)), half = (some: Sale[]) => some.slice(0, Math.ceil(some.length / 2));
	if (what === 'nothing') return [];
	if (what === 'everything') return all.map((s) => s.id);
	if (what === 'half') return [...half(all.filter((s) => s.weapon)), ...half(all.filter((s) => !s.weapon))].map((s) => s.id);
	return what.split(',').map((id) => { if (!Object.hasOwn(content.upgrades, id)) throw new Error(`There's no content/upgrades/${id}.json`); return id; });
}

export interface Tally { weapon: string; kind: string; to: string; stops: number; /** Out of 100: how many light the station, and how many then get home. */ lit: number; home: number; health: number; minutes: number; stuck: number; /** What takes the most health. */ worst: string }
/** How the bot does with a weapon, going from home to light one station and back, over some number of shifts. */
export function tally(weapon: string, target: number, shifts: number, { kind = 'day', load = 'busy', bought = 'nothing', content = fightContent as FightContent, places = folder.places } = {}): Tally {
	const owns = owned(content, bought, weapon), results: Result[] = Array.from({ length: shifts }, (_, i) => {
		const seed = 1000 * target + i;
		return play(Shift.start(content, { seed, weapon, kind, lines: { [folder.line.id]: { ...rails(folder), places } }, line: folder.line.id, home: stations[HOME]!, lit: [stations[HOME]!], owns }), target, new Bot(seed + 7), 120, load, kind === 'owl', true);
	});
	const hurtBy: Record<string, number> = {};
	for (const r of results) for (const [by, n] of Object.entries(r.hurtBy)) hurtBy[by] = (hurtBy[by] ?? 0) + n;
	const mean = (of: (r: Result) => number) => results.reduce((sum, r) => sum + of(r), 0) / shifts;
	return { weapon, kind, to: folder.line.stations[target]!.name, stops: Math.abs(target - HOME), lit: Math.round(100 * mean((r) => +r.won)), home: Math.round(100 * mean((r) => +r.home)), health: +mean((r) => r.health).toFixed(1), minutes: +mean((r) => r.seconds / 60).toFixed(1), stuck: results.filter((r) => r.stuck).length, worst: Object.entries(hurtBy).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' };
}
