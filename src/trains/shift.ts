import { hourOfDay } from './clock.ts';
import type { BoardRow } from './types.ts';

/** rush: trains every few minutes. day: the usual. late: long waits. owl: nothing until morning, so the tunnels are open. */
export type ShiftKind = 'rush' | 'day' | 'late' | 'owl';

/** The kind of shift, read from the trains themselves: how often they come, and whether they come at all. */
export function shiftKind(rows: BoardRow[], now: number, timezone: string): ShiftKind {
	const next = ([0, 1] as const).flatMap((direction) => rows.find((r) => r.direction === direction) ?? []);
	// Once the next train either way is the first of a new day, the last one has gone.
	if (next.every((r) => r.first)) return 'owl';
	const hour = hourOfDay(now, timezone), usual = next.map((r) => r.usual).filter(Boolean);
	if (hour >= 22 || hour < 4) return 'late';
	return usual.length && Math.min(...usual) <= 4.5 ? 'rush' : 'day';
}
