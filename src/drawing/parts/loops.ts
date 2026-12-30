import type { Frame } from '../../art/grids.ts';
import type { Layout } from '../../art/places.ts';
import { atRamp, COMES, type Doing, rests, wanted } from '../../rules/parts/loops.ts';
import type { Sim } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank, glow } from '../sprites.ts';

// A train with nobody driving it, going by along the back of a room: its front car first, with whatever's in that looking out over the one
// behind. It stops with the end of that one at the ramp. The room's own place has the drawings.

/** The row its wheels stand on, from the top of the floor. How far past the ramp its back end stops, and how much of it there is behind the front car. */
const RAIL = -7, PAST = 34;
/** How high the engine is, where its eyes and the lamp at each end of it are, and how far those light. */
const ENGINE = { high: 72, eyes: [22, 26, 34], lamps: [[22, 14], [101, 24]], glows: 18 } as const;
/** How far each part of it is from the rail to its top row, and how far on the deck the drum is. */
const DRUM = 34, DECK = 15;
/** What stands between her and the track. */
const LAMP = 'yard-lamp';
/** How far up its face the ramp comes out of the water. */
const DRY = 18;

export const draw: Draw<Doing> = ({ g, art, calm, once }) => {
	const paint = (s: Sim, here: Doing, name: string) => once(here.part, name, () => {
		const { rows }: Frame = art.places[s.content.rooms[s.fight.room]!.theme!]![name]!, [image, on] = blank(rows[0]!.length, rows.length);
		rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') block(on, art.palette[c]!, i, j, 1, 1); }));
		return image;
	});
	/** How far its back end is from where it stops. It comes in from the left and goes off to the right, and in between it's round the other side of the yard. */
	const off = (s: Sim, here: Doing): number | null => {
		if (rests(s)) return 0;
		const { part: { stays, every, at }, now: { since } } = here, long = at + 520, to = every - since;
		return since <= stays ? 0 : to < COMES ? -long * (to / COMES) ** 2 : since < stays + COMES ? s.fight.width * 1.2 * ((since - stays) / COMES) ** 2 : null;
	};
	const front = (s: Sim, here: Doing, by: number) => here.part.at - PAST + by + paint(s, here, 'yard-flat').width;
	return {
		wall(s, here) {
			const by = off(s, here);
			if (by === null) return;
			const flat = paint(s, here, 'yard-flat'), motor = paint(s, here, rests(s) ? 'yard-motor-empty' : 'yard-motor'), drum = paint(s, here, 'yard-drum'), rail = s.fight.top + RAIL, x = Math.round(here.part.at - PAST + by), end = Math.round(front(s, here, by));
			g.drawImage(flat, x, rail - flat.height);
			g.drawImage(drum, x + DRUM, rail - flat.height + DECK - drum.height);
			g.drawImage(motor, end, rail - motor.height);
			// Whatever stands on this side of the track is in front of it.
			const { also = [] } = art.rooms[s.content.rooms[s.fight.room]!.theme!]![s.fight.room] as Layout;
			for (const { draw, x, y } of also) if (draw === LAMP) g.drawImage(paint(s, here, LAMP), x, y);
		},
		// It stands in the water, and only the top of it's out of that.
		floor(s, here) {
			const ramp = paint(s, here, 'yard-ramp'), x = Math.round(here.part.at - ramp.width / 2), y = s.fight.top - 3;
			g.globalAlpha = 0.4;
			g.drawImage(ramp, x, y);
			g.globalAlpha = 1;
			g.drawImage(ramp, 0, 0, ramp.width, DRY, x, y, ramp.width, DRY);
			if (atRamp(s) && wanted(s)) for (const [i, w] of [10, 6, 2].entries()) block(g, art.palette[!calm && Math.floor(s.fight.time * 3) % 2 ? 'Y' : 'y']!, here.part.at - w / 2, y + 12 - i * 2, w, 2);
		},
		lights(s, here) {
			const by = off(s, here), { top } = s.fight, all: [number, number, number][] = [[here.part.at, top + 8, 40]];
			if (by !== null) { const x = front(s, here, by), [ex, ey, reach] = ENGINE.eyes; all.push([x + ex, top + RAIL - ENGINE.high + ey, reach], [x + 110, top - 30, 60], [x - 60, top - 24, 40]); for (let i = 40; i < 300; i += 60) all.push([here.part.at - PAST + by + i, top - 24, 34]); }
			return all;
		},
		glow(s, here) {
			// Its lamps go out with whatever had it.
			const by = rests(s) ? null : off(s, here);
			if (by === null) return;
			const x = front(s, here, by) - ENGINE.glows, y = s.fight.top + RAIL - ENGINE.high - ENGINE.glows;
			g.globalCompositeOperation = 'lighter';
			g.globalAlpha = 0.4;
			for (const [dx, dy] of ENGINE.lamps) g.drawImage(glow(art.palette.w!, ENGINE.glows), Math.round(x + dx), Math.round(y + dy));
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
		}
	};
};
