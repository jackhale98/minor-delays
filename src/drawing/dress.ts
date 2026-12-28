import type { Art } from '../art/check.ts';
import { deal } from '../art/places.ts';
import type { Run } from '../rules/state.ts';
import type { Dress, Where } from './rooms.ts';

/** How far the growth has got in each kind of train load. */
const LOAD: Record<string, number> = { quiet: 0.2, busy: 0.6, packed: 1 };

/** Finds what a room is made of. A car is dealt out by its number, for the layout the rules gave it, and a station has a folder with its MBTA id. Without one, the stand-ins are used. */
export function dress(art: Art, where: Where, run: Run): Dress | null {
	const here = where.kind === 'car' ? `${run.line.toLowerCase()}-car` : run.stations[run.at]!, room = art.rooms[here]?.[where.kind], sheet = art.places[here];
	if (!room || !sheet) return null;
	const { train } = run, car = train?.cars.length ? train.cars[run.stops % train.cars.length]! : `${train?.trip}/${run.stops}`;
	return { sheet, shades: art.shades, layout: 'kinds' in room ? deal(room, car, run.fight!.room, LOAD[train?.load ?? ''] ?? 0.6) : room, bright: where.kind === 'home' || (where.kind === 'platform' && run.lit.includes(here)) };
}
