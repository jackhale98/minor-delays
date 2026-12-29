import type { Art } from '../art/check.ts';
import { note } from '../art/grids.ts';
import { calls, carOf, deal, type Layout, settle } from '../art/places.ts';
import type { Hour } from '../art/views.ts';
import { carsOf } from '../rules/cars.ts';
import type { Run } from '../rules/state.ts';
import { whole } from './arms.ts';
import { type Dress, tallest, type Where } from './rooms.ts';
import { ROOM } from './view.ts';

/** How far the growth has got in each kind of train load. */
export const LOAD: Record<string, number> = { quiet: 0.2, busy: 0.6, packed: 1 };

/** Home is its station's platform with the lights on, and so is anywhere else she's lit. */
const atHome = (where: Where) => where.kind === 'home', lights = (where: Where) => atHome(where) || where.kind === 'stop';
/** What it's like outside a line's cars. In a tunnel it's always the same, so there's nothing to say. */
export const hourOf = (art: Art, line: string, open: boolean, sky = 'night'): Hour | null => (open ? art.views[carOf(line)]?.hours[sky] ?? null : null);

/** A room beyond a station. Its theme's folder has a layout for each room, and the ways out go on top. */
function under(art: Art, { theme, ways = [], boss, bottom, lights }: Where, id: string): Dress | null {
	const room = art.rooms[theme!]?.[id], sheet = art.places[theme!];
	if (!room || !sheet || 'kinds' in room) return null;
	const side = (way: string) => (ways.some((w) => w.way === way) ? `gap-${way}` : `wall-${way}`);
	const out = ways.flatMap(({ way, x, y, clear }) => { const draw = way === 'back' ? 'doorway' : way === 'front' ? (clear ? 'steps' : 'steps-shut') : null; if (!draw) return []; const { rows } = sheet[draw]!; return [{ draw, x: x - rows[0]!.length / 2, y: way === 'back' ? y - rows.length : tallest(bottom) - rows.length }]; });
	const big = boss && sheet[boss.kind], looms = big && { draw: boss.kind, x: boss.x - note(big.notes, 'root', 0), y: boss.y - note(big.notes, 'root', 0, 1) };
	// Asleep on the wall, it's one drawing with its arms.
	const asleep = looms && boss.still ? { [boss.kind]: whole(big, looms, room.width, ROOM) } : null;
	return { sheet: { ...sheet, ...borrowed(art, calls(room)), ...asleep }, shades: art.shades, ...(looms && !asleep && { boss: looms }), bright: lights === 'on', layout: { ...room, also: [...out, ...(asleep ? [{ draw: boss!.kind, x: 0, y: 0 }] : []), ...(room.also ?? [])], past: { left: [side('left')], right: [side('right')] } } };
}
/** Drawings a room takes from another place's folder, which it calls by that place's name first. */
const borrowed = (art: Art, names: string[]) => Object.fromEntries(names.filter((n) => n.includes('/')).map((n) => { const [place, draw] = n.split('/') as [string, string]; return [n, art.places[place]![draw]!]; }));

/** Finds what a room is made of. A car is dealt out by its number, for the layout the rules gave it, and a station has a folder with its MBTA id. Without one, the stand-ins are used. */
export function dress(art: Art, where: Where, run: Run): Dress | null {
	if (where.kind === 'beyond') return under(art, where, run.fight!.room);
	const here = where.kind === 'car' ? carOf(run.at.line) : run.at.station, kinds = art.rooms[here], lived = run.at.station === run.home && (atHome(where) || where.kind === 'platform' || where.kind === 'station'), room = (lived && where.kind !== 'station' ? kinds?.home : undefined) ?? kinds?.[where.kind] ?? (lights(where) ? kinds?.platform : undefined), sheet = art.places[here];
	// A layout is for one plan of a room. If the rules have another in mind, it doesn't fit.
	if (!room || !sheet || (!('kinds' in room) && room.width !== where.width)) return null;
	// The lights are always on at home, until she throws the switch. Then the people hide. On the first night they aren't on yet.
	if (lived && !('kinds' in room)) {
		const { sheet: theirs, camp } = art.home, on = atHome(where), later = kinds?.home;
		const how = (layout: Layout, dark: boolean): Dress => {
			const all = settle(layout, camp, theirs, { lit: run.lit.filter((id) => id !== here).length, has: run.has, read: where.read, roam: run.fight!.roam, dark, built: run.built });
			return { sheet: { ...sheet, ...theirs }, shades: art.shades, layout: { ...all, stands: all.stands!.filter(({ draw }) => !dark || art.things[draw]!.notes.only?.[0] !== 'lit') }, bright: !!all.light!.bright };
		};
		return { ...how(room, !on), ...(where.kind === 'station' && later && !('kinds' in later) && { then: how(later, false) }) };
	}
	const { train } = run, { calm } = run.fight!, name = train ? carsOf(train)[train.at]! : '';
	const layout = 'kinds' in room ? deal(room, name, run.fight!.room, calm ? 0 : LOAD[train?.load ?? ''] ?? 0.6, where.rider) : room;
	return { sheet, shades: art.shades, layout, bright: calm || lights(where) || (where.kind === 'platform' && run.lit.includes(here)) };
}
