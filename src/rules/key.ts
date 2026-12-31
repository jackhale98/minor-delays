import { CLEAR, doorways } from './parts/doors.ts';
import { byEnd, middle } from './parts/ends.ts';
import { byWay, locks, NEAR } from './parts/locks.ts';
import { closes, rides } from './parts.ts';
import { apart, gift, say } from './hits.ts';
import { shutUp } from './runaway.ts';
import type { Growth, Sim } from './state.ts';

// Locking things in a fight: the doors of a room, the side doors of a train, or the cabinet growth has nested in. There's one padlock, so there's one
// lock at a time, and locking something else lets the first go. The door to the next car's one of those too. A door stays shut until she wants the padlock back. A nest works its way out.

/** What the padlock's on. For a door, `x` is where it is, and for a nest `left` is how many seconds it holds. */
export type Key = { on: 'way' | 'doors' | 'end'; x: number } | { on: 'cabinet'; id: number; left: number };
declare module './state.ts' {
	interface Fight {
		/** What she's locked. */
		key?: Key;
	}
}

/** How near a door she has to be, and how long she has to stand there. How near a train's doors, and a nest. */
export const REACH = { way: NEAR, still: 0.6, doors: { wide: 30, deep: 40 }, nest: 40 };
/** How many seconds a nest is shut in for, and how much of its health it has to have. With less than that it's lost its door. */
const NEST = { holds: 10, from: 0.5 };

/** Whether she has it out. In a room with doors for it she has, whichever tool she came with. */
export const carries = (s: Sim): boolean => gift(s, 'locks') > 0 || (!!locks(s.fight) && s.run.tools.some((id) => s.content.tools[id]?.gives.locks));
/** Whether growth's shut in, so nothing gets out of it and nothing gets in: behind her padlock, behind steel of its own, or by what the room does. */
export const shutIn = ({ fight }: Pick<Sim, 'fight'>, e: Growth): boolean => (fight.key?.on === 'cabinet' && fight.key.id === e.id) || shutUp(fight, e) || closes({ fight }, e);
/** What she could lock from here at the press of a button, and where it is. A room's own doors need no button. */
export function lockable(s: Sim): { key: Key; x: number; y: number } | null {
	const { fight } = s, p = fight.player;
	if (fight.over || !carries(s)) return null;
	const nest = fight.growth.filter((e) => s.content.enemies[e.kind]!.behavior.do === 'breed' && !s.content.enemies[e.kind]!.doorless && e.health > e.full * NEST.from && !shutIn(s, e) && apart(e, p) < REACH.nest).sort((a, b) => apart(a, p) - apart(b, p))[0];
	if (nest) return { key: { on: 'cabinet', id: nest.id, left: NEST.holds }, x: nest.x, y: nest.y };
	const door = rides(fight) ? doorways(fight).find(({ part, left, now }) => part.on === undefined && left <= 0 && now.by === undefined && !now.clears && Math.abs(now.x - p.x) < REACH.doors.wide && p.y < fight.top + REACH.doors.deep) : undefined;
	if (door) return { key: { on: 'doors', x: door.now.x }, x: door.now.x, y: fight.top };
	const end = byEnd(fight);
	return end === undefined ? null : { key: { on: 'end', x: end }, x: end, y: middle(fight) };
}
/** Lets go of whatever's locked. */
export function letGo(s: Sim): void {
	const { fight } = s, { key } = fight;
	if (!key) return;
	delete fight.key;
	if (key.on === 'doors') fight.exits = [...fight.exits, key.x].sort((a, b) => a - b);
	const at = key.on === 'cabinet' ? fight.growth.find((e) => e.id === key.id) : { x: key.x, y: key.on === 'end' ? middle(fight) : fight.top };
	if (at) say(s, { type: 'unlocks', x: at.x, y: at.y });
}
export function lock(s: Sim, key: Key): void {
	const { fight } = s, nest = key.on === 'cabinet' ? fight.growth.find((e) => e.id === key.id) : undefined;
	letGo(s);
	fight.key = { ...key };
	// These shut, and they aren't among the ones that open from then on.
	if (key.on === 'doors') {
		fight.exits = fight.exits.filter((x) => x !== key.x);
		for (const { now } of doorways(fight)) if (now.x === key.x) Object.assign(now, { clears: true, closes: CLEAR.in });
	}
	say(s, { type: 'locks', x: nest?.x ?? (key as { x: number }).x, y: nest?.y ?? (key.on === 'end' ? middle(fight) : fight.top) });
}
/** One moment of it. Standing still by one of the room's own doors is all it takes to lock that. */
export function turnKey(s: Sim, dt: number): void {
	const { fight } = s, { key } = fight;
	if (key?.on === 'cabinet' && ((key.left -= dt) <= 0 || !fight.growth.some((e) => e.id === key.id))) letGo(s);
	if (!locks(fight) || !carries(s)) return;
	const way = byWay(s);
	if (way && fight.player.still >= REACH.still && fight.player.thrown <= 0) lock(s, { on: 'way', x: way.x });
}
/** How far she's got with locking the door she's by, out of 1. */
export function turning(s: Sim): { x: number; far: number } | null {
	const way = locks(s.fight) && carries(s) && !s.fight.over ? byWay(s) : undefined;
	return way ? { x: way.x, far: Math.min(1, s.fight.player.still / REACH.still) } : null;
}
