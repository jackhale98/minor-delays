import { between, pick, random } from './random.ts';

// A small game to play while waiting. Growth crawls along the line to the platform she's standing on, and climbs aboard any train
// that's coming to it. She cuts the power under it. The rules don't know which line this is or where its trains come from: they're
// told where each one is at every step, and they never move one.

/** A stretch of track between two stations, by their places in the line's list. Branches are only more of these. */
export type Stretch = readonly [from: number, to: number];
/** A train that's really out there: which stretch it's on and how far along, how much growth it had before anyone touched a switch, and whether it's still to come to her platform. */
export interface Light { id: string; on: number; at: number; load: number; coming: boolean }
/** One growth on the track. It's asleep for a moment as it comes up. */
export interface Crawler { id: number; on: number; at: number; asleep: number; starved: number }
/** The growth on a train: now, and when it was first seen. And how much longer the train's drawing hard after a cut. */
export interface Aboard { now: number; was: number; pull: number }
export type Clack = { type: 'cut' | 'back' | 'spent'; on: number } | { type: 'starved' | 'boarded' | 'taken' | 'shaken'; on: number; at: number; train?: string } | { type: 'arrived' };
export interface Switchboard {
	seed: number; ids: number; time: number;
	/** Seconds until each stretch's power is back, or 0 when it's on, and until its switch has cooled down enough to throw again. */
	dark: number[]; hot: number[];
	/** How many cuts are ready. Part of one is on its way. */
	fuses: number;
	growth: Crawler[]; next: number;
	trains: Record<string, Aboard>;
	/** What's just happened, for the sounds. */
	happened: Clack[];
}
export interface Hand {
	/** The station she's at, and the train she's waiting for. What gets as far as her platform gets on that one. */
	here: number; mine: string | null;
	lights: readonly Light[];
	/** How many minutes it's been since a train ran over each stretch. */
	since: readonly number[];
	/** The stretch she's just cut. */
	cut?: number;
}

export const RULES = {
	/** How long a cut lasts, and how long growth can go without, in seconds. A real train coasts for longer than that, so none of them ever has to stop. */
	dark: 3, starve: 1.4,
	/** How many cuts she can have ready, how long each takes to come back, and how long a switch takes to cool. */
	most: 3, refill: 3, cool: 6,
	/** Stretches a second, and how much faster for every train out there: the more there are, the more current there is for it. */
	crawl: 0.13, each: 0.009,
	/** Seconds between two coming up, when a stretch has gone this many minutes without a train on average. */
	sprout: 1.7, usual: 4, nap: 1, start: 5, crowd: 18,
	/** How long a train draws hard after a cut, how far off that's felt, and how much faster growth goes to it. */
	pull: 4, felt: 1.3, hurry: 1.8,
	reach: 0.08, full: 6
};
/** The most growth a train can carry. */
export const FULL = RULES.full;

export const begin = (seed: number, stretches: number): Switchboard => ({ seed: seed | 0, ids: 1, time: 0, dark: Array<number>(stretches).fill(0), hot: Array<number>(stretches).fill(0), fuses: RULES.most, growth: [], next: 0.4, trains: {}, happened: [] });

/** How far it is to somewhere from each station, in stretches of live track. */
function ways(line: readonly Stretch[], dark: readonly number[], from: readonly (readonly [node: number, away: number])[]): Map<number, number> {
	const far = new Map<number, number>(), near = (n: number, d: number) => { if (d < (far.get(n) ?? Infinity)) { far.set(n, d); return true; } return false; };
	for (const [n, d] of from) near(n, d);
	for (let more = true; more;) { more = false; line.forEach(([a, b], i) => { if (!dark[i] && (near(a, (far.get(b) ?? Infinity) + 1) || near(b, (far.get(a) ?? Infinity) + 1))) more = true; }); }
	return far;
}

/** Moves everything on by a moment. The same start, trains and cuts always come out the same. */
export function step(s: Switchboard, line: readonly Stretch[], { here, mine, lights, since, cut }: Hand, dt: number): void {
	const say = (c: Clack) => s.happened.push(c), first = !s.time;
	s.time += dt;
	s.happened = [];
	for (const l of lights) s.trains[l.id] ??= { now: l.load, was: l.load, pull: 0 };
	const aboard = (id: string) => { const t = s.trains[id]!; t.now = Math.min(RULES.full, t.now + 1); };
	s.fuses = Math.min(RULES.most, s.fuses + dt / RULES.refill);
	s.hot = s.hot.map((left) => Math.max(0, left - dt));
	if (cut !== undefined && line[cut] && !s.dark[cut]) {
		if (s.fuses >= 1 && !s.hot[cut]) { s.fuses--; s.hot[cut] = RULES.dark + RULES.cool; s.dark[cut] = RULES.dark; say({ type: 'cut', on: cut }); }
		else say({ type: 'spent', on: cut });
	}
	for (const t of Object.values(s.trains)) t.pull = Math.max(0, t.pull - dt);
	s.dark.forEach((left, on) => {
		if (!left) return;
		const after = Math.max(0, left - dt), drops = RULES.dark - RULES.starve;
		s.dark[on] = after;
		// A train coasts through with its lights out, and one lets go. Then it draws hard to get its speed back, and that's what growth comes for.
		for (const l of lights) if (l.on === on) {
			const t = s.trains[l.id]!;
			if (left > drops && after <= drops && t.now) { t.now--; say({ type: 'shaken', on, at: l.at, train: l.id }); }
			if (!after) t.pull = RULES.pull;
		}
		if (!after) say({ type: 'back', on });
	});
	// It comes up where no train's been for a while, and there's more of it the longer that is. Never right by her.
	const ages = line.map((ends, i) => (s.dark[i] || ends.includes(here) ? 0 : 0.7 + (since[i] ?? 0))), usual = ages.reduce((sum, a) => sum + a, 0) / line.length / RULES.usual;
	const sprout = () => { const on = pick(s, ages.map((a, i) => [i, a] as const)); if (on !== undefined && ages[on] && s.growth.length < RULES.crowd) s.growth.push({ id: s.ids++, on, at: 0.2 + random(s) * 0.6, asleep: RULES.nap, starved: 0 }); };
	if (first) for (let i = 0; i < RULES.start; i++) sprout();
	if ((s.next -= dt * Math.sqrt(usual)) <= 0) { s.next = between(s, 0.7, 1.3) * RULES.sprout; sprout(); }

	const pace = (RULES.crawl + RULES.each * lights.length) * dt, home = ways(line, s.dark, [[here, 0]]);
	const pulls = lights.filter((l) => s.trains[l.id]!.pull > 0 && !s.dark[l.on]).map((l) => ({ l, far: ways(line, s.dark, [[line[l.on]![0], l.at], [line[l.on]![1], 1 - l.at]]) }));
	s.growth = s.growth.filter((g) => {
		const [a, b] = line[g.on]!;
		if (g.asleep > 0) g.asleep -= dt;
		if (s.dark[g.on]) {
			if ((g.starved += dt) >= RULES.starve) { say({ type: 'starved', on: g.on, at: g.at }); return false; }
			// Out by the nearer end, if there's light there.
			return g.asleep > 0 || move(g, g.at < 0.5 ? -1 : 1, pace, home);
		}
		g.starved = 0;
		if (g.asleep > 0) return true;
		// Aboard the first train it comes to that's going to her, or any that's drawing hard.
		const by = lights.find((l) => l.on === g.on && Math.abs(l.at - g.at) <= RULES.reach && (l.coming ? s.trains[l.id]!.now < RULES.full : s.trains[l.id]!.pull > 0));
		if (by) { if (by.coming) aboard(by.id); say({ type: by.coming ? 'boarded' : 'taken', on: g.on, at: by.at, train: by.id }); return false; }
		const to = pulls.map(({ l, far }) => ({ far, l, d: l.on === g.on ? Math.abs(l.at - g.at) : Math.min(g.at + (far.get(a) ?? Infinity), 1 - g.at + (far.get(b) ?? Infinity)) })).sort((x, y) => x.d - y.d)[0];
		if (to && to.d < RULES.felt) return move(g, to.l.on === g.on ? Math.sign(to.l.at - g.at) : g.at + (to.far.get(a) ?? Infinity) < 1 - g.at + (to.far.get(b) ?? Infinity) ? -1 : 1, pace * RULES.hurry, to.far);
		const down = g.at + (home.get(a) ?? Infinity), up = 1 - g.at + (home.get(b) ?? Infinity);
		// With the way there cut off, it comes up to the edge of the dark and waits.
		const all = down === Infinity && up === Infinity ? ways(line, [], [[here, 0]]) : null;
		return move(g, (all ? g.at + all.get(a)! < 1 - g.at + all.get(b)! : down < up) ? -1 : 1, pace, all ?? home);
	});

	/** Along the track, and on into the next live stretch, by the shorter way where it forks. False once it's got to her platform. */
	function move(g: Crawler, way: number, by: number, far: Map<number, number>): boolean {
		g.at += way * by;
		if (g.at > 0 && g.at < 1) return true;
		const node = line[g.on]![g.at <= 0 ? 0 : 1], other = (i: number) => line[i]![line[i]![0] === node ? 1 : 0]!;
		if (node === here && !s.dark[g.on]) { if (mine !== null && s.trains[mine]) aboard(mine); say({ type: 'arrived' }); return false; }
		const on = line.map((_, i) => i).filter((i) => i !== g.on && !s.dark[i] && line[i]!.includes(node)).sort((i, j) => (far.get(other(i)) ?? Infinity) - (far.get(other(j)) ?? Infinity))[0];
		if (on === undefined) g.at = Math.min(0.999, Math.max(0.001, g.at));
		else { g.on = on; g.at = line[on]![0] === node ? 0.001 : 0.999; }
		return true;
	}
}

/** How much less there is on a train than when it was first seen, from 0 to 1. It's never worse than leaving it alone. */
export const cleared = (t: Aboard | undefined): number => (t?.was ? Math.max(0, 1 - t.now / t.was) : 0);
