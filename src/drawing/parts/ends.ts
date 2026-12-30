import { both, DOOR, type Doing, middle } from '../../rules/parts/ends.ts';
import { block, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The doors at the ends of a packed car: shut, with something thumping on them, open with growth in them, or locked with it stuck behind.

const ART = 'end-door';
/** The arrows on the floor by one that's about to open: how many, how far in they start, how far apart they are and how big. */
const ARROWS = { many: 3, from: 20, apart: 9, high: 7 };
/** How far one that's open or about to be lights up. */
const LIT = { told: 34, open: 44 };

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const lock = Object.values(art.things).find((t) => t.frames.lock)?.frames.lock;
	return {
		wall({ fight }, { now }) {
			const y = middle(fight), other = !calm && Math.floor(fight.time * 6) % 2 ? 'b' : '';
			for (const { x, shut } of both(fight)) {
				const crowd = now.told || now.open, name = shut ? (crowd ? `wait${other}` : 'shut') : now.open ? `open${other}` : now.told ? `thump${other}` : 'shut', { image, y: up } = sprites.still('things', ART, name, x > 0);
				// It jumps on its runners when it's thumped on.
				const jumps = crowd && !(now.open && !shut) && !calm && Math.floor(fight.time * 9) % 4 === 0 ? 1 : 0;
				g.drawImage(image, x > 0 ? x - image.width : 0, Math.round(y) + up - jumps);
				if (shut && lock) stamp(g, art.palette, lock, x > 0 ? x - 8 : 8, Math.round(y) - jumps);
			}
		},
		floor({ fight }, { now, part }) {
			if (!now.told || (!calm && Math.floor(now.wait / part.knocks * 8) % 2)) return;
			for (const { x, shut } of both(fight)) if (!shut) for (let i = 0; i < ARROWS.many; i++) for (let k = -ARROWS.high; k <= ARROWS.high; k++) {
				const far = ARROWS.from + i * ARROWS.apart + ARROWS.high - Math.abs(k);
				block(g, art.palette.a!, x > 0 ? x - far : far, middle(fight) + k, 2, 1);
			}
		},
		lights: ({ fight }, { now }) => (now.told || now.open ? both(fight).filter(({ shut }) => !shut).map(({ x }) => [Math.abs(x - DOOR.steps), middle(fight), now.open ? LIT.open : LIT.told]) : [])
	};
};
