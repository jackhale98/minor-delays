import { KINDS } from './make.ts';
import { HURRIES, type Where } from './conductor.ts';
import { between, joined, type Sounds, type Tune } from './read.ts';

/** The pieces every tune needs. The phrases its rides are made of come on top. */
const PIECES = ['home', 'wait', 'coming', 'open', 'ride', 'end', 'end-home', 'held', 'held-home', 'sit-in', 'sit', 'sit-end', 'tunnel', 'nests', 'lit', 'down'];
/** Everywhere a piece can go between. */
const PLACES: string[] = ['home', 'platform', 'ride', 'sit', 'tunnel', 'nests', 'lit', 'down', 'boss'] satisfies Where[];
/** What a boss's tune has to have. The rest of its stages come on top. */
const BOSS = ['asleep', 'wakes', 'stage 1', 'won'];
/** The longest it can take to get somewhere, in seconds. Any more and it sounds as if nobody noticed. */
const LONGEST = 1.75;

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
		for (const part of tune.notes.joins ?? []) if (!tune.band[String(part)]) say(`${part} is told when to join, and isn't in the band`);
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
			for (const part of [...Object.keys(piece.from), ...Object.keys(piece.until), ...Object.keys(piece.loud), ...Object.keys(piece.runs), ...Object.keys(piece.rounds)]) if (!piece.rows[part]) say(`[${name}] says how ${part} plays, but there's nothing for it to play`);
			for (const chord of new Set(piece.chords)) if (chord !== '-' && !tune.chords[chord]) say(`[${name}] calls for the chord ${chord}, and there isn't one`);
			for (const [part, row] of Object.entries(piece.rows)) for (const s of row) if (s.due !== undefined && s.step - s.due > s.lasts) say(`[${name}] ${part}: the late note in bar ${Math.floor(s.step / bar) + 1} is too short to come any later`);
		}
		for (const [name, piece] of Object.entries(tune.pieces)) {
			const way = between(name), { takes = [tune.bar / 2], eases = [0], keeps = [], speed } = piece.notes, beats = Number(takes[0]);
			if (!way) { if (Object.keys(piece.runs).length) say(`[${name}] has someone running, and only a piece like [to home] can`); continue; }
			for (const place of [way.from, way.to]) if (place !== null && !PLACES.includes(place)) say(`[${name}] is about ${place}, which isn't one of ${PLACES.join(', ')}`);
			if ((HURRIES as string[]).includes(way.to)) say(`[${name}] would keep ${way.to} waiting, and that has to start at once`);
			for (const part of keeps) if (!tune.band[String(part)]) say(`[${name}] keeps ${part}, who isn't in the band`);
			for (const [part, row] of Object.entries(piece.rows)) if (piece.runs[part] && row.some((s) => s.slides.length)) say(`[${name}] ${part}: it can't slide and run at once`);
			if (!Number.isInteger(beats) || beats < 1 || tune.bar % beats || beats > piece.bars * tune.bar) say(`[${name}] takes ${takes[0]} beats, and it has to go evenly into a bar and be no longer than the piece`);
			if (!Number.isInteger(eases[0]) || Number(eases[0]) < 0) say(`[${name}] eases for ${eases[0]} beats, and that has to be a whole number`);
			const slow = speed ? piece.speed : (tune.pieces[way.to] ?? piece).speed, long = beats * 60 / slow;
			if (long > LONGEST) say(`[${name}] takes ${long.toFixed(1)} seconds, and ${LONGEST} is the most anyone should wait`);
		}
		const [starts, sits, ends] = ['sit-in', 'sit', 'sit-end'].map((p) => tune.pieces[p]?.bars ?? 0) as [number, number, number];
		if (ends && (starts !== ends || sits % ends)) say('[sit-in] and [sit-end] have to be a phrase each, and [sit] a few of the same');
		// The brakes and the doors have to be heard.
		const coming = tune.pieces.coming;
		if (coming) for (const [part, row] of Object.entries(coming.rows)) if (row.some((s) => s.step + s.lasts > coming.steps - tune.beat)) say(`[coming] ${part}: the last beat has to be empty, so the doors can be heard`);
	}
	return wrong;
}

/** The same for the bosses' tunes, which are played by the band of another one. */
export function checkBosses(tune: Tune, bosses: Record<string, Tune>, sounds: Sounds): string[] {
	return Object.entries(bosses).flatMap(([id, boss]) => {
		const wrong = checkMusic({ [`bosses/${id}`]: joined(tune, boss) }, sounds), say = (text: string) => wrong.push(`music/bosses/${id}: ${text}`);
		for (const piece of BOSS) if (!boss.pieces[piece]) say(`it needs a piece called [${piece}]`);
		for (const [name, { climbs, notes, from, rows, steps }] of Object.entries(boss.pieces)) {
			const all = Object.values(climbs), [bars, by] = (notes.phrase ?? []).map(Number), top = Math.max(...all.map((c) => c.to));
			if (notes.after && !(Number(notes.after[0]) > 0)) say(`[${name}] waits for the end of ${notes.after!.join(' ')} bars, and that isn't a number`);
			for (const part of notes.waits ?? []) if (!rows[String(part)]) say(`[${name}] has ${part} playing while she chooses, but there's nothing for it to play`);
			const [, on] = /^(.+) (?:rise|hit)$/.exec(name) ?? [];
			if (on && notes.every && (!Number.isInteger(notes.every[0]) || Number(notes.every[0]) < 1)) say(`[${name}] is every ${notes.every.join(' ')} phrases, and that has to be a whole number`);
			if (on && !Object.keys(boss.pieces[on]?.climbs ?? {}).length) say(`[${name}] goes on top of [${on}], and that doesn't climb`);
			if (!all.length) { if (notes.phrase) say(`[${name}] has phrases, and nothing says how far it climbs`); continue; }
			if (!bars || !by || !steps || steps % (bars * boss.bar * boss.beat)) say(`[${name}] climbs, so it needs a phrase that goes evenly into it and how far it climbs with each`);
			for (const [part, at] of Object.entries(from)) if (at > top) say(`[${name}] ${part} is from ${at}, and it never climbs past ${top}`);
			if (all.some((c, i) => !(c.from <= c.to) || (i && c.from <= all[i - 1]!.to))) say(`[${name}] has to climb from one stage to the next`);
		}
		for (const piece of Object.keys(boss.pieces)) if (tune.pieces[piece]) say(`[${piece}] is in the band's own tune already`);
		for (const [part, { sound, side, room }] of Object.entries(boss.band)) { const own = tune.band[part]; if (own && (own.sound !== sound || own.side !== side || own.room !== room)) say(`${part} is somewhere else in the band's own tune, and only how loud can change`); }
		for (const [chord, notes] of Object.entries(boss.chords)) if (tune.chords[chord] && tune.chords[chord].join() !== notes.join()) say(`the chord ${chord} is another one in the band's own tune`);
		return wrong;
	});
}
