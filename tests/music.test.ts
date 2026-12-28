import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { checkMusic } from '../src/music/check.ts';
import { type Beat, Conductor, type Scene } from '../src/music/conductor.ts';
import { sounds, tunes } from '../src/music/index.ts';
import { from, make } from '../src/music/make.ts';
import { needed } from '../src/music/player.ts';
import { pitch, readTune } from '../src/music/read.ts';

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
		const said = checkMusic(broken, sounds).join('\n');
		for (const text of ['it needs a piece called [down]', 'hook plays kazoo', 'a ride of 2 phrases has 3', 'calls for [t9]', 'the last beat has to be empty', 'says how tuba plays', 'the chord Q', '[sit-in] and [sit-end] have to be a phrase each']) expect(said).toContain(text);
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
	test('the rules know nothing about it', () => { for (const file of readdirSync('src/rules')) expect(readFileSync(`src/rules/${file}`, 'utf8')).not.toMatch(/music/i); });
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
	test('going down plays three notes and stops', () => {
		const lead = listen(tune, 30, scene({ where: 'down' })).flatMap((b) => b.notes).filter((n) => n.part === 'hook');
		expect(lead.length).toBe(3);
		expect(listen(tune, 30, scene({ where: 'down' })).filter((b) => b.at > 16).flatMap((b) => b.notes)).toEqual([]);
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
	test('another version takes over on the very next beat, wherever it is', () => {
		const other = { ...tunes[tune]! };
		for (const s of [scene({ where: 'home' }), scene({ where: 'platform', lands: 70 }), scene({ where: 'platform', lands: 9 }), scene({ where: 'ride', lands: 40 }), scene({ where: 'ride', lands: 3 }), scene({ where: 'tunnel' }), scene({ where: 'nests', level: 50 }), scene({ where: 'sit', lands: 20, every: 5 }), scene({ where: 'sit', lands: 10, every: 5, stops: true })]) for (const after of [7, 11, 26, 45, 78]) {
			const one = new Conductor(tunes[tune]!, sounds), two = new Conductor(other, sounds), place = (b: Beat) => `${b.piece} ${b.bar} ${b.notes.map((n) => `${n.part} ${n.pitches} ${n.at.toFixed(3)}`)}`;
			let at = 0;
			for (let i = 0; i < after; i++) at = one.beat(s, at).until;
			two.follow(one);
			for (let i = 0; i < 12; i++) { const b = one.beat(s, at); expect(place(two.beat(s, at)), `${s.where} ${after}+${i}`).toBe(place(b)); at = b.until; }
		}
	});
	test('while the doors are open, and among the nests, it goes a minute without repeating itself', () => {
		for (const s of [scene({ where: 'ride', lands: 1 }), scene({ where: 'nests', level: 50 })]) {
			const beats = listen(tune, 130, s).filter((b) => ['held', 'nests'].includes(b.piece)), said = beats.map((b) => b.notes.map((n) => `${n.part} ${n.pitches} ${n.loud.toFixed(2)}`).join()), every = Array.from({ length: said.length / 2 }, (_, i) => i + 1).find((n) => said.every((x, i) => i + n >= said.length || x === said[i + n]));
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
