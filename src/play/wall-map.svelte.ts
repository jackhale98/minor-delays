import type { System } from '../content/map.ts';
import type { Line } from '../content/types.ts';
import { type Layout, toward } from '../map/layout.ts';
import type { LiveAlert } from '../trains/alerts.ts';
import { about } from './notice.ts';

/** How long it takes to step up to a line or back, in milliseconds, and in how many jumps. */
const STEP = 260, JUMPS = 8;

/** What somebody's looking at on the map at home: all of it or one line, and the stop they've picked. The page draws it. */
export class WallMap {
	/** The line that's up close, or null for the whole map. */
	up = $state<string | null>(null);
	picked = $state('');
	/** Which of the map's runs that is, the one with the picked stop on it. A line that forks has more than one. */
	lead = $state(-1);
	/** Whether the picked stop's card is out. */
	reading = $state(false);
	/** The stop under a finger or the mouse. */
	over = $state<string | null>(null);
	/** How far along she's slid a line that's too long for the screen. */
	slide = $state(0);
	/** For someone who's asked their device for less movement. */
	calm = false;

	system = $state.raw<System>()!;
	/** The line she's on. */
	#here: string | null = null;
	constructor(system: System, private home: string) { this.open(system); }
	/** Back to how it is when you walk up to it, by now. */
	open(system = this.system, here = this.#here): void { this.system = system; this.#here = here; Object.assign(this, { up: null, picked: this.home, reading: false, over: null, slide: 0 }); this.#follow(); }
	/** Keeps to the run that's up for as long as the picked stop's on it. */
	#follow(): void {
		const { runs } = this.system, on = (r: System['runs'][number] | undefined) => r?.line.id === this.up && r.stations.some((s) => s.id === this.picked);
		if (!this.up) this.lead = -1;
		else if (!on(runs[this.lead])) { const at = runs.findIndex(on); this.lead = at < 0 ? runs.findIndex((r) => r.line.id === this.up) : at; }
	}
	/** Picks a stop. From the whole map that brings its line up close, if it's one you can ride. Where two of those meet it's the one she's on. Up close it gets the card out, or puts it away. */
	choose(id: string | null): void {
		if (this.up) this.reading = !!id && !(this.reading && this.picked === id);
		else if (id) { const all = this.system.runs.filter((r) => r.open && r.stations.some((s) => s.id === id)); this.up = (all.find((r) => r.line.id === this.#here) ?? all.at(-1))?.line.id ?? null; }
		// The name of one that isn't open stays up.
		this.over = this.up ? null : id;
		if (id) this.picked = id;
		this.#follow();
	}
	/** Goes straight to a line, with nothing picked but the stop it ends at. */
	near(line: string): void { Object.assign(this, { up: line, picked: this.system.runs.find((r) => r.line.id === line)!.stations.at(-1)!.id, reading: false, over: null, slide: 0 }); this.#follow(); }
	/** Goes straight to a stop on a line, with its card out. */
	show(line: string, id: string): void { Object.assign(this, { up: line, picked: id, reading: true, over: null }); this.#follow(); }
	/** Moves along a line to the next stop that way. */
	push(layout: Layout, dx: number, dy: number): void {
		const to = toward(this.system, layout, this.over ?? this.picked, dx, dy);
		if (!to) return;
		this.picked = to;
		this.#follow();
		if (this.up) this.reading = true; else this.over = to;
	}
	/** How far one view has turned into the other after so many milliseconds, or null once it's there. */
	turned(after: number): number | null { return this.calm || after >= STEP ? null : Math.round((1 - (1 - after / STEP) ** 2) * JUMPS) / JUMPS; }
	/** Whether the lights go out for a moment every so often, at a lit station with trouble. */
	flickers(lit: ReadonlySet<string>, trouble: ReadonlyMap<string, string>): boolean { return !this.calm && [...trouble.keys()].some((id) => lit.has(id)); }
	/** Steps back once. False if there was nowhere to step back to. */
	back(): boolean {
		if (!this.up) return false;
		Object.assign(this, { up: null, reading: false, over: null });
		this.#follow();
		return true;
	}
}

/** The stations the alerts name, each with the sign for the first of them, the same one as when she was told. One about the whole line names none. */
export const troubled = (line: Line, alerts: readonly LiveAlert[]): Map<string, string> => new Map(alerts.toReversed().flatMap((a) => a.stations.map((i) => [line.stations[i]!.id, about(a).sign] as const)));

/** The one thing most worth knowing about a station: trouble there now, then a note, then a fact. Nobody knows much about a dark one. */
export function says({ system, id, lit, trouble }: { system: System; id: string; lit: boolean; trouble: string }): string {
	if (trouble) return trouble;
	const note = [...system.notes.values()].find((n) => n.station === id);
	return note?.text ?? (lit ? system.runs.find((r) => r.open?.stations[id])?.open!.stations[id]!.note ?? '' : '');
}
