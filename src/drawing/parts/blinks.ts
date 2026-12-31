import { note } from '../../art/grids.ts';
import type { Doing } from '../../rules/parts/blinks.ts';
import { sliding, spotOf, told } from '../../rules/parts/blinks.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank, glow, type Look, type Sprite } from '../sprites.ts';

// A row of portraits. Each frame keeps its own picture, and who's sitting in it is the same in all of them. The real ones blink, any of them swings when it's hit, and when two swap it's only their eyes that slide along the wall.

const SITS = 'sitter', HUNG = 'portraits';
/** How often a real one blinks, for how long, and how long one swings when it's hit. */
const BLINK = { every: 2.6, shut: 0.24 }, SWINGS = 0.6;
/** How far one leans when it swings, and when it's hanging crooked, for each row. */
const LEANS = { swing: 0.09, crooked: 0.24 };
/** How dark it gets while they're at it. */
const DARK = 0.5;
/** How much wall is above them on the smallest phone, for her cells to go over. */
const CELLS = 24;
/** Room for one to lean in, on every side. */
const ROOM = 8;

export const draw: Draw<Doing> = ({ g, art, sprites, calm, once }) => {
	const { palette } = art, { frames } = art.things[HUNG]!, wide = frames.whole!.rows[0]!.length, high = frames.whole!.rows.length, inner = art.enemies[SITS]!.frames.move1!.rows, edge = (wide - inner[0]!.length) / 2;
	/** How far below where one hangs the bottom of its frame is. */
	const below = edge + note(art.enemies[SITS]!.notes, 'foot', 0);
	const struck = new Map<number, number>();
	let time = 0;
	/** One picture with its frame, standing in the middle of the bottom of a bigger one. */
	const flat = (i: number, who: string, look: Look): HTMLCanvasElement => {
		const [image, to] = blank(wide + ROOM * 2, high + ROOM * 2), mid = ROOM + wide / 2, foot = ROOM + high, n = 1 + i % 7;
		/** So many rows up from the bottom of the frame. */
		const put = ({ image, x, y }: Sprite, up = 0) => to.drawImage(image, mid + x, foot - up + y), part = (name: string) => sprites.still('things', HUNG, name, false, look);
		put(part('whole'));
		if (who === 'gone') { put(part(`gone${n}`), edge); return image; }
		put(part(`seat${n}`), edge);
		put(sprites.growth({ id: SITS, sheet: art.enemies[SITS]! }, who, false, look === 'dim' ? 'plain' : look), below);
		put(part(`over${n}`), edge);
		return image;
	};
	/** The same, leaning: every row goes along a bit, and every column up or down, so nothing's blurred. That would break the frame up at every step, so the frame's drawn again round the edge of it. */
	const leant = (image: HTMLCanvasElement, lean: number): HTMLCanvasElement => {
		const { width, height } = image, [across, a] = blank(width, height), [down, d] = blank(width, height);
		for (let y = 0; y < height; y++) a.drawImage(image, 0, y, width, 1, Math.round((height / 2 - y) * lean), y, width, 1);
		for (let x = 0; x < width; x++) d.drawImage(across, x, 0, 1, height, x, Math.round((x - width / 2) * lean), 1, height);
		/** Whether that's on the picture, wherever it was before it leaned. */
		const on = (x: number, y: number) => { const row = y - Math.round((x - width / 2) * lean), column = x - Math.round((height / 2 - row) * lean); return column >= ROOM && column < ROOM + wide && row >= ROOM && row < ROOM + high; };
		const from = (far: number, x: number, y: number) => { for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) if (!on(x + i, y + j)) return true; return false; };
		// Dark, then gold, then dark again, each in the colors it had. The light's from the top left.
		for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
			if (!on(x, y) || !from(3, x, y)) continue;
			const gold = !from(1, x, y) && from(2, x, y), shaded = gold && on(x - 2, y) && on(x, y - 2) && on(x - 2, y - 2);
			d.drawImage(image, ROOM + (!gold ? 0 : shaded ? wide - 2 : 1), ROOM + 8, 1, 1, x, y, 1, 1);
		}
		return down;
	};
	const eyes = (x: number, y: number) => { for (const side of [-7, 1]) { block(g, palette.k!, x + side, y, 6, 7); block(g, palette.w!, x + side + 1, y + 1, 4, 5); block(g, palette.k!, x + side + 2, y + 3, 2, 2); } };
	return {
		happen(h) { if (h.type === 'hit') struck.set(h.id, time); },
		reads: ({ fight }, { part }) => fight.top - part.up + below - high - CELLS,
		wall(s, here) {
			const { fight } = s, { part, now } = here, over = rests(fight);
			time = fight.time;
			part.at.forEach((_, i) => {
				const { x, y } = spotOf(fight, part, i), one = over ? undefined : now.in.find((o) => o.frame === i), e = one && fight.growth.find((o) => o.id === one.id), lit = now.lit === i, foot = y + below;
				const since = time - (e ? struck.get(e.id) ?? -9 : -9), knows = !!e && told(here, e), crooked = knows && !e.nest;
				const who = !e ? 'gone' : sliding(here, e) ? 'blank' : e.nest && (time + e.id * 0.83) % BLINK.every < BLINK.shut ? 'blink' : knows && e.nest ? 'hurt' : 'move1';
				const lean = crooked ? LEANS.crooked : !calm && since < SWINGS ? LEANS.swing * (Math.floor(since * 8) % 2 ? -1 : 1) : 0, look: Look = since < 0.07 ? 'struck' : over || lit ? 'plain' : 'dim';
				const image = once(part, `${i} ${who} ${look} ${lean}`, () => { const made = flat(i, who, look); return lean ? leant(made, lean) : made; });
				g.drawImage(image, Math.round(x - wide / 2) - ROOM, foot - high - ROOM);
				const small = (name: string, left: number, up: number) => { const { image, x: off, y: down } = sprites.still('things', HUNG, name, false, over || lit ? 'plain' : 'dim'); g.drawImage(image, Math.round(x) + left + off, foot - up + down); };
				small(lit ? 'lamp-on' : 'lamp', 0, high);
				small('card', wide / 2 + 3, 13);
			});
		},
		// The wall has all of them on it already, behind whoever climbs down.
		looks: (_, { now }, e) => (now.in.some(({ id }) => id === e.id) ? { look: 'plain', as: 'behind' } : null),
		bare: (_, { now }, e) => now.in.some(({ id }) => id === e.id),
		glow(s, here) {
			const { fight } = s, { part, now } = here;
			if (rests(fight)) return;
			if (now.lit >= 0) {
				const { x, y } = spotOf(fight, part, now.lit), top = y + below - high;
				g.save();
				g.globalAlpha = 0.16;
				for (let j = 0; j < high + 8; j++) block(g, palette.w!, Math.round(x) - 8 - Math.floor(j / 4), top + j, 16 + Math.floor(j / 4) * 2, 1);
				g.globalAlpha = 0.3;
				g.drawImage(glow(palette.a!, 20), Math.round(x) - 20, top - 20);
				g.restore();
			}
			// It gets dark, and then all there is to see is eyes.
			const far = now.is === 'dip' ? 1 - now.left / part.dips : now.is === 'slide' ? Math.min(1, now.left / 0.3) : 0;
			if (far > 0) { g.save(); g.globalAlpha = DARK * far; g.fillStyle = palette.k!; g.fillRect(0, fight.top - 120, fight.width, 400); g.restore(); }
			// Those of whoever's staying, in the same dark as everything else, and those of whoever isn't.
			const gone = now.is === 'slide' ? 1 - now.left / part.slides : 0;
			for (const two of now.swaps) for (const [a, b, way] of [[two[0], two[1], -1], [two[1], two[0], 1]] as const) {
				const from = now.in.find((o) => o.id === a), to = now.in.find((o) => o.id === b);
				if (!from || !to || now.is !== 'slide') continue;
				const one = spotOf(fight, part, from.frame), other = spotOf(fight, part, to.frame), eased = gone * gone * (3 - 2 * gone);
				eyes(Math.round(one.x + (other.x - one.x) * eased), Math.round(one.y + (other.y - one.y) * eased + below - high + edge + 11 + Math.sin(gone * Math.PI) * 9 * way * Math.sign(part.at[now.in.find((o) => o.id === two[1])!.frame]! - part.at[now.in.find((o) => o.id === two[0])!.frame]!)));
			}
		},
		lights: ({ fight }, { part }) => part.at.map((x): [number, number, number] => [x, fight.top - part.up - 14, 34])
	};
};
