import { list, more, number, oneOf, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { spawn } from '../growth.ts';
import { frozen, hit, hurt, say } from '../hits.ts';
import { type Always, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Fight, Growth, Sim } from '../state.ts';
import { release } from '../weapons.ts';

// ROUGH, to find out whether two things are any fun at Forest Hills: choosing the glass by where she stands, and putting a board up over her
// head. What lives in the roof is a stand-in, and so is everything it does. If it stays, it turns into a boss, and only the glass and the board stay here.

type At = { x: number; y: number };
/**
 * A glass roof over the back of a room, in `bays`, with something living up in it. The sun comes through each bay at a slant, so its light's on
 * the floor `slant` along from what's under the glass. While she stands in the light she shoots that glass. When it goes, it comes down
 * on whatever's under it. What lives up there can only be hurt once some has knocked it down. It shakes the roof, and then it comes down on her.
 * She can pull a board off the wall at any of `boards`. While she holds the button it's over her head, and she can't shoot. It takes `wears` panes.
 */
export interface Glazes {
	do: 'glazes'; lives: string; pane: string;
	bays: number[]; /** How many panes there are in each. */ panes: number; /** How high up they are, and the size of one on the floor. */ up: number; size: [wide: number, deep: number];
	slant: number; /** The middle of the light, down from the top of the floor, and its size. */ light: [down: number, wide: number, deep: number]; /** Whether she can shoot any of it, or only what's over the thing up there. */ which: 'any' | 'over';
	boards: number[]; wears: number; /** Whether she holds a button to have it up, or it's up while she walks. */ how: 'holds' | 'walks';
	damage: number; downs: number; stays: number; /** How long from shaking the roof to putting an arm down, and back. */ every: number; warns: number;
	button: string;
}
export interface Bay { left: number; /** The growth that stands for the pane that's in it, so whatever she's holding can hit it. */ id: number | null; /** Seconds until one that's broken lands. */ falls: number | null }
export interface Roof {
	id: number | null; bays: Bay[];
	/** Which bay it's in, how far it still has to go to get there, in seconds, and how long it's been there. */
	at: number; moves: number; since: number; turn: number;
	does: 'waits' | 'down'; left: number;
	/** What's on its way down onto the floor. */
	drops: { x: number; y: number; left: number; of: number; what: 'glass' | 'arm'; wide?: number; deep?: number }[]; next: number;
	board: number; up: boolean; /** How long since something landed on it. */ knocked: number;
	/** What went on, for whoever's working out whether it's any good. */
	told: { broke: number; caught: number; blocked: number; cut: number; hit: number };
}
export type Doing = Always<Glazes, Roof>;

export const shape = {
	lives: word, pane: word, bays: list(more, 1), panes: whole, up: more, size: list(more, 2) as never, slant: number, light: list(more, 3) as never, which: oneOf('any', 'over'),
	boards: list(more, 1), wears: whole, how: oneOf('holds', 'walks'), damage: more, downs: more, stays: more, every: more, warns: more, button: word
};
export const wrong = (c: FightContent, { lives, pane }: Glazes, r: Room | null): string[] => [...(r ? [] : ['it\'s the roof of a room, and not of a stretch of line.']), ...[lives, pane].filter((id) => !c.enemies[id]).map((id) => `there's no ${id}.`)];

/** How long glass takes to come down, how long an arm's marked for, and how far either side of that it hits. */
export const FALLS = 0.5, ARM = { warns: 1.05, reach: 24 }, MOVES = 1.1, NEAR = 24;
/** The floor that glass from a bay comes down on when the roof shakes. The bays share all of it out between them. */
export function shakes({ top, bottom, width }: Fight, { bays }: Glazes, i: number): { x: number; y: number; wide: number; deep: number } {
	const from = i ? (bays[i - 1]! + bays[i]!) / 2 : 0, to = i < bays.length - 1 ? (bays[i]! + bays[i + 1]!) / 2 : width;
	return { x: (from + to) / 2, y: (top + bottom) / 2, wide: to - from, deep: bottom - top + 12 };
}
const FLAT = 0.6;

export const lightOf = ({ top }: { top: number }, { bays, slant, light }: Glazes, i: number): { x: number; y: number; wide: number; deep: number } => ({ x: bays[i]! + slant, y: top + light[0], wide: light[1], deep: light[2] });
export const under = (fight: Fight, { bays, size }: Glazes, i: number): { x: number; y: number; wide: number; deep: number } => ({ x: bays[i]!, y: (fight.top + fight.bottom) / 2, wide: size[0], deep: size[1] });
const within = (p: At, r: { x: number; y: number; wide: number; deep: number }, by = 0) => Math.abs(p.x - r.x) < r.wide / 2 + by && Math.abs(p.y - r.y) < r.deep / 2 + by;
/** Which bay's light she's standing in, if any. */
export const standsIn = (fight: Fight, part: Glazes, p: At): number => part.bays.findIndex((_, i) => within(p, lightOf(fight, part, i)));
/** Which pane she'd shoot from there. */
export function chosen({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): number {
	const i = standsIn(fight, part, fight.player);
	return i < 0 || now.does === 'down' || now.bays[i]!.id === null || (part.which === 'over' && (now.at !== i || now.moves > 0)) ? -1 : i;
}

export const begins = ({ bays, panes }: Glazes, lit: boolean): Roof => ({
	id: null, bays: bays.map(() => ({ left: lit ? 0 : panes, id: null, falls: null })), at: Math.floor(bays.length / 2), moves: 0, since: 0, turn: 0, does: 'waits', left: 0, drops: [], next: 2.4, board: 0, up: false, knocked: 9,
	told: { broke: 0, caught: 0, blocked: 0, cut: 0, hit: 0 }
});

/** Glass or an arm lands on this much of the floor. */
function lands(s: Sim, { part, now }: Doing, r: { x: number; y: number; wide: number; deep: number }, by: string): void {
	const { fight } = s, p = fight.player;
	say(s, { type: 'break', x: r.x, y: r.y, size: 16 });
	if (!within(p, r)) return;
	if (now.up && now.board) { now.board--; now.knocked = 0; now.told.blocked++; fight.pause = 0.05; say(s, { type: 'land', x: p.x, y: p.y, size: 10 }); if (!now.board) now.up = false; return; }
	if (p.safe <= 0 && p.dashing <= 0) now.told.cut++;
	hurt(s, { x: r.x, y: r.y }, `${part.lives}/${by}`);
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, p = fight.player, y = fight.top - part.up;
	now.knocked += dt;
	cover(s, here);
	// It's the room's only nest, so the lights come on when it dies.
	if (now.id === null) { const e = fight.growth.find((e) => e.nest && e.kind === part.lives); if (e) { now.id = e.id; Object.assign(e, { x: part.bays[now.at]!, y }); } }
	if (rests(fight) || fight.over || frozen(fight)) return;
	now.bays.forEach((b, i) => {
		if (b.id === null && b.left > 0 && b.falls === null) b.id = spawn(s, part.pane, part.bays[i]!, y - 16).id;
		const e = fight.growth.find((e) => e.id === b.id);
		if (b.id !== null && (!e || e.health <= 0)) { Object.assign(b, { id: null, left: b.left - 1, falls: FALLS }); now.told.broke++; }
		if (b.falls === null || (b.falls -= dt) > 0) return;
		b.falls = null;
		lands(s, here, under(fight, part, i), 'pane');
		const it = fight.growth.find((e) => e.id === now.id);
		if (it && now.at === i && now.moves < MOVES * 0.35 && now.does !== 'down') {
			now.told.caught++;
			Object.assign(now, { does: 'down', left: part.downs, moves: 0, drops: [] });
			Object.assign(it, { x: part.bays[i]!, y: fight.top + 26 });
			hit(s, it, part.damage, { place: true });
			fight.pause = 0.12;
		}
	});
	const it = fight.growth.find((e) => e.id === now.id && e.health > 0);
	for (const d of now.drops) {
		const was = d.left;
		d.left -= dt;
		if (was <= 0 || d.left > 0) continue;
		if (d.what === 'glass') lands(s, here, { ...d, wide: d.wide!, deep: d.deep! }, 'glass');
		else { say(s, { type: 'land', x: d.x, y: d.y, size: ARM.reach }); if (Math.hypot(p.x - d.x, (p.y - d.y) / FLAT) < ARM.reach) { if (p.safe <= 0 && p.dashing <= 0) now.told.hit++; hurt(s, d, `${part.lives}/arm`); } }
	}
	now.drops = now.drops.filter((d) => d.left > -0.3);
	if (!it) return;
	if (now.does === 'down') { if ((now.left -= dt) <= 0 && now.bays.some((b) => b.left > 0)) moveOn(s, here, it); return; }
	it.stun = 9;
	if (now.moves > 0) { now.moves -= dt; it.x += (part.bays[now.at]! - it.x) * Math.min(1, dt * 5); if (now.moves <= 0) Object.assign(now, { since: 0, moves: 0 }); return; }
	it.x = part.bays[now.at]!;
	now.since += dt;
	if (now.since >= part.stays) return moveOn(s, here, it);
	if ((now.next -= dt) > 0) return;
	now.next = part.every;
	// It shakes the roof, and glass comes down from every bay that has any left. Where she's shot it all out, nothing does. Then it puts an arm down, which a board's no good against.
	if (now.turn++ % 2) { now.drops.push({ x: p.x, y: p.y, left: ARM.warns, of: ARM.warns, what: 'arm' }); return; }
	now.bays.forEach((b, i) => { if (b.id !== null) now.drops.push({ ...shakes(fight, part, i), left: part.warns, of: part.warns, what: 'glass' }); });
}
/** Off to another bay, and one with glass over it if there is one. */
function moveOn(s: Sim, { part, now }: Doing, it: Growth): void {
	const all = now.bays.map((_, i) => i).filter((i) => i !== now.at), good = all.filter((i) => now.bays[i]!.left > 0), from = good.length ? good : all;
	Object.assign(now, { at: from[Math.floor(random(s.run) * from.length)]!, moves: MOVES, does: 'waits', next: 0.3, turn: 0, since: 0 });
	it.y = s.fight.top - part.up;
}
/** Whether it's up. While it is she can't shoot, and what she was about to waits until it's down. */
function cover(s: Sim, { part, now }: Doing): void {
	const { fight } = s, p = fight.player, was = now.up;
	now.up = now.board > 0 && !fight.over && p.dashing <= 0 && (part.how === 'holds' ? !!fight.holds : p.still <= 0);
	if (part.how !== 'holds') return;
	if (now.up) p.covered = true; else delete p.covered;
	if (was && !now.up && p.still > 0 && p.charge > 0.1) release(s);
}

/** The whole of the roof is dangerous while it's coming down, and she's told where. */
export function soon({ fight }: Sim, { part, now }: Doing, at: At): number {
	if (rests(fight)) return Infinity;
	return Math.min(Infinity, ...now.drops.filter((d) => d.left > 0 && (d.what === 'glass' ? within(at, { ...d, wide: d.wide!, deep: d.deep! }, 4) : Math.hypot(at.x - d.x, (at.y - d.y) / FLAT) < ARM.reach + 5)).map((d) => d.left), ...now.bays.flatMap((b, i) => (b.falls !== null && within(at, under(fight, part, i), 4) ? [b.falls] : [])));
}
/** What's up there is never what she aims at, but for the glass whose light she's in. Once it's down it goes first. */
export function aims(s: Sim, here: Doing, e: Growth): number {
	const { now } = here, i = now.bays.findIndex((b) => b.id === e.id);
	if (i >= 0) return chosen(s, here) === i ? 2 : -1;
	return e.id === now.id ? (now.does === 'down' ? 1 : -1) : 0;
}
export const ducks = (_: Sim, { now }: Doing, e: Growth): boolean => e.id === now.id && now.does !== 'down';
/** A board she can pull off the wall. */
export const offers = ({ fight }: Sim, { part, now }: Doing): At | null => { const x = part.boards.find((x) => Math.abs(x - fight.player.x) < NEAR); return now.board || rests(fight) ? (now.board && part.how === 'holds' && !rests(fight) ? fight.player : null) : x !== undefined && fight.player.y < fight.top + 30 ? { x, y: fight.top } : null; };
export const label = ({ part, now }: Doing): string => (now.board ? 'Board up' : part.button);
export function pressed(s: Sim, { part, now }: Doing): void { if (!now.board) { now.board = part.wears; say(s, { type: 'break', x: s.fight.player.x, y: s.fight.top, size: 12 }); } }
