import { inside } from '../rules/surroundings.ts';
import { aloft } from '../rules/habits.ts';
import { idle } from '../rules/hits.ts';
import { lands, type Slam } from '../rules/heft.ts';
import { shutIn } from '../rules/key.ts';
import { mirrored } from '../rules/powered.ts';
import type { Sim } from '../rules/state.ts';

// How a bot goes about it with something that only comes down where a dash ends: it looks round for where a dash would do the most.

/** How many ways it looks. How near anything it wouldn't hit can be to where she'd be left standing, and what each of those counts against it. */
const WAYS = 16, NEAR = 30, AGAINST = 4;

/** The way to dash that does the most, and how much that is in health, or null if there's nothing worth it from here. */
export function best(s: Sim, part: Slam, wet: boolean, bad: (at: { x: number; y: number }) => boolean): { x: number; y: number; does: number } | null {
	const { fight, content } = s, p = fight.player, full = part.damage + part.charged * p.charge, about = fight.growth.filter((e) => e.health > 0 && !aloft(s, e) && !idle(s, e) && !shutIn(s, e) && !mirrored(s.fight, e));
	let top: { x: number; y: number; does: number } | null = null;
	for (let i = 0; i < WAYS; i++) {
		const x = Math.cos(i / WAYS * Math.PI * 2), y = Math.sin(i / WAYS * Math.PI * 2), at = lands(s, part, { dx: x, dy: y }), end = at.from;
		if (bad(end)) continue;
		if (!wet && fight.things.some((t) => (t.live !== null || t.shorts !== undefined) && inside(t, end))) continue;
		let does = 0;
		for (const e of about) {
			const { size, rooted } = content.enemies[e.kind]!, d = Math.hypot(e.x - at.x, e.y - at.y) - size;
			if (d < part.reach) does += Math.min(e.health, full * (d < part.head ? 1 : part.rest)) * (e.asleep ? 0.3 : 1);
			else if (!rooted && !e.asleep && Math.hypot(e.x - end.x, e.y - end.y) - size < NEAR) does -= AGAINST;
		}
		if (does > (top?.does ?? 0)) top = { x, y, does };
	}
	return top;
}
