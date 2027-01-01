import { type Doing, halves, pieceOf, type Loose, path, SETS } from '../../rules/parts/trundles.ts';
import { note } from '../../art/grids.ts';
import type { Sim } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';
import type { Sprite } from '../sprites.ts';

// What's loose in the room, while it's on its way. Standing still it's only a thing, and things.ts draws that.

/** Dots along both sides of the way it's about to go. */
const DOTS = { apart: 10, first: 5 };
/** How long it shows each way round when it spins, and how far it goes for the next one. */
const SPINS = 0.07, TURNS = 16;
/** What flies off it when it hits something: for how long, how far, and from how high up. */
const BONK = { lasts: 0.24, out: 15, up: 16 };
/** Lines behind one that's going faster than this. */
const FAST = 150;

export const draw: Draw<Doing> = ({ g, art: { palette, things }, sprites, calm, behind }) => {
	const bonks: { x: number; y: number; at: number }[] = [];
	let heard: { sound: string; x: number; y: number }[] = [], time = 0;
	/** Which of its drawings it is now, and whether it's the other way round. One with only `whole` and `rolling` leans the way it's going. */
	const look = ({ part }: Doing, o: Loose): Sprite => {
		const { thing, bounces } = pieceOf(part, o), { frames } = things[thing]!;
		if (!bounces) return sprites.still('things', thing, frames.rolling && o.is === 'goes' ? 'rolling' : 'whole', o.way.x < 0);
		const nth = (o.is === 'warns' ? calm ? 0 : Math.floor(time / SPINS) : Math.floor((o.x + o.y * 2) / TURNS) + 400) % 4;
		return sprites.still('things', thing, ['whole', 'side', 'back', 'side'][nth]!, nth === 3);
	};
	const goes = (s: Sim, here: Doing, o: Loose) => {
		const piece = pieceOf(here.part, o), { long, deep } = halves(piece), pic = look(here, o), foot = Math.round(o.y + deep), x = Math.round(o.x), way = o.way.x < 0 ? -1 : 1;
		g.globalAlpha = 0.4;
		oval(g, '#04161b', x, foot - 1, long + 3, 4);
		g.globalAlpha = 1;
		g.drawImage(pic.image, x + pic.x, foot + pic.y - (o.is === 'goes' && !calm && Math.floor(o.x / 9) % 3 === 0 ? 1 : 0));
		behind(s, { x, y: foot }, pic.image, note(things[piece.thing]!.notes, 'thin', 0));
		if (calm || o.is !== 'goes' || o.speed < FAST) return;
		for (let k = 0; k < 5; k++) { const far = 5 + ((time * 90 + k * 13) % 30); block(g, palette.s!, x - way * (long + far) - (way < 0 ? 0 : 7), foot - 4 - k * 6, 7 - far / 6, 1); }
	};
	return {
		happen(h) { if (h.type === 'sound') heard.push(h); },
		floor(s, here) {
			({ time } = s.fight);
			const ends = new Set(here.part.has.map(({ sounds }) => sounds?.over));
			for (const h of heard) if (ends.has(h.sound)) bonks.push({ x: h.x, y: h.y, at: time });
			heard = [];
			while (bonks.length && time - bonks[0]!.at > BONK.lasts) bonks.shift();
			for (const o of here.now.all) {
				const piece = pieceOf(here.part, o), way = path(s, here, o);
				if (!way || piece.slides || o.is === 'goes') continue;
				const { long, deep } = halves(piece), color = o.sure && o.left < SETS ? '#ffffff' : palette.P!, across = Math.abs(way.way.x) * deep + Math.abs(way.way.y) * long;
				for (let far = DOTS.first + long; far < way.far + long; far += DOTS.apart) for (const side of [-1, 1]) block(g, color, o.x + way.way.x * far - way.way.y * side * across, o.y + way.way.y * far + way.way.x * side * across, 2, 1);
			}
		},
		stands(s, here) {
			return here.now.all.flatMap((o): [number, () => void][] => {
				const piece = pieceOf(here.part, o), { deep } = halves(piece);
				if (o.id === null) return [[o.y + deep, () => goes(s, here, o)]];
				return o.stuck.length ? [[o.y + deep + 0.05, () => {
					for (const { x, up, spat } of o.stuck) {
						const at = Math.round(o.x) + x, y = Math.round(o.y + deep) - up;
						if (spat) { block(g, palette.d!, at - 2, y - 2, 5, 4); block(g, palette.P!, at - 1, y - 2, 3, 3); block(g, palette.P!, at, y + 1, 1, 3); } else { block(g, palette.k!, at - 1, y - 1, 3, 3); block(g, palette.g!, at - 1, y - 1, 2, 2); }
					}
				}]] : [];
			});
		},
		glow() {
			for (const { x, y, at } of bonks) {
				const age = (time - at) / BONK.lasts;
				if (age >= 0) for (let k = 0; k < 6; k++) { const turn = Math.PI * (1 + k / 5), far = 6 + age * BONK.out, px = x + Math.cos(turn) * far * 1.4, py = y - BONK.up + Math.sin(turn) * far; block(g, palette.k!, px - 1, py - 1, 4, 4); block(g, palette[k % 2 ? 'y' : 'w']!, px, py, 2, 2); }
			}
		},
		lights(_, here) { return here.now.all.filter((o) => o.is !== 'rests').map(({ x, y }): [number, number, number] => [x, y - 14, 34]); }
	};
};
