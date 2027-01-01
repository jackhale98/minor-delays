import { beyondAt, climbing, doorway as wayOut, explore, gaps, hold, inCase, knocks, stepping, toTake } from './beyond.ts';
import { rid, underway } from './boss.ts';
import { hammer, settleDown, stands, upNow } from './builds.ts';
import { bring, live, spits, swell, wave } from './growth.ts';
import { hooks, pries, spill } from './habits.ts';
import { apart, arc, clamp, frozen, gift, hit, hurt, say, STAYS } from './hits.ts';
import { carsOf, wayRound } from './cars.ts';
import { pressure } from './hose.ts';
import { lurch } from './jolt.ts';
import { turnKey } from './key.ts';
import { land } from './fling.ts';
import { always, begin, changed, fills, hushed, jolts, paces, parts, stills, warned } from './parts.ts';
import { atDoorway, lastStop, stuck } from './parts/doors.ts';
import { random } from './random.ts';
import type { Fight, Input, Outcome, Player, Run, Sim, Trouble } from './state.ts';
import { clearOf, ends, flash, inWater, keepOut, opening, place, shockAt, surroundings, WALL, wornOut } from './surroundings.ts';
import { fixing } from './finds.ts';
import { archways, inDoorway, steady, walkThrough } from './home.ts';
import { trackOf } from './track.ts';
import { settles } from './loan.ts';
import { callsOff, drop, HEFT, stops } from './heft.ts';
import { again, bait, holds, moving, release, shots, special, standing, throwBait } from './weapons.ts';
import type { FightContent, Room, RoomKind } from './content.ts';

/** The rules move in steps of a sixtieth of a second, however fast the screen is. */
export const STEP = 1 / 60;
const LIT: readonly RoomKind[] = ['home', 'stop'];
const BUTTONS = ['dash', 'special', 'bait'] as const;
/** How fast she goes, in game pixels a second. Toward the back of the room or the front it's `deep` of that. */
export const SPEED = { walk: 82, wade: 58, covered: 0.75, dash: 255, deep: 0.86 };
/** How long a dash lasts, in seconds, and how much of its speed it has up and down the room. */
export const DASH = { lasts: 0.17, deep: 0.84 };
/** How long a trip between stops lasts: a third of the real time, within reason. */
export function rideLength(seconds: number): number {
	if (!(seconds > 0)) throw new RangeError('A ride needs the real time to the next stop, from the train or the timetable.');
	return clamp(seconds / 3, 18, 60);
}

const player = (x: number, y: number): Player => ({
	x, y, vx: 0, vy: 0, dx: 1, dy: 0, face: 1, still: 9, moved: 0, charge: 0, trail: [], again: [], volley: null, fire: 0.4,
	safe: 1, dashing: 0, thrown: 0, dashWait: 0, specialWait: 0, baitWait: 0, passed: [], sore: 0, primed: false
});

/** Where the side doors are in the car she's in, or the screens, if its line says. */
function along({ fleets }: FightContent, { at: { line }, train }: Run, what: 'doors' | 'screens'): number[] {
	const all = fleets[line]?.[what], car = train && carsOf(train)[train.at];
	return all?.length && car ? [...all[wayRound(car, all.length)]!] : [];
}

/** The trouble there is at any of these stops. Some that names no station is along the whole line. */
export const trouble = ({ alerts, homes }: Run, stops: readonly string[]): Trouble[] => alerts.filter((a) => !a.stations.length || stops.some((id) => !homes.includes(id) && a.stations.includes(id)));
/** The trouble at one station, and not only along the whole line. */
export const troubleAt = (run: Run, id: string): Trouble[] => trouble(run, [id]).filter((a) => a.stations.length);
/** Takes the trouble at a station away. What's at others too is still there. */
export function fix(run: Run, id: string): void { run.alerts = run.alerts.flatMap((a) => { const stations = a.stations.filter((s) => s !== id); return a.stations.length && !stations.length ? [] : [{ ...a, stations }]; }); }

/** Whether what there is to read at a station is in this room yet. It's been there all along, unless it `waits` for the lights. Where there's a place to explore, it's down there and not on the platform. */
function reads(content: FightContent, { kind }: Room, station: string, page: string, lights?: Fight['lights']): boolean {
	const below = kind === 'beyond', dark = below ? lights === 'off' : kind === 'station';
	return (below || !beyondAt(content, station)) && !(dark && content.things[page]!.waits);
}

/** Sets up a room. The place that station is in fills the roles in its layout. */
export function enter(content: FightContent, run: Run, room: string, station: string, more: Partial<Fight> = {}): Sim {
	const r = content.rooms[room]!, ride = r.kind === 'car' || r.kind === 'tunnel', bus = r.kind === 'bus', { open, madeOf, wears, twists, does } = trackOf(run).places[station]!, quiet = more.calm || more.lights === 'on', alerts = LIT.includes(r.kind) || bus || quiet || (!ride && run.homes.includes(run.at.station)) ? [] : trouble(run, ride ? run.going : [run.at.station]).map((a) => content.shifts.alerts[a.kind]!);
	const dark = quiet ? 0 : r.dark ?? (open ? 0.34 : 0.48);
	// Trouble at the station doesn't put live patches in with a boss, which is enough by itself, or in a room that's only a way through.
	const fight: Fight = {
		room, kind: r.kind, lights: null, width: r.width, top: r.top, bottom: r.bottom, open, dark: Math.max(0, ...alerts.map((a) => a.dark ?? 0)) || (open && r.darkOpen !== undefined && !quiet ? r.darkOpen : dark), shorts: !quiet && !!(r.shorts || (!r.quiet && !r.lair && alerts.some((a) => a.shorts))),
		time: 0, pause: 0, player: player(r.width / 2, (r.top + r.bottom) / 2), growth: [], coming: [], shots: [], spits: [], things: [], wires: [], hearts: [], bait: null,
		sparks: [], nextSpark: 2, braking: 0, lurch: 0, load: 1, length: 0, left: 0, waited: 0, nextWave: 0, jolt: null, stopping: false, switched: false, roam: null, raising: null, back: null, exits: [], does: begin([...r.does ?? [], ...r.kind === 'car' ? does.filter((part) => fills(part, run.train?.load)).map((part) => changed(part, r)) : []], quiet, more.lights === 'on'), nests: 0, door: null, way: null, told: 0, boss: null, calm: false, asked: false, over: null, ending: 0, happened: [], since: [], pressed: { dash: false, special: false, bait: false }, wears, twists, ...more
	};
	run.fight = fight;
	const sides = r.kind === 'car' ? along(content, run, 'doors') : [];
	fight.exits = sides.length ? sides : fight.does.flatMap(({ part }) => (part.do === 'doors' && part.at) || []);
	const last = run.log.rooms.at(-1);
	// Off and on again at the switch is all one wait.
	if (!safe(fight) && !(r.kind === 'platform' && last?.room === room && last.at === station)) run.log.rooms.push({ room, at: station, seconds: 0, lost: 0 });
	const s: Sim = { content, run, fight };
	for (const spot of r.things) {
		const kind = spot.thing ?? (spot.role === 'keep' ? content.keeps[toTake(content, run)!]?.thing : spot.role === 'tool' ? inCase(content, run) : madeOf[spot.role!]);
		if (kind && (spot.role !== 'page' || reads(content, r, station, kind, more.lights)) && (!spot.has || run.has.includes(spot.has)) && stands(spot, upNow(run))) place(s, kind, spot.x, spot.y, spot.size, null, spot.box, spot.fills);
	}
	// Up on the wall, over the edge of the floor.
	if (r.kind === 'car' && madeOf.screen) for (const x of along(content, run, 'screens')) place(s, madeOf.screen, x, r.top + 2);
	settleDown(s, r);
	return s;
}

export function step(s: Sim, input: Input): void {
	const { fight } = s, dt = STEP;
	fight.happened = fight.since;
	fight.since = [];
	if (!safe(fight)) s.run.log.rooms.at(-1)!.seconds += dt;
	for (const o of Object.values(s.run.beyond?.away ?? {})) o.for += dt;
	const { pressed } = fight;
	for (const button of BUTTONS) pressed[button] ||= !!input[button];
	// Everything freezes for a moment on a big hit. A button pressed then still counts.
	if (fight.pause > 0) { fight.pause -= dt; return; }
	fight.time += dt;
	if (input.holds) fight.holds = true; else delete fight.holds;
	// Her hands are full.
	if (fight.raising) { fight.pressed = { dash: false, special: false, bait: false }; return hammer(s, dt); }
	input = steady(s, input);
	const push = Math.min(1, Math.hypot(input.x, input.y));
	you(s, { ...input, ...pressed }, push, dt);
	pickUp(s);
	for (const button of BUTTONS) pressed[button] = false;
	const goes = paces(s);
	for (let i = 0; i < goes; i++) moment(s, dt, push);
	if (!goes) clears(fight);
	always(s, dt, true);
	if (fight.braking > 0 && !stuck(fight) && (fight.braking -= dt) <= 0) brake(s);
	if (fight.lurch > 0) fight.lurch -= dt;
	if (fight.over) { fight.ending -= dt; if (fight.climbs) Object.assign(fight.player, climbing(fight)); if (fight.steps) Object.assign(fight.player, stepping(fight)); }
	else ROOMS[fight.kind](s, input, dt);
	if (!fight.over) walkThrough(s, input, dt);
	for (let i = 0; i < goes && !fight.over; i++) parts(s, dt);
	settles(s);
}
/** What she's used up, broken or finished off goes, even while nothing else in the room moves. */
function clears(fight: Fight): void {
	fight.growth = fight.growth.filter((e) => e.health > 0);
	fight.hearts = fight.hearts.filter((h) => h.left > 0);
	wornOut(fight);
}
/** A moment for everything but her: the growth, what's in the air, and what's in the room. */
function moment(s: Sim, dt: number, push: number): void {
	const { fight } = s;
	for (const e of [...fight.growth]) if (e.health > 0) live(s, e, dt, push);
	shots(s, dt);
	again(s, dt);
	spits(s, dt);
	surroundings(s, dt);
	land(s, dt);
	always(s, dt);
	bait(s, dt);
	if (fight.lure && (fight.lure.left -= dt) <= 0) delete fight.lure;
	turnKey(s, dt);
	if (!fight.over && (fight.shorts || fight.sparks.length)) shorts(s, dt);
	fight.growth = fight.growth.filter((e) => e.health > 0);
	for (const h of fight.hearts) h.left -= dt;
	fight.hearts = fight.hearts.filter((h) => h.left > 0);
	// Whatever's on its way up waits too, if everything's stopped.
	const up = frozen(fight) ? [] : fight.coming.filter((m) => (m.left -= dt) <= 0);
	fight.coming = fight.coming.filter((m) => m.left > 0);
	for (const m of up) bring(s, m.kind, m.x, m.y, { stun: atDoorway(s, m) ? 0 : 0.25, ...(m.after !== undefined && { after: m.after }), ...(m.got && { got: m.got }) }, m.more);
}

/** Where trains stop for you: a lit platform, or home with the lights off. */
export const atPlatform = (fight: Fight): boolean => fight.kind === 'platform' || LIT.includes(fight.kind);
/** The lights are on, so nothing grows. */
export const safe = (fight: Fight): boolean => LIT.includes(fight.kind) || fight.kind === 'passage' || fight.calm || (fight.lights === 'on' && !fight.rush);

/** How many dashes she has now. They come back one at a time, a second each. */
export const dashes = (s: Pick<Sim, 'content' | 'run' | 'fight'>): number => Math.floor(1 + gift(s, 'dashes') - Math.max(0, s.fight.player.dashWait));

/** She walks over a cell and it's hers, wherever she is. */
function pickUp(s: Sim): void {
	const { fight } = s;
	if (fight.over !== 'down') for (const h of fight.hearts) if (h.left > 0 && apart(h, fight.player) < 13) heals(s, h);
}
function heals(s: Sim, h: Fight['hearts'][number]): void {
	h.left = 0;
	if (gift(s, 'spare')) Object.assign(s.fight.player, { specialWait: 0, baitWait: 0 });
	s.run.health = Math.min(s.run.full, s.run.health + 1);
	say(s, { type: 'heal', x: h.x, y: h.y });
}

/** How far up or down she has to be heading to go through a train's doors or a doorway, against how far along. Less than this and she's only following the edge. */
const BOARDS = 0.5;
/** Beside an opening in the wall: how far from its middle she still means it, how near the middle that takes her, how straight at the wall she has to push, up or down against along, and for how long, in seconds, so backing up against it in a fight isn't enough. Farther past the wall than `behind`, she's behind it. */
const BESIDE = { reach: 26, in: 6, steep: 1.5, after: 0.15, behind: 8 };
/** Which way along the wall there's an opening she's pushing right beside, or 0. If she's only walking past, there's none. Nor is there with a boss to keep clear of, when that wall's where she backs off to. */
function aside(s: Sim): number {
	const { fight } = s, p = fight.player;
	if (underway(fight)) return 0;
	for (const { x, y, up } of [...archways(s), ...gaps(s)]) {
		const off = x - p.x, far = Math.abs(off), way = Math.sign(off);
		if (far <= BESIDE.in || far >= BESIDE.reach || Math.abs(p.y - y) > BESIDE.behind || (up ? p.dy >= 0 || p.y > y + 1 : p.dy <= 0 || p.y < y - 1)) continue;
		// Between it and the end of the room there's nothing to be walking past to.
		const corner = (way > 0 ? x - WALL : fight.width - WALL - x) < BESIDE.reach && p.dx * way < 0;
		if (Math.abs(p.dy) >= Math.abs(p.dx) * (corner ? BOARDS : BESIDE.steep)) return way;
	}
	return 0;
}
/** What a dash does to the growth it goes through, and what that does for her. */
function through(s: Sim): void {
	hooks(s);
	pries(s);
	const p = s.fight.player, shock = gift(s, 'dashShock'), rusted = gift(s, 'dashRust'), back = gift(s, 'dashBack');
	if (!shock && !back) return;
	for (const e of [...s.fight.growth]) {
		if (p.passed.includes(e.id) || apart(e, p) >= 18 + s.content.enemies[e.kind]!.size) continue;
		p.passed.push(e.id);
		if (shock) { arc(s, p, e); hit(s, e, shock + (e.rusting > 0 ? rusted : 0), { touch: 'shock' }); }
		if (p.passed.length === back) { p.dashWait = Math.max(0, p.dashWait - 1); say(s, { type: 'full', x: p.x, y: p.y }); }
	}
}
/** What fills up again with time. */
const WAITS = ['dashWait', 'specialWait', 'baitWait'];
function you(s: Sim, input: Input, push: number, dt: number): void {
	const { run, fight } = s, p = fight.player, wants = push > 0.22, armed = !safe(fight);
	// Nothing of hers fills up again while everything's stopped, or she'd do best to stand there.
	const halted = stills(s);
	for (const k of ['safe', 'dashWait', 'specialWait', 'baitWait', 'thrown', 'sore'] as const) if (p[k] > 0 && !(halted && WAITS.includes(k))) p[k] -= dt;
	if (!fight.over && armed) { if (input.special) special(s); if (input.bait) throwBait(s); }
	if (wants || p.thrown > 0) callsOff(p);
	// With something heavy over her head there's no changing her mind: it lands where it said it would. Only another dash turns her.
	if (wants && (!p.heft || (input.dash && dashes(s) > 0))) { const d = Math.hypot(input.x, input.y); p.dx = input.x / d; p.dy = input.y / d; }
	if (input.dash && dashes(s) > 0 && p.thrown <= 0 && !fight.over) {
		if (armed && holds(s)) p.heft = { ...HEFT }; else delete p.heft;
		delete p.wound;
		Object.assign(p, { dashing: DASH.lasts, dashWait: Math.max(0, p.dashWait) + 1, charge: armed ? Math.min(1, p.charge + 0.3 + gift(s, 'dashCharge')) : 0, passed: [] });
		say(s, { type: 'dash', x: p.x, y: p.y });
	}
	const heading = Math.abs(p.dy) >= Math.abs(p.dx) * BOARDS, door = atPlatform(fight) && heading ? atDoor(s, input) : null, way = !heading ? null : inDoorway(s) ? 'back' : wayOut(s);
	// How far up and down she can go: through an open door on her own feet, but a hit never knocks her onto a train. Nor does walking past one.
	const go = (vx: number, vy: number, flying = false, top = fight.top + (door?.top || way === 'back' ? -10 : 4), bottom = fight.bottom + (door?.bottom || way === 'front' ? 8 : -1)) => {
		// Held at the wall first, or she'd be pushed out of whatever stands beside it and back again.
		p.x = clamp(p.x + vx * dt, ends(fight), fight.width - ends(fight));
		p.y += vy * dt;
		keepOut(s, p, 4, false, flying);
		hold(s, p);
		p.y = clamp(p.y, top, bottom);
	};
	let walking = false;
	if (p.dashing > 0) {
		// Straight into the wall counts as hitting it.
		if (armed && p.y < fight.top + 8) { flash(s, p); opening(s, p); }
		p.dashing -= dt;
		walking = true;
		// She may have been shooting the other way.
		if (Math.abs(p.dx) > 0.2) p.face = p.dx > 0 ? 1 : -1;
		go(p.dx * SPEED.dash, p.dy * SPEED.dash * DASH.deep, true);
		through(s);
		// It comes down where she stops, whatever the stick says.
		if (p.dashing <= 0 && p.heft) p.safe = Math.max(p.safe, HEFT.falls + dt);
	} else if (p.thrown <= 0 && wants && !fight.over && !p.heft) {
		const speed = (inWater(s, p) ? SPEED.wade : SPEED.walk) * (p.covered ? SPEED.covered : 1) * push, beside = aside(s);
		if (beside) fight.leaning = (fight.leaning ?? 0) + dt; else delete fight.leaning;
		const along = fight.leaning! > BESIDE.after ? beside : 0;
		walking = true;
		go((along ? along * Math.abs(p.dy) : p.dx) * speed, p.dy * speed * SPEED.deep);
		if (Math.abs(p.dx) > 0.2) p.face = p.dx > 0 ? 1 : -1;
	}
	p.vx *= Math.exp(-7 * dt);
	p.vy *= Math.exp(-7 * dt);
	if (Math.abs(p.vx) + Math.abs(p.vy) > 3) go(p.vx, p.vy, false, Math.min(p.y, fight.top + 4), Math.max(p.y, fight.bottom - 1));
	if (walking) {
		const before = pressure(p);
		p.still = 0;
		p.moved += dt;
		p.volley = null;
		if (!armed) return;
		if (p.dashing <= 0 && !p.heft && holds(s)) p.wound = true;
		p.charge = Math.min(1, p.charge + dt / 1.15 * s.content.shifts.kinds[run.kind]!.charging * (1 + gift(s, 'charging')));
		if (pressure(p) >= 1 && before < 1) say(s, { type: 'full', x: p.x, y: p.y });
		moving(s);
	} else {
		if (p.still === 0 && p.moved > 0.1 && !fight.over && armed && !p.covered && !holds(s) && !hushed(s)) release(s);
		p.still += dt;
		p.moved = 0;
		if (!fight.over && armed) stops(s, !!p.covered || hushed(s));
		if (drop(s, dt)) release(s);
	}
	if (!fight.over && armed && !p.covered) standing(s, dt);
}

/** The driverless train brakes, and everything goes on without it. */
function brake(s: Sim): void {
	const p = s.fight.player;
	say(s, { type: 'brake', x: p.x, y: p.y });
	lurch(s, s.run.direction ? 1 : -1);
}
const warn = (s: Sim) => { s.fight.braking = 1; say(s, { type: 'warning', x: s.fight.player.x, y: s.fight.player.y }); };

/** Patches of live floor: a warning, then a second and a half of current. Some are the car's own, and some are where something died. */
function shorts(s: Sim, dt: number): void {
	const { run, fight } = s, p = fight.player;
	if (fight.shorts && (fight.nextSpark -= dt) < 0) {
		fight.nextSpark = 2.4;
		fight.sparks.push(clearOf(s, { x: clamp(p.x + (random(run) - 0.5) * 120, 24, fight.width - 24), y: fight.top + 10 + random(run) * (fight.bottom - fight.top - 18), left: 2.6, hit: false }, 10));
	}
	for (const spark of fight.sparks) {
		spark.left -= dt;
		if (spark.left >= 1.5) continue;
		if (!spark.hit) { spark.hit = true; shockAt(s, spark.x, spark.y); }
		if (Math.hypot(p.x - spark.x, (p.y - spark.y) * 1.5) < 18) hurt(s, spark, spark.by ?? 'short');
		for (const e of [...fight.growth]) if (apart(e, spark) < 18) hit(s, e, 0.1, { place: true });
	}
	fight.sparks = fight.sparks.filter((spark) => spark.left > 0);
}

/** Which of the platform's two doorways she's at, from the left, or -1. A train of one car only has a door at the first. */
const doorway = ({ content, fight }: Sim) => (content.rooms[fight.room]!.doors ?? []).findIndex((x) => Math.abs(fight.player.x - x) < 13);
/** Whether that one's open, at the top edge and at the bottom. */
const atDoor = (s: Sim, { doors = 0, below = 0 }: Input): { top: boolean; bottom: boolean } => { const n = doorway(s); return { top: n >= 0 && n < doors, bottom: n >= 0 && n < below }; };
function finish(s: Sim, over: Outcome, ending: number): void { s.fight.over = over; s.fight.ending = ending; }
/** Which way she's walking off the end of the platform, if she is and that tunnel's open. Only if she's heading that way herself, as with the doors. */
export function leaving({ player: p, width }: Fight, { x, tunnels }: Input): 0 | 1 | null {
	const way = p.dashing > 0 ? p.dx : x;
	return tunnels?.down && p.x < 18 && way < 0 ? 0 : tunnels?.up && p.x > width - 18 && way > 0 ? 1 : null;
}
/** Off the platform: into a tunnel when nothing's due that way, or onto a train. */
function leave(s: Sim, input: Input): void {
	const { fight } = s, p = fight.player, way = leaving(fight, input);
	if (way !== null) { finish(s, way ? 'walked-up' : 'walked-down', 0); if (input.tunnels!.to !== undefined) fight.to = input.tunnels!.to; }
	else if (p.y < fight.top + 1 || p.y > fight.bottom + 2) {
		const at = atDoor(s, input), up = p.y < fight.top + 1;
		if (!(up ? at.top : at.bottom)) return;
		fight.door = doorway(s);
		if (!up) fight.below = true;
		finish(s, 'boarded', 0);
	}
}

/** The last nest has gone, and the rest of the growth goes with it. The lights come on, here and all over the station. */
function relight(s: Sim): void {
	const { run, fight } = s, mends = gift(s, 'mends'), { back } = fight;
	for (const e of fight.growth) { say(s, { type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y }); spill(s, e); }
	Object.assign(fight, { growth: [], spits: [], coming: [], wires: [] });
	// The last nest's cells have only just landed, and nothing's in a hurry now.
	for (const h of fight.hearts) h.left = STAYS;
	fight.player.safe = 99;
	if (back) {
		// Whatever was posted here, it's all been the one nest.
		fix(run, run.at.station);
		run.log.fixed.push(run.at.station);
		run.found.push(fixing(s.content, run.out[run.at.station]!));
	}
	say(s, { type: back ? 'steady' : 'lit', x: fight.player.x, y: fight.player.y });
	if (mends && run.health < run.full) { run.health = Math.min(run.full, run.health + mends); say(s, { type: 'heal', x: fight.player.x, y: fight.player.y }); }
	if (back) finish(s, 'steady', 2); else finish(s, 'lit', 3);
}
/** How much of the usual lot turns up by itself on a ride. */
const inside = ({ does }: Fight): number => Math.min(1, ...does.map(({ part }) => ('inside' in part ? part.inside : null) ?? 1));
/** How each kind of room goes, and what ends it. */
const ROOMS: Record<Fight['kind'], (s: Sim, input: Input, dt: number) => void> = {
	car(s, _, dt) {
		const { fight } = s, stands = stuck(fight), on = stands ? 0 : dt, gone = fight.length - (fight.left -= on);
		if (fight.calm) { if (fight.left <= 0) finish(s, 'arrived', 0); return; }
		// Fewer turn up inside when more are going to climb in.
		if (fight.left > 3 && (fight.nextWave -= on) < 0) { fight.nextWave = 6; wave(s, swell(s, inside(fight))); }
		// It can't brake if it isn't moving. If she's been warned, she's warned again once it is.
		if (stands && fight.braking > 0) { fight.braking = 0; fight.jolt = gone; }
		// Where something else jolts it, that's enough. It waits its turn if she's being warned of something.
		if (fight.jolt !== null && !stands && gone > fight.jolt && !warned(fight)) { fight.jolt = null; if (!jolts(fight)) warn(s); }
		if (fight.left < 1 && !fight.stopping) { fight.stopping = true; warn(s); }
		if (fight.left < -0.6 && !fight.growth.length && !fight.coming.length) finish(s, 'arrived', 0.5);
	},
	// There's no jolt on the way but for its stops, and she has until the last of them. From then on no cell runs out, and it goes nowhere until the bus is empty. Nothing holds it up any more, so it always is in the end. Whatever's still on the floor by then is hers.
	bus(s, _, dt) {
		const { fight } = s, on = stuck(fight) && !fight.stopping ? 0 : dt;
		fight.left -= on;
		if (fight.left > 3 && (fight.nextWave -= on) < 0) { fight.nextWave = 6; wave(s, swell(s, inside(fight))); }
		lastStop(s);
		if (fight.left <= 0) for (const h of fight.hearts) h.left = STAYS;
		if (fight.left < -0.6 && !fight.growth.length && !fight.coming.length) { for (const h of fight.hearts) { say(s, { type: 'take', x: h.x, y: h.y, toX: fight.player.x, toY: fight.player.y }); heals(s, h); } finish(s, 'arrived', 0.5); }
	},
	home: leave,
	passage() {},
	stop(s, input, dt) { leave(s, input); knocks(s, input, dt); },
	beyond(s, input, dt) { if (s.fight.lights === 'off') { if (!overrun(s.fight)) relight(s); } else explore(s, input, dt); },
	platform(s, input, dt) {
		const { fight } = s;
		leave(s, input);
		if (input.closed) return;
		fight.waited += dt;
		if ((fight.nextWave -= dt) < 0) { fight.nextWave = 7.5; wave(s, 1 + Math.min(4, Math.floor(fight.waited / 25))); }
	},
	tunnel(s) {
		const { run, fight } = s, along = fight.player.x / fight.width;
		if ((run.direction ? along : 1 - along) > 0.975) finish(s, 'arrived', 0.3);
	},
	station(s, _, dt) {
		// With the platform clear and the nests somewhere else, there's no hurry, and what they dropped is hers.
		if (!s.fight.growth.length) for (const h of s.fight.hearts) h.left = STAYS;
		// Where there's a switch, the lights are for her to put on, and where the nests are somewhere else they'll come on there. They're on already where the growth has only come back.
		if (!overrun(s.fight) && (s.fight.back || !s.content.rooms[s.fight.room]!.uses || s.fight.switched) && rid(s, dt)) relight(s);
	}
};
/** Nests are still alive in here. */
export const overrun = (fight: Fight): boolean => fight.growth.some((e) => e.nest);
