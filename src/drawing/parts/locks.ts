import { type Frame, note } from '../../art/grids.ts';
import { locked, type Doing, DOORWAY } from '../../rules/parts/locks.ts';
import { doors, owed, spot } from '../../rules/beyond.ts';
import { turning } from '../../rules/key.ts';
import type { Sim } from '../../rules/state.ts';
import { stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// Doors she can lock: open with growth in them, the bar coming down as she turns the key, and shut with eyes at the glass. And what's
// past the window, where whatever can't get in at one door goes by to the other.

/** Where the bar goes across, and how far above that it starts. */
const BAR = { at: 31, from: 26 };
/** How far to each side of a doorway its bar stands, when it isn't across. */
const BESIDE = 30;
/** How far up the lamp over a door is, how far that lights, and how far it does with nobody out there. */
const LAMP = { up: 61, reach: 48, dim: 34 };
/** How fast growth goes by outside, in pixels a second, and how much of the window's width there is between two lots of it. */
const BY = { speed: 62, gap: 1.35 };

export const draw: Draw<Doing> = ({ g, art, calm, once }) => {
	/** How the room's own place draws them, or anywhere that does. */
	const any = Object.values(art.places).find((p) => p['way-open'])!, sheetOf = (s: Sim) => { const own = art.places[s.content.rooms[s.fight.room]!.theme!]; return own?.['way-open'] ? own : any; };
	const paint = (s: Sim, here: Doing, name: string) => once(here.part, name, () => { const f: Frame = sheetOf(s)[name]!, [image, on] = blank(f.rows[0]!.length, f.rows.length); stamp(on, art.palette, f, Math.floor(image.width / 2), image.height); return image; });
	/** Whether growth's still out there. */
	const out = (s: Sim) => !s.fight.over && (s.fight.lights === 'off' || !!s.fight.rush || s.fight.turning !== undefined || owed(s));
	/** The door she comes in by, or one that leads on, which stands open while there's nothing at it. */
	const way = (s: Sim, x: number) => !!s.content.rooms[s.fight.room]!.uses?.some((u) => u.does === 'up' && Math.abs(u.x - x) < DOORWAY) || doors(s).some(([w]) => w === 'back' && Math.abs(spot(s, w).x - x) < DOORWAY);
	return {
		wall(s, here) {
			const { fight } = s, { time, top, width } = fight, sheet = sheetOf(s), lock = turning(s), still = calm || !out(s), put = (name: string, x: number, y: number) => g.drawImage(paint(s, here, name), Math.round(x), Math.round(y));
			const at = (name: string, x: number, y = 0) => { const { notes } = sheet[name]!; put(name, x - note(notes, 'root', 0), top - note(notes, 'root', 0, 1) + y); };
			// The window, from the outside in.
			const glass = (art.rooms[s.content.rooms[fight.room]!.theme!]?.[fight.room] as { also?: { draw: string; x: number; y: number }[] } | undefined)?.also?.find((a) => a.draw === 'window');
			if (glass && sheet.yard) {
				const wide = sheet.yard.rows[0]!.length, x = glass.x + 4, y = glass.y + 4;
				put('yard', x, y);
				const shut = here.now.ways.find((w) => locked(fight, w.x)), open = here.now.ways.find((w) => w.open);
				if (shut && open && out(s)) {
					const step = wide * BY.gap, far = (calm ? 0.4 : (time * BY.speed / step) % 1) * step, to = open.x > shut.x ? 1 : -1;
					g.save();
					g.beginPath();
					g.rect(x, y, wide, sheet.yard.rows.length);
					g.clip();
					for (const i of [-1, 0]) { const along = far + i * step; put('seen', to > 0 ? x + along : x + wide - sheet.seen!.rows[0]!.length - along, y + sheet.yard.rows.length - sheet.seen!.rows.length + (calm ? 0 : Math.floor(time * 7 + i) % 2)); }
					g.restore();
				}
				put('panes', x, y);
			}
			for (const w of here.now.ways) {
				const mine = locked(fight, w.x), out_ = out(s), beside = w.x + (w.x < width / 2 ? BESIDE : -BESIDE - sheet['way-bar']!.rows[0]!.length), knock = !still && out_ && Math.floor(time * 9 + w.x) % 11 === 0 ? 1 : 0;
				put('way-lamp', w.x - sheet['way-lamp']!.rows[0]!.length / 2, top - LAMP.up);
				if (mine || (!w.open && out_ && !way(s, w.x))) {
					at('way-locked', w.x + knock);
					// The key stays in it for as long as it's the one she's locked.
					if (mine) put('way-key', w.x - 1, top - 60 + 44);
					continue;
				}
				if (!w.open && !way(s, w.x)) { at('way-shut', w.x); put('way-bar', beside, top - 49); continue; }
				at('way-open', w.x);
				if (out_ && (w.open || fight.turning !== undefined)) at('way-crowd', w.x, still ? 0 : Math.floor(time * 4 + w.x) % 2);
				const far = lock?.x === w.x ? lock.far : 0;
				if (far > 0.1) put('way-across', w.x - 23, top - 60 + BAR.at - (1 - far) * BAR.from); else put('way-bar', beside, top - 49);
			}
		},
		lights: (s, here) => here.now.ways.map((w) => [w.x, s.fight.top - 20, out(s) ? LAMP.reach : LAMP.dim])
	};
};
