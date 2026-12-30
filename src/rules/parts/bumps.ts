import { amount, each, fields, flag, maybe, more, whole, word } from '../../content/shape.ts';
import type { FightContent } from '../content.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, hit, noise, say } from '../hits.ts';
import { type Always, type Noises, warned } from '../parts.ts';
import type { Sim, ThingHere } from '../state.ts';
import { WALL } from '../surroundings.ts';

/** `things` that throw back whatever touches them, with this much of a push, and then rest for `rests` seconds. It takes `damage` off growth and nothing off her: she's only off her feet for `her` seconds. One that's `up` throws toward the back wall, and the rest throw straight back the way it came. Every throw scores, growth that dies scores `dies`, and growth that goes `out` of an open door scores that. For every `gives` of it there's a cell. A jolt has them all out for `tilts` seconds, and nothing scores until they're back. */
export interface Bumps { do: 'bumps'; things: Record<string, Bumper>; rests: number; her: number; dies: number; out: number; gives: number; says?: string; tilts: number; tilt?: string; sounds?: Noises & { gives?: string } }
interface Bumper { pushes: number; damage: number; scores: number; up?: boolean }
/** Which of them are resting, by where they are, and for how much longer. The score, and how much longer they're all out. */
export interface Bumping { hit: { x: number; y: number; left: number }[]; score: number; tilt: number; /** What it gave her hasn't been said yet, because she was being warned of something else. */ owes?: boolean }
export type Doing = Always<Bumps, Bumping>;
type At = { x: number; y: number };

export const shape = {
	things: each(fields<Bumper>({ pushes: more, damage: amount, scores: amount, up: maybe(flag) })), rests: more, her: more, dies: amount, out: amount, gives: whole, says: maybe(word), tilts: more, tilt: maybe(word),
	sounds: maybe(fields<NonNullable<Bumps['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), gives: maybe(word) }))
};
export const wrong = (c: FightContent, { things }: Bumps): string[] => Object.keys(things).filter((id) => !Object.hasOwn(c.things, id)).map((id) => `"${id}" throws people back, and there's no content/things/${id}.json.`);

/** How far past its own edge one can feel anybody, how hard she's thrown next to growth, and how long growth is off its feet. */
const NEAR = 6, HER = 0.62, STUNS = 0.4;
/** How hard a jolt has to be to tilt it. */
const JOLT = 0.55;

export const bumpers = ({ fight }: Pick<Sim, 'fight'>, { things }: Bumps): (ThingHere & { does: Bumper })[] => fight.things.flatMap((t) => { const does = things[t.kind]; return does ? [{ ...t, does }] : []; });
/** Whether it was hit a moment ago. */
export const resting = ({ now }: Doing, { x, y }: At): boolean => now.hit.some((h) => h.x === x && h.y === y);
const over = ({ fight }: Pick<Sim, 'fight'>): boolean => fight.over === 'lit' || fight.lights === 'on';

/** Nothing she can't walk off, but she'd be thrown. */
export const soon = (s: Sim, here: Doing, at: At): number => (over(s) || here.now.tilt > 0 ? Infinity : bumpers(s, here.part).some((t) => !resting(here, t) && apart(at, t) < t.size + NEAR) ? 0 : Infinity);

export const begins = (): Bumping => ({ hit: [], score: 0, tilt: 0 });
export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player;
	for (const h of now.hit) h.left -= dt;
	now.hit = now.hit.filter((h) => h.left > 0);
	now.tilt = Math.max(0, now.tilt - dt);
	if (over(s)) return;
	if (fight.lurch > JOLT) {
		if (now.tilt <= 0) { noise(s, part.sounds?.over, p); if (part.tilt && !warned(fight)) say(s, { type: 'voice', says: part.tilt, x: p.x, y: p.y }); }
		now.tilt = part.tilts;
	}
	if (now.owes && part.says && !warned(fight)) { say(s, { type: 'voice', says: part.says, x: p.x, y: p.y }); now.owes = false; }
	if (now.tilt > 0) return;
	for (const t of bumpers(s, part)) {
		if (resting(here, t)) continue;
		const { pushes, damage, scores, up } = t.does, to = (who: At): At => { const d = Math.max(1, apart(who, t)); return up ? { x: (who.x - t.x) / d * pushes * 0.2, y: -pushes } : { x: (who.x - t.x) / d * pushes, y: (who.y - t.y) / d * pushes }; };
		const all = fight.growth.filter((e) => { const { rooted, size } = content.enemies[e.kind]!; return e.health > 0 && !rooted && !e.asleep && !e.flung && !aloft(s, e) && apart(e, t) < t.size + size + NEAR; });
		const her = p.dashing <= 0 && p.thrown <= 0 && !fight.over && apart(p, t) < t.size + NEAR;
		if (!all.length && !her) continue;
		for (const e of all) { const { x, y } = to(e); Object.assign(e, { vx: x, vy: y, thrown: true, stun: Math.max(e.stun, STUNS) }); hit(s, e, damage, { place: true }); }
		if (her) { const { x, y } = to(p); Object.assign(p, { vx: x * HER, vy: y * HER, thrown: part.her }); }
		now.hit.push({ x: t.x, y: t.y, left: part.rests });
		noise(s, part.sounds?.comes, t);
		add(s, here, scores, t);
	}
}
/** What it adds up to, and what comes of that. */
function add(s: Sim, { part, now }: Doing, many: number, at: At): void {
	const { fight } = s, was = Math.floor(now.score / part.gives);
	now.score += many;
	if (Math.floor(now.score / part.gives) === was) return;
	fight.hearts.push({ x: clamp(at.x, WALL + 10, fight.width - WALL - 10), y: clamp(at.y + 14, fight.top + 14, fight.bottom - 4), left: 12 });
	noise(s, part.sounds?.gives, at);
	now.owes = true;
}
/** Whatever's gone in this moment, whoever's doing it was. */
export function counts(s: Sim, here: Doing): void {
	if (here.now.tilt > 0) return;
	for (const h of [...s.fight.happened]) if (h.type === 'die' || h.type === 'out') add(s, here, h.type === 'out' ? here.part.out : here.part.dies, h);
}
