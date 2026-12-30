// Music is text too: one column for each step in time, in rows with a name. Notes about a piece come before its rows.
//
//   # A comment.
//   speed 108              beats a minute
//   beat 3                 steps in a beat
//   bar 4                  beats in a bar
//   joins glow bass keys   coming from somewhere quieter, they join in this order, one at a time. Anyone who isn't on it is there from the start
//
//   [band]                 who plays: a name, a sound from sounds.txt, how loud, how far left or right, how much of the room
//   hook  announcer  58 0 20
//
//   [chords]               a name, then its notes from the bottom up
//   C     E4 G4 C5
//
//   [rides]                how many phrases a ride has room for, and which they are. A + lets in the rows marked +
//   3  t1 t2 t4+            two lines with the same number take turns
//
//   [t1]                   a piece
//   from 40 brush          the brush joins when things reach 40 out of 100
//   until 30 low           and the low one stops at 30
//   round 1 3 of 4 tune    going round and round, the tune plays the first and third time in every four
//   loud 48 keys           in this piece the keys are this loud
//   runs 7 bass            the bass starts 7 keys up and runs down to its note by the end of the piece. With -7 it runs up
//   trains 1               each station gets one step, and a train that's there now plays a note
//   chords | C           | Am7         |
//   tune   | E5 -  D5 .  | (  .  A5 -  |
//
// In a row: E5 is a note, e5 a soft one, E5! a loud one. - holds it, a dot is silence. ~C5 slides to C5 without starting again.
// ( is where the next note was due. It's written where it lands if the train is a little late, and an on-time train puts it back.
// x strikes, o is a soft one and X a loud one. With chords, x plays the whole chord and 1 2 3 are its notes from the bottom.
//
// Some parts sing. Their names go on a line at the top, and what they sing is in a row called words, a syllable under each note, spelled the way it
// sounds. A line with no silence in it is sung in one breath, and - under a new note carries the last vowel over to it. A + puts two rows in one
// breath, so they cost a phone no more than one. The band only needs the first of them.
//
//   sings women+altos men
//   women  | A4  - - - E4 - - - C5 - . . . . . . |
//   altos  | E4  - - - C4 - - - A4 - . . . . . . |
//   men    | A3  - - - E3 - - - A3 - . . . . . . |
//   words  | mox - - - mo - - - ve - . . . . . . |
//
// Rows that belong together have no blank line between them. After one, the piece goes on.
//
// [to home] is how the band gets home from anywhere faster, and [down to home] is how it gets there from one place. It's played between the two
// tunes, and only the end of it if there isn't time for it all. With no chords of its own, it stays on the one it's leaving.
//
//   takes 2                it ends on the old tune's next half bar, so it's two beats at the most
//   eases 3                the new tune takes three more beats to settle into its own speed
//   keeps hook keys        they play on in the old tune until it's over. Everyone else stops
//   speed 84               it has a speed of its own, and doesn't slow down from the last one
//   now                    it starts right away, not on the next beat
//
// A boss can have a tune of its own, in music/bosses/. It's only the pieces for that, and the band's own tune has everything else. Its [band] says how
// loud everyone is while it's on, and who's new. Its chords are only the new ones. These are the pieces, and they're made in the order they're written:
//
//   [asleep]               until it wakes. [asleep sleeper] is only for the one in content/enemies/sleeper.json
//   [wakes]                while it gets up. If there isn't time for it all, only the end of it is played, so it's always over right when the boss is up
//   [stage 1]              round and round, for as long as that stage lasts. [stage 1 starts] is played once, before it, and [stage 1 waits] goes round
//                          while she's choosing something. A stage with no piece of its own carries on in the one before
//   [won]                  once it's dead
//   whole                  in a piece: it's heard to the end, wherever she goes, unless there's another fight there
//
// A stage's piece can build up as it goes, so nobody hears it change:
//
//   phrase 8 10            every eight bars it climbs by 10, out of 100, and whoever has a from below that comes in there
//   climb 1 10 30          in the first stage it climbs from 10 to 30
//   climb 2 40 60          and in the second from 40 to 60. When the stage changes it goes halfway there at once, to 35, and the rest at the next phrase
//   grows 70               at the bottom everyone's 70% as loud as they are at the top
//   room 80 130            the room grows with it as well
//   waits bass men         only these play while she's choosing something
//   [stage 1 rise]         played on top of the end of a phrase, if there's something new after it. With every 2 it's only every other phrase
//   [stage 1 hit]          played on top as soon as the boss changes stage
//   after 4                in [stage 3 starts]: it waits for the end of four bars of whatever's playing

/** A pitch as a number: 69 is the A that tuning forks play, and one more is one key higher on a piano. */
export type Pitch = number;
export interface Strike {
	step: number; lasts: number;
	/** One note, one of the chord's notes by number, or null for the whole chord, or for something that's only struck. */
	what: Pitch | { nth: number } | null;
	loud: number;
	/** Where it was due, for the note that comes late. */
	due?: number;
	slides: { step: number; to: Pitch }[];
	/** A line that's sung in one breath: its notes, from its own first step, and the syllable each one starts. */
	sings?: { step: number; pitches: Pitch[]; says: string | null; loud: number }[];
}
export interface Player { sound: string; loud: number; side: number; room: number }
export interface Piece {
	bars: number; steps: number; speed: number;
	rows: Record<string, Strike[]>;
	/** Rows that only play when a ride asks for them. */
	extra: string[];
	/** The chord at each step. */
	chords: string[];
	from: Record<string, number>; until: Record<string, number>; loud: Record<string, number>; runs: Record<string, number>;
	/** How far it climbs in each stage of a boss: from what, to what. */
	climbs: Record<string, { from: number; to: number }>;
	rounds: Record<string, { of: number; on: number[] }>;
	/** Steps for each station, or 0. */
	trains: number;
	notes: Record<string, (string | number)[]>;
}
export interface Tune { speed: number; beat: number; bar: number; band: Record<string, Player>; chords: Record<string, Pitch[]>; rides: Record<number, string[][]>; pieces: Record<string, Piece>; notes: Record<string, (string | number)[]> }
/** What each sound is made of: what kind of thing it is, then its settings. */
export type Sounds = Record<string, { is: string } & Record<string, number[] | string>>;

const KEYS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 } as Record<string, number>;
/** A few notes are one longer than the rest, like Ab5! and ~Bb3, so what comes after them can be right up against them. */
const words = (line: string) => line.trim().split(/\s+|(?<=\d!|~[A-Ga-g][#b]\d)(?=\S)/);
const value = (word: string) => (/^-?\d+(\.\d+)?$/.test(word) ? Number(word) : word);
/** Lines without their comments. A sharp isn't a comment: those start the line or follow two spaces. */
const lines = (text: string) => text.split(/\r?\n/).map((l) => l.replace(/^#.*|\s{2,}#\s.*$/, '').trimEnd());

export function pitch(name: string): Pitch | null {
	const [, key, bend, octave] = /^([A-Ga-g])([#b]?)(\d)$/.exec(name) ?? [];
	return key ? KEYS[key.toLowerCase()]! + (bend === '#' ? 1 : bend === 'b' ? -1 : 0) + (Number(octave) + 1) * 12 : null;
}

interface Block { name: string; lines: string[] }
function blocks(text: string): { top: string[]; blocks: Block[] } {
	const top: string[] = [], all: Block[] = [];
	for (const line of lines(text)) {
		const name = /^\[(.+)\]$/.exec(line.trim())?.[1];
		if (!name) { (all.at(-1)?.lines ?? top).push(line); continue; }
		if (all.some((b) => b.name === name)) throw new Error(`Two parts are called [${name}]`);
		all.push({ name, lines: [] });
	}
	return { top, blocks: all };
}
const notes = (from: string[]) => Object.fromEntries(from.filter((l) => l.trim()).map((l) => { const [key, ...rest] = words(l); return [key!, rest.map(value)]; }));
const number = (n: Record<string, (string | number)[]>, name: string, or: number) => (typeof n[name]?.[0] === 'number' ? n[name][0] : or);

function readRow(cells: string[][], where: string): Strike[] {
	const row: Strike[] = [];
	let held: Strike | null = null, due: number | undefined;
	for (const [step, cell] of cells.flat().entries()) {
		if (cell === '-') { if (held) held.lasts++; else if (step) throw new Error(`${where}: there's nothing to hold at step ${step + 1}`); continue; }
		if (cell === '.') { held = null; continue; }
		if (cell === '(') { held = null; due = step; continue; }
		const [, slide, name, hard] = /^(~?)([A-Ga-g][#b]?\d|\d|[xXo])(!?)$/.exec(cell) ?? [];
		if (!name) throw new Error(`${where}: "${cell}" isn't a note`);
		const at = pitch(name);
		if (slide) {
			if (!held || at === null) throw new Error(`${where}: ${cell} has nothing to slide from`);
			held.lasts++;
			held.slides.push({ step, to: at });
			continue;
		}
		const what = at ?? (/\d/.test(name) ? { nth: Number(name) } : null);
		held = { step, lasts: 1, what, loud: hard || name === 'X' ? 1.3 : name === 'o' || /^[a-g]/.test(name) ? 0.55 : 1, slides: [], ...(due === undefined ? {} : { due }) };
		due = undefined;
		row.push(held);
	}
	return row;
}

/** The rows that are sung together in one breath. `said` is the row of words beside them. */
function readSung(voices: string[][][], said: string[][], where: string): Strike[] {
	const row: Strike[] = [], words = said.flat(), all = voices.map((v) => v.flat()), now: string[] = [];
	let line: Strike | null = null;
	for (const [step, cell] of all[0]!.entries()) {
		if (cell === '.') { line = null; now.length = 0; continue; }
		const starts = all.some((v) => !['-', '.'].includes(v[step]!));
		all.forEach((v, i) => { if (v[step] === '.') delete now[i]; else if (v[step] !== '-') now[i] = v[step]!; });
		if (!starts) { if (!line) throw new Error(`${where}: there's nothing to hold at step ${step + 1}`); line.lasts++; continue; }
		const names = now.filter(Boolean), hard = names[0]!.endsWith('!'), pitches = names.map((n) => pitch(n.replace(/!$/, ''))), says = /^[a-z]+$/.test(words[step] ?? '') ? words[step]! : null;
		if (pitches.includes(null)) throw new Error(`${where}: "${names.join(' ')}" isn't a note`);
		if (!line) {
			if (!says) throw new Error(`${where}: there's no word to start on at step ${step + 1}`);
			row.push(line = { step, lasts: 0, what: pitches[0]!, loud: 1, slides: [], sings: [] });
		}
		line.lasts++;
		line.sings!.push({ step: step - line.step, pitches: pitches as Pitch[], says, loud: hard ? 1.3 : /^[a-g]/.test(names[0]!) ? 0.6 : 1 });
	}
	return row;
}

function readPiece({ name, lines }: Block, tune: Tune): Piece {
	const bar = tune.beat * tune.bar, breaths = (tune.notes.sings ?? []).map((s) => String(s).split('+')), sings = breaths.flat(), about: string[] = [], rows: Record<string, string[][]> = {}, extra: string[] = [], chords: string[] = [];
	const piece: Piece = { bars: 0, steps: 0, speed: tune.speed, rows: {}, extra, chords, from: {}, until: {}, loud: {}, runs: {}, climbs: {}, rounds: {}, trains: 0, notes: {} };
	let system: Record<string, string[][]> = {};
	const close = () => {
		const bars = Math.max(0, ...Object.values(system).map((r) => r.length));
		for (const [row, cells] of Object.entries(system)) {
			if (cells.length !== bars) throw new Error(`[${name}] ${row}: this has ${cells.length} bars where the rows beside it have ${bars}`);
			if (row === 'chords') for (const cell of cells) for (const c of cell) for (let i = 0; i < bar / cell.length; i++) chords.push(c === '-' ? chords.at(-1) ?? '-' : c);
			else (rows[row] ??= Array.from({ length: piece.bars }, () => Array<string>(bar).fill('.'))).push(...cells);
		}
		piece.bars += bars;
		for (const row of Object.values(rows)) while (row.length < piece.bars) row.push(Array<string>(bar).fill('.'));
		system = {};
	};
	for (const line of lines) {
		if (!line.trim()) { close(); continue; }
		const [, row, cells] = /^(\S+)\s*\|(.*)$/.exec(line.trim()) ?? [];
		if (!row) { about.push(line); continue; }
		const bars = cells!.replace(/\|\s*$/, '').split('|').map(words), plain = row.replace(/\+$/, '');
		for (const [i, b] of bars.entries()) if (row === 'chords' ? bar % b.length : b.length !== bar) throw new Error(`[${name}] ${row}: bar ${piece.bars + i + 1} has ${b.length} steps, and it needs ${bar}`);
		if (system[plain]) throw new Error(`[${name}] has two rows called ${plain} side by side`);
		if (row !== plain && !extra.includes(plain)) extra.push(plain);
		system[plain] = bars;
	}
	close();
	for (const line of about) {
		const [key, ...rest] = words(line);
		if (key === 'from' || key === 'until' || key === 'loud' || key === 'runs') for (const part of rest.slice(1)) piece[key][part] = Number(rest[0]);
		else if (key === 'climb') piece.climbs[rest[0]!] = { from: Number(rest[1]), to: Number(rest[2]) };
		else if (key === 'round') { const of = rest.indexOf('of'); for (const part of rest.slice(of + 2)) piece.rounds[part] = { of: Number(rest[of + 1]), on: rest.slice(0, of).map(Number) }; }
		else piece.notes[key!] = rest.map(value);
	}
	piece.speed = number(piece.notes, 'speed', tune.speed);
	piece.trains = number(piece.notes, 'trains', 0);
	piece.steps = piece.bars * bar;
	const { words: said, ...played } = rows;
	if (said) for (const [i, w] of said.flat().entries()) if (/^[a-z]/.test(w) && !sings.some((part) => /^[A-Ga-g]/.test(rows[part]?.flat()[i] ?? ''))) throw new Error(`[${name}] words: there's no note for "${w}"`);
	for (const [row, cells] of Object.entries(played)) {
		const together = breaths.find((b) => b.includes(row));
		if (!together) piece.rows[row] = readRow(cells, `[${name}] ${row}`);
		else if (together[0] === row) piece.rows[row] = readSung(together.flatMap((part) => (rows[part] ? [rows[part]] : [])), said ?? [], `[${name}] ${row}`);
	}
	return piece;
}

/** The places a piece goes between, if it's called something like [to home] or [down to home]. */
export function between(piece: string): { from: string | null; to: string } | null { const [, from, to] = /^(?:(\S+) )?to (\S+)$/.exec(piece) ?? []; return to ? { from: from ?? null, to } : null; }

/** Reads a tune. Anything in `line` replaces the part with the same name, so a subway line can bring its own sounds or its own way of playing one piece. */
export function readTune(text: string, line = ''): Tune {
	const own = blocks(text), theirs = blocks(line);
	const all = [...own.blocks.map((b) => theirs.blocks.find((t) => t.name === b.name && !['band', 'chords'].includes(b.name)) ?? b), ...theirs.blocks.filter((t) => !own.blocks.some((b) => b.name === t.name))];
	const find = (from: Block[], name: string) => from.find((b) => b.name === name)?.lines ?? [];
	const about = { ...notes(own.top), ...notes(theirs.top) };
	const tune: Tune = { speed: number(about, 'speed', 100), beat: number(about, 'beat', 4), bar: number(about, 'bar', 4), band: {}, chords: {}, rides: {}, pieces: {}, notes: about };
	for (const [name, [sound, loud, side, room]] of Object.entries({ ...notes(find(own.blocks, 'band')), ...notes(find(theirs.blocks, 'band')) })) tune.band[name] = { sound: String(sound), loud: Number(loud ?? 50), side: Number(side ?? 0), room: Number(room ?? 0) };
	for (const [name, tones] of Object.entries({ ...notes(find(own.blocks, 'chords')), ...notes(find(theirs.blocks, 'chords')) })) tune.chords[name] = tones.map((t) => pitch(String(t)) ?? NaN);
	for (const line of find(all, 'rides')) if (line.trim()) { const [size, ...order] = words(line); (tune.rides[Number(size)] ??= []).push(order); }
	for (const block of all) if (!['band', 'chords', 'rides'].includes(block.name)) tune.pieces[block.name] = readPiece(block, tune);
	return tune;
}

/** A tune with a boss's in it as well. It's the same band, and it's only as loud as the boss's tune says while it's playing that. */
export function joined(tune: Tune, boss: Tune): Tune {
	const pieces = Object.entries(boss.pieces).map(([name, piece]) => [name, { ...piece, loud: { ...Object.fromEntries(Object.keys(piece.rows).filter((part) => boss.band[part]).map((part) => [part, boss.band[part]!.loud])), ...piece.loud } }]);
	return { ...tune, band: { ...boss.band, ...tune.band }, chords: { ...boss.chords, ...tune.chords }, pieces: { ...Object.fromEntries(pieces), ...tune.pieces } };
}

export function readSounds(text: string): Sounds {
	return Object.fromEntries(blocks(text).blocks.map(({ name, lines }) => {
		const { is, ...rest } = notes(lines);
		return [name, { ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.map(Number)])), is: String(is?.[0]) }];
	}));
}
