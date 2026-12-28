import { hourOfDay } from './clock.ts';
import type { BoardRow } from './types.ts';

/** rush: trains every few minutes. day: the usual. late: long waits. owl: nothing until morning, so the tunnels are open. */
export type ShiftKind = 'rush' | 'day' | 'late' | 'owl';

/** The kind of shift, read from the trains themselves: how often they come, and whether they come at all. */
export function shiftKind(rows: BoardRow[], now: number, timezone: string): ShiftKind {
	const next = rows[0];
	if (!next || next.at - now > 40 * 6e4) return 'owl';
	const hour = hourOfDay(now, timezone);
	if (hour >= 22 || hour < 4) return 'late';
	return next.usual > 0 && next.usual <= 4.5 ? 'rush' : 'day';
}
