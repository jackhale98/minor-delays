import { type FightContent, GIFTS, type Power, SLOTS, type Upgrade, type Weapon, type WeaponPart } from '../../rules/content.ts';
import { costs, fits, knows, price, type Say } from './shared.ts';
import { amount, each, fields, flag, list, maybe, more, number, parts, share, word } from '../shape.ts';

const part = parts<WeaponPart>({
	shoot: { damage: more, range: more, every: more, settling: amount },
	volley: { shots: more, damage: more, range: more, every: more, spread: amount },
	around: { shots: more, damage: more, through: amount },
	zap: { damage: more, range: more, every: more },
	trail: { length: more, gap: more, burns: maybe(more) },
	'set-off': { damage: more, charged: amount, reach: more },
	chain: { damage: more, hits: more, first: more, next: more, stun: amount },
	jet: { damage: more, range: more, lasts: more, force: more, slams: more, soaks: more },
	dribble: { damage: more, range: more, every: more },
	burst: { damage: more, reach: more, force: more, slams: more, soaks: more },
	slam: { damage: more, charged: amount, ahead: amount, head: more, reach: more, rest: share, force: more, stun: amount, quick: maybe(share) },
	swing: { damage: more, range: more, every: more, winds: share }
});

export const weaponShape = fields<Weapon>({
	name: word, text: word, moving: maybe(list(part(SLOTS.moving))), standing: maybe(list(part(SLOTS.standing))), stop: maybe(list(part(SLOTS.stop), 1)), lands: maybe(list(part(SLOTS.lands), 1)),
	special: fields<Weapon['special']>({ name: word, wait: more, parts: list(part(SLOTS.special), 1) }), without: maybe(list(word, 1)), price: maybe(price), from: maybe(word), wasFree: maybe(flag), hidden: maybe(flag)
});
export const upgradeShape = fields<Upgrade>({ name: word, text: word, price, weapon: maybe(word), gives: each(more, Object.keys(GIFTS)), hidden: maybe(flag) });
export const powerShape = fields<Power>({ name: word, voice: word, text: word, again: maybe(list(word)), max: more, gives: each(number, Object.keys(GIFTS)), needs: maybe(list(word)), riding: maybe(flag), hidden: maybe(flag) });

/** The longest name that fits on one line of a thing for sale. */
const NAME = 14;
/** Whether needing one power leads on to needing another. */
const reaches = (c: FightContent, from: string, to: string, seen: string[] = []): boolean => from === to || (!seen.includes(from) && (c.powers[from]?.needs ?? []).some((n) => reaches(c, n, to, [...seen, from])));

/** What's wrong with the weapons, the powers and what's for sale. */
export function checkWeapons(c: FightContent, say: Say): void {
	const known = knows(say), text = fits(say), price = costs(c, say);
	for (const [id, w] of Object.entries(c.weapons)) {
		text(`weapons/${id}`, w.text);
		for (const power of w.without ?? []) known(c.powers, power, `weapons/${id}`, 'power');
		if (!w.stop === !w.lands) say(`weapons/${id}: it needs a "stop" or a "lands", and not both.`);
		if (!!w.stop?.some((p) => p.do === 'set-off') !== !!w.moving?.some((p) => p.do === 'trail')) say(`weapons/${id}: "trail" and "set-off" need each other.`);
	}
	for (const [id, w] of Object.entries(c.weapons)) if ((w.stop ?? []).filter((p) => p.do === 'volley').length > 1) say(`weapons/${id}: only its last "volley" would fire.`);
	for (const [id, p] of Object.entries(c.powers)) {
		for (const t of [p.text, ...(p.again ?? [])]) text(`powers/${id}`, t);
		if ((p.again?.length ?? 0) !== p.max - 1) say(`powers/${id}: she can take ${p.max}, so "again" needs ${p.max - 1} to say what they come to.`);
		known(c.voices, p.voice, `powers/${id}`, 'voice');
		for (const need of p.needs ?? []) {
			known(c.powers, need, `powers/${id}`, 'power');
			if (reaches(c, need, id)) say(`powers/${id}: it can never be offered, because it ends up needing itself.`);
			if (c.powers[need]?.hidden && !p.hidden) say(`powers/${id}: it can never be offered, because ${need} is hidden.`);
		}
		if (!Object.keys(p.gives).length) say(`powers/${id}: it gives nothing.`);
	}
	if (!Object.values(c.weapons).some((w) => !w.price && !w.from && !w.hidden)) say('weapons: they all have a price or have to be found, so she\'d start with nothing to fight with.');
	for (const [id, w] of Object.entries(c.weapons)) {
		if (w.price) price(`weapons/${id}`, w.price, true);
		else if (w.wasFree) say(`weapons/${id}: it's still free, so there's no "wasFree" about it.`);
		if (w.from && w.price) say(`weapons/${id}: it's found at ${w.from}, so it isn't for sale.`);
		if (w.from && !Object.hasOwn(c.beyond, w.from)) say(`weapons/${id}: it's found at ${w.from}, and there's nowhere off that station to find it.`);
	}
	for (const [id, u] of Object.entries(c.upgrades)) {
		text(`upgrades/${id}`, u.text);
		if (u.name.length > NAME) say(`upgrades/${id}: its name is ${u.name.length} characters, and ${NAME} is the most.`);
		if (Object.hasOwn(c.weapons, id)) say(`upgrades/${id}: there's a weapon with that id, and a save couldn't tell which she'd bought.`);
		known(c.weapons, u.weapon, `upgrades/${id}`, 'weapon');
		price(`upgrades/${id}`, u.price, !!u.weapon);
		if (!Object.keys(u.gives).length) say(`upgrades/${id}: it gives nothing.`);
		if (u.weapon && u.gives.health) say(`upgrades/${id}: health is hers and not a weapon's, or it would come and go at the workbench.`);
	}
}
