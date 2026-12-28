import type { FightContent, Place } from '../rules/content.ts';
import { hash } from '../rules/random.ts';

// Every file in these folders is a weapon, a power and so on, and its name is its id. Adding a file adds it to the game.
const folder = <T>(files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf('/') + 1, -5), file as T]).sort(([a], [b]) => (a! < b! ? -1 : 1))) as Record<string, T>;
const only = <T>(files: Record<string, unknown>) => Object.values(files)[0] as T;

export const fightContent: FightContent = {
	weapons: folder(import.meta.glob('/content/weapons/*.json', { eager: true, import: 'default' })),
	powers: folder(import.meta.glob('/content/powers/*.json', { eager: true, import: 'default' })),
	enemies: folder(import.meta.glob('/content/enemies/*.json', { eager: true, import: 'default' })),
	things: folder(import.meta.glob('/content/things/*.json', { eager: true, import: 'default' })),
	rooms: folder(import.meta.glob('/content/rooms/*.json', { eager: true, import: 'default' })),
	voices: only(import.meta.glob('/content/voices.json', { eager: true, import: 'default' })),
	shifts: only(import.meta.glob('/content/shifts.json', { eager: true, import: 'default' }))
};

/** Names the numbers the game is played with. It changes when a number does, and stays the same when only the wording does. */
export const balanceOf = (content: FightContent, places: Place[]) => hash(JSON.stringify([content, places], (key, value) => (['name', 'text', 'color'].includes(key) ? undefined : value))).toString(36);

const TEXT = 60;

/** What is wrong with the fight's content, in sentences someone adding a file can act on. */
export function checkFight(c: FightContent, parts: { weapon: string[]; behavior: string[]; gifts: string[] }): string[] {
	const problems: string[] = [], say = (text: string) => problems.push(text);
	const known = (list: object, id: string | undefined, where: string, what: string) => { if (id !== undefined && !Object.hasOwn(list, id)) say(`${where}: there's no ${what} called "${id}".`); };
	const text = (where: string, t: string) => { if (!t?.trim()) say(`${where}: it needs a text.`); else if (t.length > TEXT) say(`${where}: its text is ${t.length} characters, and ${TEXT} is the most. See docs/COPY.md.`); };
	for (const [name, list] of Object.entries(c)) for (const id of Object.keys(list)) if (!/^[a-z][a-z0-9-]*$/.test(id) && name !== 'shifts') say(`${name}/${id}: file names are ids, so use small letters, numbers and dashes.`);

	for (const [id, w] of Object.entries(c.weapons)) {
		text(`weapons/${id}`, w.text);
		const all = [...(w.moving ?? []), ...(w.standing ?? []), ...(w.stop ?? []), ...w.special.parts];
		for (const p of all) if (!parts.weapon.includes(p.do)) say(`weapons/${id}: there's no part called "${p.do}".`);
		if (!w.stop?.length) say(`weapons/${id}: nothing happens when you stop, which is the point of every weapon.`);
		if (all.some((p) => p.do === 'set-off') !== all.some((p) => p.do === 'trail')) say(`weapons/${id}: "trail" and "set-off" need each other.`);
	}
	for (const [id, p] of Object.entries(c.powers)) {
		text(`powers/${id}`, p.text);
		known(c.voices, p.voice, `powers/${id}`, 'voice');
		for (const need of p.needs ?? []) known(c.powers, need, `powers/${id}`, 'power');
		if (!Object.keys(p.gives).length) say(`powers/${id}: it gives nothing.`);
		for (const g of Object.keys(p.gives)) if (!parts.gifts.includes(g)) say(`powers/${id}: nothing uses "${g}".`);
	}
	for (const [id, e] of Object.entries(c.enemies)) {
		if (!parts.behavior.includes(e.behavior.do)) say(`enemies/${id}: there's no behavior called "${e.behavior.do}".`);
		if (e.behavior.do === 'lunge') known(c.things, e.behavior.leaves, `enemies/${id}`, 'thing');
		if (!Object.keys(e.found).length && !Object.values(c.rooms).some((r) => r.nests === id || r.joins?.some((j) => j.enemy === id))) say(`enemies/${id}: it's never found anywhere.`);
	}
	for (const [id, t] of Object.entries(c.things)) {
		if ((t.health === undefined) !== (t.hurtBy === undefined)) say(`things/${id}: "health" and "hurtBy" need each other.`);
		if (t.breaks && t.health === undefined) say(`things/${id}: it says what happens when it breaks, but nothing can break it.`);
	}
	for (const [id, r] of Object.entries(c.rooms)) {
		for (const spot of r.things) {
			known(c.things, spot.thing, `rooms/${id}`, 'thing');
			if (spot.x < 0 || spot.x > r.width || spot.y < r.top || spot.y > r.bottom) say(`rooms/${id}: something is outside the room, at ${spot.x}, ${spot.y}.`);
		}
		for (const j of r.joins ?? []) known(c.enemies, j.enemy, `rooms/${id}`, 'enemy');
		known(c.enemies, r.nests, `rooms/${id}`, 'enemy');
	}
	for (const kind of ['car', 'platform', 'tunnel', 'station']) if (!Object.values(c.rooms).some((r) => r.kind === kind)) say(`rooms: there's no ${kind}.`);
	return problems;
}

/** What is wrong with a line's places. */
export function checkPlaces(c: FightContent, line: string, stations: string[], places: Place[]): string[] {
	const problems: string[] = [], roles = new Set(Object.values(c.rooms).flatMap((r) => r.things.flatMap((t) => t.role ?? [])));
	for (const p of places) {
		for (const end of [p.from, p.to]) if (!stations.includes(end)) problems.push(`${line}: ${p.id} mentions ${end}, which isn't on the line.`);
		for (const [role, thing] of Object.entries(p.madeOf)) {
			if (!c.things[thing]) problems.push(`${line}: ${p.id} is made of "${thing}", which isn't a thing.`);
			if (!roles.has(role)) problems.push(`${line}: no room has a "${role}" for ${p.id} to fill.`);
		}
	}
	stations.forEach((s, i) => { const n = places.filter((p) => stations.indexOf(p.from) <= i && i <= stations.indexOf(p.to)).length; if (n !== 1) problems.push(`${line}: ${s} is in ${n} places, and needs exactly one.`); });
	return problems;
}
