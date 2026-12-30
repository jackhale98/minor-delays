import { boxOf, type Doing } from '../../rules/parts/dips.ts';
import type { Draw } from '../parts.ts';

// A floor that goes a piece at a time. The floor itself is in the room's own drawing, so this only has the gaps in it, and what a piece looks
// like on its way down and back up.

/** How long the boards take to drop, how long before it's back they start coming up, and how far they've still got to go then. */
const DROPS = 0.22, RISES = 0.9, UNDER = 9;

export const draw: Draw<Doing> = ({ g, sprites, art: { palette }, calm }) => ({
	laid({ fight: { time } }, { part, now }) {
		for (const { n, left } of now.loose) {
			const [l, t, r, b] = boxOf(part, n), at = (frame: string, down = 0, across = 0) => { const { image } = sprites.still('things', part.gap, frame); g.drawImage(image, Math.round(l + (r - l - image.width) / 2) + across, Math.round(t + (b - t - image.height) / 2) + down); };
			if (left > 0) {
				// Whoever's on it can see it's going.
				at('cracks', 0, calm ? 0 : Math.floor(time * 24) % 2);
				if (calm || Math.floor(time * 14) % 2) { g.strokeStyle = palette.y!; g.lineWidth = 1; g.strokeRect(l + 0.5, t + 0.5, r - l - 1, b - t - 1); }
				continue;
			}
			const gone = -left, back = part.out - gone, beat = calm ? 0 : Math.floor(time * 1.6 + n * 0.7) % 2;
			at(beat ? 'whole2' : 'whole');
			// Nothing's drawn past its own edges.
			g.save();
			g.beginPath();
			g.rect(l, t, r - l, b - t);
			g.clip();
			if (gone < DROPS) at('rises', Math.round(gone / DROPS * UNDER));
			else if (back < RISES) at('rises', Math.round(back / RISES * UNDER));
			else at(beat ? 'float2' : 'float1');
			g.restore();
		}
	},
	// She has to see where the floor isn't.
	lights: (_, { part, now }) => now.loose.map(({ n }) => { const [l, t, r, b] = boxOf(part, n); return [(l + r) / 2, (t + b) / 2, 26]; })
});
