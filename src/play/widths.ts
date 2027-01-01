import { type Stretch, ways } from '../rules/switchboard.ts';

// How wide each stretch is drawn. A long line on a small phone leaves each switch narrower than a thumb, so the ones near her trains are
// wider and the rest make room. The whole line's always there.

/** As wide as a switch has to be for a thumb, and as narrow as one can be that's nowhere near her trains, in the page's pixels. */
const THUMB = 48, LEAST = 13;
/** How many stretches from a train it's all as wide as that, and how many more until it's as narrow as the rest. */
const NEAR = 2.5, FADES = 1;

/** How much each stretch is by her trains, from 0 to 1. It goes by where they are and not by which stretch they're on, so it moves as slowly as they do. */
export function near(line: readonly Stretch[], trains: readonly { on: number; at: number }[]): number[] {
	const out = line.map(() => 0);
	for (const { on, at } of trains) {
		const far = ways(line, on, at);
		for (const [i, [a, b]] of line.entries()) out[i] = Math.max(out[i]!, Math.min(1, Math.max(0, 1 + (NEAR - (i === on ? Math.abs(0.5 - at) : 0.5 + Math.min(far.get(a)!, far.get(b)!))) / FADES)));
	}
	return out;
}
/** How wide each stretch is, for how near each is and all the `room` there is, with `gaps` more that are only space. A gap's as wide as the narrow ones, and that comes last. */
export function widths(close: readonly number[], room: number, gaps = 0): number[] {
	const all = close.length + gaps, share = close.reduce((a, b) => a + b, 0), even = room / all;
	if (even >= THUMB || !share) return [...close.map(() => even), even];
	const least = Math.min(even, LEAST), wide = Math.min(THUMB, least + (room - least * all) / share), rest = (room - wide * share) / (all - share);
	return [...close.map((n) => rest + (wide - rest) * n), rest];
}
