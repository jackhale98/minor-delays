import type { Fight } from '../rules/state.ts';

/** What the drawing remembers about someone between steps, because the rules don't need to. */
export interface Memory {
	x: number; y: number;
	/** Pixels walked. The walk moves on by distance and not by time, so feet don't slide. */
	walked: number;
	/** Seconds since each of these. */
	shot: number; hurt: number; braked: number; down: number; blow: number;
	/** The most shots a release has had left, to show it running down. */
	release: number;
	/** Which way the last knock went. */
	knocked: 1 | -1;
}
export const remember = (): Memory => ({ x: 0, y: 0, walked: 0, shot: 9, hurt: 9, braked: 9, down: 0, blow: 9, release: 0, knocked: 1 });

export type Light = 'low' | 'some' | 'more' | 'full';
/** `frame` is the one that fits best. The rest are what to use when the art doesn't have it. */
export interface Pose { frames: string[]; left: boolean; light: Light; flash: boolean }

/** One walking frame for every so many pixels, from the length of a step. */
const STRIDE = 6.25;
/** How long each lasts, in seconds. */
const LASTS = { hurt: 0.3, braced: 0.5, kick: 0.04, settle: 0.16, aiming: 0.7, raising: 0.09, blow: 0.11, fall: 0.16, breath: 1.1 };

/** Call once for each step of the rules, before `pose`. */
export function watch(m: Memory, fight: Fight, dt: number): void {
	const p = fight.player;
	for (const k of ['shot', 'hurt', 'braked', 'blow'] as const) m[k] += dt;
	const far = Math.hypot(p.x - m.x, p.y - m.y);
	if (far < 12) m.walked += far;
	Object.assign(m, { x: p.x, y: p.y });
	// Walking lowers the weapon, so it has to come up again.
	if (p.still === 0) m.shot = 9;
	for (const h of fight.happened) {
		if (h.type === 'shoot' || h.type === 'volley') m.shot = 0;
		else if (h.type === 'knock') m.blow = 0;
		else if (h.type === 'hurt') { m.hurt = 0; if (Math.abs(p.vx) > 1) m.knocked = p.vx > 0 ? 1 : -1; }
		else if (h.type === 'brake') { m.braked = 0; if (Math.abs(p.vx) > 1) m.knocked = p.vx > 0 ? 1 : -1; }
	}
	m.release = p.volley && p.volley.left > 0 ? Math.max(m.release, p.volley.left) : 0;
	m.down = fight.over === 'down' ? m.down + dt : 0;
}

const light = (charge: number): Light => (charge >= 1 ? 'full' : charge > 0.5 ? 'more' : charge > 0.12 ? 'some' : 'low');

/** Which frame shows what someone is doing. When several things are going on, the first in this list wins. */
export function pose(m: Memory, fight: Fight): Pose {
	const p = fight.player, left = p.face < 0, charge = p.volley && m.release ? p.volley.left / m.release : p.charge;
	const as = (frames: string[], facing = left, flash = false): Pose => ({ frames, left: facing, light: light(charge), flash });
	if (fight.over === 'down') return as([`down${Math.min(3, 1 + Math.floor(m.down / LASTS.fall))}`, 'down1', 'hurt'], m.knocked > 0);
	// Thrown or hit, you go backward, so you face the way you came from.
	if (p.thrown > 0) return as(['thrown', 'hurt'], m.knocked > 0);
	if (m.hurt < LASTS.hurt) return as(['hurt'], m.knocked > 0);
	if (p.dashing > 0) return as(['dash', 'walk1'], Math.abs(p.dx) > 0.2 ? p.dx < 0 : left);
	if (m.braked < LASTS.braced && p.still > 0) return as(['braced']);
	if (fight.raising && p.still > 0) return as([m.blow < LASTS.blow ? 'hammer2' : 'hammer1'], false);
	const step = 1 + Math.floor(m.walked / STRIDE) % 4;
	if (p.still === 0) return as([...(p.charge >= 1 ? [`full${step}`] : []), `walk${step}`]);
	if (m.shot < LASTS.kick) return as(['fire2', 'fire1'], left, true);
	if (m.shot < LASTS.settle) return as(['fire3', 'fire1']);
	const more = !!p.volley && p.volley.left > 0, aim = light(charge) === 'full' ? ['fire1'] : ['fire3', 'fire1'];
	// The weapon comes up before the first shot and goes down after the last.
	if (m.shot >= LASTS.aiming && (more ? p.still < LASTS.raising : m.shot < LASTS.aiming + LASTS.raising)) return as(['raise', ...aim]);
	if (m.shot < LASTS.aiming || more) return as(aim);
	// Nothing to shoot at, so she can see to holding on.
	if (fight.curve && fight.curve.held) return as(['braced']);
	return as([`stand${1 + Math.floor(fight.time / LASTS.breath) % 2}`]);
}

/** How long each frame of something being bought is up, and the last of them, in seconds. */
const OUT = { each: 0.12, last: 1.2 };
/** Which frame shows something that sells things: what's been bought is on its way out, or there's enough to buy something. `since` is how long ago she bought it. */
export function selling(frames: Record<string, unknown>, since: number | null, enough: boolean): string | null {
	if (since !== null && frames.out1) {
		const n = Object.keys(frames).filter((name) => /^out\d+$/.test(name)).length;
		if (since < (n - 1) * OUT.each + OUT.last) return `out${Math.min(n, 1 + Math.floor(since / OUT.each))}`;
	}
	return enough && frames.ready ? 'ready' : null;
}

/** Whether the lamp on a tool's case is on. It flashes twice and rests, in seconds, and nothing else does that. */
export const flashes = (time: number): boolean => { const at = time % 1.4; return at < 0.2 || (at > 0.36 && at < 0.56); };

/** Which frame a thing's in. One she hasn't read yet catches the light now and then. */
export const frameOf = (health: number | null, full: number | undefined, glints: boolean, time: number): 'worn' | 'glint' | 'whole' => (health !== null && health < (full ?? 0) ? 'worn' : glints && time % 3 < 0.12 ? 'glint' : 'whole');
