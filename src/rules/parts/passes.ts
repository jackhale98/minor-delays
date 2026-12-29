import { word } from '../../content/shape.ts';
import { say } from '../hits.ts';
import { lurch, planted } from '../jolt.ts';
import type { Beat, On } from '../parts.ts';
import type { Sim } from '../state.ts';

/** Another train goes by on the next track, and the room jolts. `source` is where it says there's a track there. */
export interface Passes extends Beat { do: 'passes'; source: string }
/** Which way it's going. */
export interface Passing { way: 1 | -1 }
export type Doing = On<Passes, Passing>;

/** How long it takes to go by. */
export const PASSING = 1.6;

export const shape = { source: word };
export const jolts = true;
/** Everywhere at once. */
export const soon = (_: Sim, { left }: Doing): number => left;

/** The first comes the other way, and the next from behind. */
export function start(s: Sim, { turn }: Doing): Passing {
	const { run, fight: { player: p } } = s, ahead = run.direction ? 1 : -1, way = turn % 2 ? ahead : -ahead as 1 | -1;
	say(s, { type: 'nears', way, x: p.x, y: p.y });
	return { way };
}
export function comes(s: Sim, { now }: Doing): void {
	const { fight: { player: p } } = s, { way } = now!;
	say(s, { type: 'passes', way, x: p.x, y: p.y });
	lurch(s, way, (e) => planted(s, e));
}
export const step = (_: Sim, { left }: Doing): boolean => left < -PASSING;
