import { more, whole, word } from '../../content/shape.ts';
import type { Box, FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { aloft } from '../habits.ts';
import { apart, hit, hurt } from '../hits.ts';
import { shutIn } from '../key.ts';
import type { Beat, Help, On } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { crosses, inWater, thing } from '../surroundings.ts';
import { drifts } from './floats.ts';

type At = { x: number; y: number };
/**
 * Growth that's sitting over a pipe, and the water that's behind it. Every so often one of them (`who`) can't hold it, and for as long as it `lasts` it sprays out over the floor in front, `reach` far and `wide` pixels to each side for every one down the room.
 * Whoever's in it is hurt, once. Anything in between that stops spit stops this, and it's dry behind that, which moves if that does. It's been pushed off the wall while it sprays, so a hit counts for `softens` times as much. It's only ever one that'll leave somewhere dry to stand.
 */
export interface Sprays extends Beat { do: 'sprays'; who: string; lasts: number; reach: number; wide: number; damage: number; softens: number }
export interface Spraying { id: number; hit: number[] }
export type Doing = On<Sprays, Spraying>;

export const shape = { who: word, lasts: more, reach: more, wide: more, damage: whole, softens: more };

/** How far to each side it is where it comes out. */
export const MOUTH = 9;
/** How big she is, and how hard it pushes growth. */
const HER = 5, PUSHES = 230, STUN = 0.5;
/** Growth this near her goes first. */
const CLOSE = 46;
/** How long after one before it does anything else. */
const AFTER = 0.6;
/** How long it holds off while there'd be nowhere dry. */
const HOLDS = 4;
/** How closely she looks for somewhere dry, how near the nest and how far off that can be, and how many times through it she makes sure. */
const LOOKS = { step: 8, from: 30, times: 4, close: 5, near: 14, early: 0.7, swings: 0.1 };

export const wrong = (c: FightContent, { who }: Sprays, r: Room | null): string[] => [...(r ? [] : ['what sprays does it in a room, and not along a stretch of line.']), ...(c.enemies[who]?.rooted ? [] : [`it's ${who} that sprays, and that has to be something rooted.`])];

const from = (e: At): At => ({ x: e.x, y: e.y - 2 });
/** Whether it gets that far, if nothing's in between. */
export function wets({ wide, reach }: Sprays, e: At, { x, y }: At, by = 0): boolean { const o = from(e), down = y - o.y; return down > 2 - by && Math.hypot(x - o.x, down) < reach + by && Math.abs(x - o.x) < MOUTH + down * wide + by; }
/** What'll be in the way in so many seconds. */
export function screens(s: Sim, later = 0): Box[] {
	return s.fight.things.flatMap((t) => {
		if (!t.box || !thing(s, t).stops?.includes('spit')) return [];
		const [l, top, r, b] = t.box, by = t.floats ? drifts(t.floats, later) : 0;
		return [[l + by, top, r + by, b] as Box];
	});
}
const behind = (all: Box[], e: At, at: At): boolean => { const o = from(e); return all.some((box) => crosses(box, o, at.x - o.x, at.y - o.y)); };
/** Whether all of her's dry there, in so many seconds. */
const dry = (all: Box[], e: At, { x, y }: At, by = HER): boolean => behind(all, e, { x: x - by, y }) && behind(all, e, { x: x + by, y });
const one = (s: Sim, { now }: Pick<Doing, 'now'>): Growth | undefined => s.fight.growth.find((e) => e.id === now!.id && e.health > 0);

/** The good places: dry all the way through, the most of it to spare first. */
function spots(s: Sim, part: Sprays, e: Growth, until: number): (At & { spare: number })[] {
	const { fight } = s, start = Math.max(0, until), end = until + part.lasts, when = Array.from({ length: LOOKS.times }, (_, i) => screens(s, start + (end - start) * i / (LOOKS.times - 1))), found: (At & { spare: number })[] = [];
	for (let y = Math.ceil(e.y + LOOKS.from); y < Math.min(fight.bottom - 4, e.y + part.reach); y += LOOKS.step) for (let x = Math.max(20, e.x - part.reach); x < Math.min(fight.width - 20, e.x + part.reach); x += LOOKS.step) {
		const at = { x, y };
		if (!wets(part, e, at, HER) || when[0]!.some(([l, t, r, b]) => x > l - HER && x < r + HER && y > t - HER && y < b + HER)) continue;
		// Some of what she fires goes through water, and gets her if she's in it.
		if (inWater(s, { x, y: y - HER })) continue;
		let spare = 0;
		while (spare < 30 && when.every((all) => dry(all, e, at, HER + spare))) spare += 5;
		if (spare) found.push({ ...at, spare });
	}
	return found;
}

export function start(s: Sim, here: Doing): Spraying | null {
	const { part } = here, p = s.fight.player, all = s.fight.growth.filter((e) => e.kind === part.who && e.health > 0 && !e.asleep && e.stun <= 0 && !shutIn(s, e)).sort((a, b) => apart(a, p) - apart(b, p));
	const e = all.find((e) => spots(s, part, e, part.warns).length) ?? (here.wait < -HOLDS ? all[0] : undefined);
	if (!e) return null;
	// It's too busy for anything else until it's over.
	const busy = part.warns + part.lasts + AFTER;
	Object.assign(e, { timer: Math.max(e.timer, busy), second: Math.max(e.second, busy) });
	return { id: e.id, hit: [] };
}
export const comes = (): void => {};
export function step(s: Sim, here: Doing): boolean {
	const { part, now, left } = here, { fight, content } = s, p = fight.player, e = one(s, here);
	if (!e || left < -part.lasts || shutIn(s, e)) return true;
	const all = screens(s), o = from(e);
	if (!now!.hit.includes(0) && wets(part, e, p) && !behind(all, e, p)) { now!.hit.push(0); hurt(s, o, part.who); }
	// What's been spat goes down the floor with it.
	fight.spits = fight.spits.filter((o) => !wets(part, e, o) || behind(all, e, o));
	for (const g of [...fight.growth]) {
		if (g === e || g.health <= 0 || content.enemies[g.kind]!.rooted || aloft(s, g) || now!.hit.includes(g.id) || !wets(part, e, g) || behind(all, e, g)) continue;
		const d = apart(g, o) || 1;
		now!.hit.push(g.id);
		g.stun = Math.max(g.stun, STUN);
		hit(s, g, part.damage, { place: true, pushX: (g.x - o.x) / d * PUSHES, pushY: (g.y - o.y) / d * PUSHES });
	}
	return false;
}
/** Whether she's in front of it while it's wide open. */
const open = ({ fight }: Sim, here: Doing, e: Growth): boolean => !!here.now && here.left <= 0 && e.id === here.now.id && wets(here.part, e, fight.player);
export const softens = (s: Sim, here: Doing, e: Growth): number => (open(s, here, e) ? here.part.softens : 1);

/** She aims at it while it's open, if nothing's right on top of her. */
export const aims = (s: Sim, here: Doing, e: Growth): number => (open(s, here, e) && !s.fight.growth.some((o) => o !== e && !o.asleep && o.health > 0 && !aloft(s, o) && apart(o, s.fight.player) < CLOSE) ? 1 : 0);

function wet(s: Sim, here: Doing, at: At, minds: boolean): number {
	const { part, left } = here, e = one(s, here);
	if (!e || !wets(part, e, at, HER)) return Infinity;
	const starts = Math.max(0, left), ends = left + part.lasts;
	if (!minds) return left > 0 ? left : -1;
	for (let i = 0; i <= 6; i++) { const t = starts + (ends - starts) * i / 6; if (!dry(screens(s, t), e, at)) return t > 0 ? t : -1; }
	return Infinity;
}
export const soon = (s: Sim, here: Doing, at: At): number => wet(s, here, at, true);
/** To somebody who hasn't worked it out, all of it's wet. */
export const seems = (s: Sim, here: Doing, at: At): number => wet(s, here, at, false);
/** How far off she can be and still hit it with something she brings down where she stops, or anywhere with anything else. */
function arm({ content, run }: Sim): number { for (const part of content.weapons[run.weapon]!.lands ?? []) if (part.do === 'slam') return part.ahead + part.reach; return Infinity; }
/** Where it's going to be dry, and stays so. */
export function helps(s: Sim, here: Doing): Help[] {
	const e = one(s, here), p = s.fight.player;
	if (!e) return [];
	const far = arm(s), costs = (at: At & { spare: number }) => apart(at, p) - at.spare * 1.5 + 4 * Math.max(0, apart(at, e) - far), [best] = spots(s, here.part, e, here.left).sort((a, b) => costs(a) - costs(b));
	// Until then she keeps her feet moving. What she swings has to come down once it's open.
	return best && here.left < apart(best, p) / SPEED.walk + (far < Infinity ? LOOKS.swings : LOOKS.early) ? [{ x: best.x, y: best.y, left: Infinity, close: Math.max(LOOKS.close, Math.min(LOOKS.near, best.spare)) }] : [];
}
