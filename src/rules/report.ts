import { atPlatform } from './fight.ts';
import type { Found } from './finds.ts';
import type { Log, Run } from './state.ts';

/**
 * A finished shift in ids and numbers, for balancing weapons, powers and growth. The bots make the same ones, so what players do can
 * be set beside what the bots do. It says nothing about who played, on what, or when.
 */
export interface Report extends Log {
	version: 1;
	/** Which numbers it was played with, so shifts from before and after a change aren't mixed. */
	balance: string;
	weapon: string; tool: string | null; /** What she'd bought. */ owns: string[]; kind: string; alert: string | null;
	/** How many stations were lit when she set out. */
	lit: number;
	line: string; from: string; to: string; stops: number;
	/** The stations lit on the way, and what was found. */
	cleared: string[]; found: Found[];
	/** Which way you were going at the end, or null if you never left home, or the way between its rooms. */
	direction: 0 | 1 | null;
	end: 'home' | 'down' | 'gave-up';
	health: number; killed: number;
}

/** Everything that can be in one, so the server can turn away anything else. */
export const FIELDS: Record<keyof Report, true> = {
	version: true, balance: true, weapon: true, tool: true, owns: true, kind: true, alert: true, lit: true, line: true, from: true, to: true, stops: true, cleared: true, found: true, direction: true, end: true, health: true, killed: true,
	hurtBy: true, byPlace: true, specials: true, baits: true, skipped: true, fixed: true, passed: true, load: true, choices: true, rooms: true
};

export function report(run: Run, balance: string): Report {
	if (run.phase !== 'over') throw new Error('The shift isn\'t over');
	const { log } = run;
	return {
		version: 1, balance, weapon: run.weapon, tool: run.tool, owns: [...run.owns], kind: run.kind, alert: run.alerts[0]?.kind ?? null, lit: run.lit.filter((id) => !run.cleared.includes(id)).length, cleared: [...run.cleared], found: structuredClone(run.found),
		line: run.at.line, from: run.been[0] ?? run.home, to: run.at.station, stops: run.stops, direction: run.stops || (run.fight && !atPlatform(run.fight) && run.fight.kind !== 'station' && run.fight.kind !== 'passage') ? run.direction : null, end: run.end!,
		health: run.health, killed: run.killed, ...structuredClone(log), rooms: log.rooms.map((r) => ({ ...r, seconds: Math.round(r.seconds) }))
	};
}
