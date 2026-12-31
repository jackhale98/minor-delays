import { fields, flag, list, maybe, more, number, share, whole, word } from '../../content/shape.ts';
import type { Enemy, FightContent, Room } from '../content.ts';
import { CLEAR } from '../course.ts';
import { DASH, SPEED, STEP } from '../fight.ts';
import { bring, mix, roomy } from '../growth.ts';
import { ahead, heavy } from '../heft.ts';
import { hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { pick, random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/**
 * Steel covers in the floor, with growth living under them. One rattles for `shakes` seconds, lifts, and something looks out for `looks` of them. If something heavy lands on it then, it's hammered back down along
 * with whatever was coming up after it, and a nest loses `hurts` of all it has on top of what that did. Otherwise it's out, and `many` more with it. A nest goes back down after `stays` seconds.
 * `first` and `every` are when, counted from when the last one shut. From the turn numbered `twice` two rattle at once, and the other one's got nobody in it `bluffs` of the time. The next is no more than `near` pixels from her, if there's one.
 * With `nests` the room's own live down there, and nothing else reaches them until they come up. With `sleeps` nothing stirs until she has whatever's kept here for her to find.
 * With `gentle`, until `gone` of the room's nests are gone nothing comes up that goes faster than `quick` pixels a second, and what does come goes at `pace` of its own.
 */
export interface Rattles { do: 'rattles'; at: [number, number][]; cover: string; first: number; every: number; shakes: number; looks: number; stays: number; many: number; hurts: number; twice: number; bluffs: number; near: number; nests?: boolean; sleeps?: boolean; gentle?: { gone: number; quick: number; pace: number }; sounds?: Noises & { /** It's hammered shut. */ shuts?: string } }
/** One that's not lying flat: which, what it's doing and for how much longer, the nest that's under it, and whether there's nobody there at all. */
export interface Up { at: number; is: 'rattles' | 'looks' | 'out' | 'banged'; left: number; nest?: number; bluff?: true; /** She did that. */ hard?: true; more: number }
export interface Floor { asleep: boolean; left: number; turn: number; up: Up[] }
export type Doing = Always<Rattles, Floor>;

export const shape = {
	at: list(list(number, 2), 2), cover: word, first: more, every: more, shakes: more, looks: more, stays: more, many: whole, hurts: share, twice: whole, bluffs: share, near: more, nests: maybe(flag), sleeps: maybe(flag), gentle: maybe(fields<NonNullable<Rattles['gentle']>>({ gone: whole, quick: more, pace: share })),
	sounds: maybe(fields<NonNullable<Rattles['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), shuts: maybe(word) }))
};
/** How near the middle of a cover something has to land to bang it shut, and how long before it's all the way up that already counts. */
const ON = 20, EARLY = 0.25;
/** How close two of them can be, and how close she can be to one that's chosen, or she'd have to go away from it first. */
const APART = 40, ROOM = 34;
/** Seconds between one coming up after another, how long one that's banged shut takes to settle, and how long after the first of two the other starts. */
const GAP = 0.45, SETTLES = 0.5, AFTER = 0.35;

const spot = ({ at }: Rattles, i: number): At => ({ x: at[i]![0], y: at[i]![1] });
const off = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

export const wrong = (_: FightContent, part: Rattles, r: Room | null): string[] => {
	if (!r) return ['covers go in a room, and not along a stretch of line.'];
	const all = part.at.map((_, i) => spot(part, i));
	return [
		...all.filter(({ x, y }) => x < CLEAR || x > r.width - CLEAR || y < r.top + 6 || y > r.bottom - 4).map(({ x, y }) => `the cover at ${x}, ${y} isn't on the floor.`),
		...all.filter((a, i) => all.some((b, k) => k < i && off(a, b) < APART)).map(({ x, y }) => `the cover at ${x}, ${y} is too close to another.`),
		...(part.nests && (r.nests?.from.length ?? 0) > part.at.length ? ['there are more nests than covers for them.'] : []),
		...(part.gentle && part.gentle.gone >= (r.nests?.from.length ?? 0) ? ['it goes easy on her until every nest is gone.'] : []),
		// Somebody who's only just dashed can still get to it.
		...(part.shakes + part.looks < DASH.lasts + 1 ? ["a dash she's just used wouldn't be back before it's too late."] : [])
	];
};
/** They do nothing to her. What comes out of them does. */
export const spares = true;
export const waits = true;
export const soon = (): number => Infinity;

/** Whether they're still going easy on her. */
const easy = (s: Sim, { gentle }: Rattles): boolean => !!gentle && s.fight.nests - nests(s).length < gentle.gone;
export const lets = (s: Sim, { part }: Doing, { behavior: b }: Enemy): boolean => !easy(s, part) || !('speed' in b) || b.speed <= part.gentle!.quick;
export const slows = (s: Sim, { part }: Doing, e: Growth): number => (easy(s, part) && !s.content.enemies[e.kind]!.rooted ? part.gentle!.pace : 1);
/** Nothing's there to go off at while they're all asleep. */
export const hushed = ({ now }: Doing): boolean => now.asleep;

export const begins = ({ first, sleeps }: Rattles): Floor => ({ asleep: !!sleeps, left: first, turn: 0, up: [] });
/** They've all gone back down while she was away. */
export const back = ({ part, now }: Doing): Floor => ({ ...now, left: part.first, up: [] });

/** Whether what's kept here for her to find is still here. */
const waiting = ({ content, run }: Sim): boolean => Object.entries(content.weapons).some(([id, w]) => w.from === run.at.station && !w.hidden && id !== run.weapon && !run.owns.includes(id));
const nests = ({ fight }: Sim): Growth[] => fight.growth.filter((e) => e.nest && e.health > 0);
/** How far below her one can be. On a small phone the bottom of the floor's off the screen while she's at the back wall. */
const BELOW = 48;
/** How far to her right. Past that it can be under the buttons. */
const RIGHT = 62;
/** The next one to go: near her, and not right under her. */
function choose(s: Sim, { part, now }: Doing): number | undefined {
	const p = s.fight.player, can = part.at.map((_, i) => i).filter((i) => !now.up.some((o) => o.at === i || off(spot(part, o.at), spot(part, i)) < part.near / 4)), far = (i: number) => off(spot(part, i), p);
	const good = can.filter((i) => far(i) > ROOM && far(i) < part.near && part.at[i]![1] - p.y < BELOW && part.at[i]![0] - p.x < RIGHT), last = can.sort((a, b) => far(a) - far(b));
	return good.length ? good[Math.floor(random(s.run) * good.length)] : last[0];
}
function stirs(s: Sim, here: Doing): void {
	const { part, now } = here, { run } = s;
	const down = part.nests ? nests(s).filter((e) => !now.up.some((o) => o.nest === e.id)) : [], two = ++now.turn >= part.twice;
	for (let k = 0; k < (two ? 2 : 1); k++) {
		const at = choose(s, here);
		if (at === undefined) return;
		const bluff = k > 0 && random(run) < part.bluffs, e = bluff ? undefined : down.splice(Math.floor(random(run) * down.length), 1)[0];
		now.up.push({ at, is: 'rattles', left: part.shakes + k * AFTER, more: bluff ? 0 : part.many, ...(e && { nest: e.id }), ...(bluff && { bluff }) });
		if (e) Object.assign(e, spot(part, at));
		noise(s, part.sounds?.warns, spot(part, at));
	}
}
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s;
	if (rests(fight)) { now.up = []; return; }
	if (part.nests) for (const e of nests(s)) if (!now.up.some((o) => o.nest === e.id && (o.is === 'looks' || o.is === 'out'))) e.under = true;
	if ((now.asleep = !!part.sleeps && waiting(s))) return;
	const blows = fight.happened.flatMap((h) => (h.type === 'pound' ? [h] : []));
	for (const o of now.up) {
		const at = spot(part, o.at), e = o.nest === undefined ? undefined : fight.growth.find((g) => g.id === o.nest && g.health > 0);
		o.left -= dt;
		// It counts as long as there's something to see in the gap.
		if ((o.is === 'looks' || (o.is === 'rattles' && o.left < EARLY)) && blows.some((b) => off(b, at) < ON)) {
			Object.assign(o, { is: 'banged', left: SETTLES, hard: true, more: 0 });
			noise(s, part.sounds?.shuts, at);
			say(s, { type: 'ring', ...at, reach: 40 });
			if (e) { delete e.under; hit(s, e, e.full * part.hurts, { touch: 'strike', place: true, from: at }); if (e.health > 0) e.under = true; }
			continue;
		}
		if (o.is === 'out' && ((o.nest !== undefined && !e) || (o.left <= 0 && !o.more))) { if (e) e.under = true; Object.assign(o, { is: 'banged', left: SETTLES }); noise(s, part.sounds?.over, at); continue; }
		if (o.left > 0) { if (o.is === 'out' && o.more > 0 && o.left < part.stays - (part.many - o.more + 1) * GAP) climbs(s, o, at); continue; }
		if (o.is === 'rattles') { Object.assign(o, { is: 'looks', left: part.looks }); if (e) { delete e.under; e.second = part.looks + 1; } noise(s, part.sounds?.comes, at); }
		else if (o.is === 'looks') { if (o.bluff) { Object.assign(o, { is: 'banged', left: SETTLES }); noise(s, part.sounds?.over, at); } else Object.assign(o, { is: 'out', left: e ? part.stays : part.many * GAP + GAP }); }
		else if (o.is === 'out') climbs(s, o, at);
	}
	now.up = now.up.filter((o) => o.is !== 'banged' || o.left > 0);
	if (now.up.length) { now.left = part.every; return; }
	if ((now.left -= dt) <= 0) stirs(s, here);
}
/** One more comes up after it, in front of it or to one side. */
function climbs(s: Sim, o: Up, { x, y }: At): void {
	o.more--;
	const kind = roomy(s) ? pick(s.run, mix(s)) : undefined;
	if (kind) bring(s, kind, x + (o.more % 2 ? -18 : 18), y + 8, { stun: 0.4 });
}

/** Whether something landing on it so many seconds from now would bang it shut. */
const open = (part: Rattles, o: Up, then: number): boolean => { const left = o.left - then; return o.is === 'looks' ? left > 0 : o.is === 'rattles' && left < EARLY && left > -part.looks; };
/** The ones worth hitting that many seconds from now, and how much that does. */
export const targets = (s: Sim, then: number): (At & { does: number })[] => s.fight.does.flatMap((h) => (h.part.do !== 'rattles' ? [] : (h as Doing).now.up.filter((o) => !o.bluff && open((h as Doing).part, o, then)).map((o) => { const part = (h as Doing).part, e = s.fight.growth.find((g) => g.id === o.nest); return { ...spot(part, o.at), does: e ? Math.min(e.health, e.full * part.hurts) : 6 }; })));
export { ON };

/** With something heavy, a dash away from one that's stirring, to either side. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const slam = heavy(s), p = s.fight.player;
	if (!slam || rests(s.fight)) return [];
	const long = SPEED.dash * (DASH.lasts + STEP) + ahead(s, slam);
	return now.up.flatMap((o) => (o.bluff || o.is === 'out' || o.is === 'banged' ? [] : [-1, 1].map((way) => ({ x: spot(part, o.at).x + way * long, y: spot(part, o.at).y, hits: true as const, left: o.left + (o.is === 'rattles' ? part.looks : 0) - 0.3 })).filter(({ x }) => x > 16 && x < s.fight.width - 16).sort((a, b) => off(a, p) - off(b, p)).slice(0, 1)));
}
