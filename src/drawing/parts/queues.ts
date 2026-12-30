import type { Fight, ThingHere } from '../../rules/state.ts';
import { type Doing, waiting } from '../../rules/parts/queues.ts';
import { block, letter, mark } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The ropes round a line, the numbers on the screens, and whose number's up.

/** How high up its post a rope hangs, how far it sags in the middle, and how far apart two posts can be and still have one. */
const ROPE = { high: 13, sags: 5, most: 60 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	/** Every two posts beside each other in a row. */
	const pairs = ({ things }: Pick<Fight, 'things'>, { part }: Doing): [ThingHere, ThingHere][] => {
		const posts = things.filter((t) => t.kind === part.posts).sort((a, b) => a.x - b.x);
		return posts.flatMap((a) => { const b = posts.find((o) => o.x > a.x && Math.abs(o.y - a.y) < 2 && o.x - a.x < ROPE.most); return b ? [[a, b] as [ThingHere, ThingHere]] : []; });
	};
	return {
		/** It says "Now", and whose turn it is. */
		shows(s, { now }) {
			return { paint: (left, top) => {
				const flash = !calm && now.down > 0 && Math.floor(s.fight.time * 4) % 2 === 0;
				block(g, palette.K!, left + 1, top + 1, 17, 11);
				block(g, palette.N!, left + 1, top + 1, 17, 1);
				if (!flash) letter(g, String(now.number % 100).padStart(2, '0'), left + 9.5, top + 4, palette.a!);
				block(g, palette.A!, left + 3, top + 10, 13, 1);
			} };
		},
		/** With a post down they're all on the floor. */
		floor({ fight }, here) {
			if (here.now.down <= 0) return;
			for (const [a, b] of pairs(fight, here)) for (let x = Math.round(a.x); x < b.x; x++) block(g, palette.b!, x, Math.round(a.y + Math.sin(x * 0.5)), 1, 1);
		},
		stands({ fight }, here) {
			const all: [number, () => void][] = here.now.down > 0 ? [] : pairs(fight, here).map(([a, b]) => [a.y + 0.3, () => {
				const left = Math.round(a.x) + 1, wide = Math.round(b.x) - left;
				for (let i = 0; i < wide; i++) { const t = (i + 0.5) / wide, y = Math.round(a.y - ROPE.high + ROPE.sags * 4 * t * (1 - t)); block(g, palette.k!, left + i, y - 1, 1, 4); block(g, palette.o!, left + i, y, 1, 1); block(g, palette.O!, left + i, y + 1, 1, 1); }
			}]);
			for (const e of fight.growth) if (waiting(here, e) === 'called') all.push([e.y + 0.4, () => mark(g, palette, e)]);
			return all;
		}
	};
};
