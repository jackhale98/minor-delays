import { clamp } from './hits.ts';
import { between, random } from './random.ts';
import type { Fight, Sim } from './state.ts';
import { WALL } from './surroundings.ts';

// The others who are waiting for a train. They're growth too, but nobody can aim at them or hit them, and they get out of her way. They always know
// which side of the platform it's really coming to.

/** The edge a train's at: -1 for the one along the back, and 1 for the one along the front. */
export type Side = -1 | 1;
/** Which of them it is, where, where along the platform it likes to stand, how slow it is to notice, which way it's looking and whether it's walking. */
export interface Waiter { who: number; x: number; y: number; home: number; slow: number; face: 1 | -1; goes?: boolean }

/** How fast they walk when they know and when they don't, how long until the last of them has noticed, how near she comes before they step aside, how fast, how far from the edge they stand and how far apart. How far to each side of a door the first of them stands, to let people off. */
const WAITS = { hurries: 150, strolls: 34, notices: 0.3, near: 20, steps: 110, edge: { top: 9, bottom: 2 }, apart: 12, clear: 25 };

/** This many of them, standing about. */
export function gather(s: Sim, many: number): Waiter[] {
	const { width, top, bottom } = s.fight, each = (width - 60) / many;
	return Array.from({ length: many }, (_, i) => { const x = 30 + each * (i + 0.5) + between(s.run, -8, 8); return { who: i, x, y: between(s.run, top + 22, bottom - 16), home: x, slow: random(s.run) * WAITS.notices, face: -1 }; });
}
/** A moment of it. They've known for `known` seconds that it's coming to this `side`, or it's null if there isn't one. The front of it is at `front`, and they leave its `doors` clear. */
export function stand({ fight }: Pick<Sim, 'fight'>, crowd: Waiter[], train: { side: Side; known: number; front: number; doors?: readonly number[] } | null, dt: number): void {
	for (const w of crowd) one(fight, w, train && train.known > w.slow ? train : null, dt);
	crowd.forEach((w, i) => { for (const o of crowd.slice(i + 1)) if (Math.abs(w.y - o.y) < 9 && Math.abs(w.x - o.x) < WAITS.apart) { const by = Math.sign(w.x - o.x || 1) * 22 * dt; w.x += by; o.x -= by; } });
}
function one({ player: p, width, top, bottom }: Fight, w: Waiter, train: { side: Side; front: number; doors?: readonly number[] } | null, dt: number): void {
	// At the doors, if it's known where those will be, in two short lines at each.
	const at = train?.doors, x = at ? at[w.who % at.length]! + ((w.who / at.length | 0) % 2 ? 1 : -1) * (WAITS.clear + (w.who / at.length >> 1) * WAITS.apart) : w.home;
	const y = !train ? (top + bottom) / 2 + ((w.who * 7) % 5 - 2) * 6 : train.side < 0 ? top + WAITS.edge.top + (w.who % 3) * 2 : bottom - WAITS.edge.bottom - (w.who % 3) * 2;
	const dx = x - w.x, dy = y - w.y, far = Math.hypot(dx, dy);
	w.goes = far > 2;
	if (w.goes) { const go = Math.min(1, (train ? WAITS.hurries : WAITS.strolls) * dt / far); w.x += dx * go; w.y += dy * go; if (Math.abs(dx) > 6) w.face = dx > 0 ? 1 : -1; }
	else if (train) w.face = train.front > w.x ? 1 : -1;
	const ox = w.x - p.x, oy = (w.y - p.y) * (w.y > p.y ? 0.9 : 1.4);
	if (Math.hypot(ox, oy) < WAITS.near) w.x += (ox < 0 ? -1 : 1) * WAITS.steps * dt;
	w.x = clamp(w.x, WALL, width - WALL);
}
/** There's nothing to wait for any more, so they go. Returns whoever's still in sight. */
export function leave(crowd: Waiter[], dt: number): Waiter[] {
	for (const w of crowd) Object.assign(w, { x: w.x - WAITS.hurries * dt, face: -1, goes: true });
	return crowd.filter((w) => w.x > -12);
}
