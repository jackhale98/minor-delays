import { rests } from '../../rules/parts.ts';
import { type Doing, due } from '../../rules/parts/opens.ts';
import type { Fight } from '../../rules/state.ts';
import { block, dice } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Plates in the floor, and the bulbs on the wall that say which goes next.

/** How long the dust hangs about after one's stamped shut, and how long its bulb takes to pop. */
const DUST = 0.45, POPS = 0.3;
/** How often whatever's hanging off the map blinks, and for how long. */
const BLINKS = 3.7, SHUT = 0.16;
/** How far a bulb's light goes: the next to open, the one after it, and any after that. */
const LIGHT = [30, 20, 15];
/**
 * The first time one gets away from her, so she can't miss that the wall said so. Its bulb pops, the others flash one after another as it goes
 * along the map, and its light falls down onto the plate. How long all that takes, how long the light takes to come down, how wide it is, and
 * how fast the flash goes and how much of the map is lit at once.
 */
const POINTS = { lasts: 1.5, falls: 0.22, wide: 11, runs: 640, long: 70 };
/** With the lights on, how long a train takes from one bulb to the next. */
const PASSES = 1.6;

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art;
	/** When she shut each of them, and how many already were when she came in. Those aren't news. */
	const stamped = new Map<number, number>();
	let known = -1;
	/** The first that got away, and when. */
	let first: { at: number; since: number } | null = null;
	/** Seconds since it did, for as long as there's something to see of it. */
	const points = ({ now }: Doing, fight: Fight): { at: number; ago: number } | null => { if (!first && now.missed === 1 && now.out) first = { at: now.out.at, since: fight.time }; const ago = first ? fight.time - first.since : Infinity; return first && ago < POINTS.lasts && !rests(fight) ? { at: first.at, ago } : null; };
	/** Whether the flash is passing something on the map. */
	const flashes = (far: number, ago: number) => !calm && Math.abs(far - ago * POINTS.runs) < POINTS.long / 2;
	/** How far down its light has come, as a share of the way. */
	const down = (ago: number) => (calm ? 1 : Math.min(1, ago / POINTS.falls));
	const put = (kind: string, frame: string, x: number, y: number) => { const s = sprites.still('things', kind, frame); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	const blink = (fight: Fight, times: number) => !calm && Math.floor(fight.time * times) % 2 === 1;
	/** Whether a plate goes with the top row of bulbs, which is the back of the platform. */
	const behind = ({ part }: Doing, i: number, { top, bottom }: Fight) => part.at[i]![1] < (top + bottom) / 2;
	const bulb = (here: Doing, i: number, fight: Fight) => ({ x: here.part.at[i]![0], y: here.part.wall.y + here.part.wall.rows[behind(here, i, fight) ? 0 : 1] });
	/** With the lights on it's a map of the trains again. One goes along each line, the top one to the left. */
	const passing = (here: Doing, i: number, fight: Fight): boolean => { const back = behind(here, i, fight), line = here.part.at.map(([x], k) => ({ x, k })).filter(({ k }) => behind(here, k, fight) === back).sort((a, b) => (a.x - b.x) * (back ? -1 : 1)); return line.findIndex(({ k }) => k === i) === (calm ? 1 : Math.floor(fight.time / PASSES) % (line.length + 2)); };
	/** Seconds since she shut it. */
	const since = ({ now }: Doing, fight: Fight, i: number): number => { if (known < 0) known = now.shut.length; for (const k of now.shut.slice(known)) if (!stamped.has(k)) stamped.set(k, fight.time); return stamped.has(i) ? fight.time - stamped.get(i)! : Infinity; };
	return {
		// In front of any train that's in, because it hangs over the edge of the platform.
		laid({ fight }, here) {
			const { part, now } = here, { thing } = part.wall, { image } = sprites.still('things', thing, 'whole'), left = Math.round(part.wall.x - image.width / 2), { grown } = art.things[thing]!.notes;
			g.drawImage(image, left, part.wall.y);
			if (grown && !rests(fight)) g.drawImage(sprites.still('things', thing, !calm && fight.time % BLINKS < SHUT ? 'blinks' : 'grown').image, left + Number(grown[0]), part.wall.y + Number(grown[1]));
			const point = points(here, fight);
			part.at.forEach((_, i) => {
				const { x, y } = bulb(here, i, fight), n = now.next.indexOf(i), shut = now.shut.includes(i), popping = shut && since(here, fight, i) < POPS;
				const frame = point && !shut && (point.at === i || flashes(Math.abs(x - bulb(here, point.at, fight).x), point.ago)) ? 'now2' : rests(fight) ? passing(here, i, fight) && 'soon' : popping ? 'now2' : shut ? 'spent' : now.out?.at === i ? blink(fight, 12) && 'now2' : n > 1 ? 'soon' : n > 0 ? 'next' : n === 0 && (blink(fight, due(here, i) < part.lifts ? 12 : 2.5) ? 'now2' : 'now');
				if (frame) put(part.bulb, frame, x, y);
			});
		},
		// On top of any water, so there's nowhere they can't be seen.
		floor({ fight }, here) {
			const { part, now } = here;
			part.at.forEach(([x, y], i) => {
				const left = due(here, i), ago = since(here, fight, i);
				if (now.out?.at === i) put('coming', 'three', x, y);
				else if (left < part.lifts) put('coming', (left > part.lifts / 2 ? 'one' : 'two') + (blink(fight, 12) ? 'b' : ''), x + (blink(fight, 20) ? 1 : 0), y);
				else put(part.plate, rests(fight) || now.shut.includes(i) ? 'stamped' : 'shut', x, y);
				if (ago > DUST) return;
				const roll = dice(`${x}`), far = ago / DUST;
				g.globalAlpha = 1 - far;
				for (let k = 0; k < 14; k++) { const a = roll() * Math.PI * 2, r = 12 + far * (6 + roll() * 12); block(g, palette[k % 3 ? 'S' : 'g']!, x + Math.cos(a) * r, y - 2 + Math.sin(a) * r * 0.45 - far * 4, 2, 2); }
				g.globalAlpha = 1;
			});
		},
		// Over the dark, because it's light.
		glow({ fight }, here) {
			const point = points(here, fight);
			if (!point) return;
			const { x, y } = bulb(here, point.at, fight), [, foot] = here.part.at[point.at]!, { ago } = point, left = Math.min(1, (POINTS.lasts - ago) / 0.4), to = y + (foot - y) * down(ago);
			for (let j = Math.round(y); j < to; j++) { const wide = POINTS.wide + Math.round((j - y) / (foot - y) * 12); g.globalAlpha = 0.34 * left; block(g, palette.a!, x - wide, j, wide * 2, 1); g.globalAlpha = 0.4 * left; block(g, palette.w!, x - wide / 2, j, wide, 1); }
			g.globalAlpha = left;
			// Where it lands, and the bulb it came from.
			if (to === foot) for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2, r = 20 + (calm ? 0 : Math.sin(ago * 18) * 1.5); block(g, palette.y!, x + Math.cos(a) * r, foot + Math.sin(a) * r * 0.45, 2, 1); }
			if (!calm && ago < 0.3) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, r = 8 + ago * 70; block(g, palette[k % 2 ? 'w' : 'y']!, x + Math.cos(a) * r, y + Math.sin(a) * r, 2, 2); }
			g.globalAlpha = 1;
		},
		reads: ({ fight }, { part: { wall } }) => (rests(fight) ? null : wall.y),
		lights({ fight }, here) {
			const { part, now } = here;
			if (rests(fight)) return [];
			const spots = part.at.flatMap(([x, y], i): [number, number, number][] => (now.out?.at === i || due(here, i) < part.lifts ? [[x, y - 3, 26]] : []));
			const point = points(here, fight), { x, y } = point ? bulb(here, point.at, fight) : { x: 0, y: 0 }, flash = !point ? [] : [[x, y, 60], ...part.at.flatMap((_, i) => { const at = bulb(here, i, fight); return flashes(Math.abs(at.x - x), point.ago) ? [[at.x, at.y, 34]] : []; })] as [number, number, number][];
			return [...flash, ...now.next.map((i, n): [number, number, number] => { const { x, y } = bulb(here, i, fight); return [x, y, LIGHT[Math.min(n, 2)]!]; }), ...spots];
		}
	};
};
