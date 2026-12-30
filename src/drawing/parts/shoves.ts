import { type Cart, type Doing, paths, rocks } from '../../rules/parts/shoves.ts';
import { TILT } from '../../rules/surroundings.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Carts, and what comes off them when they hit something.

/** How far one goes for its wheel to look the way it does in the next drawing. */
const TURNS = 2.6;
/** How long what falls off one is in the air, how fast it goes and how high, and how many. */
const FALLS = { lasts: 0.55, out: 46, up: 30, many: 5 };
/** Dots along the way one's about to be shoved, the way growth shows where it's about to rush. */
const DOTS = { apart: 9, first: 6 };

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind }) => {
	const { palette } = art, spills: { sound: string; x: number; y: number; at: number; load: number }[] = [];
	let time = 0;
	/** What each one has on it, and the color that is. */
	const loads = (thing: string) => [...new Set(Object.keys(art.things[thing]!.frames).map((name) => name.split('-')[0]!))], colors = ['o', 'y', 'e', 'c'];
	const cart = (s: Parameters<typeof behind>[0], { part }: Doing, c: Cart, i: number, shaking: number) => {
		const all = loads(part.thing), turn = ((Math.floor(c.x / TURNS) % 3) + 3) % 3 + 1, { image } = sprites.still('things', part.thing, `${all[i % all.length]}-${turn}`);
		const beat = Math.floor(s.fight.time * (calm ? 4 : 16)) % 2, rock = shaking > 0 ? (beat ? 1 : -1) : 0, foot = Math.round(c.y + part.wide / 2 / TILT), x = Math.round(c.x - image.width / 2) + (calm ? 0 : rock);
		g.globalAlpha = 0.4;
		oval(g, '#04161b', c.x, foot - 1, part.long / 2 + 4, 4);
		g.globalAlpha = 1;
		// Everything on it jumps, and it lifts at the end that's being leaned on.
		g.drawImage(image, x, foot - image.height + 1 - (shaking > 0 && beat ? 1 : 0));
		behind(s, { x: c.x, y: foot }, image);
		if (!c.rolls || calm) return;
		const way = Math.sign(c.speed);
		for (let k = 0; k < 4; k++) { const far = 6 + ((s.fight.time * 60 + k * 11) % 26); block(g, palette.s!, c.x - way * (part.long / 2 + far), foot - 2 - (k % 3) * 3, 5 - far / 8, 1); }
	};
	return {
		/** Something comes off it whenever it stops short. */
		happen(h) { if (h.type === 'sound') spills.push({ sound: h.sound, x: h.x, y: h.y, at: -1, load: 0 }); },
		floor(s, here) {
			({ time } = s.fight);
			for (const { cart: c, way, to, left } of paths(s, here)) {
				if (c.rolls && here.now.carts.includes(c) && left <= 0) continue;
				const { long, wide } = here.part, end = to + way * long / 2, set = left < here.part.takes * 0.4;
				for (let x = c.x + way * (long / 2 + DOTS.first); (end - x) * way > 0; x += way * DOTS.apart) for (const side of [-1, 1]) block(g, set ? '#ffffff' : palette.P!, x, c.y + side * (wide / 2 / TILT - 1), 2, 1);
			}
		},
		stands(s, here) {
			const { carts } = here.now, all: [number, () => void][] = carts.map((c, i) => [c.y + here.part.wide / 2 / TILT, () => cart(s, here, c, i, rocks(c) ? c.pressed / here.part.takes : 0)]);
			for (const o of spills) if (o.at < 0) Object.assign(o, { at: time, load: o.sound === here.part.sounds?.over ? carts.findIndex((c) => Math.abs(c.x - o.x) < 4 && c.y === o.y) : -1 });
			for (const o of spills.filter((o) => o.load >= 0 && time - o.at < FALLS.lasts)) all.push([o.y + 40, () => {
				const t = (time - o.at) / FALLS.lasts;
				for (let k = 0; k < FALLS.many; k++) { const out = (k - (FALLS.many - 1) / 2) * FALLS.out / 2 * t, up = FALLS.up * 4 * t * (1 - t) * (0.6 + (k * 37 % 10) / 25); block(g, palette.k!, o.x + out - 2, o.y - 14 - up + t * 20, 4, 4); block(g, palette[colors[o.load % colors.length]!]!, o.x + out - 1, o.y - 13 - up + t * 20, 2, 2); }
			}]);
			while (spills.length && time - spills[0]!.at >= FALLS.lasts) spills.shift();
			return all;
		}
	};
};
