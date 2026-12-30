import { by, type Doing, spots } from '../../rules/parts/guesses.ts';
import type { Sim } from '../../rules/state.ts';
import { block, letter } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A star over the numbers in the floor, and which of them she's on.

/** How far down the floor from the wall the middle of a number is, and how far out the lamps round it are. */
export const NUMBER = { down: 52, wide: 27, high: 15, lamps: 18 };
/** The star, a row at a time: how far its left half goes from the middle and where it starts. */
const STAR = [[0, 0], [0, 0], [1, 0], [1, 0], [7, 0], [6, 0], [4, 0], [3, 0], [4, 0], [5, 2], [5, 4]] as const;
/** How high it goes on its way from one to the next. */
const HOP = 26;

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	const star = (x: number, y: number, color: string, edge: string) => {
		for (const [grow, ink] of [[1, edge], [0, color]] as const) STAR.forEach(([to, from], i) => {
			for (const side of [-1, 1]) block(g, palette[ink]!, Math.round(x) + (side < 0 ? -to - grow : from - grow + (from ? 0 : grow)), Math.round(y) - 6 + i - grow, to - from + 1 + grow * 2, 1 + grow * 2);
		});
	};
	/** Where it is, and how high off the floor. Nowhere while she's thinking. */
	const where = ({ fight }: Pick<Sim, 'fight'>, { part, now, left }: Doing) => {
		const r = now!, all = spots(fight, part), y = fight.top + NUMBER.down;
		if (r.doing === 'asks') return null;
		const t = left > 0 || r.doing === 'tells' || r.at === r.was ? 1 : 1 - Math.max(0, r.left) / part.hop, a = all[r.was]!, b = all[r.at]!;
		return { x: a + (b - a) * t, y, up: Math.sin(t * Math.PI) * HOP + 8 };
	};
	return {
		/** What it's down to, or a star. */
		shows(_, { part, now }) {
			const r = now!;
			return { paint: (left, top) => {
				block(g, palette.i!, left + 1, top + 1, 17, 11);
				if (r.doing === 'asks') letter(g, String(Math.min(9, Math.ceil(Math.max(0.01, Math.min(part.thinks, r.left))))), left + 9.5, top + 4, palette.y!);
				else star(left + 9, top + 6, 'y', 'O');
			} };
		},
		/** Lamps round the one she's on. They go out as her time does. */
		floor({ fight }, here) {
			const { part, now } = here, r = now!, on = r.doing === 'tells' ? r.pick : by(fight, part), won = r.doing === 'tells' && r.pick === r.at;
			if (on === null || (r.doing === 'moves' && !won)) return;
			const x = spots(fight, part)[on]!, y = fight.top + NUMBER.down;
			for (let i = 0; i < NUMBER.lamps; i++) {
				const a = (i / NUMBER.lamps - 0.25) * Math.PI * 2, lit = won ? calm || (i + Math.floor(fight.time * 14)) % 3 > 0 : i < r.left / part.thinks * NUMBER.lamps;
				block(g, palette.k!, x + Math.cos(a) * NUMBER.wide - 2, y + Math.sin(a) * NUMBER.high - 2, 4, 4);
				block(g, palette[r.doing === 'tells' && !won ? 'G' : lit ? 'y' : 'A']!, x + Math.cos(a) * NUMBER.wide - 1, y + Math.sin(a) * NUMBER.high - 1, 2, 2);
			}
		},
		stands(s, here) {
			const at = where(s, here);
			if (!at) return [];
			return [[at.y + 0.5, () => {
				g.globalAlpha = 0.35;
				block(g, palette.k!, at.x - 6, at.y - 1, 12, 3);
				g.globalAlpha = 1;
				star(at.x, at.y - at.up, 'y', 'k');
				star(at.x, at.y - at.up, 'y', 'O');
			}]];
		},
		lights(s, here) {
			const { fight } = s, { part, now } = here, at = where(s, here), on = now!.doing === 'moves' ? null : now!.pick ?? by(fight, part);
			return [...(at ? [[at.x, at.y - at.up, 44] as [number, number, number]] : []), ...(on === null ? [] : [[spots(fight, part)[on]!, fight.top + NUMBER.down, 50] as [number, number, number]])];
		}
	};
};
