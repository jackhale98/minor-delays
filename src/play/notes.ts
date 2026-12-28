import { make } from '../music/make.ts';
import type { Pitch, Sounds } from '../music/read.ts';

// Makes notes in a worker, away from the game, so it never holds up a frame.
interface Order { id: number; sound: Sounds[string]; pitches: Pitch[]; rate: number; seconds: number }
self.onmessage = ({ data: { id, sound, pitches, rate, seconds } }: MessageEvent<Order>) => {
	const x = make(sound, pitches, rate, seconds);
	(self as unknown as Worker).postMessage({ id, x }, [x.buffer]);
};
