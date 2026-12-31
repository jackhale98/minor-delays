import { fightContent, home, lines, rails } from '../content/index.ts';
import type { FightContent } from '../rules/content.ts';
import { build, ready } from '../rules/builds.ts';
import { roomFor } from '../rules/home.ts';
import { cargo, kept, pocket, type Purse } from '../rules/finds.ts';
import { Shift } from '../rules/shift.ts';
import { affords, armed, buy, shelf } from '../rules/shop.ts';
import { HOME } from './balance.ts';
import { Bot, play } from './bot.ts';

const folder = lines.get(home.line)!, { line } = folder, stations = line.stations.map((s) => s.id);
/** How far out each station is, in minutes. */
const far = (i: number) => Math.abs(line.minutes[i]! - line.minutes[HOME]!);

export interface Trip { to: string; lit: boolean; home: boolean; /** What came home, and what it went on: things from the shelves, and pieces of home. */ cents: number; tickets: string[]; bought: string[]; built: string[]; /** Whether there was anything she could have paid for when she got back. */ could: boolean }
export interface Career { trips: Trip[]; /** How many trips it took to light the line, to buy everything, and to have nothing left to spend fare cards or tickets on, or null if it didn't happen. */ lit: number | null; all: number | null; cards: number | null; tickets: number | null }
/** What she does with fare cards: gets stronger before she builds, builds before she gets stronger, or takes whatever's cheapest. */
export type Spends = 'stronger' | 'home' | 'both';

/**
 * Somebody's whole time on the line, from the night State's lit. Each trip goes to the nearest station that's still dark, and once there
 * are none, to the far end and back. She buys the cheapest thing she can as she goes, or builds it, going by what she `spends` on first,
 * and half of them take up a new weapon. She puts up whatever's free as soon as it's ready. If she `chooses`, she picks out of the next three trains by what they're carrying, and otherwise takes the first.
 */
export function career(seed: number, { most = 60, skill = 0.5, chooses = false, spends = 'both' as Spends, content = fightContent as FightContent } = {}): Career {
	const lit = [stations[HOME]!], order = stations.map((_, i) => i).filter((i) => i !== HOME).sort((a, b) => far(a) - far(b)), trips: Trip[] = [], count = shelf(content, []).length;
	let purse: Purse = { cents: 0, tickets: {} }, owns: string[] = [], weapon = Object.keys(content.weapons).find((id) => armed(content, owns, id))!, whole: number | null = null, all: number | null = null, built: string[] = [], cards: number | null = null, tickets: number | null = null;
	const left = () => shelf(content, []).filter((s) => !owns.includes(s.id));
	const means = () => ({ purse, read: lit.length - 1, tools: 0 }), rest = () => (content.rooms[roomFor(content, line.id)]!.builds ?? []).filter((b) => !built.includes(b.id)), paid = () => rest().filter((b) => b.price), goods = () => left().filter((s) => (!s.weapon || armed(content, owns, s.weapon)) && affords(content, purse, s.price));
	const next = () => rest().filter((b) => built.length >= (b.after ?? 0) && ready(content, built, means()).includes(b.id)), raised = (id: string) => ({ purse, built } = build(content, built, means(), id)!);
	while (trips.length < most && (whole === null || all === null)) {
		const target = order.find((i) => !lit.includes(stations[i]!)) ?? order.at(-1)!, id = seed * 1009 + trips.length;
		const due = [0, 1, 2].map((i) => `career-${id}-${i}`), wants = left().filter((s) => s.price.tickets).length * 2 >= left().length ? 'zone' : 'cents';
		const service = (chooses && due.find((s) => content.finds[cargo(content, s)]!.worth.do === wants)) || due[0]!;
		const shift = Shift.start(content, { seed: id, weapon, kind: 'day', lines: { [line.id]: rails(folder) }, line: line.id, home: stations[HOME]!, lit: [...lit], owns, built: [...built] });
		const went = play(shift, target, new Bot(id + 7, skill), 120, 'busy', false, true, undefined, service), found = kept(shift.run), got = pocket(content, { cents: 0, tickets: {} }, found), bought: string[] = [], had = built.length;
		purse = pocket(content, purse, found);
		lit.push(...shift.run.cleared);
		const could = goods().length > 0 || next().some((b) => b.price);
		for (;;) {
			const free = next().find((b) => !b.price);
			if (free) { raised(free.id); continue; }
			// Whoever builds first keeps her fare cards for it, and whoever gets stronger first keeps hers for that.
			const want = goods().find((s) => !s.price.cents || spends !== 'home' || !paid().length), piece = next().filter((b) => b.price && (spends !== 'stronger' || !left().some((s) => s.price.cents))).sort((a, b) => a.price!.cents! - b.price!.cents!)[0];
			if (piece && (!want?.price.cents || piece.price!.cents! <= want.price.cents)) { raised(piece.id); continue; }
			const deal = want && buy(content, { purse, owns }, want.id);
			if (!deal) break;
			({ purse, owns } = deal);
			bought.push(want.id);
			if (Object.hasOwn(content.weapons, want.id) && seed % 2) weapon = want.id;
		}
		trips.push({ to: line.stations[target]!.name, lit: went.won, home: went.home, cents: got.cents, tickets: Object.entries(got.tickets).flatMap(([zone, n]) => Array<string>(n).fill(zone)), bought, built: built.slice(had), could });
		if (lit.length === stations.length) whole ??= trips.length;
		if (!left().some((s) => s.price.cents) && !paid().length) cards ??= trips.length;
		if (!left().some((s) => s.price.tickets)) tickets ??= trips.length;
		if (owns.length === count && !rest().length) all ??= trips.length;
	}
	return { trips, lit: whole, all, cards, tickets };
}
