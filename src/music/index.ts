import { readSounds, readTune, type Tune } from './read.ts';

// Every file in music/ is a tune, except sounds.txt, which says what the sounds are made of. Adding a file adds a tune. The ones in music/bosses/ are
// for bosses, and a boss's file in content/enemies/ says which is its own.
const files = import.meta.glob(['/music/*.txt', '/music/bosses/*.txt'], { eager: true, import: 'default', query: '?raw' }) as Record<string, string>;
const SOUNDS = '/music/sounds.txt', BOSSES = '/music/bosses/';

const read = (from: string): Record<string, Tune> => Object.fromEntries(Object.entries(files).filter(([path]) => path !== SOUNDS && path.slice(0, path.lastIndexOf('/') + 1) === from).map(([path, text]) => {
	try { return [path.slice(from.length, -4), readTune(text)]; } catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
}));
export const sounds = readSounds(files[SOUNDS] ?? '');
export const tunes = read('/music/'), bosses = read(BOSSES);
