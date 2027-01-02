import { maybe, more, sounds, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { frozen, hit, noise, say } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';

type At = { x: number; y: number };
/**
 * Something she can play a note on, from in front of it: any of the room's own things that's a `thing`. The note goes out as far as `reach`
 * and throws growth back with this much of a push. Whatever has a nest behind it goes into that instead. It takes `slams` off them both, and
 * then the nest's jammed for `jams` seconds: nothing comes out of it and it doesn't spit. So it's worth waiting until a few of them are in between. It dies away over `rests` seconds, and then she can play it again.
 * Once the lights are on it's only a piano, and she can play it whenever she likes. So is anything at home, if she's brought it back.
 */
export interface Plays { do: 'plays'; thing: string; reach: number; pushes: number; slams: number; jams: number; rests: number; /** What's on the button that plays it. */ button: string; /** What she's told the first time she does. */ hint?: string; sounds?: Noises }
/** Each note that's still going: where it's from, for how long, who it's thrown already, which of those are on the way into a nest, and the nests that's jammed. */
export interface Playing { notes: { x: number; y: number; age: number; thrown: number[]; flies: { id: number; to: number }[]; jammed: number[] }[] }
export type Doing = Always<Plays, Playing>;

export const shape = { thing: word, reach: more, pushes: more, slams: more, jams: more, rests: more, button: word, hint: maybe(word), sounds };
export const wrong = (_: FightContent, { thing }: Plays, r: Room | null): string[] => (!r ? ['it\'s something in a room, and not a stretch of line.'] : r.things.some((t) => t.thing === thing) ? [] : [`there's no ${thing} in there to play.`]);
/** It never does anything to her. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far past each end of it she can play it from, how far in front, and how far behind that. */
export const NEAR = { wide: 14, deep: 28, up: 4 };
/** How fast a note goes out. */
export const FAST = 420;
/** How far off straight back a nest can be and still have growth go into it, as a cosine. */
const TURNS = 0.6;
/** What's thrown loses this much of its speed each second, and one going slower than `least` isn't going to get there. */
const SLOWS = 6, LEAST = 50;
/** How fast whatever's been spat goes back out. */
const SPITS = 150;
/** How soon she can play again with nothing left to throw. */
const AGAIN = 1.2;
/** How many have to be on their way into a nest before a bot plays it, and before it goes over there. */
const WORTH = 3, WALKS = 2;

const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
export const played = ({ fight }: Pick<Sim, 'fight'>, { thing }: Plays): ThingHere[] => fight.things.filter((t) => t.kind === thing);
/** The note it's still playing, if it is, and the last if there's more than one. */
export const going = ({ now }: Doing, t: At): Playing['notes'][number] | undefined => now.notes.filter((n) => n.x === t.x && n.y === t.y).at(-1);
const nests = ({ content, fight }: Pick<Sim, 'content' | 'fight'>): Growth[] => fight.growth.filter((e) => e.health > 0 && !e.asleep && content.enemies[e.kind]!.rooted);
const moves = (s: Pick<Sim, 'content' | 'fight'>, e: Growth): boolean => e.health > 0 && !e.asleep && !e.flung && e.rides === undefined && !s.content.enemies[e.kind]!.rooted && !aloft(s, e);
/** The nest it'd go into if it was thrown away from here: the nearest that's more or less behind it. */
export function behind(s: Pick<Sim, 'content' | 'fight'>, { reach }: Plays, from: At, e: Growth): Growth | undefined {
	const d = Math.max(1, far(e, from)), near = (n: Growth) => far(n, e);
	return nests(s).filter((n) => { const l = Math.max(1, near(n)); return l < reach && ((n.x - e.x) * (e.x - from.x) + (n.y - e.y) * (e.y - from.y)) / (l * d) > TURNS; }).sort((a, b) => near(a) - near(b))[0];
}
/** Everybody a note from here would send into a nest, and which one. */
export const lined = (s: Pick<Sim, 'content' | 'fight'>, part: Plays, from: At): { e: Growth; nest: Growth }[] => s.fight.growth.flatMap((e) => { const nest = moves(s, e) && far(e, from) < part.reach ? behind(s, part, from, e) : undefined; return nest ? [{ e, nest }] : []; });

export const begins = (): Playing => ({ notes: [] });
/** It goes on dying away while she's out of the room. */
export const back = ({ part, now: { notes } }: Doing, away: number, now: ReadonlyMap<number, number>): Playing => {
	const are = (ids: number[]) => ids.flatMap((id) => now.get(id) ?? []);
	return { notes: notes.map((n) => ({ ...n, age: n.age + away, thrown: are(n.thrown), flies: [], jammed: are(n.jammed) })).filter((n) => n.age < part.rests) };
};
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight, content } = s, size = (e: Growth) => content.enemies[e.kind]!.size;
	if (frozen(fight)) return;
	for (const n of now.notes) {
		const was = n.age * FAST, out = Math.min(part.reach, was + dt * FAST);
		n.age += dt;
		if (rests(fight)) continue;
		if (was < part.reach) {
			for (const e of fight.growth) {
				const d = Math.max(1, far(e, n));
				if (d > out || n.thrown.includes(e.id) || !moves(s, e)) continue;
				const nest = behind(s, part, n, e), to = nest ?? { x: e.x + (e.x - n.x), y: e.y + (e.y - n.y) }, l = Math.max(1, far(to, e)), fast = nest ? Math.max(part.pushes, l * SLOWS + LEAST) : part.pushes;
				Object.assign(e, { vx: (to.x - e.x) / l * fast, vy: (to.y - e.y) / l * fast, thrown: true, stun: Math.max(e.stun, 0.6) });
				n.thrown.push(e.id);
				if (nest) n.flies.push({ id: e.id, to: nest.id });
			}
			for (const b of fight.spits) { const d = Math.max(1, far(b, n)); if (d <= out && d > was - 20) Object.assign(b, { vx: (b.x - n.x) / d * SPITS, vy: (b.y - n.y) / d * SPITS }); }
		}
		n.flies = n.flies.filter(({ id, to }) => {
			const e = fight.growth.find((g) => g.id === id), nest = fight.growth.find((g) => g.id === to);
			if (!e || !nest || e.health <= 0 || nest.health <= 0 || Math.hypot(e.vx, e.vy) < LEAST) return false;
			if (far(nest, e) > size(nest) + size(e) + 3) return true;
			Object.assign(e, { vx: 0, vy: 0, thrown: false });
			for (const g of [nest, e]) hit(s, g, part.slams, { touch: 'strike', place: true });
			nest.stun = Math.max(nest.stun, part.jams);
			if (!n.jammed.includes(to)) n.jammed.push(to);
			say(s, { type: 'slam', id: e.id, kind: e.kind, x: e.x, y: e.y });
			return false;
		});
	}
	now.notes = now.notes.filter((n) => { const on = n.age < part.rests; if (!on && !rests(fight)) noise(s, part.sounds?.over, n); return on; });
}
/** Somebody in the air isn't stuck. */
export const leads = (e: Growth, { now }: Doing): boolean => now.notes.some((n) => n.flies.some(({ id }) => id === e.id));

/** She can play one that isn't still going, from anywhere along the front of it. */
export const offers = (s: Sim, here: Doing): At | null => { const { x, y } = s.fight.player, lit = s.fight.lights === 'on' || s.fight.kind === 'home'; return (rests(s.fight) && !lit) || s.fight.over ? null : played(s, here.part).find((t) => (lit ? (going(here, t)?.age ?? AGAIN) >= AGAIN : !going(here, t)) && Math.abs(x - t.x) < t.size + NEAR.wide && y > t.y - NEAR.up && y < t.y + NEAR.deep) ?? null; };
export function pressed(s: Sim, here: Doing): void {
	const t = offers(s, here);
	if (!t) return;
	here.now.notes.push({ x: t.x, y: t.y, age: 0, thrown: [], flies: [], jammed: [] });
	noise(s, here.part.sounds?.comes, t);
}
export const worth = (s: Sim, here: Doing): boolean => { const t = offers(s, here); return !!t && lined(s, here.part, t).length >= WORTH; };
export function helps(s: Sim, here: Doing): Help[] {
	const { player: p } = s.fight;
	return rests(s.fight) ? [] : played(s, here.part).filter((t) => !going(here, t) && lined(s, here.part, t).length >= WALKS).sort((a, b) => far(a, p) - far(b, p)).map((t) => ({ x: t.x, y: t.y + 12, left: Infinity, wide: 16 }));
}
