import { rests } from '../../rules/parts.ts';
import type { Doing, Shines } from '../../rules/parts/shines.ts';
import { block, dice } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// Light from a window: the patch it makes on the floor, the shaft of it coming down, and a fainter patch where it's going next.

/** What color it is, by what the sky's like, and how much of it there is on the floor and in the air. */
const TONES: Record<string, { floor: string; air: string; on: number; in: number }> = { day: { floor: 'H', air: 'w', on: 0.9, in: 0.17 }, dusk: { floor: 'a', air: 'a', on: 0.62, in: 0.16 }, night: { floor: 'g', air: 'g', on: 0.62, in: 0.12 } };
/** With the lights on there's less to see of it. */
const LIT = 0.5;
/** How wide the bars between its panes are on the floor. */
const BAR = 3;
/** The patch it's going to: how much there is of it until it's time, and how much then. */
const FAINT = { waits: 0.1, soon: 0.3 };
/** How much dust there is in it, and how long a speck of it takes to come down. */
const DUST = { many: 16, falls: 14 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm, hour, once }) => {
	const tone = () => TONES[hour()] ?? TONES.night!;
	const patch = (part: Shines, letter: string) => once(part, letter, () => {
		const { long, deep, slant, panes } = part, lean = Math.abs(slant) * deep, [image, g] = blank(Math.ceil(long + lean), deep), pane = long / panes;
		for (let j = 0; j < deep; j++) { const x = Math.round(slant < 0 ? lean + j * slant : j * slant); for (let i = 0; i < panes; i++) block(g, palette[letter]!, x + Math.round(i * pane) + (i ? BAR : 0), j, Math.round((i + 1) * pane) - Math.round(i * pane) - (i ? BAR : 0), 1); }
		return image;
	});
	const put = (part: Shines, { x, y }: { x: number; y: number }, letter: string, alpha: number) => { const image = patch(part, letter); g.globalAlpha = alpha; g.drawImage(image, Math.round(x - image.width / 2), Math.round(y - part.deep / 2)); g.globalAlpha = 1; };
	/** Where the shaft's two sides are on a row, from the window's nearer corners to the back of the patch. */
	const sides = ({ from: [left, top, right, bottom], long, deep, slant }: Shines, on: { x: number; y: number }, y: number): [number, number] => {
		const foot = on.y - deep / 2, mid = on.x - deep / 2 * slant, down = (x: number, high: number, to: number) => x + (to - x) * Math.max(0, y - high) / (foot - high);
		return [Math.min(down(left, top, mid - long / 2), down(left, bottom, mid - long / 2)), Math.max(down(right, top, mid + long / 2), down(right, bottom, mid + long / 2))];
	};
	return {
		floor({ fight }, { part, now }) { const { floor, on } = tone(); put(part, now, floor, rests(fight) ? on * LIT : on); },
		// Over the dark, because it's light.
		glow({ fight }, { part, now }) {
			const { floor, air, in: much } = tone(), over = rests(fight), { from: [left, top, right, bottom], deep, at, warns } = part, foot = Math.round(now.y - deep / 2);
			g.globalAlpha = over ? much * LIT : much;
			for (let y = top; y < foot; y++) {
				const [a, b] = sides(part, now, y).map(Math.round) as [number, number];
				if (y >= bottom) block(g, palette[air]!, a, y, b - a, 1);
				else { if (a < left) block(g, palette[air]!, a, y, left - a, 1); if (b > right) block(g, palette[air]!, right, y, b - right, 1); }
			}
			const roll = dice('dust');
			for (let i = 0; i < DUST.many; i++) {
				const start = roll(), side = roll(), down = (start + (calm ? 0 : fight.time / DUST.falls)) % 1, y = bottom + (foot - bottom) * down, [a, b] = sides(part, now, y);
				g.globalAlpha = 0.5 * Math.sin(down * Math.PI);
				block(g, palette[air]!, a + (b - a) * side + (calm ? 0 : Math.sin(fight.time * 0.6 + i) * 4), y, 1, 1);
			}
			g.globalAlpha = 1;
			if (over) return;
			const next = at[now.left > 0 ? (now.to + 1) % at.length : now.to]!, soon = now.left <= warns, much2 = soon ? FAINT.soon * (calm || now.left <= 0 ? 0.8 : 0.7 + 0.3 * Math.sin(fight.time * 9)) : FAINT.waits;
			put(part, { x: next[0], y: next[1] }, floor, much2);
		},
		lights(_, { part: { long, deep, slant, from: [left, top, right, bottom] }, now }) {
			const all: [number, number, number][] = [];
			for (let x = left + 12; x < right; x += 24) all.push([x, (top + bottom) / 2, 40]);
			for (const down of [-0.3, 0.3]) for (let x = -long / 2 + 12; x < long / 2; x += 20) all.push([now.x + x + down * deep * slant, now.y + down * deep, 30]);
			return all;
		}
	};
};
