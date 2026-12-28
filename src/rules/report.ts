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
	weapon: string; /** What she'd bought. */ owns: string[]; kind: string; alert: string | null;
	line: string; from: string; to: string; stops: number;
	/** The stations lit on the way, and what was found. */
	cleared: string[]; found: Found[];
	/** Which way you were going at the end, or null if you never left home. */
	direction: 0 | 1 | null;
	end: 'home' | 'down' | 'gave-up';
	health: number; killed: number;
}

export function report(run: Run, balance: string): Report {
	if (run.phase !== 'over') throw new Error('The shift isn\'t over');
	const { log } = run;
	return {
		version: 1, balance, weapon: run.weapon, owns: [...run.owns], kind: run.kind, alert: run.alert?.kind ?? null, cleared: [...run.cleared], found: structuredClone(run.found),
		line: run.line, from: run.stations[run.home]!, to: run.stations[run.at]!, stops: run.stops, direction: run.stops || (run.fight && !atPlatform(run.fight) && run.fight.kind !== 'station') ? run.direction : null, end: run.end!,
		health: run.health, killed: run.killed, ...structuredClone(log), rooms: log.rooms.map((r) => ({ ...r, seconds: Math.round(r.seconds) }))
	};
}
