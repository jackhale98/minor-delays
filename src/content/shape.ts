// Describes what a content file has to look like, so a mistake in one gets a sentence and not a strange fight.

type Say = (text: string) => void;
type Check = (value: unknown, where: string, say: Say) => void;
/** A field that can be left out. */
interface Maybe { maybe: Check }
/** One entry for every field of T. The compiler asks for any that are missing here, and for `maybe` wherever a field is optional. */
export type Fields<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? Maybe : Check };

export const expected = (what: string, ok: (value: unknown) => boolean): Check => (value, where, say) => { if (!ok(value)) say(`${where} should be ${what}, and it's ${value === undefined ? 'missing' : JSON.stringify(value)}.`); };
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const maybe = (check: Check): Maybe => ({ maybe: check });
/** Zero or more. */
export const amount = expected('a number, zero or more', (v) => isNumber(v) && v >= 0);
/** One or more, with nothing left over. */
export const whole = expected('a whole number, one or more', (v) => Number.isSafeInteger(v) && (v as number) > 0);
export const more = expected('a number above zero', (v) => isNumber(v) && v > 0);
/** From nothing to all of it. */
export const share = expected('from 0 to 1', (v) => isNumber(v) && v >= 0 && v <= 1);
/** Some of it, or all of it. */
export const some = expected('above 0, and 1 at most', (v) => isNumber(v) && v > 0 && v <= 1);
export const number = expected('a number', isNumber);
export const flag = expected('true or false', (v) => typeof v === 'boolean');
export const word = expected('some text', (v) => typeof v === 'string' && v.trim() !== '');
export const color = expected('a color like #54d6d0', (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));
/** Right, or left. */
export const way = expected('1 or -1', (v) => v === 1 || v === -1);
export const oneOf = (...options: string[]): Check => expected(`one of ${options.join(', ')}`, (v) => options.includes(v as string));

export const list = (of: Check, least = 0): Check => (value, where, say) => {
	if (!Array.isArray(value)) return say(`${where} should be a list, and it's ${value === undefined ? 'missing' : JSON.stringify(value)}.`);
	if (value.length < least) say(`${where} is empty.`);
	value.forEach((v, i) => of(v, `${where} ${i + 1}`, say));
};
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const fields = <T>(shape: Fields<T>): Check => (value, where, say) => {
	if (!isObject(value)) return say(`${where} should be a group of fields in braces.`);
	const all = shape as Record<string, Check | Maybe>;
	for (const [name, check] of Object.entries(all)) {
		if (typeof check === 'function') check(value[name], `${where}: ${name}`, say);
		else if (value[name] !== undefined) check.maybe(value[name], `${where}: ${name}`, say);
	}
	for (const name of Object.keys(value)) if (!Object.hasOwn(all, name)) say(`${where}: nothing reads "${name}". It can have ${Object.keys(all).join(', ')}.`);
};
/** The sounds something makes, by name, from content/sounds/. */
export const sounds = maybe(fields<{ warns?: string; comes?: string; over?: string }>({ warns: maybe(word), comes: maybe(word), over: maybe(word) }));
/** A group whose names are free, or from a list. */
export const each = (of: Check, names?: readonly string[]): Check => (value, where, say) => {
	if (!isObject(value)) return say(`${where} should be a group of fields in braces.`);
	for (const [name, v] of Object.entries(value)) { if (names && !names.includes(name)) say(`${where}: nothing uses "${name}". It can be ${names.join(', ')}.`); of(v, `${where}: ${name}`, say); }
};
/** Something that says what it does, with the fields that go with that. */
export const parts = <T extends { do: string }>(kinds: { [K in T['do']]: Fields<Omit<Extract<T, { do: K }>, 'do'>> }) => (allowed: readonly string[] = Object.keys(kinds)): Check => (value, where, say) => {
	const does = isObject(value) ? value.do : undefined;
	if (typeof does !== 'string' || !Object.hasOwn(kinds, does)) return say(`${where}: there's nothing called "${does}". It can be ${allowed.join(', ')}.`);
	if (!allowed.includes(does)) return say(`${where}: "${does}" doesn't work here. It can be ${allowed.join(', ')}.`);
	fields({ do: word, ...(kinds as Record<string, object>)[does] } as Fields<object>)(value, `${where} (${does})`, say);
};
