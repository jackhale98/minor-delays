import type { Doing } from '../../rules/parts/blinks.ts';
import { sliding, spotOf, told } from '../../rules/parts/blinks.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rough: a row of portraits. The real ones blink, a plain one swings when it's hit, and when two swap it's their eyes that slide along the wall.

const WIDE = 30, HIGH = 34, EYES = 13;
/** How often a real one blinks, for how long, and how long a plain one swings. */
const BLINK = { every: 2.6, shut: 0.24 }, SWINGS = 0.6;
/** How dark it gets while they're at it. */
const DARK = 0.5;
/** How much wall is above them on the smallest phone. The Pause button comes down that far. */
const PAUSE = 36;

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	const struck = new Map<number, number>();
	let time = 0;
	const empty = (x: number, y: number) => { block(g, palette.k!, x - WIDE / 2, y + 2 - HIGH, WIDE, HIGH); block(g, palette.Y!, x - WIDE / 2 + 1, y + 3 - HIGH, WIDE - 2, HIGH - 2); block(g, palette.N!, x - WIDE / 2 + 5, y + 7 - HIGH, WIDE - 10, HIGH - 10); block(g, palette.E!, x - WIDE / 2 + 5, y - 9, WIDE - 10, 6); };
	const eyes = (x: number, y: number) => { for (const side of [-6, 2]) { block(g, palette.k!, x + side - 1, y - 1, 6, 7); block(g, palette.w!, x + side, y, 4, 5); block(g, palette.k!, x + side + 1, y + 2, 2, 2); } };
	/** The lamp over one, and what it throws on the picture. */
	const lamp = (x: number, y: number, on: boolean) => { block(g, palette.k!, x - 7, y - 4, 14, 5); block(g, on ? palette.w! : palette.Y!, x - 6, y - 3, 12, 3); };
	return {
		happen(h) { if (h.type === 'hit') struck.set(h.id, time); },
		reads: ({ fight }, { part }) => fight.top - part.up + 2 - HIGH - PAUSE,
		wall(s, { part, now }) {
			time = s.fight.time;
			part.at.forEach((_, i) => { if (rests(s.fight) || !now.in.some((o) => o.frame === i)) { const { x, y } = spotOf(s.fight, part, i); empty(x, y); } });
			part.at.forEach((_, i) => { const { x, y } = spotOf(s.fight, part, i); lamp(x, y + 2 - HIGH, now.lit === i); });
		},
		looks({ fight }, here, e) {
			if (!here.now.in.some(({ id }) => id === e.id)) return null;
			if (sliding(here, e)) return { look: 'plain', as: 'blank' };
			const since = fight.time - (struck.get(e.id) ?? -9), knows = told(here, e);
			if (knows && !e.nest) return { look: 'plain', as: 'crooked' };
			if (!calm && since < SWINGS) return { look: 'plain', as: Math.floor(since * 8) % 2 ? 'left' : 'right' };
			if (e.nest && (fight.time + e.id * 0.83) % BLINK.every < BLINK.shut) return { look: 'plain', as: 'blink' };
			return { look: 'plain', as: knows ? 'hurt' : 'move1' };
		},
		bare: (_, { now }, e) => now.in.some(({ id }) => id === e.id),
		glow({ fight }, { part, now }) {
			if (now.lit >= 0) { const { x, y } = spotOf(fight, part, now.lit); lamp(x, y + 2 - HIGH, true); g.globalAlpha = 0.3; g.fillStyle = '#fff3b0'; g.beginPath(); g.moveTo(x - 6, y + 2 - HIGH); g.lineTo(x + 6, y + 2 - HIGH); g.lineTo(x + 18, y + 6); g.lineTo(x - 18, y + 6); g.fill(); g.globalAlpha = 1; }
			if (now.is === 'hang') return;
			const dark = now.is === 'dip' ? DARK * (1 - now.left / part.dips) : DARK * Math.min(1, now.left / 0.3);
			g.globalAlpha = dark;
			block(g, palette.k!, -200, -200, fight.width + 400, 800);
			g.globalAlpha = 1;
			if (now.is !== 'slide') return;
			const part01 = 1 - now.left / part.slides, on = part01 * part01 * (3 - 2 * part01), at = (id: number) => spotOf(fight, part, now.in.find((o) => o.id === id)?.frame ?? 0);
			for (const [a, b] of now.swaps) for (const [from, to, way] of [[at(a), at(b), -1], [at(b), at(a), 1]] as const) eyes(Math.round(from.x + (to.x - from.x) * on), Math.round(from.y + 2 - HIGH + EYES + Math.sin(on * Math.PI) * 9 * way * Math.sign(at(b).x - at(a).x)));
		},
		lights: ({ fight }, { part }) => part.at.map((x): [number, number, number] => [x, fight.top - part.up - 14, 34])
	};
};
