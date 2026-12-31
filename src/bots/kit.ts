import { fightContent } from '../content/index.ts';
import { boughtBy, powersBy } from '../play/trial.ts';
import type { FightContent } from '../rules/content.ts';
import favorites from './favorites.json' with { type: 'json' };

// What somebody has by the time they get somewhere. The balance bots are sent out with it, and the test page's "The usual" is the same.

/** How many stops from home, and how much of the way that is to the end of its line. */
export interface Out { stops: number; far: number }
export const wayOut = (stations: readonly string[], home: string, id: string): Out => { const at = stations.indexOf(home), stops = Math.abs(stations.indexOf(id) - at); return { stops, far: stops / Math.max(at, stations.length - 1 - at) }; };
/** A room at home that something's holding is for somebody who's been halfway out. */
export const HELD_OUT: Out = { stops: 0, far: 0.5 };
/** What they'd have bought, and a power for every two stops on the way. */
export function kitFor({ stops, far }: Out, weapon: string, content: FightContent = fightContent): { bought: ReturnType<typeof boughtBy>; powers: Record<string, number> } {
	const some = Object.keys(content.powers).filter((id) => !content.powers[id]!.hidden && !content.powers[id]!.needs && !content.powers[id]!.riding && !content.weapons[weapon]!.without?.includes(id)), liked = favorites[weapon as keyof typeof favorites] ?? [], at = (id: string) => (liked.includes(id) ? liked.indexOf(id) : 99);
	return { bought: boughtBy(far), powers: Object.fromEntries(some.toSorted((a, b) => at(a) - at(b)).slice(0, powersBy(stops)).map((id) => [id, 1])) };
}
