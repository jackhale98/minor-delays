import { FIELDS, type Report } from '../src/rules/report.ts';

/** The longest one it takes, in letters. A seven-stop trip's is about 2,000. */
export const LONGEST = 8000;
/** The most it takes in a day, and the most it keeps whole. That's about 40 MB, and 160 if every one was as long as it can be. */
export const DAY = 2000, MOST = 20000;
/** Everything in a report is an id, a number or a yes or no, so there's nowhere to put anything else. */
const WORD = /^[\w.:/-]{0,60}$/;
const plain = (v: unknown, deep = 0): boolean => v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && WORD.test(v))
	|| (typeof v === 'object' && deep < 5 && (Array.isArray(v) ? v.every((x) => plain(x, deep + 1)) : Object.entries(v as object).every(([k, x]) => WORD.test(k) && plain(x, deep + 1))));

/** Reads what a game sent, or null if it isn't a report. The id is made up by the game, so the same one sent twice counts once. */
export function read(text: string): { id: string; report: Report } | null {
	if (text.length > LONGEST) return null;
	let sent: unknown;
	try { sent = JSON.parse(text); } catch { return null; }
	const { id, report, ...rest } = (sent ?? {}) as { id?: unknown; report?: Partial<Report> };
	if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id) || Object.keys(rest).length || !report || typeof report !== 'object' || Array.isArray(report)) return null;
	if (report.version !== 1 || typeof report.balance !== 'string' || Object.keys(report).some((k) => !(k in FIELDS)) || !plain(report)) return null;
	return { id, report: report as Report };
}
