import { leaves, settle, underway } from './boss.ts';
import { comes } from './builds.ts';
import type { FightContent, Use, Way } from './content.ts';
import { enter } from './fight.ts';
import { nest } from './growth.ts';
import { clamp } from './hits.ts';
import type { Input, Opening, Player, Run, Sim } from './state.ts';
import { WALL } from './surroundings.ts';
import { minutesFrom, stand } from './track.ts';

// Home can be more than one platform: a room for each line she's brought home, with passages between them. Which rooms there are is in
// content/rooms, and so is where each passage goes, so nothing here names a line, a station or a room. A new game has one, for home's
// own line. The rest are on the far side of a passage that has to be opened, and each has to be taken back, the way the first was.

/** How near the middle of an arch counts as in it, and how near its foot she has to be, in game pixels. */
const ARCH = { half: 13, near: 7 };
/** How straight at an arch she has to be heading to go through it, up against along. With a boss about, the corner beside one is somewhere to back into, so it takes a good deal more. */
const STRAIGHT = { walks: 0.5, boss: 1.5 };
/**
 * Beside some stairs: how near the bottom step, or the top one, counts as on it, and how far out in front of it she can be and still be walking at them. That's `deep` if she's
 * going along, and `up` if she's heading up at them too. Heading `down` she's on her way round the front, unless she's `close`, when it has to be well down. If she's heading up and slides along the side of them, it's still them she's after, this far `past`.
 */
const STAIR = { near: 8, close: 34, deep: 50, up: 54, down: 0.2, past: 28 };
/** How far out of an arch she is when she's come through it, and how far along from one she's walked off. */
const OUT = 12, OFF = 48;
/** How near a gate she has to be to open it. */
const GATE = 30;

type Content = Pick<FightContent, 'rooms'>;
type At = Pick<Sim, 'content' | 'run'>;
/** An arch from the side she's on: where its foot is, which way she goes through it, what's on the other side, and which end of a passage that is. A `stair` isn't an arch: she goes onto it from beside it, and `takes` is how long she's on the steps. */
interface Arch { x: number; y: number; way: Way; to: string; by: Way | null; stair?: boolean; takes?: number }

/** Every room at home there is, whether or not it's hers yet. */
export const homeRooms = ({ rooms }: Content): string[] => Object.keys(rooms).filter((id) => rooms[id]!.kind === 'home' && !rooms[id]!.hidden).sort();
/** The room at home where a line's trains stop. */
export function roomFor(content: Content, line: string): string {
	const all = homeRooms(content), room = all.find((id) => content.rooms[id]!.line === line) ?? all[0];
	if (!room) throw new Error('No home in the content');
	return room;
}
/** The stations that are home, once these rooms are hers. Getting off at any of them, on any line, is coming home. */
export const homesOf = ({ rooms }: Content, home: string, won: readonly string[]): string[] => [...new Set([home, ...won.flatMap((id) => rooms[id]?.at ?? [])])];
/** The passages that go to or from a room at home. */
export const passagesOf = ({ rooms }: Content, room: string): string[] => Object.keys(rooms).filter((id) => Object.values(rooms[id]!.leads ?? {}).some((l) => l.room === room));
/** The ones with a gate. Any other's open from the first night. */
export const gatesOf = (content: Content, room: string): string[] => passagesOf(content, room).filter((id) => !content.rooms[id]!.open);
/** Whether there's a way through a passage. */
const isOpen = ({ rooms }: Content, { opened }: Pick<Run, 'opened'>, id: string): boolean => !!rooms[id]!.open || opened.includes(id);
/** The room at home that this one's off, if it only goes to one. It isn't on the way anywhere, so whatever happens in that room is still going on while she's in here. */
export function offOf({ rooms }: Content, id: string): string | undefined { const all = [...new Set(Object.values(rooms[id]?.leads ?? {}).map((l) => l.room))]; return all.length === 1 ? all[0] : undefined; }
/** The rooms on the far side of a passage. */
export const leadsOn = ({ rooms }: Content, passage: string, from: string): string[] => Object.values(rooms[passage]!.leads ?? {}).flatMap((l) => (l.room === from ? [] : [l.room]));

/** The gates in this room at home that are shut, and that she has what opens. */
export const unlockable = ({ content: { rooms }, run, fight: { kind, room } }: Sim): string[] => (kind === 'home' ? gatesOf({ rooms }, room).filter((id) => !run.opened.includes(id) && rooms[id]!.needs?.every((tool) => run.tools.includes(tool))) : []);
/** The one she's at. */
export function gate(s: Sim): Use | null {
	const { room, player: p } = s.fight;
	for (const id of unlockable(s)) {
		const { x, y } = Object.values(s.content.rooms[id]!.leads!).find((l) => l.room === room)!;
		if (Math.hypot(x - p.x, y - p.y) < GATE) return { does: 'open', x, y, reach: GATE, passage: id };
	}
	return null;
}
/** Opens a passage for good. Whatever she opens it with, this is how, and she's standing by it. */
export function openPassage(s: Sim, id: string): boolean {
	const { content, run } = s;
	if (content.rooms[id]?.kind !== 'passage' || isOpen(content, run, id)) return false;
	run.opened.push(id);
	comes(s, id);
	return true;
}
/** She's taken this room back, so it's hers from now on. Everywhere that's nearer to it than to the rest of home is that much less far out. */
export function win({ content, run }: At, room: string): void {
	if (!run.won.includes(room)) run.won.push(room);
	run.homes = homesOf(content, run.home, run.won);
	run.out = minutesFrom(run.homes, run.lines, content.shifts.far.change);
}

/** Gives her these powers in place of the ones she has, with the health that comes with them. */
function carries({ powers }: FightContent, run: Run, more: Run['powers']): void {
	const cells = (all: Run['powers']) => Object.entries(all).reduce((sum, [id, level]) => sum + (powers[id]!.gives.health ?? 0) * level, 0);
	run.full += cells(more) - cells(run.powers);
	run.powers = more;
	run.health = Math.min(run.health, run.full);
}
/** She fights for a room with nothing but what she picks in there. The rest waits for her. */
function setAside(content: FightContent, run: Run): void {
	run.aside = run.powers;
	carries(content, run, {});
}
/** She has them back. With `both`, what she picked in there is hers too. */
export function takeBack(content: FightContent, run: Run, both: boolean): void {
	const all = { ...run.aside };
	if (both) for (const [id, level] of Object.entries(run.powers)) all[id] = Math.min(content.powers[id]!.max, (all[id] ?? 0) + level);
	delete run.aside;
	carries(content, run, all);
}

/** Where something following her comes into a room at home, if a way's open. */
export const wayIn = ({ content: { rooms }, run }: At, room: string): { x: number; y: number } | undefined =>
	passagesOf({ rooms }, room).filter((id) => run.opened.includes(id)).flatMap((id) => Object.values(rooms[id]!.leads!)).find((l) => l.room === room);

/** Every arch she could walk through from where she is. */
function arches({ content, run, fight }: Sim): Arch[] {
	const { rooms } = content, room = rooms[fight.room]!;
	if (fight.kind === 'passage') return Object.entries(room.leads!).map(([way, { room: to, at }]) => ({ x: way === 'back' ? room.back! : way === 'left' ? 0 : fight.width, y: way === 'back' ? fight.top : (fight.top + fight.bottom) / 2, ...at, way: way as Way, to, by: null, stair: !!at }));
	if (fight.kind !== 'home' && fight.kind !== 'platform' && fight.kind !== 'station') return [];
	// With the lights off it's another room to the rules, and the same one to her.
	const here = roomFor(content, run.at.line);
	if (fight.kind !== 'platform' && fight.room !== here && fight.room !== rooms[here]!.before) return [];
	// A gate she's opened stays open. One that never had a gate is only hers once the room it's off is.
	// In a fight on part of it, the way out is the one that's `by` where she came in.
	const { part, by: near } = room;
	return passagesOf(content, here).filter((id) => (part === undefined || near) && isOpen(content, run, id) && !(rooms[id]!.open && fight.kind === 'station')).flatMap((id) => Object.entries(rooms[id]!.leads!).flatMap(([by, l]) => (l.room === here ? [{ ...(near ?? { x: l.x, y: l.y, stair: !!l.way, takes: l.takes }), way: near ? 'back' as const : l.way ?? 'back' as const, to: id, by: by as Way }] : [])));
}
/** Whether she's in the doorway in a passage's back wall, which lets her go a little past the edge of the floor. */
export const inDoorway = (s: Sim): boolean => s.fight.kind === 'passage' && arches(s).some((a) => a.way === 'back' && Math.abs(a.x - s.fight.player.x) < ARCH.half);

/** Each arch in the back wall she could walk through from here, and how far up the wall lets her go beside it. */
export const archways = (s: Sim): Opening[] => arches(s).filter((a) => a.way === 'back').map(({ x, y }) => ({ x, y: s.fight.kind === 'passage' ? y + 4 : y + ARCH.near, up: true }));

/** She walks through an arch if she's heading that way herself, as with a train's doors. One on a platform stands out from the edge, and behind it there's only its back. */
export function walkThrough(s: Sim, input: Input, dt: number): void {
	const { fight } = s;
	// Once it's dead there's its train to see off, and then the room's hers.
	if (fight.boss?.gone !== undefined || !arches(s).length) return;
	const found = heading(s, input);
	// A dash stops there too, or it'd take her past.
	if (found && input.unseen?.includes(found.to)) fight.player.dashing = 0;
	if (leaves(fight, !!found && found.to !== input.asks && !input.unseen?.includes(found.to), dt)) Object.assign(fight, { arch: { to: found!.to, by: found!.by }, held: found!.way, over: 'crossed', ending: found!.takes ?? 0 });
}
/** Which room she's about to walk through to, if she is. */
export const walksTo = (s: Sim, input: Input): string | null => heading(s, input)?.to ?? null;
/** The arch or the stairs she's on her way through. None takes her while she's still holding the way she came in by. */
function heading(s: Sim, input: Input): Arch | undefined {
	const { fight } = s, all = arches(s);
	if (!all.length || fight.held) return undefined;
	const p = fight.player, x = p.dashing > 0 ? p.dx : input.x, y = p.dashing > 0 ? p.dy : input.y, up = y < 0 && Math.abs(y) >= Math.abs(x) * STRAIGHT[underway(fight) ? 'boss' : 'walks'];
	const rises = y < -Math.abs(x) * STAIR.down, onto = (a: Arch) => { const off = (p.x - a.x) * Math.sign(x), below = p.y - a.y; return off > -STAIR.near && Math.abs(x) >= Math.abs(y) * STRAIGHT.walks && (below < ARCH.half || (rises ? below < STAIR.up : below < STAIR.deep && y <= Math.abs(x) * STAIR.down * (below < STAIR.close ? 2.5 : 1))) && off < (rises && below < ARCH.half * 2 ? STAIR.past : STAIR.near); };
	const beside = (a: Arch) => (a.stair ? onto(a) : Math.abs(p.x - a.x) < WALL + 6);
	return all.find((a) => (a.way === 'left' ? x < 0 && beside(a) : a.way === 'right' ? x > 0 && beside(a) : up && Math.abs(p.x - a.x) < ARCH.half && (fight.kind === 'passage' ? p.y < a.y + 1 : p.y > a.y && p.y < a.y + ARCH.near)));
}
/** An arch can lead straight to another in the same wall, or out beside one in the wall she's walking along, so a stick that's still held would only take her back. Those ways do nothing until she's let go of it, turned right round, or walked off. A thumb that only wanders hasn't let go. */
export function steady(s: Sim, input: Input): Input {
	const { fight } = s, { held } = fight, { x, y } = input;
	if (!held) return input;
	const by = arches(s).filter((a) => Math.abs(a.x - fight.player.x) < OFF).map((a) => a.way), shut = (way: Way) => held === way || by.includes(way);
	if (!by.length || Math.hypot(x, y) < 0.2 || (held === 'back' ? y : held === 'left' ? x : -x) > 0.2) { delete fight.held; return input; }
	return { ...input, x: shut(x < 0 ? 'left' : 'right') ? 0 : x, y: y < 0 && shut('back') ? 0 : y };
}

/** Whether she's still heading out of the way she came in by, so there's nothing for a held stick to take her back through. */
const onward = (held: Way | undefined, by: Way | null | undefined): boolean => (held === 'right' && by === 'left') || (held === 'left' && by === 'right');
/** Out of one room at home and into the next. One that isn't hers yet is as the growth left it, every time she comes in. */
export function cross(content: FightContent, run: Run): void {
	const { arch, held, player: was, room: from } = run.fight!, { rooms } = content, to = rooms[arch!.to]!, kept: Partial<Player> = { dashWait: was.dashWait, specialWait: was.specialWait, baitWait: was.baitWait, still: 0, safe: 0.8 };
	if (to.kind === 'passage') {
		// It doesn't follow her out of there, and she gets her breath back. What she picked up in there was for that fight.
		if (rooms[from]!.kind === 'station') { takeBack(content, run, false); Object.assign(run, { health: run.full, risen: 0 }); }
		const { by } = arch!, at = to.leads![by!]?.at, { fight } = enter(content, run, arch!.to, run.at.station, { ...(!onward(held, by) && { held }) });
		Object.assign(fight.player, kept, at ? { x: at.x + (by === 'left' ? OUT : -OUT), y: at.y, face: by === 'left' ? 1 : -1 } : by === 'back' ? { x: to.back!, y: fight.top + OUT, face: -1 } : { x: by === 'left' ? WALL + OUT : fight.width - WALL - OUT, y: clamp(was.y, fight.top + 6, fight.bottom - 4), face: by === 'left' ? 1 : -1 });
		// Out of the dark, whatever follows her has been waiting in here.
		if (rooms[from]!.kind !== 'station') fight.came = at ?? { x: by === 'back' ? to.back! : by === 'left' ? 0 : fight.width, y: by === 'back' ? fight.top : fight.player.y };
		return;
	}
	const lead = Object.values(rooms[from]!.leads!).find((l) => l.room === arch!.to)!, lit = run.won.includes(arch!.to), { x, y, way }: typeof lead = (!lit && rooms[to.before!]!.by && { ...rooms[to.before!]!.by!, room: arch!.to }) || lead;
	// Buses are for the line she was on. Whoever has the alerts says what there is on this one.
	if (to.line !== run.at.line) run.buses = [];
	run.at = stand(run.lines, to.line!, to.at ?? run.home);
	// A trip starts from whichever of them she gets on at.
	run.been = [run.at.station];
	if (!lit) setAside(content, run);
	const s = enter(content, run, lit ? arch!.to : to.before!, run.at.station, { ...(!onward(held, way) && { held }), ...(lit && { nextWave: 5 }) });
	Object.assign(s.fight.player, kept, way ? { x: way === 'right' ? x - OUT : x + OUT, y, face: way === 'right' ? -1 : 1 } : { x, y: y + OUT, face: x < s.fight.width / 2 ? 1 : -1 });
	if (lit) s.fight.came = { x, y }; else { if (to.before && rooms[to.before]!.nests) nest(s); settle(s); }
}
