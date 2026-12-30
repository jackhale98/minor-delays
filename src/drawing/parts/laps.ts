import { beside, Course } from '../../rules/course.ts';
import { type Doing, type Gate, rings, shut } from '../../rules/parts/laps.ts';
import type { Fight, Growth } from '../../rules/state.ts';
import { block, dice } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { tallest } from '../rooms.ts';
import { blank } from '../sprites.ts';

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm, behind, once }) => {
	/** Dirt that's been raked along the way they run, with hoofprints in it, a line to finish at and a low white rail around each side. The line's most of the way round from the gate. */
	const track = (fight: Fight, { part }: Doing) => once(part, 'track', () => {
		const [image, g] = blank(fight.width, tallest(fight.bottom)), c = Course.of(part.around), roll = dice('track'), half = part.wide / 2 + 3;
		for (let far = 0; far < c.length; far += 0.4) for (let off = -half; off <= half; off += 0.8) { const { x, y } = beside(c, far, off); block(g, palette[Math.abs(off) > half - 1.5 ? 'k' : 'b']!, x, y, 1, 1); }
		// Raked, worn along the middle, and scuffed all over.
		for (let off = -half + 4; off < half - 2; off += 4) for (let far = 0; far < c.length; far += 0.6) if (Math.floor(far / 9 + off) % 5) { const { x, y } = beside(c, far, off); block(g, palette.B!, x, y, 1, 1); }
		if (part.gate) for (let off = -half + 2; off < half - 2; off += 0.5) for (let wide = 0; wide < 5; wide += 0.5) { const { x, y } = beside(c, c.wrap(c.near(part.gate).far + c.length * 0.75 * part.way + wide), off); block(g, palette[Math.floor(off / 3 + 60) % 2 ? 'w' : 'M']!, x, y, 1, 1); }
		for (let far = 0; far < c.length; far += 1.1) { const { x, y } = beside(c, far, (roll() + roll() - 1) * (half - 4)); block(g, palette[roll() < 0.7 ? 'B' : 'k']!, x, y, roll() < 0.4 ? 2 : 1, 1); }
		for (let far = 0; far < c.length; far += 7 + roll() * 9) { const { x, y } = beside(c, far, (roll() + roll() - 1) * (half - 6)); block(g, palette.k!, x, y, 2, 1); block(g, palette.k!, x + (part.way > 0 ? 2 : -1), y - 1, 1, 1); block(g, palette.C!, x, y + 1, 2, 1); }
		const posts = Math.round(c.length / 18);
		for (const off of [-half - 2, half + 2]) {
			for (let far = 0; far < c.length; far += 0.5) { const { x, y } = beside(c, far, off); block(g, palette.k!, x, y - 6, 1, 4); }
			for (let k = 0; k < posts; k++) { const { x, y } = beside(c, k / posts * c.length, off); block(g, palette.k!, x - 1, y - 4, 4, 5); block(g, palette.m!, x, y - 4, 1, 4); block(g, palette.M!, x + 1, y - 4, 1, 4); }
			for (let far = 0; far < c.length; far += 0.5) { const { x, y } = beside(c, far, off); block(g, palette.M!, x, y - 4, 1, 1); block(g, palette.w!, x, y - 5, 1, 1); }
		}
		return image;
	});
	/** With a lamp at each end of it that blinks when it's about to open. */
	const gate = ({ thing, x, y }: Gate, here: Doing, time: number) => {
		const open = !shut(here), { image } = sprites.still('things', thing, open ? 'open' : 'whole', false), left = Math.round(x - image.width / 2), top = Math.round(y) + 3 - image.height, on = open || (rings(here) && (calm || Math.floor(time * 6) % 2 === 0));
		g.drawImage(image, left, top);
		for (const at of [left + 2, left + image.width - 7]) { block(g, palette.k!, at, top - 6, 5, 7); block(g, palette[on ? 'l' : 'A']!, at + 1, top - 5, 3, 4); if (on) block(g, palette.a!, at + 1, top - 2, 3, 1); }
		return image;
	};
	/** Three sparks going round over something that's gone over. */
	const dazed = (e: Growth, time: number) => { for (let i = 0; i < 3; i++) { const turn = (calm ? 0 : time * 5) + i * Math.PI * 2 / 3, x = e.x + Math.cos(turn) * 10, y = e.y - 9 + Math.sin(turn) * 3; block(g, palette.k!, x - 1, y - 1, 4, 4); block(g, palette[i ? 'w' : 'y']!, x, y, 2, 2); } };
	return {
		laid({ fight }, here) {
			const { part, now } = here, c = Course.of(part.around), ahead = part.speed * part.warns, roll = dice(`shake${calm ? 0 : Math.floor(fight.time * 12)}`), open = !shut(here) || rings(here), stops = part.gate ? c.near(part.gate).far : 0;
			g.drawImage(track(fight, here), 0, 0);
			// Dirt jumping for as far ahead of a pack as it warns. It only goes as far as a gate that's shut, until that's about to open.
			for (const e of fight.growth) if (e.lap && e.stun <= 0 && (!e.lap.held || open)) for (let n = 0; n < 7; n++) {
				const far = roll() ** 1.5 * ahead + 8, { x, y } = beside(c, e.lap.far + far * part.way, (roll() - 0.5) * part.wide), high = calm ? 0 : roll() * 4 * (1 - far / ahead);
				if (open || c.wrap((stops - e.lap.far) * part.way) > far) block(g, palette[now.told ? 'a' : 'c']!, x, y - high, 1, 1);
			}
		},
		stands: (s, here) => { const { gate: it } = here.part, { growth, time } = s.fight; return [...growth.filter((e) => e.down && e.stun > 0).map((e): [number, () => void] => [e.y + 0.5, () => dazed(e, time)]), ...(it ? [[it.y, () => behind(s, it, gate(it, here, time))] as [number, () => void]] : [])]; },
		lights(_, { part: { around, gate } }) { const c = Course.of(around), n = Math.round(c.length / 38); return [...Array.from({ length: n }, (_, i): [number, number, number] => { const { x, y } = c.at(i / n * c.length); return [x, y, 22]; }), ...(gate ? [[gate.x, gate.y - 24, 46] as [number, number, number]] : [])]; }
	};
};
