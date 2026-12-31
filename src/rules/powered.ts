import type { Attack, Behavior, Powered, Stage } from './content.ts';
import { clamp, say } from './hits.ts';
import type { Help } from './parts.ts';
import { random } from './random.ts';
import { roosting } from './roosts.ts';
import type { Boss, Fight, Growth, Power, Ride, Run, Sim } from './state.ts';
import { SPEED } from './fight.ts';

// A boss that's behind mirrors for as long as anything's feeding it. What feeds it are the rides round the room, and each has a switch. She stands by
// one for a moment to stop that ride, and after a while it starts up again, so they all have to be stopped at the same time. Then the mirrors open, and
// that's the only time it can be hit. The rides do the fighting: each has turns of its own, for as long as it's running. boss.ts does the rest.

type Its = Extract<Behavior, { do: 'boss' }>;
type At = { x: number; y: number };

/** How much slower a switch goes back than it goes over, if she steps away from it. */
const BACK = 3;

const its = (s: Pick<Sim, 'content'>, boss: Boss): Powered => (s.content.enemies[boss.kind]!.behavior as Its).powered!;
/** Starting up. It could be any of its turns, so nobody learns them by heart. */
const ride = (run: Run, { ride: id, first, turns }: NonNullable<Stage['runs']>[number]): Ride => ({ id, pulled: 0, off: 0, turn: Math.floor(random(run) * turns.length), since: -first, done: 0 });
export const begin = (run: Run, { stages }: Its): Power => ({ rides: (stages[0]!.runs ?? []).map((one) => ride(run, one)) });
/** Everything there is in this stage starts up. */
export function start(s: Sim, boss: Boss, { runs = [] }: Stage): void {
	boss.power!.rides = runs.map((one) => ride(s.run, one));
	for (const { id } of boss.power!.rides) sound(s, boss, id, 'starts');
}
/** Its mirrors are shut, or it's up in the roof, so nothing gets to it. */
export const mirrored = ({ boss }: Pick<Fight, 'boss'>, e: Growth): boolean => roosting({ boss }, e) || (!!boss?.power && boss.id === e.id && boss.doing !== 'slumps');
/** Where a ride's switch is. */
export const switchAt = ({ switches }: Powered, id: string): At => { const [x, y] = switches[id]!; return { x, y }; };
/** How much of the way a ride is to running again, out of 1. Once it's there it's feeding it. */
export const fed = ({ stays }: Powered, { off }: Ride): number => 1 - clamp(off / stays, 0, 1);
const sound = (s: Sim, boss: Boss, id: string, which: 'starts' | 'stops' | 'opens' | 'shuts') => { const sound = its(s, boss).sounds?.[which]; if (sound) say(s, { type: 'sound', sound, ...(id ? switchAt(its(s, boss), id) : { x: boss.x, y: boss.y }) }); };

/** Its switches go over for as long as she's by them, whatever else is going on, even while everything's stopped. Once they're all off its mirrors open. */
export function pulls(s: Sim, boss: Boss, dt: number): void {
	const { rides } = boss.power!, { player: p } = s.fight, powered = its(s, boss), { needs, near, stays, opens } = powered;
	if (boss.doing === 'slumps') return;
	for (const r of rides) {
		if (r.off > 0) continue;
		const at = switchAt(powered, r.id), by = Math.hypot(p.x - at.x, p.y - at.y) < near && p.thrown <= 0 && p.dashing <= 0;
		r.pulled = clamp(r.pulled + (by ? dt : -dt / BACK) / needs, 0, 1);
		if (r.pulled < 1) continue;
		Object.assign(r, { pulled: 0, off: stays });
		// Whatever it hadn't got to yet, it doesn't do.
		boss.marks = boss.marks.filter((m) => m.by !== r.id || m.left <= 0);
		for (const m of boss.marks) if (m.by === r.id && m.do === 'sweep') delete m.returns;
		sound(s, boss, r.id, 'stops');
	}
	if (!rides.every((r) => r.off > 0)) return;
	Object.assign(boss, { doing: 'slumps', left: opens });
	sound(s, boss, '', 'opens');
}

/** One moment of its rides. `does` starts part of a ride's turn. */
export function run(s: Sim, boss: Boss, stage: Stage, dt: number, does: (part: Attack, by: string) => void): void {
	const { rides } = boss.power!;
	if (boss.doing !== 'turn') {
		if ((boss.left -= dt) > 0) return;
		if (boss.doing === 'slumps') { sound(s, boss, '', 'shuts'); start(s, boss, stage); }
		boss.doing = 'turn';
		return;
	}
	for (const r of rides) {
		if (r.off > 0) {
			if ((r.off -= dt) > 0) continue;
			Object.assign(r, ride(s.run, stage.runs!.find((o) => o.ride === r.id)!));
			sound(s, boss, r.id, 'starts');
			continue;
		}
		const { every, turns } = stage.runs!.find((o) => o.ride === r.id)!, parts = turns[r.turn % turns.length]!;
		r.since += dt;
		while (r.done < parts.length && parts[r.done]!.at <= r.since) does(parts[r.done++]!, r.id);
		if (r.since >= every) Object.assign(r, { turn: r.turn + 1, since: 0, done: 0 });
	}
}

const far = (a: At, b: At) => Math.hypot(a.x - b.x, (a.y - b.y) / SPEED.deep);
/** The switch she'd do well to go to: the first of whichever way round the ones that are still running is shortest. It's where anybody has to stand to win. */
export function helps(s: Sim): Help[] {
	const { boss, player } = s.fight, left = boss?.power && boss.id !== null && boss.doing !== 'slumps' ? boss.power.rides.filter((r) => r.off <= 0).map((r) => switchAt(its(s, boss), r.id)) : [];
	const round = (from: At, to: At[]): number => (to.length ? Math.min(...to.map((at) => far(from, at) + round(at, to.filter((o) => o !== at)))) : 0);
	const [next] = left.toSorted((a, b) => far(player, a) + round(a, left.filter((o) => o !== a)) - far(player, b) - round(b, left.filter((o) => o !== b)));
	return next ? [{ ...next, left: Infinity, must: true }] : [];
}
