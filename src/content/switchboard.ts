import type { Board, Kind, Knack, Pick, Trick } from '../rules/switchboard.ts';
import { folder } from './fight.ts';
import { fields, list, maybe, more, parts, whole, word } from './shape.ts';

/** Every kind of growth there is for a switchboard, by the monster it is, and everything to pick between jobs. */
export interface Switchboards { growth: Record<string, Kind>; picks: Record<string, Pick> }
export const switchboards: Switchboards = { growth: folder<Kind>(import.meta.glob('/content/switchboard/growth/*.json', { eager: true, import: 'default' })), picks: folder<Pick>(import.meta.glob('/content/switchboard/picks/*.json', { eager: true, import: 'default' })) };
/** A line's own board. Without a file of its own it has every kind there is, the plain ones first and then whatever does something. */
export const boardFor = ({ growth, picks }: Switchboards, order?: string[]): Board => ({ kinds: growth, order: order ?? Object.keys(growth).sort((a, b) => +!!growth[a]!.does - +!!growth[b]!.does), picks });

const trick = parts<Trick>({ dart: { far: more, lasts: more }, straddle: { stands: more } }), knack = parts<Knack>({ tie: { costs: more }, roll: { lasts: more }, burst: { of: whole }, cool: { of: whole }, follow: { near: more }, plow: {} });
const kind = fields<Kind>({ speed: more, counts: whole, share: more, does: maybe(trick()) }), pick = fields<Pick>({ name: word, text: word, does: knack() });
/** How long a pick's text can be, the same as a power's. */
const LONG = 60;

/** What is wrong with the switchboards, in sentences. */
export function checkSwitchboard({ growth, picks }: Switchboards, monsters: Record<string, unknown>, lines: { name: string; order?: string[] }[]): string[] {
	const problems: string[] = [], say = (text: string) => void problems.push(text);
	for (const [id, k] of Object.entries(growth)) { kind(k, `Switchboard growth "${id}"`, say); if (!monsters[id]) say(`Switchboard growth "${id}": there's no monster called that, so nothing to draw.`); }
	for (const [id, p] of Object.entries(picks)) { pick(p, `Switchboard pick "${id}"`, say); if (p.text?.length > LONG) say(`Switchboard pick "${id}": the text is over ${LONG} characters.`); }
	if (Object.values(picks).length < 2) say('A switchboard needs two things to pick from.');
	for (const { name, order } of lines) if (order) {
		list(word, 1)(order, `${name}: switchboard.json`, say);
		for (const id of order) if (!growth[id]) say(`${name}: switchboard.json has "${id}", and there's no growth called that.`);
		if (growth[order[0]!]?.does) say(`${name}: switchboard.json should start with a plain one.`);
	}
	return problems;
}
