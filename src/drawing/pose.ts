import { HEFT } from '../rules/heft.ts';
import { pressure, spraying } from '../rules/hose.ts';
import type { Fight } from '../rules/state.ts';

/** What the drawing remembers about someone between steps, because the rules don't need to. */
export interface Memory {
	x: number; y: number;
	/** Pixels walked. The walk moves on by distance and not by time, so feet don't slide. */
	walked: number;
	/** Seconds since each of these. */
	shot: number; hurt: number; braked: number; down: number; blow: number; pound: number;
	/** The most shots a release has had left, to show it running down. */
	release: number;
	/** Which way the last knock went. */
	knocked: 1 | -1;
	/** Which way she was facing, how long she'd been running when she last was, and the seconds since she turned round. */
	face: 1 | -1; ran: number; turned: number;
	/** Whether she was standing still. */
	stood: boolean;
}
export const remember = (): Memory => ({ x: 0, y: 0, walked: 0, shot: 9, hurt: 9, braked: 9, down: 0, blow: 9, pound: 9, release: 0, knocked: 1, face: 1, ran: 0, turned: 9, stood: true });

export type Light = 'low' | 'some' | 'more' | 'full';
/** `frame` is the one that fits best. The rest are what to use when the art doesn't have it. */
export interface Pose { frames: string[]; left: boolean; light: Light; flash: boolean }

/** One walking frame for every so many pixels, from the length of a step. */
export const STRIDE = 5.5;
/** How many frames there are before the walk starts over. */
export const STEPS = 8;
/** How long each lasts, in seconds. `turn` is for each of its two. A stop is quicker when there's something to shoot. */
const LASTS = { turn: 0.06, skid: 0.07, stop: 0.16, slide: 0.04, hurt: 0.3, braced: 0.5, kick: 0.04, settle: 0.16, aiming: 0.7, raising: 0.09, blow: 0.11, pound: 0.2, fall: 0.16, breath: 1.1 };

/** She has to have run this long, in seconds, for it to show when she turns round or stops. A thumb that wobbles on the stick isn't a turn. */
const RAN = 0.15;

/** Call once for each step of the rules, before `pose`. */
export function watch(m: Memory, fight: Fight, dt: number): void {
	const p = fight.player;
	for (const k of ['shot', 'hurt', 'braked', 'blow', 'pound'] as const) m[k] += dt;
	const far = Math.hypot(p.x - m.x, p.y - m.y);
	if (far < 12) m.walked += far;
	// Held at a wall, she has both feet on the floor.
	if (p.still === 0 && far < 0.05) m.walked = STRIDE * 1.5;
	m.turned += dt;
	if (p.still === 0) {
		if (p.face !== m.face && m.ran > RAN && !m.stood && m.turned > RAN) m.turned = 0;
		m.ran = m.stood ? dt : m.ran + dt;
	}
	Object.assign(m, { x: p.x, y: p.y, face: p.face, stood: p.still > 0 });
	// Walking lowers the weapon, so it has to come up again.
	if (p.still === 0) m.shot = m.pound = 9;
	for (const h of fight.happened) {
		if (h.type === 'shoot' || h.type === 'volley' || h.type === 'dribble' || h.type === 'swing') m.shot = 0;
		else if (h.type === 'pound') m.pound = 0;
		else if (h.type === 'knock') m.blow = 0;
		else if (h.type === 'hurt') { m.hurt = 0; if (Math.abs(p.vx) > 1) m.knocked = p.vx > 0 ? 1 : -1; }
		else if (h.type === 'brake') { m.braked = 0; if (Math.abs(p.vx) > 1) m.knocked = p.vx > 0 ? 1 : -1; }
	}
	m.release = p.volley && p.volley.left > 0 ? Math.max(m.release, p.volley.left) : 0;
	m.down = fight.over === 'down' ? m.down + dt : 0;
}

const light = (charge: number): Light => (charge >= 1 ? 'full' : charge > 0.5 ? 'more' : charge > 0.12 ? 'some' : 'low');

/** Which frame shows what someone is doing. When several things are going on, the first in this list wins. */
export function pose(m: Memory, fight: Fight, /** Which way she's spraying, if it's falling short of the boss. */ short: number | null = null): Pose {
	const p = fight.player, left = p.face < 0, charge = p.volley && m.release ? p.volley.left / m.release : pressure(p);
	const as = (frames: string[], facing = left, flash = false): Pose => ({ frames, left: facing, light: light(charge), flash });
	if (fight.over === 'down') return as([`down${Math.min(3, 1 + Math.floor(m.down / LASTS.fall))}`, 'down1', 'hurt'], m.knocked > 0);
	// Thrown or hit, you go backward, so you face the way you came from.
	if (p.thrown > 0) return as(['thrown', 'hurt'], m.knocked > 0);
	if (m.hurt < LASTS.hurt) return as(['hurt'], m.knocked > 0);
	if (p.heft && !fight.over) return as([p.dashing > 0 || (p.heft.stop && p.heft.falls > HEFT.falls) ? 'heft1' : p.heft.falls > 0 ? 'heft2' : 'heft3', 'fire2'], p.dashing > 0 && Math.abs(p.dx) > 0.2 ? p.dx < 0 : left);
	// One that hit nothing doesn't hold her there, but it still has to come up again if she stays.
	if (m.pound < LASTS.pound && p.dashing <= 0 && p.still > 0) return as(['heft3', 'fire2']);
	if (p.dashing > 0) return as(['dash', 'walk1'], Math.abs(p.dx) > 0.2 ? p.dx < 0 : left);
	if (m.braked < LASTS.braced && p.still > 0) return as(['braced']);
	if (fight.raising && p.still > 0) return as([m.blow < LASTS.blow ? 'hammer2' : 'hammer1'], false);
	const step = 1 + Math.floor(m.walked / STRIDE) % STEPS;
	if (p.still === 0) {
		const turn = 1 + Math.floor(m.turned / LASTS.turn), kinds = turn < 3 ? [`turn${turn}`, `walk${step}`] : [`walk${step}`];
		return as([...(p.charge >= 1 ? [turn < 3 ? `fullturn${turn}` : `full${step}`] : []), ...kinds]);
	}
	// Water kicks for as long as it's coming out.
	if (spraying(fight) || short !== null) return as([Math.floor(fight.time * 14) % 2 ? 'fire3' : 'fire1', 'fire1'], short === null ? left : Math.cos(short) < 0);
	if (m.shot < LASTS.kick) return as(['fire2', 'fire1'], left, true);
	if (m.shot < LASTS.settle) return as(['fire3', 'fire1']);
	const more = !!p.volley && p.volley.left > 0, aim = light(charge) === 'full' ? ['fire1'] : ['fire3', 'fire1'];
	if (m.ran > RAN && m.shot >= LASTS.aiming && p.still < (more ? LASTS.slide : LASTS.stop)) return as([p.still < LASTS.skid ? 'stop1' : 'stop2', ...(more ? ['raise', ...aim] : ['stand1'])]);
	// The weapon comes up before the first shot and goes down after the last.
	if (m.shot >= LASTS.aiming && (more ? p.still < LASTS.raising : m.shot < LASTS.aiming + LASTS.raising)) return as(['raise', ...aim]);
	if (m.shot < LASTS.aiming || more) return as(aim);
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
