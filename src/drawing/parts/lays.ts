import { clamp } from '../../rules/hits.ts';
import { type Doing, feeding, placeAt, reaches, tableOf } from '../../rules/parts/lays.ts';
import type { Growth, Sim, ThingHere } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// What's plugged in along a table, and the bulbs along its front. Whatever's feeding at a place is plugged into it, and wears its bulbs as they go, so she can see who's having them and how long there is left.

/** How far over the table's foot what's on it stands. */
const TOP = 21;
/** The string of bulbs along its front: how far up it is, how much it sags, how many there are to a place, how far apart, and how far the glow comes past each. */
const STRING = { up: 12, sags: 2, many: 5, wide: 9, glow: 4 };
/** Whoever's feeding wears them in an arc over its head: how far out, how high up the middle of that is, how far around it's from one to the next, and how many seconds one takes to get there. */
const WORN = { out: 13, up: 7, turn: 0.4, takes: 0.22 };
/** The cord it's on: how fast what it's having goes along, how far apart that is, and how much the cord sags. */
const CORD = { fast: 45, apart: 12, sags: 4 };
/** When it's about to blow, what's still lit goes white this many times a second. */
const FLICKERS = 7;
/** What it casts on the floor then, in how many rows, and how strong that is in each half of a flicker. */
const CAST = { rows: 6, bright: 0.5, dim: 0.2 };
/** What's on its way comes down under a lid from this far up, over this many seconds, and the lid's off this long after. */
const LID = { from: 26, takes: 0.35, wide: 24, off: 0.3 };
/** The kitchen's lit for this long before they're on again. */
const SERVES = 0.6;
/** How far the light from one goes, from when it's nearly out to when it's just been put on, from the kitchen, from a spark, and from whoever's feeding. */
const LIGHT = { least: 40, most: 78, kitchen: 60, spark: 26, eats: 34 };

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	/** Whether a place is about to blow, and whether it's in the white half of a flicker. */
	const blowing = ({ now }: Doing, n: number): boolean => now.going.some((o) => o.n === n), white = (s: Sim, here: Doing, n: number): boolean => blowing(here, n) && (calm || Math.floor(s.fight.time * FLICKERS) % 2 === 0);
	/** Whether what's coming is just about there. */
	const ready = ({ now }: Doing): boolean => now.coming.length > 0 && now.next <= SERVES;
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
	/** How many bulbs there are left at a place, and parts of one. What's stuck to it goes on having them till it blows. */
	const lights = ({ part, now }: Doing, n: number): number => { const o = now.going.find((o) => o.n === n); return Math.min(now.left[n]!, o?.stuck.length ? o.left : Infinity) / part.lasts * STRING.many; };
	const hangs = ({ part }: Doing, t: ThingHere, n: number, i: number): [number, number] => { const at = n * STRING.many + i + 0.5; return [Math.round(t.box![0] + at * (t.box![2] - t.box![0]) / part.places / STRING.many), t.y - STRING.up + Math.round(STRING.sags * Math.abs(Math.sin(Math.PI * at / STRING.many)))]; };
	/** Who's plugged in at a place. */
	const at = (s: Sim, here: Doing, t: ThingHere, n: number): Growth[] => { const o = here.now.going.find((o) => o.n === n); return o ? s.fight.growth.filter((e) => e.health > 0 && o.stuck.includes(e.id)) : here.now.left[n]! > 0 ? feeding(s, here, t, n) : []; };
	/** Plugged into what's at a place, with the bulbs it's had so far. */
	const fed = (s: Sim, here: Doing, t: ThingHere, n: number, e: Growth, which: number, of: number) => {
		const left = lights(here, n), lit = Math.ceil(left), x = Math.round(placeAt(here.part, t, n)), top = t.y - TOP - 4, to = [e.x, e.y - WORN.up] as const;
		// What it's having goes along the cord to it.
		const steps = Math.ceil(Math.hypot(to[0] - x, to[1] - top)), along = calm ? 0 : Math.floor(s.fight.time * CORD.fast);
		for (const edge of [1, 0]) for (let i = 0; i <= steps; i++) { const by = i / steps; block(g, palette[edge ? 'k' : (i - along) % CORD.apart + (i < along ? CORD.apart : 0) >= CORD.apart - 4 ? 'l' : 'o']!, x + (to[0] - x) * by - 1 - edge, top + (to[1] - top) * by + Math.sin(Math.PI * by) * CORD.sags - edge, 2 + edge * 2, 2 + edge * 2); }
		const mine = Math.floor((STRING.many - lit - 1 - which) / of), most = Math.ceil(mine / 2) * WORN.turn * Math.PI / 2;
		for (let turn = -most; mine > 0 && turn <= most; turn += 0.06) block(g, palette.o!, e.x + Math.sin(turn) * WORN.out, e.y - WORN.up - 7 - Math.cos(turn) * WORN.out, 1, 1);
		for (let i = STRING.many - 1; i >= lit; i--) {
			const had = STRING.many - 1 - i;
			if (had % of !== which) continue;
			const nth = Math.floor(had / of), turn = Math.ceil(nth / 2) * (nth % 2 ? -1 : 1) * WORN.turn * Math.PI / 2, by = i > lit || calm ? 1 : clamp((lit - left) * here.part.lasts / STRING.many / WORN.takes, 0, 1), from = hangs(here, t, n, i);
			bulb(Math.round(from[0] + (e.x + Math.sin(turn) * WORN.out - from[0]) * by), Math.round(from[1] + (e.y - WORN.up - 4 - Math.cos(turn) * WORN.out - from[1]) * by), 'lit');
		}
	};
	return {
		floor(s, here) {
			// It lights up the floor as far out as the sparks will get, on the side they'll go.
			const { part, now } = here, t = tableOf(s, part);
			if (!t) return;
			const deep = part.blows.goes;
			g.save();
			for (const { n, way } of now.going) for (let i = 0; i < CAST.rows; i++) {
				g.globalAlpha = (white(s, here, n) ? CAST.bright : CAST.dim) * (1 - i / CAST.rows * 0.6);
				const from = Math.round(i * deep / CAST.rows), to = Math.round((i + 1) * deep / CAST.rows), [left, top, right, bottom] = reaches(part, t, { n, way });
				block(g, palette.a!, Math.round(left), way > 0 ? top + from : bottom - to, Math.round(right) - Math.round(left), to - from);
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
					const x = Math.round(placeAt(part, t, n)), lit = Math.ceil(lights(here, n));
					for (let i = 0; i < STRING.many; i++) bulb(...hangs(here, t, n, i), i >= lit ? 'dead' : white(s, here, n) ? 'white' : 'lit');
					if (!now.coming.includes(n)) continue;
					const since = part.warns - now.next, up = calm ? 0 : LID.from * (1 - clamp(since / LID.takes, 0, 1)) ** 2 + LID.from * clamp(1 - now.next / LID.off, 0, 1);
					lid(x, t.y - TOP - Math.round(up));
				}
			}]];
			for (let n = 0; n < part.places; n++) {
				const who = at(s, here, t, n);
				who.forEach((e, i) => all.push([Math.max(e.y, t.y) + 0.15, () => fed(s, here, t, n, e, i, who.length)]));
			}
			const from = s.fight.things.find((o) => o.kind === part.from);
			if (from && ready(here)) all.push([from.y + 0.1, () => { const pic = sprites.still('things', from.kind, 'lit'); g.drawImage(pic.image, Math.round(from.x) + pic.x, Math.round(from.y) + pic.y); }]);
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
				...now.left.flatMap((_, n) => at(s, here, t, n)).map(({ x, y }): [number, number, number] => [x, y - WORN.up, LIGHT.eats]),
				...now.sparks.map(({ x, y }): [number, number, number] => [x, y - 3, LIGHT.spark]),
				...(from && ready(here) ? [[from.x, from.y - 12, LIGHT.kitchen] as [number, number, number]] : [])
			];
		}
	};
};
