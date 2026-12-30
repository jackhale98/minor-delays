import { note } from '../../art/grids.ts';
import type { Starves } from '../../rules/parts/starves.ts';
import { type Doing, starved } from '../../rules/parts/starves.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth, Sim } from '../../rules/state.ts';
import { block, line, oval, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// The part of a room that was never wired. The lamps stop where it starts, and what walks in there is only eyes. The lamps are all on one
// plug, and with that out the dark goes all the way across. Dark floor is where growth's weak and lit floor is where it isn't. Once she's
// lit the station there's a string of bulbs across it.

/** How much darker it is, and how many steps its edge goes in, each this wide. */
const DARK = { floor: 0.66, wall: 0.6, steps: 4, wide: 5 };
/** The lamps in the rest of it: how far apart, how far off the wall's bottom they hang, and what each of them lights. */
const LAMPS = { apart: 76, first: 40, up: 30, wall: 34, floor: 62 };
/** The bulbs she strings up: how far apart the hooks are, how far it sags, and how many bulbs between two hooks. */
const STRING = { apart: 58, sags: 9, bulbs: 4, up: 40 };
/** How long the lamps take to go out and to come on. They never flicker. */
const FADES = 0.5;
/** How long it takes growth to go dark as it walks in. */
const GOES = 0.35;
/** How often it blinks, and for how long. */
const BLINKS = { every: 2.7, lasts: 0.12 };
/** How far up from where she stands to pull it the socket is, and where the plug lies when it's out, from there. */
const SOCKET = { up: 34, wide: 9, high: 10 }, LIES = { x: 13, y: 1 };
/** How far over its head whoever's off to plug it in has a picture of it. */
const THINKS = 15;
/** The ring round whatever's hit in the dark: how far out it goes, and for how long. */
const HITS = { reach: 15, lasts: 0.2 };

export const draw: Draw<Doing> = ({ g, art: { palette, enemies }, calm }) => {
	/** When each of them came in. */
	const since = new Map<number, number>();
	/** What's been hit in the dark a moment ago, and when. */
	const hits = new Map<number, { x: number; y: number; at?: number }>();
	/** Which way the wired part is from it: 1 if that's on the right. */
	const way = ({ where: [left, , right] }: Starves, width: number) => (left > width - right ? -1 : 1);
	/** How far the lamps have gone out: 0 with them on, and 1 with them off. */
	const gone = ({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing) => (rests(fight) ? 0 : now.out !== null ? Math.min(1, now.out / FADES) : now.cools > 0 ? Math.max(0, 1 - (part.cools - now.cools) / FADES) : 0);
	/** Whether she's too far off to see any more of it than its eyes. A nest's always there to see, and so is whoever's off to the plug. */
	const hidden = (s: Pick<Sim, 'content' | 'fight'>, here: Doing, e: Growth) => {
		if (s.content.enemies[e.kind]!.rooted || e.id === here.now.goes || !starved(s, here, e)) return false;
		const p = s.fight.player;
		return Math.hypot(e.x - p.x, e.y - p.y) > here.part.sees && s.fight.time - (since.get(e.id) ?? s.fight.time) > GOES;
	};
	/** The dark, over some rows of it, with an edge that goes in steps, and this much of the same over the rest. */
	const shade = (part: Starves, width: number, top: number, bottom: number, dark: number, all: number) => {
		const [left, , right] = part.where, to = way(part, width), edge = to > 0 ? right : left, far = to > 0 ? left : right, end = to > 0 ? width : 0;
		g.fillStyle = '#04161b';
		for (let i = 0; i <= DARK.steps; i++) {
			const at = edge - to * (DARK.steps - i) * DARK.wide, from = i ? at - to * DARK.wide : far;
			g.globalAlpha = dark * Math.max(all, 1 - i / (DARK.steps + 1));
			g.fillRect(Math.min(from, at), top, Math.abs(at - from), bottom - top);
		}
		if (all > 0) { g.globalAlpha = dark * all; g.fillRect(Math.min(edge, end), top, Math.abs(end - edge), bottom - top); }
		g.globalAlpha = 1;
	};
	/** Where each of the lamps hangs. */
	const lamps = (part: Starves, width: number) => { const [left, , right] = part.where, to = way(part, width), all: number[] = []; for (let x = (to > 0 ? right : left) + to * LAMPS.first; x > 8 && x < width - 8; x += to * LAMPS.apart) all.push(x); return all; };
	/** The plug, with its prongs up. */
	const plug = (x: number, y: number) => { block(g, palette.k!, x - 4, y - 5, 8, 8); block(g, palette.w!, x - 2, y - 4, 1, 3); block(g, palette.w!, x + 1, y - 4, 1, 3); block(g, palette.o!, x - 3, y - 1, 6, 3); block(g, palette.O!, x - 3, y + 1, 6, 1); };
	return {
		happen(h) { if (h.type === 'hit' && h.weak && !hits.has(h.id)) hits.set(h.id, { x: h.x, y: h.y }); },
		looks: (s, here, e) => (!e.asleep && hidden(s, here, e) ? 'back' : null),
		wall(s, here) {
			const { fight } = s, { part } = here, { width, top } = fight, to = way(part, width), [left, , right] = part.where, edge = to > 0 ? right : left, end = to > 0 ? width : 0, pipe = top - LAMPS.up - 14, off = rests(fight), dim = gone(s, here);
			if (!off) shade(part, width, 0, top, DARK.wall, dim);
			// The pipe the wires are in stops here, with their ends taped up.
			block(g, palette.k!, Math.min(edge, end), pipe - 1, Math.abs(end - edge), 4);
			block(g, palette.G!, Math.min(edge, end), pipe, Math.abs(end - edge), 2);
			block(g, palette.g!, Math.min(edge, end), pipe, Math.abs(end - edge), 1);
			for (const [i, color] of ['o', 'y', 'g'].entries()) { const x = edge - to * (2 + i * 2); line(edge, pipe + i % 2, x, pipe + 5 + i * 3, (px, py) => block(g, palette[color]!, px, py, 1, 1)); block(g, palette.k!, x - 1, pipe + 5 + i * 3, 3, 3); }
			for (const x of lamps(part, width)) {
				block(g, palette.k!, x - 1, pipe + 3, 2, 4);
				block(g, palette.k!, x - 8, pipe + 6, 16, 6);
				block(g, palette.Q!, x - 7, pipe + 7, 14, 2);
				block(g, palette.A!, x - 6, pipe + 9, 12, 2);
				g.globalAlpha = 1 - dim;
				block(g, palette.a!, x - 6, pipe + 9, 12, 2);
				block(g, palette.l!, x - 3, pipe + 9, 6, 1);
				g.globalAlpha = 1;
			}
			if (!off) return;
			const high = top - STRING.up, from = Math.min(left, right), n = Math.max(1, Math.round((right - left) / STRING.apart)), wide = (right - left) / n;
			for (let i = 0; i < n; i++) for (let x = 0; x < wide; x++) {
				const t = x / wide, y = high + STRING.sags * 4 * t * (1 - t);
				block(g, palette.k!, from + i * wide + x, y, 1, 1);
				if (x % Math.floor(wide / STRING.bulbs) === Math.floor(wide / STRING.bulbs / 2)) { block(g, palette.k!, from + i * wide + x - 1, y, 3, 2); block(g, palette.y!, from + i * wide + x - 1, y + 2, 3, 3); block(g, palette.l!, from + i * wide + x, y + 3, 1, 1); }
			}
		},
		// It's under everything else that's flat, so no warning's any dimmer for it.
		laid(s, here) {
			const { fight } = s, { part, now } = here;
			for (const id of since.keys()) if (!now.ids.includes(id)) since.delete(id);
			for (const id of now.ids) if (!since.has(id)) since.set(id, fight.time);
			if (!rests(fight)) shade(part, fight.width, fight.top, fight.bottom, DARK.floor, gone(s, here));
		},
		stands({ fight }, { part, now }) {
			const { x, y } = part.plug, top = y - SOCKET.up, out = now.out !== null && !rests(fight), pipe = fight.top - LAMPS.up - 11;
			return [[y - 9, () => {
				// An orange cord, down from the pipe to the socket, or to wherever the plug's lying.
				const cord = (px: number, py: number) => { block(g, palette.k!, px - 1, py, 3, 1); block(g, palette.o!, px, py, 1, 1); };
				line(x + 3, pipe, x + 3, top - 4, cord);
				if (out) line(x + 3, top - 4, x + LIES.x, y + LIES.y - 2, cord);
				block(g, palette.k!, x - SOCKET.wide / 2 - 1, top - 1, SOCKET.wide + 2, SOCKET.high + 2);
				block(g, palette.g!, x - SOCKET.wide / 2, top, SOCKET.wide, SOCKET.high);
				block(g, palette.k!, x - 2, top + 3, 1, 4); block(g, palette.k!, x + 1, top + 3, 1, 4);
				if (out) return;
				line(x + 3, top - 4, x, top + 6, cord);
				plug(x, top + 6);
				// Whatever put it back hangs on to it until she can pull it again.
				if (now.cools > 0 && !rests(fight)) {
					const slips = Math.max(0, 1 - now.cools) * 5;
					block(g, palette.k!, x - 6, top + slips, 12, 9);
					block(g, palette.P!, x - 5, top + 1 + slips, 10, 7);
					block(g, palette.p!, x - 5, top + 6 + slips, 10, 2);
					block(g, palette.k!, x - 3, top + 3 + slips, 2, 2); block(g, palette.k!, x + 1, top + 3 + slips, 2, 2);
				}
			}], ...(out ? [[y + LIES.y, () => { oval(g, '#04161b', x + LIES.x, y + LIES.y + 2, 5, 1); plug(x + LIES.x, y + LIES.y); }] as [number, () => void]] : [])];
		},
		lights(s, here) {
			const { fight } = s, { part } = here, on = 1 - gone(s, here), { x, y } = part.plug;
			if (rests(fight)) return [];
			return [[x, y - SOCKET.up + 6, 26], [x + LIES.x, y, 18], ...(on > 0 ? lamps(part, fight.width).flatMap((at): [number, number, number][] => [[at, fight.top - LAMPS.up, LAMPS.wall * on], [at, fight.top + 26, LAMPS.floor * on], [at, fight.bottom - 24, LAMPS.floor * on]]) : [])];
		},
		// Nothing else is as bright in there, so they show in daylight.
		glow(s, here) {
			for (const [id, h] of hits) {
				const left = 1 - (s.fight.time - (h.at ??= s.fight.time)) / HITS.lasts, out = HITS.reach * (1 - left ** 2 * 0.8);
				if (left <= 0 || left > 1) hits.delete(id); else ring(g, palette.h!, h.x, h.y - 6, out, out * 0.6);
			}
			const goer = s.fight.growth.find((e) => e.id === here.now.goes);
			if (goer) {
				const x = Math.round(goer.x), y = Math.round(goer.y) - Math.max(10, s.content.enemies[goer.kind]!.size * 2) - THINKS - (calm ? 0 : Math.floor(s.fight.time * 3) % 2);
				block(g, palette.k!, x - 7, y - 8, 14, 14); block(g, palette.w!, x - 6, y - 7, 12, 12); block(g, palette.k!, x - 1, y + 6, 2, 2);
				plug(x, y);
			}
			for (const e of s.fight.growth) {
				if (e.health <= 0 || e.asleep || !hidden(s, here, e) || (!calm && (s.fight.time + e.id * 0.71) % BLINKS.every < BLINKS.lasts)) continue;
				const { size, rooted } = s.content.enemies[e.kind]!, big = size > 6, poised = e.stage === 1 && !rooted, wide = big ? 3 : 2, tall = poised ? wide + 1 : wide, gap = big ? 4 : 2, up = Math.max(6, note(enemies[e.kind]!.notes, 'glow', 5, 2)) + (big ? 3 : 1), x = Math.round(e.x) + (rooted ? 0 : e.face * 2), y = Math.round(e.y) - up;
				for (const at of [x - Math.ceil(gap / 2) - wide, x + Math.floor(gap / 2)]) {
					block(g, palette.k!, at - 1, y - 1, wide + 2, tall + 2);
					block(g, poised ? palette.l! : palette.h!, at, y, wide, tall);
					block(g, palette.P!, at, y + tall - 1, wide, 1);
				}
			}
		}
	};
};
