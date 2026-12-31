import { rests } from '../../rules/parts.ts';
import type { Doing, Up } from '../../rules/parts/rattles.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Steel covers in the floor. They're flat on it, so everybody walks over them, and a nest that comes up through one brings the cover up on its head: that's in its own drawing.

/** How long one jumps for before it's still again, and how fast. */
const JUMPS = { every: 0.34, lasts: 0.24, fast: 14 };
/** How far the light in a gap goes, and how long the dust hangs about round one that's been hammered shut. */
const LIGHT = 30, DUST = 0.5;

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art;
	const put = (kind: string, frame: string, x: number, y: number) => { const s = sprites.still('things', kind, frame); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	/** What it looks like while it's doing that. */
	const frame = (o: Up, time: number): string => {
		if (o.is === 'banged') return 'banged';
		if (o.is === 'looks') return o.bluff ? 'empty' : o.nest === undefined ? 'looks' : 'peeks';
		if (o.is === 'out') return o.nest === undefined ? 'off' : 'hole';
		return calm ? 'rattles1' : time % JUMPS.every > JUMPS.lasts ? 'shut' : Math.floor(time * JUMPS.fast) % 2 ? 'rattles1' : 'rattles2';
	};
	return {
		// What's down there, or only looking out, is drawn with its cover.
		looks: (_, { part, now }, e) => (part.nests && e.nest && (e.under || now.up.some((o) => o.nest === e.id && o.is === 'looks')) ? { look: 'plain', as: 'gone' } : null),
		bare: (_, { part }, e) => !!part.nests && !!e.nest && !!e.under,
		floor({ fight }, { part, now }) {
			const over = rests(fight);
			part.at.forEach(([x, y], i) => {
				const o = over ? undefined : now.up.find((u) => u.at === i);
				put(part.cover, o ? frame(o, fight.time + i * 0.11) : 'shut', x, y);
				if (o?.is !== 'banged' || !o.hard) return;
				const far = Math.min(1, 1 - o.left / DUST);
				g.globalAlpha = 1 - far;
				for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, r = 19 + far * 9; block(g, palette[k % 3 ? 's' : 'w']!, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45 - far * 3, 2, 2); }
				g.globalAlpha = 1;
			});
		},
		lights: ({ fight }, { part, now }) => (rests(fight) ? [] : now.up.map(({ at }): [number, number, number] => [part.at[at]![0], part.at[at]![1] - 4, LIGHT]))
	};
};
