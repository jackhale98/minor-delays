import { rests } from '../../rules/parts.ts';
import { type Doing, off, place, SEAT, SETTLES, whose, winding } from '../../rules/parts/grabs.ts';
import type { Fight, Sim } from '../../rules/state.ts';
import { TILT } from '../../rules/surroundings.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A carousel, and who it's about to take. Whatever's aboard is drawn with everybody else, and goes round in among the horses.

/** How high the platform is, how far up from it the ring of bulbs is, and how wide and deep that is. */
const DECK = 5, HIGH = 74, RING = { wide: 38, deep: 8 };
/** How many horses, how many coats they come in, and how high they go up and down. */
const HORSES = 6, COATS = 4, BOBS = 2.5;
/** How many times round each of these looks the same as it goes, with four frames for every one of them. */
const SAME = { base: 24, drum: 8, crown: 16 }, FRAMES = 4;
/** How many bulbs there are in the curb, how far apart they are along a line to somebody, and how far in from its edge the curb is. */
const CURB = 72, ALONG = 9, IN = 3.5;
/** How often whatever's in the mirrors blinks, and for how long. */
const BLINKS = 3.1, SHUT = 0.15;

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind }) => {
	const { palette } = art, blink = ({ time }: Fight, times: number) => !calm && Math.floor(time * times) % 2 === 1;
	/** Puts one of its frames with the middle of its bottom row there. */
	const put = ({ part }: Doing, frame: string, x: number, y: number, left = false) => { const { image } = sprites.still('things', part.thing, frame, left); g.drawImage(image, Math.round(x - image.width / 2), Math.round(y) - image.height + 1); return image; };
	const turned = ({ now }: Doing, what: keyof typeof SAME) => `${what}${calm ? 1 : Math.floor(now.round * SAME[what] * FRAMES) % FRAMES + 1}`;
	/** Who it's going for, once it's winding up, with the first of them first. */
	const after = (s: Sim, here: Doing): { x: number; y: number; her: boolean }[] => {
		const { fight } = s;
		if (rests(fight) || !winding(here)) return [];
		const who = here.now.left <= SETTLES ? here.now.picked : whose(s, here);
		return who === 'her' ? [{ x: fight.player.x, y: fight.player.y, her: true }] : (who ?? []).flatMap((id) => { const e = fight.growth.find((o) => o.id === id); return e ? [{ x: e.x, y: e.y, her: false }] : []; });
	};
	return {
		floor(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at, on = rests(fight), going = !on && winding(here);
			// The curb is how far it reaches. Its bulbs run round it as it winds up.
			for (let i = 0; i < CURB; i++) {
				const a = i / CURB * Math.PI * 2, bx = x + Math.sin(a) * (part.reach - IN), by = y + Math.cos(a) * (part.reach - IN) / TILT;
				if (by < fight.top + 1 || by > fight.bottom - 2) continue;
				const lit = on ? i % 2 === 0 : going && (calm || (i + Math.floor(now.round * CURB * 4)) % 3 === 0);
				block(g, palette.k!, bx - 1, by - 1, 4, 3);
				block(g, palette[lit ? 'l' : going || on ? 'a' : 'A']!, bx, by, 2, 1);
			}
			const { image } = sprites.still('things', part.thing, turned(here, 'base'));
			g.drawImage(image, Math.round(x - image.width / 2), Math.round(y - DECK - part.size / TILT) - 2);
		},
		stands(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at, over = y - DECK - HIGH, foot = y - DECK;
			const horses = Array.from({ length: HORSES }, (_, i): [number, () => void] => {
				const a = (now.round + i / HORSES) * Math.PI * 2, to = Math.cos(a), hx = x + Math.sin(a) * part.size * SEAT, hy = foot + to * part.size * SEAT / TILT, up = 3 + (calm ? 0 : Math.sin(now.round * Math.PI * 8 + i * 2.1) * BOBS), coat = i % COATS + 1;
				return [y + to * part.size * SEAT / TILT - 0.5, () => {
					const ring = Math.round(over + to * RING.deep * SEAT) + 3;
					block(g, palette.Y!, hx, ring, 1, hy - ring);
					put(here, `${Math.abs(to) > 0.45 ? 'side' : Math.sin(a) > 0 ? 'back' : 'front'}${coat}`, hx, hy - up, to < 0);
				}];
			});
			return [...horses, [y + 0.2, () => {
				const drum = put(here, turned(here, 'drum'), x, foot);
				if (!rests(fight)) { put(here, 'growth', x, foot); put(here, !calm && fight.time % BLINKS < SHUT ? 'blinks' : 'looks', x + (calm ? 0 : Math.round(Math.sin(fight.time * 0.7) * 3)), over + 26); }
				behind(s, { x, y: foot }, drum);
				const { image } = sprites.still('things', part.thing, turned(here, 'crown'));
				g.drawImage(image, Math.round(x - image.width / 2), Math.round(over - image.height + RING.deep + 7));
			}]];
		},
		// Over the dark, because it's light.
		glow(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at;
			for (const [i, to] of after(s, here).entries()) {
				const far = off(part, to), dx = to.x - x, dy = to.y - y, sure = now.left <= SETTLES, color = to.her ? 'o' : 'a', big = i ? 11 : 14;
				// Bulbs in the floor, running out to whoever it is.
				for (let at = part.size + 6; at < far - big; at += ALONG) { const hot = calm || (Math.floor(at / ALONG) - Math.floor(fight.time * 14)) % 3 === 0; block(g, palette.k!, x + dx * at / far - 1, y + dy * at / far - 1, 4, 3); block(g, palette[hot ? 'l' : color]!, x + dx * at / far, y + dy * at / far, 2, 1); }
				g.globalAlpha = sure ? 0.55 : 0.34;
				for (let j = -big; j <= big; j++) { const wide = Math.sqrt(big * big - j * j) * 1.25, row = Math.round(to.y + j / 2.2); if (j % 2 === 0) block(g, palette[color]!, to.x - wide, row, wide * 2, 1); }
				g.globalAlpha = 1;
				if (sure || !blink(fight, 8)) for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2; block(g, palette[sure ? 'l' : color]!, to.x + Math.cos(a) * (big * 1.25 + 1), to.y + Math.sin(a) * (big / 2.2 + 1), 2, 1); }
			}
		},
		lights(s, here) {
			const { part, now } = here, [x, y] = part.at, on: [number, number, number][] = [[x, y - DECK - HIGH, 56], [x - 24, y - 8, 46], [x + 24, y - 8, 46], [x, y - 40, 40]];
			return [...on, ...after(s, here).map((to): [number, number, number] => [to.x, to.y - 6, 30]), ...now.aboard.map((o): [number, number, number] => { const at = place(part, now.round, o); return [at.x, at.y, 26]; })];
		}
	};
};
