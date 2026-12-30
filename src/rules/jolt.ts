import { aloft } from './habits.ts';
import { gift, hit } from './hits.ts';
import { holding, post } from './parts/doors.ts';
import type { Growth, Sim } from './state.ts';
import { loosen, roll } from './surroundings.ts';

/** The car jolts, and everything goes that way but what's braced. She is if she's standing still. With no way it leans, and it all goes to one side: the one the doors are on, or toward the front with a `down` of 1. Unless it isn't to throw `her`. */
export function lurch(s: Sim, way: 1 | -1 | 0, braced: (e: Growth) => boolean = () => false, { down = -1, her = true }: { down?: 1 | -1; her?: boolean } = {}): void {
	const { fight } = s, p = fight.player, damage = gift(s, 'brakeHit');
	fight.lurch = 0.6;
	for (const e of [...fight.growth]) {
		if (aloft(s, e) || braced(e)) continue;
		e.stun = Math.max(e.stun, 0.6);
		if (!s.content.enemies[e.kind]!.rooted) { e.vx += way * 330; if (way) e.thrown = true; else e.vy += down * 330; }
		if (damage) hit(s, e, damage, { second: true });
	}
	loosen(s);
	if (way) roll(s, way);
	if (!her) return;
	if (p.still < 0.12 && p.dashing <= 0) { p.vx += way * 300; if (!way) p.vy += down * 260; p.thrown = 0.5; p.charge = 0; p.trail = []; } else p.charge = 1;
}
/** Whether it has its feet planted: it's about to pounce, holding a door or feeding. Only the brakes throw something like that. */
export const planted = (s: Sim, e: Growth): boolean => holding(s.fight, e) || (e.stun <= 0 && (e.stage === 1 || !!post(s, e)?.at || s.fight.things.some((t) => t.by === e.id && t.fed)));
