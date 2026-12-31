import type { FightContent } from './content.ts';
import type { Run } from './state.ts';

/** One station's lamp on the board at home. */
export interface StationLamp {
	id: string;
	lit: boolean;
	/** There's still a tool or a weapon to find there, which opens a way somewhere. */
	tool: boolean;
	/** There's still something there to take home. */
	keep: boolean;
}

/**
 * A lamp for each of those stations, in their order, lit for each one that is. When she's thrown the switch at home, its own is out, so `atHome` says whether it's on.
 * Nothing's said about a station that isn't lit. Whatever draws a board goes by this, so no two of them disagree.
 */
export function stationLamps({ keeps, tools, weapons }: Pick<FightContent, 'keeps' | 'tools' | 'weapons'>, run: Pick<Run, 'lit' | 'home' | 'has' | 'tools' | 'owns'>, stations: readonly string[], atHome: boolean): StationLamp[] {
	const waits = (all: Record<string, { from?: string; hidden?: boolean }>, got: readonly string[], at: string) => Object.entries(all).some(([id, t]) => t.from === at && !t.hidden && !got.includes(id));
	return stations.map((id) => {
		const lit = run.lit.includes(id) && (id !== run.home || atHome);
		return { id, lit, tool: lit && (waits(tools, run.tools, id) || waits(weapons, run.owns, id)), keep: lit && Object.entries(keeps).some(([k, { at, hidden }]) => at === id && !hidden && !run.has.includes(k)) };
	});
}
