import type { DayKind } from '../content/types.ts';

const formats = new Map<string, Intl.DateTimeFormat>();
function parts(time: number, timezone: string) {
	let format = formats.get(timezone);
	if (!format) formats.set(timezone, (format = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })));
	const read = Object.fromEntries(format.formatToParts(time).map((p) => [p.type, Number(p.value)]));
	return read as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
}

/** The local hour of the day, with minutes as a fraction: 22.5 is half past ten at night. */
export function hourOfDay(time: number, timezone: string): number {
	const p = parts(time, timezone);
	return p.hour + p.minute / 60;
}

export interface ServiceDay {
	/** The local date, such as `2026-12-28`. */
	date: string;
	kind: DayKind;
	/** The moment its timetable counts from: noon less twelve hours, which is midnight except on days when the clocks change. */
	start: number;
}

/** The service day some days before or after the one that holds this moment. */
export function serviceDay(time: number, timezone: string, daysOn = 0): ServiceDay {
	const p = parts(time, timezone), noon = new Date(Date.UTC(p.year, p.month - 1, p.day + daysOn, 12));
	const local = parts(noon.getTime(), timezone);
	const shown = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
	const weekday = noon.getUTCDay();
	return {
		date: noon.toISOString().slice(0, 10),
		kind: weekday === 0 ? 'sunday' : weekday === 6 ? 'saturday' : 'weekday',
		start: noon.getTime() - (shown - noon.getTime()) - 12 * 36e5
	};
}
