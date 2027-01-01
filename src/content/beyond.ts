import { inTime, isBoss, toWater } from '../rules/boss.ts';
import { type Barrier, type Beyond, type Door, type FightContent, GIFTS, type Recipe, type Tool, type Use } from '../rules/content.ts';
import { homeRooms } from '../rules/home.ts';
import { after, enough, lay, OTHER, reach, WAYS } from '../rules/layout.ts';
import { amount, each, fields, flag, list, maybe, more, number, word } from './shape.ts';

const ways = each(fields<Door>({ to: maybe(word), by: maybe(word), barred: maybe(flag), won: maybe(flag), train: maybe(flag) }), WAYS);
export const toolShape = fields<Tool>({ name: word, text: word, gives: each(number, Object.keys(GIFTS)), thing: maybe(word), from: maybe(word), leaves: maybe(word), hidden: maybe(flag) });
export const barrierShape = fields<Barrier>({ needs: list(word), says: word, then: maybe(word), fills: maybe(fields<NonNullable<Barrier['fills']>>({ thing: word, reach: more })), door: maybe(word), button: maybe(word), climbs: maybe(fields<NonNullable<Barrier['climbs']>>({ high: more, takes: more, sound: word })) });
export const beyondShape = fields<Beyond>({
	recipe: maybe(fields<Recipe>({ seed: word, theme: word, dry: amount, path: more, spurs: amount, water: word, shortcut: word, locked: word })), door: word, by: maybe(word), after: maybe(word), box: maybe(list(amount, 4)), sign: maybe(fields<NonNullable<Beyond['sign']>>({ thing: word, x: amount, y: amount, box: list(amount, 4) })), lights: maybe(flag), platform: maybe(list(fields<NonNullable<Beyond['platform']>[number]>({ kind: word, x: amount, y: amount }), 1)), boss: maybe(word), hidden: maybe(flag),
	pays: maybe(fields<NonNullable<Beyond['pays']>>({ powers: amount, finds: amount, skips: amount, minutes: maybe(amount) })), name: maybe(word), goes: maybe(fields<NonNullable<Beyond['goes']>>({ in: word, out: word })), in: word, rooms: each(ways),
	turns: maybe(fields<NonNullable<Beyond['turns']>>({ rooms: each(ways) }))
});

/** Whether these rooms can hold a boss: it needs somewhere to be, and she needs somewhere to stand. */
export function housed(c: FightContent, boss: string, rooms: string[], where: string, say: (text: string) => void): void {
	if (!isBoss(c, boss)) say(`${where}: ${boss} isn't a boss.`);
	for (const r of rooms) if (!c.rooms[r]!.lair) say(`${where}: its boss has nowhere to be. ${r} needs a "lair".`);
	// Fire leaves only the water to stand in, so there has to be some, and near enough.
	const b = c.enemies[boss]!.behavior, fires = b.do === 'boss' ? b.stages.flatMap(({ turns }) => turns.flat()).filter((part) => part.do === 'fire') : [];
	for (const r of rooms) if (fires.length) { const far = toWater(c, c.rooms[r]!); if (far === Infinity) say(`${where}: its boss sets the floor on fire, and ${r} has no water to stand in.`); else if (fires.some((part) => !inTime(c, c.rooms[r]!, part))) say(`${where}: it's ${far.toFixed(1)} seconds to the water from the far end of ${r}, so its boss's fire needs a longer warning.`); }
}
/** The most a barrier can say. It comes up in the middle of a fight. */
const SAYS = 26;

/** What is wrong with the places off the stations, with what opens them, and with rooms made for one station. `stations` are all the ones there are. */
export function checkBeyond(c: FightContent, stations: readonly string[]): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	/** The tools that are lying somewhere, and those she can get to in some order, starting with none. One that's down in a place takes whatever's needed to reach its room. */
	const tools = Object.keys(c.tools).filter((id) => c.tools[id]!.from && !c.tools[id]!.hidden), got: string[] = [];
	/** Where she can get to in one from its platform, with these. There can be something in the way out there too. */
	const into = (place: Beyond, so: Pick<Beyond, 'in' | 'rooms'>, tools: string[]): Set<string> => (place.by && !enough(c.barriers[place.by], tools) ? new Set() : reach(so, c.barriers, tools));
	for (let was = -1; was < got.length;) {
		was = got.length;
		for (const id of tools) { const place = c.beyond[c.tools[id]!.from!]; if (!got.includes(id) && (!place || [...into(place, place, got)].some((r) => c.rooms[r]?.uses?.some((u) => u.does === 'tool')))) got.push(id); }
	}
	const known = (all: object, id: string | undefined, where: string, what: string): boolean => { const ok = id === undefined || Object.hasOwn(all, id); if (!ok) say(`${where}: there's no ${what} called "${id}".`); return ok; };

	for (const [id, t] of Object.entries(c.tools)) {
		if (t.text.length > 60) say(`tools/${id}: its text is ${t.text.length} characters, and 60 is the most. See docs/COPY.md.`);
		known(c.things, t.thing, `tools/${id}`, 'thing');
		if (t.from !== undefined && !t.thing) say(`tools/${id}: it's lying somewhere, so it needs a "thing" to look like.`);
		if (t.thing && Object.hasOwn(c.things, t.thing) && !c.things[t.thing]!.solid) say(`tools/${id}: it lies in a case that stands on the floor, so things/${t.thing} has to be "solid".`);
		if (t.from !== undefined && !stations.includes(t.from)) say(`tools/${id}: there's no station called "${t.from}".`);
		known(c.things, t.leaves, `tools/${id}`, 'thing');
		if (tools.includes(id) && tools.some((other) => other !== id && c.tools[other]!.from === t.from)) say(`tools/${id}: there's another tool at ${t.from}, and only room for one.`);
	}
	for (const [id, b] of Object.entries(c.barriers)) {
		for (const need of b.needs) known(c.tools, need, `barriers/${id}`, 'tool');
		if (b.fills && b.door) say(`barriers/${id}: it has "fills" and a "door", and it's one or the other.`);
		known(c.things, b.fills?.thing, `barriers/${id}`, 'thing');
		known(c.things, b.door, `barriers/${id}`, 'thing');
		known(c.barriers, b.then, `barriers/${id}`, 'barrier');
		known(c.sounds, b.climbs?.sound, `barriers/${id}`, 'sound');
		if (b.says.length > SAYS) say(`barriers/${id}: it says ${b.says.length} letters, and ${SAYS} is the most.`);
	}
	for (const [id, r] of Object.entries(c.rooms)) {
		const where = `rooms/${id}`;
		if (r.at !== undefined && !stations.includes(r.at)) say(`${where}: there's no station called "${r.at}".`);
		if (r.kind !== 'beyond') {
			if (r.fits || r.lying) say(`${where}: only a room beyond a station has a fit or anything lying about.`);
			if (r.theme && r.kind !== 'home' && r.kind !== 'passage' && !homeRooms(c).some((home) => c.rooms[home]!.before === id)) say(`${where}: only a room beyond a station or one at home has a "theme". Any other is drawn by its station.`);
			continue;
		}
		if (!r.fits || (!r.theme && !(r.doors && r.fits === 'end'))) say(`${where}: a room beyond a station needs a "theme" and what it "fits". Only another platform, with "doors", can go without a theme.`);
		if (r.fits === 'end' && !r.nests && !Object.values(c.beyond).some((place) => id in place.rooms && place.boss && (place.lights || place.in === id))) say(`${where}: an end needs nests, or there's nothing to clear.`);
		if ((r.fits === 'in' || Object.values(c.beyond).some((place) => place.in === id)) && r.uses?.filter((u) => u.does === 'up').length !== 1) say(`${where}: she comes in here, so it needs exactly one way up.`);
		for (const { kind, x, y } of r.sleeps ?? []) if (known(c.enemies, kind, where, 'enemy') && (x < 20 || x > r.width - 20 || y < r.top + 6 || y > r.bottom)) say(`${where}: the ${kind} asleep at ${x}, ${y} isn't on the floor.`);
		for (const { thing, fills } of r.things) if (fills && (!c.things[thing ?? '']?.wet || !(fills[0]! < fills[1]!) || fills[1]! > r.width)) say(`${where}: its ${thing} fills the floor from ${fills.join(' to ')}, so it has to be water, and in the room.`);
		for (const u of r.uses ?? []) if (u.x < 0 || u.x > r.width || u.y < r.top || u.y > r.bottom) say(`${where}: she can't get to its ${u.does}.`);
		if (r.uses?.some((u) => u.does === 'read') !== r.things.some((t) => t.role === 'page') && (r.uses || r.things.some((t) => t.role === 'page'))) say(`${where}: somewhere to read and a "page" to read go together.`);
		for (const x of [r.back, r.front]) if (x !== undefined && (x < 40 || x > r.width - 40)) say(`${where}: its doorway is too close to the corner.`);
		for (const { x, y } of r.lying ?? []) {
			if (x < 30 || x > r.width - 30 || y < r.top + 8 || y > r.bottom) say(`${where}: she can't get to what's lying at ${x}, ${y}.`);
			if (r.things.some((t) => { const it = c.things[t.thing ?? '']; return it?.solid && Math.hypot(t.x - x, t.y - y) < (t.size ?? it.size) + 4; })) say(`${where}: something stands on what's lying at ${x}, ${y}.`);
		}
		// She'd come in stuck.
		for (const t of r.things) { const it = c.things[t.thing ?? ''], size = t.size ?? it?.size ?? 0; if (it?.solid && ((r.back !== undefined && Math.abs(t.x - r.back) < size + 12 && t.y < r.top + size + 24) || (r.front !== undefined && Math.abs(t.x - r.front) < size + 12 && t.y > r.bottom - size - 20) || t.x < size + 26 || t.x > r.width - size - 26)) say(`${where}: its ${t.thing} is in the way of a door.`); }
	}
	if (problems.length) return problems;

	for (const [id, place] of Object.entries(c.beyond)) {
		const where = `beyond/${id}`, ids = Object.keys(place.rooms), sofar = problems.length;
		if (!stations.includes(id)) say(`${where}: there's no station called that.`);
		known(c.things, place.door, where, 'thing');
		if (known(c.barriers, place.by, where, 'barrier') && place.by && !c.barriers[place.by]!.door) say(`${where}: ${place.by} isn't a door, so there'd be nothing on the platform to open.`);
		if (place.by && place.lights) say(`${where}: its first room keeps the station dark, so nothing can be in the way of it.`);
		if (!known(place.rooms, place.in, where, 'room in it') || ids.map((r) => known(c.rooms, r, where, 'room')).includes(false)) continue;
		const then = after(place), [tool] = tools.filter((t) => c.tools[t]!.from === id);
		if (place.turns && !tool) say(`${where}: it turns once she has the tool that's in it, and there isn't one.`);
		if (Object.keys(place.turns?.rooms ?? {}).map((r) => known(place.rooms, r, `${where}, once it's turned`, 'room in it')).includes(false)) continue;
		for (const [rooms, r, ways] of [place, ...(place.turns ? [then] : [])].flatMap(({ rooms }) => Object.entries(rooms).map(([r, ways]) => [rooms, r, ways] as const))) {
			const room = c.rooms[r]!, at = `${where}${rooms === place.rooms ? '' : ", once it's turned"}: ${r}`;
			if (room.kind !== 'beyond') say(`${at} isn't a room for a place like this.`);
			for (const way of WAYS) {
				const door = ways[way], b = door?.by ? c.barriers[door.by] : undefined;
				if (!door) continue;
				if (!known(c.barriers, door.by, at, 'barrier') || (door.to !== undefined && !known(rooms, door.to, at, 'room in it'))) continue;
				if ((way === 'back' || way === 'front') && room[way] === undefined) say(`${at} has nowhere for a way out at the ${way}.`);
				if (b?.fills && (way === 'back' || way === 'front')) say(`${at}: ${door.by} covers the floor at one end, so it can't be at the ${way}.`);
				if (b?.door && (way === 'left' || way === 'right')) say(`${at}: ${door.by} is a door, so it has to be in the back wall.`);
				if (!door.to) { if (!door.by) say(`${at}: its way out at the ${way} goes nowhere, so something has to be in the way.`); continue; }
				const back = rooms[door.to]![OTHER[way]];
				if (back?.to !== r || (back.by !== door.by && !(door.train && !(back.by && door.by)))) say(`${at}: going ${way} leads to ${door.to}, and coming back doesn't lead here.`);
				if (!door.train !== !back?.train || (door.train && !room.uses?.some((u) => u.does === 'board' || u.does === 'alight'))) say(`${at}: a train to ${door.to} needs somewhere to get on and off, and to be one from both sides.`);
				if (door.barred && back?.barred) say(`${at}: the door to ${door.to} is barred from both sides.`);
			}
		}
		if (problems.length > sofar) continue;
		if (c.rooms[place.in]!.fits !== 'in' && !(ids.length === 1 && (place.boss || c.rooms[place.in]!.nests) && !place.lights)) say(`${where}: she comes in at ${place.in}, which has no way up.`);
		const ends = ids.filter((r) => c.rooms[r]!.fits === 'end');
		// The end of it, or whatever comes in once she has the tool.
		const last = ends.length || c.rooms[place.in]!.does?.some((part) => part.do === 'locks' && part.rush);
		if (!place.pays !== !last) say(last ? `${where}: it has an end, and nothing says what clearing that pays.` : `${where}: it pays for clearing its end, and it has none.`);
		if (place.platform && !place.lights) say(`${where}: only a station whose nests are in ${place.in} has a "platform" laid out here. That's "lights".`);
		for (const { kind, x, y } of place.platform ?? []) if (known(c.enemies, kind, where, 'enemy')) for (const [room, r] of Object.entries(c.rooms)) if (r.kind === 'station' && r.uses?.some((u) => u.does === 'down') && (x < 20 || x > r.width - 20 || y < r.top + 6 || y > r.bottom)) say(`${where}: the ${kind} at ${x}, ${y} isn't on the floor of ${room}.`);
		if (place.lights && !c.rooms[place.in]!.nests) say(`${where}: ${place.in} keeps the station dark, so it needs nests, or she could never light it.`);
		if (place.boss && known(c.enemies, place.boss, where, 'enemy')) {
			housed(c, place.boss, ends, where, say);
		}
		const all = into(place, place, got), turned = place.turns ? into(place, then, got) : all;
		for (const r of ids) if (!all.has(r) && !turned.has(r)) say(`${where}: she could never get to ${r}, with every tool there's a way to get.`);
		// What's to be read and taken home at a station is in the place below it, once there is one.
		const spots = (does: Use['does']) => ids.filter((r) => c.rooms[r]!.uses?.some((u) => u.does === does)), dry = reach(place, c.barriers, []), pages = spots('read'), keep = Object.keys(c.keeps).find((k) => c.keeps[k]!.at === id && !c.keeps[k]!.hidden);
		if (place.by) { if (pages.length || spots('take').length) say(`${where}: ${place.by} is in the way of it, so the station's page and what's there to take home are on its platform, and not in ${pages[0] ?? spots('take')[0]}.`); }
		// Until one's in the game, its station still has everything on its platform.
		else if (pages.length !== 1 && !place.hidden) say(`${where}: the station's page is down there, so exactly one of its rooms needs a "read" spot, and ${pages.length} have one.`);
		else if (pages.length && !dry.has(pages[0]!)) say(`${where}: the station's page is in ${pages[0]}, which takes a tool to get to.`);
		const [found] = tools.filter((t) => c.tools[t]!.from === id), lies = spots('tool');
		if (found && lies.length !== 1) say(`${where}: ${found} is down there, so exactly one of its rooms needs a "tool" spot, and ${lies.length} have one.`);
		else if (found && !got.includes(found)) say(`${where}: she could never get to ${found}, because it's behind something it opens, or another tool she'd need it for.`);
		// There'd be nothing to come back for. Once it's turned, that's how she gets out.
		const needs = (rooms: typeof place.rooms) => !!found && Object.values(rooms).some((ways) => WAYS.some((way) => c.barriers[ways[way]?.by ?? '']?.needs.includes(found)));
		// A gap she can only swing across needs it just as much as a door does.
		const swung = (rooms: typeof place.rooms) => !!found && Object.entries(rooms).some(([r, ways]) => Object.keys(ways).length > 0 && c.rooms[r]!.does?.some((part) => part.do === 'swings' && part.by === found));
		if (needs(place.rooms)) say(`${where}: ${found} is found here, so nothing here can need it until she has it.`);
		if (place.turns && !needs(place.turns.rooms) && !swung(place.turns.rooms)) say(`${where}: it turns once she has ${found}, and nothing in it needs that by then.`);
		// Wherever she can be, she can get back to where she came in, with only what she needed to be there.
		const [lair] = lies, mine = found ? [found] : [];
		for (const [so, hers, from] of [[place, [], place.in], [place, got, place.in], ...(place.turns ? [[then, mine, place.in], [then, mine, lair], [then, got, place.in]] as const : [])] as const) for (const r of reach(so, c.barriers, hers, from)) if (!reach(so, c.barriers, hers, r).has(place.in)) say(`${where}${so === place ? '' : ", once it's turned"}: she could be stuck in ${r}, with ${hers.join(' and ') || 'no tools'}.`);
		const [arms] = Object.keys(c.weapons).filter((w) => c.weapons[w]!.from === id && !c.weapons[w]!.hidden), racks = spots('swap');
		if (arms ? racks.length !== 1 || !all.has(racks[0]!) : racks.length) say(arms ? `${where}: ${arms} is down there, so exactly one of its rooms needs a "swap" spot, where she can get to it.` : `${where}: there's a "swap" spot in ${racks[0]}, and no weapon is from here.`);
		if (keep && !place.by && !place.hidden && spots('take').length !== 1) say(`${where}: ${c.keeps[keep]!.name} is down there, so exactly one of its rooms needs a "take" spot, and ${spots('take').length} have one.`);
		// It says what it was made from, so it can be made again. Rooms added since don't count.
		if (place.recipe) try {
			const again = lay(place.recipe, Object.fromEntries(ids.map((r) => [r, c.rooms[r]!])));
			if (Object.keys(again.rooms).length !== ids.length) say(`${where}: its recipe makes ${Object.keys(again.rooms).length} rooms, and it has ${ids.length}.`);
		} catch (e) { say(`${where}: ${(e as Error).message}`); }
	}
	return problems;
}
