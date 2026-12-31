import { compose } from '../../art/places.ts';
import { note } from '../../art/grids.ts';
import { chosen, type Doing, lands, lightOf, nailed, NAILS, paneAt, type Patch } from '../../rules/parts/glazes.ts';
import type { Sim, Fight } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { picture } from '../rooms.ts';
import { blank } from '../sprites.ts';

// A glass roof, what comes through it, and the boards on the windows. The light on the floor is exactly where she has to stand, and a shadow is exactly
// where the glass comes down. The drawings are in the room's own folder.

/** What the evening sun does to the floor, and to the floor she's standing on. */
const SUN: Record<string, string> = { K: 'b', j: 'B', q: 'B', Q: 'C', J: 'E', E: 'e' }, BRIGHT: Record<string, string> = { K: 'B', j: 'C', q: 'C', Q: 'c', J: 'E', E: 'e', b: 'B' };
/** The shadows of the bars in the roof, across the light: how far apart they are, and which row. */
const BARS = { apart: 21, row: 23 };
/** How long before it lands glass is in sight. A whole pane's in sight all the way down. */
const SEEN = 0.34;
/** How much of its fall a pane takes to get to whatever's hanging there. */
const STOPS = 0.4;
/** How long the bits lie on the floor, and how many of them there are at most. */
const BITS = { lasts: 5, most: 90 };
/** Where she holds a board: how high up, and how far it gives when something lands on it. Her own drawing's arms are down, so this has one that isn't. */
const HELD = { up: 36, gives: 3, aside: 12, foot: 1 };

/** A loose board: how steeply it hangs, how much that changes as it swings, how fast, and for how long after the roof's shaken. */
const SWINGS = { hangs: 0.34, wide: 0.24, fast: 9, lasts: 1.6 };

/** The roof the row of glass is in, from the back, and how much shows through each: its own glass and what's lying on that, or what's left of it, and then its iron. */
const ROOF = { whole: [['roof-glass', 0.4], ['roof-leaves', 1], ['roof-iron', 1]], bare: [['roof-out', 1], ['roof-iron', 1]] } as const;

interface Bit { x: number; y: number; age: number; wide: number }

export const draw: Draw<Doing> = ({ g, art, calm, once }) => {
	const { palette } = art, bits: Bit[] = [];
	const themed = (s: Pick<Sim, 'content' | 'fight'>) => art.places[s.content.rooms[s.fight.room]!.theme!]!;
	/** One of its drawings, in the evening like the rest of the room or in its own colors. */
	const image = (s: Pick<Sim, 'content' | 'fight'>, here: Doing, name: string, dusk = true) => once(here.part, `${name}${dusk ? '' : '+'}`, () => {
		const frame = themed(s)[name]!, h = frame.rows.length;
		return picture(compose({ [name]: frame }, { width: frame.rows[0]!.length, floor: [], bays: [[name]], light: { bright: true, dusk } }, palette, art.shades, true, h, h))[0];
	});
	const wide = ({ wide, deep, lean }: Patch) => Math.ceil(wide + deep * Math.abs(lean)) + 2;
	/** A piece of the floor, painted once. `each` says what's at a spot in it, along and down, and how far that is from the edge. */
	const patch = (here: Doing, room: number, name: string, r: Patch, each: (along: number, down: number, edge: number, x: number, y: number) => string | null) => once(here.part, name, () => {
		const w = wide(r), [c, p] = blank(w, Math.round(r.deep)), left = Math.round(r.x - w / 2), top = Math.round(r.y - r.deep / 2);
		for (let j = 0; j < c.height; j++) for (let i = 0; i < w; i++) {
			const x = left + i, y = top + j, along = Math.round(x - r.x - (r.y - y) * r.lean + r.wide / 2);
			if (along < 0 || along >= r.wide) continue;
			if (x < 0 || x >= room) continue;
			const color = each(along, j, Math.min(along, r.wide - 1 - along, j, c.height - 1 - j), x, y);
			if (color) { p.fillStyle = color; p.fillRect(i, j, 1, 1); }
		}
		return c;
	});
	const lay = (c: HTMLCanvasElement, r: Patch) => g.drawImage(c, Math.round(r.x - wide(r) / 2), Math.round(r.y - r.deep / 2));
	/** The floor in the sun, which is the same floor in other colors. */
	const lit = (s: Sim, here: Doing, i: number, on: boolean) => {
		const floor = themed(s).floor!, from = note(floor.notes, 'at', 100), tones = on ? BRIGHT : SUN;
		return patch(here, s.fight.width, `light${i}${on ? '+' : ''}`, lightOf(s.fight, here.part, i), (along, down, _, x, y) => { const c = floor.rows[y - from]?.[x] ?? '.', bar = along % BARS.apart === BARS.apart - 1 || down === BARS.row; return bar ? null : c === '.' ? palette.C! : palette[tones[c] ?? c]!; });
	};
	const shakes = (fight: Fight, { now }: Doing) => (!calm && now.drops.some((d) => !d.whole && d.of - d.left < 0.7) ? Math.round(Math.sin(fight.time * 60)) : 0);
	const shard = (x: number, y: number, tall: number, way: number) => { for (let r = 0; r < tall; r++) { const w = Math.max(1, Math.round((tall - r) * 0.7)), at = Math.round(x) + (way ? r >> 1 : 0); block(g, palette.k!, at - 1, y + r, w + 2, 1); block(g, r < 2 ? palette.l! : palette.T!, at, y + r, w, 1); } };
	const scatter = (r: Patch, many: number) => { for (let i = 0; i < many; i++) { const down = (Math.random() - 0.5) * r.deep; bits.push({ x: r.x + (Math.random() - 0.5) * r.wide - down * r.lean, y: r.y + down, age: 0, wide: 1 + Math.floor(Math.random() * 3) }); } bits.splice(0, Math.max(0, bits.length - BITS.most)); };
	/** Which are still on their way down, to see when one lands, and how long it's been since it was last drawn. */
	let falling: Patch[] = [], last = 0;

	return {
		/** The boards on the windows. On one of them the top board's come away at one end, and it swings from the other when the roof's shaken. */
		wall(s, here) {
			const { fight } = s, { top } = fight, { now, part } = here, { notes } = themed(s)['board-loose']!, at = note(notes, 'window', 0), shaken = now.drops.filter((d) => !d.whole).reduce((most, d) => Math.max(most, 1 - (d.of - d.left) / SWINGS.lasts), 0);
			// Past the end walls the trees go on up over the top of those, and each wall's post goes up with them.
			for (const what of ['trees', 'post']) for (const end of ['left', 'right']) { const name = `${what}-${end}`, c = image(s, here, name); g.drawImage(c, end === 'left' ? -c.width : fight.width, note(themed(s)[name]!.notes, 'at', 0)); }
			part.boards.forEach((x, i) => {
				const loose = i === at && now.planks[i] === part.planks, c = image(s, here, `boards-${now.planks[i]! - Number(loose)}`), left = x - (c.width >> 1);
				g.drawImage(c, left, top - 37);
				if (!loose) return;
				// It's nailed at its left end, so the farther along it is, the farther it drops.
				const plank = image(s, here, 'board-loose', false), nail = note(notes, 'nail', 0), low = SWINGS.hangs + (calm ? 0 : Math.sin(fight.time * SWINGS.fast) * SWINGS.wide * shaken);
				for (let k = 0; k < plank.width; k++) g.drawImage(plank, k, 0, 1, plank.height, left + 1 + k, Math.round(top - 37 + note(notes, 'nail', 0, 1) + (k - nail) * low), 1, plank.height);
			});
		},
		/** The light and the shadows, under any ring or lane that's on the floor, and the glass, in front of whatever's hanging behind it. */
		laid(s, here) {
			const { fight } = s, { part, now } = here, on = chosen(s, here), off = shakes(fight, here);
			now.bays.forEach((b, i) => { if (b.left > 0 && !now.drops.some((d) => d.whole && d.bay === i)) lay(lit(s, here, i, on === i), lightOf(fight, part, i)); });
			for (const [i, d] of now.drops.entries()) {
				// With more than one lot on its way to the same floor, it's the first that matters.
				if (now.drops.some((o, k) => k < i && o.bay === d.bay && o.whole === d.whole)) continue;
				const r = lands(fight, part, d), gone = 1 - d.left / d.of, late = d.left < 0.25;
				// A dark that gets darker, with an edge all the way round.
				g.globalAlpha = 0.28 + 0.34 * gone;
				lay(patch(here, fight.width, `shade${d.whole ? 'p' : 'b'}${d.bay}`, r, () => palette.k!), r);
				g.globalAlpha = 1;
				lay(patch(here, fight.width, `edge${d.whole ? 'p' : 'b'}${d.bay}${late}`, r, (along, down, edge) => (edge < 1 || (edge < 2 && late) ? (late ? '#ffffff' : (along + down) % 8 < 5 ? palette.y! : null) : null)), r);
			}
			// The rest of the roof, which they're set in. It goes on up over her head, and to both ends of the room.
			const whole = now.bays.some((b) => b.left > 0);
			for (const [name, thin] of whole ? ROOF.whole : ROOF.bare) { g.globalAlpha = thin; g.drawImage(image(s, here, name), 0, note(themed(s)[name]!.notes, 'at', 0)); }
			g.globalAlpha = 1;
			let hers: [number, number, number, number] | null = null;
			now.bays.forEach((b, i) => {
				const next = part.panes - b.left;
				for (let k = 0; k < part.panes; k++) {
					const at = paneAt(fight, part, i, k), frame = image(s, here, k < next ? 'vent-out' : 'vent'), x = Math.round(at.x - frame.width / 2) + off, y = Math.round(at.y - frame.height / 2), is = on === i && k === next;
					if (k >= next) {
						g.globalAlpha = is ? 0.5 : 0.26;
						g.drawImage(image(s, here, 'vent-glass', false), x, y);
						const e = k === next ? fight.growth.find((o) => o.id === b.id) : undefined, hurt = e ? 1 - e.health / e.full : 0;
						if (hurt > 0) { const c = image(s, here, 'vent-cracks', false), w = Math.round(c.width * (0.35 + 0.65 * hurt)), from = (c.width - w) >> 1; g.globalAlpha = 1; g.drawImage(c, from, 0, w, c.height, x + from, y, w, c.height); }
						g.globalAlpha = 1;
					}
					g.drawImage(image(s, here, k < next ? 'vent-out' : 'vent', !is), x, y);
					if (is) hers = [x, y, frame.width, frame.height];
				}
			});
			// All the way round the one over her, and over the frames beside it.
			if (hers) { const [x, y, w, h] = hers as [number, number, number, number]; for (const [dx, dy, wide, high] of [[-1, -1, w + 2, 1], [-1, h, w + 2, 1], [-1, 0, 1, h], [w, 0, 1, h]] as const) block(g, palette.y!, x + dx, y + dy, wide, high); }
		},
		/** What's come down already. */
		floor({ fight }, { part, now }) {
			const step = clampStep(fight.time - last), spots = now.drops.map((d) => lands(fight, part, d));
			last = fight.time;
			// Whatever isn't on its way any more has landed.
			for (const r of falling) if (!spots.some((o) => o.x === r.x && o.wide === r.wide)) scatter(r, r.wide > 70 ? 16 : 12);
			falling = spots;
			for (const o of bits) o.age += step;
			while (bits.length && bits[0]!.age > BITS.lasts) bits.shift();
			for (const o of bits) if (o.age < BITS.lasts - 1 || Math.floor(o.age * 8) % 2) { block(g, palette.k!, o.x, o.y + 1, o.wide + 1, 1); block(g, o.wide > 2 ? palette.l! : palette.T!, o.x, o.y, o.wide, 1); }
		},
		stands(s, here) {
			const { fight } = s, { part, now } = here, p = fight.player, all: [number, () => void][] = [];
			if (part.out && nailed(fight)) { const c = image(s, here, `nailed-${Math.min(NAILS, now.nailed)}`); all.push([part.out[1] + 19, () => g.drawImage(c, Math.round(part.out![0] - c.width / 2), Math.round(part.out![1] + 22 - c.height))]); }
			if (now.board && !fight.over) all.push([p.y + 0.1, () => {
				const x = Math.round(p.x), y = Math.round(p.y);
				if (!now.up) { const c = image(s, here, 'board-down', false); g.drawImage(c, x - p.face * HELD.aside - (c.width >> 1), y - c.height + HELD.foot); return; }
				const c = image(s, here, `board-${now.board}`, false), low = now.knocked < 0.13 ? HELD.gives : 0;
				// One arm up, to keep it there.
				for (const [i, k, w, color] of [[4, -31, 5, 'k'], [5, -31, 3, 'r'], [4, -28, 6, 'k'], [5, -28, 4, 'y'], [5, -26, 4, 'y'], [5, -24, 4, 'g'], [4, -22, 5, 'Y'], [4, -20, 4, 'Y']] as const) for (let n = 0; n < 3; n++) block(g, palette[color]!, x + i, y + k + n, w, 1);
				for (let n = -31; n < -18; n++) { block(g, palette.k!, x + 9 - (n > -22 ? 1 : 0), y + n, 1, 1); if (n < -23) block(g, palette.k!, x + 4, y + n, 1, 1); }
				g.drawImage(c, x - (c.width >> 1), y - HELD.up + low);
			}]);
			return all;
		},
		/** The way the light comes down to her, and then the glass. */
		glow(s, here) {
			const { fight } = s, { part, now } = here, on = chosen(s, here);
			if (on >= 0 && !fight.over) {
				const r = lightOf(fight, part, on), at = paneAt(fight, part, on, part.panes - now.bays[on]!.left), from = at.y + 13, to = r.y - r.deep / 2;
				g.globalAlpha = 0.13;
				for (let y = Math.round(from); y < to; y++) { const t = (y - from) / (to - from), half = 22 + (r.wide / 2 - 22) * t, x = at.x + (r.x + r.deep / 2 * r.lean - at.x) * t; block(g, palette.a!, x - half, y, half * 2, 1); }
				g.globalAlpha = 1;
			}
			for (const d of now.drops) {
				const r = lands(fight, part, d), t = 1 - d.left / d.of, high = fight.top - part.up;
				if (d.whole) {
					const c = image(s, here, 'pane-falls', false), x = part.bays[d.bay]! + (r.x - part.bays[d.bay]!) * t, y = high + (r.y - high) * t * t, turn = calm ? 0 : Math.round(Math.sin(t * 14) * 5);
					// It's in one piece until it's hit something on the way.
					if (t < STOPS) for (const dx of [-13, 13]) g.drawImage(c, Math.round(x + dx - c.width / 2 + turn), Math.round(y - 8));
					for (let k = 0; k < 9; k++) if (t >= STOPS || k % 3 === 0) shard(x + ((k * 29) % 60 - 30) * (0.5 + t * 0.5), Math.round(y + (k * 17) % 26 - 16), 3 + k % 4, k % 2);
					continue;
				}
				if (d.left > SEEN) continue;
				const f = 1 - d.left / SEEN, from = Math.max(12, r.x - r.wide / 2), to = Math.min(fight.width - 12, r.x + r.wide / 2), n = Math.round((to - from) / 9);
				for (let k = 0; k < n; k++) { const down = fight.top + (k * 37 % 70), y = high + 14 + (down - high - 14) * Math.min(1, f * (0.86 + (k * 13 % 10) / 40)); shard(from + (k + 0.5) / n * (to - from), Math.round(y) - 6, 3 + k % 5, k % 2); }
			}
		},
		lights: (s, { part, now }) => [...now.bays.flatMap((b, i): [number, number, number][] => { const l = lightOf(s.fight, part, i); return b.left > 0 ? [[l.x, l.y, 60]] : []; }), ...now.drops.map((d): [number, number, number] => { const r = lands(s.fight, part, d); return [r.x, r.y, 70]; })]
	};
};
/** How long it's been since it was last drawn, for what only goes by that. It isn't long, even after a pause. */
const clampStep = (dt: number) => Math.max(0, Math.min(0.1, dt));
