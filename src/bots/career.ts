import { fightContent, home, lines, rails } from '../content/index.ts';
import type { FightContent } from '../rules/content.ts';
import { cargo, kept, pocket, type Purse } from '../rules/finds.ts';
import { Shift } from '../rules/shift.ts';
import { affords, armed, buy, shelf } from '../rules/shop.ts';
import { HOME } from './balance.ts';
import { Bot, play } from './bot.ts';

const folder = lines.get(home.line)!, { line } = folder, stations = line.stations.map((s) => s.id);
/** How far out each station is, in minutes. */
const far = (i: number) => Math.abs(line.minutes[i]! - line.minutes[HOME]!);

export interface Trip { to: string; lit: boolean; home: boolean; /** What came home, and what it went on. */ cents: number; tickets: string[]; bought: string[] }
export interface Career { trips: Trip[]; /** How many trips it took to light the line, and to buy everything, or null if it didn't happen. */ lit: number | null; all: number | null }

/**
 * Somebody's whole time on the line, from the night State's lit. Each trip goes to the nearest station that's still dark, and once there
 * are none, to the far end and back. She buys the cheapest thing she can as she goes, and half of them take up a new weapon. If she
 * `chooses`, she picks out of the next three trains by what they're carrying, and otherwise takes the first.
 */
export function career(seed: number, { most = 60, skill = 0.5, chooses = false, content = fightContent as FightContent } = {}): Career {
	const lit = [stations[HOME]!], order = stations.map((_, i) => i).filter((i) => i !== HOME).sort((a, b) => far(a) - far(b)), trips: Trip[] = [], count = shelf(content, []).length;
	let purse: Purse = { cents: 0, tickets: {} }, owns: string[] = [], weapon = Object.keys(content.weapons).find((id) => armed(content, owns, id))!, whole: number | null = null, all: number | null = null;
	const left = () => shelf(content, []).filter((s) => !owns.includes(s.id));
	while (trips.length < most && (whole === null || all === null)) {
		const target = order.find((i) => !lit.includes(stations[i]!)) ?? order.at(-1)!, id = seed * 1009 + trips.length;
		const due = [0, 1, 2].map((i) => `career-${id}-${i}`), wants = left().filter((s) => s.price.tickets).length * 2 >= left().length ? 'zone' : 'cents';
		const service = (chooses && due.find((s) => content.finds[cargo(content, s)]!.worth.do === wants)) || due[0]!;
		const shift = Shift.start(content, { seed: id, weapon, kind: 'day', lines: { [line.id]: rails(folder) }, line: line.id, home: stations[HOME]!, lit: [...lit], owns });
		const went = play(shift, target, new Bot(id + 7, skill), 120, 'busy', false, true, undefined, service), found = kept(shift.run), got = pocket(content, { cents: 0, tickets: {} }, found), bought: string[] = [];
		purse = pocket(content, purse, found);
		lit.push(...shift.run.cleared);
		for (;;) {
			const next = left().find((s) => (!s.weapon || armed(content, owns, s.weapon)) && affords(content, purse, s.price)), deal = next && buy(content, { purse, owns }, next.id);
			if (!deal) break;
			({ purse, owns } = deal);
			bought.push(next!.id);
			if (Object.hasOwn(content.weapons, next!.id) && seed % 2) weapon = next!.id;
		}
		trips.push({ to: line.stations[target]!.name, lit: went.won, home: went.home, cents: got.cents, tickets: Object.entries(got.tickets).flatMap(([zone, n]) => Array<string>(n).fill(zone)), bought });
		if (lit.length === stations.length) whole ??= trips.length;
		if (owns.length === count) all ??= trips.length;
	}
	return { trips, lit: whole, all };
}
