import { along, type Doing, pace } from '../../rules/parts/floats.ts';
import type { ThingHere } from '../../rules/state.ts';
import { block, dice, line } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Rain that comes in at both ends of a room, the channel it's made along the floor, and the benches afloat in that. It's heavier at the end the
// water's running from, and that slackens off before the water turns.

/** How much faster the light on the water goes than what floats in it, and how many bits of it there are. */
const RUNS = 2.2, LIGHTS = 46;
/** How wide the rain is at its heaviest where it lands, and how much is left of it at the other end. */
const POUR = 15, LEAST = 0.3;
/** How far a bench goes up and down. */
const BOBS = 1;
const FRAMES = ['whole', 'old', 'painted'];
/** What current looks like. */
const SHOCK = ['#59b8ff', '#ffffff'];

export const draw: Draw<Doing> = ({ g, art: { palette, things }, sprites, calm }) => {
	const wet = (all: ThingHere[], { now }: Doing) => all.find((t) => t.id === now.water);
	/** How heavy the rain is at each end, from 0 to 1. */
	const rain = ({ part, now }: Doing) => [1, -1].map((way) => LEAST + (now.way === way ? (1 - LEAST) * pace(now.left, part.turns) : 0));
	/** The edge of the water on each side isn't quite straight. */
	const bank = (x: number) => Math.round(Math.sin(x / 13) + Math.sin(x / 5 + 1) * 0.6);
	return {
		wall({ fight }, here) {
			const t = calm ? 0 : fight.time, heavy = rain(here);
			for (const [i, [x, y]] of (here.part.pours ?? []).entries()) {
				const wide = Math.round(POUR * 0.7 * heavy[i]!), roll = dice(`pour ${i}`);
				g.globalAlpha = 0.4;
				block(g, palette.N!, x - wide / 2, y, wide, fight.top - y + 2);
				for (let k = 0; k < wide * 2; k++) {
					const at = x - wide / 2 + roll() * wide, long = 5 + roll() * 9, tall = fight.top - y + 2, from = (roll() * tall + t * (110 + roll() * 50)) % tall;
					g.globalAlpha = 0.45 + roll() * 0.4;
					block(g, palette[k % 3 ? 'g' : 'l']!, at, y + from, 1, Math.min(long, tall - from));
				}
			}
			g.globalAlpha = 1;
		},
		laid({ fight }, here) {
			const { part } = here, { rows: [top, bottom], from } = part, water = wet(fight.things, here);
			if (!water) return;
			const t = calm ? 0 : fight.time, [body, light, dark] = things[part.water]!.notes.water!.map((l) => palette[String(l)]!) as [string, string, string], live = water.live !== null, to = fight.width, wide = to - from;
			// Down the wall, over the floor and into the channel.
			for (const [i, [x]] of (part.pours ?? []).entries()) {
				const heavy = rain(here)[i]!, roll = dice(`run ${i}`);
				for (let y = fight.top; y < top + 2; y++) { const half = Math.round((POUR / 2 + (y - fight.top) * 0.18) * heavy) + (y % 3 ? 0 : 1) + 1, mid = x + Math.round(Math.sin(y / 7) * 2); g.globalAlpha = 0.8; block(g, dark, mid - half - 1, y, half * 2 + 2, 1); g.globalAlpha = 0.75; block(g, body, mid - half, y, half * 2, 1); }
				for (let k = 0; k < 14; k++) { const high = top - fight.top, y = fight.top + (roll() * high + t * 46) % high, off = (roll() - 0.5) * POUR * heavy; g.globalAlpha = 0.8; block(g, k % 3 ? light : palette.l!, x + Math.sin(y / 7) * 2 + off, y, 1, 3); }
				for (let k = 0; k < 9 * heavy; k++) { const on = (t * 2.6 + roll()) % 1, a = roll() * Math.PI, far = 3 + roll() * 9; g.globalAlpha = 1 - on; block(g, palette.l!, x + Math.cos(a) * far * (0.4 + on), fight.top + 3 - Math.sin(a) * 7 * Math.sin(on * Math.PI), 1, 1); }
			}
			for (let x = from; x < to; x += 4) {
				// It tapers off where the floor comes up at the end.
				const in_ = Math.round(Math.max(0, 1 - (x - from) / 18) ** 2 * 9), a = top + bank(x) + in_, b = bottom + bank(x + 40) - in_;
				g.globalAlpha = 0.9;
				block(g, palette.k!, x, a - 1, 4, 1);
				g.globalAlpha = 0.86;
				block(g, dark, x, a, 4, b - a);
				block(g, body, x, a + 3, 4, b - a - 5);
				g.globalAlpha = 0.55;
				block(g, light, x, b, 4, 1);
			}
			// The way it's going, and how fast.
			const gone = along(here) * part.speed * RUNS, roll = dice('light on the water');
			for (let i = 0; i < LIGHTS; i++) {
				const y = top + 4 + roll() * (bottom - top - 7), long = 5 + roll() * 11, fast = 0.8 + roll() * 0.5, x = from + 12 + (((roll() * wide + gone * fast) % (wide - 26)) + wide - 26) % (wide - 26);
				g.globalAlpha = 0.35 + roll() * 0.4;
				block(g, light, x, y, Math.min(long, to - x), 1);
			}
			if (live) {
				g.globalAlpha = 0.28;
				block(g, SHOCK[0]!, from + 8, top + 1, wide - 8, bottom - top - 2);
				g.globalAlpha = 1;
				const nth = dice(`current ${calm ? 0 : Math.floor(fight.time * 14)}`);
				for (let i = 0; i < 16; i++) { let x = from + 10 + nth() * (wide - 50), y = top + 3 + nth() * (bottom - top - 6); for (let k = 0; k < 3; k++) { const nx = x + 6 + nth() * 11, ny = Math.max(top + 2, Math.min(bottom - 2, y + (nth() - 0.5) * 13)); line(x, y, nx, ny, (a, b) => block(g, SHOCK[i % 3 ? 0 : 1]!, a, b, 1, 1)); [x, y] = [nx, ny]; } }
			}
			g.globalAlpha = 1;
		},
		stands({ fight }, { part, now }) {
			const light = palette[String(things[part.water]!.notes.water![1])]!;
			return now.boats.flatMap(({ id }, i): [number, () => void][] => {
				const b = fight.things.find((t) => t.id === id);
				if (!b?.box) return [];
				const [left, , right, bottom] = b.box, all = things[part.thing]!.frames, name = FRAMES[i % FRAMES.length]!, s = sprites.still('things', part.thing, all[name] ? name : 'whole'), up = calm ? 0 : Math.round(Math.sin(fight.time * 1.7 + i * 2) * BOBS), foot = Math.round(bottom);
				return [[bottom, () => {
					g.globalAlpha = 0.4;
					block(g, palette.k!, left - 1, foot - 1, right - left + 2, 3);
					g.globalAlpha = 1;
					// As deep in it as it floats, and no deeper.
					g.save();
					g.beginPath();
					g.rect(Math.round(left) - 4, foot - 60, right - left + 8, 60);
					g.clip();
					g.drawImage(s.image, Math.round(b.x) - (s.image.width >> 1), foot - s.image.height + 2 + up);
					g.restore();
					for (let x = 0; x < right - left; x += 5) { g.globalAlpha = 0.85; block(g, x % 3 ? light : palette.l!, left + x + (up ? 1 : 0), foot + (x % 2), 3, 1); }
					g.globalAlpha = 1;
				}]];
			});
		},
		lights({ fight }, here) {
			const { rows: [top, bottom], from, pours = [] } = here.part, live = wet(fight.things, here)?.live != null, all: [number, number, number][] = pours.map(([x]) => [x, fight.top - 8, 30]);
			if (live) for (let x = from + 20; x < fight.width; x += 40) all.push([x, (top + bottom) / 2, 40]);
			for (const { id } of here.now.boats) { const b = fight.things.find((t) => t.id === id); if (b) all.push([b.x, b.y - 4, 34]); }
			return all;
		}
	};
};
