import { readSounds, readTune, type Tune } from './read.ts';

// Every file in music/ is a tune, except sounds.txt, which says what the sounds are made of. Adding a file adds a tune.
const files = import.meta.glob('/music/*.txt', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>;
const SOUNDS = '/music/sounds.txt';

export const sounds = readSounds(files[SOUNDS] ?? '');
export const tunes: Record<string, Tune> = Object.fromEntries(Object.entries(files).filter(([path]) => path !== SOUNDS).map(([path, text]) => {
	try { return [path.slice('/music/'.length, -4), readTune(text)]; } catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
}));
