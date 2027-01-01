import type { Frame } from './grids.ts';

// What the customer's drawn with. src/drawing/parts/shops.ts puts it together, and the check for drawings goes by this. Everything that faces a way
// faces right, and it's turned round for left. Its ticket is a drawing of its own that goes on last, or that'd read backward.
//
//   foot      its middle, on the floor
//   cuff      where the arm with the bag comes out of its sleeve
//   hand      on a bag, where the fist goes
//   ticket    where the foot of its ticket goes
//   top       the middle of the eyes under its hat
//   eyes      the middle of each pair between its buttons, two numbers each
//   swirls    three numbers for each of its eyes that's a swirl: across, down, and which size. Those are only for when it can be hurt
//   half      the same for one that's partly behind something. It doesn't turn
//   plugs     where each of the jumper cables goes on a polisher, two numbers each
//   lamp      the middle of its light

/** What's off at each price, in hundredths, and the sizes the swirls come in. */
export const OFF = ['', '25', '50', '75'] as const;
/** The ways a sleeve points, from straight up to straight down, and the ways its eyes look. */
export const SLEEVES = ['up', 'up-right', 'right', 'down-right', 'down'] as const, LOOKS = ['far-left', 'left', 'down', 'right', 'far-right'] as const;
/** How many quarter turns there are to a swirl. */
export const TURNS = 4;

const frames = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}-${i}`), list = (names: readonly string[], ...notes: [string, number][]) => names.map((n) => [n, Object.fromEntries([['foot', 2], ...notes])] as const);
const cuff: [string, number] = ['cuff', 2], ticket: [string, number] = ['ticket', 2];
/** Every drawing it needs, and how many numbers each of its notes has. */
export const CUSTOMER: Record<string, Record<string, number>> = Object.fromEntries([
	...list(['asleep', ...frames('wakes', 3), 'sold', 'spill', 'beaten-2', 'beaten-3', 'coat', ...frames('coat-pulled', 2), ...frames('coat-goes', 2), ...[0, 1, 2].flatMap((n) => frames(`leaves-${n}`, 3))]),
	...[0, 1, 2].flatMap((n) => { const off = n ? [ticket] : []; return [...list([`price-${n}`, `price-${n}-up`], cuff, ['top', 2], ['eyes', (3 - n) * 2], ...off), ...list([`price-${n}-down`, `price-${n}-back`], cuff, ...off), ...list([`wobble-${n}`], ...off)]; }),
	...list(frames('price-0-stomp', 3), cuff), ...list([...frames('price-1-spins', 4), ...frames('price-1-dizzy', 2), ...frames('price-2-aims', 2), 'price-2-sure', ...frames('price-2-runs', 4)], cuff, ticket),
	...list(['small', ...frames('small-runs', 4), ...frames('small-hauls', 2), ...frames('small-trips', 2), ...frames('small-puffs', 2), 'beaten-0', 'beaten-1'], ticket), ...list(frames('small-slaps', 2), cuff, ticket), ...list(frames('heap', 4)),
	...list(['bag', 'bag-up', 'bag-falls', 'bag-lands', 'bag-lies', 'bag-drags', 'bag-out'], ['hand', 2]), ...list(['fist', ...frames('palm', 2), ...SLEEVES.flatMap((way) => [`sleeve-${way}`, `sleeve-small-${way}`]), ...LOOKS.flatMap((way) => [`top-${way}`, `pair-${way}`])]),
	...list(['polisher-dead', 'polisher-spent', ...frames('polisher-home', 2)]), ...list([...frames('polisher-starts', 2), ...frames('polisher-goes', 2)], ['plugs', 4], ['lamp', 2]),
	...list(['sign-sale', 'sign-sold', ...frames('sign-turns', 2), ...OFF.slice(1).flatMap((n) => [`sign-${n}`, `ticket-${n}`, `marked-${n}`])])
]);
/** The ones with swirls for eyes that the game turns. */
export const SWIRLS = [...frames('heap', 4), ...frames('price-1-dizzy', 2)];
const numbers = (f: Frame, name: string): number[] => (f.notes[name] ?? []).filter((n) => typeof n === 'number');
type Eye = [x: number, y: number, size: number];
/** Where each swirl goes on a drawing, and its size. */
export const swirls = (f: Frame, which: 'swirls' | 'half' = 'swirls'): Eye[] => { const all = numbers(f, which); return Array.from({ length: Math.floor(all.length / 3) }, (_, i) => [all[i * 3]!, all[i * 3 + 1]!, all[i * 3 + 2]!]); };
/** The same drawing with every eye that's a swirl screwed shut, for while it can't be hurt. What's in an eye is filled in with the skin round it, up to the edge of the hat. */
export function shut(f: Frame): Frame {
	const rows = f.rows.map((r) => [...r]), at = (x: number, y: number) => f.rows[y]?.[x] ?? '.', inside = (x: number, y: number) => 'kwO'.includes(at(x, y)) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => 'qQj'.includes(at(x + i!, y + j!)));
	for (const [x, y, size] of [...swirls(f), ...swirls(f, 'half')]) {
		const round = Array.from({ length: 24 }, (_, i) => at(Math.round(x + Math.cos(i / 12 * Math.PI) * (size + 3)), Math.round(y + Math.sin(i / 12 * Math.PI) * (size + 3)))), skin = round.filter((c) => c === 'p').length > round.filter((c) => c === 'P').length ? 'p' : 'P', line: number[] = [];
		for (let j = -size - 1; j <= size + 1; j++) for (let i = -size - 1; i <= size + 1; i++) if (Math.hypot(i, j) <= size + 1.5 && inside(x + i, y + j)) { rows[y + j]![x + i] = skin; if (!j && Math.abs(i) < size - 1) line.push(x + i); }
		for (const i of line) for (const j of [0, 1]) rows[y + j]![i] = 'k';
	}
	return { rows: rows.map((r) => r.join('')), notes: f.notes };
}
/** What's wrong with a folder's drawings of it. */
export function checkCustomer(sheet: Record<string, Frame>): string[] {
	return [
		...Object.entries(CUSTOMER).flatMap(([id, notes]) => (sheet[id] ? Object.entries(notes).flatMap(([what, many]) => (numbers(sheet[id]!, what).length === many ? [] : [`[${id}]: it needs a "${what}" note with ${many} numbers.`])) : [`[${id}]: it's part of the boss, and there's no drawing of it.`])),
		...SWIRLS.flatMap((id) => { const all = sheet[id] ? swirls(sheet[id]) : []; return !sheet[id] ? [] : all.length ? all.flatMap(([, , size]) => frames(`swirl-${size}`, TURNS).filter((n) => !sheet[n]?.notes.foot).map((n) => `[${id}]: it has a swirl that's ${size} across, and there's no [${n}] with a foot.`)) : [`[${id}]: it can be hurt then, so it needs a "swirls" note, with three numbers for each eye.`]; })
	];
}
