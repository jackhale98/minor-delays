import posts from '../../content/alerts.json' with { type: 'json' };
import type { AlertKind, LiveAlert } from '../trains/alerts.ts';
import { REASONS } from '../trains/harmless.ts';

// Real alerts, in the game's words. They're the MBTA's own, with one thing wrong. What's swapped for what is in content/alerts.json, where {work} and the like are the harmless reasons in trains/harmless.ts.

/** Something that's wrong on the line, as it's told to her. */
export interface Posted { /** The alert's id, and the station's. */ id: string; /** The alert, with one thing wrong. */ text: string; /** The station it's at, to be picked out in the text, and its id. None if it's the whole line. */ station: string | null; at: string | null; /** Its frame in alert-signs.txt. */ sign: string; /** What sorting it out is worth, or null if nobody can, or it's been said already. */ pays: string | null }

/** The most there's room for, in letters. The booth has the least. */
const LONG = 130;
export const SWAPS = posts.swaps.map(({ find, say }) => ({ find: new RegExp(find.replace(/\{(\w+)\}/g, (_, kind) => REASONS[kind as keyof typeof REASONS]), 'i'), say }));
const ABOUT = posts.about.map((a) => ({ ...a, find: new RegExp(a.find, 'i') }));
const first = (text: string) => /^.*?[.!](?= |$)/.exec(text)?.[0] ?? text;

/** An alert with one thing wrong: the first swap that fits it. If none does, or it's too long, it's only the plain facts. */
export function told({ header, kind, stations }: { header: string; kind: AlertKind; stations: readonly unknown[] }): string {
	const all = header.trim(), said = [all, first(all)].find((t) => t.length <= LONG), swap = SWAPS.find(({ find }) => said && find.test(said));
	return said && swap ? said.replace(swap.find, swap.say) : stations.length ? posts.plain.station : posts.plain[kind];
}
/** The same for under the station's own sign, where its name and the rest of the directions would only be in the way. */
export function short(text: string, station: string): string {
	const t = text.replace(/ ?\([^)]*\)/g, '').replace(station, '').replace(/^[\s:,]+/, '');
	return t[0]!.toUpperCase() + t.slice(1);
}
/** What it's about: its sign, and what the growth's in, if there's a drawing of that. */
export function about({ header, stations }: Pick<LiveAlert, 'header' | 'stations'>): { sign: string; thing?: string } {
	const { sign, thing } = (stations.length && ABOUT.find(({ find }) => find.test(header))) || { sign: 'whole', thing: undefined };
	return { sign, ...(thing && { thing }) };
}

/** The text in parts, with the station's name on its own so it can stand out. */
export function parts({ text, station }: Pick<Posted, 'text' | 'station'>, line: string): { words: string; strong: boolean }[] {
	const name = station ?? line, at = text.indexOf(name);
	return at < 0 ? [{ words: `${name}: `, strong: true }, { words: text, strong: false }] : [{ words: text.slice(0, at), strong: false }, { words: name, strong: true }, { words: text.slice(at + name.length), strong: false }].filter((p) => p.words);
}
