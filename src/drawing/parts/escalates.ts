import { rests } from '../../rules/parts.ts';
import { type Doing, FLAT, long, loose, on, riding } from '../../rules/parts/escalates.ts';
import type { ThingHere } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A moving staircase: its steps, whoever's on it, and the wedge that stops it.

/** How long one step is, how far above the middle of it its back edge is, and how far short of the end of the stairs the last of them goes under the floor. */
const STEP = 13, BACK = 5, UNDER = FLAT - 2;
/** Where the sign on its side goes, from the bottom of its foot, and how wide the part of the drawing past each end of the stairs is. */
const SIGN = { x: 76, y: 1 }, PAST = 6;
/** Where the wedge lies when she isn't using it, and where it's jammed in, from the end of the stairs. How often it shows it's worth using, and how far and how long it flies when it comes out. It bounces from then until it can be used again, about this long each time. It starts out higher than she is, or she'd be in front of all of it, and gets lower and lower. */
const WEDGE = { lies: [13, 4], jams: [3, -5], blinks: 5, flies: 26, high: 20, takes: 0.45, hops: 0.4, bounces: 42 } as const;
/** How fast it shakes as it works loose. */
const SHAKES = 24;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	const find = (all: ThingHere[], { part }: Doing) => all.find((t) => t.kind === part.thing && t.box);
	/** Turned round if it comes down the other way. */
	const put = (kind: string, frame: string, x: number, y: number, left = false) => { const s = sprites.still('things', kind, frame, left); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	/** Seconds since it got going again. */
	const freed = ({ part, now }: Doing) => (now.cools > 0 ? part.cools - now.cools : Infinity);
	const shake = (here: Doing, time: number) => (calm || !loose(here) ? 0 : Math.floor(time * SHAKES) % 2);
	return {
		// They stand where they are, whichever kind they are.
		looks: (_, __, e) => (e.rides === undefined ? null : { look: 'plain', as: 'move1' }),
		laid({ fight }, here) {
			const t = find(fight.things, here), { part, now } = here, left = part.way < 0;
			if (!t) return;
			put(t.kind, 'back', t.x, t.y, left);
			const all = long(t.box), [l, , , bottom] = t.box!, shakes = shake(here, fight.time);
			g.save();
			g.beginPath();
			g.rect(left ? l + UNDER : l - PAST, 0, all - UNDER + PAST, bottom);
			g.clip();
			for (let far = (now.gone % STEP) - STEP; far < all; far += STEP) {
				const { x, y } = on(t.box, part.way, far + STEP / 2);
				put('escalator-step', 'whole', x, y - BACK + 9 - shakes, left);
			}
			g.restore();
		},
		stands({ fight }, here) {
			const t = find(fight.things, here), { part, now } = here;
			if (!t) return [];
			const [l, , r, bottom] = t.box!, end = part.way > 0 ? r : l, stuck = now.jammed > 0, sign = (part.way > 0 ? l : r) + part.way * SIGN.x, out = freed(here), at = ([x, y]: readonly [number, number]) => ({ x: end + part.way * x, y: bottom + y });
			const it = (x: number, y: number) => put('door-wedge', 'whole', x, y, part.way > 0);
			return [[bottom + 0.1, () => put('escalator-sign', stuck ? 'stuck' : now.cools > 0 && !rests(fight) ? 'fixed' : 'whole', sign, bottom - SIGN.y)], [bottom + 0.2, () => {
				if (stuck) { const { x, y } = at(WEDGE.jams); return it(x + shake(here, fight.time), y); }
				const { x, y } = at(WEDGE.lies);
				if (out < WEDGE.takes && !calm) { const k = out / WEDGE.takes; return it(x - part.way * (1 - k) * (WEDGE.lies[0] - WEDGE.jams[0]), y - (1 - k) * 9 - Math.sin(k * Math.PI) * WEDGE.high); }
				if (rests(fight)) return it(x, y);
				// It can't be used yet. Where it can't bounce, it isn't there until it can.
				if (now.cools > 0) {
					if (calm) return;
					const all = part.cools - WEDGE.takes, k = (out - WEDGE.takes) / all, hops = Math.max(1, Math.round(all / WEDGE.hops));
					oval(g, '#04161b', x, y, 4, 1);
					return it(x, y - 1 - Math.abs(Math.sin(k * hops * Math.PI)) * WEDGE.bounces * (1 - k * 0.7));
				}
				it(x, y);
				// Worth using, with that many of them on it.
				if (now.cools <= 0 && riding(fight).length > 1 && (calm || Math.floor(fight.time * WEDGE.blinks) % 2)) block(g, palette.w!, x - 6, y - 8, 12, 1);
			}]];
		},
		lights({ fight }, here) { const t = find(fight.things, here); return t ? [0.16, 0.42, 0.68, 0.94].map((k): [number, number, number] => { const { x, y } = on(t.box, here.part.way, long(t.box) * k); return [x, y - 8, 40]; }) : []; }
	};
};
