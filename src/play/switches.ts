import type { Line, Timetable } from '../content/types.ts';
import { begin, type Board, type Clack, cleared, keeps, type Kept, type Light, putAway, step, type Stretch, type Switchboard } from '../rules/switchboard.ts';
import { board } from '../trains/board.ts';
import { scheduled } from '../trains/timetable.ts';
import type { BoardRow, LiveTrip } from '../trains/types.ts';
import { dots } from './railway.ts';

/** How much growth is on a train of each load before anyone's touched a switch. */
const ABOARD: Record<BoardRow['load'], number> = { quiet: 1, busy: 1, packed: 2 };
/** The longest a stretch is ever counted as having gone without a train, in minutes. */
const AGES = 15;
/** How near a station a train's drawn, as a share of the stretch, so it's always plain which switch it's on. */
const CLEAR = 0.14;

/** How many of a train's next stations it could be seen as far as, and how many of the next trains here are on the sign. */
const AHEAD = 3, NEXT = 3;
/** The next few trains here, soonest first, with at least one each way if there is one. They're the ones she's asked to look after first. */
export function soonest<R extends { direction: 0 | 1 }>(rows: readonly R[]): R[] {
	const next = rows.slice(0, NEXT), other = rows.slice(NEXT).find((r) => next.every((n) => n.direction !== r.direction));
	return other ? [...next.slice(0, -1), other] : next;
}

/** A train on the switchboard. `row` is what this platform's board says of it, if it's still to come here. */
export interface Lamp extends Light { trip: string; direction: 0 | 1; row: BoardRow | null; /** It hasn't set out yet, so it's at the end of the line. */ parked: boolean }

/** The line as the switchboard has it: a stretch between each station and the next. */
export const stretches = (line: Line): Stretch[] => line.stations.slice(1).map((_, i) => [i, i + 1]);

/** Every train that's really out on the line, and those on the sign even if they haven't set out. `rows` is the board at `here`, where she's standing. It asks nobody anything. `full` says how full one is that isn't coming here. */
export function lamps(line: Line, timetable: Timetable, now: number, live: LiveTrip[] | null, rows: readonly BoardRow[], here: number, full: (trip: string, next: number) => BoardRow['load'] = () => 'busy'): Lamp[] {
	const last = line.stations.length - 1, lamp = (trip: string, direction: 0 | 1, at: number, ahead: { to: number; at: number }[], parked: boolean): Lamp => {
		// One standing at a station is on the stretch it's about to take. At hers it isn't past her until it's gone: it can be in for a while before the board says it leaves.
		const row = rows.find((r) => r.trip === trip) ?? null, next = direction ? Math.floor(at) : Math.ceil(at) - 1, on = Math.min(last - 1, Math.max(0, !row ? next : direction ? Math.min(next, here - 1) : Math.max(next, here)));
		return { id: row?.service ?? trip, on, at: Math.min(1 - CLEAR, Math.max(CLEAR, at - on)), load: ABOARD[row?.load ?? (ahead[0] ? full(trip, ahead[0].to) : 'busy')], next: ahead.slice(0, AHEAD).map((s) => ({ to: s.to, left: (s.at - now) / 1e3 })), trip, direction, row, parked, wanted: !!row && soonest(rows).includes(row) };
	};
	const out = dots(line, timetable, now, live).map((d) => lamp(d.trip, d.direction, d.at, d.ahead, false));
	for (const next of soonest(rows)) {
		if (out.some((l) => l.row?.trip === next.trip)) continue;
		const way = next.direction;
		// Where it starts from: the first stop the feed has for it, or the first one the timetable does.
		const order = line.stations.map((_, i) => (way ? i : last - i)), from = live?.find((t) => t.trip === next.trip)?.stops[0]?.station ?? order.find((i) => scheduled(line, timetable, i, now - 6e4, next.at).some((d) => d.trip === next.trip)) ?? order[0]!;
		out.push(lamp(next.trip, way, from, [], true));
	}
	return out;
}
/** How many minutes it's been since a train ran over each stretch, by how far off the last one is now. */
export function since(line: Line, out: readonly Lamp[]): number[] {
	const { minutes } = line, along = ({ on, at }: Lamp) => minutes[on]! + (minutes[on + 1]! - minutes[on]!) * at;
	return stretches(line).map(([a, b]) => Math.min(AGES, ...out.filter((l) => !l.parked && (l.direction ? l.on >= b : l.on < a)).map((l) => (l.direction ? along(l) - minutes[b]! : minutes[a]! - along(l)))));
}

/** The wait she's on, as it's kept on the device: at which station, when that was, how much she's been given there, the board, and the numbers of the trains she's looked after. */
export interface Wait { at: string; when: number; paid: number; board: Kept; numbers: Record<string, string> }

/** The switchboard while she's at one platform. It's put away and taken out again as it was, and the trains move on meanwhile. */
export class Switches {
	readonly line: Stretch[];
	readonly state: Switchboard;
	lamps: Lamp[] = [];
	/** What the train she's waiting for is known by, and how long until its doors open. Until she picks one it's whichever comes first. */
	mine: string | null = null; left = Infinity;
	since: number[] = []; #choose: number | undefined;
	/** The switches she's tapped, in order. Two fingers can come down at once, and each goes in its turn. */
	#cuts: number[] = [];
	/** All that's happened since the screen last looked. A slow phone draws every other step, or fewer, and has to show the ones between too. */
	#news: Clack[] = [];
	/** What each train's known by on the board, which goes on after it's been. */
	#known = new Map<string, string>();
	/** How full each train is, once anyone's asked. It doesn't change. */
	#full = new Map<string, BoardRow['load']>();
	/** The number on the front of each train she's looked after, if it was known when a round with it started. It never turns up halfway through one, or changes. */
	numbers: Record<string, string> = {};
	#front: (trip: string) => string | undefined = () => undefined;
	constructor(private on: Line, private here: number, seed: number, readonly board: Board, row = 0, was?: Kept) { this.line = stretches(on); this.state = begin(seed, this.line.length, row, was); }
	/** Where the trains are now, and what the `front` of each has on it. */
	see(timetable: Timetable, now: number, live: LiveTrip[] | null, rows: readonly BoardRow[], front: (trip: string) => string | undefined = () => undefined): void {
		const { on } = this, last = on.stations.length - 1;
		this.lamps = lamps(on, timetable, now, live, rows, this.here, (trip, next) => {
			const was = this.#full.get(trip);
			if (was) return was;
			// By the gap in front of it where it stops next, the same as anyone standing there would see. Nobody boards at the end of the line.
			const load = next && next < last ? board(on, timetable, next, now, live, 1).find((r) => r.trip === trip)?.load ?? 'busy' : 'quiet';
			this.#full.set(trip, load);
			return load;
		});
		for (const l of this.lamps) if (l.row) this.#known.set(l.trip, l.id); else l.id = this.#known.get(l.trip) ?? l.id;
		this.since = since(on, this.lamps);
		this.#front = front;
	}
	cut(on: number): void { this.#cuts.push(on); }
	choose(which: number): void { this.#choose = which; }
	step(dt: number): Clack[] {
		step(this.state, this.line, this.board, { mine: this.mine === null ? null : { id: this.mine, left: this.left }, lights: this.lamps, since: this.since, cut: this.#cuts.shift(), choose: this.#choose }, dt);
		this.left -= dt;
		this.#choose = undefined;
		this.#news.push(...this.state.happened);
		for (const h of this.state.happened) if (h.type === 'marked' && !this.numbers[h.train]) { const l = this.lamps.find((l) => l.id === h.train), number = l && this.#front(l.trip); if (number) this.numbers[h.train] = number; }
		return this.state.happened;
	}
	/** Everything there is to draw since the last time, once each. */
	news(): Clack[] { const all = this.#news; this.#news = []; return all; }
	putAway(why: Parameters<typeof putAway>[2]): Clack[] { putAway(this.state, this.board, why); this.#cuts = []; this.#news.push(...this.state.happened); return this.state.happened; }
	/** What there is to keep of it. */
	get kept(): Kept { return keeps(this.state); }
	/** How much of the growth on a train she's got off it, from 0 to 1. */
	cleared(row: BoardRow): number { return cleared(this.state.trains[row.service]); }
}
