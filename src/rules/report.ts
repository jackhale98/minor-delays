import { atPlatform } from './fight.ts';
import type { Log, Run } from './state.ts';

/**
 * A finished shift in ids and numbers, for balancing weapons, powers and growth. The bots make the same ones, so what players do can
 * be set beside what the bots do. It says nothing about who played, on what, or when.
 */
export interface Report extends Log {
	version: 1;
	/** Which numbers it was played with, so shifts from before and after a change aren't mixed. */
	balance: string;
	weapon: string; kind: string; alert: string | null; load: string | null;
	line: string; from: string; to: string; stops: number;
	/** Which way you went, or null if you never left the platform. */
	direction: 0 | 1 | null;
	/** lit: cleared a station. down: ran out of health. home: ended the shift at a station that was already lit. */
	end: 'lit' | 'down' | 'home';
	health: number; killed: number;
}

/** `load` is null for a shift on foot. */
export function report(run: Run, balance: string): Report {
	if (run.phase !== 'over') throw new Error('The shift isn\'t over');
	const { log } = run;
	return {
		version: 1, balance, weapon: run.weapon, kind: run.kind, alert: run.alert?.kind ?? null, load: run.train?.load ?? null,
		line: run.line, from: run.stations[run.home]!, to: run.stations[run.at]!, stops: run.stops, direction: run.stops || (run.fight && !atPlatform(run.fight)) ? run.direction : null, end: run.won ? 'lit' : run.won === false ? 'down' : 'home',
		health: run.health, killed: run.killed, ...structuredClone(log), rooms: log.rooms.map((r) => ({ ...r, seconds: Math.round(r.seconds) }))
	};
}
