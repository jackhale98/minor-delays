import type { Art, Folder } from './check.ts';
import { type Frame, readPalette, readSheet } from './grids.ts';
import { type Camp, readShades, type Rooms, together } from './places.ts';
import type { Ride } from './ride.ts';
import type { Outside } from './trains.ts';
import type { Windows } from './views.ts';

// Every file in art/ is a drawing. A weapon, an enemy, a twist or a thing uses the one with its own id. The front page has its own, and the logo, which the game never shows.
const files = import.meta.glob(['/art/**/*.txt', '!/art/front/**', '!/art/logo.txt'], { eager: true, import: 'default', query: '?raw' }) as Record<string, string>;
const folder = (name: string): Folder => Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith(`/art/${name}/`)).map(([path, text]) => {
	try { return [path.slice(`/art/${name}/`.length, -4), readSheet(text)]; } catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
}));

const places: Record<string, Record<string, Frame>> = {};
for (const place of new Set(Object.keys(files).flatMap((path) => /^\/art\/places\/([^/]+)\//.exec(path)?.[1] ?? []))) places[place] = together(Object.values(folder(`places/${place}`)));

const kits = import.meta.glob('/art/places/*/kit.json', { eager: true, import: 'default' }) as Record<string, Rooms>;
const rooms = Object.fromEntries(Object.entries(kits).map(([path, kit]) => [path.split('/')[3]!, kit]));

const trains = Object.fromEntries(Object.entries(import.meta.glob('/art/places/*/outside.json', { eager: true, import: 'default' }) as Record<string, Outside>).map(([path, out]) => [path.split('/')[3]!, out]));

const views = Object.fromEntries(Object.entries(import.meta.glob('/art/places/*/windows.json', { eager: true, import: 'default' }) as Record<string, Windows>).map(([path, view]) => [path.split('/')[3]!, view]));
const rides = Object.fromEntries(Object.entries(import.meta.glob('/art/places/*/ride.json', { eager: true, import: 'default' }) as Record<string, Ride>).map(([path, ride]) => [path.split('/')[3]!, ride]));

const camp = Object.values(import.meta.glob('/art/home/kit.json', { eager: true, import: 'default' }))[0] as Camp;

export const art: Art = {
	palette: readPalette(files['/art/palette.txt'] ?? ''), shades: readShades(files['/art/shades.txt'] ?? ''), places, rooms, trains, views, rides, home: { sheet: together(Object.values(folder('home'))), camp },
	people: folder('people'), weapons: folder('weapons'), tools: folder('tools'), enemies: folder('enemies'), shells: folder('shells'), twists: folder('twists'), things: folder('things'), pages: folder('pages'),
	map: folder('map'), notes: folder('notes')
};
