import type { Doing } from '../../rules/parts/crosses.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rough: plain blocks, to see how it sits.
const CAR = 190, TALL = 45, SPEED = 70;
export const draw: Draw<Doing> = ({ g, calm }) => ({
	shut: (_, { now }, e) => !!e.nest && !now.in,
	reads: () => 22,
	laid(s, { part }) {
		const { width } = s.fight, [a, b] = part.rails as [number, number], all = width + 400;
		block(g, '#d8b24a', -200, a - 2, all, 2); block(g, '#15131c', -200, a, all, b - a + 3); block(g, '#2b2835', -200, a, all, 5);
		for (let x = -200; x < width + 200; x += 9) for (const y of [a + 9, a + 26]) block(g, '#2a2420', x, y, 5, 10);
		for (const y of [a + 11, a + 17, a + 28, a + 34]) block(g, '#7d7f8c', -200, y, all, 1);
		block(g, '#8a5a3a', -200, a + 22, all, 2); block(g, '#d8b24a', -200, b + 3, all, 2);
		for (const x of part.stairs) for (const [y, up] of [[s.fight.top, 1], [s.fight.bottom - 14, 0]] as const) for (let i = 0; i < 4; i++) block(g, ['#6d6a78', '#57545f', '#43414b', '#302e37'][up ? 3 - i : i]!, x - 16, y + i * 4, 32, 4);
	},
	stands(s, { part, now }) {
		if (!now.in) return [];
		const b = part.rails[1]!, gone = part.lasts - now.left, long = CAR * 6, run = (s.fight.width + long + 60) / part.lasts, front = calm ? 0 : gone * run - long;
		return [[b + 1, () => {
			for (let i = 0; i < 6; i++) {
				const x = Math.round(front + i * (CAR + 4)), y = b - TALL;
				block(g, '#b9bcc6', x, y, CAR, TALL); block(g, '#8d909c', x, y, CAR, 4); block(g, '#b3262e', x, y + 27, CAR, 6); block(g, '#3a3944', x + 4, y + TALL - 4, CAR - 8, 4);
				for (let w = 8; w < CAR - 16; w += 26) block(g, '#ffe9a8', x + w, y + 9, 17, 13);
			}
		}]];
	},
	lights(s, { part, now }) {
		const [a, b] = part.rails as [number, number], out: [number, number, number][] = [];
		if (now.in) for (let x = 0; x <= s.fight.width; x += 60) out.push([x, a - 14, 44], [x, b + 18, 44]);
		else if (now.left < part.seen) { const near = 1 - now.left / part.seen; for (let x = s.fight.width; x > s.fight.width * (1 - near); x -= 30) out.push([x, (a + b) / 2, 26]); }
		return out;
	}
});
void SPEED;
