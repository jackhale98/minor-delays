import { type Arm, type Doing, lands, TAIL } from '../../rules/parts/splits.ts';
import { rests } from '../../rules/parts.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The gates at a crossing: the lights on their posts, the arms, the lamps along those that go out one by one till they're up, and the shadows of
// where they toss everybody.

/** How high up its post an arm turns, how much of a turn it is from up to down, and how long it takes each way. It's flung up. */
const HIGH = 17, TURN = 1.5, FALLS = 1.1, FLUNG = 0.2;
/** How long each of its stripes is, how far apart the boards hanging off it are, and how many lamps it has. */
const STRIPE = 12, BOARDS = 7, LAMPS = 5;
/** For this long before they go up they shake, and there's a shadow where everybody's going. */
const SHAKES = 0.8;
/** How many times a second the lights on the posts take turns. */
const TURNS = 3;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	/** How far down they are, from 0 to 1. */
	const down = ({ now }: Doing): number => (now.is === 'down' ? 1 : now.is === 'ringing' ? Math.max(0, 1 - now.left / FALLS) ** 2 : 0);
	/** The same as they're flung up, which is only for a moment, and not the first time she comes in. */
	const up = new WeakMap<Doing, { was: boolean; since: number }>();
	const arm = ({ x, y, to }: Arm, far: number, left: number, time: number): void => {
		const long = Math.abs(to - x) - 1, way = Math.sign(to - x), turn = (1 - far) * TURN, cos = Math.cos(turn) * way, sin = Math.sin(turn), at = (d: number) => [Math.round(x + cos * d), Math.round(y - HIGH - sin * d)] as const;
		// Boards hang off it, so nothing gets under without ducking. They fold up against it as it goes.
		const hangs = Math.max(0, far - 0.5) * 2 * (HIGH - 3);
		if (hangs >= 1) for (let d = 14; d < long; d += BOARDS) { const [px, py] = at(d); block(g, palette.k!, px - 1, py, 3, hangs + 1); block(g, palette.M!, px, py, 1, hangs); }
		for (const [wide, edge] of [[6, true], [4, false]] as const) for (let d = -TAIL + 2; d < long; d++) { const [px, py] = at(d); block(g, edge ? palette.k! : d < 5 ? palette.G! : Math.floor(d / STRIPE) % 2 ? palette.o! : palette.w!, px - wide / 2, py - wide / 2, wide, wide); }
		for (let i = 0; i < LAMPS; i++) {
			const [px, py] = at(long * (i + 0.7) / LAMPS), last = Math.ceil(left * LAMPS), on = far >= 1 && i < last && (last > 1 || calm || Math.floor(time * 8) % 2 === 0);
			block(g, palette.k!, px - 3, py - 4, 6, 8);
			block(g, palette[on ? 'a' : 'A']!, px - 2, py - 3, 4, 6);
			if (on) block(g, palette.w!, px - 1, py - 2, 2, 3);
		}
	};
	const shadow = (x: number, y: number, wide: number, dark: number) => { g.globalAlpha = dark; oval(g, palette.k!, Math.round(x), Math.round(y), wide, wide * 0.32); g.globalAlpha = 1; };
	return {
		// Where they'll come down, from just before they go up.
		floor(s, here) {
			const { fight } = s, { part, now } = here;
			for (const { flung } of fight.growth) if (flung?.over) { const { to, on, takes } = flung.over; shadow(to.x, to.y, 7 + 5 * on / takes, 0.3 + 0.3 * on / takes); }
			if (now.is === 'down' && now.left < SHAKES) for (const e of fight.growth) if (now.line.includes(e.id)) { const to = lands(s, part, e); shadow(to.x, to.y, 7, 0.4 * (1 - now.left / SHAKES)); }
		},
		stands({ fight }, here) {
			const { part, now } = here, off = rests(fight), { time } = fight, seen = up.get(here) ?? { was: false, since: -1 };
			if (now.is === 'down' !== seen.was) Object.assign(seen, { was: now.is === 'down', since: time });
			up.set(here, seen);
			const flung = now.is === 'up' && seen.since >= 0 ? Math.max(0, 1 - (time - seen.since) / FLUNG) : 0, far = off ? 0 : calm ? down(here) : Math.max(down(here), flung), left = now.is === 'down' ? now.left / part.shut : 1;
			const frame = off || now.is === 'up' ? 'whole' : calm || Math.floor(time * TURNS) % 2 ? 'left' : 'right', shakes = !calm && now.is === 'down' && now.left < SHAKES && Math.floor(time * 24) % 2 ? 1 : 0;
			return part.arms.map((a): [number, () => void] => [a.y + 0.1, () => {
				const { image, x, y } = sprites.still('things', part.post, frame);
				g.drawImage(image, Math.round(a.x) + x, Math.round(a.y) + y);
				arm({ ...a, y: a.y - shakes }, far, left, time);
			}]);
		},
		lights({ fight }, { part, now }) {
			const off = rests(fight);
			return part.arms.flatMap((a): [number, number, number][] => [[a.x, a.y - 34, now.is === 'up' || off ? 26 : 48], ...(now.is === 'down' && !off ? Array.from({ length: LAMPS }, (_, i): [number, number, number] => [a.x + (a.to - a.x) * (i + 0.7) / LAMPS, a.y - HIGH, i < Math.ceil(now.left / part.shut * LAMPS) ? 36 : 20]) : [])]);
		}
	};
};
