import { describe, expect, test } from 'vitest';
import { checkDoors, checkGrowth } from '../src/art/check.ts';
import { stack } from '../src/art/grids.ts';
import { art } from '../src/art/index.ts';
import { misfits, Wardrobe, wear, wears, worn } from '../src/art/wear.ts';
import { fightContent, lines } from '../src/content/index.ts';
import type { Place } from '../src/rules/content.ts';
import { placeAt } from '../src/rules/fight.ts';
import { hash } from '../src/rules/random.ts';
import { line, places, stations } from './rules.ts';

/** What ends up on screen: every pixel, from the spot it stands on, with its outline. */
const seen = (rows: string[]) => [...stack([{ rows, x: -Math.floor(rows[0]!.length / 2), y: -rows.length }], 'k').at].map(([k, c]) => k + c).sort().join();
const dressers = Object.keys(art.enemies).filter((id) => wears(art.enemies[id]!)), byLine = (): Record<string, Place[]> => structuredClone(Object.fromEntries([...lines].map(([id, l]) => [id, l.places])));
/** Every creature in every shell that fits it. */
const fits = dressers.flatMap((kind) => Object.keys(art.shells).filter((shell) => !misfits(art.enemies[kind]!, art.shells[shell]!).length).map((shell) => [kind, shell] as const));

describe('what growth wears', () => {
	test('the first four look as they did before they could change, to the pixel, at every station on the Blue Line', () => {
		// These numbers came from the drawings as they were then.
		const were = { crawler: 1187123305, eel: 815242518, 'lamp-eater': 1580321644, nest: 354173536 }, wardrobe = new Wardrobe(art);
		for (const i of stations.keys()) for (const [kind, was] of Object.entries(were)) {
			const { notes, frames } = wardrobe.of(kind, placeAt(places, stations, i).wears[kind]).sheet;
			expect(hash(JSON.stringify([Object.entries(notes).sort(), Object.entries(frames).map(([name, f]) => [name, seen(f.rows)])])), `${kind} at ${line.stations[i]!.name}`).toBe(was);
		}
	});
	test('every shell goes on in every pose, with every twist and without', () => {
		expect(fits.length).toBeGreaterThan(14);
		for (const [kind, shell] of fits) for (const twist of [undefined, ...Object.values(art.twists)]) {
			const { frames } = wear(art.enemies[kind]!, art.shells[shell]!, { twist });
			for (const { rows } of Object.values(frames)) expect(new Set(rows.map((r) => r.length)).size).toBe(1);
			expect(frames.dying3!.rows.join(''), `${kind} in ${shell} leaves some of itself behind`).not.toMatch(/[pPdh]/);
		}
	});
	test('a twist shows on everything that can have one, whenever it\'s awake', () => {
		for (const [kind, shell] of fits) for (const [id, twist] of Object.entries(art.twists)) {
			const plain = wear(art.enemies[kind]!, art.shells[shell]!), other = wear(art.enemies[kind]!, art.shells[shell]!, { twist });
			for (const name of Object.keys(plain.frames)) if (/^(move|poised)/.test(name)) expect(seen(other.frames[name]!.rows), `${id} on ${kind} in ${shell} [${name}]`).not.toBe(seen(plain.frames[name]!.rows));
		}
	});
	test('nothing it wears is pink', () => {
		for (const [id, { frames }] of Object.entries(art.shells)) for (const [name, { rows }] of Object.entries(frames)) expect(rows.join(''), `${id} [${name}]`).not.toMatch(/[pPdh]/);
	});
	test('one line can paint another\'s shell, and growth can change along the way', () => {
		const at = (id: string, kind: string) => placeAt(places, stations, stations.indexOf(id)).wears[kind]!, letters = (choice: string | Parameters<typeof worn>[0]) => new Set(Object.values(new Wardrobe(art).of('feeder', choice).sheet.frames).flatMap((f) => f.rows).join(''));
		expect(worn(at('place-aport', 'feeder')).shell).not.toBe(worn(at('place-mvbcl', 'feeder')).shell);
		expect(letters(at('place-aport', 'feeder')).has('u')).toBe(true);
		expect(letters('pantograph').has('u')).toBe(false);
		expect(at('place-aport', 'crawler')).toBe(at('place-mvbcl', 'crawler'));
	});
	test('it\'s drawn for every line', () => expect(checkGrowth(art, fightContent, byLine())).toEqual([]));
	test('a car\'s doors are where they\'re drawn, whichever way round it is', () => {
		expect(checkDoors(art, fightContent)).toEqual([]);
		expect(fightContent.fleets.Blue!.doors).toHaveLength(2);
		const moved = structuredClone(fightContent);
		moved.fleets.Blue!.doors![1]![0]! += 8;
		expect(checkDoors(art, moved).join()).toContain('Blue: cars: its doors are drawn at [[144,356],[92,304]]');
	});
	test('what isn\'t is said', () => {
		const said = (change: (all: { art: typeof art; content: typeof fightContent; places: Place[] }) => void) => { const all = { art: structuredClone(art), content: structuredClone(fightContent), places: structuredClone(places) }; change(all); return checkGrowth(all.art, all.content, { Mauve: all.places }).join('\n'); };
		expect(said(() => {})).toBe('');
		expect(said(({ places }) => { delete places[0]!.wears!.crawler; })).toContain('Mauve: nothing says what crawler wears in tunnel');
		expect(said(({ places }) => { places[1]!.wears!.crawler = 'top-hat'; })).toContain('crawler wears "top-hat" in seaside, and there\'s no art/shells/top-hat.txt');
		expect(said(({ places }) => { places[0]!.wears!.nest = 'fuse'; })).toContain('gives nest something to wear');
		expect(said(({ places }) => { places[0]!.wears!.crawler = { shell: 'insulator', tone: { g: '?' } }; })).toContain('paints insulator with ?');
		expect(said(({ art }) => { delete art.shells.insulator!.frames.lean; })).toMatch(/art\/shells\/insulator: crawler holds it .*lean in \[move1\]/);
		expect(said(({ art }) => { delete art.shells.insulator!.frames.lean!.notes.pin; })).toContain('art/shells/insulator [lean]: it needs a "pin" note');
		expect(said(({ art }) => { delete art.enemies.crawler!.frames.asleep; })).toContain('art/enemies/crawler: it needs a frame called [asleep]');
		expect(said(({ art }) => { delete art.enemies.feeder!.frames.feed; })).toContain('art/enemies/feeder: it needs a frame called [feed]');
		expect(said(({ art }) => { delete art.enemies.feeder!.frames.feed!.notes.cord; })).toContain('it needs a "cord" note');
		expect(said(({ art }) => { delete art.enemies.straphanger!.notes.arms; })).toContain('it needs an "arms" note');
		expect(said(({ content }) => { content.twists.sticky = content.twists.leaky!; })).toContain('There\'s no art/twists/sticky.txt');
	});
});
