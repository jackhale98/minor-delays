import type { Breaking, FightContent, Find, Thing, Tone, Twist, TwistPart, Worth } from '../../rules/content.ts';
import { fits, knows, type Say, TOUCHES } from './shared.ts';
import { amount, color, fields, flag, list, maybe, more, oneOf, parts, share, whole, word } from '../shape.ts';

const breaking = parts<Breaking>({
	splinter: { damage: more, reach: more },
	'drop-wire': { lasts: more, swing: amount, damage: more },
	spill: { leaves: word, size: more, shorts: maybe(more), fish: maybe(whole) },
	gushes: { leaves: word, size: more, many: whole, reach: more, damage: more, stun: more, shorts: maybe(more), fish: maybe(whole) },
	draws: { lasts: more, reach: more, health: amount, speed: more },
	'lets-out': { enemy: maybe(word) },
	heals: {},
	scatter: { leaves: word, many: whole, says: maybe(word) }
});
const twisting = parts<TwistPart>({ leave: { leaves: word, size: more, lasts: more, every: more }, short: {}, 'let-out': { health: share } });
const worth = parts<Worth>({ cents: { from: more, to: more, perMinute: amount }, zone: { zones: list(word, 1), every: more, luck: share } });

export const twistShape = fields<Twist>({ does: list(twisting(), 1), loads: maybe(list(word, 1)), hidden: maybe(flag) });
export const thingShape = fields<Thing>({ size: more, solid: maybe(flag), stairs: maybe(flag), waits: maybe(flag), over: maybe(flag), stops: maybe(list(oneOf('shots', 'spit'))), wet: maybe(flag), live: maybe(more), hides: maybe(flag), grows: maybe(flag), opens: maybe(flag), health: maybe(more), glass: maybe(flag), sounds: maybe(fields<NonNullable<Thing['sounds']>>({ cracks: maybe(word), breaks: maybe(word) })), stays: maybe(flag), hurtBy: maybe(list(TOUCHES, 1)), loosens: maybe(more), rolls: maybe(fields<NonNullable<Thing['rolls']>>({ speed: more, damage: more })), breaks: maybe(list(breaking())), flashes: maybe(fields<NonNullable<Thing['flashes']>>({ near: more, reach: more, stun: more, rests: more })), feeds: maybe(fields<NonNullable<Thing['feeds']>>({ takes: more, health: amount, speed: more, says: word })) });
export const findShape = fields<Find>({ name: word, board: word, one: word, text: word, many: word, worth: worth(), onFoot: maybe(flag), trains: maybe(whole), most: maybe(whole), thing: maybe(word), hidden: maybe(flag) });
export const voiceShape = fields<FightContent['voices'][string]>({ name: word, color });
export const soundShape = list(fields<Tone>({ from: more, to: more, lasts: more, loud: share, type: maybe(oneOf('square', 'triangle', 'sawtooth', 'sine', 'hiss')), after: maybe(amount) }), 1);

/** What's wrong with the twists, the things in a room and what there is to find. */
export function checkThings(c: FightContent, say: Say): void {
	const known = knows(say), text = fits(say);
	for (const [id, t] of Object.entries(c.twists)) {
		for (const part of t.does) if (part.do === 'leave') known(c.things, part.leaves, `twists/${id}`, 'thing');
		for (const load of t.loads ?? []) known(c.shifts.loads, load, `twists/${id}`, 'train load');
	}
	for (const [id, t] of Object.entries(c.things)) {
		if ((t.health === undefined) !== (t.hurtBy === undefined)) say(`things/${id}: "health" and "hurtBy" need each other.`);
		if (t.loosens && !t.hurtBy?.includes('strike')) say(`things/${id}: braking loosens it with a strike, so "hurtBy" needs strike.`);
		for (const b of t.breaks ?? []) if ('leaves' in b) { known(c.things, b.leaves, `things/${id}`, 'thing'); if (b.do === 'scatter' && c.things[b.leaves] && !c.things[b.leaves]!.rolls) say(`things/${id}: it scatters ${b.leaves}, and that doesn't roll.`); }
		for (const id2 of Object.values(t.sounds ?? {})) known(c.sounds, id2, `things/${id}`, 'sound');
		if (t.glass && t.health === undefined) say(`things/${id}: it's glass, and nothing can break it.`);
		for (const b of t.breaks ?? []) if ((b.do === 'spill' || b.do === 'gushes') && b.shorts && !c.things[b.leaves]?.wet) say(`things/${id}: it shorts out in ${b.leaves}, and that isn't water.`);
		if (t.breaks && t.health === undefined) say(`things/${id}: it says what happens when it breaks, but nothing can break it.`);
	}
	for (const [id, f] of Object.entries(c.finds)) {
		text(`finds/${id}`, f.text);
		known(c.things, f.thing, `finds/${id}`, 'thing');
		for (const words of ['text', 'many'] as const) if (!f[words].includes('{worth}')) say(`finds/${id}: its ${words} needs {worth}, which is the money or the zone.`);
		if (f.board.length > 9) say(`finds/${id}: "${f.board}" is too long for the board. 9 letters is the most.`);
		if (f.worth.do === 'cents' && f.worth.from > f.worth.to) say(`finds/${id}: "from" is more than "to".`);
	}
	if (!Object.values(c.finds).some((f) => f.onFoot && !f.hidden)) say('finds: there\'s nothing to find on foot. One needs "onFoot".');
}
