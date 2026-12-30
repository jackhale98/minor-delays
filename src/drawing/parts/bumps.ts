import { bumpers, type Doing, resting } from '../../rules/parts/bumps.ts';
import { doorways } from '../../rules/parts/doors.ts';
import { block, letter } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A pinball table, lit: what's just been hit, the way to the doors that are open, and the score.

/** The arrows up to an open door: how many, how far down the floor the lowest is, how far apart they are, and how wide. */
const ARROWS = { many: 4, from: 62, apart: 13, wide: 13 };

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => ({
	shows({ fight }, { now }) {
		return { paint: (left, top) => {
			block(g, palette.K!, left + 1, top + 1, 17, 11);
			if (now.tilt > 0) { if (calm || Math.floor(fight.time * 6) % 2) letter(g, 'TILT', left + 9.5, top + 4, palette.o!); }
			else letter(g, String(now.score % 10000).padStart(4, '0'), left + 9.5, top + 4, palette.a!);
		} };
	},
	floor({ fight }, { now }) {
		if (now.tilt > 0) return;
		for (const { left, now: { x } } of doorways(fight)) for (let i = 0; i < ARROWS.many; i++) {
			if (left > 0 ? !calm && Math.floor(left * 6) % 2 : !calm && Math.floor(fight.time * 9 + i) % ARROWS.many === 0) continue;
			const top = fight.top + ARROWS.from - i * ARROWS.apart;
			for (let row = 0; row < 7; row++) { const half = Math.min(row, ARROWS.wide >> 1); block(g, palette[row > 4 ? 'L' : 'y']!, Math.round(x) - half, top + row, half * 2 + 1, 1); }
		}
	},
	stands(s, here) {
		const out = here.now.tilt > 0;
		return bumpers(s, here.part).flatMap((t): [number, () => void][] => {
			// One that swings is only the pin it swings on until it's drawn here.
			const frame = out ? 'dark' : resting(here, t) ? 'lit' : t.does.up ? 'rest' : null;
			if (!frame) return [];
			const { image, x, y } = sprites.still('things', t.kind, frame);
			return [[t.y + 0.1, () => g.drawImage(image, Math.round(t.x) + x, Math.round(t.y) + y)]];
		});
	},
	lights(s, here) { return here.now.tilt > 0 ? [] : bumpers(s, here.part).map((t): [number, number, number] => [t.x, t.y - 8, resting(here, t) ? 60 : 30]); }
});
