import { fields, flag, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { spawn } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, clamp, hit, idle, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

/** One of the pieces: what it is on the belt, and what comes out if it's the one that's missing. `blind` is whether that can't see where she is, so it goes along in a straight line until it meets a wall. */
export interface Piece { enemy: string; without: string; blind?: boolean }
/**
 * A belt runs along the back wall to the left, `from` where things get on it to where a machine ends, at `to`. Growth comes down the belt in `pieces`, one set at a
 * time, at this `speed`, `row` pixels down the room and this `gap` apart. The machine `takes` a while over them, and then `whole` comes out of it, at
 * `out`. If one of them's been shot off the belt, that one's `without` comes out, and with any more than that gone nothing does. It waits `every` seconds
 * for the next set, and for as long as there are this `most` about. `belt` and `press` are the room's own things that it's all drawn on.
 * The first of the `first` set is that far along as she comes in.
 * There's a line on the floor in front of the belt, at `line`. Over it, she aims at what's on the belt before anything else, and below it she never does.
 * One that can't see drives into whatever's in its way, and does it `rams` damage.
 */
export interface Makes { do: 'makes'; pieces: Piece[]; whole: string; belt?: string; press?: string; from: number; to: number; out: { x: number; y: number }; row: number; speed: number; gap: number; takes: number; every: number; most: number; first: number; line: number; rams: number; sounds?: Noises & { rams?: string } }
/** Which one's on the belt, whose it is, or null once it's gone in. */
export interface Lot { x: number; ids: (number | null)[]; in: boolean[] }
/** The set on the belt. The seconds until the machine's done with what's in it, or else until the next set. What it made, and which way the ones that can't see are going. */
export interface Made { set: Lot | null; works: number | null; rests: number; /** Whether anything came out the last time, and how long ago. */ last?: 'made' | 'jammed'; ago: number; made: { id: number; way?: [number, number]; /** How long before it hits anything else. */ dazed?: number }[] }
export type Doing = Always<Makes, Made>;

export const shape = {
	pieces: list(fields<Piece>({ enemy: word, without: word, blind: maybe(flag) }), 2), whole: word, belt: maybe(word), press: maybe(word), from: more, to: more, out: fields<Makes['out']>({ x: number, y: number }), row: more, speed: more, gap: more, takes: more, every: more, most: whole, first: more, line: more, rams: more, sounds: maybe(fields<NonNullable<Makes['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), rams: maybe(word) }))
};
/** Nothing it does is to her. What it makes is another matter. */
export const spares = true;
/** What it lets in waits as well, when everything's stopped. */
export const waits = true;
export const soon = (): number => Infinity;

/** How long it takes one to be itself once it's out. How far in front of the belt to stand, how much longer it takes than it should, how late is too late to start, and how long before that she can wait for it to get to her. */
const OUT = 0.7, AT = { front: 10, slow: 1.3, late: 0.6, waits: 1.8 };
/** How much stopping beside a piece does to it, more or less, and how much she does every second after that. */
const HITS = { first: 8, then: 3 };

/** How near is into it, against how big they both are, how hard that sends it, and how long before it can do it again. */
const RAM = { reach: 0.95, push: 160, again: 0.5 };
/** How far apart two of what it makes keep, side by side, how much farther off one in front of the other counts as, and how fast they get there. Any nearer and they look like one. */
const ROOM = { by: 30, deep: 2, pace: 34 };

export const wrong = (c: FightContent, part: Makes, r: Room | null): string[] => {
	if (!r) return ['a belt goes in a room, and not along a stretch of line.'];
	const all = [part.whole, ...part.pieces.flatMap((o) => [o.enemy, o.without])];
	return [
		...all.filter((id) => !c.enemies[id]).map((id) => `it makes "${id}", and there's no content/enemies/${id}.json.`),
		...part.pieces.filter(({ enemy }) => c.enemies[enemy] && !(c.enemies[enemy]!.rooted && c.enemies[enemy]!.harmless)).map(({ enemy }) => `its ${enemy} has to be rooted and harmless, or it wouldn't stay on the belt.`),
		...[part.belt, part.press].filter((id) => id && !r.things.some((o) => o.thing === id)).map((id) => `it needs "${id}" to be one of the room's things.`),
		...(part.to < WALL || part.from > r.width - WALL || part.from - part.to < part.gap * part.pieces.length ? ['its machine leaves no room for a belt.'] : []),
		...(part.line < part.row + AT.front || part.line > r.bottom ? ['there\'s nowhere to stand between the belt and its line.'] : []),
		...(part.first > part.from ? ['its first set is past the end of the belt.'] : []),
		...(part.row < r.top || part.out.y < part.row || part.out.y > r.bottom || part.out.x < WALL || part.out.x > r.width - WALL ? ['what it makes comes out somewhere that isn\'t the floor.'] : [])
	];
};

export const begins = ({ first }: Makes, lit: boolean): Made => ({ set: lit ? null : { x: first, ids: [], in: [] }, works: null, rests: 0, ago: 0, made: [] });

const find = ({ fight }: Pick<Sim, 'fight'>, id: number | null | undefined): Growth | undefined => fight.growth.find((e) => e.id === id && e.health > 0);
/** Where each piece of a set is along the belt. */
export const along = ({ gap }: Makes, set: Lot, i: number): number => set.x + i * gap;
/** Which of the pieces have been shot off it. */
export const missing = (s: Pick<Sim, 'fight'>, set: Lot): number[] => set.ids.flatMap((id, i) => (set.in[i] || find(s, id) ? [] : [i]));

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here;
	const { fight } = s, done = rests(fight) || !!fight.over;
	now.made = now.made.filter(({ id }) => find(s, id));
	knows(s, here);
	// It starts with a set on it, unless she's back and there are plenty about already.
	if (!now.set?.ids.length && now.works === null && now.made.length >= part.most) now.set = null;
	now.ago += dt;
	if (done) { now.set = null; now.works = null; return; }
	// One can go up and take the next with it.
	for (const o of now.made) { const e = o.way && find(s, o.id); if (e) turns(s, here, o, e, dt); }
	spread(s, now, dt);
	if (now.works !== null) {
		if ((now.works -= dt) > 0) return;
		const gone = missing(s, now.set!), { x, y } = part.out, kind = gone.length === 0 ? part.whole : gone.length === 1 ? part.pieces[gone[0]!]!.without : null;
		Object.assign(now, { set: null, works: null, rests: part.every, last: kind ? 'made' : 'jammed', ago: 0 });
		if (!kind) return noise(s, part.sounds?.over, part.out);
		const e = spawn(s, kind, x, y, { stun: OUT }), angle = (0.15 + random(s.run) * 0.7) * Math.PI;
		now.made.push({ id: e.id, ...(gone.length && part.pieces[gone[0]!]!.blind && { way: [Math.cos(angle), Math.sin(angle)] as [number, number] }) });
		return noise(s, part.sounds?.comes, part.out);
	}
	if (!now.set) {
		if (now.made.length >= part.most || (now.rests -= dt) > 0) return;
		now.set = { x: part.from, ids: [], in: [] };
	}
	const { set } = now;
	// Each comes in as it gets to the end of the belt.
	for (const [i, { enemy }] of part.pieces.entries()) if (set.ids[i] === undefined && along(part, set, i) <= part.from) { set.ids[i] = spawn(s, enemy, along(part, set, i), part.row).id; set.in[i] = false; }
	set.x -= part.speed * dt;
	for (const [i, id] of set.ids.entries()) {
		const e = find(s, id), x = along(part, set, i);
		if (e && x <= part.to) { set.in[i] = true; set.ids[i] = null; fight.growth.splice(fight.growth.indexOf(e), 1); } else if (e) Object.assign(e, { x, y: part.row, vx: 0, vy: 0, stun: 0 });
	}
	if (along(part, set, part.pieces.length - 1) > part.to) return;
	now.works = part.takes;
	noise(s, part.sounds?.warns, part.out);
}

/** She can go out and come back, and the room keeps its growth while the belt starts again. What was on it is gone, and whatever it's made still counts. */
function knows(s: Sim, { part, now }: Doing): void {
	const { fight } = s, belt = part.pieces.map((o) => o.enemy), made = [part.whole, ...part.pieces.map((o) => o.without)];
	for (const e of [...fight.growth]) {
		if (belt.includes(e.kind) && !now.set?.ids.includes(e.id)) fight.growth.splice(fight.growth.indexOf(e), 1);
		if (!made.includes(e.kind) || now.made.some((o) => o.id === e.id)) continue;
		const angle = random(s.run) * Math.PI * 2;
		now.made.push({ id: e.id, ...(part.pieces.some((o) => o.blind && o.without === e.kind) && { way: [Math.cos(angle), Math.sin(angle)] as [number, number] }) });
	}
}

/** Two of them keep a little out of each other's way, unless they can't. */
function spread(s: Sim, { made }: Made, dt: number): void {
	const all = made.flatMap(({ id }) => { const e = find(s, id); return e && !s.content.enemies[e.kind]!.rooted && !e.flung && !e.shoved ? [e] : []; });
	for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
		const x = a.x - b.x || 0.01, y = (a.y - b.y) * ROOM.deep, d = Math.hypot(x, y);
		if (d >= ROOM.by) continue;
		const by = Math.min(ROOM.pace * dt, (ROOM.by - d) / 2), off = { x: x / d * by, y: y / d * by / ROOM.deep };
		a.x += off.x; a.y += off.y; b.x -= off.x; b.y -= off.y;
	}
}

/** One that can't see goes on until it meets something, and then some other way. Whatever it met is worse off for it. */
function turns(s: Sim, { part }: Doing, o: Made['made'][number], e: Growth, dt: number): void {
	const { fight, run, content } = s, [x, y] = o.way!, { size } = content.enemies[e.kind]!;
	if ((o.dazed = Math.max(0, (o.dazed ?? 0) - dt)) <= 0) {
		const met = fight.growth.filter((g) => g !== e && g.health > 0 && !idle(s, g) && !aloft(s, g) && !g.under && apart(e, g) < (size + content.enemies[g.kind]!.size) * RAM.reach).sort((a, b) => apart(a, e) - apart(b, e))[0];
		if (met) {
			const d = apart(met, e) || 1, off: [number, number] = [(e.x - met.x) / d, (e.y - met.y) / d], big = !!content.enemies[met.kind]!.rooted;
			hit(s, met, part.rams, { place: true, pushX: -off[0] * RAM.push, pushY: -off[1] * RAM.push });
			noise(s, part.sounds?.rams, e);
			o.dazed = RAM.again;
			// It bounces off what doesn't move, and goes straight through what does.
			if (big) o.way = off;
			return;
		}
	}
	if (e.x <= WALL + 1 || e.x >= fight.width - WALL - 1) o.way = [Math.abs(x) * (e.x <= WALL + 1 ? 1 : -1), y];
	else if (e.y <= fight.top + 4 || e.y >= fight.bottom - 1) o.way = [x, Math.abs(y) * (e.y <= fight.top + 4 ? 1 : -1)];
	else if (e.held > 0.3) { const angle = random(run) * Math.PI * 2; o.way = [Math.cos(angle), Math.sin(angle)]; e.held = 0; }
}
const blind = ({ made }: Made, e: Growth) => made.find((o) => o.id === e.id)?.way;
/** Pieces stay where the belt has them, and one that can't see where she is walks in a straight line. */
export function walks(s: Sim, { now }: Doing, e: Growth): [number, number] | null {
	if (now.set?.ids.includes(e.id)) return [0, 0];
	const way = blind(now, e), { behavior } = s.content.enemies[e.kind]!;
	if (!way || e.stage) return null;
	const speed = 'speed' in behavior ? behavior.speed : 0;
	e.face = way[0] < 0 ? -1 : 1;
	return [way[0] * speed, way[1] * speed];
}

/** Which side of the line she's on decides whether she means to hit what's on the belt. */
export const aims = ({ fight }: Sim, { part, now }: Doing, e: Growth): number => (!now.set?.ids.includes(e.id) ? 0 : fight.player.y < part.line ? 1 : -1);

/** In front of the first piece she could still get off in time, in the order they're in `pieces` from the back: the one that can't see does the most for her. One's enough, so it's nowhere once there's one gone. */
export function helps(s: Sim, { part, now }: Doing): Help[] {
	const { set } = now, p = s.fight.player;
	if (!set || now.works !== null || rests(s.fight) || missing(s, set).length || set.ids.length < part.pieces.length) return [];
	const best = part.pieces.flatMap((_, i) => {
		const e = find(s, set.ids[i]), x = along(part, set, i), y = part.row + AT.front, togo = (x - part.to) / part.speed;
		if (!e) return [];
		// It'll have gone some way along by the time she's there.
		const walk = Math.hypot(x - p.x, (y - p.y) / SPEED.deep) / SPEED.walk, takes = 0.6 + Math.max(0, e.health - HITS.first) / HITS.then, left = togo - takes;
		return left < walk * AT.slow || left < AT.late ? [] : [{ x: clamp(Math.min(x - part.speed * walk, part.to + part.speed * (takes + AT.waits)), part.to + 10, s.fight.width - WALL), y, left: togo, about: true as const }];
	});
	return best.slice(-1);
}
