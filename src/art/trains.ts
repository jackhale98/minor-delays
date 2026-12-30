import { hash } from '../rules/random.ts';
import { type Frame, note } from './grids.ts';
import { deal, type Kit, type Layout } from './places.ts';

// The outside of a car comes from its inside. What's behind each window is what you'd find there, and what's painted on it stays with
// its number, so people can look for it. The rest is dealt out over the whole train, by its cars' numbers, so nothing turns up twice in one.

export interface Ends { front: [string, string]; back: [string, string] }
/** What's different about one kind of car, by its kind in kit.json, or by its number if it was laid out by hand. */
export interface Style {
	/** How many of its windows are lit, out of ten. */
	lit: number;
	/** What's seen through the open doors. */
	open: string;
	/** What goes over each piece of the body, and over every window. */
	over?: Record<string, string>; glass?: string; ends?: Ends;
	/** Around the window nearest to where the growth got in. */
	burst?: string[];
	/** The most that shows of what's inside, besides the growth. */
	most: number;
	/** What it has on top of that, and how many. */
	extras?: string[]; count?: number;
	/** How often, out of ten, it has something from the years as well. */
	years: number;
}
/** How a line's cars look from the platform. Pieces are written "drawing@spot". */
export interface Outside {
	width: number;
	/** The body, from left to right. The doors are the pieces called `door`. */
	bays: string[]; door: string;
	/** What's between two cars, and the front and back of a train, each facing left and right. */
	between: string; ends: Ends;
	/** Where pieces can go, from the car's top left corner. A drawing's own `at` is added. */
	spots: Record<string, [number, number][]>;
	/** Where the car's number is painted, and the plate behind it. The digits are drawings with this name and a digit. */
	number: { at: [number, number][]; plate: string; digit: string };
	/** What hangs under a car, and how far along it each piece starts. Only a train at the bottom shows it: at the top, the platform's in the way. Its lowest row stands on the rail. A line that doesn't say gets plain wheels. */
	under?: [string, number][];
	/** What every car has on its roof. */
	always: string[];
	/** Windows: with no light behind, with something looking out, with as many as will fit, and eyes in the dark. */
	dark: string; one: string[]; many: string[]; eyes: string[];
	/** What something inside looks like from here. Growth that shows at the nearest window is listed under `growth`. */
	shows: Record<string, string>; growth: string[];
	years: string[];
	/** What's painted or bolted on, by the number of the only car that has it. */
	painted: Record<string, string>;
	styles: Record<string, Style>;
}
/** Something that's riding in a car, and how far along the car it looks out. */
export interface Rider { id: string; x: number }
export interface Outfit {
	layout: Layout;
	/** What's seen through the open doors. */
	open: string;
	ends: Ends;
	/** Which windows have something looking out, from the left. */
	watched: number[];
	/** Where whatever's riding in it looks out, from the car's left edge. */
	rider: number | null;
}

/** The same thing facing the other way is still the same thing. */
const sort = (draw: string) => draw.replace(/-(left|right)$/, '');

/** Works out a whole train. `room` gives a car's layout in the rules, and `load` how far the growth has got in it, from 0 to 1. It makes no difference which end is the front. */
export function outfits(kit: Kit, out: Outside, sheet: Record<string, Frame>, names: readonly string[], room: (name: string) => string, load: (name: string) => number, rider: (name: string) => Rider | undefined = () => undefined): Map<string, Outfit> {
	// Cars somebody laid out by hand come first, so they keep everything they have.
	const order = [...names].sort((a, b) => Number(!!out.styles[b]) - Number(!!out.styles[a]) || (a < b ? -1 : 1)), taken = new Set<string>();
	// The growth comes last on every car, so a fuller train never moves the rest.
	return new Map(order.map((name) => [name, outfit(kit, out, sheet, name, room(name), load(name), taken, rider(name))] as const).map(([name, finish]) => [name, finish()]));
}
/** The same cars with nobody and nothing in them. With `on` every light's on, or else none is, and neither is the sign by the doors. */
export function bare(out: Outside, on: boolean): Outside {
	const styles = Object.values(out.styles).sort((a, b) => (on ? b.lit - a.lit : a.lit - b.lit)), { open } = styles[0]!;
	return { ...out, always: on ? out.always : out.always.filter((piece) => !piece.endsWith('@led')), shows: {}, growth: [], styles: Object.fromEntries(Object.entries(out.styles).map(([id, { over, ends }]) => [id, { lit: on ? 10 : 0, open, most: 0, years: 0, ...(over && { over }), ...(ends && { ends }) }])) };
}
/** One car, all but the growth. `taken` is what the rest of its train already has, and what this one gets is added to it. What it returns adds the growth. */
function outfit(kit: Kit, out: Outside, sheet: Record<string, Frame>, name: string, room: string, load: number, taken: Set<string>, rider?: Rider): () => Outfit {
	const roll = (what: string) => hash(`${name}/outside/${what}`), shuffled = <T extends string>(what: string, deck: readonly T[]) => [...deck].sort((a, b) => roll(`${what}/${b}`) - roll(`${what}/${a}`));
	const wide = (draw: string) => sheet[draw]!.rows[0]!.length, inside = deal(kit, name, room, load, rider?.id);
	const style = out.styles[name] ?? out.styles[Object.entries(kit.kinds).find(([, k]) => !k.rooms || k.rooms.includes(room))![0]]!;
	// Where each thing inside is, by how far along the car.
	let along = 0;
	const found = inside.bays.flatMap(([bay, ...more]) => { const middle = (along + wide(bay!) / 2) * out.width / inside.width; along += wide(bay!); return [bay!, ...more].map((draw) => ({ draw, x: middle })); });
	const placed: { draw: string; x: number; y: number; w: number; h: number; spot: string }[] = [];
	const free = (x: number, y: number, w: number, h: number) => placed.every((p) => x >= p.x + p.w || p.x >= x + w || y >= p.y + p.h || p.y >= y + h);
	/** Puts a piece on the nearest free spot of its kind, unless the train has one already. */
	const put = (piece: string, near: number, always = false): boolean => {
		const [draw, spot] = piece.split('@') as [string, string];
		if (!always && taken.has(sort(draw))) return false;
		const f = sheet[draw]!, w = wide(draw), h = f.rows.length, dx = note(f.notes, 'at', 0), dy = note(f.notes, 'at', 0, 1);
		const at = [...out.spots[spot]!].sort((a, b) => Math.abs(a[0] + w / 2 - near) - Math.abs(b[0] + w / 2 - near)).find(([x, y]) => free(x + dx, y + dy, w, h));
		if (at) { placed.push({ draw, x: at[0] + dx, y: at[1] + dy, w, h, spot }); taken.add(sort(draw)); }
		return !!at;
	};
	if (/^\d+$/.test(name)) for (const [x, y] of out.number.at) placed.push({ draw: out.number.plate, x, y, w: wide(out.number.plate), h: sheet[out.number.plate]!.rows.length, spot: 'number' });
	const spreads = new Set(Object.values(kit.kinds).flatMap((k) => k.growth ?? [])), got = found.filter((f) => out.growth.includes(f.draw)), first = got[0]?.x ?? roll('first') % out.width, windows = out.spots.window!;
	// What's painted on, what shows from inside, what was stuck on, then what the years left.
	const near = windows.map((_, i) => i).sort((a, b) => Math.abs(windows[a]![0] + 9 - first) - Math.abs(windows[b]![0] + 9 - first));
	if (out.painted[name]) put(out.painted[name]!, roll('given') % out.width, true);
	// It always gets a window to itself.
	const its = out.shows[`in-${rider?.id}`], window = rider && its && put(its, rider.x, true) ? placed.at(-1)!.x : null;
	/** Puts out what shows of these, up to so many. */
	const show = (things: typeof found, most: number) => { for (const f of things) if (most > 0 && out.shows[f.draw] && put(out.shows[f.draw]!, f.x)) most--; };
	show(found.filter((f) => f.draw !== `in-${rider?.id}` && !spreads.has(f.draw)), style.most);
	let more = style.count ?? 0;
	for (const piece of shuffled('extras', style.extras ?? [])) if (more > 0 && put(piece, roll(piece) % out.width)) more--;
	if (!out.painted[name] && roll('years') % 10 < style.years) shuffled('loose', out.years).some((piece) => put(piece, roll(piece) % out.width));
	return () => {
		show(found.filter((f) => spreads.has(f.draw)), 1);
		if (style.burst) shuffled('burst', style.burst).some((draw) => put(`${draw}@burst`, first));
		for (const piece of out.always) put(piece, roll(piece) % out.width, true);
		// Behind the glass. A window somebody has covered shows nothing.
		const covered = windows.map(([x, y]) => placed.some((p) => p.spot === 'window' && Math.abs(p.x - x) < 6 && Math.abs(p.y - y) < 6)), looking = Math.max(got.length ? 1 : 0, Math.round(windows.length * load * load));
		const watched = near.filter((i) => !covered[i]).slice(0, looking), one = shuffled('one', out.one), many = shuffled('many', out.many), eyes = shuffled('eyes', out.eyes), glass: { draw: string; x: number; y: number }[] = [];
		windows.forEach(([x, y], i) => {
			const lit = roll(`lit/${i}`) % 10 < style.lit, n = watched.indexOf(i), full = load >= 1 && n % 4 !== 3, add = (draw: string) => glass.push({ draw, x: x + note(sheet[draw]!.notes, 'at', 0), y: y + note(sheet[draw]!.notes, 'at', 0, 1) });
			if (covered[i]) return;
			if (!lit) add(out.dark);
			if (n >= 0) add(full && (lit || n % 2 === 0) ? many[n % many.length]! : lit ? one[n % one.length]! : eyes[(n + (full ? 1 : 0)) % eyes.length]!);
			if (style.glass) add(style.glass);
		});
		const digits = placed.filter((p) => p.spot === 'number').flatMap((p) => [...name].map((d, i) => ({ draw: out.number.digit + d, x: p.x + 2 + i * (wide(out.number.digit + d) + 1), y: p.y + 1 })));
		const under = placed.filter((p) => p.spot === 'side' || p.spot === 'door'), over = placed.filter((p) => !under.includes(p)), plain = ({ draw, x, y }: { draw: string; x: number; y: number }) => ({ draw, x, y });
		return {
			layout: { width: out.width, floor: [], bays: out.bays.map((bay) => [bay, ...(style.over?.[bay] ? [style.over[bay]!] : [])]), also: [...under.map(plain), ...glass, ...over.map(plain), ...digits] },
			open: style.open, ends: style.ends ?? out.ends, watched: watched.sort((a, b) => a - b), rider: window
		};
	};
}

/** How much of a doorway can show at the edge of a picture. */
const DOOR = 8;
/** Where to start a picture `width` across so that it takes in the most windows with something looking out, and next to nothing of the `doors`, each of which is a middle and half its width. When it's a tie, the nearest to the middle of the car. */
export function busiest(windows: readonly number[], watched: readonly number[], glass: number, width: number, car: number, doors: readonly (readonly [number, number])[] = []): number {
	const inside = (x: number) => watched.filter((i) => windows[i]! >= x && windows[i]! + glass <= x + width).length, middle = (car - width) / 2;
	const all = windows.flatMap((x) => [x - 4, x + glass + 4 - width]).map((x) => Math.min(Math.max(0, x), car - width)), wall = all.filter((x) => doors.every(([at, half]) => Math.min(x + width, at + half) - Math.max(x, at - half) <= DOOR));
	return (wall.length ? wall : all).sort((a, b) => inside(b) - inside(a) || Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle;
}

/** Every drawing the outside of a car could call for, and the kind of spot it goes on. */
export function pieces(out: Outside): { draw: string; spot?: string }[] {
	const styles = Object.values(out.styles), ends = [out.ends, ...styles.flatMap((s) => s.ends ?? [])], placed = [...out.always, ...out.years, ...Object.values(out.painted), ...Object.values(out.shows), ...styles.flatMap((s) => s.extras ?? [])], body = [
		...out.bays, out.between, ...ends.flatMap((e) => [...e.front, ...e.back]), out.dark, ...out.one, ...out.many, ...out.eyes, out.number.plate, ...[...'0123456789'].map((d) => out.number.digit + d), ...(out.under ?? []).map(([d]) => d),
		...styles.flatMap((s) => [s.open, ...Object.values(s.over ?? {}), ...(s.glass ? [s.glass] : [])])
	];
	return [...[...new Set(body)].map((draw) => ({ draw })), ...[...new Set([...placed, ...styles.flatMap((s) => (s.burst ?? []).map((b) => `${b}@burst`))])].map((p) => { const [draw, spot] = p.split('@'); return { draw: draw!, spot: spot ?? 'nowhere' }; })];
}
