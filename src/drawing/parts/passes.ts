import { type Doing, PASSING, soon } from '../../rules/parts/passes.ts';
import type { Sim } from '../../rules/state.ts';
import type { Draw } from '../parts.ts';

// A train on the next track: its headlight, which comes along the room to wherever she is, and the train itself outside the windows.

/** How far off the end of the car the headlight starts, how much of the floor it lights up, and how much it leans. How fast it gets to her, and then goes on, in pixels a second. */
const BEAM = { from: 116, reach: 74, leans: 0.35, comes: 300, goes: 620 };
/** How far along the room the headlight is, or null. It comes on faster the nearer it is, reaches her as the car jolts, and goes on by from where it `met` her. */
export function beam(s: Sim, here: Doing, met = 0): number | null {
	const { player: p, width } = s.fight, { way } = here.now!, left = soon(s, here), start = way > 0 ? -BEAM.from : width + BEAM.from, far = p.x - (p.y - 88) * BEAM.leans - start;
	if (left > 0) return start + far * (1 - left / here.part.warns) ** Math.max(1.3, BEAM.comes * here.part.warns / Math.abs(far));
	const at = met - left * BEAM.goes * way;
	return Math.abs(at - width / 2) < width / 2 + BEAM.from ? at : null;
}

export const draw: Draw<Doing> = ({ g, art: { palette } }) => {
	/** Where the headlight reached her. */
	let met = 0;
	return {
		happen(h) { if (h.type === 'passes') met = h.x - (h.y - 88) * BEAM.leans; },
		beside: ({ left, now }) => (left <= 0 && left > -PASSING ? -left * now!.way : null),
		lights(s, here) { const at = beam(s, here, met); return at === null ? [] : [30, 88, 140].map((y) => [at + (y - 88) * BEAM.leans, y, BEAM.reach]); },
		// A warm edge to it.
		glow(s, here) {
			const at = beam(s, here, met);
			if (at === null) return;
			g.globalCompositeOperation = 'lighter';
			for (const [wide, bright] of [[58, 0.08], [30, 0.1]] as const) {
				g.globalAlpha = bright;
				g.fillStyle = palette.w!;
				for (let y = 19; y < s.fight.bottom + 2; y++) g.fillRect(Math.round(at + (y - 88) * BEAM.leans - wide), y, wide * 2, 1);
			}
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
		}
	};
};
