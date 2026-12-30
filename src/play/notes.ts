import { make } from '../music/make.ts';
import type { Pitch, Sounds } from '../music/read.ts';
import type { Line } from '../music/sing.ts';

// Makes notes in a worker, away from the game, so it never holds up a frame.
interface Order { id: number; sound: Sounds[string]; pitches: Pitch[]; rate: number; seconds: number; line?: Line }
self.onmessage = ({ data: { id, sound, pitches, rate, seconds, line } }: MessageEvent<Order>) => {
	const x = make(sound, pitches, rate, seconds, line);
	(self as unknown as Worker).postMessage({ id, x }, [x.buffer]);
};
