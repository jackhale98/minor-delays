import { clockIn, type Doing, DROOPS, GETS, gone, stopped } from '../../rules/parts/winds.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth } from '../../rules/state.ts';
import { block, line } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { glow } from '../sprites.ts';

// The clock she winds: its hands, which we see from behind, the weight on its cable, the pendulum and the works. They all go as fast as everything else in the room does, and stop with it.

/** The middle of the dial, over the clock: how far up, and how long each hand is, tail and all. */
const DIAL = { up: 69, hands: [{ long: 27, tail: 8, wide: 2, turns: 2 }, { long: 17, tail: 5, wide: 3, turns: 2 / 12 }] };
/** They keep it about three minutes fast, so that's what it says each time it stops. */
const FAST = 3 / 60;
/** From the clock: how far along the weight hangs, how far up its cable starts, and how far up its top is just wound and run down. */
const WEIGHT = { x: -66, from: 98, high: 92, low: 62 };
/** The same for the pendulum: how long it is, how far it swings each way, and how many times it does in one winding. */
const PENDULUM = { x: 60, from: 98, long: 62, swings: 0.2, times: 9 };
/** With the lights on it just goes, this many seconds to a swing and to a turn of the long hand. */
const KEEPS = { swing: 2.4, turn: 60 };
/** How many times its wheels move on half a tooth in one winding. */
const TEETH = 70;
/** Where the crank is on it, how far it glows, and how fast that comes and goes. */
const CRANK = { x: -21, up: 15, glows: 26, beats: 5 };
/** How often what's about to drop blinks. */
const BLINKS = 7;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	const put = (kind: string, x: number, y: number, frame = 'whole') => { const s = sprites.still('things', kind, frame); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	const hung = (here: Doing, e: Growth) => here.now.hung.filter((h) => h.id === e.id).reduce((most, h) => Math.min(most, h.age), Infinity);
	return {
		wall(s, here) {
			const t = clockIn(s, here.part), { left, wound } = here.now, { runs } = here.part, on = rests(s.fight) ? s.fight.time : 0;
			if (!t) return;
			// The weight's pulled back up in the time the clock takes to get going.
			const down = 1 - left / runs, since = runs - left, hangs = since < GETS ? down + (1 - down) * (1 - since / GETS) : down, x = t.x + WEIGHT.x, top = t.y - WEIGHT.high + hangs * (WEIGHT.high - WEIGHT.low);
			block(g, palette.k!, x - 1, t.y - WEIGHT.from, 3, top - t.y + WEIGHT.from + 1);
			block(g, palette.g!, x, t.y - WEIGHT.from, 1, top - t.y + WEIGHT.from + 1);
			const w = sprites.still('things', 'clock-weight', 'whole').image;
			g.drawImage(w, x - (w.width >> 1), Math.round(top));
			const a = Math.cos((on ? on / KEEPS.swing : gone(here) * PENDULUM.times) * Math.PI * 2) * PENDULUM.swings * (calm ? 0.5 : 1), from = { x: t.x + PENDULUM.x, y: t.y - PENDULUM.from }, bob = { x: from.x + Math.sin(a) * PENDULUM.long, y: from.y + Math.cos(a) * PENDULUM.long };
			for (const [ink, at, wide] of [['k', -1, 4], ['Y', 0, 2]] as const) line(from.x, from.y, bob.x, bob.y, (x, y) => block(g, palette[ink]!, x + at, y, wide, 1));
			const b = sprites.still('things', 'clock-bob', 'whole').image;
			g.drawImage(b, Math.round(bob.x) - (b.width >> 1), Math.round(bob.y) - (b.height >> 1));
			// From behind they go round the other way.
			for (const { long, tail, wide, turns } of [...DIAL.hands].reverse()) {
				const a = -((wound + gone(here) + on / KEEPS.turn / 2) * turns + FAST * turns / 2) * Math.PI * 2, across = Math.sin(a), up = Math.cos(a), y = t.y - DIAL.up;
				line(t.x - across * tail, y + up * tail, t.x + across * long, y - up * long, (x, y) => block(g, palette.k!, x - (wide >> 1), y - (wide >> 1), wide, wide));
			}
			block(g, palette.k!, t.x - 2, t.y - DIAL.up - 2, 5, 5);
			block(g, palette.Y!, t.x - 1, t.y - DIAL.up - 1, 3, 3);
		},
		stands(s, here) {
			const t = clockIn(s, here.part), ready = stopped(s, here);
			if (!t || (!ready && (calm || Math.floor(rests(s.fight) ? s.fight.time / KEEPS.swing * 2 : gone(here) * TEETH) % 2))) return [];
			return [[t.y + 0.1, () => put(here.part.thing, t.x, t.y, ready ? 'ready' : 'turned')]];
		},
		glow(s, here) {
			// It's the only thing in here that wants anything of her.
			const t = clockIn(s, here.part);
			if (!t || !stopped(s, here)) return;
			g.globalCompositeOperation = 'lighter';
			g.globalAlpha = calm ? 0.4 : 0.34 + Math.sin(s.fight.time * CRANK.beats) * 0.14;
			g.drawImage(glow(palette.y!, CRANK.glows), t.x + CRANK.x - CRANK.glows, t.y - CRANK.up - CRANK.glows);
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
		},
		// A hit that's waiting to land leaves them lit up, the way any hit does, until it lands. If she's about to lose it, it goes on and off.
		looks(_, here, e) {
			const age = hung(here, e), left = here.part.hangs - age;
			return age === Infinity || (left < DROOPS && Math.floor(left * BLINKS) % 2) ? null : 'white';
		},
		lights(s, here) {
			const t = clockIn(s, here.part);
			return !t || rests(s.fight) ? [] : [[t.x, t.y - DIAL.up, 84], [t.x, t.y, 62], [t.x + WEIGHT.x, t.y - 46, 44]];
		}
	};
};
