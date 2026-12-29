import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { shelf } from '../src/rules/shop.ts';

// How the game has been chosen to play, and nothing that would break if it changed. Adding to the game can fail one of these: if
// that's on purpose, change the choice here. Every other test holds whatever is in content/. first-four.test.ts has the rest of them.

/** How many things there are to buy for each weapon. */
const EACH = 3;
/** The fewest and the most there are to buy for her. */
const HERS = [5, 8] as const;
/** How many of the farthest zones nothing asks for, because tickets are left over for Commuter Rail. */
const FARTHEST = 3;
/** The growth there is right by home, and how many minutes away the rest starts. */
const NEAR = ['crawler', 'eel', 'lamp-eater', 'nest'], AWAY = 2;

describe('what\'s for sale', () => {
	const all = shelf(fightContent, []), weapon = (id: string) => Object.hasOwn(fightContent.weapons, id);
	test('each weapon has as much as any other', () => { for (const [id, { hidden }] of Object.entries(fightContent.weapons)) if (!hidden) expect(all.filter((s) => s.weapon === id), id).toHaveLength(EACH); });
	test('there\'s enough for her to have a choice, and little enough to read', () => {
		const hers = all.filter((s) => !s.weapon && !weapon(s.id)).length;
		expect(hers).toBeGreaterThanOrEqual(HERS[0]);
		expect(hers).toBeLessThanOrEqual(HERS[1]);
	});
	test('the first thing money buys is another weapon', () => expect(weapon(all.find((s) => s.price.cents)!.id)).toBe(true));
	test('nothing asks for the farthest zones', () => {
		for (const { worth } of Object.values(fightContent.finds)) if (worth.do === 'zone') for (const { id, price } of all) if (price.zone) expect(worth.zones.indexOf(price.zone), id).toBeLessThan(worth.zones.length - FARTHEST);
	});
});
test('only the first few kinds of growth are found right by home', () => {
	const near = Object.entries(fightContent.enemies).filter(([, e]) => Object.values(e.found).flat().some((x) => (x.minutes ?? 0) < AWAY)).map(([id]) => id);
	expect(near.filter((id) => !NEAR.includes(id))).toEqual([]);
});
