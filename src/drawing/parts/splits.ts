import type { Arm, Doing } from '../../rules/parts/splits.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The gates at a crossing: the lights on their posts, the arms on the way down, and the lamps along them that go out one by one till they're up.

/** How high up its post an arm turns, how much of a turn it is from up to down, and how long it takes each way. It's flung up. */
const HIGH = 17, TURN = 1.48, FALLS = 1.1, FLUNG = 0.22;
/** How long each of its stripes is, how far apart its pickets are, and how many lamps it has. */
const STRIPE = 12, PICKETS = 7, LAMPS = 5;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	/** How far down it is, from 0 to 1. */
	const down = ({ part, now }: Doing): number => (now.is === 'down' ? 1 : now.is === 'ringing' ? Math.max(0, 1 - now.left / FALLS) ** 2 : Math.max(0, 1 - (part.open - now.left) / FLUNG) * (part.open - now.left < FLUNG ? 1 : 0));
	const arm = ({ x, y, to }: Arm, far: number, left: number): void => {
		const long = Math.abs(to - x) - 2, way = Math.sign(to - x), turn = (1 - far) * TURN, cos = Math.cos(turn) * way, sin = Math.sin(turn), at = (d: number) => [x + cos * d, y - HIGH - sin * d] as const;
		// Boards hang off it, so nothing gets under without ducking. They fold up against it as it goes.
		if (far > 0.5) for (let d = 14; d < long; d += PICKETS) { const [px, py] = at(d), deep = Math.round((HIGH - 3) * (far - 0.5) * 2); block(g, palette.k!, px - 1, py, 3, deep + 1); block(g, palette.m!, px, py, 1, deep); }
		for (const [wide, edge] of [[6, true], [4, false]] as const) for (let d = -12; d < long; d += 1) { const [px, py] = at(d); block(g, edge ? palette.k! : d < 6 ? palette.G! : Math.floor(d / STRIPE) % 2 ? palette.o! : palette.w!, px - wide / 2, py - wide / 2, wide, wide); }
		for (let i = 0; i < LAMPS; i++) { const [px, py] = at(long * (i + 0.7) / LAMPS), lit = far >= 1 && i < Math.ceil(left * LAMPS); block(g, palette.k!, px - 3, py - 4, 6, 8); block(g, palette[lit ? 'a' : 'A']!, px - 2, py - 3, 4, 6); if (lit) block(g, palette.w!, px - 1, py - 2, 2, 3); }
	};
	return {
		stands({ fight }, here) {
			const { part, now } = here, off = rests(fight), far = off ? 0 : down(here), left = now.is === 'down' ? now.left / part.shut : 1;
			const lit = off || now.is === 'up' ? 'whole' : calm || Math.floor(fight.time * 3) % 2 ? 'left' : 'right';
			return part.arms.map((a): [number, () => void] => [a.y + 0.1, () => {
				const { image, x, y } = sprites.still('things', part.post, lit);
				g.drawImage(image, Math.round(a.x) + x, Math.round(a.y) + y);
				arm(a, far, left);
			}]);
		},
		lights: ({ fight }, here) => here.part.arms.flatMap((a): [number, number, number][] => [[a.x, a.y - 34, here.now.is === 'up' || rests(fight) ? 26 : 48], ...(here.now.is === 'down' && !rests(fight) ? Array.from({ length: LAMPS }, (_, i): [number, number, number] => [a.x + (a.to - a.x) * (i + 0.7) / LAMPS, a.y - HIGH, 34]) : [])])
	};
};
