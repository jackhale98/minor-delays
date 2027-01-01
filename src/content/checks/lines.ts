import type { FightContent, Fleet, Place, Worn } from '../../rules/content.ts';
import { changed, wrong } from '../../rules/parts.ts';
import { does, doing } from './shared.ts';
import { amount, each, expected, fields, flag, list, maybe, more, share, word } from '../shape.ts';

const worn = fields<Worn>({ shell: word, tone: maybe(each(word)) });
const place = list(fields<Place>({ id: word, from: word, to: word, open: flag, madeOf: each(word), but: maybe(each(each(word))), wears: maybe(each((v, where, say) => (typeof v === 'string' ? word : worn)(v, where, say))), twists: maybe(each(share)), does }));

const fleet = fields<Fleet>({ numbers: list(list(expected('a car number in digits', (v) => typeof v === 'string' && /^\d+$/.test(v)), 2), 1), source: word, ordinary: list(word, 1), each: amount, special: each(list(word)), own: each(word), doors: maybe(list(list(more, 1), 1)), screens: maybe(list(list(more, 1), 1)) });

/** What is wrong with the cars of the lines, by their ids. */
export function checkCars(c: FightContent, lines: string[]): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	for (const line of lines) {
		const f = c.fleets[line], before = problems.length;
		if (!f) { say(`${line}: its folder needs a cars.json, which says what its cars are.`); continue; }
		fleet(f, `${line}: cars`, say);
		if (problems.length > before) continue;
		const real = (n: string) => f.numbers.some(([first, last]) => n.length === first.length && n >= first && n <= last), seen = new Set<string>();
		for (const [first, last] of f.numbers) if (first.length !== last.length || first > last) say(`${line}: cars: ${first} to ${last} isn't a run of numbers.`);
		for (const n of [...Object.values(f.special).flat(), ...Object.keys(f.own)]) {
			if (!real(n)) say(`${line}: cars: there's no car ${n} on the line.`);
			if (seen.has(n)) say(`${line}: cars: ${n} is in there twice.`);
			seen.add(n);
		}
		for (const room of new Set([...f.ordinary, ...Object.keys(f.special), ...Object.values(f.own)])) if (c.rooms[room]?.kind !== 'car') say(`${line}: cars: "${room}" isn't one of the cars in content/rooms.`);
		if (f.ordinary.every((room) => c.rooms[room]?.hidden)) say(`${line}: cars: all its ordinary cars are hidden.`);
		for (const room of f.ordinary) if (f.special[room]) say(`${line}: cars: ${room} is both ordinary and special.`);
	}
	const used = new Set(Object.values(c.fleets).flatMap((f) => [...(f?.ordinary ?? []), ...Object.keys(f?.special ?? {}), ...Object.values(f?.own ?? {})]));
	for (const [id, r] of Object.entries(c.rooms)) if (r.kind === 'car' && !r.hidden && !used.has(id)) say(`rooms/${id}: no line's cars.json has it, so nobody would ever be in it.`);
	return problems;
}

/** What is wrong with a line's places. */
export function checkPlaces(c: FightContent, line: string, stations: string[], places: Place[]): string[] {
	const problems: string[] = [], roles = new Set([...Object.values(c.rooms).flatMap((r) => r.things.flatMap((t) => (t.role && t.role !== 'keep' && t.role !== 'tool' ? [t.role] : []))), ...Object.values(c.fleets).flatMap((f) => (f.screens ? ['screen'] : []))]);
	place(places, `${line}: place`, (text) => problems.push(text));
	if (problems.length) return problems;
	for (const p of places) {
		for (const end of [p.from, p.to]) if (!stations.includes(end)) problems.push(`${line}: ${p.id} mentions ${end}, which isn't on the line.`);
		for (const id of Object.keys(p.but ?? {})) if (stations.indexOf(id) < stations.indexOf(p.from) || stations.indexOf(id) > stations.indexOf(p.to)) problems.push(`${line}: ${p.id} says what's different at ${id}, which isn't in it.`);
		if (!p.madeOf.page) problems.push(`${line}: ${p.id} needs a "page", which is what its stations' facts are written on.`);
		for (const id of Object.keys(p.wears ?? {})) if (!Object.hasOwn(c.enemies, id)) problems.push(`${line}: ${p.id} says what "${id}" wears, which isn't an enemy.`);
		for (const id of Object.keys(p.twists ?? {})) if (!Object.hasOwn(c.twists, id)) problems.push(`${line}: ${p.id} has the twist "${id}", and there's no content/twists/${id}.json.`);
		if (Object.values(p.twists ?? {}).reduce((sum, n) => sum + n, 0) > 1) problems.push(`${line}: the twists in ${p.id} add up to more than 1.`);
		for (const one of p.does ?? []) {
			problems.push(...wrong(c, one, null).map((what) => `${line}: ${p.id}: ${what}`));
			// And the way each of its cars has it.
			for (const [id, r] of Object.entries(c.rooms)) if (r.changes?.[one.do] && c.fleets[line]?.special[id]) {
				const its = changed(one, r), before = problems.length;
				doing(its, `rooms/${id}: on ${p.id}, its ${one.do}`, (text) => problems.push(text));
				if (problems.length === before) problems.push(...wrong(c, its, null).map((what) => `rooms/${id}: on ${p.id}, ${what}`));
			}
		}
		for (const [role, thing] of [p.madeOf, ...Object.values(p.but ?? {})].flatMap((m) => Object.entries(m))) {
			if (!Object.hasOwn(c.things, thing)) problems.push(`${line}: ${p.id} is made of "${thing}", which isn't a thing.`);
			if (!roles.has(role)) problems.push(`${line}: no room has a "${role}" for ${p.id} to fill.`);
		}
	}
	stations.forEach((s, i) => { const n = places.filter((p) => stations.indexOf(p.from) <= i && i <= stations.indexOf(p.to)).length; if (n !== 1) problems.push(`${line}: ${s} is in ${n} places, and needs exactly one.`); });
	return problems;
}
