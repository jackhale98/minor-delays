import type { Art } from '../art/check.ts';
import { deal, type Layout, settle } from '../art/places.ts';
import type { Run } from '../rules/state.ts';
import type { Dress, Where } from './rooms.ts';

/** How far the growth has got in each kind of train load. */
const LOAD: Record<string, number> = { quiet: 0.2, busy: 0.6, packed: 1 };

/** Home is its station's platform with the lights on, and so is anywhere else she's lit. */
const atHome = (where: Where) => where.kind === 'home', lights = (where: Where) => atHome(where) || where.kind === 'stop';
const carOf = (run: Run) => `${run.line.toLowerCase()}-car`;

/** Finds what a room is made of. A car is dealt out by its number, for the layout the rules gave it, and a station has a folder with its MBTA id. Without one, the stand-ins are used. */
export function dress(art: Art, where: Where, run: Run): Dress | null {
	const here = where.kind === 'car' ? carOf(run) : run.stations[run.at]!, kinds = art.rooms[here], room = kinds?.[where.kind] ?? (lights(where) ? kinds?.platform : undefined), sheet = art.places[here];
	if (!room || !sheet) return null;
	// The lights are always on at home, until she throws the switch. Then it's a platform like any other, and the people hide.
	if (run.at === run.home && !('kinds' in room) && (atHome(where) || where.kind === 'platform')) {
		const { sheet: theirs, camp } = art.home;
		return { sheet: { ...sheet, ...theirs }, shades: art.shades, layout: settle(room, camp, theirs, run.lit.filter((id) => id !== here).length, !atHome(where)), bright: atHome(where) };
	}
	const { train } = run, car = train?.cars.length ? train.cars[run.stops % train.cars.length]! : `${train?.trip}/${run.stops}`;
	return { sheet, shades: art.shades, layout: 'kinds' in room ? deal(room, car, run.fight!.room, LOAD[train?.load ?? ''] ?? 0.6) : room, bright: lights(where) || (where.kind === 'platform' && run.lit.includes(here)) };
}

/** The outside of the line's trains, with the doors shut and open. */
export function dressTrain(art: Art, run: Run): [Dress, Dress] | null {
	const rooms = art.rooms[carOf(run)], sheet = art.places[carOf(run)], shut = rooms?.outside as Layout | undefined, open = rooms?.['outside-open'] as Layout | undefined;
	return sheet && shut && open ? [{ sheet, shades: art.shades, layout: shut, bright: true }, { sheet, shades: art.shades, layout: open, bright: true }] : null;
}
