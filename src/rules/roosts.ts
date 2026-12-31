import type { Behavior, Roosts, Stage } from './content.ts';
import { hit, say } from './hits.ts';
import { random } from './random.ts';
import { bare, collapse, roofOf } from './parts/glazes.ts';
import type { Boss, Fight, Growth, Mark, Roost, Run, Sim } from './state.ts';

// A boss that lives up in a glass roof. It hangs under one bay of it at a time, and nothing gets to it there but the glass over it. When that comes down it
// brings the boss with it, and for as long as that lasts it's something to shoot at. Then it climbs back up under another. It doesn't go anywhere before the
// first time, so the first glass she breaks is over it. In the stage that `falls`, the
// rest of the roof comes in. It has nothing to hold on to after that, so it stays down and fights from there. The glass is in parts/glazes.ts, and boss.ts does the rest.

type Its = Extract<Behavior, { do: 'boss' }>;
type Sweep = Extract<Mark, { do: 'sweep' }>;
const its = (s: Pick<Sim, 'content'>, boss: Pick<Boss, 'kind'>): Its => s.content.enemies[boss.kind]!.behavior as Its;
const roosts = (s: Pick<Sim, 'content'>, boss: Pick<Boss, 'kind'>): Roosts => its(s, boss).roosts!;

/** How far down the floor it lies when it's down, and how long the rest of the roof takes to come in, in seconds. */
const DOWN = 10, COLLAPSES = 2.2;
/** How near the middle of a bay it is when glass from there comes down on it. */
const UNDER = 40;
/** How many arms it has along the floor at once, and how far past her one is once she has nothing more to do about it. */
const ALONG = 2, PAST = 20;
/** How much of the way to where it's going it gets in a second. It drops a lot quicker than it climbs. */
const GOES = { along: 5, up: 5, down: 16 };

/** How long it takes to wake, in seconds. */
export const total = (s: Pick<Sim, 'content'>, boss: Boss): number => its(s, boss).wakes;
/** Where it starts: under the bay nearest its lair. */
export function begin(fight: Fight, x: number): Roost {
	const bays = roofOf(fight)?.part.bays ?? [x], far = bays.map((at) => Math.abs(at - x));
	return { bay: far.indexOf(Math.min(...far)), moves: 0, down: false, low: false };
}
/** Whether it's up there now, or null if nothing that lives in a roof is in here. */
export const perched = ({ boss }: Pick<Fight, 'boss'>): boolean | null => (!boss?.roost ? null : !boss.roost.down);
/** Nothing gets to it from down here. */
export const roosting = ({ boss }: Pick<Fight, 'boss'>, e: Growth): boolean => !!boss?.roost && boss.id === e.id && !boss.roost.down;
/** How near she can come before it wakes. If there's a tool here for her to find, taking that is what wakes it. */
export const wakesAt = ({ content, run }: Sim, boss: Boss): number => (gives(content, run) ? 0 : roosts({ content }, boss).near);
/** Whether there's still a tool in here for her to take. */
export const gives = ({ tools }: Pick<Sim['content'], 'tools'>, run: Run): boolean => Object.entries(tools).some(([id, t]) => t.from === run.at.station && !t.hidden && !run.tools.includes(id));

const under = (fight: Fight, boss: Boss, bay: number): boolean => !!boss.roost && !boss.roost.down && Math.abs(boss.x - roofOf(fight)!.part.bays[bay]!) < UNDER;
/** Glass has gone in a bay. If that's where it is, it isn't going anywhere, even if it had just let go. */
export function caught({ fight }: Sim, boss: Boss, bay: number): void { if (under(fight, boss, bay)) boss.roost!.bay = bay; }
/** Whether there's glass on its way down onto it. */
export const stuck = (fight: Fight, { roost }: Boss): boolean => !!roost && !roost.down && !!roofOf(fight)?.now.drops.some((d) => d.whole && !d.hit && d.bay === roost.bay);
/** Glass has come down through a bay. If it's hanging there, it comes down with it, and whatever it was up to is off, with its arms back in. */
export function felled(s: Sim, boss: Boss, bay: number): void {
	const { fight } = s, { roost } = boss, e = fight.growth.find((e) => e.id === boss.id), here = roofOf(fight);
	if (!roost || !e || !here || !under(fight, boss, bay)) return;
	const { hit: damage, downs } = roosts(s, boss);
	Object.assign(roost, { bay, down: true, fell: true, moves: 0 });
	Object.assign(boss, { doing: 'slumps', left: downs, taken: 0, marks: boss.marks.filter((m) => m.do === 'strike' && m.left <= 0) });
	here.now.drops = here.now.drops.filter((d) => d.whole);
	hit(s, e, damage, { place: true });
	fight.pause = 0.1;
	say(s, { type: 'land', x: e.x, y: fight.top + DOWN, size: 30 });
}
/** Along to another bay, one with glass over it if there is one. */
export function moves(s: Sim, boss: Boss): void {
	const roost = boss.roost!, { now } = roofOf(s.fight)!, all = now.bays.map((_, i) => i), good = all.filter((i) => now.bays[i]!.left > 0), from = [good.filter((i) => i !== roost.bay), good, all].find((some) => some.length)!;
	Object.assign(roost, { bay: from[Math.floor(random(s.run) * from.length)]!, moves: roosts(s, boss).climbs, down: false });
}
/**
 * How far down the floor an arm of its goes along, or null if it has enough of them out. Each takes the top side or the bottom, whichever `to` is in, right to the
 * edge, so there's never a strip left behind one that looks like floor and is really its own body. As long as one could still get to her the next goes the
 * same way as that, so the other side's always clear. Once it's gone by, she can step in behind it, and the next one's after her wherever she is.
 */
export function lane({ fight }: Sim, { marks }: Boss, to: number, deep: number): number | null {
	const { top, bottom, player: p } = fight, out = marks.filter((m): m is Sweep => m.do === 'sweep'), still = out.find((m) => m.left > 0 || m.returns || (m.x - p.x) * Math.sign(m.speed) < PAST);
	return out.length >= ALONG ? null : still ? still.y : to < (top + bottom) / 2 ? top + deep / 2 : bottom - deep / 2;
}
/** Whether it has to go on to its last stage, because there's no glass left to bring it down. */
export const stranded = (fight: Fight, boss: Boss): boolean => { const here = roofOf(fight); return !!boss.roost && !boss.roost.low && !!here && bare(here) && boss.doing !== 'slumps'; };
/** On to its next stage: back up out of reach, or down here for good. The rest of the roof lands on it, so however it came to that, it has no more left than that stage starts with. */
export function goesOn(s: Sim, boss: Boss, { falls, from }: Stage): void {
	if (!falls) return moves(s, boss);
	const e = s.fight.growth.find((e) => e.id === boss.id);
	if (e) e.health = Math.min(e.health, e.full * from);
	Object.assign(boss.roost!, { low: true, down: true, moves: 0 });
	collapse(s, roofOf(s.fight)!, COLLAPSES);
}
/** One moment of getting where it's going. Returns whether it's on its way, and too busy for anything else. */
export function climbs(s: Sim, boss: Boss, e: Growth, dt: number): boolean {
	const roost = boss.roost!, { part } = roofOf(s.fight)!, { top } = s.fight, x = part.bays[roost.bay]!, y = roost.down ? top + DOWN : top - part.up, go = (from: number, to: number, fast: number) => from + (to - from) * Math.min(1, dt * fast);
	if (roost.moves > 0) roost.moves -= dt;
	e.x = go(e.x, x, GOES.along);
	e.y = go(e.y, y, roost.down ? GOES.down : GOES.up);
	Object.assign(boss, { x: e.x, y: e.y });
	return roost.moves > 0;
}
