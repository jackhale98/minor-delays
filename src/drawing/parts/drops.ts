import { type Doing, type Flat, fits, SAFE } from '../../rules/parts/drops.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// Something enormous that's on its way down: what it falls off, its shadow with the holes left light, and then the thing itself, flat on the
// floor until it falls to bits.

/** How long it takes to come down, how long it takes to go to pieces, and how long the dust flies for, how far. */
const DROPS = 0.3, GOES = 0.4, DUST = { lasts: 0.3, out: 16 };
/** How fast what it's on goes along, how much faster it goes once it's lost it, and how long before the landing it does. */
const RIDES = { speed: 150, off: 240, loses: DROPS };
/** Which pixels of each four by four are in, for a shadow that gets darker by the pixel. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm, once }) => {
	const image = (thing: string, frame: string) => sprites.still('things', thing, frame).image;
	/** Its shape and nothing else, this many of every sixteen pixels of it, in a color or in its own. */
	const some = (part: Doing['part'], it: Flat, share: number, color: string | null) => once(part, `${it.thing} ${share} ${color}`, () => {
		const pic = image(it.thing, 'flat'), [canvas, pen] = blank(pic.width, pic.height);
		pen.fillStyle = color ?? '#000000';
		for (let y = 0; y < pic.height; y++) for (let x = 0; x < pic.width; x++) if (ORDER[(y % 4) * 4 + x % 4]! < share) pen.fillRect(x, y, 1, 1);
		pen.globalCompositeOperation = color ? 'destination-in' : 'source-in';
		pen.drawImage(pic, 0, 0);
		return canvas;
	});
	/** The edge of it and of every hole in it, in dashes. */
	const edge = (it: Flat, x: number, y: number, color: string, moves: number) => {
		const round = (cx: number, cy: number, wide: number, deep: number, each: number) => { const n = Math.round((wide + deep) * 1.6); for (let i = 0; i < n; i++) if ((i + moves) % (each * 2) < each) { const a = i / n * Math.PI * 2; block(g, color, cx + Math.cos(a) * wide / 2, cy + Math.sin(a) * deep / 2, 1, 1); } };
		if (it.round) round(x, y, it.wide, it.deep, 5);
		else for (let i = 0; i < it.wide; i++) if ((i + moves) % 10 < 5) { block(g, color, x - it.wide / 2 + i, y - it.deep / 2, 1, 1); block(g, color, x - it.wide / 2 + i, y + it.deep / 2 - 1, 1, 1); if (i < it.deep) { block(g, color, x - it.wide / 2, y - it.deep / 2 + i, 1, 1); block(g, color, x + it.wide / 2 - 1, y - it.deep / 2 + i, 1, 1); } }
		for (const h of it.holes) if (fits(h)) round(x + h[0], y + h[1], h[2] - SAFE * 2, h[3] - SAFE * 2, 4);
	};
	const middle = ({ top, bottom }: { top: number; bottom: number }) => (top + bottom) / 2;
	return {
		wall(_, { part, now: { at } }) {
			if (!part.from || !at) return;
			const { thing, row } = part.from, it = part.falls[at.n]!, since = RIDES.loses - at.left, x = Math.round(at.x + since * RIDES.speed + (since > 0 ? since * since * RIDES.off : 0)), ride = image(thing, Math.floor(at.left * 8) % 2 && !calm ? 'goes2' : 'goes1'), load = image(it.thing, 'edge'), jolt = calm ? 0 : Math.floor(at.left * 9) % 2;
			g.drawImage(ride, x - Math.round(ride.width / 2), row - ride.height);
			if (since < 0) g.drawImage(load, x - Math.round(load.width / 2), row - ride.height + RAISED - load.height + jolt);
		},
		floor({ fight }, { part, now: { at } }) {
			if (!at) return;
			const it = part.falls[at.n]!, x = Math.round(at.x), y = Math.round(middle(fight)), put = (pic: HTMLCanvasElement, up = 0) => g.drawImage(pic, x - Math.round(pic.width / 2), y - Math.round(pic.height / 2) - up);
			if (at.left > 0) {
				const near = 1 - at.left / part.warns;
				put(some(part, it, Math.min(13, 4 + Math.floor(near * 10)), SHADOW));
				edge(it, x, y, at.left < 0.6 && Math.floor(at.left * 12) % 2 ? '#ffffff' : palette.y!, calm ? 0 : Math.floor(fight.time * 12));
				return;
			}
			const gone = -at.left, goes = Math.max(0, part.lies - gone) / GOES;
			if (goes >= 1) put(image(it.thing, 'flat'), !calm && gone < 0.05 ? 2 : 0);
			else if (goes > 0) put(some(part, it, Math.max(1, Math.round(goes * 16)), null));
		},
		glow({ fight }, { part, now: { at } }) {
			if (!at) return;
			const it = part.falls[at.n]!, y = middle(fight);
			if (at.left > 0 && at.left < DROPS) { const pic = image(it.thing, 'flat'), up = (1 - (1 - at.left / DROPS) ** 2) * (y - (part.from?.row ?? 0)); g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(y - pic.height / 2 - up)); }
			if (calm || at.left > 0 || -at.left > DUST.lasts) return;
			const share = -at.left / DUST.lasts;
			for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, far = 1 + share * DUST.out / 60, s = share < 0.5 ? 3 : 2; block(g, palette[i % 3 ? 's' : 'w']!, at.x + Math.cos(a) * it.wide / 2 * far, y + Math.sin(a) * it.deep / 2 * far - share * 6, s, s); }
		},
		// She can see through the holes.
		lights({ fight }, { part, now: { at } }) { return !at ? [] : part.falls[at.n]!.holes.filter(fits).map(([along, down, wide]) => [at.x + along, middle(fight) + down, Math.max(24, wide * 0.8)]); }
	};
};
/** What a shadow is on a dark floor, and how far down onto what it rides on the load sits. */
const SHADOW = '#020b0e', RAISED = 1;
