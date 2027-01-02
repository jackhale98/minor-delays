import { type Doing, front, isFar, OUT } from '../../rules/parts/crosses.ts';
import { rests } from '../../rules/parts.ts';
import type { Sim } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { glow } from '../sprites.ts';
import { EMPTY, type TrainId, Trains } from '../trains.ts';

// Two platforms with the tracks between them, the trains that go through without stopping, and her going up one lot of stairs and coming down another. See crosses.ts in the rules. The platforms, the
// tracks and the stairs are in the room's own drawing.

/** How far above the first rail's edge the top of a train's picture is. There's air over its roof, so that's where the roof comes up to. */
const AIR = 6;
/** The four rails, from the edge of the far platform down. */
const RAILS = [8, 15, 25, 32];
/** Where a train's headlights and its windows are, from the edge of the far platform down, how far apart the lights in it are, and how far it lights. */
const HEADS = 30, PANES = 17, APART = 58, SHINES = 62;
/** How far up the far stairs she's seen going, and how far down the picture on the near ones. */
const RISE = { far: 20, near: -11 };
/** What the wind picks up: how many bits of paper, how fast they go for how fast it does, and how high. */
const PAPERS = { many: 26, fast: 0.9, high: 7 };
/** How far the light from the street comes, at the foot of stairs she can use and ones she can't yet. */
const STREET = { on: 46, off: 20 };

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art;
	let made: Trains | null = null;
	const trains = (s: Sim): Trains => (made ??= new Trains(art, s.content, s.run.at.line, sprites.line?.[1] ?? palette.o!, s.fight.width, [0, s.fight.width]));
	const who = ({ part, now }: Doing): TrainId => ({ trip: 'through', direction: now.way > 0 ? 1 : 0, station: 0, cars: [], loads: Array<string>(part.cars).fill(EMPTY) });
	/** How near the next one is, out of 1, once it's in sight. */
	const much = ({ fight }: Sim, { part, now }: Doing): number => (rests(fight) || fight.over || now.in || now.left > part.seen ? 0 : 1 - now.left / part.seen);
	/** Where along the room it has got to, from its back to its front. */
	const span = (s: Sim, here: Doing): [number, number] => { const at = front(here, s.fight.width), back = at - here.now.way * here.part.long; return [Math.max(0, Math.min(at, back)), Math.min(s.fight.width, Math.max(at, back))]; };
	const near = (s: Sim) => s.fight.bottom - 8;
	return {
		shut: ({ fight }, { now }, e) => !!e.nest && !now.in && !rests(fight),
		steps({ fight }, { part, now }) {
			if (!now.up) return null;
			const { ago, down } = now.up, out = down ? Math.max(0, part.takes - ago) / OUT : ago / OUT;
			return { up: Math.min(1, out) * (isFar(part, fight.player) ? RISE.far : RISE.near), much: Math.max(0, 1 - out) };
		},
		drags(_, { part, now }, at) { at.y = now.far ? Math.min(at.y, part.rails[0]! - 2) : Math.max(at.y, part.rails[1]! + 6); },
		// It's in front of whoever's on the far side and whatever's been spilled on the tracks, and behind everybody on this one.
		stands(s, here) {
			const { part, now } = here, { fight } = s, [top = 0, bottom = 0] = part.rails, t = trains(s), it = who(here);
			if (rests(fight)) return [];
			if (!now.in) { t.prepare(it); return []; }
			return [[bottom, () => {
				g.save();
				g.beginPath(); g.rect(0, top - AIR, fight.width, bottom - top + AIR); g.clip();
				g.translate(0, top - AIR);
				t.pass(g, it, Math.round(front(here, fight.width)), 0, fight.width);
				g.restore();
				// The shade it's in, down by its wheels.
				const [from, to] = span(s, here);
				g.globalAlpha = 0.5; block(g, palette.k!, from, bottom - 3, to - from, 3); g.globalAlpha = 1;
			}]];
		},
		// Some of the daylight from up there, or the street lamps, at the foot of each.
		lights(s, here) {
			const { part, now } = here, { fight } = s, [top = 0] = part.rails, holes: [number, number, number][] = [], on = much(s, here);
			if (rests(fight)) return holes;
			const r = now.rest > 0 || now.up ? STREET.off : STREET.on;
			for (const x of part.stairs) holes.push([x, fight.top - 16, 34], [x, fight.top + 10, now.far ? r : 30], [x, near(s), now.far ? 30 : r]);
			if (now.in) { const [from, to] = span(s, here); for (let x = from + APART / 2; x < to; x += APART) holes.push([x, top + PANES, SHINES], [x, top + PANES + 24, SHINES]); }
			else if (on) { const far = Math.min(1, on * 2.5) * fight.width; for (let d = 0; d < far; d += 40) holes.push([now.way > 0 ? d : fight.width - d, top + 20, 30 + 30 * on]); }
			return holes;
		},
		glow(s, here) {
			const { part, now } = here, { fight } = s, { width, time } = fight, [top = 0, bottom = 0] = part.rails, on = much(s, here), heads = front(here, width);
			if (rests(fight)) return;
			g.globalCompositeOperation = 'lighter';
			if (on) {
				// It runs down the rails ahead of it, from the end it's coming from, and only ever gets brighter.
				const far = Math.round(Math.min(1, on * 2.5) * width), x = now.way > 0 ? 0 : width - far, flick = calm ? 0 : Math.sin(time * 31) * 0.05;
				g.globalAlpha = 0.08 + on * 0.24 + flick * on; block(g, palette.y!, x, top + 4, far, bottom - top - 6);
				g.globalAlpha = Math.min(1, 0.5 + on * 0.5); for (const y of RAILS) block(g, palette.w!, x, top + y - 1, far, on > 0.6 ? 3 : 2);
				g.globalAlpha = Math.min(1, 0.3 + on * 0.7);
				const r = Math.round(30 + on * 70), end = now.way > 0 ? 0 : width;
				g.drawImage(glow(palette.w!, r), end - r, top + HEADS - 10 - r);
			}
			if (now.in && heads > -90 && heads < width + 90) { g.globalAlpha = 0.9; for (const r of [34, 80]) g.drawImage(glow(palette.w!, r), Math.round(heads) + now.way * 10 - r, top + HEADS - r); }
			g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
			// The wind it makes, along both platforms.
			if (!now.in || calm) return;
			const gone = part.lasts - now.left, blows = Math.min(1, gone * 3, now.left * 1.5), long = width + 120, fast = (part.long + width) / part.lasts * PAPERS.fast;
			for (let i = 0; i < PAPERS.many; i++) {
				const a = (i * 0.618) % 1, b = (i * 0.383) % 1, x = ((a * long + gone * fast * (0.6 + b * 0.7)) % long) - 60, far = i % 3 === 0, y = far ? fight.top + 8 + b * (top - fight.top - 12) : bottom + 8 + b * (fight.bottom - bottom - 12), up = Math.abs(Math.sin(time * (5 + a * 6) + i)) * PAPERS.high, at = Math.round(now.way > 0 ? x : width - x);
				g.globalAlpha = blows * 0.35; block(g, '#ffffff', at - now.way * 15 - 7, Math.round(y - up), 14, 1);
				g.globalAlpha = blows; block(g, palette[i % 4 ? 'w' : 'c']!, at, Math.round(y - up) - 1, i % 2 ? 3 : 2, Math.sin(time * 14 + i) > 0 ? 2 : 1);
			}
			g.globalAlpha = 1;
		}
	};
};
