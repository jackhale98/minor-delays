import type { FightContent, Price } from './content.ts';
import type { Purse } from './finds.ts';

// What there is to buy at home, and what it costs. Nothing here says what any of it does: a shift is told what she owns when it
// starts, and `gift` adds it up. How hard a station is never depends on it.

/** Something for sale. A weapon with a price is, and so is every upgrade. */
export interface Sale { id: string; name: string; text: string; price: Price; /** The weapon it's for, if it's for one. */ weapon?: string }
/** What's been bought, and what's left to spend. */
export interface Means { purse: Purse; owns: readonly string[] }

/** What a save says she owns that the game knows, once each. What it doesn't know stays in the save, in case it comes back. */
export const real = (content: FightContent, owns: readonly string[]): string[] => [...new Set(owns)].filter((id) => Object.hasOwn(content.upgrades, id) || Object.hasOwn(content.weapons, id));
/** Whether she can take a weapon: it never had a price, or she's paid it or found it. Whoever paid for one that's since been retired still has it. */
export const armed = (content: FightContent, owns: readonly string[], weapon: string): boolean => Object.hasOwn(content.weapons, weapon) && (owns.includes(weapon) || (!content.weapons[weapon]!.price && !content.weapons[weapon]!.from && !content.weapons[weapon]!.hidden));

/** The zones of the tickets, nearest first. */
const zones = (content: FightContent): string[] => Object.values(content.finds).flatMap(({ worth }) => (worth.do === 'zone' ? worth.zones : []));
/** Puts prices in order. A farther zone is dearer than more tickets from a nearer one. */
const rank = (content: FightContent, { cents, tickets, zone }: Price): number => cents ?? zones(content).indexOf(zone) * 100 + tickets;

/** Everything there is to buy, and whatever she has, the cheapest first. */
export function shelf(content: FightContent, owns: readonly string[]): Sale[] {
	const kept = (id: string, hidden?: boolean) => !hidden || owns.includes(id);
	return [
		...Object.entries(content.weapons).flatMap(([id, { name, text, price, hidden }]) => (price && kept(id, hidden) ? [{ id, name, text, price }] : [])),
		...Object.entries(content.upgrades).flatMap(([id, { name, text, price, weapon, hidden }]) => (kept(id, hidden) ? [{ id, name, text, price, weapon }] : []))
	].sort((a, b) => rank(content, a.price) - rank(content, b.price));
}

/** The tickets a price would take, nearest zone first: the lowest that will do. There are fewer than it asks for if she hasn't enough. */
export function takes(content: FightContent, { tickets }: Purse, { tickets: n = 0, zone }: Price): string[] {
	const all = zones(content), least = all.indexOf(zone ?? '');
	return least < 0 ? [] : all.slice(least).flatMap((z) => Array<string>(Math.min(n, tickets[z] ?? 0)).fill(z)).slice(0, n);
}
export const affords = (content: FightContent, purse: Purse, price: Price): boolean => (price.cents === undefined ? takes(content, purse, price).length === price.tickets : purse.cents >= price.cents);

/** What's left once something's been paid for. */
export function pay(content: FightContent, purse: Purse, price: Price): Purse {
	const tickets = { ...purse.tickets };
	for (const zone of takes(content, purse, price)) if (!--tickets[zone]!) delete tickets[zone];
	return { cents: purse.cents - (price.cents ?? 0), tickets };
}

/** Buys something, or null if she can't: it's not for sale, she has it, it's for a weapon she hasn't got, or it costs too much. What's left and what she owns come back together, so they're kept together. */
export function buy(content: FightContent, { purse, owns }: Means, id: string): { purse: Purse; owns: string[] } | null {
	const sale = shelf(content, []).find((s) => s.id === id);
	if (!sale || owns.includes(id) || (sale.weapon && !armed(content, owns, sale.weapon)) || !affords(content, purse, sale.price)) return null;
	return { purse: pay(content, purse, sale.price), owns: [...owns, id] };
}
