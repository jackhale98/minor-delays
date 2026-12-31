import type { FightContent } from './content.ts';
import { lendWeapon } from './loan.ts';
import { flows } from './parts/pipes.ts';
import type { Player, Run, Sim } from './state.ts';

// Weapons that are found and not bought. Each is kept somewhere off its station, and wherever that is, it's the cabinet here. She has one pair of hands, so hers goes in there
// for as long as she's down there. Whichever she comes home with, the other's on the rack.

/** What's in the cabinet at the station she's at: the weapon that's found there, or what she hung up when she took it. */
export function hung(content: FightContent, run: Run): string | undefined {
	return run.beyond?.hung ?? Object.keys(content.weapons).find((id) => { const { from, hidden } = content.weapons[id]!; return from === run.at.station && !hidden && id !== run.weapon && !run.owns.includes(id); });
}
/** Whatever she was in the middle of with the last weapon goes when she has another one: what she'd wound up, what was still to come, and a swing on its way down. */
export function letGo(p: Player): void {
	Object.assign(p, { charge: 0, trail: [], again: [], volley: null, fire: 0.4, primed: false });
	delete p.jet;
	delete p.heft;
	delete p.wound;
}
/** Takes that, and hangs up what she has. Finding one for the first time is what starts whatever's in the pipes. */
export function swap(s: Sim): { id: string; first: boolean } | null {
	const { content, run, fight } = s, p = fight.player, id = hung(content, run);
	if (!id || !run.beyond) return null;
	const first = !run.owns.includes(id) && !!content.weapons[id]!.from;
	const was = run.beyond.hung = run.weapon;
	run.weapon = id;
	letGo(p);
	if (first) { run.owns.push(id); lendWeapon(s, id, was); flows(s); }
	return { id, first };
}
