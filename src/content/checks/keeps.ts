import { beyondAt, inSight, tucked } from '../../rules/beyond.ts';
import type { FightContent, Keep, Room } from '../../rules/content.ts';
import { fields, flag, maybe, more, word } from '../shape.ts';

export const keepShape = fields<Keep>({ name: word, at: maybe(word), thing: maybe(word), rides: maybe(more), follows: maybe(word), says: maybe(word), hidden: maybe(flag) });

/** How near she has to be to something that's been in the room all along, before there's a button for it. */
const BESIDE = 20;
/** What is wrong with a tool that's been in its room all along. What a boss has, or what she has to fight for, stays in plain view. */
function wrongCase(c: FightContent, id: string, r: Room): string[] {
	const at = tucked(r), lies = r.uses?.find((u) => u.does === 'tool'), owner = Object.keys(c.beyond).find((b) => Object.hasOwn(c.beyond[b]!.rooms, id)) ?? r.at, place = c.beyond[owner ?? ''], tool = Object.values(c.tools).find((t) => t.from === owner && !t.hidden);
	if (!at) return [];
	return [
		...(r.things.filter((t) => t.role === 'tool').length > 1 ? [`rooms/${id}: it has more than one spot for a tool.`] : []),
		...(!tool?.leaves ? [`rooms/${id}: it has a spot for a tool, so there has to be one from there that "leaves" its case behind.`] : []),
		...(r.lair ? [`rooms/${id}: whatever lives in it has the tool, so that stays in plain view.`] : []),
		...(place?.turns && !place.boss ? [`rooms/${id}: taking the tool starts something, so it stays in plain view.`] : []),
		...(r.kind !== 'station' && (!lies || Math.hypot(lies.x - at.x, lies.y - at.y) > BESIDE || lies.reach > BESIDE) ? [`rooms/${id}: its "tool" has to be right by the case, with a reach of ${BESIDE} at most, or the button gives it away.`] : [])
	];
}
/** What is wrong with what there is to bring home. `stations` are all the ones there are. */
export function checkKeeps(c: FightContent, stations: readonly string[]): string[] {
	const problems = Object.entries(c.rooms).flatMap(([id, r]) => wrongCase(c, id, r)), at = new Map<string, string>();
	for (const [id, k] of Object.entries(c.keeps)) {
		if (k.hidden) continue;
		if (k.follows && !Object.hasOwn(c.things, k.follows)) problems.push(`keeps/${id}: there's no thing called "${k.follows}".`);
		if (k.rides ? k.at || k.thing : !k.at || !k.thing) problems.push(`keeps/${id}: it needs either "at" and "thing", or "rides".`);
		if (!k.at || !k.thing) continue;
		if (!stations.includes(k.at)) problems.push(`keeps/${id}: there's no station called "${k.at}".`);
		if (!Object.hasOwn(c.things, k.thing)) problems.push(`keeps/${id}: there's no thing called "${k.thing}".`);
		if (at.has(k.at)) problems.push(`keeps/${id}: ${at.get(k.at)} is already at ${k.at}, and there's only room for one.`);
		at.set(k.at, id);
		// One that's been there all along was there for the fight, so it can't be in anybody's way, and she has to walk right up to it.
		const place = beyondAt(c, k.at), rooms = Object.entries(c.rooms).filter(([room, r]) => (place ? Object.hasOwn(place.rooms, room) : r.at === k.at && !r.hidden) && inSight(r)), { solid, over, stops } = c.things[k.thing] ?? {};
		if (rooms.length && (solid || over || stops)) problems.push(`things/${k.thing}: it's been there all along, so it can't stop anybody or anything.`);
		if (place && rooms.length > 1) problems.push(`keeps/${id}: it's in ${rooms.length} rooms at once.`);
		for (const [room, r] of rooms) {
			const spots = r.things.filter((t) => t.role === 'keep'), take = r.uses?.find((u) => u.does === 'take'), [spot] = spots;
			if (spots.length > 1) problems.push(`rooms/${room}: it has ${spots.length} spots for ${k.name}.`);
			if (r.kind !== 'station' && (!take || Math.hypot(take.x - spot!.x, take.y - spot!.y) > 20 || take.reach > BESIDE)) problems.push(`rooms/${room}: its "take" has to be right by ${k.name}, with a reach of ${BESIDE} at most, or the button gives it away.`);
		}
	}
	return problems;
}
