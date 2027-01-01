import { fightContent } from '../content/index.ts';
import { type Rails, stopsFrom } from '../rules/track.ts';
import { boughtBy, powersBy, wonFor } from '../play/trial.ts';
import { homesOf } from '../rules/home.ts';
import type { FightContent } from '../rules/content.ts';
import favorites from './favorites.json' with { type: 'json' };
import later from './later.json' with { type: 'json' };

// What somebody has by the time they get somewhere. The balance bots are sent out with it, and the test page's "The usual" is the same.

/** How many stops from home, and how much of the way that is to the end of its line. It's all the way anywhere on a line in `later.json`: those open once she's been to the ends of the others, so by then she's bought everything in the shop. */
export interface Out { stops: number; far: number }
export const wayOut = (lines: Record<string, Pick<Rails, 'stations' | 'runs'>>, line: string, home: string, id: string, content: FightContent = fightContent): Out => { const all = stopsFrom(homesOf(content, home, wonFor(content, line, line)), lines), stops = all[id]!; return { stops, far: later.includes(line) ? 1 : stops / Math.max(...lines[line]!.stations.map((s) => all[s]!)) }; };
/** A room at home that something's holding is for somebody who's been halfway out. */
export const HELD_OUT: Out = { stops: 0, far: 0.5 };
/** What they'd have bought, and a power for every two stops on the way. */
export function kitFor({ stops, far }: Out, weapon: string, content: FightContent = fightContent): { bought: ReturnType<typeof boughtBy>; powers: Record<string, number> } {
	const some = Object.keys(content.powers).filter((id) => !content.powers[id]!.hidden && !content.powers[id]!.needs && !content.powers[id]!.riding && !content.weapons[weapon]!.without?.includes(id)), liked = favorites[weapon as keyof typeof favorites] ?? [], at = (id: string) => (liked.includes(id) ? liked.indexOf(id) : 99);
	return { bought: boughtBy(far), powers: Object.fromEntries(some.toSorted((a, b) => at(a) - at(b)).slice(0, powersBy(stops)).map((id) => [id, 1])) };
}
