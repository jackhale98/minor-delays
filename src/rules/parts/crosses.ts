import { fields, flag, list, maybe, more, number, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { clamp, noise } from '../hits.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';

type At = { x: number; y: number };
/** Rough. Two platforms with the tracks between them, `rails` from here to there. Growth crosses them and she can't. Any of the `stairs` takes her up to the street and down the other side in `takes` seconds. Every so often a train goes through without stopping, and for `lasts` seconds nothing gets past it. */
export interface Crosses { do: 'crosses'; rails: number[]; stairs: number[]; takes: number; starts: number; gap: number; seen: number; lasts: number; times: number; held: number; starves: boolean; thing: string; button: string; hint?: string; sounds?: Noises }
export interface Crossing { far: boolean; up: { x: number; ago: number } | null; left: number; in: boolean; trains: number; trips: number; id: number | null }
export type Doing = Always<Crosses, Crossing>;
export const shape = { rails: list(number, 2), stairs: list(number, 1), takes: more, starts: more, gap: more, seen: more, lasts: more, times: more, held: number, starves: flag, thing: word, button: word, hint: maybe(word), sounds: maybe(fields<Noises>({ warns: maybe(word), comes: maybe(word), over: maybe(word) })) };
export const wrong = (_c: FightContent, _p: Crosses, r: Room | null): string[] => (r ? [] : ['it\'s for a room, and not a stretch of line.']);
export const spares = true;
export const soon = (): number => Infinity;
/** How long before it's here nobody steps down any more, and how fast they get off the tracks. */
const CLEAR = 1, HOPS = 70, NEAR = 20, SLOW = 1;
export const begins = ({ starts }: Crosses): Crossing => ({ far: false, up: null, left: starts, in: false, trains: 0, trips: 0, id: null });

const middle = ({ rails }: Crosses): number => (rails[0]! + rails[1]!) / 2;
export const isFar = (part: Crosses, { y }: { y: number }): boolean => y < middle(part);
const down = ({ part, now }: Doing): boolean => now.in || now.left < CLEAR;
const foot = (s: Sim, part: Crosses, far: boolean): number => (far ? s.fight.top + 12 : s.fight.bottom - 10);

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player, [a, b] = part.rails as [number, number];
	if (rests(fight)) { if (now.id !== null) { fight.things = fight.things.filter((t) => t.id !== now.id); now.id = null; } now.in = false; }
	else if ((now.left -= dt) <= 0) {
		now.in = !now.in;
		now.left = now.in ? part.lasts : part.gap;
		(globalThis as never as { SEEN?: number[][] }).SEEN?.push([now.in ? 1 : 0, now.far ? 1 : 0, mine(s, here, false), fight.growth.filter((e) => !e.nest).length, s.run.health, mine(s, here, true), now.up ? 1 : 0, fight.growth.reduce((n, e) => n + (e.nest ? e.health : 0), 0), p.x, p.y, p.charge]);
		if (now.in) { now.trains++; now.id = 9e6 + now.trains; fight.things.push({ id: now.id, kind: part.thing, x: fight.width / 2, y: b, size: 10, box: [0, a + 2, fight.width, b - 2], spent: 0 } as never); noise(s, part.sounds?.comes, p); }
		else { fight.things = fight.things.filter((t) => t.id !== now.id); now.id = null; }
	}
	if (now.up) {
		Object.assign(p, { x: now.up.x, y: foot(s, part, now.far), vx: 0, vy: 0, dashing: 0, volley: null });
		p.safe = Math.max(p.safe, 0.5); p.fire = 0.3;
		if ((now.up.ago += dt) >= part.takes) { now.far = !now.far; now.trips++; Object.assign(p, { y: foot(s, part, now.far), charge: 1, moved: 1, still: 0, trail: [] }); now.up = null; }
	} else p.y = now.far ? Math.min(p.y, a - 1) : Math.max(p.y, b + 3);
	for (const e of [...fight.growth, ...fight.coming] as { x: number; y: number }[]) {
		const far = isFar(part, e);
		if (e.y > a && e.y < b && down(here)) e.y = far ? Math.max(a, e.y - HOPS * dt) : Math.min(b, e.y + HOPS * dt);
		if (now.in) e.y = far ? Math.min(e.y, a) : Math.max(e.y, b);
	}
	// It takes all the power there is while it goes by.
	if ((now.in || now.left < part.seen) && part.starves) for (const e of fight.growth) if (e.nest) { e.timer = Math.max(e.timer, 0.4); e.second = Math.max(e.second, 0.8); }
	for (const h of fight.hearts) if (h.y > a && h.y < b) h.y = isFar(part, h) ? a - 2 : b + 2;
}
/** Nobody steps down with a train coming. They stand along the edge. */
export const wants = (s: Sim, here: Doing, e: Growth): At | null => { const { part } = here, far = isFar(part, e); return !rests(s.fight) && !e.nest && down(here) && far !== here.now.far ? { x: clamp(s.fight.player.x + ((e.id * 37) % 90) - 45, 14, s.fight.width - 14), y: far ? part.rails[0]! - 2 : part.rails[1]! + 4 } : null; };
export const slows = (_s: Sim, { part }: Doing, e: Growth): number => (e.y > part.rails[0]! + 2 && e.y < part.rails[1]! - 2 ? SLOW : 1);
export const leads = (e: Growth, here: Doing): boolean => !e.nest && down(here) && isFar(here.part, e) !== here.now.far;
export const aims = (_: Sim, { part, now }: Doing, e: Growth): number => (now.up || (e.nest && !part.held && !now.in) || (now.in && isFar(part, e) !== now.far) ? -1 : 0);
export const misses = ({ part, now }: Doing, e: Growth): boolean => !!now.up || (now.in && isFar(part, e) !== now.far);
export const keeps = (_: Sim, { part, now }: Doing, e: Growth): boolean => (now.in ? isFar(part, e) !== now.far : !!e.nest && !part.held);
export const softens = (_: Sim, { part, now }: Doing, e: Growth): number => (e.nest ? (now.in ? part.times : part.held) : 1);
export const tame = ({ now }: Doing): boolean => !!now.up;

export const offers = (s: Sim, { part, now }: Doing): At | null => { const { x, y } = s.fight.player, at = part.stairs.find((n) => Math.abs(n - x) < NEAR); return now.up || at === undefined || s.fight.over || Math.abs(y - foot(s, part, now.far)) > 26 ? null : { x: at, y: foot(s, part, now.far) }; };
export function pressed(s: Sim, here: Doing): void { const at = offers(s, here); if (at) { here.now.up = { x: at.x, ago: 0 }; noise(s, here.part.sounds?.over, at); } }
const mine = (s: Sim, { part, now }: Doing, nests: boolean): number => s.fight.growth.filter((e) => e.nest === nests && e.health > 0 && isFar(part, e) === now.far).length;
/** On the wrong side it's time to go when it'd be here as she comes down the other, and on the right one it's once they've all come over and there's time to do it again. */
export function worth(s: Sim, here: Doing): boolean {
	const { part, now } = here, mode = (globalThis as never as { MODE?: string }).MODE;
	if (mode === 'random') return Math.floor(s.fight.length * 0 + now.left * 60) % 97 === 0;
	if (mode === 'once') return !now.far;
	if (mode === 'always') return true;
	if (!now.far) return now.in ? now.left > part.takes + 2.5 : now.left < part.takes + 0.4;
	return !now.in && mine(s, here, false) >= ((globalThis as never as { MANY?: number }).MANY ?? (part.held ? 4 : 2)) && now.left > part.takes * 2 + 1;
}
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, p = s.fight.player, mode = (globalThis as never as { MODE?: string }).MODE;
	if (rests(s.fight) || now.up || mode === 'never') return [];
	const nests = s.fight.growth.filter((e) => e.nest), off = (x: number) => Math.abs(x - p.x) + (now.far ? 0 : 3 * Math.min(...nests.map((e) => Math.abs(e.x - x))));
	const x = [...part.stairs].sort((i, j) => off(i) - off(j))[0]!, at = { x, y: foot(s, part, now.far), left: Infinity, wide: 16 };
	if (!now.far) return [{ ...at, must: true, early: true }, ...(worth(s, here) || now.left < part.takes + 4.5 ? [{ ...at, must: true }] : [])];
	return worth(s, here) ? [at] : [];
}
