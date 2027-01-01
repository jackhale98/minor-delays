import type { AlertEffect, FightContent, LoadKind, ShiftKind } from '../../rules/content.ts';
import { fits, knows, type Say } from './shared.ts';
import { amount, each, fields, flag, maybe, more, oneOf, share, word } from '../shape.ts';

export const shiftsShape = fields<FightContent['shifts']>({
	far: fields<FightContent['shifts']['far']>({ health: amount, wave: amount, crowd: amount, breed: amount, tunnel: amount, change: amount, eases: fields<FightContent['shifts']['far']['eases']>({ after: amount, counts: amount }) }),
	platform: fields<FightContent['shifts']['platform']>({ many: more, perMinute: amount }),
	kinds: each(fields<ShiftKind>({ name: word, text: word, growth: more, toughness: more, speed: more, charging: more, hears: more })),
	loads: each(fields<LoadKind>({ name: word, growth: more, powers: more, finds: more, lit: oneOf('sit', 'once', 'each') })),
	alerts: each(fields<AlertEffect>({ name: word, text: word, dark: maybe(amount), ride: maybe(more), shorts: maybe(flag) })),
	fixing: fields<FightContent['shifts']['fixing']>({ find: word, many: more, nearest: more }),
	skips: fields<FightContent['shifts']['skips']>({ start: amount, most: more, found: share }),
	sit: fields<FightContent['shifts']['sit']>({ each: more, least: more, most: more }),
	passing: more,
	beyond: fields<FightContent['shifts']['beyond']>({ wakes: more, every: more })
});

/** What real trains can bring. */
export interface Real { kinds: string[]; loads: string[]; alerts: string[] }
/** What's wrong with content/shifts.json, which has to cover all of that. */
export function checkShifts(c: FightContent, real: Real, say: Say): void {
	const known = knows(say), text = fits(say);
	for (const kind of ['kinds', 'loads', 'alerts'] as const) for (const id of real[kind]) known(c.shifts[kind], id, `shifts: ${kind}`, 'entry');
	if (c.shifts.skips.start > c.shifts.skips.most) say('shifts: skips: you\'d start with more than you can hold.');
	for (const [id, k] of [...Object.entries(c.shifts.kinds), ...Object.entries(c.shifts.alerts)]) text(`shifts: ${id}`, k.text);
}
