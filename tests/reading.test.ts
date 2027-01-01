import { describe, expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkArt } from '../src/art/check.ts';
import { contentProblems, fightContent, home, lines, published, rails } from '../src/content/index.ts';
import { upClose } from '../src/drawing/pages.ts';
import { beyondAt, goIn } from '../src/rules/beyond.ts';
import { Shift } from '../src/rules/shift.ts';
import { placeAt, stand } from '../src/rules/track.ts';

// What there is to read at a station. It's in the room all along, and she can read it once the lights are on.

const ALL = [...lines.values()].flatMap((folder) => { const { stations, places } = rails(folder); return stations.filter((id) => id !== home.station).map((id) => ({ id, line: folder.line.id, page: placeAt(places, stations, stations.indexOf(id)).madeOf.page! })); });
const THERE = ALL.filter(({ page }) => !fightContent.things[page]!.waits), LINES = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
/** The place with the page in it, if it isn't on the platform. It is where there's something in the way of the place. */
const down = (id: string) => { const place = beyondAt(fightContent, id); return place?.by ? undefined : place; };
/** In the room with the page in it, at a station that's dark or lit. */
function inside({ id, line }: { id: string; line: string }, lit: boolean): Shift {
	const s = Shift.start(fightContent, { seed: 1, weapon: Object.keys(fightContent.weapons)[0]!, kind: 'day', lines: LINES, line: home.line, home: home.station, lit: lit ? [home.station, id] : [home.station], has: [], owns: [], tools: [], tool: null }), below = down(id);
	Object.assign(s.run, { at: stand(s.run.lines, line, id), phase: 'fork' });
	s.getOff();
	if (below) { s.run.beyond = { place: id, seconds: 0, taken: [], rooms: {} }; goIn(fightContent, s.run, Object.keys(below.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === 'read'))!, null); }
	return s;
}
const reads = (s: Shift) => { const u = fightContent.rooms[s.run.fight!.room]!.uses?.find((u) => u.does === 'read'); if (u) Object.assign(s.run.fight!.player, { x: u.x, y: u.y }); return s.near?.does === 'read'; };

describe('what there is to read', () => {
	test('is some of each kind by now', () => expect(new Set(THERE.map(({ page }) => art.things[page]!.notes.reads?.[0])).size).toBeGreaterThan(2));
	test.each(THERE)('at $id is there in the dark, and she can read it once the lights are on', (at) => {
		const [dark, lit] = [inside(at, false), inside(at, true)], where = (s: Shift) => s.run.fight!.things.filter((t) => t.kind === at.page).map(({ x, y }) => [x, y]);
		expect(where(dark)).toHaveLength(1);
		expect(where(lit)).toEqual(where(dark));
		// Nothing dark keeps the ones that stop anybody or anything, or catch the light.
		if (!down(at.id) || down(at.id)!.lights) expect(reads(dark)).toBe(false);
		expect(reads(lit)).toBe(true);
		expect([art.things[at.page]!.frames.glint, art.things[at.page]!.notes.bright, art.things[at.page]!.notes.light]).toEqual([undefined, undefined, undefined]);
	});
	test.each(ALL.filter(({ page }) => fightContent.things[page]!.waits))('at $id only turns up with the lights', (at) => {
		const { lights } = down(at.id) ?? { lights: true }, seen = (lit: boolean) => inside(at, lit).run.fight!.things.some((t) => t.kind === at.page);
		expect([seen(false), seen(true)]).toEqual([!lights, true]);
	});
	test('gets in nobody\'s way, if it\'s made to be read', () => {
		for (const [id, { notes }] of Object.entries(art.things)) if (notes.reads && fightContent.things[id]) expect(Object.keys(fightContent.things[id]), id).toEqual(['size']);
	});
	test('isn\'t the same kind at two stops in a row', () => {
		for (const { line, places } of lines.values()) {
			const ids = line.stations.map((s) => s.id), kinds = ids.map((_, i) => { const page = placeAt(places, ids, i).madeOf.page!; return fightContent.things[page]!.waits ? null : art.things[page]!.notes.reads?.[0] ?? page; });
			kinds.forEach((kind, i) => { if (kind && i) expect(kind, `${ids[i - 1]} and ${ids[i]}`).not.toBe(kinds[i - 1]); });
		}
	});
	test('is reported if it moves when the lights come on', () => {
		const moved = structuredClone(published), room = Object.entries(moved.content.rooms).find(([, r]) => r.kind === 'station' && !r.hidden && r.things.some((t) => t.role === 'page'))![1];
		expect(contentProblems(moved)).toEqual([]);
		room.things.find((t) => t.role === 'page')!.x += 1;
		expect(contentProblems(moved).join('\n')).toContain('what there is to read has to be in the same place');
	});
	test('can share a page up close, in colors of its own', () => {
		const own = structuredClone(art), [id] = Object.entries(own.things).find(([, { notes }]) => notes.reads)!, [page] = own.things[id]!.notes.reads!, plain = own.pages[page!]!.frames.whole!, letter = plain.rows[0]!.match(/[^.]/)![0];
		own.things[id]!.notes.reads = [page!];
		expect(upClose(own, id)).toBe(plain);
		own.things[id]!.notes.reads = [page!, letter, 'w'];
		expect(upClose(own, id)!.rows[0]).toBe(plain.rows[0]!.replaceAll(letter, 'w'));
		expect(upClose(own, page as string)).toBe(plain);
		for (const bad of [['nothing'], [page!, letter], [page!, letter, '?']]) { own.things[id]!.notes.reads = bad; expect(checkArt(own, fightContent).join('\n')).toContain(`art/things/${id}: its "reads" note needs`); }
	});
});
