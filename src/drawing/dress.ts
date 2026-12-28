import type { Art } from '../art/check.ts';
import { deal, settle } from '../art/places.ts';
import type { Hour } from '../art/views.ts';
import { carsOf } from '../rules/cars.ts';
import type { Run } from '../rules/state.ts';
import type { Dress, Where } from './rooms.ts';

/** How far the growth has got in each kind of train load. */
export const LOAD: Record<string, number> = { quiet: 0.2, busy: 0.6, packed: 1 };

/** Home is its station's platform with the lights on, and so is anywhere else she's lit. */
const atHome = (where: Where) => where.kind === 'home', lights = (where: Where) => atHome(where) || where.kind === 'stop';
/** What it's like outside a line's cars. In a tunnel it's always the same, so there's nothing to say. */
export const hourOf = (art: Art, line: string, open: boolean, sky = 'night'): Hour | null => (open ? art.views[carOf(line)]?.hours[sky] ?? null : null);
/** The folder with a line's cars. */
export const carOf = (line: string) => `${line.toLowerCase()}-car`;

/** Finds what a room is made of. A car is dealt out by its number, for the layout the rules gave it, and a station has a folder with its MBTA id. Without one, the stand-ins are used. */
export function dress(art: Art, where: Where, run: Run): Dress | null {
	const here = where.kind === 'car' ? carOf(run.line) : run.stations[run.at]!, kinds = art.rooms[here], room = kinds?.[where.kind] ?? (lights(where) ? kinds?.platform : undefined), sheet = art.places[here];
	// A layout is for one plan of a room. If the rules have another in mind, it doesn't fit.
	if (!room || !sheet || (!('kinds' in room) && room.width !== where.width)) return null;
	// The lights are always on at home, until she throws the switch. Then it's a platform like any other, and the people hide.
	if (run.at === run.home && !('kinds' in room) && (atHome(where) || where.kind === 'platform')) {
		const { sheet: theirs, camp } = art.home;
		return { sheet: { ...sheet, ...theirs }, shades: art.shades, layout: settle(room, camp, theirs, { lit: run.lit.filter((id) => id !== here).length, has: run.has, read: where.read, roam: run.fight!.roam, dark: !atHome(where) }), bright: atHome(where) };
	}
	const { train } = run, { calm } = run.fight!, name = train ? carsOf(train)[train.at]! : '';
	const layout = 'kinds' in room ? deal(room, name, run.fight!.room, calm ? 0 : LOAD[train?.load ?? ''] ?? 0.6, where.rider) : room;
	return { sheet, shades: art.shades, layout, bright: calm || lights(where) || (where.kind === 'platform' && run.lit.includes(here)) };
}
