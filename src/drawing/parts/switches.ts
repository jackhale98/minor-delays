import { type Frame, note } from '../../art/grids.ts';
import { type Doing, due, half, NEAR, ringing } from '../../rules/parts/switches.ts';
import { rests } from '../../rules/parts.ts';
import type { Fight, Sim } from '../../rules/state.ts';
import { block, dice, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// A switch on the wall that sends the power one way or the other, and what the power does on the floor of the half that has it.

/** What current looks like, the same as everywhere else. */
const SHOCK = '#59b8ff', CORE = '#ffffff';
/** Rows of rail let into the floor, and how far apart what the current jumps to from above is. */
const ROWS = 3, STUDS = 38;
/** How long a shock can be seen for. */
const CRACKS = 0.26;
/** How far round the dial its needle goes, each way from straight up, and how long it is. */
const DIAL = { turns: 2.1, long: 6 };
/** How far up from the floor the bottom of the switch is, and how fast it blinks when it's about to go over. */
const UP = 4, BLINKS = 7;

export const draw: Draw<Doing> = ({ g, art, calm, once }) => {
	const { palette } = art, any = Object.values(art.places).find((p) => p['switch-mid'])!, sheetOf = (s: Sim) => { const own = art.places[s.content.rooms[s.fight.room]!.theme!]; return own?.['switch-mid'] ? own : any; };
	const paint = (s: Sim, here: Doing, name: string) => once(here.part, name, () => { const f: Frame = sheetOf(s)[name]!, [image, on] = blank(f.rows[0]!.length, f.rows.length); stamp(on, palette, f, Math.floor(image.width / 2), image.height); return image; });
	const blinks = ({ time }: Fight) => calm || Math.floor(time * BLINKS) % 2 === 0;
	const span = ({ part }: Doing, { width }: Fight, side: 0 | 1): [number, number] => (side ? [part.at + 3, width - 3] : [3, part.at - 2]);
	const rows = ({ top, bottom }: Fight) => Array.from({ length: ROWS }, (_, i) => Math.round(top + (bottom - top) * (i + 0.65) / ROWS));
	/** What the current jumps to on that side: spots along the rails, or the studs under the wires. */
	const spots = (here: Doing, fight: Fight, side: 0 | 1): { x: number; y: number }[] => { const [left, right] = span(here, fight, side); return rows(fight).flatMap((y, i) => Array.from({ length: Math.floor((right - left - 12) / STUDS) }, (_, k) => ({ x: Math.round(left + 18 + k * STUDS + (i % 2) * STUDS / 2), y }))); };
	/** A crooked line of light between two spots. */
	const arc = (roll: () => number, x: number, y: number, toX: number, toY: number, wide: number) => {
		const n = Math.max(2, Math.round(Math.hypot(toX - x, toY - y) / 7)), down = Math.abs(toY - y) > Math.abs(toX - x);
		let [px, py] = [x, y];
		for (let i = 1; i <= n; i++) {
			const off = i === n ? 0 : (roll() - 0.5) * 9, nx = x + (toX - x) * i / n + (down ? off : 0), ny = y + (toY - y) * i / n + (down ? 0 : off * 0.6), steps = Math.max(1, Math.round(Math.max(Math.abs(nx - px), Math.abs(ny - py))));
			for (let k = 0; k < steps; k++) { const ax = px + (nx - px) * k / steps, ay = py + (ny - py) * k / steps; block(g, SHOCK, ax - 1, ay - 1, wide + 2, wide + 2); }
			for (let k = 0; k < steps; k++) block(g, CORE, px + (nx - px) * k / steps, py + (ny - py) * k / steps, wide, wide);
			[px, py] = [nx, ny];
		}
	};
	return {
		wall(s, here) {
			const { fight } = s, { part, now } = here, off = rests(fight), sheet = sheetOf(s), name = off ? 'switch-mid' : now.on ? 'switch-right' : 'switch-left', live = now.on ? 'power-right' : 'power-left', own = art.places[s.content.rooms[fight.room]!.theme!]?.[live];
			if (own && !off) g.drawImage(paint(s, here, live), note(own.notes, 'at', 0), note(own.notes, 'at', 0, 1));
			const image = paint(s, here, name), rings = !off && ringing(here), shook = rings && !calm ? (Math.floor(fight.time * 20) % 2 ? 1 : 0) : 0, x = Math.round(part.at - image.width / 2) + shook, y = fight.top - UP - image.height, { notes } = sheet[name]!, cx = x + note(notes, 'dial', 0), cy = y + note(notes, 'dial', 0, 1);
			g.drawImage(image, x, y);
			// The last of the way round is red, and once the needle's in that it's ringing.
			const at = (share: number, far: number): [number, number] => { const a = (share * 2 - 1) * DIAL.turns; return [cx + Math.sin(a) * far, cy - Math.cos(a) * far]; };
			for (let i = 0; i <= 22; i++) { const share = i / 22, red = share > 1 - part.rings / part.swings; if (red || i % 4 === 0) { const [px, py] = at(share, DIAL.long); block(g, palette[red ? 'o' : 'k']!, px, py, red ? 2 : 1, red ? 2 : 1); } }
			const share = off ? 0 : 1 - Math.max(0, now.left) / part.swings;
			for (let i = 0; i < DIAL.long; i++) { const [px, py] = at(share, i); block(g, palette.k!, px, py, i < 3 ? 2 : 1, i < 3 ? 2 : 1); }
		},
		laid({ fight }, here) {
			const { part, now } = here, off = rests(fight);
			for (const side of [0, 1] as const) {
				const [left, right] = span(here, fight, side), live = !off && now.on === side;
				if (part.halves[side] === 'floor') for (const y of rows(fight)) {
					block(g, palette.k!, left, y - 1, right - left, 4);
					block(g, live ? SHOCK : palette.O!, left, y, right - left, 1);
					block(g, live ? palette.n! : palette.C!, left, y + 1, right - left, 1);
					for (let x = left + 10; x < right; x += STUDS) { block(g, palette.k!, x, y - 2, 5, 6); block(g, palette.G!, x + 1, y - 1, 3, 1); }
				} else for (const { x, y } of spots(here, fight, side)) { block(g, palette.k!, x - 5, y - 1, 11, 4); block(g, palette.k!, x - 3, y - 2, 7, 6); block(g, live ? SHOCK : palette.O!, x - 4, y, 9, 2); block(g, live ? CORE : palette.c!, x - 2, y - 1, 5, 1); }
			}
			// Where one half stops and the other starts.
			for (let y = fight.top + 1; y < fight.bottom + 6; y++) for (let x = 0; x < 5; x++) block(g, palette[(x + y) % 8 < 4 ? 'Y' : 'k']!, part.at - 2 + x, y, 1, 1);
		},
		glow({ fight, content }, here) {
			if (rests(fight)) return;
			const { part, now } = here, { top, bottom, time } = fight, [left, right] = span(here, fight, now.on), wide = right - left, high = bottom + 6 - top, next = due(here), far = Math.max(0, 1 - next / part.builds), ago = now.since < CRACKS && half(part, { x: (left + right) / 2 }) === now.on ? now.since / CRACKS : 1;
			const roll = dice(`${Math.floor(time * (calm ? 1.5 : 14))}`);
			/** Each of these is somewhere it's jumping: down out of the air, or along a rail. `full` is the shock itself, and `high` is how far up it's coming from. */
			const sparks = (side: 0 | 1, some: { x: number; y: number }[], full: boolean, high: number) => {
				const [, end] = span(here, fight, side);
				for (const { x, y } of some) {
					if (part.halves[side] === 'floor') arc(roll, x, y, Math.min(end, x + STUDS * (full ? 1 : 0.45)), y + (full && roll() < 0.4 ? 14 : 0), 1);
					else if (full || roll() < 0.4) arc(roll, x + (roll() - 0.5) * 24, full ? 14 : y - 12 - high * 26, x, y, 1);
					else block(g, CORE, x - 1, y - 2, 2, 2);
				}
			};
			if (ringing(here)) {
				// It's dying down here. The other half's marked, all the way round, and the power's starting to come through there.
				const to = now.on ? 0 : 1, [l, r] = span(here, fight, to), near = 1 - Math.max(0, now.left) / part.rings;
				g.globalAlpha = 0.04 + 0.12 * near;
				block(g, SHOCK, l, top, r - l, high);
				g.globalAlpha = 0.9;
				sparks(to, spots(here, fight, to).filter(() => roll() < 0.04 + near * 0.16), false, near);
				if (blinks(fight)) { g.globalAlpha = 0.85; for (let x = l; x < r; x += 10) { block(g, palette.a!, x, top + 1, 6, 2); block(g, palette.a!, x, bottom + 3, 6, 2); } for (let y = top + 1; y < bottom + 4; y += 10) { block(g, palette.a!, l, y, 2, 6); block(g, palette.a!, r - 2, y, 2, 6); } }
				g.globalAlpha = 1;
				return;
			}
			// It fills up from the back wall to the front of the floor, and when it gets there it goes off.
			g.globalAlpha = 0.1;
			block(g, SHOCK, left, top, wide, high);
			if (far > 0) { g.globalAlpha = 0.16 + 0.14 * far; block(g, SHOCK, left, top, wide, high * far); g.globalAlpha = 0.9; block(g, CORE, left, top + high * far - 1, wide, 1); }
			if (ago < 1) { g.globalAlpha = (calm ? 0.25 : 0.4) * (1 - ago); block(g, '#bfe2ff', left, top, wide, high); }
			g.globalAlpha = 1;
			// A few sparks while it waits, and all of them at once when it goes.
			const all = spots(here, fight, now.on), over = part.halves[now.on] === 'above';
			sparks(now.on, ago < 1 ? all.filter((_, i) => !over || i % 2 === Math.floor(time * (calm ? 0 : 9)) % 2) : all.filter(() => roll() < 0.06 + far * 0.4), ago < 1, far);
			// It goes up into the nests on this half.
			for (const e of fight.growth) if (e.nest && half(part, e) === now.on) for (let i = 0; i < 4; i++) { const up = calm ? i / 4 : (time * 1.3 + i / 4 + e.id * 0.3) % 1, side = Math.sin((i + e.id) * 2.4) * (content.enemies[e.kind]!.size + 5); g.globalAlpha = 1 - up; block(g, i % 2 ? CORE : SHOCK, e.x + side, e.y + 4 - up * 34, 2, 3); }
			g.globalAlpha = 1;
		},
		lights({ fight }, here) {
			const { part, now } = here, at: [number, number, number] = [part.at, fight.top - 40, NEAR.wide + 14];
			if (rests(fight)) return [at];
			const [left, right] = span(here, fight, now.on);
			return [at, ...[0.2, 0.5, 0.8].map((share): [number, number, number] => [left + (right - left) * share, fight.top - 24, 60])];
		}
	};
};
