import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { contentProblems, fightContent, home, lines, published, rails } from '../src/content/index.ts';
import { shapes } from '../src/rules/parts.ts';
import { Shift } from '../src/rules/shift.ts';
import { stand } from '../src/rules/track.ts';
import { COIL, f, RIVET } from './rules.ts';

// What a room does of its own accord. What has to be true of any part is in parts/everywhere.ts, and each has its own tests beside it.

test('every part has its rules, its drawing and its tests, and is in the list', () => {
	const named = (folder: string, end: string) => readdirSync(folder).filter((f) => f.endsWith(end)).map((f) => f.slice(0, -end.length)).sort(), all = Object.keys(shapes()).sort();
	expect(named('src/rules/parts', '.ts')).toEqual(all);
	expect(named('src/drawing/parts', '.ts')).toEqual(all);
	expect(named('tests/parts', '.test.ts')).toEqual(all);
	for (const id of all) expect(readFileSync(`tests/parts/${id}.test.ts`, 'utf8'), `${id} hasn't been tried everywhere`).toMatch(/^everywhere\(/m);
});

describe('the rides on the test page', () => {
	const all = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
	const RIDES = published.tries!.filter((t) => 'line' in t);
	const ride = ({ line, from, way }: { line: string; from: string; way: 0 | 1 }, weapon: string, seed: number, power?: string) => {
		const s = Shift.start(fightContent, { seed, weapon, kind: 'day', lines: all, line: home.line, home: home.station, lit: [home.station], lights: false });
		if (power) s.run.powers[power] = 1;
		s.run.at = stand(s.run.lines, line, from, way);
		Object.assign(s.run, { phase: 'boarding' });
		s.board({ trip: 't', service: 't', direction: way, to: all[line]!.stations.at(way ? -1 : 0)!, load: 'busy', loads: Array<string>(6).fill('busy'), cars: [] }, 110);
		const bot = new Bot(seed), seen: string[] = [];
		for (let i = 0; i < 60 * 20 && s.run.phase === 'fight'; i++) { s.step(bot.input(s)); seen.push(...f(s).happened.map((h) => h.type)); }
		return { s, seen };
	};
	test('the same start always plays out the same way', () => {
		for (const at of RIDES) { const [a, b] = [ride(at, RIVET, 4), ride(at, RIVET, 4)]; expect(a.seen).toEqual(b.seen); expect(a.s.run).toEqual(b.s.run); }
	});
	test('every weapon and power can be taken on one', () => {
		for (const at of RIDES) for (const weapon of [RIVET, COIL]) for (const power of Object.keys(fightContent.powers)) {
			const { s, seen } = ride(at, weapon, 7, power);
			expect(seen).toContain('opens');
			expect(f(s).growth.every((e) => Number.isFinite(e.x + e.y + e.health))).toBe(true);
		}
	}, 60_000);
	test('a train on the next track needs a source, and whatever joins at the doors has to exist', () => {
		const broken = (change: (parts: any[]) => void) => { const folder = structuredClone(lines.get('Orange')!); change(folder.places[0]!.does!); return contentProblems({ ...published, lines: new Map([...lines, ['Orange', folder]]) }).join('\n'); };
		expect(broken(() => {})).toBe('');
		expect(broken(([, passes]) => { delete passes.source; })).toMatch(/source/);
		expect(broken(([doors]) => { doors.joins[0].enemy = 'nobody'; })).toMatch(/nobody/);
	});
	test('one that goes nowhere is a problem', () => {
		expect(contentProblems({ ...published, tries: [{ name: 'Off the end', line: 'Orange', from: 'place-forhl', way: 0 }] }).join()).toContain('Off the end');
	});
});
