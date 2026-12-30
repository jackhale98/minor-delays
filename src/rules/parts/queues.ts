import { list, maybe, more, number, sounds, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { aloft } from '../habits.ts';
import { apart, noise, say } from '../hits.ts';
import { type Always, type Noises, warned } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { place } from '../surroundings.ts';

/** Growth lines up to be seen, and it's one at a time. The line goes back from its front through these corners, with one every `each` pixels and no more than `most`. Whoever's at the front is called every so many seconds, and comes for her. Hit one and it comes without being called. If it has ropes, every one of its `posts` in the room holds them up: knock one over and they all come, and it `says` so. The posts are up again `after` so many seconds. */
export interface Queues { do: 'queues'; line: number[][]; each: number; most: number; calls: number; posts?: string; after: number; says?: string; sounds?: Noises }
/** Who's in line, from the front: whether it's got to its place, and how much health it had. Who has been already. How long until the next is called, what number that is, and where the posts go. `down` is how long until they're up again, if they aren't. */
export interface Line { waits: { id: number; there: boolean; had: number }[]; been: number[]; next: number; number: number; posts: At[]; down: number }
export type Doing = Always<Queues, Line>;
type At = { x: number; y: number };

export const shape = { line: list(list(number, 2), 2), each: more, most: whole, calls: more, posts: maybe(word), after: more, says: maybe(word), sounds };
export const wrong = (c: FightContent, { line, each, most, posts }: Queues, room: Room | null): string[] => [
	...(!room ? ['a line goes in a room, and not along a stretch of line.'] : line.some(([x = 0, y = 0]) => x < 14 || x > room.width - 14 || y < room.top + 4 || y > room.bottom) ? ['its line runs off the floor.'] : []),
	...(long(line) < (most - 1) * each ? [`there isn't room for ${most} in its line.`] : []),
	...(!posts ? [] : !Object.hasOwn(c.things, posts) ? [`its ropes hang from "${posts}", and there's no content/things/${posts}.json.`] : room && room.things.filter((t) => t.thing === posts).length < 2 ? [`its ropes need two of its ${posts} to hang between.`] : [])
];
/** It never does anything to her itself. */
export const spares = true;
export const soon = (): number => Infinity;

/** How long before it comes for her its number's up, and how soon that can be once somebody's at the front. How fast anything that hardly walks goes to its place, and how far it can be shoved before it's lost it. */
const TELLS = 0.8, FIRST = 1.4, PACE = 48, LOST = 14;

const legs = (line: number[][]) => line.slice(1).map((to, i) => ({ from: line[i]!, to, far: Math.hypot(to[0]! - line[i]![0]!, to[1]! - line[i]![1]!) }));
const long = (line: number[][]): number => legs(line).reduce((sum, l) => sum + l.far, 0);
/** Where whoever's this far back stands. */
export function spotOf({ line, each }: Queues, i: number): At {
	let left = i * each;
	for (const { from, to, far } of legs(line)) { if (left <= far) { const t = left / (far || 1); return { x: from[0]! + (to[0]! - from[0]!) * t, y: from[1]! + (to[1]! - from[1]!) * t }; } left -= far; }
	const [x, y] = line.at(-1)!;
	return { x: x!, y: y! };
}
/** Whether it's in its place in the line, and whether its number's up. */
export const waiting = ({ now }: Doing, e: Growth): 'waits' | 'called' | null => { const i = now.waits.findIndex((o) => o.id === e.id); return i < 0 || !now.waits[i]!.there ? null : i === 0 && now.next < TELLS ? 'called' : 'waits'; };
const would = (s: Sim, e: Growth): boolean => { const { rooted, size } = s.content.enemies[e.kind]!; return !rooted && size < 20 && e.health > 0 && !e.asleep && !e.got && e.stage === 0 && !aloft(s, e); };

export const begins = ({ calls }: Queues): Line => ({ waits: [], been: [], next: calls, number: 1, posts: [], down: 0 });
export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, alive = new Map(fight.growth.map((e) => [e.id, e])), up = fight.things.filter((t) => t.kind === part.posts);
	if (!now.posts.length) now.posts = up.map(({ x, y }) => ({ x, y }));
	now.been = now.been.filter((id) => alive.has(id));
	const leaves = (id: number) => { now.waits = now.waits.filter((o) => o.id !== id); now.been.push(id); };
	if (now.down > 0) {
		if ((now.down -= dt) > 0) return;
		for (const at of now.posts) if (!up.some((t) => apart(t, at) < 1)) place(s, part.posts!, at.x, at.y);
		return;
	}
	if (up.length < now.posts.length) {
		noise(s, part.sounds?.over, now.posts.find((at) => !up.some((t) => apart(t, at) < 1))!);
		if (part.says && now.waits.length && !warned(fight)) say(s, { type: 'voice', says: part.says, x: fight.player.x, y: fight.player.y });
		for (const { id } of [...now.waits]) leaves(id);
		now.down = part.after;
		return;
	}
	for (const [i, o] of [...now.waits].entries()) {
		const e = alive.get(o.id);
		if (!e || !would(s, e) || (e.health < o.had - 0.01 && e.rusting <= 0) || (o.there && apart(e, spotOf(part, i)) > part.each + LOST)) { leaves(o.id); continue; }
		o.had = e.health;
	}
	// Whoever's nearer goes first, if the one in front of it isn't there yet.
	for (let i = 0; i + 1 < now.waits.length; i++) { const [a, b] = [now.waits[i]!, now.waits[i + 1]!], to = spotOf(part, i); if (!a.there && apart(alive.get(b.id)!, to) < apart(alive.get(a.id)!, to)) { now.waits[i] = b; now.waits[i + 1] = a; } }
	const [front] = now.waits, before = now.next;
	now.next = front?.there ? now.next - dt : Math.max(now.next, FIRST);
	if (before >= TELLS && now.next < TELLS) { now.number++; noise(s, part.sounds?.comes, alive.get(front!.id)!); }
	if (now.next <= 0) { leaves(front!.id); now.next = part.calls; }
	if (fight.over) return;
	for (const e of fight.growth) if (now.waits.length < part.most && would(s, e) && e.stun <= 0 && !now.been.includes(e.id) && !now.waits.some((o) => o.id === e.id)) now.waits.push({ id: e.id, there: false, had: e.health });
}

/** To its place, and up one as the line moves. */
export function walks(s: Sim, { part, now }: Doing, e: Growth, dt: number): [number, number] | null {
	const i = now.waits.findIndex((o) => o.id === e.id);
	if (i < 0 || !would(s, e)) return null;
	const o = now.waits[i]!, to = spotOf(part, i), d = apart(e, to), { behavior } = s.content.enemies[e.kind]!, pace = Math.min(d / dt, Math.max(PACE, 'speed' in behavior ? behavior.speed : 0));
	if (d < 1.5) { o.there = true; const ahead = i ? spotOf(part, i - 1) : { x: part.line[0]![0]! * 2 - part.line[1]![0]!, y: to.y }; if (ahead.x !== to.x) e.face = ahead.x < to.x ? -1 : 1; }
	return d < 0.01 ? [0, 0] : [(to.x - e.x) / d * pace, (to.y - e.y) / d * pace];
}
export const leads = (e: Growth, { now }: Doing): boolean => now.waits.some((o) => o.id === e.id);
