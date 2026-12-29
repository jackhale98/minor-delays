import { apart, hit, say } from './hits.ts';
import type { Growth, Sim } from './state.ts';

// Growth that something in the room has sent flying.

type At = { x: number; y: number };
/** How fast growth that's been hit flies, and how slow it is by the time it's landed. */
const FLUNG = { speed: 620, lands: 95 };
/** Sends growth flying toward something. */
export function throwAt(s: Sim, e: Growth, to: At, { damage, harm }: { damage: number; harm: number }): void {
	const x = to.x - e.x, y = to.y - e.y, d = Math.hypot(x, y) || 1;
	Object.assign(e, { vx: x / d * FLUNG.speed, vy: y / d * FLUNG.speed, stun: Math.max(e.stun, 0.9), flung: { damage, harm: harm * (s.content.enemies[e.kind]!.counts ?? 1) } });
}
/** Growth in the air comes down, on whatever's there. */
export function land(s: Sim): void {
	for (const e of [...s.fight.growth]) {
		if (!e.flung) continue;
		const { size } = s.content.enemies[e.kind]!, { damage, harm } = e.flung, on = s.fight.growth.find((o) => o !== e && s.content.enemies[o.kind]!.rooted && apart(o, e) < size + s.content.enemies[o.kind]!.size);
		if (!on && Math.hypot(e.vx, e.vy) > FLUNG.lands) continue;
		Object.assign(e, { flung: undefined, vx: 0, vy: 0 });
		say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
		if (on) hit(s, on, harm, { place: true });
		hit(s, e, damage, { place: true });
	}
}
