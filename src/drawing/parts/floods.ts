import { doing, edge, type Doing } from '../../rules/parts/floods.ts';
import type { Fight, ThingHere } from '../../rules/state.ts';
import { block, line } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { tallest } from '../rooms.ts';
import { blank } from '../sprites.ts';

// Water that comes in over the floor and goes out again. It's one drawing that slides, so its edge is the same shape wherever it's got to.

/** How far ahead of where it hurts its foam is, how far the foam breathes, how far past the room the water goes on, and how far under it on a tall screen. */
const AHEAD = 7, BREATHES = 1.5, PAST = 160, BELOW = 60;
/** How far apart the waves behind the first one are, and how many. */
const WAVES = 34, MANY = 4;
/** Where the foam is on one row, in from where it hurts. The line of weed in a room's own drawing is the same shape. */
const bank = (y: number): number => AHEAD + Math.round(3 * Math.sin(y / 9) + 2 * Math.sin(y / 4 + 1));

export const draw: Draw<Doing> = ({ g, art: { palette, things }, calm, once }) => {
	const middle = ({ top, bottom }: Fight) => (top + bottom) / 2, front = (fight: Fight, { part }: Doing, at: number, y: number) => edge(part, fight, at, y) + bank(y) * part.way;
	const wet = ({ things: here }: Fight, { now }: Doing): ThingHere | undefined => here.find((t) => t.id === now.water);
	/** Something drawn row by row, from its edge into the water. `off` is how far the picture's left side is from where the edge is halfway up the floor. */
	const slab = (fight: Fight, { part }: Doing, what: string, reach: number, paint: (run: (off: number, wide: number, letter: string) => void, y: number) => void) => {
		const lean = Math.ceil(Math.abs(part.lean) * (tallest(fight.bottom) + BELOW - fight.top)) + 20, off = part.way > 0 ? reach + lean : lean;
		return { off, image: once(part, what, () => {
			const [image, g] = blank(reach + lean * 2, tallest(fight.bottom) + BELOW - fight.top);
			for (let j = 0; j < image.height; j++) {
				const y = j + fight.top, from = off + Math.round((middle(fight) - y) * part.lean) + bank(y) * part.way;
				paint((o, wide, letter) => block(g, palette[letter]!, part.way < 0 ? from + o : from - o - wide, j, wide, 1), y);
			}
			return image;
		}) };
	};
	const water = (fight: Fight, here: Doing, [body, light, dark]: string[]) => { const reach = fight.width + PAST; return slab(fight, here, 'water', reach, (run, y) => {
		run(0, reach, body!);
		if (y % 5 === 0) run(22 + (y * 11) % 50, 10 + (y * 3) % 14, light!);
		if (y % 7 === 3) for (let o = 90; o < reach; o += 130) run(o + (y * 13) % 60, 12 + (y * 5) % 18, light!);
		if (y % 6 < 3) for (let o = 46; o < reach; o += 110) run(o + (y * 7) % 30, 8, dark!);
		run(-1, 1, 'B'); run(0, 3, 'w'); run(3, 4 + Math.floor(y / 3) % 3, 'l'); run(8 + Math.floor(y / 3) % 3, 3, light!);
	}); };
	const wave = (fight: Fight, here: Doing, light: string) => slab(fight, here, 'wave', 12, (run, y) => { if (Math.floor(y / 11) % 4 !== 2) { run(0, 2, 'w'); run(2, 4, light); } });
	/** A thin sheet of it that runs on ahead, before it's really coming. It does nothing to anybody. */
	const film = (fight: Fight, here: Doing) => slab(fight, here, 'film', 40, (run, y) => { run(0, 40, 'l'); run(0, y % 5 < 3 ? 2 : 1, 'w'); });
	return {
		laid(s, here) {
			const { fight } = s, { part, now } = here, { time } = fight, is = doing(here), t = wet(fight, here), letters = things[part.water]!.notes.water!.map(String), [body, light, dark] = letters, live = t && t.live !== null, over = !!t?.still;
			const at = part.low + (part.high - part.low) * now.at + (calm ? 0 : Math.sin(time * 1.7) * BREATHES), put = ({ image, off }: { image: HTMLCanvasElement; off: number }, x: number, alpha = 1) => { g.globalAlpha = alpha; g.drawImage(image, Math.round(x) - off, fight.top); g.globalAlpha = 1; };
			// Past the back of the floor it narrows to nothing where it meets the sky.
			if (part.far) {
				const [fx, fy] = part.far, near = front(fight, here, now.at, fight.top), end = part.way < 0 ? fight.width + PAST : -PAST;
				for (let y = fy; y < fight.top; y++) {
					const down = (y - fy) / (fight.top - fy), x = Math.round(fx + (near - fx) * down ** 1.4), bar = (from: number, wide: number, letter: string) => block(g, palette[letter]!, part.way < 0 ? x + from : x - from - wide, y, wide, 1);
					bar(0, Math.abs(end - x), y === fy ? dark! : body!);
					if (y > fy) { bar(0, 1 + Math.round(down * 2), 'w'); bar(1 + Math.round(down * 2), 1 + Math.round(down * 4), 'l'); if (y % 4 === 1) for (let o = 30 + (y * 17) % 40; o < Math.abs(end - x) - 30; o += 70) bar(o, 14, light!); }
				}
			}
			const turning = is === 'turning' && !over, coming = is === 'coming' && !over;
			// Bigger and bigger waves run up the floor, before the rest of it does.
			if (turning || coming) { const on = turning ? (now.time - part.out) / part.warns : 1, run = calm ? 0.7 : Math.abs(Math.sin(time * 2.4)); put(film(fight, here), at + part.way * (4 + on * 20 * run), 0.55); }
			put(water(fight, here, letters), at, 0.94);
			for (let i = 0; i < MANY; i++) { const on = calm ? i + 0.5 : i + 1 - (time * 0.22) % 1; put(wave(fight, here, light!), at - part.way * (14 + on * WAVES), Math.min(1, (MANY - on) / 1.5) * 0.9); }
			const spot = (roll: () => number) => { const y = fight.top + 6 + roll() * (fight.bottom - fight.top - 12); return [front(fight, here, now.at, y) - part.way * (14 + roll() ** 1.5 * 260), y] as const; };
			// Between shocks there's a flicker here and there, and that's enough to see it isn't safe.
			if (!over && t) for (let i = 0, n = live ? 16 : calm ? 3 : Math.random() < 0.4 ? 3 : 0; i < n; i++) {
				const roll = calm ? () => ((i * 0.37 + 0.2) % 1) : Math.random, [x, y] = spot(roll);
				g.fillStyle = i % 3 ? '#59b8ff' : '#ffffff';
				let [px, py] = [x, y];
				for (let k = 0; k < (live ? 3 : 1); k++) { const nx = px + 8 + roll() * 12, ny = py + (roll() - 0.5) * 14; line(px, py, nx, ny, (a, b) => g.fillRect(a, b, 1, 1)); [px, py] = [nx, ny]; }
			}
			if (live && !over) for (let y = fight.top; y < fight.bottom + 8; y++) if (y % 4) block(g, y % 3 ? '#59b8ff' : '#ffffff', front(fight, here, now.at, y) - part.way * 3 - (part.way < 0 ? 0 : 1), y, 1, 1);
			// How far it's coming: the line it leaves lights up, with arrows over it to the dry side.
			if ((turning || coming) && (calm || Math.floor(time * (turning ? 3 : 1.5)) % 2 === 0)) {
				for (let y = fight.top; y < fight.bottom + 8; y++) if (y % 6 < 4) block(g, palette[turning ? 'y' : 'Y']!, front(fight, here, 1, y), y, 2, 1);
				if (turning) for (const share of [0.2, 0.5, 0.8]) { const y = Math.round(fight.top + (fight.bottom - fight.top) * share), x = Math.round(front(fight, here, 1, y)) + part.way * 6; for (let i = 0; i < 4; i++) block(g, palette.y!, part.way > 0 ? x + i * 2 : x - i * 2 - 2, y - 3 + i, 2, 7 - i * 2); }
			}
		},
		lights({ fight }, here) {
			const t = wet(fight, here), live = t?.live != null && !t.still, all: [number, number, number][] = [];
			for (let y = fight.top + 8; y < fight.bottom; y += 26) { const x = front(fight, here, here.now.at, y); all.push([x, y, 30]); for (let i = 1; i < (live ? 6 : 3); i++) all.push([x - here.part.way * i * 46, y, live ? 44 : 30 - i * 4]); }
			// The line it's coming to has to show in the dark too.
			if (!t?.still && ['turning', 'coming'].includes(doing(here))) for (let y = fight.top + 4; y < fight.bottom + 8; y += 13) all.push([front(fight, here, 1, y), y, 16]);
			return all;
		}
	};
};
