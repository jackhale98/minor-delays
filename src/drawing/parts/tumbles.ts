import { BACK, type Barrel, type Doing, stopsAt } from '../../rules/parts/tumbles.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Barrels: up on the edge of whatever's behind the room, then down off it, and then rolling.

/** How far up the edge is, how long one takes to come down off it, and how much of one shows over it before that. */
const EDGE = 38, DROPS = 0.34, SHOWS = 11;
/** How far one rolls for the next drawing of it, and how far from the edge one that's been stopped starts to go back up over it. That's high enough to see over whatever stopped it. */
const ROLLS = 5, CLIMBS = 40;
/** What flies off it when it's stopped: for how long, how far, and from how high up. */
const BONK = { lasts: 0.22, out: 13, up: 20 };
/** Dots down the way it's about to come, as far as the wall that'll stop it. */
const DOTS = { apart: 13, first: 8 };

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	const image = (thing: string, nth: number) => sprites.still('things', thing, `${((nth % 4) + 4) % 4 + 1}`).image;
	const barrel = (top: number, time: number, { part }: Doing, b: Barrel) => {
		const waits = b.left > DROPS, x = Math.round(b.x);
		if (waits) {
			// Only what shows over the edge.
			const pic = image(part.thing, 0), up = Math.min(SHOWS, Math.floor((part.warns - b.left) * 50)), rock = calm ? 0 : Math.floor(time * 14 + b.x) % 2;
			g.drawImage(pic, 0, 0, pic.width, up, x - pic.width / 2 + rock, top - EDGE - up, pic.width, up);
			return;
		}
		const nth = Math.floor((b.y - top) / ROLLS), pic = image(part.thing, nth), falls = Math.max(0, b.left) / DROPS, climbs = b.back ? Math.max(0, 1 - (b.y - top) / CLIMBS) : 0, up = b.left > 0 ? (1 - (1 - falls) ** 2) * EDGE : climbs * EDGE;
		g.globalAlpha = 0.4;
		oval(g, '#04161b', b.x, b.y - 1, part.wide / 2 + 2 - up / 8, 3);
		g.globalAlpha = 1;
		g.drawImage(pic, x - pic.width / 2, Math.round(b.y - up) - pic.height + 1);
	};
	return {
		floor(s, here) {
			for (const b of here.now.all) {
				if (b.left <= 0) continue;
				const set = b.left < DROPS, end = Math.min(s.fight.bottom, stopsAt(s, here.part, b));
				for (let y = s.fight.top + DOTS.first; y < end - 4; y += DOTS.apart) block(g, set ? '#ffffff' : palette.P!, b.x - 1, y, 2, 2);
			}
		},
		stands({ fight }, here) { return here.now.all.map((b): [number, () => void] => [b.left > DROPS ? fight.top - 30 : b.y, () => barrel(fight.top, fight.time, here, b)]); },
		glow(s, { part, now }) {
			for (const b of now.all) {
				const at = b.back ? stopsAt(s, part, b) : Infinity, age = (at - b.y) / (part.speed * BACK);
				if (age < BONK.lasts) for (let k = 0; k < 5; k++) { const far = 5 + age / BONK.lasts * BONK.out, turn = Math.PI * (1 + k / 4), x = b.x + Math.cos(turn) * far, y = at - BONK.up + Math.sin(turn) * far * 0.7; block(g, palette.k!, x - 1, y - 1, 4, 4); block(g, palette[k % 2 ? 'y' : 'w']!, x, y, 2, 2); }
			}
		},
		lights({ fight }, here) { return here.now.all.map(({ x, y, left }): [number, number, number] => [x, left > 0 ? fight.top - EDGE + 4 : y - 8, 20]); }
	};
};
