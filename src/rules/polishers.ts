import { hit, say } from './hits.ts';
import type { Sim } from './state.ts';

// Floor polishers, for any room that has some. Each goes up and down its own row: started, it runs to the other end and stops there, pointing back.
// There's always one at each end. What it runs into on the way is up to whoever's rolling it.

type At = { x: number; y: number };
/** Where one is, the way it points, and how long until it goes. */
export interface Polisher extends At { way: number; ends: [left: number, right: number]; is: 'dead' | 'starts' | 'runs'; left: number; hit: number[]; /** On its way home from whatever it ran into. */ back: boolean; /** Whether it's been into this heap. */ been: boolean }
/** Where each stops at the left and at the right, its row, and the way it points to start with. Then how long any of them takes to get going, and how fast it goes. */
export interface Polishers { polishers: [left: number, right: number, y: number, way: number][]; starts: number; speed: number }
/** All of them, which one she was last beside, and how much longer she can still start it. */
export interface Row { polishers: Polisher[]; by: number; grace: number }

/** How near she has to be to start one, and how much longer she can after she's gone by. Somebody that's `on` another means that one straight away. Then what it does to growth, and how far each way it gets it. */
export const POLISHER = { near: 34, grace: 0.35, on: 14, hurts: 6, wide: 20, deep: 12 };

export const parked = ({ polishers }: Pick<Polishers, 'polishers'>): Row => ({ polishers: polishers.map(([left, right, y, way]) => ({ x: way > 0 ? left : right, y, way, ends: [left, right], is: 'dead', left: 0, hit: [], back: false, been: false })), by: -1, grace: 0 });
export const start = (o: Polisher, { starts }: Pick<Polishers, 'starts'>): void => void Object.assign(o, { is: 'starts', left: starts });
/** It's knocked out before it's got going. */
export const stall = (o: Polisher): void => void Object.assign(o, { is: 'dead', left: 0 });

/** Which one she can start from where she is. It's still that one for a moment after she's gone by, or nearer to another, so a press that's late does what it was for. */
export function beside(all: Row, p: At, dt: number): void {
	const near = all.polishers.map((o, i) => ({ i, d: o.is === 'dead' ? Math.hypot(o.x - p.x, (o.y - p.y) * 1.2) : Infinity })).sort((a, b) => a.d - b.d)[0]!, had = all.polishers[all.by]?.is === 'dead';
	if (near.d < POLISHER.near && (near.i === all.by || near.d < POLISHER.on || !had)) Object.assign(all, { by: near.i, grace: POLISHER.grace });
	else if ((all.grace -= dt) <= 0 || !had) all.by = -1;
}

/** What's in the room for one to run into: whether something knocks it back the way it came, whether it's `met` what it was for, and whether that's coming at it even while it stands there. `bumps` is for the noise, when it's knocked back or turned round. */
export interface Into { knocks: (o: Polisher) => boolean; met: (o: Polisher) => boolean; comes: () => boolean; bumps: (o: Polisher) => void }
/** One of them, a moment on. */
export function rolls(s: Sim, { polishers: all }: Row, o: Polisher, speed: number, { knocks, met, comes, bumps }: Into, dt: number): void {
	const { fight, content } = s, [left, right] = o.ends, home = () => { if (o.is === 'runs') Object.assign(o, { way: -o.way, back: true }); };
	if (o.is === 'dead') return;
	if (o.is === 'starts') {
		if ((o.left -= dt) <= 0) Object.assign(o, { is: 'runs', hit: [], back: false });
		if (comes() && met(o)) home();
		return;
	}
	o.x += o.way * speed * dt;
	for (const e of [...fight.growth]) if (e.id !== fight.boss?.id && e.health > 0 && !o.hit.includes(e.id) && !content.enemies[e.kind]!.rooted && Math.abs(e.x - o.x) < POLISHER.wide + 4 && Math.abs(e.y - o.y) < POLISHER.deep + 4) { o.hit.push(e.id); hit(s, e, POLISHER.hurts, { place: true, pushX: o.way * 180 }); }
	if (knocks(o)) { o.way = -o.way; bumps(o); say(s, { type: 'land', x: o.x, y: o.y, size: 12 }); } else if (!o.back && met(o)) home();
	if (o.way > 0 ? o.x < right : o.x > left) return;
	// If it was the last at the other end it goes straight back.
	const goes = o.way, lone = !all.some((a) => a !== o && (a.is === 'runs' ? a.way !== goes : a.way === goes));
	Object.assign(o, { x: goes > 0 ? right : left, way: -goes, hit: [], back: false, ...(!lone && { is: 'dead', left: 0 }) });
	if (lone) bumps(o);
}
