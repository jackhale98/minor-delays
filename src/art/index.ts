import type { Art, Folder } from './check.ts';
import { readPalette, readSheet } from './grids.ts';

// Every file in art/ is a drawing. A weapon, an enemy or a thing uses the one with its own id.
const files = import.meta.glob('/art/**/*.txt', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>;
const folder = (name: string): Folder => Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith(`/art/${name}/`)).map(([path, text]) => {
	try { return [path.slice(`/art/${name}/`.length, -4), readSheet(text)]; } catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
}));

export const art: Art = {
	palette: readPalette(files['/art/palette.txt'] ?? ''),
	people: folder('people'), weapons: folder('weapons'), tools: folder('tools'), enemies: folder('enemies'), things: folder('things')
};
