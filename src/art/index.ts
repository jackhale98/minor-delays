import { first, later } from 'virtual:drawings';
import type { Art } from './check.ts';
import { readPalette, readSheet, type Sheet } from './grids.ts';
import { type Camp, readShades, together } from './places.ts';

// Every file in art/ is a drawing. A weapon, an enemy, a twist or a thing uses the one with its own id. The front page has its own, and
// the logo, which the game never shows. The game starts without the ones that are only for a line she isn't on (scripts/by-line.ts).

const SHEETS = ['people', 'weapons', 'tools', 'enemies', 'shells', 'twists', 'things', 'pages', 'map', 'notes'] as const, KITS = { 'kit.json': 'rooms', 'outside.json': 'trains', 'windows.json': 'views', 'ride.json': 'rides' } as const;

/** Adds files from art/ to the drawings there are. Reading them is most of the work, so it stops for breath after each one, and they're all added at the end or none is. */
export function* add(art: Art, files: Record<string, string>): Generator<void> {
	const sheets: [folder: string, name: string, sheet: Sheet][] = [], kits: [place: string, kind: string, kit: never][] = [], places: Record<string, Sheet[]> = {};
	for (const [path, text] of Object.entries(files)) {
		const [, folder, name = '', file] = path.replace(/^\//, '').split('/') as [string, string, string?, string?];
		if (!name) continue;
		try {
			if (path.endsWith('.txt')) { const sheet = readSheet(text); if (folder === 'places') (places[name] ??= []).push(sheet); else sheets.push([folder, name.slice(0, -4), sheet]); } else if (folder === 'places') kits.push([name, file!, JSON.parse(text) as never]);
		} catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
		yield;
	}
	const home: Sheet[] = [];
	for (const [folder, name, sheet] of sheets) if (folder === 'home') home.push(sheet); else art[folder as (typeof SHEETS)[number]][name] = sheet;
	Object.assign(art.home.sheet, together(home));
	// Another line may have brought some of a place already.
	for (const [place, all] of Object.entries(places)) art.places[place] = { ...art.places[place], ...together(all) };
	// Anything else there isn't a drawing. It's a note of how one was made.
	for (const [place, kind, kit] of kits) if (Object.hasOwn(KITS, kind)) { art[KITS[kind as keyof typeof KITS]][place] = kit; /* It may have none of its own, and borrow the lot. */ if (kind === 'kit.json') art.places[place] ??= {}; }
}

/** Drawings with only what's in these files. There have to be the ones every game starts with. */
export function artOf(files: Record<string, string>): Art {
	const art: Art = {
		palette: readPalette(files['/art/palette.txt'] ?? ''), shades: readShades(files['/art/shades.txt'] ?? ''), places: {}, rooms: {}, trains: {}, views: {}, rides: {}, home: { sheet: {}, camp: JSON.parse(files['/art/home/kit.json']!) as Camp },
		people: {}, weapons: {}, tools: {}, enemies: {}, shells: {}, twists: {}, things: {}, pages: {}, map: {}, notes: {}
	};
	for (const _ of add(art, files)) { /* there's nobody to keep waiting yet */ }
	return art;
}
export const art = artOf(first);

/** Where each line's own drawings are, by its id. There are none where everything's here already. */
export { later };
