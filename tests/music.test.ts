import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { checkBosses, checkMusic } from '../src/music/check.ts';
import { type Beat, Conductor, type Scene } from '../src/music/conductor.ts';
import { bosses, sounds, tunes } from '../src/music/index.ts';
import { from, make, struck } from '../src/music/make.ts';
import { Music, needed, piecesFor } from '../src/music/player.ts';
import { joined, pitch, readTune, type Tune } from '../src/music/read.ts';
import { LEAD, lineOf, sing, spell } from '../src/music/sing.ts';
import { Phone } from './phone.ts';

const scene = (s: Partial<Scene>): Scene => ({ where: 'home', level: 0, late: 1, trains: [], stations: 12, ...s });
/** Plays until a time, and gives back every beat. `now` can change its mind on the way. */
function listen(tune: string, until: number, now: Scene | ((at: number) => Scene)): (Beat & { at: number })[] {
	const c = new Conductor(tunes[tune]!, sounds), beats: (Beat & { at: number })[] = [];
	for (let at = 0; at < until;) { const b = c.beat(typeof now === 'function' ? now(at) : now, at); beats.push({ ...b, at }); at = b.until; }
	return beats;
}
const TUNES = Object.keys(tunes);

describe('the music', () => {
	test('there\'s nothing wrong with it', () => expect(checkMusic(tunes, sounds)).toEqual([]));
	test('what\'s missing or miswritten is said', () => {
		const broken = structuredClone(tunes), id = TUNES[0]!, tune = broken[id]!;
		delete tune.pieces.down;
		tune.band.hook!.sound = 'kazoo';
		tune.rides[2]![0]!.push('t9');
		tune.pieces['sit-in']!.bars = 3;
		tune.pieces.coming!.rows.hook!.at(-1)!.lasts += 20;
		tune.pieces.nests!.from.tuba = 10;
		tune.pieces.nests!.chords[0] = 'Q';
		const way = tune.pieces['to home']!, to = (name: string, change: Partial<typeof way>) => { tune.pieces[name] = { ...structuredClone(way), ...change }; };
		to('to work', {}); to('to ride', {}); to('sit to home', { notes: { takes: [3], keeps: ['tuba'] } }); to('lit to home', { runs: { tuba: 7 }, notes: { takes: [4] } });
		tune.pieces.home!.runs.low = 7;
		const said = checkMusic(broken, sounds).join('\n');
		for (const text of ['it needs a piece called [down]', 'hook plays kazoo', 'a ride of 2 phrases has 3', 'calls for [t9]', 'the last beat has to be empty', 'says how tuba plays', 'the chord Q', '[sit-in] and [sit-end] have to be a phrase each', '[to work] is about work', '[to ride] would keep ride waiting', '[sit to home] keeps tuba', '[sit to home] takes 3 beats', '[lit to home] says how tuba plays', '[lit to home] takes 2.7 seconds', '[home] has someone running']) expect(said).toContain(text);
		for (const [text, says] of [['[a]\ntune | C5 . . |', '[a] tune: bar 1 has 3 steps, and it needs 16'], ['bar 1\nbeat 2\n[a]\ntune | . - |', 'there\'s nothing to hold at step 2'], ['bar 1\nbeat 1\n[a]\ntune | H |', '"H" isn\'t a note'], ['bar 1\nbeat 1\n[a]\ntune | C5 |\nbass | C2 | C2 |', 'this has 1 bars where the rows beside it have 2'], ['[a]\n[a]', 'Two parts are called [a]']] as const) expect(() => readTune(text)).toThrow(says);
	});
	test('a row is notes, holds, silences, slides and a late note', () => {
		const { a } = readTune('beat 2\nbar 4\n[chords]\nC C4 E4 G4\n[a]\nchords | C |\ntune | C5 - ( . Eb5!- ~D5 x |').pieces;
		expect(a!.rows.tune).toEqual([{ step: 0, lasts: 2, what: 72, loud: 1, slides: [] }, { step: 4, lasts: 3, what: 75, loud: 1.3, slides: [{ step: 6, to: 74 }], due: 2 }, { step: 7, lasts: 1, what: null, loud: 1, slides: [] }]);
		expect([pitch('A4'), pitch('bb3'), pitch('F#5'), pitch('x')]).toEqual([69, 58, 78, null]);
	});
	test('a line can bring its own sounds and its own way of playing a piece', () => {
		const text = '[band]\ntune fuse 50\nbass cellar 60\n[a]\ntune | C5 - - - - - - - - - - - - - - - |\n[b]\ntune | D5 - - - - - - - - - - - - - - - |', mine = readTune(text, '[band]\nbass chopper 70\n[a]\ntune | G5 - - - - - - - - - - - - - - - |');
		expect([mine.band.tune!.sound, mine.band.bass!.sound, mine.pieces.a!.rows.tune![0]!.what, mine.pieces.b!.rows.tune![0]!.what]).toEqual(['fuse', 'chopper', 79, 74]);
	});
	test('every sound can be made, starts and ends quietly, and never clips', () => {
		for (const [name, s] of Object.entries(sounds)) {
			const x = make(s, [60], 24000), peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
			expect([name, x.every(Number.isFinite), peak > 0.1, peak < 1, Math.abs(x[0]!) < 0.02, Math.abs(x.at(-1)!) < 0.01]).toEqual([name, true, true, true, true, true]);
		}
	});
	test('the rules know nothing about it', () => { for (const file of (readdirSync('src/rules', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'))) expect(readFileSync(`src/rules/${file}`, 'utf8')).not.toMatch(/music/i); });
});

describe.each(TUNES)('%s and the trains', (tune) => {
	const { beat, bar, pieces } = tunes[tune]!;

	test('however long the wait, the doors open on a downbeat, straight after a silent beat', () => {
		for (const lands of [4.1, 9.7, 17, 21.3, 26, 33.9, 47.5, 61, 88.8, 143, 200.4, 333, 612.7]) for (const where of ['platform', 'lit'] as const) {
			const beats = listen(tune, lands + 3, scene({ where, lands })), doors = beats.findIndex((b) => b.piece === 'open'), last = beats[doors - 1]!;
			expect(Math.abs(beats[doors]!.at - lands), `${where} ${lands}`).toBeLessThan(0.06);
			expect([beats[doors]!.bar, last.piece, last.notes.length, beats[doors]!.notes.length > 2]).toEqual([0, 'coming', 0, true]);
		}
	});
	test('it hardly has to hurry or drag to do it', () => {
		for (let lands = 12; lands < 400; lands += 7.3) {
			for (const b of listen(tune, lands - 0.5, scene({ where: 'platform', lands }))) expect(Math.abs((b.until - b.at) / (60 / pieces[b.piece]!.speed) - 1), `${lands}`).toBeLessThan(0.071);
		}
	});
	test('a prediction that moves is met just the same', () => {
		for (const [at, to] of [[10, 52], [20, 44], [30, 71], [38, 47], [41, 66]] as const) {
			const beats = listen(tune, to + 2, (now) => scene({ where: 'platform', lands: now < at ? 45 : to }));
			expect(Math.abs(beats.find((b) => b.piece === 'open')!.at - to), `${at} ${to}`).toBeLessThan(0.06);
		}
	});
	test('a ride of any length pulls in on the end of the tune', () => {
		for (let lands = 18; lands <= 90; lands += 1.7) for (const homeward of [false, true]) {
			const beats = listen(tune, lands + 2, scene({ where: 'ride', lands, homeward })), held = beats.findIndex((b) => b.piece.startsWith('held')), ride = beats.slice(0, held);
			expect(Math.abs(beats[held]!.at - lands), `${lands}`).toBeLessThan(0.06);
			expect([ride[0]!.piece, ride.at(-1)!.piece, beats[held]!.piece]).toEqual(['ride', homeward ? 'end-home' : 'end', homeward ? 'held-home' : 'held']);
			for (const b of ride) expect(Math.abs((b.until - b.at) / (60 / pieces[b.piece]!.speed) - 1), `${lands}`).toBeLessThan(0.13);
		}
	});
	test('the next ride starts from the top, however long the stop was', () => {
		for (const stop of [0.2, 4, 31]) {
			const beats = listen(tune, 40 + stop + 38, (at) => scene({ where: 'ride', lands: at < 40 + stop ? 40 : 80 + stop })), next = beats.findIndex((b) => b.at >= 40 + stop);
			expect([beats[next]!.piece, beats.at(-1)!.piece]).toEqual(['ride', 'end']);
			expect(beats.slice(next).map((b) => b.piece).filter((p, i, all) => /^[tb]\d$/.test(p) && p !== all[i - 1])[0]).toBe('t1');
		}
	});
	describe('past stations that are lit', () => {
		const { sit } = fightContent.shifts, whole = pieces['sit-end']!.bars * bar, length = (n: number) => Math.min(sit.most, Math.max(sit.least, sit.each * n));
		/** Sits past so many stations, from however long after the doors shut. She can ask it to stop at some moment, and then choose for a while. */
		const ride = (n: number, after: number, asks = Infinity, chooses = 6) => {
			const every = length(n) / n, lands = asks === Infinity ? length(n) : Math.ceil(asks / every) * every, c = new Conductor(tunes[tune]!, sounds), beats: (Beat & { at: number })[] = [];
			for (let at = after; at < lands + chooses;) {
				// It hears of things a little before they're played.
				const now = at - 0.28, b = c.beat(scene({ where: 'sit', level: 60, late: 0, every, ...(now > lands ? {} : { lands: now < asks ? length(n) : lands, stops: now > asks }) }), at);
				beats.push({ ...b, at });
				at = b.until;
			}
			return { every, lands, beats, starts: beats.filter((b) => b.notes.some((note) => note.part === 'clean' && note.slides.length)) };
		};
		test('the last word lands as each one goes by, and never late', () => {
			for (const n of [1, 2, 3, 4, 5, 6, 7]) for (const after of [0.28, 0.5, 0.83]) {
				const { every, lands, beats, starts } = ride(n, after);
				for (let at = every; at < lands + 0.1; at += every) expect(starts.some((b) => Math.abs(b.at - at) < 0.02), `${n} ${after} ${at}`).toBe(true);
				expect(beats[0]!.piece).toBe('sit-in');
				for (const b of beats) expect(Math.abs((b.until - b.at) / (60 / pieces.sit!.speed) - 1), `${n} ${after}`).toBeLessThan(0.2);
			}
		});
		test('asked to stop, it ends right there, and it doesn\'t skip a beat to do it', () => {
			for (let n = 1; n < 10; n++) for (let asks = 0.9; asks < length(n) - 0.1; asks += 0.37) {
				const { lands, beats } = ride(n, 0.5, asks), there = beats.findIndex((b) => Math.abs(b.at - lands) < 0.05), said = `${n} ${asks}`;
				// Up to seven to a ride, a phrase ends at each station already. Past that they go by quicker than it can say so, and it needs a couple of beats.
				if (n < 8 || lands - asks > 1.3) expect(there, said).toBeGreaterThan(0);
				if (lands - asks > 1.3) expect([beats[there - 1]!.piece, beats[there]!.piece, beats[there]!.bar], said).toEqual(['sit-end', 'sit', 0]);
				if (n < 8) beats.slice(1, there).forEach((b, i) => expect(Math.abs((b.until - b.at) - (beats[i]!.until - beats[i]!.at)), said).toBeLessThan(0.05));
			}
		});
		test('it carries on while she chooses, and starts again on the next one', () => {
			const { lands, beats } = ride(3, 0.5, Infinity, 90), on = beats.filter((b) => b.at > lands - 0.1);
			on.forEach((b, i) => expect(b.bar % (whole / bar)).toBe(Math.floor(i / bar) % (whole / bar)));
			const twice = listen(tune, 30, (at) => scene({ where: 'sit', every: 5, ...(at < 10 ? { lands: 10 } : at < 17 ? {} : { lands: 27 }) }));
			expect(twice.filter((b, i) => b.piece === 'sit-in' && twice[i - 1]?.piece !== 'sit-in').length).toBe(2);
		});
		test('it\'s a rest: none of what a fight has is in it', () => {
			for (const piece of ['sit-in', 'sit', 'sit-end']) for (const part of ['hook', 'air', 'rail', 'crackle', 'wire']) expect(pieces[piece]!.rows[part], `${piece} ${part}`).toBeUndefined();
			expect(pieces.sit!.speed).toBeLessThan(tunes[tune]!.speed);
		});
	});
	test('rides that are the same length take turns, and hearing the real length late doesn\'t use one up', () => {
		let from = 0;
		const c = new Conductor(tunes[tune]!, sounds), heard = [40, 40, 25, 40, 40].map((long, i) => {
			const order: string[] = [];
			for (let at = from; at < from + long;) { const b = c.beat(scene({ where: 'ride', lands: from + (i === 1 && at < from + 1 ? 30 : long) }), at); if (/^[tb]\d$/.test(b.piece) && order.at(-1) !== b.piece) order.push(b.piece); at = b.until; }
			from += long + 5;
			c.beat(scene({ where: 'platform' }), from - 4);
			return order.join(' ');
		});
		expect(heard[1]).not.toBe(heard[0]);
		expect([heard[3], heard[4]]).toEqual([heard[0], heard[1]]);
		expect([...heard[1]!.split(' ')].sort()).toEqual([...heard[0]!.split(' ')].sort());
	});
	test('with no train to wait for it goes round as it is, and picks up the next one it hears of', () => {
		const beats = listen(tune, 130, (at) => scene({ where: 'platform', ...(at < 100 ? {} : { lands: 125 }) })), before = beats.filter((b) => b.at < 100);
		expect(new Set(before.map((b) => b.piece))).toEqual(new Set(['wait']));
		before.forEach((b, i) => { if (i) expect([b.bar, b.at - before[i - 1]!.at]).toEqual([Math.floor(i / bar) % pieces.wait!.bars, expect.closeTo(60 / pieces.wait!.speed, 5)]); });
		expect(Math.abs(beats.find((b) => b.piece === 'open')!.at - 125)).toBeLessThan(0.06);
	});
	test('a longer ride hears more of it', () => {
		const heard = (lands: number) => new Set(listen(tune, lands, scene({ where: 'ride', lands })).map((b) => b.piece)).size;
		expect(heard(58)).toBeGreaterThan(heard(30));
		expect(heard(30)).toBeGreaterThan(heard(18));
	});
	test('the last note of a phrase is as late as the train, and is always up there long enough to be heard before it falls', () => {
		for (const phrase of ['t1', 't2', 't3']) {
			const [lead, s] = Object.entries(pieces[phrase]!.rows).flatMap(([part, row]) => row.filter((n) => n.due !== undefined && part !== 'crackle').map((n) => [part, n] as const))[0]!;
			const at = ([0, 1, 2] as const).map((late) => {
				const beats = listen(tune, 45, scene({ where: 'ride', lands: 45, late })), first = beats.findIndex((b) => b.piece === phrase), step = (beats[first]!.until - beats[first]!.at) / beat;
				const note = beats.slice(first).flatMap((b) => b.notes).find((n) => n.part === lead && n.pitches[0] === s.what)!;
				if (note.slides.length) expect(note.slides[0]!.after, `${phrase} ${late}`).toBeGreaterThan(0.2);
				return Math.round((note.at - beats[first]!.at) / step);
			});
			expect(at.slice(0, 2)).toEqual([s.due, s.step]);
			expect(at[2]!).toBeGreaterThan(at[1]!);
		}
	});
	test('each train out on the line is a note, in its own place, and with none there are none', () => {
		const where = [{ at: 2.1, direction: 1 as const }, { at: 8.7, direction: 0 as const }], notes = (trains: Scene['trains']) => listen(tune, 40, scene({ level: 0, trains })).flatMap((b) => b.notes).filter((n) => n.part === 'trains');
		expect(notes([])).toEqual([]);
		const heard = notes(where), every = pieces.home!.trains * 12 * 60 / pieces.home!.speed / beat;
		expect(heard.length).toBeGreaterThan(5);
		const out = heard.filter((n) => n.side > 0).map((n) => n.at), back = heard.filter((n) => n.side < 0).map((n) => n.at);
		expect(out[1]! - out[0]!).toBeCloseTo(every, 5);
		expect(back[0]! - out[0]!).toBeCloseTo(every * 7 / 12, 5);
	});
	test('a worse fight brings more in on the next beat, and it leaves at the end of a phrase', () => {
		const beats = listen(tune, 40, (at) => scene({ where: 'nests', level: at > 6 && at < 16 ? 100 : 0 })), parts = (from: number, to: number) => new Set(beats.filter((b) => b.at >= from && b.at < to).flatMap((b) => b.notes.map((n) => n.part))).size;
		expect(parts(6, 10)).toBeGreaterThan(parts(0, 6) + 2);
		expect(parts(25, 40)).toBeLessThan(parts(6, 10) - 2);
		// The first phrase to start once it's calm again.
		const phrase = beats.find((b, i) => b.at >= 16 && b.bar % 2 === 0 && beats[i - 1]!.bar !== b.bar)!, loud = (b: Beat) => b.notes.some((n) => (pieces.nests!.from[n.part] ?? 0) > 60);
		expect(beats.some((b) => b.at > 10 && b.at < 16 && loud(b))).toBe(true);
		expect(beats.filter((b) => b.at >= phrase.at && loud(b))).toEqual([]);
		expect(phrase.at - 16).toBeLessThan(2 * bar * 60 / pieces.nests!.speed + 0.1);
	});
	test('going down plays three notes, and then something hums for as long as she takes', () => {
		const beats = listen(tune, 60, scene({ where: 'down' })), notes = beats.flatMap((b) => b.notes), said = notes.filter((n) => n.part === 'hook');
		expect(said.length).toBe(3);
		let until = 0;
		for (const n of notes) { expect(n.at - until, `${n.at}`).toBeLessThan(0.5); until = Math.max(until, n.at + n.lasts); }
		// It's a hum, and not a tune.
		const hum = beats.filter((b) => b.piece === 'hum').flatMap((b) => b.notes);
		expect([hum.length > 0, Math.max(...hum.map((n) => n.loud)) < said[0]!.loud / 1.5]).toEqual([true, true]);
	});
	test('on most rides nothing comes round twice', () => {
		// Real hops are mostly under 41 seconds.
		for (let lands = 18; lands < 41; lands += 1.3) {
			const beats = listen(tune, lands, scene({ where: 'ride', lands })), order = beats.filter((b, i) => b.bar === 0 && beats[i - 1]?.bar !== 0 && /^[tb]\d$/.test(b.piece)).map((b) => b.piece);
			expect(new Set(order).size, `${lands}: ${order}`).toBe(order.length);
		}
	});
	test('a phrase that does come round again has something new in it', () => {
		const heard = listen(tune, 60, scene({ where: 'ride', lands: 60, level: 50 })).filter((b) => b.piece === 't1'), parts = (from: Beat[]) => new Set(from.flatMap((b) => b.notes.map((n) => n.part))), half = heard.length / 2, first = parts(heard.slice(0, half)), again = parts(heard.slice(half));
		expect(first.size).toBeGreaterThan(0);
		expect([...again].filter((p) => !first.has(p))).toHaveLength(1);
	});
	test('while the doors are open, among the nests, and while she chooses on a quiet ride, it goes a minute without repeating itself', () => {
		for (const s of [scene({ where: 'ride', lands: 1 }), scene({ where: 'nests', level: 50 }), scene({ where: 'sit', level: 20 }), scene({ where: 'sit', level: 60 })]) {
			const beats = listen(tune, 130, s).filter((b) => ['held', 'nests', 'sit'].includes(b.piece)), said = beats.map((b) => b.notes.map((n) => `${n.part} ${n.pitches} ${n.loud.toFixed(2)}`).join()), every = Array.from({ length: said.length / 2 }, (_, i) => i + 1).find((n) => said.every((x, i) => i + n >= said.length || x === said[i + n]));
			expect(beats[every ?? 0] && every ? beats[every]!.at - beats[0]!.at : Infinity).toBeGreaterThan(60);
		}
	});
	test('the door chimes are left room', () => {
		const doors = listen(tune, 12, scene({ where: 'platform', lands: 8 })).filter((b) => b.piece === 'open')[0]!;
		expect(doors.notes.filter((n) => ['hook', 'stab', 'air', 'cable'].includes(n.part) && n.at < doors.at + 0.2)).toEqual([]);
	});
	test('the fourth note is waiting at home', () => {
		const beats = listen(tune, 40, (at) => scene({ where: at < 15 ? 'down' : 'home' })), home = beats.findIndex((b) => b.piece === 'back');
		expect(beats[home]!.notes.some((n) => n.loud > 0.3 && n.pitches[0]! % 12 === 4)).toBe(true);
		// She has only just tapped, so the PA tries again first.
		expect(beats.filter((b) => b.piece === 'down to home').flatMap((b) => b.notes).filter((n) => n.part === 'hook').length).toBe(3);
		expect(beats.slice(home).map((b) => b.piece)).toEqual([...Array(pieces.back!.bars * bar).fill('back'), ...Array(beats.length - home - pieces.back!.bars * bar).fill('home')]);
	});
	test('every note it plays was made ready first, at the length it needs', () => {
		const ready = new Map(needed(tunes[tune]!, sounds, Object.keys(pieces)).map((n) => [`${n.sound} ${n.pitches}`, n.lasts])), trains = Array.from({ length: 12 }, (_, at) => [{ at, direction: 0 as const }, { at, direction: 1 as const }]).flat();
		for (const where of ['home', 'platform', 'ride', 'sit', 'tunnel', 'nests', 'lit', 'down'] as const) for (const late of [0, 2] as const) for (const n of listen(tune, 90, scene({ where, level: 100, late, trains, lands: 55 })).flatMap((b) => b.notes)) {
			const { pitches, up } = from(sounds[n.sound], n.pitches);
			expect(ready.get(`${n.sound} ${pitches}`) ?? 0, `${where} ${n.sound} ${n.pitches}`).toBeGreaterThan(n.lasts * 0.98 * 2 ** (up / 12));
		}
	});
});

/** Every way it slows down in the game: where from, where to, and how it is when she gets there. */
const SLOWS: [name: string, from: Partial<Scene>, to: (at: number) => Partial<Scene>][] = [
	['onto a quiet train', { where: 'platform', lands: 6 }, (at) => ({ where: 'sit', every: 5, lands: at + 15 })],
	['a fight over, and the next ride quiet', { where: 'ride', lands: 6 }, (at) => ({ where: 'sit', every: 5, lands: at + 15 })],
	['a fight over, and the lights on', { where: 'ride', lands: 6 }, () => ({ where: 'lit' })],
	['pulling in at home', { where: 'ride', lands: 6, homeward: true }, () => ({ where: 'home' })],
	['the nests burned out, and the lights on', { where: 'nests', level: 45 }, (at) => ({ where: 'lit', lands: at + 90 })],
	['the nests burned out at home', { where: 'nests', level: 45 }, () => ({ where: 'home' })],
	['a train gone from home', { where: 'platform', lands: 6 }, () => ({ where: 'home' })],
	['into a tunnel', { where: 'lit' }, () => ({ where: 'tunnel' })],
	['into a tunnel from home', { where: 'home' }, () => ({ where: 'tunnel' })],
	['home from a quiet train', { where: 'sit' }, () => ({ where: 'home' })],
];
/** From one place to another at some moment, from just before it hears to well after. `change` is the first beat that has heard. */
function cross(tune: string, from: Partial<Scene>, to: (at: number) => Partial<Scene>, when: number, more = 20) {
	const beats = listen(tune, when + more, (at) => scene(at < when ? from : { level: 40, ...to(when) })), change = beats.findIndex((b) => b.at >= when), long = beats.map((b) => b.until - b.at);
	const start = beats.findIndex((b, i) => i >= change && !b.piece.includes('to '));
	return { beats, change, long, start };
}
const WHENS = Array.from({ length: 23 }, (_, i) => 12 + i * 0.37);

describe.each(TUNES)('%s, from one place to another', (tune) => {
	const { bar, pieces } = tunes[tune]!;

	test.each(SLOWS)('%s: it slows down a little at a time, and it\'s there within two seconds', (_, from, to) => {
		for (const when of WHENS) {
			const { beats, change, long, start } = cross(tune, from, to, when);
			for (let i = change; i < change + 12; i++) expect(Math.abs(long[i]! / long[i - 1]! - 1), `${when} beat ${i - change}`).toBeLessThan(0.095);
			expect(start, `${when}`).toBeGreaterThan(change);
			expect(beats[start]!.at - beats[change]!.at, `${when}`).toBeLessThan(1.6);
		}
	});
	test.each(SLOWS)('%s: the new tune starts on a strong beat of the old one, and it can be heard', (_, from, to) => {
		for (const when of WHENS) {
			const { beats, change, start } = cross(tune, from, to, when), first = beats[start]!, before = beats[change - 1]!;
			// How far the old tune would have got.
			const top = beats.findLastIndex((b, i) => i < change && b.piece === before.piece && b.bar !== beats[i - 1]?.bar);
			expect((start - top) % (bar / 2), `${when}`).toBe(0);
			expect(first.notes.some((n) => ['bass', 'low'].includes(n.part) && Math.abs(n.at - first.at) < 0.01), `${when}`).toBe(true);
		}
	});
	test.each(SLOWS)('%s: the drums stop, and somebody plays on until it\'s there', (_, from, to) => {
		let on = 0;
		for (const when of WHENS) {
			const { beats, change, start } = cross(tune, from, to, when), way = beats.slice(change, start), { rows, notes: { keeps } } = pieces[way[0]!.piece]!;
			for (const n of way.flatMap((b) => b.notes)) { expect(!!rows[n.part] || n.part === 'trains' || keeps!.includes(n.part), `${when} ${n.part}`).toBe(true); if (!rows[n.part]) on++; }
			expect(way.every((b) => b.notes.length > 0), `${when}`).toBe(true);
			expect([way[0]!.lets?.keeps, !!beats[start]!.lets?.chord?.length]).toEqual([keeps, true]);
		}
		expect(on).toBeGreaterThan(0);
	});
	test('a fight doesn\'t wait for any of that, even halfway through getting somewhere else', () => {
		for (const from of ['home', 'platform', 'ride', 'sit', 'lit', 'tunnel', 'down'] as const) for (const to of ['ride', 'nests', 'down'] as const) if (from !== to) for (const when of [12, 12.4, 13.1]) {
			const { beats, change } = cross(tune, { where: from }, () => ({ where: to, lands: when + 30 }), when);
			expect(beats[change]!.piece, `${from} ${to}`).toBe(to);
		}
		const beats = listen(tune, 20, (at) => scene({ where: at < 10 ? 'ride' : at < 10.5 ? 'home' : 'nests' })), heard = beats.findIndex((b) => b.at >= 10.5);
		expect([beats[heard - 1]!.piece, beats[heard]!.piece]).toEqual(['to home', 'nests']);
	});
	/** Who's playing, a bar at a time from some beat on. */
	const players = (beats: Beat[], from: number) => Array.from({ length: Math.floor((beats.length - from) / bar) }, (_, i) => new Set(beats.slice(from + i * bar, from + (i + 1) * bar).flatMap((b) => b.notes.map((n) => n.part)).filter((p) => p !== 'trains')));
	/** The most who come in at once who weren't there before, in any bar from there on. */
	const most = (beats: Beat[], from: number) => { const met = new Set(players(beats.slice(from - bar * 2, from), 0).flatMap((who) => [...who])); return Math.max(...players(beats, from).map((who) => { const more = [...who].filter((p) => !met.has(p)); for (const p of more) met.add(p); return more.length; })); };
	const cleared = (up: number, then: Partial<Scene>) => { const beats = listen(tune, up + 45, (at) => scene(at < up ? { where: 'lit', level: 0 } : { level: 100, ...then })); return { beats, up: beats.findIndex((b) => b.at >= up) }; };
	test('up out of somewhere she\'s cleared, the platform\'s tune comes in a player or two at a time and never stops or skips', () => {
		for (const when of WHENS) for (const soon of [undefined, 5, 9, 26, 55, 140]) {
			const { beats, up } = cleared(when, { where: 'lit', ...(soon && { lands: when + soon }) }), calm = new Set(beats.slice(0, up).flatMap((b) => b.notes.map((n) => n.part)));
			expect([calm.size < 6, ['joint', 'air', 'rail', 'stab'].some((p) => calm.has(p)), most(beats, up) <= 2], `${when} ${soon}`).toEqual([true, false, true]);
			if (soon && soon < 50) continue;
			const bars = beats.filter((b) => b.piece === 'lit').map((b) => b.bar), long = bars.join('').match(/(.)\1*/g)!.slice(0, -1).map((x) => x.length);
			expect(long.every((n) => n % bar === 0), `${when} ${soon} ${long}`).toBe(true);
			if (!soon) expect([...new Set(beats.slice(up).flatMap((b) => b.notes.map((n) => n.part)))].sort()).toEqual(Object.keys(pieces.lit!.rows).sort());
		}
	});
	test('she can go down and come up again, and they start over', () => {
		const beats = listen(tune, 100, (at) => scene({ where: 'lit', level: at < 40 || at >= 60 ? 100 : 0 })), at = (t: number) => beats.findIndex((b) => b.at >= t);
		expect(players(beats.slice(0, at(40)), at(36))[0]!.size).toBeGreaterThan(6);
		expect(players(beats, at(52))[0]!.size).toBeLessThan(4);
		expect(most(beats, at(60))).toBeLessThan(3);
	});
	test('it\'s the same from a tunnel, or home, and when growth wakes on the way out the fight builds up', () => {
		for (const [from, to] of [['tunnel', 'lit'], ['home', 'platform'], ['lit', 'nests'], ['lit', 'home']] as [Scene['where'], Scene['where']][]) for (const when of WHENS) {
			const beats = listen(tune, when + 30, (at) => scene(at < when ? { where: from, level: 0 } : { where: to, level: 54, ...(to === 'platform' && { lands: when + 17 }) })), change = beats.findIndex((b) => b.at >= when), start = beats.findIndex((b, i) => i >= change && !b.piece.includes('to ')), who = players(beats, start);
			// Whoever starts a tune isn't who was in the last one, so it's how many there are that matters.
			expect(who[0]!.size, `${from} ${to} ${when}`).toBeLessThan(6);
			for (let i = 1; i < who.length; i++) expect([...who[i]!].filter((p) => !who.slice(0, i).some((w) => w.has(p))).length, `${from} ${to} ${when} bar ${i}`).toBeLessThan(3);
			if (to === 'nests') expect(who.slice(0, 6).at(-1)!.size).toBeGreaterThan(who[0]!.size + 1);
		}
	});
	test('straight off a train nobody waits', () => {
		const beats = listen(tune, 30, (at) => scene(at < 12 ? { where: 'ride', level: 40, lands: 12 } : { where: 'lit', level: 100 })), start = beats.findIndex((b) => b.piece === 'lit');
		expect(players(beats, start)[0]!.size).toBe(Object.keys(pieces.lit!.rows).length - 1);
	});
	test('the doors still open on a downbeat, however soon the train comes after the lights', () => {
		for (let soon = 1; soon < 40; soon += 0.83) {
			const { beats, change } = cross(tune, { where: 'nests' }, (at) => ({ where: 'lit', lands: at + soon }), 12, 45), doors = beats.find((b) => b.piece === 'open')!;
			expect([Math.abs(doors.at - 12 - soon) < 0.06, doors.bar], `${soon}`).toEqual([true, 0]);
			// With a train about to pull in there's no time for anything else.
			if (soon < 4) expect(beats[change]!.piece, `${soon}`).not.toContain('to ');
		}
	});
	test('the last word still lands at each station after the band has slowed down for it', () => {
		for (const when of WHENS) for (const n of [1, 2, 3, 6]) {
			const every = n === 1 ? 10 : 5, { beats } = cross(tune, { where: 'platform', lands: 6 }, (at) => ({ where: 'sit', every, lands: at + every * n }), when, every * n + 3);
			for (let i = 1; i <= n; i++) expect(beats.some((b) => Math.abs(b.at - when - i * every) < 0.02 && b.notes.some((note) => note.part === 'clean')), `${when} ${n} ${i}`).toBe(true);
		}
	});
	test('however soon she taps, or late, the way back up starts at once and ends on the last note at home', () => {
		for (const taps of [0, 0.3, 1.1, 2.5, 4, 9, 33.3]) {
			const c = new Conductor(tunes[tune]!, sounds), down = scene({ where: 'down' }), home = scene({}), beats: Beat[] = [];
			let at = 0;
			c.go(down, 0);
			while (at < taps) at = c.beat(down, at).until;
			expect([c.now(down, at), c.now(home, at)]).toEqual([false, true]);
			const from = at;
			for (let i = 0; i < 6; i++) { const b = c.beat(home, at); beats.push(b); at = b.until; }
			const land = beats.findIndex((b) => b.piece === 'back'), run = beats.slice(0, land).flatMap((b) => b.notes).filter((n) => n.runs);
			expect([land > 0, beats[land - 1]!.until - from < 1.6, beats[0]!.notes.some((n) => n.at === from)], `${taps}`).toEqual([true, true, true]);
			// It ran down when the power went, so it runs up, and it's all in tune when it gets there.
			expect(run.length).toBeGreaterThan(3);
			for (const n of run) expect([n.runs!.by < 0, n.runs!.till], `${taps}`).toEqual([true, expect.closeTo(beats[land - 1]!.until, 5)]);
			expect(Math.min(...run.map((n) => n.runs!.by))).toBeLessThan(-10);
		}
		// Only she can hurry it. Everything else keeps to the beat.
		for (const from of ['ride', 'platform', 'lit', 'sit', 'nests'] as const) { const c = new Conductor(tunes[tune]!, sounds); c.beat(scene({ where: from }), 0); expect(c.now(scene({}), 1), from).toBe(false); }
	});
	test('a tune that doesn\'t say how to get somewhere goes straight there', () => {
		const plain = structuredClone(tunes[tune]!);
		for (const p of Object.keys(plain.pieces)) if (p.includes('to ') || p === 'hum') delete plain.pieces[p];
		expect(checkMusic({ plain }, sounds)).toEqual([]);
		const c = new Conductor(plain, sounds);
		let at = 0;
		while (at < 5) at = c.beat(scene({ where: 'ride' }), at).until;
		expect([c.beat(scene({}), at).piece, c.beat(scene({ where: 'down' }), at + 1).piece, c.beat(scene({}), at + 2).piece]).toEqual(['home', 'down', 'back']);
	});
	test('every note on the way was made ready with the place it leads to, or the one it leaves, for as long as it\'s heard', () => {
		const long = new Map(needed(tunes[tune]!, sounds, Object.keys(pieces)).map((n) => [`${n.sound} ${n.pitches}`, n.lasts])), trains = Array.from({ length: 12 }, (_, at) => [{ at, direction: 0 as const }, { at, direction: 1 as const }]).flat();
		for (const [name, was, to] of [...SLOWS, ['down', { where: 'down' }, () => ({ where: 'home' })] as (typeof SLOWS)[number]]) {
			const made = new Set([was.where!, to(0).where!].flatMap((w) => needed(tunes[tune]!, sounds, piecesFor(tunes[tune]!, w)).map((n) => `${n.sound} ${n.pitches}`)));
			for (const when of WHENS) {
				const { beats, change, start } = cross(tune, { ...was, trains, level: 100 }, (at) => ({ ...to(at), trains, level: 100 }), when), there = beats[start]!.at + 0.4;
				for (const n of beats.slice(change, start).flatMap((b) => b.notes)) {
					const { pitches, up } = from(sounds[n.sound], n.pitches), key = `${n.sound} ${pitches}`;
					expect(made.has(key), `${name} ${key}`).toBe(true);
					expect(long.get(key)! / 2 ** (up / 12), `${name} ${key}`).toBeGreaterThan(Math.min(n.lasts, there - n.at) * 0.98);
				}
			}
		}
	});
});

describe('letting go of a note', () => {
	/** A bar of one tune and then another, on a phone that writes it all down. */
	const STUDY = 'bar 4\nbeat 4\nspeed 120\n[band]\nbass cellar 50\nchoir glow 50\nair glow 50\n[chords]\nC C4 E4 G4\nF F4 A4 C5\n';
	const row = (cells: string) => [...cells.split(' '), ...Array(16).fill('-')].slice(0, 16).join(' '), piece = (name: string, about: string, rows: Record<string, string>) => `[${name}]\n${about}\n${Object.entries(rows).map(([p, r]) => `${p} | ${row(r)} |`).join('\n')}\n`;
	async function hear(tuneText: string, from: Partial<Scene>, to: Partial<Scene>, when = 1, breath = 9): Promise<{ phone: Phone; there: number }> {
		const phone = new Phone(), tune = readTune(STUDY + tuneText);
		await phone.resume();
		let now = 0, there = Infinity;
		Object.defineProperty(phone, 'currentTime', { get: () => now });
		// An instrument can run out of breath.
		const music = new Music(phone as unknown as AudioContext, sounds, async (_, __, rate, seconds) => new Float32Array(Math.ceil(rate * Math.min(seconds, breath))).fill(0.5), phone.destination as unknown as AudioNode);
		await music.prepare(tune, Object.keys(tune.pieces));
		music.tell(scene(from)); music.play(tune);
		for (; now < 8; now += 0.05) { music.tell(scene(now < when ? from : to)); music.step(); there = Math.min(there, ...music.beats.filter((b) => b.piece === to.where).map((b) => b.at)); }
		return { phone, there };
	}
	test('one that\'s wrong for the new chord goes at once, and one that belongs is let go gently', async () => {
		// The B is a step below the C it's changing to, and the E is in the chord.
		const { phone, there } = await hear(`${piece('nests', 'speed 60\n', { choir: 'B4', air: 'E4' })}${piece('home', 'speed 50\n', { chords: 'C', bass: 'C2' })}${piece('to home', 'takes 2\nkeeps choir air', { bass: '. . . . . . . . C2' })}`, { where: 'nests' }, { where: 'home' }, 0.5);
		const [wrong, right] = phone.notes.slice(0, 2).map((n) => n.ends - there);
		expect([wrong! > 0, wrong! < 0.3, right! > 0.8, right! < 1.1], `${wrong} ${right}`).toEqual([true, true, true, true]);
	});
	test('one that slides down is faded out before it\'s cut off', async () => {
		const { phone } = await hear(piece('home', '', { choir: 'A4 - - - ~D4' }), {}, { where: 'home' }, 1, 2);
		for (const n of phone.notes.filter((n) => n.ends < 8)) expect(n.fades.some((f) => f.at + 4 * f.over <= n.ends + 1e-6), `${n.at}`).toBe(true);
	});
	test('on the way somewhere slow, notes are made long enough for how slow it gets', () => {
		const tune = readTune(STUDY + piece('home', 'speed 50\n', { bass: 'C2 -' }) + piece('to home', '', { bass: 'D2' })), long = needed(tune, sounds, ['to home'])[0]!;
		expect(long.lasts).toBeGreaterThan(4 * 60 / 50);
	});
});

describe('singing', () => {
	const SONG = 'beat 4\nbar 1\nspeed 60\nsings women+altos men\n[band]\nwomen women 60\nmen men 60\n', song = (rows: string) => readTune(`${SONG}[nests]\n${rows}`);
	const ONE = { singers: 1, throat: 1, vibrato: 0, pressed: 0.6, loose: 0, front: 0, crisp: 1, seed: 1 }, RATE = 24000;
	const say = (says: string, loud = 1) => ({ sung: [{ at: 0, pitches: [45], says, loud }], lasts: 1 });
	/** How strong a sound is between two pitches, over a stretch of time. */
	const strength = (x: Float32Array, above: number, below: number, from: number, to: number) => {
		let all = 0;
		for (let f = Math.ceil(above / 110) * 110; f <= below; f += 110) { let a = 0, b = 0; for (let i = Math.round(from * RATE); i < to * RATE; i++) { a += x[i]! * Math.cos(2 * Math.PI * f * i / RATE); b += x[i]! * Math.sin(2 * Math.PI * f * i / RATE); } all += Math.hypot(a, b); }
		return all;
	};
	test('two rows can share a breath, and a held word goes on to the next note', () => {
		const { rows } = song('women | A4 - C5 - | . B4! - . |\naltos | E4 - - - | . . . . |\nmen | a3 - - . | . . . . |\nwords | mox - - - | . ve - . |').pieces.nests!;
		expect(rows.women!.map((s) => [s.step, s.lasts, s.sings])).toEqual([
			[0, 4, [{ step: 0, pitches: [69, 64], says: 'mox', loud: 1 }, { step: 2, pitches: [72, 64], says: null, loud: 1 }]],
			[5, 2, [{ step: 0, pitches: [71], says: 've', loud: 1.3 }]]
		]);
		expect([rows.men![0]!.sings![0]!.loud, rows.altos, rows.words]).toEqual([0.6, undefined, undefined]);
	});
	test('a word with no note, a note with no word and a sound nobody can sing are all said', () => {
		expect(() => song('women | A4 - . . |\nwords | mox - ve . |')).toThrow('there\'s no note for "ve"');
		expect(() => song('women | A4 - . . |')).toThrow('there\'s no word to start on at step 1');
		expect(() => spell('qui')).toThrow('Nobody can sing the "q" in "qui"');
		expect(spell('klau')).toEqual({ before: ['k', 'l'], vowels: ['a', 'u'], after: [] });
	});
	test('the vowels ring where a person\'s do', () => {
		const at = Object.fromEntries([...'aeiou'].map((v) => { const x = sing(say(v), ONE, RATE), s = (a: number, b: number) => strength(x, a, b, LEAD + 0.2, LEAD + 0.8); return [v, { low: s(200, 420), middle: s(870, 1220), high: s(1700, 2500) }]; }));
		for (const v of 'ei') expect(at[v]!.high, v).toBeGreaterThan(at[v]!.middle);
		for (const v of 'aou') expect(at[v]!.middle, v).toBeGreaterThan(at[v]!.high * 2);
		expect(at.a!.middle).toBeGreaterThan(at.a!.low);
		for (const v of 'iu') expect(at[v]!.low, v).toBeGreaterThan(at[v]!.middle);
	});
	test('the consonant comes before the beat and the vowel lands on it', () => {
		for (const says of ['sa', 'ta', 'pa', 'sha', 'kla']) {
			const x = sing(say(says), ONE, RATE), voice = (from: number) => strength(x, 100, 1300, LEAD + from, LEAD + from + 0.04), full = voice(0.2);
			expect([says, voice(-0.1) < full * 0.35, voice(0.02) > full * 0.5]).toEqual([says, true, true]);
		}
	});
	test('no vowel\'s lost on a long note, and short ones are left as they come', () => {
		const line = (long: number) => ({ sung: ['ya', 'dun', 'ya', 'dun'].map((says, i) => ({ at: i * long, pitches: [i % 2 ? 76 : 74], says, loud: 1 })), lasts: 4 * long });
		const spread = (long: number) => { const x = sing(line(long), { ...ONE, throat: 1.13 }, RATE), all = [0, 1, 2, 3].map((i) => { let sum = 0; for (let k = Math.round((LEAD + (i + 0.1) * long) * RATE); k < (LEAD + (i + 0.8) * long) * RATE; k++) sum += x[k]! ** 2; return 10 * Math.log10(sum); }); return Math.max(...all) - Math.min(...all); };
		expect(spread(0.7)).toBeGreaterThan(6);
		expect(spread(2)).toBeLessThan(spread(0.7) / 4);
	});
	test('a line that\'s sung softly stays soft', () => {
		const loud = (l: number) => Math.sqrt(make(sounds.men!, [], RATE, Infinity, say('a', l)).reduce((sum, v) => sum + v * v, 0));
		expect(loud(0.6) / loud(1)).toBeGreaterThan(0.5); expect(loud(0.6) / loud(1)).toBeLessThan(0.7);
	});
	test('the same line in two places is made once, and played a little early so that it lands on time', async () => {
		const line = 'women | A4 - E4 - | . . . . |\nwords | mo - ve - | . . . . |\n\n', tune = song(line + line), phone = new Phone(), asked: unknown[] = [];
		await phone.resume();
		let now = 0;
		Object.defineProperty(phone, 'currentTime', { get: () => now });
		const music = new Music(phone as unknown as AudioContext, sounds, (_, __, rate, seconds, said) => { asked.push(said); return new Float32Array(Math.ceil(rate * seconds)).fill(0.5); }, phone.destination as unknown as AudioNode);
		await music.prepare(tune);
		expect(asked).toEqual([lineOf(tune.pieces.nests!.rows.women![0]!, 0.25)]);
		music.tell(scene({ where: 'nests' })); music.play(tune);
		for (; now < 8; now += 0.05) music.step();
		expect(music.count.missed).toBe(0);
		expect(phone.notes.slice(1, 4).map((n) => n.at + LEAD)).toEqual([2, 4, 6].map((t) => expect.closeTo(t, 5)));
	});
});

describe.each(Object.keys(bosses))('%s, for a boss', (id) => {
	const own = bosses[id]!, main = Object.values(tunes)[0]!, tune = joined(main, own), { bar, pieces } = tune, its = Object.entries(fightContent.enemies).filter(([, e]) => e.tune === id);
	const stages = Math.max(...its.map(([, { behavior }]) => (behavior.do === 'boss' ? behavior.stages.length : 0))), beat = 60 / own.speed, last = `stage ${stages}`;
	/** A fight with this long in each stage, up to when it's dead. */
	const fight = (each: number, until = each * stages) => hear(until, (t) => at(Math.min(stages, 1 + Math.floor(t / each))));
	/** What it plays in a stage goes in the piece for that stage, or the last one before it. */
	const goes = (stage: number) => { while (!own.pieces[`stage ${stage}`]) stage--; return `stage ${stage}`; };
	/** Plays until a time, as `listen` does, with what's going on by then. */
	const hear = (until: number, now: (at: number) => Partial<Scene>, kind = its[0]![0], from: Tune = tune) => {
		const c = new Conductor(from, sounds), beats: (Beat & { at: number })[] = [];
		for (let at = 0; at < until;) { const { boss, ...rest } = now(at), b = c.beat(scene({ ...rest, ...(boss && { where: 'boss', boss: { ...boss, kind } }) }), at); beats.push({ ...b, at }); at = b.until; }
		return beats;
	};
	const asleep = { boss: { kind: '', stage: 0 } }, at = (stage: number, dead = false) => ({ level: 100, boss: { kind: '', stage, dead } }), order = (beats: Beat[]) => beats.map((b) => b.piece).filter((p, i, all) => p !== all[i - 1]);

	test('there\'s nothing wrong with it', () => expect(checkBosses(main, bosses, sounds)).toEqual([]));
	test('something plays it, and it knows what to do in every stage there is', () => {
		expect(its.length).toBeGreaterThan(0);
		for (const [kind, { behavior }] of its) for (let n = 1; behavior.do === 'boss' && n <= behavior.stages.length; n++) { const { climbs } = own.pieces[goes(n)]!; expect(Object.keys(climbs), `${kind} ${n}`).toContain(`${n}`); }
	});
	test('what\'s missing, or not the same band, is said', () => {
		const broken = structuredClone(own);
		delete broken.pieces.won;
		broken.pieces.nests = main.pieces.nests!;
		broken.band.bass!.side = 90;
		broken.chords.Am = [60];
		const said = checkBosses(main, { [id]: broken }, sounds).join('\n');
		for (const text of ['it needs a piece called [won]', '[nests] is in the band\'s own tune', 'bass is somewhere else', 'the chord Am is another one']) expect(said).toContain(text);
		const climbs = structuredClone(own), one = climbs.pieces['stage 1']!;
		one.notes.phrase = [7, 5]; one.notes.waits = ['nobody']; one.from.stab = 99; climbs.pieces['stage 1 rise']!.notes.every = [0.5]; one.climbs[2]!.from = 0;
		climbs.pieces[`${last} starts`]!.notes.after = ['soon'];
		climbs.pieces['won hit'] = one;
		const wrong = checkBosses(main, { [id]: climbs }, sounds).join('\n');
		for (const text of ['needs a phrase that goes evenly', 'has nobody playing', 'stab is from 99', 'has to climb from one stage to the next', 'that isn\'t a number', '[stage 1 rise] is every 0.5 phrases', '[won hit] goes on top of [won]']) expect(wrong).toContain(text);
	});
	test('it changes nothing in the band\'s own tune', () => {
		for (const [name, piece] of Object.entries(main.pieces)) expect(tune.pieces[name]).toBe(piece);
		for (const [part, player] of Object.entries(main.band)) expect(tune.band[part]).toBe(player);
	});
	test('there\'s little more than its heart while it sleeps, and the first stage starts right when it\'s up', () => {
		for (const stirs of [6, 9.3, 14.71, 21]) for (const takes of [5.714, 3, 1.4]) {
			const up = stirs + takes, beats = hear(up + 12, (t) => (t < stirs ? asleep : t < up ? { ...asleep, lands: up } : at(1))), first = beats.find((b) => b.piece === 'stage 1 starts')!, quiet = beats.filter((b) => b.at < stirs);
			expect(first.at, `${stirs} ${takes}`).toBeCloseTo(up, 5);
			expect(order(beats).slice(-3)).toEqual(['wakes', 'stage 1 starts', 'stage 1'].slice(0, 3));
			expect(quiet.every((b) => b.piece.startsWith('asleep'))).toBe(true);
			expect(quiet.flatMap((b) => b.notes).length / quiet.at(-1)!.until).toBeLessThan(2.5);
			for (const b of beats.filter((x) => x.piece === 'wakes')) expect(b.until - b.at).toBeLessThan(0.8);
		}
	});
	/** It stirs in the middle of a beat, and it's up this much later. */
	const wakes = 5.714, waking = (stirs: number, end = 1) => {
		const c = new Conductor(tune, sounds), beats: (Beat & { at: number })[] = [], kind = its[0]![0], at = (t: number) => scene({ where: 'boss', level: t < stirs + wakes ? 22 : 100, boss: { kind, stage: t < stirs + wakes ? 0 : 1 }, ...(t >= stirs && t < stirs + wakes && { lands: stirs + wakes }) });
		// As it goes in the game: it looks every sixtieth of a second, and doesn't wait for the next beat if there's no need.
		let next = 0;
		for (let t = 0; t < stirs + wakes + end; t += 1 / 60) if (t >= next || c.now(at(t), t)) { const b = c.beat(at(t), t >= next ? next : t); beats.push({ ...b, at: t >= next ? next : t }); next = b.until; }
		return { up: stirs + wakes, all: beats.filter((b) => b.piece === 'wakes'), after: beats.find((b) => b.piece === 'stage 1 starts')! };
	};
	test('it builds from the moment it stirs, whenever that is, with no gap until half a beat before it\'s up', () => {
		for (const stirs of [6, 7.13, 9.3, 14.71, 21.04]) {
			const { up, all, after } = waking(stirs), long = 60 / own.speed, notes = all.flatMap((b) => b.notes), starts = [...new Set(notes.map((n) => n.at))].sort((a, b) => a - b), bars = [0, 1, 2].map((n) => all.slice(n * bar, (n + 1) * bar).flatMap((b) => b.notes));
			expect([all.length, after.at], `${stirs}`).toEqual([3 * bar, expect.closeTo(up, 5)]);
			expect(starts[0]! - stirs).toBeLessThan(0.03);
			for (const [i, t] of starts.entries()) if (i) expect(t - starts[i - 1]!, `${stirs} ${t - stirs}`).toBeLessThan(long + 0.01);
			// Only the first beat can be any longer or shorter, so what's on screen can count the same ones.
			for (const [i, b] of all.entries()) if (i) expect(up - b.at).toBeCloseTo((3 * bar - i) * long, 2);
			const last = Math.max(...notes.map((n) => (struck(sounds[n.sound]!) ? n.at : n.at + n.lasts)));
			expect(up - last, `${stirs}`).toBeGreaterThan(0);
			expect(up - last, `${stirs}`).toBeLessThan(long / 2 + 0.01);
			// Louder with each bar, and higher.
			const loud = bars.map((all) => all.reduce((sum, n) => sum + n.loud, 0)), bass = bars.map((all) => { const p = all.filter((n) => n.part === 'bass').flatMap((n) => n.pitches); return p.reduce((a, b) => a + b, 0) / p.length; });
			for (const each of [loud, bass]) expect(each, `${stirs}`).toEqual([...each].sort((a, b) => a - b));
			expect(loud[2]).toBeGreaterThan(loud[0]! * 2);
		}
	});
	test('it starts on the bass line and the beat that the fight goes on with', () => {
		const line = (name: string) => own.pieces[name]!.rows.bass!.filter((s) => s.step < bar * tune.beat).map((s) => [s.step, s.lasts, s.what]);
		expect(line('wakes')).toEqual(line('stage 1'));
	});
	test('if the game stands still halfway, nobody plays the same beat twice, and it goes on from there', () => {
		const c = new Conductor(tune, sounds), kind = its[0]![0], beats: (Beat & { left: number })[] = [], stops = [2.9, 6.4] as const;
		// `left` stands still between those two.
		for (let at = 0; at < 11;) { const left = wakes - (at < stops[0] ? at : at < stops[1] ? stops[0] : at - (stops[1] - stops[0])), b = c.beat(scene({ where: 'boss', boss: { kind, stage: left > 0.1 ? 0 : 1 }, ...(left > 0.1 && { lands: at + left }) }), at); beats.push({ ...b, left }); at = b.until; }
		const still = beats.filter((b, i) => i && b.piece === 'wakes' && b.left === beats[i - 1]!.left);
		expect(still.length).toBeGreaterThan(3);
		expect(still.slice(1).flatMap((b) => b.notes)).toEqual([]);
		const played = beats.filter((b) => b.piece === 'wakes' && b.notes.length);
		expect(played.length).toBeGreaterThan(3 * bar - 3);
		expect(played.length).toBeLessThanOrEqual(3 * bar);
		expect(order(beats)).toEqual(['wakes', 'stage 1 starts']);
	});
	test('its heart is always there to hear while it sleeps, once a bar, and there\'s more of it closer up', () => {
		const heard = (level: number) => hear(40, () => ({ ...asleep, level })).filter((b) => b.at > 8), parts = (level: number) => new Set(heard(level).flatMap((b) => b.notes.map((n) => n.part)));
		for (const level of [0, 22, 40]) { const beats = heard(level).flatMap((b) => b.notes).filter((n) => n.part === 'boom').map((n) => n.at); for (const [i, t] of beats.entries()) if (i) expect(t - beats[i - 1]!, `${level}`).toBeCloseTo(bar * 60 / pieces.asleep!.speed, 2); expect(beats.length).toBeGreaterThan(10); }
		expect(parts(40).size).toBeGreaterThan(parts(22).size);
	});
	test('nobody sings until it\'s up, however she gets to it, and then it\'s everybody', () => {
		const voices = (b: Beat) => b.notes.filter((n) => n.line || sounds[n.sound]!.is === 'voices');
		for (const [name, { rows, notes: { keeps = [] } }] of Object.entries(own.pieces)) if (/^asleep|^wakes|to boss$/.test(name)) for (const part of [...Object.keys(rows), ...keeps.map(String)]) {
			expect([sounds[tune.band[part]!.sound]!.is, (rows[part] ?? []).some((x) => x.sings)], `${name} ${part}`).not.toEqual(['voices', expect.anything()]);
			// It's the same with the platform's, once somebody's mended it.
			expect(sounds[tune.band[part]!.sound]!.clear, `${name} ${part}`).toBeUndefined();
		}
		for (const [kind] of its) for (const from of ['nests', 'home', 'lit', 'platform', 'ride'] as const) for (const stirs of [8, 9.1, 19.7, 43]) for (const level of [22, 54]) {
			const up = stirs + wakes, beats = hear(up + 8, (t) => (t < 8 ? { where: from, level, lands: 30 } : t < stirs ? { ...asleep, level } : t < up ? { ...asleep, level, lands: up } : at(1)), kind), first = beats.findIndex((b) => voices(b).length);
			expect([beats[first]!.at, beats[first]!.piece], `${kind} ${from} ${stirs}`).toEqual([expect.closeTo(up, 5), 'stage 1 starts']);
			expect(new Set(voices(beats[first]!).map((n) => n.part)).size).toBeGreaterThan(1);
		}
	});
	test('it doesn\'t wait for a beat to wake', () => {
		const c = new Conductor(tune, sounds), kind = its[0]![0], sleeps = scene({ where: 'boss', boss: { kind, stage: 0 } });
		c.beat(sleeps, 0);
		expect([c.now(sleeps, 0.5), c.now({ ...sleeps, lands: 3 }, 0.5), c.now({ ...sleeps, boss: { kind, stage: 1 } }, 0.5)]).toEqual([false, true, true]);
		c.beat({ ...sleeps, lands: 3 }, 0.5);
		expect(c.now({ ...sleeps, lands: 3 }, 1)).toBe(false);
	});
	test('it\'s one long piece, however long she takes, and the only stop is before the last stage', () => {
		for (const each of [10, 23.7, 40, 80]) {
			const beats = fight(each), stop = beats.filter((b) => b.piece === `${last} starts`), after = stop[0]!.at - each * (stages - 1);
			expect(order(beats), `${each}`).toEqual(['stage 1 starts', 'stage 1', `${last} starts`, last]);
			// It's at the end of a line, so it never cuts anybody off.
			expect(after).toBeGreaterThanOrEqual(0);
			expect(after).toBeLessThan(4 * bar * beat + 0.01);
			expect((stop[0]!.at - beats.find((b) => b.piece === 'stage 1')!.at) / (4 * bar * beat) % 1).toSatisfy((x: number) => Math.min(x, 1 - x) < 0.01);
			expect(stop.length).toBe(pieces[`${last} starts`]!.bars * bar);
		}
	});
	const fills = ['rise', 'hit'].flatMap((x) => Object.keys(own.pieces[`stage 1 ${x}`]?.rows ?? {}));
	test('whoever comes in stays in, and it only ever gets bigger', () => {
		for (const each of [10, 40, 80]) for (const name of ['stage 1', last]) {
			const long = Number(own.pieces[name]!.notes.phrase![0]) * bar, beats = fight(each).filter((b) => b.piece === name);
			let before = new Set<string>(), room = 0, loud = 0;
			for (let i = 0; i + long <= beats.length; i += long) {
				const now = beats.slice(i, i + long), notes = now.flatMap((b) => b.notes).filter((n) => name === last || !fills.includes(n.part)), who = new Set(notes.map((n) => n.part)), low = Math.max(...notes.filter((n) => n.part === 'bass').map((n) => n.loud));
				for (const part of before) if (own.pieces[name]!.rows[part]!.some((s) => s.step >= i % (own.pieces[name]!.bars * bar) * own.beat && s.step < (i % (own.pieces[name]!.bars * bar) + long) * own.beat)) expect([...who], `${name} ${each} beat ${i}`).toContain(part);
				expect([low >= loud, now[0]!.room >= room, now.every((b) => b.room === now[0]!.room || b.room > now[0]!.room)]).toEqual([true, true, true]);
				before = who; loud = low; room = now[0]!.room;
			}
		}
	});
	test('when it changes stage there\'s a hit and one more of them at once, and everybody else waits for the end of a phrase', () => {
		for (const t of [15, 27.3, 44.1]) {
			const { from: joins, notes, climbs } = own.pieces['stage 1']!, half = climbs[2]!.from - Number(notes.phrase![1]) / 2, beats = hear(t + 25, (now) => at(now < t ? 1 : 2)), i = beats.findIndex((b) => b.at >= t), begins = beats.findIndex((b) => b.piece === 'stage 1'), phrase = Number(notes.phrase![0]) * bar, turn = begins + Math.ceil((i - begins) / phrase) * phrase, who = (some: Beat[]) => new Set(some.flatMap((b) => b.notes.map((n) => n.part)));
			expect(beats[i]!.at - t).toBeLessThan(beat);
			expect(beats[i]!.notes.map((n) => n.part)).toEqual(expect.arrayContaining(Object.keys(own.pieces['stage 1 hit']!.rows)));
			const soon = Object.keys(joins).filter((p) => joins[p]! > climbs[1]!.to && joins[p]! <= half), later = Object.keys(joins).filter((p) => joins[p]! > half && joins[p]! <= climbs[2]!.from);
			expect([soon.length > 0, later.length > 0]).toEqual([true, true]);
			for (const part of soon) { expect(who(beats.slice(begins, i))).not.toContain(part); expect(who(beats.slice(i, i + bar))).toContain(part); }
			for (const part of later) { expect(who(beats.slice(begins, turn)), `${part} ${t}`).not.toContain(part); expect(who(beats.slice(turn, turn + phrase)), `${part} ${t}`).toContain(part); }
			// Somebody rolls into it.
			expect(who(beats.slice(turn - bar, turn))).toContain(Object.keys(own.pieces['stage 1 rise']!.rows)[0]);
		}
	});
	test('somebody\'s always singing from when it\'s up until it\'s dead, but for the one stop', () => {
		for (const each of [10, 40]) {
			const sung = fight(each).flatMap((b) => b.notes).filter((n) => n.line).map((n) => [n.at, n.at + n.lasts] as const).sort((a, b) => a[0] - b[0]);
			let until = 0, gaps = 0;
			for (const [a, b] of sung) { if (a - until > 2.5 * beat) gaps++; until = Math.max(until, b); }
			expect(gaps).toBe(1);
		}
	});
	test('it holds back while she chooses something, and picks up on a half bar when she has', () => {
		const half = bar / 2 * beat;
		for (const n of [2, 3]) for (const chosen of [24, 31.7, 44.4]) {
			const beats = hear(80, (t) => { const { boss, level } = at(t < 20 ? n - 1 : n); return { level, boss: { ...boss, waits: t >= 20 && t < chosen } }; }), name = goes(n), { notes: { waits }, rows } = own.pieces[name]!, i = beats.findIndex((b) => b.at >= chosen);
			if (pieces[`${name} waits`]) {
				const starts = beats.filter((b) => b.piece === `${name} starts`), over = starts.at(-1)!.until, on = beats.find((b) => b.piece === name)!;
				expect(order(beats).slice(-(over < chosen ? 3 : 2)), `${n} ${chosen}`).toEqual([`${name} starts`, ...(over < chosen ? [`${name} waits`] : []), name]);
				expect(on.at - Math.max(over, chosen), `${n} ${chosen}`).toBeLessThan(half + 0.01);
				expect((on.at - over) / half % 1, `${n} ${chosen}`).toSatisfy((x: number) => Math.min(x, 1 - x) < 0.02);
			} else {
				const few = beats.filter((b) => b.at > 20 + half && b.at < chosen).flatMap((b) => b.notes.map((x) => x.part)).filter((p) => !fills.includes(p)), then = beats.slice(i, i + bar * 2).flatMap((b) => b.notes);
				expect(order(beats)).toEqual(['stage 1 starts', 'stage 1']);
				expect([...new Set(few)].filter((p) => !waits!.includes(p) && rows[p]), `${chosen}`).toEqual([]);
				expect(few).toContain('bass');
				const back = then.filter((x) => !waits!.includes(x.part) && !fills.includes(x.part));
				expect(back.length).toBeGreaterThan(5);
				expect(back[0]!.at - chosen).toBeLessThan(half + beat);
			}
		}
	});
	test('what it\'s up to is heard to the end once it\'s dead, wherever she is by then, but nothing holds up another fight', () => {
		const long = pieces.won!.bars * bar * 60 / pieces.won!.speed;
		for (const then of ['lit', 'home'] as const) {
			const beats = hear(60, (t) => (t < 20 ? at(3) : t < 23 ? at(3, true) : { where: then })), won = beats.filter((b) => b.piece === 'won'), after = beats.filter((b) => b.at >= won.at(-1)!.until);
			expect([won.length, won.at(-1)!.until - won[0]!.at]).toEqual([pieces.won!.bars * bar, expect.closeTo(long, 1)]);
			expect(order(after)).toEqual([`to ${then}`, then]);
			// After an ending they start again with hardly anyone.
			const first = after.filter((b) => b.piece === then).slice(0, bar);
			expect(new Set(first.flatMap((b) => b.notes.map((n) => n.part))).size).toBeLessThan(4);
		}
		expect(order(hear(60, (t) => (t < 20 ? at(3) : at(3, true)))).at(-1)).toBe('silence');
		expect(order(hear(30, (t) => (t < 20 ? at(3) : t < 23 ? at(3, true) : { where: 'nests' })))).toEqual(['stage 3 starts', 'stage 3', 'won', 'nests']);
		expect(order(hear(30, (t) => (t < 20 ? at(2) : { where: 'nests' }))).at(-1)).toBe('nests');
	});
	test('growth that\'s up while it sleeps gives it something to beat', () => {
		const loud = (level: number) => hear(20, () => ({ ...asleep, level })).flatMap((b) => b.notes).length;
		expect(loud(100)).toBeGreaterThan(loud(22) * 2);
	});
	test('everything it plays was made ready with its piece, at the length it needs', () => {
		for (const [name, piece] of Object.entries(own.pieces)) if (!/^to | (rise|hit)$/.test(name)) {
			const ready = new Map(needed(tune, sounds, [name, `${name} rise`, `${name} hit`].filter((p) => pieces[p])).map((n) => [`${n.sound} ${n.line ? JSON.stringify(n.line) : n.pitches}`, n.lasts])), stage = Number(/\d/.exec(name)?.[0] ?? 0);
			const beats = hear(piece.bars * bar * 60 / piece.speed + 8, () => (name === 'wakes' ? { ...asleep, lands: 3.9 } : { level: 100, boss: { kind: '', stage, dead: name === 'won', waits: name.endsWith(' waits') } }), name.startsWith('asleep') ? name.slice('asleep '.length) : undefined).filter((b) => b.piece === name);
			expect(beats.length, name).toBeGreaterThan(0);
			for (const n of beats.flatMap((b) => b.notes)) { const { pitches, up } = n.line ? { pitches: [], up: 0 } : from(sounds[n.sound], n.pitches); expect(ready.get(`${n.sound} ${n.line ? JSON.stringify(n.line) : pitches}`) ?? 0, `${name} ${n.part}`).toBeGreaterThan(n.lasts * 0.9 * 2 ** (up / 12)); }
		}
	});
	test('whoever plays in a stage is made ready before it, and the first stage doesn\'t wait for the ones who come in later', () => {
		const key = (n: { sound: string; pitches: number[]; line?: unknown }) => `${n.sound} ${n.line ? JSON.stringify(n.line) : n.pitches}`, one = own.pieces['stage 1']!, over = ['stage 1 rise', 'stage 1 hit'];
		for (const n of [1, 2]) {
			const ready = new Set([...needed(tune, sounds, over), ...needed(tune, sounds, ['stage 1'], one.climbs[n]!.to)].map(key)), beats = hear(200, (t) => at(t < 90 ? 1 : 2)).filter((b) => b.piece === 'stage 1' && (n === 2 || b.at < 90));
			const missing = beats.flatMap((b) => b.notes).filter((x) => !ready.has(key(x.line ? x : { sound: x.sound, pitches: from(sounds[x.sound], x.pitches).pitches }))).map((x) => x.part);
			expect([n, beats.length > bar, [...new Set(missing)]]).toEqual([n, true, []]);
		}
		expect(needed(tune, sounds, ['stage 1'], one.climbs[1]!.to).length).toBeLessThan(needed(tune, sounds, ['stage 1']).length);
	});
	test('it can be taken up and put down in the middle of a tune, but not in the middle of its own', () => {
		const c = new Conductor(main, sounds);
		c.beat(scene({}), 0);
		expect(c.learn(tune)).toBe(true);
		c.beat(scene({ where: 'boss', boss: { kind: its[0]![0], stage: 1 } }), 1);
		expect([c.learn(main), c.tune]).toEqual([false, tune]);
		c.beat(scene({ where: 'nests' }), 2);
		expect([c.learn(main), c.tune]).toEqual([true, main]);
	});
});
