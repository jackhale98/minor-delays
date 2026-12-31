import { fields, list, maybe, more, number, whole, word } from '../../content/shape.ts';
import { body, FLAT } from '../boss.ts';
import type { FightContent, Room } from '../content.ts';
import { SPEED } from '../fight.ts';
import { spawn } from '../growth.ts';
import { aloft } from '../habits.ts';
import { frozen, hit, hurt, noise, say } from '../hits.ts';
import { type Always, ending, type Help, rests } from '../parts.ts';
import { caught, felled, perched, total } from '../roosts.ts';
import type { Fight, Growth, Sim } from '../state.ts';
import { holds, release } from '../weapons.ts';

type At = { x: number; y: number };
/** A piece of the floor. Its near and far edges are level, and its sides lean: this far along for each row up. */
export interface Patch extends At { wide: number; deep: number; lean: number }
/**
 * A glass roof over a room, in `bays`, each with so many `panes` in it. The sun comes through each, so there's a patch of light on the floor under it. While
 * she stands in the light, that's the glass she shoots. When it goes it comes down where the light was, on her as well if she's still there. When the
 * roof's shaken, bits come down out of every bay that has any glass left, all over the floor under it. Where she's shot it out there's nothing to come down.
 * She can pull a board off one of the windows, which are at `boards`, and hold it over her head. That stops whatever comes down on her, glass or an arm out
 * of the roof, and it lasts for `wears` of them. It does nothing about what comes along the floor. She can't shoot while it's up. Something that `roosts` can live up there, and then the way out's nailed up behind her until she pries it open.
 */
export interface Glazes {
	do: 'glazes';
	/** The growth that stands for the glass, so whatever she's holding can hit it. */
	pane: string;
	/** The middle of each bay, how many panes are in it, and how high up they are, over the top of the floor. */
	bays: number[]; panes: number; up: number;
	/** Where the light is: how far along from under the glass, how far down the floor its middle is, how big it is, and how much it leans. */
	light: [along: number, down: number, wide: number, deep: number, lean: number];
	/** Seconds a pane takes to come down, and what it does to growth it lands on. */
	falls: number; damage: number;
	/** The windows with boards on, how many are on each, and how many things one stops. */
	boards: number[]; planks: number; wears: number;
	/** The way out, for whatever lives up there to nail up, and what the button by it says. */
	out?: [x: number, y: number]; pries?: string;
	/** With nothing living up there, it's shaken every so many seconds, and she has this long. */
	shakes?: { every: number; warns: number };
	/** What the button says by a window, and once she has a board. */
	button: string; holds: string;
	/** What the light's for, said while whatever lives up there wakes up, and what a board does, the first time she has one. */
	tells?: [light: string, board: string];
	sounds?: { shakes?: string; breaks?: string; nails?: string; pulls?: string; pries?: string };
}
/** Something on its way down onto the floor under a bay. It's `whole` if it's a pane, which lands where the light was, and `hit` once that's been past whatever was hanging there. */
export interface Drop { bay: number; left: number; of: number; whole?: true; hit?: true }
export interface Roof {
	bays: { /** Panes that are still up there. */ left: number; /** The one she could be shooting at. */ id: number | null }[];
	drops: Drop[];
	/** How many boards are on each window, how much more the one she has can take, whether it's up, and how long since something landed on it. */
	planks: number[]; board: number; up: boolean; knocked: number;
	/** How many boards are over the way out, and whether she's had them off again. They don't go back up. */
	nailed: number; pried?: true;
	/** Whose light she was in last, and how long ago. Whatever she'd already fired still gets there. */
	last: number; ago: number;
	/** Seconds until it's shaken, if nothing up there does it. */
	next: number;
	/** What she's been told about: the light, and then the board, once that has stopped something. */
	told: { light?: true; board?: true };
	/** Whether there's something on its way down onto her and a board in her hands. */
	coming?: boolean;
}
export type Doing = Always<Glazes, Roof>;

export const shape = {
	pane: word, bays: list(more, 1), panes: whole, up: more, light: list(number, 5) as never, falls: more, damage: more, boards: list(more, 1), planks: whole, wears: whole,
	out: maybe(list(more, 2)) as never, pries: maybe(word), shakes: maybe(fields<NonNullable<Glazes['shakes']>>({ every: more, warns: more })), button: word, holds: word, tells: maybe(list(word, 2)) as never,
	sounds: maybe(fields<NonNullable<Glazes['sounds']>>({ shakes: maybe(word), breaks: maybe(word), nails: maybe(word), pulls: maybe(word), pries: maybe(word) }))
};

/** How near a window she has to be to pull a board off it, along the wall and out from it. */
export const PULLS = { near: 24, deep: 30 };
/** How wide a pane is. */
const PANE = 48;
/** How long it takes anybody to notice, and then to get a board off the wall and up. */
const NOTICES = 0.35, RAISES = 0.3;
/** How far into its fall a pane is when it gets to whatever's hanging there. */
const HITS = 0.4;
/** How many boards go over the way out, one on each beat. */
export const NAILS = 4;
/** Which beat of its waking she's told about the light on. She's read it by the time there's something to shoot, and it's over the glass until then. */
const TELLS = 1;
/** How long what she's fired still gets to the glass after she's stepped out of its light. */
const LATE = 0.6;
/** How near the way out she has to be to pry it open. */
const OUT = 26;

export function wrong(c: FightContent, part: Glazes, r: Room | null): string[] {
	const all: string[] = [], { bays, boards, pane, out, pries, light: [along, down, wide, deep] } = part;
	if (!r) return ['it\'s the roof of a room, and not of a stretch of line.'];
	if (!c.enemies[pane]) all.push(`there's no ${pane}.`);
	else { const { rooted, harmless, overhead } = c.enemies[pane]!; if (!rooted || !harmless || !overhead) all.push(`its ${pane} is only glass, so it's rooted, harmless and overhead.`); }
	if (bays.some((x) => x + along - wide / 2 < 0 || x + along + wide / 2 > r.width)) all.push('some of its light is outside the room.');
	if (down - deep / 2 < 0 || r.top + down + deep / 2 > r.bottom + 6) all.push('its light isn\'t on the floor.');
	if (boards.some((x) => x < 12 || x > r.width - 12)) all.push('she can\'t get to one of its boards.');
	if (!out !== !pries) all.push('a way out that\'s nailed up needs something on its button, and only that does.');
	return all;
}

const lies = ({ top }: Pick<Fight, 'top'>, { bays, light: [along, down, wide, deep, lean] }: Glazes, i: number): Patch => ({ x: bays[i]! + along, y: top + down, wide, deep, lean });
/** Where a pane is. They go from the left, and so does she. */
export const paneAt = ({ top }: Pick<Fight, 'top'>, { bays, panes, up }: Glazes, i: number, k: number): At => ({ x: bays[i]! + (k - (panes - 1) / 2) * PANE, y: top - up });
/** The light from a bay, and where its glass lands. */
export const lightOf = lies;
/** The floor that bits of a bay come down on when the roof's shaken. The bays share all of it out between them. */
export function under({ top, bottom, width }: Pick<Fight, 'top' | 'bottom' | 'width'>, { bays, light: [along, , , , lean] }: Glazes, i: number): Patch {
	const past = (bottom - top) * Math.abs(lean), from = i ? (bays[i - 1]! + bays[i]!) / 2 + along : -past, to = i < bays.length - 1 ? (bays[i]! + bays[i + 1]!) / 2 + along : width + past;
	return { x: (from + to) / 2, y: (top + bottom) / 2, wide: to - from, deep: bottom - top + 16, lean };
}
/** Where one that's on its way down lands. */
export const lands = (fight: Fight, part: Glazes, d: Drop): Patch => (d.whole ? lightOf : under)(fight, part, d.bay);
export const within = (p: At, r: Patch, by = 0): boolean => Math.abs(p.y - r.y) < r.deep / 2 + by && Math.abs(p.x - r.x - (r.y - p.y) * r.lean) < r.wide / 2 + by;

/** Whether there's anything up there to come down on her. */
export const going = (fight: Fight): boolean => !fight.over && (fight.boss ? !!body(fight) : !rests(fight) && !ending(fight));
/** Which bay's light she's standing in, if there's glass in it, and -1 if she isn't. */
export function chosen({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): number { return perched(fight) === false ? -1 : now.bays.findIndex((b, i) => b.id !== null && within(fight.player, lightOf(fight, part, i))); }
/** The roof over this room, if it has one. */
export const roofOf = ({ does }: Fight): Doing | undefined => does.find((h): h is Doing => h.part.do === 'glazes');
/** Whether the way out's nailed up. */
export const nailed = (fight: Fight): boolean => !!roofOf(fight)?.now.nailed;
/** Whether there's no glass left in it anywhere, or on its way down. */
export const bare = ({ now }: Doing): boolean => now.bays.every((b) => !b.left) && !now.drops.length;

export const begins = ({ bays, panes, boards, planks, shakes }: Glazes, lit: boolean): Roof => ({ bays: bays.map(() => ({ left: lit ? 0 : panes, id: null })), drops: [], planks: boards.map(() => planks), board: 0, up: false, knocked: 9, nailed: 0, last: -1, ago: 9, next: shakes?.every ?? 0, told: {} });

/** How long it takes her to have a board over her head, from here. With none left to get to, it's forever. */
export function covers({ fight: { top, player } }: Sim, { part, now }: Doing, { x, y }: At = player): number {
	if (now.board) return RAISES;
	return Math.min(Infinity, ...part.boards.flatMap((at, i) => (now.planks[i] ? [NOTICES + RAISES + Math.hypot(Math.max(0, Math.abs(at - x) - PULLS.near + 4), Math.max(0, y - top - PULLS.deep + 4) / SPEED.deep) / SPEED.walk] : [])));
}
/** The longest that could take her, from wherever on the floor is worst. With one in her hands it's the same everywhere. */
function farthest(s: Sim, here: Doing): number {
	const { width, bottom } = s.fight;
	return here.now.board ? covers(s, here) : Math.max(...Array.from({ length: Math.ceil(width / 12) }, (_, i) => covers(s, here, { x: i * 12, y: bottom })));
}
/** The roof's shaken, and bits come down from every bay with glass in it. If there's anywhere she couldn't have a board up from by then, it's told of sooner. */
export function shake(s: Sim, here: Doing, warns: number): void {
	const { fight } = s, { now, part } = here, needs = farthest(s, here) + 0.2, of = Math.max(warns, needs < Infinity ? needs : 0);
	now.bays.forEach((b, bay) => { if (b.left > 0) now.drops.push({ bay, left: of, of }); });
	if (now.drops.length) { noise(s, part.sounds?.shakes, fight.player); say(s, { type: 'rumble', x: fight.player.x, y: fight.player.y }); }
}
/** All of it comes in at once, and that's the end of the glass. */
export function collapse(s: Sim, here: Doing, warns: number): void {
	here.now.drops = here.now.drops.filter((d) => d.whole);
	shake(s, here, warns);
	s.fight.growth = s.fight.growth.filter((e) => e.kind !== here.part.pane);
	for (const b of here.now.bays) Object.assign(b, { left: 0, id: null });
}

/** It lands. A board that's up stops it, and nothing else does. */
function comes(s: Sim, { part }: Doing, d: Drop): void {
	const { fight } = s, p = fight.player, r = lands(fight, part, d);
	say(s, { type: 'break', x: d.whole ? r.x : part.bays[d.bay]!, y: r.y, size: 16 });
	// Whatever lives up there is used to its own mess.
	for (const e of [...fight.growth]) if (e.id !== fight.boss?.id && e.kind !== part.pane && !aloft(s, e) && within(e, r)) hit(s, e, part.damage, { place: true });
	if (!within(p, r)) return;
	if (!blocks(s)) hurt(s, { x: p.x, y: p.y - 1 }, 'glazes');
}
/** Something's coming down on her head. Returns whether what she's holding over it takes that, which wears it. */
export function blocks(s: Sim): boolean {
	const { now, part } = roofOf(s.fight) ?? {}, { x, y } = s.fight.player;
	if (!now?.up) return false;
	Object.assign(now, { board: now.board - 1, knocked: 0 });
	now.told.board = true;
	s.fight.pause = 0.05;
	say(s, { type: 'got', of: `${part!.do} board`, x, y });
	say(s, { type: 'land', x, y, size: 10 });
	if (!now.board) now.up = false;
	return true;
}
/** How long until something out of the roof lands on that spot, besides glass. */
const struck = ({ boss }: Fight, at: At, by = 0): number => Math.min(Infinity, ...(boss?.marks ?? []).flatMap((m) => (m.do === 'strike' && m.left > 0 && Math.hypot(at.x - m.x, (at.y - m.y) / FLAT) < m.reach + by ? [m.left] : [])));
/** Whether there's nothing left up there to come down on her: no glass, and nobody. */
const nothing = (fight: Fight, here: Doing): boolean => bare(here) && !fight.boss;

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, { boss } = fight, on = going(fight);
	now.knocked += dt;
	nails(s, here);
	cover(s, here, on);
	if (!on) {
		if (fight.growth.some((e) => e.kind === part.pane)) fight.growth = fight.growth.filter((e) => e.kind !== part.pane);
		for (const b of now.bays) b.id = null;
		now.drops = [];
		return;
	}
	if (frozen(fight)) return;
	if (!boss) tells(s, here, 'light');
	const broke: number[] = [];
	now.bays.forEach((b, i) => {
		const e = fight.growth.find((e) => e.id === b.id);
		if (b.id !== null && (!e || e.health <= 0)) { Object.assign(b, { id: null, left: b.left - 1 }); broke.push(i); }
		// The next one's only there once that's down.
		else if (b.id === null && b.left > 0 && !now.drops.some((d) => d.whole && d.bay === i)) b.id = Object.assign(spawn(s, part.pane, 0, 0), paneAt(fight, part, i, part.panes - b.left)).id;
	});
	if (broke.length) say(s, { type: 'got', of: part.do, x: fight.player.x, y: fight.player.y });
	for (const bay of broke) { now.drops.push({ bay, left: part.falls, of: part.falls, whole: true }); if (boss) caught(s, boss, bay); noise(s, part.sounds?.breaks, { x: part.bays[bay]!, y: fight.top - part.up }); }
	const at = chosen(s, here);
	if (at >= 0) Object.assign(now, { last: at, ago: 0 }); else now.ago += dt;
	for (const d of now.drops) {
		d.left -= dt;
		if (d.whole && !d.hit && d.left < d.of * (1 - HITS)) { d.hit = true; if (boss) felled(s, boss, d.bay); }
		if (d.left <= 0) comes(s, here, d);
	}
	now.drops = now.drops.filter((d) => d.left > 0);
	// The first time she has a board and there's something for it to stop, even if it's up already. If that comes to nothing she's told again with the next.
	const coming = now.board > 0 && Math.min(soon(s, here, fight.player), struck(fight, fight.player, 12)) < Infinity;
	if (coming && !now.coming) tells(s, here, 'board');
	now.coming = coming;
	// With nothing left to come down there's nothing for a board to stop, so she puts it down.
	if (now.board && nothing(fight, here)) { now.board = 0; say(s, { type: 'land', x: fight.player.x, y: fight.player.y, size: 8 }); }
	if (!boss && part.shakes && !now.drops.length && (now.next -= dt) <= 0) { now.next = part.shakes.every; shake(s, here, part.shakes.warns); }
}
/** She's told about the light as it wakes, and about the board when she has one and glass is on its way. */
function tells(s: Sim, { part, now }: Doing, what: 'light' | 'board'): void {
	if (!part.tells || now.told[what]) return;
	if (what === 'light') now.told.light = true;
	const { x, y } = s.fight.player, [light, board] = part.tells;
	say(s, { type: 'hint', of: what === 'light' ? part.do : `${part.do} ${what}`, says: what === 'light' ? light : board, once: true, ...(what === 'board' && { also: true as const }), x, y });
}
/** The way out gets nailed up as it wakes, a board to a beat, and it comes open by itself once it's dead. */
function nails(s: Sim, here: Doing): void {
	const { part, now } = here;
	const { boss, over } = s.fight;
	if (!part.out) return;
	if (!boss || over || (boss.id !== null && !body(s.fight))) { now.nailed = 0; return; }
	if (boss.wakes === null || boss.id !== null) return;
	const beats = Math.floor((1 - boss.wakes / total(s, boss)) * 12), some = Math.min(NAILS, beats + 1);
	if (beats >= TELLS) tells(s, here, 'light');
	if (some > now.nailed && !now.pried) { now.nailed = some; noise(s, part.sounds?.nails, { x: part.out[0], y: part.out[1] }); }
}
/** Whether it's up over her head. While it is she can't shoot, and what she was about to waits until it's down. */
function cover(s: Sim, { now }: Doing, on: boolean): void {
	const { fight } = s, p = fight.player, was = now.up;
	now.up = on && now.board > 0 && p.dashing <= 0 && !!fight.holds;
	if (now.up) p.covered = true; else delete p.covered;
	// What was coming out of a hose stops there and then, and what's left in it waits too.
	if (now.up) delete p.jet?.on;
	if (was && !now.up && on && p.still > 0 && p.charge > 0.1 && !holds(s)) release(s);
}

/** The floor under it's dangerous while it's coming down, and she's told where. */
export const soon = ({ fight }: Sim, { part, now }: Doing, at: At): number => Math.min(Infinity, ...now.drops.filter((d) => within(at, lands(fight, part, d), 4)).map((d) => d.left));
/** The only glass she aims at is what's over the light she's in, and that comes before anything but whatever's down here from up there. */
export function aims(s: Sim, here: Doing, e: Growth): number {
	if (e.kind === here.part.pane) return chosen(s, here) === here.now.bays.findIndex((b) => b.id === e.id) && s.fight.growth.length ? 2 : -1;
	return e.id === s.fight.boss?.id ? (perched(s.fight) ? -1 : 1) : 0;
}
/** Whatever she fires goes past the rest of it. */
export function ducks({ fight }: Sim, { part, now }: Doing, e: Growth): boolean {
	if (e.kind === part.pane) return now.ago > LATE || now.bays[now.last]?.id !== e.id;
	return e.id === fight.boss?.id && !!perched(fight);
}

const byOut = ({ player: p }: Fight, { part }: Doing): boolean => !!part.out && Math.hypot(p.x - part.out[0], p.y - part.out[1]) < OUT;
const boarded = ({ fight: { player: p, top } }: Sim, { part, now }: Doing): number => part.boards.findIndex((x, i) => now.planks[i]! > 0 && Math.abs(x - p.x) < PULLS.near && p.y < top + PULLS.deep);
/** The way out to pry open, the board she has to hold up, or one she could pull off. */
export function offers(s: Sim, here: Doing): At | null {
	const { fight } = s, { part, now } = here;
	// She can have them off while it's still waking, too. Once it's open, the button there is for leaving.
	if (byOut(fight, here)) return now.nailed ? { x: part.out![0], y: part.out![1] } : null;
	if (!going(fight)) return null;
	if (now.board) return { x: fight.player.x, y: fight.player.y };
	const i = nothing(fight, here) ? -1 : boarded(s, here);
	return i < 0 ? null : { x: part.boards[i]!, y: fight.top };
}
export const label = (here: Doing, fight: Fight): string => (byOut(fight, here) ? here.part.pries! : here.now.board ? here.part.holds : here.part.button);
export function pressed(s: Sim, here: Doing): void {
	const { part, now } = here, { player: p } = s.fight;
	if (byOut(s.fight, here)) { Object.assign(now, { nailed: 0, pried: true }); noise(s, part.sounds?.pries, p); say(s, { type: 'break', x: part.out![0], y: part.out![1] - 10, size: 12 }); return; }
	const i = now.board ? -1 : boarded(s, here);
	if (i < 0) return;
	now.planks[i]!--;
	now.board = part.wears;
	noise(s, part.sounds?.pulls, p);
}
/** Whether she'd do well to press it, which she does to get a board and not to walk out. */
export const worth = ({ fight }: Sim, here: Doing): boolean => !here.now.board && !byOut(fight, here);
/** Whether now's the time to have it up: something's about to land on her, and there isn't the time to shoot first. */
export const raises = (s: Sim, here: Doing, at = s.fight.player): boolean => here.now.board > 0 && Math.min(soon(s, here, at), struck(s.fight, at, 2)) < 0.45;
/** In the light under it while it's hanging there, or by a window while she hasn't a board. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { part, now } = here, up = perched(fight), { boss, player: p } = fight, bay = boss?.roost?.bay ?? -1, glass = now.bays[bay];
	if (!going(fight) || !boss || (!up && !boss.roost?.low)) return [];
	const { x, y } = lightOf(fight, part, Math.max(0, bay)), near = part.boards.flatMap((x, i) => (now.planks[i] ? [{ x, y: fight.top + PULLS.deep - 8, left: Infinity }] : [])).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
	return [...(!now.board && near ? [near] : []), ...(up && glass?.id != null ? [{ x, y, left: Infinity, must: true as const, close: part.light[3] / 3 }] : [])];
}
