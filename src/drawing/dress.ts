import type { Art } from '../art/check.ts';
import { type Frame, note } from '../art/grids.ts';
import { calls, carOf, deal, furnish, type Layout, openOf, plainOf, type Rooms, settle, type Settled } from '../art/places.ts';
import type { Hour, Windows } from '../art/views.ts';
import { carsOf } from '../rules/cars.ts';
import { upNow } from '../rules/builds.ts';
import type { Run } from '../rules/state.ts';
import { whole } from './arms.ts';
import { type Dress, tallest, type Where } from './rooms.ts';
import { BUS } from './street.ts';
import { ROOM } from './view.ts';

/** How far the growth has got in each kind of train load. */
export const LOAD: Record<string, number> = { quiet: 0.2, busy: 0.6, packed: 1 };

/** Home is its station's platform with the lights on, and so is anywhere else she's lit. */
const atHome = (where: Where) => where.kind === 'home', lights = (where: Where) => atHome(where) || where.kind === 'stop';
/** What it's like outside a line's cars. In a tunnel it's always the same, so there's nothing to say. */
export const hourOf = (art: Art, line: string, open: boolean, sky = 'night'): Hour | null => (open ? art.views[carOf(line)]?.hours[sky] ?? null : null);

/** What can be seen from a room beyond a station: its place's own sky, at this hour. */
export const skyOver = (art: Art, theme: string, id: string): Windows | undefined => { const room = art.rooms[theme]?.[id]; return room && !('kinds' in room) && room.sky ? art.views[theme] : undefined; };

/** A boss's drawing in its theme's folder, with its roots where the room has them. */
function rooted(sheet: Record<string, Frame>, boss: Where['boss']): Dress['boss'] {
	const big = boss && sheet[boss.kind];
	return big && { draw: boss.kind, x: boss.x - note(big.notes, 'root', 0), y: boss.y - note(big.notes, 'root', 0, 1) };
}
/** A room beyond a station. Its theme's folder has a layout for each room, and the ways out go on top. */
function under(art: Art, { theme, ways = [], boss, behind, bottom, lights, turned, end }: Where, id: string): Dress | null {
	const room = art.rooms[theme!]?.[id], sheet = art.places[theme!], hour = behind?.hour;
	if (!room || !sheet || 'kinds' in room) return null;
	const its = (name: string) => room.ends?.[name] ?? name, side = (way: string) => its(ways.some((w) => w.way === way) ? `gap-${way}` : `wall-${way}`);
	const out = ways.flatMap(({ way, x, y, clear }) => { const name = way === 'back' ? 'doorway' : way === 'front' ? (clear ? 'steps' : 'steps-shut') : null; const draw = name && its(name); if (!draw) return []; const { rows } = sheet[draw]!; return [{ draw, x: x - rows[0]!.length / 2, y: way === 'back' ? y - rows.length : tallest(bottom) - rows.length }]; });
	const looms = rooted(sheet, boss);
	// Asleep on the wall, it's one drawing with its arms.
	const asleep = looms && boss!.still ? { [boss!.kind]: whole(sheet[boss!.kind]!, looms, room.width, ROOM) } : null, air = room.sky === 'open' ? hour : null;
	const now = turned ? 'after' : 'before', all = room.also ?? [], ends = (!!end || lights === 'off') && all.some(({ only }) => only === 'nests' || only === 'cleared');
	const made = (then: 'nests' | 'cleared'): Dress => ({ bright: (!!lights && then === 'cleared') || !!air?.day, ...(!air && hour?.sun && { sun: hour.sun }), sheet: { ...sheet, ...borrowed(art, calls(room)), ...asleep }, shades: art.shades, ...(looms && !asleep && { boss: looms }), layout: { ...room, ...(air && { light: { ...room.light, dusk: air.lit } }), also: [...all.filter(({ only }) => !only || only === now || only === then), ...out, ...(asleep ? [{ draw: boss!.kind, x: 0, y: 0 }] : [])], past: { left: [side('left')], right: [side('right')].filter(Boolean) } } });
	return { ...made(lights === 'on' ? 'cleared' : 'nests'), ...(ends && { then: made('cleared') }) };
}
/** How far along home is, for whatever's drawn there. */
const settled = (run: Run, read: number | undefined): Settled => ({ lit: run.lit.filter((id) => id !== run.home).length, has: run.has, read, roam: run.fight!.roam, built: upNow(run) });
/** A room at home with drawings of its own, in the folder its file names, or a passage to one. What people bring to the first room isn't for these. */
function other(art: Art, { kind, theme, then, boss, read }: Where, run: Run): Dress | null {
	const rooms = art.rooms[theme!], sheet = art.places[theme!];
	const id = run.fight!.room, how = (name: string | undefined, on: boolean): Dress | null => {
		const all = name === undefined ? undefined : rooms?.[name], room = all && !('kinds' in all) ? furnish(all, settled(run, read)) : all;
		return !room || !sheet || 'kinds' in room ? null : { sheet: { ...sheet, ...borrowed(art, calls(room)) }, shades: art.shades, layout: on ? { ...room, light: { ...room.light, on } } : room, bright: on && !!room.light?.bright };
	};
	const now = how(id, kind !== 'station'), later = kind === 'station' ? how(then, true) : null, looms = boss && !boss.still && sheet ? rooted(sheet, boss) : undefined;
	return now && { ...now, ...(looms && { boss: looms }), ...(later && { then: later }) };
}
/** Drawings a room takes from another place's folder, which it calls by that place's name first. */
export const borrowed = (art: Art, names: string[]) => Object.fromEntries(names.filter((n) => n.includes('/')).map((n) => { const [place, draw] = n.split('/') as [string, string]; return [n, art.places[place]![draw]!]; }));

/** A line's own plain platform: one for its stations in a tunnel, and one for those in the open. */
export function plain({ rooms, places }: Art, line: string, open: boolean): { kinds: Rooms; sheet: Record<string, Frame> } | null {
	const id = (open ? openOf : plainOf)(line), kinds = rooms[id], sheet = places[id];
	return kinds && sheet ? { kinds, sheet } : null;
}

/** Finds what a room is made of. A car is dealt out by its number, for the layout the rules gave it, and a station has a folder with its MBTA id. That can have a layout for one of its rooms, by the room's name. Without one that fits, it's its line's plain platform, which can have a layout for each station, and if there's none of those, the stand-ins are used. */
export function dress(art: Art, where: Where, run: Run): Dress | null {
	if (where.kind === 'beyond') return under(art, where, run.fight!.room);
	if (where.theme) return other(art, where, run);
	const here = where.kind === 'car' ? carOf(run.at.line) : where.kind === 'bus' ? BUS : run.at.station, lived = run.at.station === run.home && (atHome(where) || where.kind === 'platform' || where.kind === 'station');
	const from = (kinds: Rooms | undefined, sheet: Record<string, Frame> | undefined) => {
		const room = (lived && where.kind !== 'station' ? kinds?.home : undefined) ?? (run.fight!.kind === where.kind ? kinds?.[run.fight!.room] : undefined) ?? kinds?.[run.at.station] ?? kinds?.[where.kind] ?? (lights(where) ? kinds?.platform : undefined);
		// A layout is for one plan of a room. If the rules have another in mind, it doesn't fit.
		return kinds && room && sheet && ('kinds' in room || room.width === where.width) ? { kinds, room, sheet } : null;
	};
	const line = here === run.at.station ? plain(art, run.at.line, where.open) : null, found = from(art.rooms[here], art.places[here]) ?? from(line?.kinds, line?.sheet);
	if (!found) return null;
	const { kinds, room, sheet } = found;
	// The lights are always on at home, until she throws the switch. Then the people hide. On the first night they aren't on yet.
	if (lived && !('kinds' in room)) {
		const { sheet: theirs, camp } = art.home, on = atHome(where), later = kinds.home;
		const how = (layout: Layout, dark: boolean): Dress => {
			const all = settle(layout, camp, theirs, { ...settled(run, where.read), dark });
			return { sheet: { ...sheet, ...theirs }, shades: art.shades, layout: { ...all, stands: all.stands!.filter(({ draw }) => !dark || art.things[draw]!.notes.only?.[0] !== 'lit') }, bright: !!all.light!.bright };
		};
		return { ...how(room, !on), ...(where.kind === 'station' && later && !('kinds' in later) && { then: how(later, false) }) };
	}
	const { train } = run, { calm } = run.fight!, name = train ? carsOf(train)[train.at]! : '';
	const layout = 'kinds' in room ? deal(room, name, run.fight!.room, calm ? 0 : LOAD[train?.load ?? ''] ?? 0.6, where.rider) : room;
	const lent = borrowed(art, calls(room));
	return { sheet: Object.keys(lent).length ? { ...sheet, ...lent } : sheet, shades: art.shades, layout, bright: calm || lights(where) || (where.kind === 'platform' && run.lit.includes(here)) };
}
