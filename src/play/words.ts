/** Times and lengths, the way a departure board and a person say them. */
const formats = new Map<string, Intl.DateTimeFormat>();
export function clockTime(at: number, timeZone: string): string {
	let f = formats.get(timeZone);
	if (!f) formats.set(timeZone, (f = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })));
	return f.format(at);
}
/** How long until a train, from milliseconds. */
export const nextTime = (left: number): string => (left < 55e3 ? `${Math.max(1, Math.ceil(left / 1000))} sec` : `${Math.round(left / 6e4)} min`);
/** One stop, two stops. */
export const count = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
/** 35 cents, or $6.10. */
export const money = (cents: number): string => (cents < 100 ? `${cents} cents` : `$${(cents / 100).toFixed(2)}`);
/** What she's asked to do at the switchboard. A train has its real number if anyone's said, or its number on the board there. */
export const keepClean = ({ last, name, n }: { last: boolean; name: string; n: number }): string => `Keep ${last ? `your train${name && ` ${name}`}` : name || n ? `train ${name || n}` : 'the green train'} clean to`;
export const list = (names: string[]): string => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
