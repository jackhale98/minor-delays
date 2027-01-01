import type { FightContent, Found, Price, RoomKind } from '../../rules/content.ts';
import { type Part, shapes } from '../../rules/parts.ts';
import { amount, expected, fields, list, maybe, oneOf, parts, whole, word } from '../shape.ts';

// What the checks of more than one kind of file go by.

export type Say = (text: string) => void;
/** Says so if there's nothing by that name. */
export const knows = (say: Say) => (all: object, id: string | undefined, where: string, what: string) => { if (id !== undefined && !Object.hasOwn(all, id)) say(`${where}: there's no ${what} called "${id}".`); };
const TEXT = 60;
/** Says so if a text's too long. */
export const fits = (say: Say) => (where: string, t: string) => { if (t.length > TEXT) say(`${where}: its text is ${t.length} characters, and ${TEXT} is the most. See docs/COPY.md.`); };

export const WILD: readonly RoomKind[] = ['car', 'platform', 'tunnel', 'station', 'beyond'], ROOMS: readonly RoomKind[] = [...WILD, 'home', 'stop', 'passage', 'bus'], USES = { home: ['map', 'weapons', 'machine', 'lights', 'books', 'lamps', 'bus'], stop: ['camp', 'read', 'take', 'tool', 'down', 'bus'], beyond: ['up', 'read', 'take', 'tool', 'unbar', 'board', 'alight', 'swap'] } as const, TOUCHES = oneOf('shock', 'strike');
export const found = { share: amount, perMinute: maybe(amount), minutes: maybe(amount), orRide: maybe(amount), wait: maybe(amount) } satisfies Record<keyof Found, unknown>;

export const doing = parts<Part>(shapes())(), does = maybe(list(doing, 1)), braces = expected('a group of fields in braces', (v) => typeof v === 'object' && v !== null && !Array.isArray(v));

export const price = fields<{ cents?: number; tickets?: number; zone?: string }>({ cents: maybe(whole), tickets: maybe(whole), zone: maybe(word) });
/** The most tickets there's room for. */
const STUBS = 3;
/** Money is for weapons and what goes on them, and tickets are for her. */
export const costs = (c: FightContent, say: Say) => (where: string, { cents, tickets, zone }: Price, money: boolean) => {
	const zones = Object.values(c.finds).flatMap(({ worth }) => (worth.do === 'zone' ? worth.zones : []));
	if (money ? !cents || tickets || zone : cents || !tickets || !zone) say(`${where}: its price should be ${money ? '"cents", because it\'s for the workbench' : '"tickets" and "zone", because it\'s for the fare machine'}.`);
	else if (!money && !zones.includes(zone!)) say(`${where}: there's no zone called "${zone}".`);
	else if (!money && tickets! > STUBS) say(`${where}: it costs ${tickets} tickets, and there's only room for ${STUBS}.`);
};
