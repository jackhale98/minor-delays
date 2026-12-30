import { apart, frozen, hit, hurt, say } from './hits.ts';
import type { Growth, Over, Sim } from './state.ts';
import { TILT } from './surroundings.ts';

// Growth that something in the room has sent flying.

type At = { x: number; y: number };
/** How fast growth that's been hit flies, and how slow it is by the time it's landed. */
const FLUNG = { speed: 620, lands: 95 };
/** Sends growth flying toward something. */
export function throwAt(s: Sim, e: Growth, to: At, { damage, harm }: { damage: number; harm: number }): void {
	const x = to.x - e.x, y = to.y - e.y, d = Math.hypot(x, y) || 1;
	Object.assign(e, { vx: x / d * FLUNG.speed, vy: y / d * FLUNG.speed, stun: Math.max(e.stun, 0.9), flung: { damage, harm: harm * (s.content.enemies[e.kind]!.counts ?? 1) } });
}
/** Sends growth up over everything and down again right there, in this many seconds. However far off that is, it gets there. With `lands`, it hurts her if she's still that close to where it comes down, and it's `by` that does it. */
export function lob(s: Sim, e: Growth, { x, y }: At, takes: number, { damage, harm, lands, by }: { damage: number; harm: number; lands?: number; by?: string }): void {
	Object.assign(e, { vx: 0, vy: 0, stun: Math.max(e.stun, takes + 0.9), flung: { damage, harm: harm * (s.content.enemies[e.kind]!.counts ?? 1), over: { from: { x: e.x, y: e.y }, to: { x, y }, on: 0, takes, ...(by && { lands, by }) } } });
}
/** Where one that's been sent up over everything is by then, and how high, from 0 on the floor to 1 at the top. */
export function flight({ from, to, takes }: Over, on: number): At & { high: number } {
	const far = Math.min(1, Math.max(0, on / takes));
	return { x: from.x + (to.x - from.x) * far, y: from.y + (to.y - from.y) * far, high: 4 * far * (1 - far) };
}
/** Growth in the air comes down, on whatever's there. */
export function land(s: Sim, dt: number): void {
	for (const e of [...s.fight.growth]) {
		if (!e.flung) continue;
		const { over } = e.flung;
		if (over) {
			// With everything stopped it hangs there, and nothing in the way of it pushes it out.
			if (!frozen(s.fight)) over.on += dt;
			const { x, y } = flight(over, over.on);
			Object.assign(e, { x, y, vx: 0, vy: 0 });
			if (over.on < over.takes) continue;
			if (over.by && Math.hypot(s.fight.player.x - x, (s.fight.player.y - y) * TILT) < over.lands!) hurt(s, over.to, over.by);
		}
		const { size } = s.content.enemies[e.kind]!, { damage, harm } = e.flung, on = s.fight.growth.find((o) => o !== e && s.content.enemies[o.kind]!.rooted && apart(o, e) < size + s.content.enemies[o.kind]!.size);
		if (!on && Math.hypot(e.vx, e.vy) > FLUNG.lands) continue;
		Object.assign(e, { flung: undefined, vx: 0, vy: 0 });
		say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y, ...(on && { on: on.id, took: Math.min(harm, on.health) / on.full }) });
		if (on) hit(s, on, harm, { place: true });
		hit(s, e, damage, { place: true });
	}
}
