import type { System } from '../content/map.ts';
import type { Line } from '../content/types.ts';
import type { AlertEffect } from '../rules/content.ts';
import { type Layout, toward } from '../map/layout.ts';
import type { LiveAlert } from '../trains/alerts.ts';

/** How long it takes to step up to a line or back, in milliseconds, and in how many jumps. */
const STEP = 260, JUMPS = 8;

/** What somebody's looking at on the map at home: all of it or one line, and the stop they've picked. The page draws it. */
export class WallMap {
	/** The line that's up close, or null for the whole map. */
	up = $state<string | null>(null);
	picked = $state('');
	/** Whether the picked stop's card is out. */
	reading = $state(false);
	/** The stop under a finger or the mouse. */
	over = $state<string | null>(null);
	/** For someone who's asked their device for less movement. */
	calm = false;

	constructor(readonly system: System, private home: string) { this.open(); }
	/** Back to how it is when you walk up to it. */
	open(): void { Object.assign(this, { up: null, picked: this.home, reading: false, over: null }); }
	/** Picks a stop. From the whole map that brings its line up close, if it's one you can ride. Up close it gets the card out, or puts it away. */
	choose(id: string | null): void {
		if (this.up) this.reading = !!id && !(this.reading && this.picked === id);
		else if (id) this.up = this.system.runs.findLast((r) => r.open && r.stations.some((s) => s.id === id))?.line.id ?? null;
		// The name of one that isn't open stays up.
		this.over = this.up ? null : id;
		if (id) this.picked = id;
	}
	/** Moves along a line to the next stop that way. */
	push(layout: Layout, dx: number, dy: number): void {
		const to = toward(this.system, layout, this.over ?? this.picked, dx, dy);
		if (!to) return;
		this.picked = to;
		if (this.up) this.reading = true; else this.over = to;
	}
	/** How far one view has turned into the other after so many milliseconds, or null once it's there. */
	turned(after: number): number | null { return this.calm || after >= STEP ? null : Math.round((1 - (1 - after / STEP) ** 2) * JUMPS) / JUMPS; }
	/** Whether the lights go out for a moment every so often, at a lit station with trouble. */
	flickers(lit: ReadonlySet<string>, trouble: ReadonlySet<string>): boolean { return !this.calm && [...trouble].some((id) => lit.has(id)); }
	/** Steps back once. False if there was nowhere to step back to. */
	back(): boolean {
		if (!this.up) return false;
		Object.assign(this, { up: null, reading: false, over: null });
		return true;
	}
}

/** The stations an alert names. One about the whole line names none of them. */
export const troubled = (line: Line, alert: LiveAlert | null): Set<string> => new Set(alert?.stations.map((i) => line.stations[i]!.id));

/** Trouble along the whole line, in words. It's nowhere in particular, so no stop shows it. */
export const everywhere = (line: Line, alert: LiveAlert | null, kinds: Record<string, AlertEffect>): string => (alert && !alert.stations.length ? `${line.name}. ${kinds[alert.kind]!.name}. ${kinds[alert.kind]!.text}` : '');

/** The one thing most worth knowing about a station: trouble there now, then a note, then a fact. Nobody knows much about a dark one. */
export function says({ system, id, lit, trouble }: { system: System; id: string; lit: boolean; trouble: AlertEffect | null }): string {
	if (trouble) return `${trouble.name}. ${trouble.text}`;
	const note = [...system.notes.values()].find((n) => n.station === id);
	return note?.text ?? (lit ? system.runs.find((r) => r.open?.stations[id])?.open!.stations[id]!.note ?? '' : '');
}
