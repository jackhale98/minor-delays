import { KINDS } from './make.ts';
import type { Sounds, Tune } from './read.ts';

/** The pieces every tune needs. The phrases its rides are made of come on top. */
const PIECES = ['home', 'wait', 'coming', 'open', 'ride', 'end', 'end-home', 'held', 'held-home', 'sit-in', 'sit', 'sit-end', 'tunnel', 'nests', 'lit', 'down'];

/** Everything wrong with the music, as sentences. Empty when it is all sound. */
export function checkMusic(tunes: Record<string, Tune>, sounds: Sounds): string[] {
	const wrong: string[] = [];
	for (const [name, s] of Object.entries(sounds)) if (!KINDS.includes(s.is)) wrong.push(`music/sounds: ${name} is made of "${s.is}", which isn't one of ${KINDS.join(', ')}`);
	for (const [id, tune] of Object.entries(tunes)) {
		const say = (text: string) => wrong.push(`music/${id}: ${text}`), bar = tune.beat * tune.bar;
		for (const [part, { sound, loud, side, room }] of Object.entries(tune.band)) {
			if (!sounds[sound]) say(`${part} plays ${sound}, which isn't in music/sounds.txt`);
			if (![loud, side, room].every(Number.isFinite)) say(`${part} needs numbers for how loud, which side and how much room`);
		}
		for (const [chord, notes] of Object.entries(tune.chords)) if (!notes.length || notes.some((n) => !Number.isFinite(n))) say(`the chord ${chord} has something in it that isn't a note`);
		for (const piece of PIECES) if (!tune.pieces[piece]) say(`it needs a piece called [${piece}]`);
		const phrases = new Set<string>();
		for (const [size, orders] of Object.entries(tune.rides)) for (const order of orders) {
			if (order.length !== Number(size)) say(`a ride of ${size} phrases has ${order.length}`);
			for (const p of order) { const phrase = p.replace(/\+$/, ''); phrases.add(phrase); if (!tune.pieces[phrase]) say(`a ride calls for [${phrase}], and there isn't one`); }
		}
		if (!phrases.size) say('it needs [rides]');
		if (new Set([...phrases].map((p) => tune.pieces[p]?.bars)).size > 1) say('the phrases in [rides] aren\'t all the same length');
		for (const [name, piece] of Object.entries(tune.pieces)) {
			if (!piece.bars) say(`[${name}] is empty`);
			for (const part of Object.keys(piece.rows)) if (!tune.band[part]) say(`[${name}] has a row called ${part}, who isn't in the band`);
			for (const part of [...Object.keys(piece.from), ...Object.keys(piece.until), ...Object.keys(piece.loud), ...Object.keys(piece.rounds)]) if (!piece.rows[part]) say(`[${name}] says how ${part} plays, but there's nothing for it to play`);
			for (const chord of new Set(piece.chords)) if (chord !== '-' && !tune.chords[chord]) say(`[${name}] calls for the chord ${chord}, and there isn't one`);
			for (const [part, row] of Object.entries(piece.rows)) for (const s of row) if (s.due !== undefined && s.step - s.due > s.lasts) say(`[${name}] ${part}: the late note in bar ${Math.floor(s.step / bar) + 1} is too short to come any later`);
		}
		const [starts, sits, ends] = ['sit-in', 'sit', 'sit-end'].map((p) => tune.pieces[p]?.bars ?? 0) as [number, number, number];
		if (ends && (starts !== ends || sits % ends)) say('[sit-in] and [sit-end] have to be a phrase each, and [sit] a few of the same');
		// The brakes and the doors have to be heard.
		const coming = tune.pieces.coming;
		if (coming) for (const [part, row] of Object.entries(coming.rows)) if (row.some((s) => s.step + s.lasts > coming.steps - tune.beat)) say(`[coming] ${part}: the last beat has to be empty, so the doors can be heard`);
	}
	return wrong;
}
