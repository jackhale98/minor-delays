import type { Box } from '../../rules/content.ts';
import { type Doing, lands } from '../../rules/parts/swings.ts';
import type { Sim } from '../../rules/state.ts';
import { block, line } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Places to stand with nothing between them, each drawn as big as its floor is, and the line she swings across on.

/** How wide a floor has to be to get the wide one, how high over her the line's caught on something, and how high up she's holding it. */
const WIDE = 86, CATCH = 74, HOLDS = 17;
/** How far apart the dots are along a way across, and how low it dips. */
const DOTS = 8, DIPS = 12;

export const draw: Draw<Doing> = ({ g, art: { palette, things }, sprites, calm }) => {
	const spot = (l: number, r: number) => (r - l > WIDE ? 'wide' : 'whole');
	/** The ones she could get to from where she is, once she's got what it takes. */
	const ways = ({ fight: { player: p }, run }: Sim, { part, now }: Doing) => (now.to >= 0 || now.on < 0 || !run.tools.includes(part.by) ? [] : part.at.flatMap((b, i) => { const at = lands(b, p); return i !== now.on && Math.hypot(at.x - p.x, at.y - p.y) <= part.reach ? [at] : []; }));
	return {
		laid(_, { part }) {
			const top = Number(things[part.thing]!.notes.floor?.[0] ?? 0);
			// The ones farther up are farther off.
			for (const [l, t, r] of part.at.filter((_, i) => !part.drawn?.includes(i)).toSorted((a: Box, b: Box) => a[1] - b[1])) { const { image } = sprites.still('things', part.thing, spot(l, r)); g.drawImage(image, Math.round((l + r) / 2 - image.width / 2), t - top); }
		},
		glow(s, here) {
			const { fight: { player: p, time } } = s, { now } = here;
			for (const to of ways(s, here)) {
				const d = Math.hypot(to.x - p.x, to.y - p.y), n = Math.floor((d - 24) / DOTS);
				for (let i = 0; i < n; i++) { const far = (18 + i * DOTS) / d, hot = !calm && (i - Math.floor(time * 12)) % 5 === 0; block(g, palette[hot ? 'l' : 'a']!, p.x + (to.x - p.x) * far, p.y - 4 + (to.y - p.y) * far + Math.sin(far * Math.PI) * DIPS, 2, 2); }
			}
			if (now.to < 0) return;
			const to = lands(here.part.at[now.to]!, now), topX = (now.x + to.x) / 2, topY = Math.min(now.y, to.y) - CATCH;
			for (const [color, by] of [[palette.k!, 1], [palette.c!, 0]] as const) { g.fillStyle = color; line(p.x, p.y - HOLDS, topX, topY, (x, y) => g.fillRect(x - by, y - by, 1 + by * 2, 1 + by * 2)); }
			block(g, palette.w!, topX - 2, topY - 2, 5, 4);
		},
		lights: ({ fight: { player: p } }, { part }) => [[p.x, p.y - 8, 40], ...part.at.map(([l, t, r, b]): [number, number, number] => [(l + r) / 2, (t + b) / 2 - 8, (r - l) / 2 + 22])]
	};
};
