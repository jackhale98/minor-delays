import { inSight, tucked } from '../rules/beyond.ts';
import { isBoss } from '../rules/boss.ts';
import { pieces as homes } from '../rules/builds.ts';
import type { Behavior, FightContent, Place, Room } from '../rules/content.ts';
import { armsIn, EDGES, skin } from './arms.ts';
import type { Frame, Palette, Sheet } from './grids.ts';
import { calls, type Camp, carOf, type Kit, type Rooms, type Shades, type Waits } from './places.ts';
import { aboard, type Ride, shown, STRETCH } from './ride.ts';
import { MIRRORED, RIDES as FEEDS } from './rides.ts';
import { type Outside, pieces } from './trains.ts';
import { passing, type Windows } from './views.ts';
import { misfits, wear, wears, worn } from './wear.ts';

export type Folder = Record<string, Sheet>;
export interface Art { palette: Palette; people: Folder; weapons: Folder; tools: Folder; enemies: Folder; /** What growth wears, and what's different about some of it. See wear.ts. */ shells: Folder; twists: Folder; things: Folder; /** What can be read, up close. Each goes by the id of the thing it's found on. */ pages: Folder; /** What's marked on the map at home, and the drawings taped to it. */ map: Folder; notes: Folder; /** The colors of every letter in a place, each place's drawings by name, and how they're strung together. */ shades: Shades; places: Record<string, Record<string, Frame>>; rooms: Record<string, Rooms>; /** How each line's cars look from the platform. */ trains: Record<string, Outside>; /** What goes by outside each line's cars. */ views: Record<string, Windows>; /** What each line's cars are like on a quiet ride. */ rides: Record<string, Ride>; /** What people have brought to whichever station is home. */ home: { sheet: Record<string, Frame>; camp: Camp } }

/** Where a drawing that fills one end of a room goes: under whoever's there, or in front of them. */
const FILLS = ['floor', 'air'];
/** The frames each kind of art can't do without. */
const NEEDS = { people: ['stand1', 'walk1', 'found'], weapons: ['down', 'level', 'kick'], enemies: ['move1'], things: ['whole'], pages: ['whole'], notes: ['whole'] } as const;
const TOOLS = { lantern: ['low', 'some', 'more', 'full'], cell: ['whole', 'lit'], hands: ['left', 'right', 'lamp'], case: ['back', 'lit', 'front'] }, MARKS = { home: ['far', 'near'], camp: ['whole'] };

/** The most different signs there can be on things for home. */
const SIGNS = 4;
/** One of a place's drawings, or one it borrows by saying whose it is first. */
const drawingIn = (places: Art['places']) => (place: string, name: string): Frame | undefined => { const [from, draw] = name.includes('/') ? name.split('/') as [string, string] : [place, name]; return places[from]?.[draw]; };
/** The layouts there are that don't fit their rooms, or don't reach the end of them. */
export function checkLayouts(art: Art, content: FightContent): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text), { places, rooms, views } = art, drawing = drawingIn(places);
	// A layout is drawn for a room of its own width. In any other, the game would leave it out and nobody would be told.
	for (const [place, kinds] of Object.entries(rooms)) for (const [kind, room] of Object.entries(kinds)) {
		const where = `art/places/${place}/kit.json: ${kind}`, all = Object.values(content.rooms), fleet = Object.entries(content.fleets).find(([line]) => carOf(line) === place)?.[1];
		const of = (kind: string) => { const some = all.filter((r) => r.kind === kind && (r.at ?? place) === place), own = some.filter((r) => r.at); return own.length ? own : some; };
		if ('kinds' in room) { for (const id of fleet ? [...fleet.ordinary, ...Object.keys(fleet.special), ...Object.values(fleet.own)] : []) if (content.rooms[id] && content.rooms[id].width !== room.width) say(`${where} is ${room.width} wide, and content/rooms/${id}.json is ${content.rooms[id].width}.`); continue; }
		// A platform's does for home and for a lit one, unless they've got their own. It goes by the windows of a quiet ride too.
		const uses = content.rooms[kind]?.theme === place || content.rooms[kind]?.at === place ? [[content.rooms[kind]]] : kind === 'platform' ? [[{ width: STRETCH }, ...['stop', 'home'].flatMap((k) => (kinds[k] ? [] : of(k)))]] : [of(kind)];
		// One that's only part of a room is drawn as the whole of it.
		const whole = (r: { width: number }) => (r as Room).part === undefined ? r.width : all.find((h) => h.before !== undefined && content.rooms[h.before] === r)?.width ?? r.width;
		for (const some of uses) if (!some.some((r) => whole(r) === room.width)) say(some[0] ? `${where} is ${room.width} wide, and the room's ${whole(some[0])}, so it would never be seen.` : `${where} is for a room there isn't.`);
		if (room.sky && !views[place]) say(`${where} shows the sky, and there's no art/places/${place}/windows.json to say what's in it.`);
		const wide = room.bays.reduce((sum, [bay]) => sum + (drawing(place, bay ?? '')?.rows[0]?.length ?? 0), 0);
		if (wide < room.width) say(`${where} is ${room.width} wide, and its bays only reach ${wide}.`);
	}
	return problems;
}

/** Everything wrong with the art, as sentences. `notes` are the ones on the map. */
export function checkArt(art: Art, content: FightContent, notes: readonly string[] = []): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	const { palette, shades, places, rooms, trains, views, rides, home, ...folders } = art;
	for (const [letter, all] of Object.entries(shades)) for (const c of all) if (!palette[c] && !shades[c]) say(`art/shades: ${letter} turns into ${c}, which isn't in the palette.`);
	for (const [place, frames] of [...Object.entries(places).map(([id, sheet]) => [`places/${id}`, sheet] as const), ['home', home.sheet] as const]) for (const [name, { rows }] of Object.entries(frames)) {
		if (new Set(rows.map((r) => r.length)).size > 1) say(`art/${place} [${name}]: its rows aren't all the same length.`);
		const strange = [...new Set(rows.join(''))].filter((c) => !'.~%'.includes(c) && !shades[c] && !palette[c]);
		if (strange.length) say(`art/${place} [${name}]: ${strange.join(' and ')} isn't in the palette or the shades.`);
	}
	const drawing = drawingIn(places);
	for (const [place, kinds] of Object.entries(rooms)) for (const [kind, room] of Object.entries(kinds)) {
		for (const name of calls(room)) if (!drawing(place, name)) say(`art/places/${place}/kit.json: ${kind} calls for ${name}, and there's no drawing called that.`);
		for (const id of 'kinds' in room ? Object.values(room.kinds).flatMap((k) => Object.values(k.looks ?? {})) : [...Object.values(room.looks ?? {}), ...Object.values(room.lit ?? {}), ...(room.shuts ? [room.shuts] : [])]) if (!folders.things[id]) say(`art/places/${place}/kit.json: ${kind} calls for art/things/${id}.txt, which isn't there.`);
	}
	problems.push(...checkLayouts(art, content));
	for (const [id, out] of Object.entries(trains)) {
		for (const { draw, spot } of pieces(out)) {
			if (!places[id]?.[draw]) say(`art/places/${id}/outside.json: it calls for ${draw}, and there's no drawing called that.`);
			if (spot && !out.spots[spot]) say(`art/places/${id}/outside.json: ${draw} goes on a ${spot}, and there's no spot called that.`);
		}
	}
	// A car the file calls special has to look it, or she'd walk into an ordinary one.
	for (const [line, { special, own }] of Object.entries(content.fleets)) {
		const id = carOf(line), kit = rooms[id]?.car as Kit | undefined, styles = trains[id]?.styles, laid = kit?.finds ?? {}, ride = rides[id];
		if (!kit) continue;
		for (const room of Object.keys(special)) {
			const kind = Object.entries(kit.kinds).find(([, k]) => k.rooms?.includes(room))?.[0];
			if (!kind) say(`art/places/${id}/kit.json: no kind of car is for ${room}, which the line's cars.json calls special.`);
			else if (styles && !styles[kind]) say(`art/places/${id}/outside.json: there's no style for ${kind}.`);
			if (ride && !ride.looks.some((l) => l.rooms?.includes(room))) say(`art/places/${id}/ride.json: nothing says what's at the windows of ${room} on a quiet ride.`);
		}
		for (const n of new Set([...Object.keys(own), ...Object.keys(laid)])) if (!own[n] || !laid[n]) say(`art/places/${id}/kit.json: car ${n} is laid out by hand ${own[n] ? 'in cars.json and not here' : 'here and not in cars.json'}.`);
		if (ride) for (const n of new Set([...Object.keys(own), ...Object.keys(ride.finds)])) if (!own[n] || !ride.finds[n]) say(`art/places/${id}/ride.json: car ${n} has things of its own ${own[n] ? 'in cars.json and not here' : 'here and not in cars.json'}.`);
	}
	for (const [id, w] of Object.entries(views)) for (const draw of passing(w)) if (!drawing(id, draw)) say(`art/places/${id}/windows.json: it calls for ${draw}, and there's no drawing called that.`);
	const tones = [...Object.entries(views).flatMap(([id, v]) => Object.entries(v.hours).flatMap(([h, { tone, sun }]) => [tone, sun?.tone].map((t) => [`${id}/windows.json: ${h}`, t] as const))), ...Object.entries(rooms).flatMap(([id, kinds]) => Object.values(kinds).flatMap((r) => ('kinds' in r ? Object.entries(r.kinds).map(([k, { light }]) => [`${id}/kit.json: ${k}`, light?.tone] as const) : [])))];
	for (const [where, tone] of tones) for (const c of Object.entries(tone ?? {}).flat()) if (!palette[c]) say(`art/places/${where}: ${c} isn't in the palette.`);
	for (const [id, ride] of Object.entries(rides)) {
		for (const draw of shown(ride)) if (!places[id]?.[draw]) say(`art/places/${id}/ride.json: it calls for ${draw}, and there's no drawing called that.`);
		for (const keep of Object.keys(content.keeps)) if (content.keeps[keep]!.rides && !places[id]?.[`ride-${keep}`]) say(`art/places/${id}: ${keep} rides the trains, and there's no ride-${keep} for a quiet ride.`);
		if (!views[id]?.hours.night) say(`art/places/${id}/ride.json: a quiet ride looks out at what's in windows.json, and there's no night in it.`);
		for (const room of ride.looks.flatMap((l) => l.rooms ?? [])) if (!content.rooms[room]) say(`art/places/${id}/ride.json: there's no content/rooms/${room}.json.`);
	}
	for (const draw of aboard(home.camp.riders)) if (!home.sheet[draw]) say(`art/home/kit: there's no drawing called ${draw}.`);
	for (const { draw } of home.camp.pieces) if (!home.sheet[draw]) say(`art/home/kit: there's no drawing called ${draw}.`);
	for (const { draw } of home.camp.stands) if (!folders.things[draw]) say(`art/home/kit: there's no art/things/${draw}.txt.`);
	const comes = new Set([...homes(content).map((b) => b.id), ...Object.keys(content.rooms).filter((id) => content.rooms[id]!.kind === 'passage'), ...Object.keys(content.keeps)]), waits = (where: string, { draw = 'a light', has, up, until }: Waits & { draw?: string }) => {
		if (has !== undefined && !Object.hasOwn(content.keeps, has)) say(`${where}: ${draw} waits for "${has}", and there's no content/keeps/${has}.json.`);
		for (const id of [up ?? [], until ?? []].flat()) if (!comes.has(id)) say(`${where}: ${draw} waits for "${id}", and that isn't a piece of home to build, a passage or something to bring home.`);
	};
	for (const [id, kinds] of Object.entries(rooms)) for (const r of Object.values(kinds)) if (!('kinds' in r)) {
		for (const p of [...r.also ?? [], ...r.stands ?? [], ...r.pools ?? [], ...r.lights ?? []]) waits(`art/places/${id}/kit.json`, p);
		for (const { draw } of r.stands ?? []) if (!folders.things[draw]) say(`art/places/${id}/kit.json: there's no art/things/${draw}.txt.`);
	}
	for (const p of [...home.camp.pieces, ...home.camp.looks, ...home.camp.stands, ...home.camp.pools]) waits('art/home/kit', p);
	for (const { draw } of home.camp.looks) if (!folders.things[draw]) say(`art/home/kit: there's no art/things/${draw}.txt.`);
	for (const [kind, folder] of Object.entries(folders) as [keyof typeof folders, Folder][]) for (const [id, { frames }] of Object.entries(folder)) for (const [name, { rows }] of Object.entries(frames)) {
		const where = `art/${kind}/${id} [${name}]`, strange = new Set(rows.join('').replace(/\./g, '').split('').filter((letter) => !palette[letter]));
		if (!rows.length) say(`${where} is empty.`);
		if (new Set(rows.map((r) => r.length)).size > 1) say(`${where}: its rows aren't all the same length.`);
		if (strange.size) say(`${where}: ${[...strange].join(' and ')} ${strange.size > 1 ? "aren't" : "isn't"} in the palette.`);
	}
	for (const [id, { notes, frames }] of Object.entries(folders.things)) {
		if (notes.climbs && (notes.climbs.length !== 4 || !notes.climbs.every((n) => typeof n === 'number') || !frames.rail)) say(`art/things/${id}: stairs need a "climbs" note with four numbers, and a frame called [rail] for what's in front of her on them.`);
		if (notes.out && !(notes.out.length === 4 && Object.values(frames).every(({ rows }) => { const [x, y, wide, high] = notes.out!.map(Number) as [number, number, number, number]; return x >= 0 && y >= 0 && y + high <= rows.length && x + wide <= rows[0]!.length; }))) say(`art/things/${id}: its "out" note needs four numbers, for a view that's inside every frame.`);
		if (notes.out) for (const hour of ['dusk', 'night']) if (!notes[hour] || notes[hour].length % 2 || !notes[hour].every((letter) => palette[letter])) say(`art/things/${id}: something with a view needs a "${hour}" note, with letters from the palette in pairs.`);
		if (notes.open && !folders.things[String(notes.open[0])]) say(`art/things/${id}: there's no art/things/${notes.open[0]}.txt for it to be in the open.`);
	}
	const need = (kind: keyof typeof folders, id: string, names: readonly string[]) => {
		const sheet = folders[kind][id];
		if (!sheet) say(`There's no art/${kind}/${id}.txt.`);
		else for (const name of names) if (!sheet.frames[name]) say(`art/${kind}/${id}: it needs a frame called [${name}].`);
	};
	for (const [id, { from }] of Object.entries(content.weapons)) { need('weapons', id, NEEDS.weapons); if (from) need('things', id, NEEDS.things); }
	for (const id of Object.keys(content.enemies)) if (!isBoss(content, id)) need('enemies', id, NEEDS.enemies);
	for (const [id, t] of Object.entries(content.things)) {
		need('things', id, t.wet ? [] : art.things[id]?.notes.ways?.map(String) ?? NEEDS.things);
		if (t.wet && art.things[id] && !art.things[id].notes.water?.every((letter) => palette[letter])) say(`art/things/${id}: something wet needs a "water" note with two letters from the palette.`);
	}
	for (const id of Object.keys(content.things)) {
		const [page, ...tone] = (art.things[id]?.notes.reads ?? []).map(String);
		if (page && (!art.pages[page] || tone.length % 2 || tone.some((letter) => !palette[letter]))) say(`art/things/${id}: its "reads" note needs the name of a drawing in art/pages, and then letters from the palette, two by two.`);
	}
	for (const id of new Set(Object.values(content.barriers).flatMap((b) => b.fills?.thing ?? []))) {
		const { water, fills } = art.things[id]?.notes ?? {};
		if (art.things[id] && (water ? water.length !== 3 : !FILLS.includes(String(fills?.[0])))) say(`art/things/${id}: it fills one end of a room, so it needs a "fills" note, which is ${FILLS.join(' or ')}. For water, that's a "water" note with three letters.`);
	}
	for (const [id, names] of Object.entries(TOOLS)) need('tools', id, names);
	// What's for home has a sign on it and what opens the way lies in a case, so nobody takes one for the other.
	const out = Object.values(content.keeps).flatMap((k) => k.thing ?? []), looksOf = (ids: string[]) => Object.values(rooms).flatMap((kinds) => Object.values(kinds)).flatMap((r) => ('kinds' in r ? [] : ids.flatMap((id) => r.looks?.[id] ?? [])));
	// Where it's been part of the room all along, she has to spot it, so there's nothing on it at all.
	const found = Object.values(content.keeps).flatMap((k) => { const there = content.beyond[k.at ?? '']; return k.thing && Object.entries(content.rooms).some(([id, r]) => (there ? Object.hasOwn(there.rooms, id) : r.at === k.at) && inSight(r)) ? [k.thing] : []; }), spotted = new Set([...found, ...looksOf(found)]);
	for (const id of spotted) if (folders.things[id] && (folders.things[id].frames.glint || ['sign', 'light', 'bright'].some((note) => folders.things[id]!.notes[note]))) say(`art/things/${id}: she has to spot it for herself, so it can't have a sign, a light or a glint.`);
	const signs = new Set([...out, ...looksOf(out)].filter((id) => folders.things[id] && !spotted.has(id)).map((id) => { const { sign } = folders.things[id]!.notes; if (!sign) say(`art/things/${id}: it's something for home, so it needs a cardboard sign, and a "sign" note with what's on it.`); return sign?.join(' '); }).filter((says) => says));
	if (signs.size > SIGNS) say(`art/things: there are ${signs.size} different signs on things for home, and ${SIGNS} is the most: ${[...signs].join(', ')}.`);
	const [wide = 0, tall = 0] = (folders.tools.case?.notes.inside ?? []).map(Number);
	for (const { thing, from } of Object.values(content.tools)) {
		const rows = thing ? folders.things[thing]?.frames.whole?.rows : undefined;
		if (rows && (rows.length > tall || rows[0]!.length > wide)) say(`art/things/${thing}: it's ${rows[0]!.length} by ${rows.length}, and the case tools lie in only has room for ${wide} by ${tall}.`);
		// One that's been in its room all along has to be spotted by its case.
		if (thing && folders.things[thing] && Object.entries(content.rooms).some(([id, r]) => tucked(r) && (r.at ?? Object.keys(content.beyond).find((b) => Object.hasOwn(content.beyond[b]!.rooms, id))) === from) && (folders.things[thing].frames.glint || ['light', 'bright'].some((note) => folders.things[thing]!.notes[note]))) say(`art/things/${thing}: she has to spot it for herself, so it can't have a light or a glint.`);
		if (thing && folders.things[thing]?.notes.sign) say(`art/things/${thing}: only something for home has a sign on it, and this is a tool.`);
	}
	for (const [id, names] of Object.entries(MARKS)) need('map', id, names);
	for (const id of notes) need('notes', id, NEEDS.notes);
	for (const [id, { frames }] of Object.entries(art.pages)) {
		need('pages', id, NEEDS.pages);
		if (!content.things[id] && !Object.keys(content.things).some((t) => art.things[t]?.notes.reads?.[0] === id)) say(`art/pages/${id}: there's no content/things/${id}.json to find it on, and nothing in art/things that "reads" it.`);
		const { notes = {}, rows = [] } = frames.whole ?? {}, wide = rows[0]?.length ?? 0;
		for (const [name, each, most] of [['across', 2, wide], ['down', 2, rows.length], ['page', 4, Math.max(wide, rows.length)]] as const) {
			const n = notes[name] ?? [];
			if (!n.length || n.length % each || n.some((v) => typeof v !== 'number' || v < 0 || v > most)) say(`art/pages/${id}: its "${name}" note needs numbers in lots of ${each}, all of them on the drawing.`);
		}
		for (const name of ['title', 'text']) if (!palette[String(notes[name]?.[0])]) say(`art/pages/${id}: its "${name}" note needs a letter from the palette.`);
		if (notes.clear?.length !== 4 || typeof notes.wide?.[0] !== 'number') say(`art/pages/${id}: it needs "wide", how many columns it would like, and "clear", what to keep free at the top, right, bottom and left.`);
	}
	for (const [id, { notes, frames }] of Object.entries(art.people)) {
		need('people', id, NEEDS.people);
		if (typeof notes.feet?.[0] !== 'number') say(`art/people/${id}: it needs a "feet" note, the column between the feet.`);
		if (frames.found && frames.found.notes.holds?.length !== 2) say(`art/people/${id} [found]: it needs a "holds" note, the column and row for the bottom of what's held up.`);
		for (const [name, f] of Object.entries(frames)) {
			const pose = f.notes.weapon?.[0];
			// Only something heavy is ever swung like that.
			if (pose !== undefined) for (const [weapon, sheet] of Object.entries(art.weapons)) if (!sheet.frames[pose] && (!name.startsWith('heft') || content.weapons[weapon]?.lands)) say(`art/people/${id} [${name}] holds a weapon "${pose}", which art/weapons/${weapon} doesn't have.`);
			const lantern = f.notes.lantern?.[0];
			if (typeof lantern === 'string' && !art.tools.lantern?.frames[lantern]) say(`art/people/${id} [${name}] carries a lantern "${lantern}", which art/tools/lantern doesn't have.`);
		}
	}
	// Without these a weapon floats beside the hand, or its shots start from the body.
	const held = new Set(Object.values(art.people).flatMap(({ frames }) => Object.values(frames).map((f) => f.notes.weapon?.[0])));
	for (const [id, { frames }] of Object.entries(art.weapons)) for (const [name, { notes }] of Object.entries(frames)) for (const point of held.has(name) ? ['pin', 'muzzle'] : name === 'flash' ? ['pin'] : []) {
		if (notes[point]?.filter((n) => typeof n === 'number').length !== 2) say(`art/weapons/${id} [${name}]: it needs a "${point}" note, a column and a row.`);
	}
	return problems;
}

/** The poses growth needs, whatever it does, and the ones only some of it does. A pose in several drawings is numbered from 1. */
const POSES = ['move', 'poised', 'hurt', 'dying1', 'dying2', 'dying3'], ALSO: { [K in Behavior['do']]?: string[] } = { steal: ['loot'], mend: ['feed'], hang: ['fetch'] };
/** What a boss that's inside a train is drawn with. src/drawing/aboard.ts puts them together. */
const INSIDE = ['door-dead', 'window-face', 'window-eyes', 'window-coil-a', 'window-coil-b', 'window-coil-c', 'hand-wide', 'lean', 'lean-eyes', 'whole-of-it', 'whole-eyes'];
/** The same for one at the front of a train she's on the back of, and what goes by outside. src/drawing/runaway.ts puts them together. */
const RIDES = ['engine', 'engine-lamp', 'hitch', 'body', 'door-left', 'door-right', 'door-open', 'glass', 'brake-lamp', 'brake-lamp-on', 'post-lamp', 'post-lamp-on', 'reach-one', 'reach-two', 'signal-up', 'signal-down', 'ballast', 'parked-one', 'parked-two', 'yard-ramp'];
/** The same for one that lives up in a glass roof, and for the glass. src/drawing/roosting.ts and src/drawing/parts/glazes.ts put them together. */
const ROOSTS = ['roof', 'brow-left', 'brow-right', ...Array.from({ length: 9 }, (_, i) => `leaf-${i + 1}`)], GLAZED = ['vent', 'vent-glass', 'vent-cracks', 'vent-out', 'pane-falls', 'board-down', 'floor', ...[1, 2, 3, 4].map((n) => `nailed-${n}`)];
/** Everything wrong with how growth is drawn, and with what each line has it wear. `places` are the stretches of each line. */
export function checkGrowth(art: Art, content: FightContent, places: Record<string, Place[]>): string[] {
	const problems = new Set<string>(), say = (text: string) => void problems.add(text), kinds = Object.entries(content.enemies).filter(([id, e]) => !e.hidden && art.enemies[id] && !isBoss(content, id));
	// A boss is drawn as part of the room it's in, so its place's folder has it.
	const held = [...Object.entries(content.beyond).flatMap(([id, { boss, rooms }]) => Object.keys(rooms).filter((r) => content.rooms[r]!.fits === 'end').map((r) => ({ id, boss, theme: content.rooms[r]!.theme }))), ...Object.entries(content.rooms).map(([id, { boss, theme }]) => ({ id, boss, theme }))];
	// She'd walk into a room with no way out of it to see.
	for (const { rooms } of Object.values(content.beyond)) for (const [room, ways] of Object.entries(rooms)) {
		const { theme } = content.rooms[room]!, kit = art.rooms[theme!]?.[room];
		if (kit && !('kinds' in kit)) for (const [way, name] of [['back', 'doorway'], ['front', 'steps'], ['front', 'steps-shut']] as const) { const draw = kit.ends?.[name] ?? name; if (ways[way] && (name !== 'steps-shut' || ways[way]!.by) && draw && !art.places[theme!]?.[draw]) say(`art/places/${theme}/kit.json: ${room} has a way out at the ${way}, and there's no drawing called ${draw}.`); }
	}
	for (const [id, { does = [], theme }] of Object.entries(content.rooms)) for (const part of does) if (part.do === 'glazes') for (const piece of [...GLAZED, ...Array.from({ length: part.planks + 1 }, (_, i) => `boards-${i}`), ...Array.from({ length: part.wears }, (_, i) => `board-${i + 1}`)]) if (!art.places[theme!]?.[piece]) say(`art/places/${theme} [${piece}]: it's part of the roof in ${id}, and there's no drawing of it.`);
	for (const { id, boss, theme } of held) if (boss) {
		const does = content.enemies[boss]?.behavior;
		// One that's inside something is in pieces, and so is what it's inside of.
		if (does?.do === 'boss' && does.inside) { for (const piece of INSIDE) if (!art.places[theme!]?.[piece]) say(`art/places/${theme} [${piece}]: it's part of the boss at ${id}, and there's no drawing of it.`); continue; }
		if (does?.do === 'boss' && does.rides) {
			const its = art.places[theme!] ?? {}, drum = art.things[does.rides.drum], [many = 0] = (drum?.notes.turns ?? []).map(Number);
			for (const piece of RIDES) if (!its[piece]) say(`art/places/${theme} [${piece}]: it's part of the boss at ${id}, and there's no drawing of it.`);
			if (its.body && (its.body.notes.root?.length !== 2 || its.body.notes.eyes?.length !== 4)) say(`art/places/${theme} [body]: it needs a "root" note, the column and row of its middle, and an "eyes" note with two of those.`);
			if (its.glass && its.glass.notes.eyes?.length !== 4) say(`art/places/${theme} [glass]: it needs an "eyes" note, the column and row each of them looks out at.`);
			for (let i = 1; i <= many; i++) if (!drum!.frames[`turn${i}`]) say(`art/things/${does.rides.drum}: its "turns" note says ${many}, and there's no [turn${i}].`);
			if (!many) say(`art/things/${does.rides.drum}: it rolls, so it needs a "turns" note, how many drawings there are to once round and how far it goes for each.`);
			continue;
		}
		const drawing = art.places[theme!]?.[boss], where = `art/places/${theme} [${boss}]`;
		if (!drawing) { say(`${where}: it's the boss at ${id}, and there's no drawing of it.`); continue; }
		const many = (name: string, of = drawing) => (of.notes[name] ?? []).filter((n) => typeof n === 'number').length;
		if (!many('eyes') || many('eyes') % 2) say(`${where}: it needs an "eyes" note, a column and a row for each.`);
		// One behind mirrors has no arms. It has rides.
		if (does?.do === 'boss' && does.powered) {
			for (const piece of MIRRORED) if (!art.places[theme!]![piece]) say(`art/places/${theme} [${piece}]: it's part of the boss at ${id}, and there's no drawing of it.`);
			for (const ride of Object.keys(does.powered.switches)) if (!FEEDS.some((r) => r === ride)) say(`${where}: nothing draws a ride called "${ride}".`);
			const mirrors = art.places[theme!]!.mirrors, rides = FEEDS.length * 2;
			if (many('root') !== 2) say(`${where}: it needs a "root" note, a column and a row.`);
			if (mirrors) for (const [name, n, what] of [['root', 2, 'a column and a row'], ['foot', 1, 'a row'], ['lamps', rides, 'a column and a row for each ride'], ['plugs', rides, 'a column and a row for each ride']] as const) if (many(name, mirrors) !== n) say(`art/places/${theme} [mirrors]: it needs a "${name}" note, ${what}.`);
			const way = art.places[theme!]!.doorway;
			if (way?.notes.arrow && many('arrow', way) !== 2) say(`art/places/${theme} [doorway]: its "arrow" note is a column and a row.`);
			continue;
		}
		if (does?.do === 'boss' && does.roosts) {
			for (const piece of ROOSTS) if (!art.places[theme!]![piece]) say(`art/places/${theme} [${piece}]: it's part of the boss at ${id}, and there's no drawing of it.`);
			if (many('wide') !== many('eyes') / 2) say(`${where}: it needs a "wide" note, how big each of its eyes is.`);
			if (many('root') !== 2 || many('see') !== 3) say(`${where}: it needs a "root" note, a column and a row, and a "see" note, how far, a column and a row.`);
			if (skin(drawing.notes).length !== 3 || skin(drawing.notes).some((c) => !art.palette[c])) say(`${where}: its "skin" is three letters from the palette.`);
			continue;
		}
		const arms = armsIn(drawing.notes);
		if (!arms.length) say(`${where}: it needs an "arm1" note, or there's nothing for it to hit with.`);
		for (const [name, [x, y, edge, at, thick, ...more]] of arms) if (more.length || [x, y, at, thick].some((n) => typeof n !== 'number') || !EDGES.some((e) => e === edge)) say(`${where}: ${name} is a column and a row, one of ${EDGES.join(', ')}, where it goes off that edge, and how thick it is.`);
		if (skin(drawing.notes).length !== 3 || skin(drawing.notes).some((c) => !art.palette[c])) say(`${where}: its "skin" is three letters from the palette.`);
		for (const [name, n, what] of [['root', 2, 'a column and a row'], ['foot', 1, 'a row'], ['see', 3, 'how far, a column and a row']] as const) if (many(name) !== n) say(`${where}: it needs a "${name}" note, ${what}.`);
	}
	for (const [id, { behavior, rooted }] of kinds) for (const pose of [...POSES, ...(rooted ? [] : ['asleep']), ...(ALSO[behavior.do] ?? [])]) {
		const { frames } = art.enemies[id]!;
		if (!frames[pose] && !frames[`${pose}1`]) say(`art/enemies/${id}: it needs a frame called [${pose}].`);
	}
	for (const [id, { behavior }] of kinds) {
		const { notes, frames } = art.enemies[id]!;
		if (behavior.do === 'mend' && frames.feed && frames.feed.notes.cord?.length !== 2) say(`art/enemies/${id} [feed]: it needs a "cord" note, the column and row its cord comes out of.`);
		if (behavior.do === 'hang') for (const name of ['a "high"', 'an "arms"']) if (typeof notes[name.split('"')[1]!]?.[0] !== 'number') say(`art/enemies/${id}: it needs ${name} note, or it can't hang from anything.`);
	}
	for (const id of Object.keys(content.twists)) if (!art.twists[id]) say(`There's no art/twists/${id}.txt.`);
	for (const [line, stretches] of Object.entries(places)) for (const p of stretches) for (const [id] of kinds) {
		const kind = art.enemies[id]!, on = p.wears?.[id] ?? stretches[0]!.wears?.[id];
		if (!wears(kind)) { if (on) say(`${line}: ${p.id} gives ${id} something to wear, and art/enemies/${id} never says how it's held.`); continue; }
		if (!on) { say(`${line}: nothing says what ${id} wears in ${p.id}. Name a shell for it under "wears" in the line's places.json.`); continue; }
		const { shell, tone = {} } = worn(on), drawn = art.shells[shell];
		if (!drawn) { say(`${line}: ${id} wears "${shell}" in ${p.id}, and there's no art/shells/${shell}.txt.`); continue; }
		for (const c of Object.entries(tone).flat()) if (!art.palette[c]) say(`${line}: ${p.id} paints ${shell} with ${c}, which isn't in the palette.`);
		for (const [name, f] of Object.entries(drawn.frames)) if (f.notes.pin?.filter((n) => typeof n === 'number').length !== 2) say(`art/shells/${shell} [${name}]: it needs a "pin" note, a column and a row.`);
		const missing = misfits(kind, drawn);
		for (const { pose, how } of missing) say(`art/shells/${shell}: ${id} holds it ${how.join(' or ')} in [${pose}], and there's no such drawing.`);
		if (!missing.length) try { wear(kind, drawn); } catch (e) { say(`art/shells/${shell}, on ${id}: ${(e as Error).message}.`); }
	}
	return [...problems];
}

/** Whether the doors in a line's cars are where the rules have them, whichever way round a car is. */
export function checkDoors(art: Art, content: FightContent): string[] {
	const problems: string[] = [];
	for (const [line, { doors }] of Object.entries(content.fleets)) {
		const room = art.rooms[carOf(line)]?.car, sheet = art.places[carOf(line)];
		if (!doors || !room || !sheet || !('kinds' in room)) continue;
		const wide = (slot: string) => sheet[slot === 'bay' ? 'wide' : slot]!.rows[0]!.length;
		const drawn = room.ways.map((slots) => slots.flatMap((slot, i) => (slot === 'door' ? [slots.slice(0, i).reduce((x, s) => x + wide(s), 0) + wide(slot) / 2] : [])));
		if (JSON.stringify(drawn) !== JSON.stringify(doors)) problems.push(`${line}: cars: its doors are drawn at ${JSON.stringify(drawn)}, and "doors" says ${JSON.stringify(doors)}.`);
	}
	return problems;
}
