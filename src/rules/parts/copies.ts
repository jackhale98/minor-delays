import { more, some, sounds, word } from '../../content/shape.ts';
import type { FightContent } from '../content.ts';
import { bring } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, noise, say, wake } from '../hits.ts';
import type { Always, Noises } from '../parts.ts';
import type { Growth, Sim, ThingHere } from '../state.ts';

/** A `thing` that copies whoever stands at it for as long as it `takes`, and then `rests`. Growth with more health than `fits` when it's whole is too big for it. Growth comes away twice: there's another, with this `share` of its health. What comes out for her is a picture of her, `prints`, and growth goes for that for as long as it `lasts`. Growth this near, `draws`, goes to have a turn. Each time, whatever's within its `reach` is dazzled for `stuns` seconds, and a jolt sets it off by itself. */
export interface Copies { do: 'copies'; thing: string; fits: number; draws: number; takes: number; rests: number; share: number; prints: string; lasts: number; reach: number; stuns: number; sounds?: Noises }
/** How long until it's ready. Who's at it, which is 0 for her, and how much longer they have to be. Who's on their way to it, and who's had a go or came out of it. */
export interface Copier { rests: number; by: number | null; left: number; next: number | null; been: number[]; /** Which of them are copies. */ made: number[] }
export type Doing = Always<Copies, Copier>;
type At = { x: number; y: number };

export const shape = { thing: word, fits: more, draws: more, takes: more, rests: more, share: some, prints: word, lasts: more, reach: more, stuns: more, sounds };
export const wrong = (c: FightContent, { thing, prints }: Copies): string[] => [thing, prints].filter((id) => !Object.hasOwn(c.things, id)).map((id) => `it copies with "${id}", and there's no content/things/${id}.json.`);
/** It never does anything to her itself. */
export const spares = true;
export const soon = (): number => Infinity;

/** How far in front of it to stand, and how near that is near enough. How hard a jolt sets it off, and how far to the side what's printed comes out. */
const AT = { front: 9, near: 11 }, JOLT = 0.55, OUT = 30;

export const machine = ({ fight }: Pick<Sim, 'fight'>, { thing }: Copies): ThingHere | undefined => fight.things.find((t) => t.kind === thing);
/** Where whoever's being copied stands. */
export const front = (t: ThingHere): At => ({ x: t.x, y: (t.box ? t.box[3] : t.y + t.size) + AT.front });
const would = (s: Sim, { part, now }: Doing, e: Growth): boolean => { const { rooted, harmless, health } = s.content.enemies[e.kind]!; return !rooted && !harmless && health <= part.fits && e.health > 0 && !e.asleep && !e.got && e.stun <= 0 && e.stage === 0 && !aloft(s, e) && !now.been.includes(e.id); };

export const begins = (): Copier => ({ rests: 0, by: null, left: 0, next: null, been: [], made: [] });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, t = machine(s, part), p = fight.player;
	for (const all of ['been', 'made'] as const) now[all] = now[all].filter((id) => fight.growth.some((e) => e.id === id));
	if (!t) { now.by = now.next = null; return; }
	const spot = front(t), at = (who: At) => apart(who, spot) < AT.near;
	/** It goes off, for whoever's looking. */
	const flash = () => {
		noise(s, part.sounds?.comes, t);
		say(s, { type: 'flash', x: t.x, y: t.y, size: part.reach });
		for (const e of fight.growth) if (e.health > 0 && !aloft(s, e) && apart(e, t) < part.reach) { wake(s, e); e.stun = Math.max(e.stun, part.stuns); }
		Object.assign(now, { by: null, next: null, rests: part.rests });
	};
	if ((now.rests = Math.max(0, now.rests - dt)) > 0) return;
	if (fight.lurch > JOLT) return flash();
	const inLine = fight.growth.filter((e) => would(s, here, e)).sort((a, b) => apart(a, spot) - apart(b, spot)), one = inLine.find((e) => e.id === now.by) ?? null;
	// Whoever was there first has it until they walk off.
	if (now.by === 0 ? !at(p) || p.thrown > 0 : now.by !== null && !(one && at(one))) now.by = null;
	if (now.by === null) {
		const first = inLine[0];
		now.by = at(p) && !fight.bait && !fight.over && p.dashing <= 0 ? 0 : first && at(first) ? first.id : null;
		now.next = first && !fight.over && apart(first, spot) < part.draws && apart(first, spot) < apart(first, p) ? first.id : null;
		if (now.by === null) return;
		now.left = part.takes;
		noise(s, part.sounds?.warns, t);
	}
	if ((now.left -= dt) > 0) return;
	const side = t.x > fight.width / 2 ? -1 : 1, out = { x: clamp(spot.x + side * OUT, 16, fight.width - 16), y: spot.y }, whose = now.by;
	if (whose === 0) { flash(); fight.bait = { ...out, left: part.lasts, copy: part.prints }; return; }
	const e = fight.growth.find((o) => o.id === whose)!;
	flash();
	const other = bring(s, e.kind, out.x, out.y, { twist: e.twist, stun: part.stuns, face: e.face }, 0);
	other.health = other.full *= part.share;
	now.been.push(e.id, other.id);
	now.made.push(other.id);
}
/** To the front of it, whichever side of it it's coming from. */
export const wants = (s: Sim, here: Doing, e: Growth): At | null => { const t = here.now.next === e.id && would(s, here, e) ? machine(s, here.part) : undefined; return t ? front(t) : null; };
/** Still while the light goes across. */
export const walks = (s: Sim, here: Doing, e: Growth): [number, number] | null => (here.now.by === e.id && would(s, here, e) ? [0, 0] : null);
/** At the front of it whenever it's ready, for as long as there's anything that would go for a picture of her. */
export const helps = (s: Sim, { part, now }: Doing) => { const t = now.rests <= 0 && !s.fight.bait && s.fight.growth.length > 2 && machine(s, part); return t ? [{ ...front(t), left: Infinity }] : []; };
export const leads = (e: Growth, { now }: Doing): boolean => now.by === e.id;
