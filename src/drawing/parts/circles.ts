import { beside, Course } from '../../rules/course.ts';
import { ahead, type Doing } from '../../rules/parts/circles.ts';
import type { Fight } from '../../rules/state.ts';
import { TILT } from '../../rules/surroundings.ts';
import { block, dice } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { tallest } from '../rooms.ts';
import { blank } from '../sprites.ts';

/** How far each rail is from the middle of the track, on the floor. */
const GAUGE = 8;
/** How far past each end of a room the picture can scroll, and how far into the dark there something on rails still shows. */
const PAST = 150, MOUTH = 8;
/** Where it's drawn, and whether it's going left. */
interface Side { x: number; y: number; left: boolean }

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind, once }) => {
	const { palette } = art;
	/** Rails set in small stones, all the way round, and out past both ends of the room as far as the picture scrolls. Past the wall it's too dark to see more than the bed. */
	const rails = (fight: Fight, { part }: Doing, inside: boolean) => once(part, inside ? 'rails' : 'rails past the wall', () => {
		const [image, g] = blank(fight.width + PAST * 2, tallest(fight.bottom)), c = Course.of(part.around), rail = inside ? 'g' : 'q';
		const stone = (x: number, y: number) => { const row = y >> 2, along = x + (row & 1) * 4; return y % 4 === 3 || along % 8 === 7 ? 'k' : ((along >> 3) * 5 + row * 3) % 7 ? 'b' : 'B'; };
		const all = (off: number, down: number, color: string | ((x: number, y: number) => string)) => { for (let far = 0; far < c.length; far += 0.4) { const { x, y } = beside(c, far, off); if (!inside || (y > fight.top && x >= 0 && x < fight.width)) { const at = [Math.round(x), Math.round(y + down)] as const; block(g, palette[typeof color === 'string' ? color : color(...at)]!, at[0] + PAST, at[1], 1, 1); } } };
		for (let off = -part.wide / 2 - 1; off <= part.wide / 2 + 1; off += 0.8) all(off, 0, inside ? stone : Math.abs(off) > part.wide / 2 ? 'k' : 'K');
		for (const side of [-GAUGE, GAUGE]) { all(side, 1, 'k'); if (inside) all(side, -1, 'k'); all(side, 0, rail); }
		return image;
	});
	/** How far along the room it is, seen from the side: on the way round behind the wall, and in front of it. Neither, if it isn't on that side at all. */
	const sides = ({ part, now: { at } }: Doing, width: number): Side[] => {
		const c = Course.of(part.around), [left, top, right, bottom] = part.around, middle = (left + right) / 2, from = (far: number) => c.wrap(at - far + c.length / 2) - c.length / 2, half = c.straight / 2;
		return ([[middle + from(half), top, part.way < 0], [middle - from(c.length / 2 + half), bottom, part.way > 0]] as const).flatMap(([x, y, left]) => (x > -part.long && x < width + part.long ? [{ x, y: Math.round(y + part.wide / 2 / TILT), left }] : []));
	};
	/** Draws it as far as the ends of the room, where it goes into the dark. */
	const car = (fight: Fight, { part, now }: Doing, { x, y, left }: Side) => {
		const { image } = sprites.still('things', part.thing, now.going < 1 ? 'whole' : `grown${!calm && Math.floor(fight.time * 3) % 2 ? 2 : 1}`, left);
		g.save();
		g.beginPath();
		g.rect(-MOUTH, 0, fight.width + MOUTH * 2, y + 1);
		g.clip();
		g.drawImage(image, Math.round(x - image.width / 2), y - image.height + 1);
		g.restore();
		return image;
	};
	/** The wire over the rails, on rods from the ceiling. The growth's all along it, for as long as there's any. */
	const wire = (fight: Fight, { part, now: { going, at } }: Doing, high: number) => {
		const y = Math.round(part.around[3] + part.wide / 2 / TILT) - high + 1;
		for (let x = 90; x < fight.width; x += 112) { block(g, palette.k!, x, 0, 1, y); block(g, palette.k!, x - 2, y - 3, 5, 3); block(g, palette.O!, x - 1, y - 2, 3, 1); }
		block(g, palette.k!, 0, y, fight.width, 1);
		block(g, palette.C!, 0, y + 1, fight.width, 1);
		if (going < 1) return;
		const roll = dice('wire');
		for (let x = 6; x < fight.width - 6; x += 9 + roll() * 34) { const tall = 1 + Math.floor(roll() * 3), pulse = !calm && ((x + at * 0.6) % 90 + 90) % 90 < 10; const wide = 4 + roll() * 12; block(g, palette[pulse ? 'P' : 'p']!, x, y - 1, wide, 2); block(g, palette.d!, x + 1, y + 1, wide - 2, 1); if (roll() < 0.4) block(g, palette.d!, x + 2, y + 1, 1, tall + 2); }
	};
	return {
		past({ fight }, here) {
			const { part } = here;
			if (part.around[1] >= fight.top) return;
			block(g, palette.k!, -PAST, 0, fight.width + PAST * 2, fight.bottom + 10);
			for (let y = 6; y < part.around[1] - part.wide / 2; y += 7) for (let x = -PAST + (y % 2 ? 7 : 0); x < fight.width + PAST; x += 14) block(g, palette.K!, x, y, 12, 5);
			g.drawImage(rails(fight, here, false), -PAST, 0);
			for (const side of sides(here, fight.width)) if (side.y < fight.top) car(fight, here, side);
		},
		laid({ fight }, here) {
			const { part, now } = here, c = Course.of(part.around), far = ahead(part);
			g.drawImage(rails(fight, here, true), -PAST, 0);
			if (now.going < 1) return;
			// Its lamp on the rails, as far ahead as it warns. They blink if she's on them.
			const on = !now.told || calm || Math.floor(fight.time * 10) % 2 === 0;
			for (let off = part.long / 2; off < far; off += 0.5) for (const side of [-GAUGE, GAUGE]) {
				const { x, y } = beside(c, now.at + off * part.way, side);
				if (y < fight.top || x < 0 || x > fight.width) continue;
				g.globalAlpha = 1 - 0.65 * off / far;
				block(g, palette[on ? 'a' : 'w']!, x, y, 1, now.told ? 2 : 1);
			}
			g.globalAlpha = 1;
		},
		stands(s, here) {
			const { fight } = s, side = sides(here, fight.width).find((r) => r.y > fight.top), y = Math.round(here.part.around[3] + here.part.wide / 2 / TILT), high = art.things[here.part.thing]!.frames.whole!.rows.length;
			return [[y - 0.5, () => wire(fight, here, high)], ...(side ? [[y, () => behind(s, { x: side.x, y }, car(fight, here, side))] as [number, () => void]] : [])];
		},
		lights({ fight }, here) {
			const { part, now } = here, c = Course.of(part.around), far = ahead(part), on = sides(here, fight.width).flatMap(({ x, y }) => [-1, -0.33, 0.33, 1].map((k): [number, number, number] => [x + k * part.long * 0.4, y - 26, 42]));
			return now.going < 1 ? on : [...on, ...Array.from({ length: 9 }, (_, i) => c.at(now.at + (part.long / 2 + i * (far - part.long / 2) / 8) * part.way)).map((o, i): [number, number, number] => [o.x, o.y, 40 - i * 2])];
		}
	};
};
