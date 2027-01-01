import type { Frame } from './grids.ts';

// What the customer's drawn with. src/drawing/parts/shops.ts puts it together, and everything it needs to know about a drawing is in that
// drawing's notes, so a new one can be any size. A note is a column and a row, or two of those.
//
//   foot      the middle of it, on the floor
//   cuff      where the arm with the bag comes out of its sleeve
//   over      where its hand is when the bag's up over its head
//   arms      where each of its arms starts, once it has nothing to hold
//   eyes      each of its eyes, for when it has a look before it gets up
//   stars     the middle of the stars that go round its head
//   ticket    the middle of its ticket
//   stamp     the middle of the big one, when it's marked down
//   hand      where the bag's held
//   plugs     where each of the jumper cables goes on
//   lamp      where a polisher's light comes from
//
// With `faces right` it's turned round when it's going left, and it leans as far as it's going to already. Its ticket is put on afterward, so it
// never reads backward. Swirly eyes are only for when it can be hurt: `dizzy` and `heap`, and nothing else. A pose can be several drawings, numbered from 1.

/** Each pose, for which of its sizes, from all four of them to the last one, and the notes it needs, with how many numbers are in each. */
export const CUSTOMER: Record<string, { sizes?: readonly number[]; notes: Record<string, number> }> = {
	asleep: { notes: { foot: 2, eyes: 4 } },
	walks: { sizes: [0, 1, 2], notes: { foot: 2, cuff: 2, over: 2 } },
	alone: { sizes: [3], notes: { foot: 2, arms: 4 } },
	runs: { sizes: [2], notes: { foot: 2, cuff: 2 } },
	dizzy: { sizes: [1], notes: { foot: 2, cuff: 2, stars: 2 } },
	wobbles: { sizes: [0, 1, 2, 3], notes: { foot: 2 } },
	heap: { sizes: [0, 1, 2, 3], notes: { foot: 2 } },
	marked: { sizes: [0, 1, 2], notes: { foot: 2, stamp: 2 } },
	bag: { notes: { foot: 2, hand: 2 } },
	'polisher-dead': { notes: { foot: 2 } },
	'polisher-goes': { notes: { foot: 2, plugs: 4, lamp: 2 } }
};
/** What one of those is called. */
export const pose = (name: string, size: number): string => (CUSTOMER[name]!.sizes ? `${name}-${size}` : name);
/** What does for a pose until it's drawn. */
const MEANWHILE: Record<string, string> = { runs: 'walks', dizzy: 'walks', marked: 'heap', wobbles: 'walks' };
/** The drawings of a pose, one after another, or of what does for it. */
export function drawn(sheet: Record<string, Frame>, name: string, size: number): string[] {
	const id = pose(name, size), all: string[] = sheet[id] ? [id] : [];
	for (let i = 1; !sheet[id] && sheet[`${id}-${i}`]; i++) all.push(`${id}-${i}`);
	const like = MEANWHILE[name] === 'walks' && size === 3 ? 'alone' : MEANWHILE[name];
	return all.length || !like ? all : drawn(sheet, like, size);
}
/** What's wrong with a folder's drawings of it. */
export function checkCustomer(sheet: Record<string, Frame>): string[] {
	const tickets = [1, 2, 3].filter((n) => sheet[`ticket-${n}`]), numbers = (f: Frame, name: string) => (f.notes[name] ?? []).filter((n) => typeof n === 'number').length;
	return [
		...(tickets.length % 3 ? ['it has a ticket for some of its prices and not for the rest.'] : []),
		...Object.entries(CUSTOMER).flatMap(([name, { sizes = [0], notes }]) => sizes.flatMap((size) => {
			const all = drawn(sheet, name, size), needs = { ...notes, ...(tickets.length && size && ['walks', 'alone', 'runs', 'dizzy'].includes(name) && { ticket: 2 }) };
			if (!all.length) return [`[${pose(name, size)}]: it's part of the boss, and there's no drawing of it.`];
			return all.flatMap((id) => Object.entries(needs).flatMap(([what, many]) => (numbers(sheet[id]!, what) === many ? [] : [`[${id}]: it needs a "${what}" note, ${many > 2 ? 'two lots of a column and a row' : 'a column and a row'}.`])));
		}))
	];
}
