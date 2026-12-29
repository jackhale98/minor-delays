import type { Attack, Behavior, Inside, Leaves, Room, Stage } from './content.ts';
import { CLIMBS, crowd } from './growth.ts';
import { REACHED } from './habits.ts';
import { clamp, say } from './hits.ts';
import { pick } from './random.ts';
import type { Boss, Fight, Growth, Sim, Within } from './state.ts';
import { WALL } from './surroundings.ts';

// A boss that's inside something, such as a train at the platform. Its eyes are at one window or another, which is how anybody can tell
// where it is and which door it's making for. When that opens it leans out, and that's the only time it can be hit. Its arms come out of
// the other doors. What it's inside of, and what happens to that once it's dead, is in its own file. boss.ts does the rest.

type Spot = { x: number; y: number };
type Its = Extract<Behavior, { do: 'boss' }>;

/** How long after what it was for a door stays open, and how far into the room things climb out of one. */
const AJAR = 0.5, STEPS = 7;
/** How long it takes to get all the way out, and with it to push her out of where it's going to be. */
export const LEANS = 0.35;
/** How many times as far off as it wakes it starts to look. */
const PEERS = 1.6;

const its = (s: Pick<Sim, 'content'>, boss: Boss) => s.content.enemies[boss.kind]!.behavior as Its;
/** The doors it can lean out of: the ones that are in the room. */
export const outOf = ({ doors }: Inside, { width }: Pick<Room, 'width'>): number[] => doors.filter((x) => x > WALL && x < width - WALL);
/** The window it goes to for a door, or for all of them at once. */
export const by = ({ windows }: Inside, x: number): number => windows.reduce((best, w, i) => (Math.abs(w - x) < Math.abs(windows[best]! - x) ? i : best), 0);
export const leans = (turn: Attack[] | undefined) => turn?.find((part): part is Extract<Attack, { do: 'lean' }> => part.do === 'lean');
/** Whether it's out where it can be got at. */
export const isOut = ({ boss }: Pick<Fight, 'boss'>): boolean => !!boss?.within?.out && boss.within.out.opens <= 0;

export const begin = ({ waits }: Inside): Within => ({ window: waits, moves: 0, next: 0, door: 0, out: null, ajar: [] });

/** Makes up its mind: which turn is next, and at which door. The first is at the one nearest to her. After that it would sooner have a change. */
export function plan({ content, run, fight }: Sim, boss: Boss, { turns }: Stage): void {
	const w = boss.within!, doors = outOf(its({ content }, boss).inside!, fight), near = doors.reduce((best, x, i) => (Math.abs(x - fight.player.x) < Math.abs(doors[best]! - fight.player.x) ? i : best), 0), first = boss.turn < 0 && !boss.stage;
	w.next = first ? 0 : Number(pick(run, turns.map((_, i): [string, number] => [`${i}`, i === boss.turn && turns.length > 1 ? 0 : 1])));
	w.door = first ? near : Number(pick(run, doors.map((_, i): [string, number] => [`${i}`, i === w.door ? 1 : 2])));
}
/** Its eyes, a window at a time, toward where it's going to be. */
export function looks(s: Sim, boss: Boss, turns: Attack[][], dt: number): void {
	const w = boss.within!, { inside } = its(s, boss), { windows, paces } = inside!, wide = leans(turns[w.next])?.wide, to = by(inside!, wide ? s.fight.width / 2 - 1 : outOf(inside!, s.fight)[w.door]!);
	if (w.out || (w.moves -= dt) > 0 || w.window === to) return;
	w.window += Math.sign(to - w.window);
	w.moves = paces;
	say(s, { type: 'looks', x: windows[w.window]!, y: 0 });
}
/** It hasn't woken yet, and it's seen her. */
export function peers(s: Sim, boss: Boss): void {
	const w = boss.within!, { windows, waits, near } = its(s, boss).inside!, p = s.fight.player, to = waits + Math.sign(p.x - windows[waits]!);
	if (w.window !== waits || !windows[to] || Math.hypot(p.x - boss.x, p.y - boss.y) > near * PEERS) return;
	w.window = to;
	say(s, { type: 'looks', x: windows[to]!, y: 0 });
}
/** The door it's at is about to open. */
export function lean({ fight, content }: Sim, boss: Boss, { warns, wide = 0 }: Extract<Attack, { do: 'lean' }>): Spot {
	const w = boss.within!, x = wide ? content.rooms[fight.room]!.lair!.x : outOf(its({ content }, boss).inside!, fight)[w.door]!;
	w.out = { x, opens: warns, since: 0, wide };
	return { x, y: fight.top };
}
/** While it's out, or on its way. One that's out of every door is hit wherever it's nearest to her. */
export function hangs(s: Sim, boss: Boss, e: Growth, dt: number): void {
	const { out } = boss.within!, { player: p, top } = s.fight;
	if (!out) return;
	if (out.opens > 0) {
		if ((out.opens -= dt) > 0) return;
		e.stage = REACHED;
		say(s, { type: 'opens', x: out.x, y: top });
	} else out.since += dt;
	boss.x = out.x;
	e.x = clamp(p.x, out.x - out.wide, out.x + out.wide);
	e.y = boss.y;
}
/** Back in, and the doors shut behind it. */
export function goIn(s: Sim, boss: Boss, e: Growth): void {
	const w = boss.within!;
	if (w.out && w.out.opens <= 0) say(s, { type: 'shuts', x: w.out.x, y: s.fight.top });
	w.out = null;
	e.stage = 0;
}

/** Which way is toward the far end of the room from where it's leaning. In the middle it's either. */
export const onward = ({ width }: Pick<Fight, 'width'>, { x, within }: Boss): 1 | -1 => { const at = within?.out?.x ?? x; return Math.abs(at - width / 2) < 1 ? (within?.door ?? 0) % 2 ? -1 : 1 : at < width / 2 ? 1 : -1; };
/** The door an arm comes out of: the nearest that it isn't leaning out of itself. Out of all of them at once, it reaches over its own shoulder. */
export function reaches(s: Sim, boss: Boss, x: number, lasts: number): number {
	const w = boss.within!, doors = its(s, boss).inside!.doors, near = (all: number[]) => all.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), at = near(w.out?.wide ? doors : doors.filter((d) => d !== w.out?.x));
	if (!w.out?.wide || !outOf(its(s, boss).inside!, s.fight).includes(at)) ajar(w, at, lasts);
	return at;
}
function ajar(w: Within, x: number, lasts: number): void {
	const door = w.ajar.find((d) => d.x === x);
	if (door) door.left = Math.max(door.left, lasts + AJAR); else w.ajar.push({ x, left: lasts + AJAR });
}
/** Small ones climb out of the door farthest from it, or in at an end of the room if it's using them all. */
export function pour(s: Sim, boss: Boss, { kinds, most }: Extract<Attack, { do: 'pour' }>): void {
	const { fight, content } = s, w = boss.within!, { doors } = its(s, boss).inside!, here = w.out?.wide ? [] : outOf(its(s, boss).inside!, fight).filter((d) => d !== w.out?.x), from = here.length ? here : [Math.min(...doors), Math.max(...doors)];
	if (crowd(s, [...fight.growth.filter((e) => e.id !== boss.id), ...fight.coming]) > most) return;
	const x = from.reduce((a, b) => (Math.abs(b - fight.player.x) > Math.abs(a - fight.player.x) ? b : a));
	kinds.forEach((kind, i) => fight.coming.push({ kind, x: clamp(x + (i % 2 ? 7 : -7) * Math.min(1, i), WALL + 8, fight.width - WALL - 8), y: fight.top + STEPS, left: 0.3 + CLIMBS + i * 0.4, ...((content.enemies[kind]!.comes ?? 1) > 1 && { more: content.enemies[kind]!.comes! - 1 }), ...(!i && { got: { hearts: 1, charge: 0 } }) }));
	ajar(w, x, 0.3 + CLIMBS + kinds.length * 0.4);
}
/** Its other doors, a moment on. */
export function doors({ within: w }: Boss, dt: number): void {
	if (!w) return;
	for (const d of w.ajar) d.left -= dt;
	w.ajar = w.ajar.filter((d) => d.left > 0);
}

/** It's dead, and what it was in can go. Returns whether it has. */
export function departs(s: Sim, boss: Boss, { lights, chime, says, shuts, goes, gone }: Leaves, dt: number): boolean {
	const { fight } = s, x = boss.x, y = fight.top, was = boss.gone ?? 0, now = (boss.gone = was + dt), at = (t: number) => was < t && now >= t;
	if (boss.gone === dt) {
		for (const e of fight.growth) say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y });
		Object.assign(fight, { growth: [], spits: [], coming: [], wires: [], sparks: [] });
		fight.player.safe = 99;
		fight.pause = 0.3;
		say(s, { type: 'gives', x, y });
	}
	if (at(lights)) say(s, { type: 'glows', x, y });
	if (at(chime)) { say(s, { type: 'chime', x, y }); say(s, { type: 'voice', says, x, y }); }
	if (at(shuts)) say(s, { type: 'shuts', x, y });
	if (at(goes)) say(s, { type: 'starts', x, y });
	return now >= gone;
}
