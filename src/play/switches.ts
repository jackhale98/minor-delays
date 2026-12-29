import type { Line, Timetable } from '../content/types.ts';
import { begin, type Clack, cleared, type Light, step, type Stretch, type Switchboard } from '../rules/switchboard.ts';
import { scheduled } from '../trains/timetable.ts';
import type { BoardRow, LiveTrip } from '../trains/types.ts';
import { dots } from './railway.ts';

/** How much growth is on a train of each load before anyone's touched a switch. */
const ABOARD: Record<BoardRow['load'], number> = { quiet: 2, busy: 3, packed: 5 };
/** The longest a stretch is ever counted as having gone without a train, in minutes. */
const AGES = 15;
/** How near a station a train's drawn, as a share of the stretch, so it's always plain which switch it's on. */
const CLEAR = 0.14;

/** A train on the switchboard. `row` is what this platform's board says of it, if it's still to come here. */
export interface Lamp extends Light { direction: 0 | 1; row: BoardRow | null; /** It hasn't set out yet, so it's at the end of the line. */ parked: boolean }

/** The line as the switchboard has it: a stretch between each station and the next. */
export const stretches = (line: Line): Stretch[] => line.stations.slice(1).map((_, i) => [i, i + 1]);

/** Every train that's really out on the line, and the next one each way even if it hasn't set out. `rows` is the board at `here`, where she's standing. It asks nobody anything. */
export function lamps(line: Line, timetable: Timetable, now: number, live: LiveTrip[] | null, rows: readonly BoardRow[], here: number): Lamp[] {
	const last = line.stations.length - 1, lamp = (trip: string, direction: 0 | 1, at: number, parked: boolean): Lamp => {
		// One standing at a station is on the stretch it's about to take. At hers it isn't past her until it's gone: it can be in for a while before the board says it leaves.
		const row = rows.find((r) => r.trip === trip) ?? null, next = direction ? Math.floor(at) : Math.ceil(at) - 1, on = Math.min(last - 1, Math.max(0, !row ? next : direction ? Math.min(next, here - 1) : Math.max(next, here)));
		return { id: row?.service ?? trip, on, at: Math.min(1 - CLEAR, Math.max(CLEAR, at - on)), load: row ? ABOARD[row.load] : 0, coming: !!row, direction, row, parked };
	};
	const out = dots(line, timetable, now, live).map((d) => lamp(d.trip, d.direction, d.at, false));
	for (const way of [0, 1] as const) {
		const next = rows.find((r) => r.direction === way);
		if (!next || out.some((l) => l.row?.trip === next.trip)) continue;
		// Where it starts from: the first stop the feed has for it, or the first one the timetable does.
		const order = line.stations.map((_, i) => (way ? i : last - i)), from = live?.find((t) => t.trip === next.trip)?.stops[0]?.station ?? order.find((i) => scheduled(line, timetable, i, now - 6e4, next.at).some((d) => d.trip === next.trip)) ?? order[0]!;
		out.push(lamp(next.trip, way, from, true));
	}
	return out;
}
/** How many minutes it's been since a train ran over each stretch, by how far off the last one is now. */
export function since(line: Line, out: readonly Lamp[]): number[] {
	const { minutes } = line, along = ({ on, at }: Lamp) => minutes[on]! + (minutes[on + 1]! - minutes[on]!) * at;
	return stretches(line).map(([a, b]) => Math.min(AGES, ...out.filter((l) => !l.parked && (l.direction ? l.on >= b : l.on < a)).map((l) => (l.direction ? along(l) - minutes[b]! : minutes[a]! - along(l)))));
}

/** The switchboard while she's at one platform. It's put away and taken out again as it was, and the trains move on meanwhile. */
export class Switches {
	readonly line: Stretch[];
	readonly state: Switchboard;
	lamps: Lamp[] = [];
	/** What the train she's waiting for is known by. Until she picks one it's whichever comes first. */
	mine: string | null = null;
	#since: number[] = []; #cut: number | undefined;
	constructor(private on: Line, private here: number, seed: number) { this.line = stretches(on); this.state = begin(seed, this.line.length); }
	/** Where the trains are now. */
	see(all: Lamp[]): void { this.lamps = all; this.#since = since(this.on, all); }
	cut(on: number): void { this.#cut = on; }
	step(dt: number): Clack[] {
		step(this.state, this.line, { here: this.here, mine: this.mine, lights: this.lamps, since: this.#since, cut: this.#cut }, dt);
		this.#cut = undefined;
		return this.state.happened;
	}
	/** How much of the growth on a train she's got off it, from 0 to 1. */
	cleared(row: BoardRow): number { return cleared(this.state.trains[row.service]); }
}
