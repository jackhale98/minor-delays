import { clamp } from '../../rules/hits.ts';
import { type Doing, placeAt, tableOf } from '../../rules/parts/lays.ts';
import type { Sim } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// What's plugged in along a table, and the bulbs along its front. They go out one at a time, so she can see how long there is left in each.

/** How far over the table's foot what's on it stands. */
const TOP = 21;
/** The string of bulbs along its front: how far up it is, how much it sags, how many there are to a place, how far apart, and how far the glow comes past each. */
const STRING = { up: 12, sags: 2, many: 5, wide: 9, glow: 4 };
/** When it's about to blow, what's still lit goes white this many times a second. */
const FLICKERS = 7;
/** What it casts on the floor then, in how many rows, and how strong that is in each half of a flicker. */
const CAST = { rows: 6, bright: 0.5, dim: 0.2 };
/** What's on its way comes down under a lid from this far up, over this many seconds, and the lid's off this long after. */
const LID = { from: 26, takes: 0.35, wide: 24, off: 0.3 };
/** How far the light from one goes, from when it's nearly out to when it's just been put on, from the kitchen, and from a spark. */
const LIGHT = { least: 40, most: 78, kitchen: 60, spark: 26 };

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	/** Whether a place is about to blow, and whether it's in the white half of a flicker. */
	const blowing = ({ now }: Doing, n: number): boolean => now.going.some((o) => o.n === n), white = (s: Sim, here: Doing, n: number): boolean => blowing(here, n) && (calm || Math.floor(s.fight.time * FLICKERS) % 2 === 0);
	/** One bulb, by its top: lit, or about to blow, or dead. */
	const bulb = (x: number, y: number, how: 'lit' | 'white' | 'dead') => {
		if (how !== 'dead') {
			g.save();
			g.globalAlpha *= how === 'white' ? 0.5 : 0.28;
			block(g, palette.a!, x - 2 - STRING.glow, y - 1, 5 + STRING.glow * 2, 7);
			block(g, palette.a!, x - STRING.glow, y - 3, 1 + STRING.glow * 2, 11);
			g.restore();
		}
		const [rim, glass, heart] = how === 'dead' ? ['k', 'q', 'K'] : how === 'white' ? ['y', 'l', 'l'] : ['a', 'y', 'l'];
		block(g, palette.k!, x - 1, y - 2, 3, 2);
		block(g, palette[rim]!, x - 2, y, 5, 5);
		block(g, palette[rim]!, x - 1, y + 5, 3, 1);
		block(g, palette[glass]!, x - 1, y, 3, 5);
		block(g, palette[heart]!, x - (how === 'dead' ? 0 : 1), y + 1, how === 'dead' ? 1 : how === 'white' ? 3 : 2, how === 'dead' ? 3 : 3);
	};
	/** A lid with a knob on it, the kind that's whipped off. */
	const lid = (x: number, y: number) => {
		for (let i = 0; i < 9; i++) { const half = Math.round(LID.wide / 2 * Math.sqrt(1 - ((8 - i) / 9) ** 2)); block(g, palette.k!, x - half - 1, y - 10 + i, half * 2 + 2, 1); if (i) { block(g, palette.g!, x - half, y - 10 + i, half * 2, 1); block(g, palette.w!, x - half + 2, y - 10 + i, 3, 1); block(g, palette.G!, x + half - 4, y - 10 + i, 4, 1); } }
		block(g, palette.k!, x - LID.wide / 2 - 2, y - 1, LID.wide + 4, 2);
		block(g, palette.k!, x - 2, y - 13, 4, 3);
		block(g, palette.y!, x - 1, y - 12, 2, 1);
	};
	return {
		floor(s, here) {
			// It lights up the floor as far out as the sparks will get, on the side they'll go.
			const { part, now } = here, t = tableOf(s, part);
			if (!t) return;
			const wide = (t.box![2] - t.box![0]) / part.places, [, top, , bottom] = t.box!, deep = part.blows.goes;
			g.save();
			for (const { n, way } of now.going) for (let i = 0; i < CAST.rows; i++) {
				g.globalAlpha = (white(s, here, n) ? CAST.bright : CAST.dim) * (1 - i / CAST.rows * 0.6);
				const from = Math.round(i * deep / CAST.rows), to = Math.round((i + 1) * deep / CAST.rows);
				block(g, palette.a!, t.box![0] + n * wide, way > 0 ? bottom + from : top - to, Math.ceil(wide), to - from);
			}
			g.restore();
		},
		stands(s, here) {
			const { part, now } = here, t = tableOf(s, part);
			if (!t) return [];
			const all: [number, () => void][] = [[t.y + 0.1, () => {
				const wide = (t.box![2] - t.box![0]) / part.places, cloth = sprites.still('things', t.kind, 'whole', false, 'dim'), last = part.places * STRING.many - 1, sag = (i: number) => t.y - STRING.up + Math.round(STRING.sags * Math.abs(Math.sin(Math.PI * i / STRING.many)));
				for (let n = 0; n < part.places; n++) {
					const x = Math.round(placeAt(part, t, n)), on = now.left[n]! > 0, pic = sprites.still('things', part.things[n % part.things.length]!, on ? 'whole' : 'spent', false, on ? 'plain' : 'dim');
					// With nothing on there the cloth's as dark as the rest of the room.
					if (!on) { const from = Math.round(n * wide), over = Math.round((n + 1) * wide) - from; g.drawImage(cloth.image, from, 0, over, cloth.image.height, Math.round(t.x) + cloth.x + from, Math.round(t.y) + cloth.y, over, cloth.image.height); }
					g.drawImage(pic.image, x + pic.x, t.y - TOP + pic.y);
				}
				for (let i = 0; i < last * STRING.wide; i++) block(g, palette.k!, t.box![0] + (i / STRING.wide + 0.5) * wide / STRING.many, sag(i / STRING.wide + 0.5) - 2, 1, 1);
				for (let n = 0; n < part.places; n++) {
					const x = Math.round(placeAt(part, t, n)), lit = Math.ceil(now.left[n]! / part.lasts * STRING.many);
					for (let i = 0; i < STRING.many; i++) bulb(Math.round(t.box![0] + (n * STRING.many + i + 0.5) * wide / STRING.many), sag(n * STRING.many + i + 0.5), i >= lit ? 'dead' : white(s, here, n) ? 'white' : 'lit');
					if (!now.coming.includes(n)) continue;
					const since = part.warns - now.next, up = calm ? 0 : LID.from * (1 - clamp(since / LID.takes, 0, 1)) ** 2 + LID.from * clamp(1 - now.next / LID.off, 0, 1);
					lid(x, t.y - TOP - Math.round(up));
				}
			}]];
			const from = s.fight.things.find((o) => o.kind === part.from);
			if (from && now.coming.length) all.push([from.y + 0.1, () => { const pic = sprites.still('things', from.kind, 'lit'); g.drawImage(pic.image, Math.round(from.x) + pic.x, Math.round(from.y) + pic.y); }]);
			for (const { x, y, vx, vy } of now.sparks) all.push([y + 0.2, () => {
				// A hot bit of a bulb with a tail, as high off the floor as the bulbs were.
				for (let i = 3; i >= 0; i--) block(g, palette[i > 2 ? 'O' : i ? 'o' : 'y']!, x - vx * i * 0.03 - 1, y - vy * i * 0.03 - 5, i > 1 ? 2 : 3, i > 1 ? 2 : 3);
				block(g, palette.l!, x - 1, y - 5, 2, 2);
			}]);
			return all;
		},
		lights(s, here) {
			const { part, now } = here, t = tableOf(s, part), from = s.fight.things.find((o) => o.kind === part.from);
			if (!t) return [];
			return [
				...now.left.flatMap((left, n): [number, number, number][] => (left > 0 ? [[placeAt(part, t, n), t.y - TOP / 2, LIGHT.least + (LIGHT.most - LIGHT.least) * left / part.lasts]] : [])),
				...now.sparks.map(({ x, y }): [number, number, number] => [x, y - 3, LIGHT.spark]),
				...(from && now.coming.length ? [[from.x, from.y - 12, LIGHT.kitchen] as [number, number, number]] : [])
			];
		}
	};
};
