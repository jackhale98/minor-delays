import { fightContent, lines, rails } from '../src/content/index.ts';
import type { Box, FightContent } from '../src/rules/content.ts';
import { STEP } from '../src/rules/fight.ts';
import { type Boarding, MEANS, Shift } from '../src/rules/shift.ts';
import type { Fight, Growth, Happened, Input, Position } from '../src/rules/state.ts';

// These start from Maverick wherever the game's home is, to have a few stations each way.
export const { line, places } = lines.get('Blue')!, stations = line.stations.map((s) => s.id), HOME = stations.indexOf('place-mvbcl');
/** The line, as a shift takes it. */
export const LINES = { [line.id]: rails(lines.get('Blue')!) };
/** Somewhere on the line, by its place in the list, and the ids of a few of its stations. */
export const where = (i: number): Position => ({ line: line.id, station: stations[i]!, platform: 'both' }), ids = (...all: number[]) => all.map((i) => stations[i]!);
/** Makes everywhere this many minutes from home. */
export const away = (s: Shift, minutes: number): void => { for (const id of Object.keys(s.run.out)) s.run.out[id] = minutes; };
export const [RIVET, COIL] = ['rivet-gun', 'third-rail-coil'];
/** All there are, with the one she starts with first. Whole fights take turns with them, so one more weapon isn't that many more fights. */
export const WEAPONS = [RIVET!, ...Object.keys(fightContent.weapons).filter((id) => id !== RIVET && !fightContent.weapons[id]!.hidden)];
export const STILL: Input = { x: 0, y: 0 };
/** Nothing's running, so both ends of the platform are open. */
export const OPEN = { down: true, up: true };
/** Down to the front of a platform and along it, past any stairs, to walk off the end. */
export const alongFront = (s: Shift, x = 1, tunnels = OPEN) => ({ x, y: f(s).player.y < f(s).bottom - 8 ? 1 : 0, tunnels });

/** The game with every station's nests on its platform, which is what most tests want of the next one along. The stations with a room for theirs are in nests.test.ts. */
export const plain: FightContent = { ...fightContent, beyond: Object.fromEntries(Object.entries(fightContent.beyond).map(([id, b]) => [id, { ...b, hidden: b.lights }])) };
export const start = (weapon = RIVET, more: Partial<Parameters<typeof Shift.start>[1]> = {}, content = plain) => Shift.start(content, { seed: 1, weapon, kind: 'day', lines: LINES, line: line.id, home: stations[HOME]!, lit: [stations[HOME]!], ...more });
export const TRAIN: Boarding = { trip: 'test', service: 'test', direction: 1, to: stations.at(-1)!, load: 'busy', cars: [] };
/** Straight onto a train, without the walk. Every car is as full as the train. */
export function board(s: Shift, more: Partial<Boarding> = {}, seconds = 180) { const train = { ...TRAIN, ...more }; s.run.phase = 'boarding'; return s.board({ loads: Array<string>(Math.max(6, train.cars.length)).fill(train.load), ...train }, seconds); }
/** Something big that's holding a platform is dead, however she did it. */
export const beat = ({ boss }: Fight): void => void Object.assign(boss!, { wakes: 0, id: -1 });
/** Stands her at the foot of an arch at home, or by the bottom step of some stairs. Returns which way she goes from there. */
export function approach({ player }: Pick<Fight, 'player'>, { x, y, way }: { x: number; y: number; way?: 'left' | 'right' }): { x: number; y: number } {
	const to = { x: way === 'left' ? -1 : way === 'right' ? 1 : 0, y: way ? 0 : -1 };
	Object.assign(player, way ? { x: x - to.x * 14, y } : { x, y: y + 12 });
	return to;
}
/** Burns out every nest, or whatever else is holding it, and waits for the lights. */
export function light(s: Shift): void { if (f(s).boss) beat(f(s)); for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); s.run.health = s.run.full; run(s, f(s).boss ? 20 : 4); }
/** A car with nothing in it and nothing coming, to put things in. */
export function empty(weapon = RIVET, content = plain, at = HOME): Shift {
	const shift = start(weapon, { home: stations[at]! }, content);
	board(shift);
	Object.assign(shift.run.fight!, { things: [], nextWave: 1e6, jolt: null, shorts: false });
	return shift;
}
export const f = (s: Shift) => s.run.fight!;
export function put(s: Shift, kind: string, x: number, y: number, more: Partial<Growth> = {}): Growth {
	const e: Growth = { id: s.run.ids++, kind, nest: false, dead: false, x, y, vx: 0, vy: 0, health: 50, full: 50, face: 1, asleep: false, stun: 1e6, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 1e6, second: 1e6, phase: 0, ax: 0, ay: 0, held: 0, ...more };
	f(s).growth.push(e);
	return f(s).growth.at(-1)!;
}
export function thing(s: Shift, kind: string, x: number, y: number, size?: number, box?: Box) {
	const t = s.content.things[kind]!;
	f(s).things.push({ id: s.run.ids++, kind, x, y, size: size ?? t.size, health: t.health ?? null, left: null, live: null, spent: 0, ...(box && { box }) });
}
/** She's been standing there a moment with nothing else to press, so the way out's hers to take. */
export const settle = (s: Shift): Shift => { f(s).time += MEANS; return s; };
/** Runs for some seconds and collects everything that happened. */
export function run(s: Shift, seconds: number, input: Input | ((t: number) => Input) = STILL): Happened[] {
	const all: Happened[] = [];
	for (let t = 0; t < seconds; t += STEP) { s.step(typeof input === 'function' ? input(t) : input); all.push(...(s.run.fight?.happened ?? [])); }
	return all;
}
export const did = (happened: Happened[], type: Happened['type']) => happened.filter((h) => h.type === type).length;
