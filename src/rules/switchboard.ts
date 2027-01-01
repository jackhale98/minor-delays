import { between, pick, random } from './random.ts';

// A small game to play while waiting. A train out on the line is marked, or a few at once, and growth crawls along the rail to climb
// aboard. A cut does two jobs: what's in the dark starves, and what comes up to it turns back. There are never enough cuts to take growth
// one by one, so the thing to get good at is holding it off until there's a handful in one place. The rules don't know which line this is
// or where its trains come from: they're told where each one is at every step, and they never move one.

/** A stretch of track between two stations, by their places in the line's list. Branches are only more of these. */
export type Stretch = readonly [from: number, to: number];
/** A train that's really out there: which stretch it's on and how far along, how much growth was on it before anyone touched a switch, and the stations it gets to next, with how many seconds that is from now. One that hasn't set out can't be marked. One that's `wanted` is marked before any that isn't. */
export interface Light { id: string; on: number; at: number; load: number; next: readonly { to: number; left: number }[]; parked?: boolean; wanted?: boolean }

/** What one kind of growth asks of the switches, beside what they all do. */
export type Trick =
	/** Sits still while there's light, and dries up after this long. When its own stretch goes dark it's off toward the train, this far. */
	| { do: 'dart'; far: number; lasts: number }
	/** Stands where stretches meet and takes current from both, so both have to be dark at once. After this long it's off to the next. */
	| { do: 'straddle'; stands: number };
/** One kind of growth, in content/switchboard/growth. It's the monster with the same id. */
export interface Kind { /** Times the usual pace. */ speed: number; /** How much of a train it takes up. */ counts: number; /** How often it comes, beside the others. */ share: number; does?: Trick }
/** What a pick makes a cut do. */
export type Knack =
	/** The switch beside it goes too, the one with more on it. Each with growth on it takes a cut. */
	| { do: 'tie'; costs: number }
	/** When the power's back, the next stretch goes dark for this long, away from the train. */
	| { do: 'roll'; lasts: number }
	/** This many in one cut take whatever's on the stretches beside it. */
	| { do: 'burst'; of: number }
	/** This many in one cut, and every switch is cool. */
	| { do: 'cool'; of: number }
	/** One that turns back turns back whatever it meets, this near. */
	| { do: 'follow'; near: number }
	/** Any other train on a stretch that's cut clears the one ahead of it. */
	| { do: 'plow' };
/** Something to pick between two jobs, in content/switchboard/picks. It lasts as long as the board does. */
export interface Pick { name: string; text: string; does: Knack }
/** What there is on one line's board: its kinds of growth, in the order she meets them. */
export interface Board { kinds: Record<string, Kind>; order: readonly string[]; picks: Record<string, Pick> }

/** One growth on the track. It's asleep for a moment as it comes up, which is long enough to see it coming. */
export interface Crawler {
	id: number; kind: string; on: number; at: number; asleep: number; starved: number;
	/** How long it's been up, how far it still has to dart, and how long since it turned back until it's over that. */
	age: number; dart: number; back: number;
	/** The marked train it's after. If it has turned back from one and gone for another, it's `over` to that one and doesn't come round again. */
	to?: string; over?: boolean;
	/** The station it's standing at, if it straddles. */
	node: number | null;
	/** It's going, dark or not, because of what went beside it. */
	taken?: number;
}
/** The growth on a train: now, and when it was first seen. */
export interface Aboard { now: number; was: number }
/** A train to see in with nothing on it, where to, and how long that takes. `had` is how much was on it when it was marked, and `in` is once it's there, and clean. */
export interface Goal { train: string; to: number; left: number; had: number; in?: boolean }
/** One round: every train that's marked for it, and how long until the last of them is in. `worth` is how many it counts as. The last round is the one with the train she's waiting for, and then the board's put away. */
export interface Job { trains: Goal[]; left: number; whole: number; last: boolean; worth: number; /** When it was marked, by the board's own time. */ since: number }
export type Clack =
	/** `waits` is one she's pressed before it could go. */
	| { type: 'cut' | 'back' | 'waits'; on: number }
	/** `n` is how many have gone in a row. */
	| { type: 'gone'; kind: string; on: number; at: number; n: number }
	| { type: 'boarded' | 'shaken'; on: number; at: number; train: string }
	| { type: 'turned' | 'dart' | 'dried'; on: number; at: number }
	/** `in` is one of a few that's there while the rest aren't, and `eased` is hers with one less on it. */
	| { type: 'in' | 'eased'; train: string }
	| { type: 'marked' | 'kept' | 'missed' | 'off'; trains: string[] }
	| { type: 'picked' };
export interface Switchboard {
	seed: number; ids: number; time: number;
	/** Seconds until each stretch's power is back, or 0 when it's on, how long it's been out, and until its switch has cooled down enough to throw again. `rolled` ones went dark by themselves. */
	dark: number[]; out: number[]; hot: number[]; rolled: boolean[];
	/** The switches she's pressed that can't go yet, in the order she pressed them. Each goes as soon as it can. */
	waits: number[];
	/** How many cuts are ready. Part of one is on its way. */
	fuses: number;
	growth: Crawler[]; next: number;
	trains: Record<string, Aboard>;
	job: Job | null;
	/** The trains that were marked before these. */
	before: string[];
	/** Seconds until the next train's marked, how many jobs there have been, how many trains she's seen in clean in a row, and how hard it's got. */
	rest: number; jobs: number; row: number; heat: number;
	/** What she can pick from now, or which round, and what she's picked. With no room for another, `taking` is the one she wants, until she's said which to leave out. */
	offers: string[]; roads: Job[]; picks: string[]; taking: string | null;
	/** The kinds that have come up so far, and how many have turned back. */
	met: string[]; turned: number;
	/** The cut each stretch is dark from, how many have gone in each of her cuts so far, the last one something went in, and how much longer whatever goes in another counts with it. */
	by: number[]; runs: number[]; run: number; linked: number;
	/** What's just happened, for the sounds. */
	happened: Clack[];
}
/** What there is to keep of a board when the page is closed: all she's won, and nothing of a round that isn't over. */
export interface Kept { picks: string[]; offers: string[]; jobs: number; heat: number; met: string[]; turned: number; trains: Record<string, { now: number; was: number }> }
export interface Hand {
	/** The train she's waiting for, and how long until its doors open. */
	mine: { id: string; left: number } | null;
	lights: readonly Light[];
	/** How many minutes it's been since a train ran over each stretch. */
	since: readonly number[];
	/** The stretch whose switch she's just pressed, and which of what there is to pick from she's picked. */
	cut?: number; choose?: number;
}

export const RULES = {
	/** How long a cut lasts, and how long growth can go without, in seconds. A real train coasts for longer than that, so none of them ever has to stop. */
	dark: 3, starve: 1.95,
	/** How many cuts she can have ready, how long each takes to come back, and how long a switch takes to cool. */
	most: 3, refill: 8, cool: 5,
	/** Two presses this close together are one, in seconds. */
	twice: 0.35,
	/** How many in one cut give it back, and how many let go of a train that's cut. */
	free: 3, shake: 1,
	/** How much of its pace growth keeps in the dark, making for the nearer end. What's near the middle doesn't get there in time. */
	dim: 0.9,
	/** How long one that's turned back goes the other way, in seconds. */
	turn: 2.6,
	/** Stretches a second, and how much faster for every train out there: the more there are, the more current there is for it. */
	crawl: 0.11, each: 0.006,
	/** Seconds between two coming up when a stretch has gone this many minutes without a train on average, how much sooner for every step harder, the soonest, and how much faster they go. */
	sprout: 4, usual: 4, sooner: 0.86, soonest: 0.9, faster: 0.04,
	/** With fewer than this many about, the next comes up at once, so clearing the rail never means waiting for it. It's one more every few steps. */
	few: 1.5, more: 2, soon: 0.6,
	/** Nothing new comes up this near the end of a job, in seconds, so there's time to deal with what's there. */
	end: 4,
	/** How often two come up together, and how many the very first time, so there's a handful to find out with. */
	pair: 0.2, handful: 3,
	/** How long it's asleep as it comes up, how much longer the first of a new kind is, and how many there can be at once. */
	nap: 2.4, look: 1.2, crowd: 18,
	/** How near the marked train it comes up, and how far apart when there are a few, in stretches. */
	near: 0.9, far: 3.6, apart: 0.14,
	reach: 0.08,
	/** A train with this much on it is lost, and the round's over. */
	lost: 4,
	/** How many picks she can have at once. */
	holds: 3,
	/** Seconds between two going in a row, how soon the next has to follow, and how fast a dart is. */
	link: 0.1, linked: 0.7, darts: 1.5,
	/** After how many jobs each new kind comes along. */
	meets: [0, 3, 5, 7, 9],
	/** A job takes about this long if there's one that does, in seconds. */
	least: 12, short: 45, long: 100, longest: 260,
	/** The very first one's no longer than this, if there's one that isn't. */
	first: 75,
	/** How much sooner a train that's wanted is marked than one that isn't, and the same one again. */
	wanted: 1000, again: 0.4,
	/** How long to leave for her own train at the end, at least and at most, and how much of a job there has to be before it counts as missed. */
	hers: 40, drag: 170, fair: 30,
	/** One that takes up to this much longer than that will do, if there's nothing better. */
	farther: 30,
	/** A few trains can be marked at once if they're this far apart, in stretches, and get in this close together, in seconds, no later than this. Then growth's this much likelier to come up between them than outside, there's this many more of it at once for each, it comes this much sooner, and cuts come back in this much of the time. */
	both: { apart: [2, 5] as const, together: 35, longest: 110, amid: 20, more: 1.5, sooner: 0.6, refill: 0.75 },
	/** How much harder it gets with every train that's kept clean and everything she's picked, and how much easier after one that isn't. */
	harder: 1, picked: 0.4, easier: 3.5,
	/** How much easier the first job is, and how many jobs it takes to wear off. */
	gentle: 5, gently: 5,
	/** How long between two jobs, and before anything comes up after one that was missed. */
	rest: 0.6, ease: 2,
	/** Putting the board away is as good as missing the train that's marked, once it's been marked for this long. */
	mind: 3
};

/** A board to start on, or `was`, to go on with. */
export const begin = (seed: number, stretches: number, row = 0, was?: Kept): Switchboard => {
	const each = <T>(of: T) => Array<T>(stretches).fill(of);
	return { seed: seed | 0, ids: 1, time: 0, dark: each(0), out: each(0), hot: each(0), rolled: each(false), waits: [], fuses: RULES.most, growth: [], next: 0, trains: {}, job: null, before: [], rest: 0.4, jobs: 0, row, heat: 0, offers: [], roads: [], picks: [], taking: null, met: [], turned: 0, by: each(0), runs: [0], run: 0, linked: 0, happened: [], ...(was && { ...was, picks: was.picks.slice(0, RULES.holds), trains: Object.fromEntries(Object.entries(was.trains).map(([id, t]) => [id, { ...t }])) }) };
};
/** Between two rounds, with only the trains she's made any difference to. */
export const keeps = ({ picks, offers, jobs, heat, met, turned, trains, job }: Switchboard): Kept => ({ picks: [...picks], offers: [...offers], jobs, heat, met: [...met], turned, trains: Object.fromEntries(Object.entries(trains).flatMap(([id, { now: has, was }]) => { const now = job?.trains.find((t) => t.train === id)?.had ?? has; return now === was ? [] : [[id, { now, was }]]; })) });

/** How far every station is from somewhere on the line, in stretches, by the shortest way. */
export function ways(line: readonly Stretch[], on: number, at: number): Map<number, number> {
	const far = new Map<number, number>([[line[on]![0], at], [line[on]![1], 1 - at]]), near = (n: number, d: number) => { if (d < (far.get(n) ?? Infinity) - 1e-9) { far.set(n, d); return true; } return false; };
	for (let more = true; more;) { more = false; for (const [a, b] of line) if (near(a, (far.get(b) ?? Infinity) + 1) || near(b, (far.get(a) ?? Infinity) + 1)) more = true; }
	return far;
}

/** A train that could be marked now, to where, and how good a choice it is. */
type Chance = readonly [Goal, number];
function chances(s: Switchboard, { mine, lights }: Hand): Chance[] {
	const left = mine?.left ?? Infinity, room = left - RULES.hers, long = s.jobs ? RULES.long : RULES.first;
	return lights.filter((l) => !l.parked && l.id !== mine?.id).flatMap((l) => l.next.filter((n) => n.left >= RULES.least && n.left <= Math.min(room, RULES.longest)).map((n) => {
		// About the right time, one that's wanted if it isn't a long one, and not so much left for hers that it drags.
		const goal: Goal = { train: l.id, to: n.to, left: n.left, had: s.trains[l.id]!.now };
		return [goal, (n.left >= RULES.short && n.left <= long ? 1 : n.left > long && n.left <= long + RULES.farther ? 1e-2 : n.left < RULES.short ? 1e-4 : 1e-5) * (l.wanted && n.left <= long ? RULES.wanted : 1) * (s.before.includes(l.id) ? RULES.again : 1) * (left - n.left < RULES.drag || left - n.left > RULES.drag + RULES.short ? 1 : 0.3)] as const;
	}));
}
const round = (s: Switchboard, trains: Goal[], last = false): Job => { const left = Math.max(...trains.map((t) => t.left)); return { trains, left, whole: left, last, worth: trains.length, since: s.time }; };
/** What's marked next: a train, or whether to take on another with it. */
function mark(s: Switchboard, line: readonly Stretch[], hand: Hand): void {
	const { mine, lights } = hand, hers = mine && lights.find((l) => l.id === mine.id), all = chances(s, hand), start = (job: Job) => { s.job = job; s.before = job.trains.map((t) => t.train); s.roads = []; s.next = Math.max(s.next, 0.3); s.happened.push({ type: 'marked', trains: s.before }); };
	if (hers && (!all.length || mine.left < RULES.hers + RULES.short)) {
		// One she's lost already starts again as it was.
		const t = s.trains[hers.id]!;
		if (t.now >= RULES.lost) t.now = Math.min(t.was, RULES.lost - 1);
		return start(round(s, [{ train: hers.id, to: -1, left: mine.left, had: t.now }], true));
	}
	const two = s.jobs ? pick(s, together(line, lights, all)) : undefined;
	if (two) { s.roads = [round(s, two.slice(0, 1)), round(s, two)]; return; }
	const one = pick(s, all);
	if (one) start(round(s, [one]));
}
/** The trains that could be marked at once: near enough to each other to be one thing to look after, and in at about the same time. The better choice comes first. */
function together(line: readonly Stretch[], lights: readonly Light[], all: readonly Chance[]): (readonly [Goal[], number])[] {
	const { both } = RULES;
	const far = new Map(lights.map((l) => [l.id, ways(line, l.on, l.at)])), at = new Map(lights.map((l) => [l.id, l]));
	return all.flatMap(([a, w], i) => all.slice(i + 1).flatMap(([b, v]) => {
		if (a.train === b.train || Math.abs(a.left - b.left) > both.together || Math.max(a.left, b.left) > both.longest || Math.max(a.left, b.left) < RULES.short) return [];
		const l = at.get(b.train)!, off = gap(line, far.get(a.train)!, l.on, l.at);
		return off < both.apart[0] || off > both.apart[1] ? [] : [[w >= v ? [a, b] : [b, a], Math.sqrt(w * v)] as const];
	}));
}
/** How far somewhere on the line is from what `far` was measured from, by the shortest way. */
const gap = (line: readonly Stretch[], far: Map<number, number>, on: number, at: number): number => Math.min(at + far.get(line[on]![0])!, 1 - at + far.get(line[on]![1])!);

/** How hard it is now. */
export const hard = (s: Switchboard): number => s.heat + s.picks.length * RULES.picked - RULES.gentle * Math.max(0, 1 - s.jobs / RULES.gently);
/** How fast growth goes, in stretches a second. */
export const pace = (s: Switchboard, lights: readonly Light[]): number => (RULES.crawl + RULES.each * lights.filter((l) => !l.parked).length) * (1 + RULES.faster * hard(s));
/** How near an end of a stretch growth has to be to get out of the dark in time, from 0 to 1. */
export const edge = (s: Switchboard, lights: readonly Light[]): number => pace(s, lights) * RULES.dim * RULES.starve;
/** Moves everything on by a moment. The same start, trains and cuts always come out the same. */
export function step(s: Switchboard, line: readonly Stretch[], board: Board, hand: Hand, dt: number): void {
	const { mine, lights, since, cut, choose } = hand, say = (c: Clack) => s.happened.push(c);
	const knack = <D extends Knack['do']>(d: D) => s.picks.map((id) => board.picks[id]!.does).find((k): k is Extract<Knack, { do: D }> => k.do === d);
	s.time += dt;
	s.happened = [];
	for (const l of lights) s.trains[l.id] ??= { now: l.load, was: l.load };
	const refill = RULES.refill * RULES.both.refill ** Math.max(0, (s.job?.trains.filter((t) => !t.in).length ?? 1) - 1);
	s.fuses = Math.min(RULES.most, s.fuses + dt / refill);
	s.hot = s.hot.map((left) => Math.max(0, left - dt));
	s.linked -= dt;

	const find = (id: string) => lights.find((l) => l.id === id);
	if (s.job) seen(s.job);
	else if (s.taking !== null) { if (choose !== undefined && choose <= s.picks.length) { s.picks = [...s.picks, s.taking].filter((_, i) => i !== choose); s.taking = null; s.offers = []; say({ type: 'picked' }); } }
	else if (s.offers.length) {
		const one = choose === undefined ? undefined : s.offers[choose];
		if (one && s.picks.length >= RULES.holds) s.taking = one; else if (one) { s.picks.push(one); s.offers = []; say({ type: 'picked' }); }
	} else if (s.roads.length) {
		// They don't stand still while she makes up her mind. Whichever's left when one's nearly in is it, and hers won't wait for either.
		const chosen = choose === undefined ? undefined : s.roads[choose];
		for (const j of s.roads) { for (const t of j.trains) t.left = due(t) ?? 0; j.left = Math.max(...j.trains.map((t) => t.left)); }
		const left = s.roads.filter((j) => j.trains.every((t) => t.left > RULES.fair) && (!mine || mine.left - j.left > RULES.hers / 2));
		if (chosen || left.length < 2) { const job = chosen ?? left[0]; s.roads = []; if (job) { s.job = { ...job, whole: job.left, since: s.time }; s.before = job.trains.map((t) => t.train); s.next = Math.max(s.next, 0.3); say({ type: 'marked', trains: s.before }); } }
	} else if ((s.rest -= dt) <= 0) mark(s, line, hand);

	if (cut !== undefined && line[cut]) presses(cut);
	for (const on of [...s.waits]) if (wait(on) <= 0) throws(on);
	// Where the trains are that growth's still after, and how far everywhere is from each.
	const marked = (s.job?.trains ?? []).flatMap((t) => { const l = t.in ? undefined : find(t.train); return l ? [{ ...l, goal: t, far: ways(line, l.on, l.at) }] : []; }), job = s.job;
	s.dark.forEach((left, on) => {
		if (!left) return;
		const after = Math.max(0, left - dt), was = s.out[on]!;
		s.dark[on] = after;
		s.out[on] = after ? was + dt : 0;
		// A marked train coasts through with its lights out, and something lets go.
		for (const m of marked) if (m.on === on && was < RULES.starve && was + dt >= RULES.starve) { const t = s.trains[m.id]!; if (t.now) { t.now = Math.max(0, t.now - RULES.shake); say({ type: 'shaken', on, at: m.at, train: m.id }); } }
		if (after) return;
		say({ type: 'back', on });
		const roll = knack('roll'), next = roll && !s.rolled[on] ? beside(on).filter((i) => !s.dark[i]).sort((a, b) => away(b, 0.5) - away(a, 0.5))[0] : undefined;
		s.rolled[on] = false;
		if (roll && next !== undefined && marked.length) { off(next, roll.lasts, s.by[on]!); s.rolled[next] = true; }
	});
	if (!job || !marked.length) { s.growth = []; return; }

	const heat = hard(s), fast = pace(s, lights), follow = knack('follow'), more = marked.length - 1;
	if (s.growth.filter((g) => board.kinds[g.kind]!.does?.do !== 'dart').length < Math.max(1, RULES.few + heat / RULES.more + more * RULES.both.more)) s.next = Math.min(s.next, RULES.soon);
	if ((s.next -= dt) <= 0 && job.left > RULES.end) sprout();
	s.growth = s.growth.flatMap((g) => (live(g) ? g : []));
	// One with this much on it is lost, and there's no sense in sitting it out. With hers nearly in there's nothing else to go on to.
	if (marked.some((m) => s.trains[m.id]!.now >= RULES.lost) && !(job.last && job.left < RULES.least)) over(s, board, mine?.id);

	/** Whether every train that's marked is in. */
	function seen(job: Job): void {
		const [one] = job.trains, l = find(one!.train);
		// When she changes her mind about which is hers, it's as far to where she is as it ever was.
		if (job.trains.length > 1) { /* Hers is only ever on its own. */ }
		else if (!job.last) { if (mine?.id === one!.train && Math.abs(mine.left - job.left) < RULES.least) { job.last = true; one!.to = -1; } }
		else if (l && mine?.id !== one!.train) { const n = l.next.toSorted((a, b) => Math.abs(a.left - job.left) - Math.abs(b.left - job.left))[0]; if (n && Math.abs(n.left - job.left) < RULES.least) { job.last = false; one!.to = n.to; } }
		for (const t of job.trains) {
			if (t.in) continue;
			const there = !!find(t.train), left = job.last ? (mine?.id === t.train ? mine.left : undefined) : due(t);
			// One that's off the board just before it was due has got to the end of the line. Any sooner, and it isn't running, which is nobody's fault.
			if (there && left !== undefined) t.left = left;
			else if (job.last || (!there && t.left > 25)) { say({ type: 'off', trains: s.before }); return done(s, board, false); }
			else if (s.trains[t.train]!.now) return over(s, board, mine?.id);
			else { t.in = true; if (job.trains.some((o) => !o.in)) say({ type: 'in', train: t.train }); }
		}
		job.left = Math.max(...job.trains.map((t) => (t.in ? 0 : t.left)));
		if (job.trains.every((t) => t.in)) over(s, board, mine?.id);
	}
	/** How long until a train's where it's being seen in to. */
	function due(t: Goal): number | undefined { return find(t.train)?.next.find((n) => n.to === t.to)?.left; }
	/** How far somewhere is from a marked train, by the shortest way, or from the nearest of them. */
	function away(on: number, at: number, from = marked): number { return Math.min(Infinity, ...from.map((m) => (on === m.on ? Math.abs(at - m.at) : gap(line, m.far, on, at)))); }
	function at(node: number): number[] { return line.map((_, i) => i).filter((i) => line[i]!.includes(node)); }
	function beside(on: number): number[] { return line.map((_, i) => i).filter((i) => i !== on && line[i]!.some((n) => line[on]!.includes(n))); }
	function holds(g: Crawler, on: number): boolean { return g.node === null ? g.on === on : line[on]!.includes(g.node); }
	/** A stretch goes dark, and an eel on it's off. */
	function off(on: number, lasts: number, by: number): void {
		s.dark[on] = lasts;
		s.by[on] = by;
		s.out[on] = 0;
		for (const g of s.growth) { const does = board.kinds[g.kind]!.does; if (does?.do === 'dart' && g.on === on && g.asleep <= 0) { g.dart = does.far; g.age = 0; say({ type: 'dart', on, at: g.at }); } }
	}
	/** The stretch any other train on this one's about to run into. */
	function ahead(on: number): number[] {
		if (!knack('plow')) return [];
		return lights.flatMap((l) => { const [one, two] = l.next; return l.on !== on || l.parked || !one || !two || s.job?.trains.some((t) => t.train === l.id) ? [] : line.flatMap((ends, i) => (i !== on && ends.includes(one.to) && ends.includes(two.to) ? i : [])); });
	}
	/** The switches that go together with this one, and how many cuts that takes. Shutting an empty stretch is free, and it's a bit more when there's growth on both. */
	function goes(on: number): { all: number[]; costs: number } {
		const tie = knack('tie'), many = (i: number) => s.growth.filter((g) => holds(g, i)).length, cost = (all: number[]) => { const n = all.filter(many).length; return n > 1 ? 1 + tie!.costs : n; };
		const tied = tie && beside(on).filter((i) => !s.dark[i] && !s.hot[i]).sort((a, b) => many(b) - many(a))[0], both = tied === undefined ? [on] : [on, tied];
		// Without the cuts for both, it goes by itself.
		return cost(both) > Math.max(1, s.fuses) ? { all: [on], costs: cost([on]) } : { all: both, costs: cost(both) };
	}
	/** How long until a switch can go, in seconds. */
	function wait(on: number): number { return Math.max(s.hot[on]!, s.dark[on]!, (goes(on).costs - s.fuses) * refill); }
	/** She's pressed a switch. If it can't go yet it waits until it can, unless she presses it again. */
	function presses(on: number): void {
		if (wait(on) <= 0) return throws(on);
		if (s.dark[on] && s.out[on]! < RULES.twice) return;
		if (s.waits.includes(on)) s.waits = s.waits.filter((i) => i !== on); else s.waits.push(on);
		say({ type: 'waits', on });
	}
	/** Throws a switch, and the one beside it if they go together. */
	function throws(on: number): void {
		const { all, costs } = goes(on), swept = all.flatMap(ahead), by = s.runs.push(0) - 1;
		s.waits = s.waits.filter((i) => !all.includes(i));
		s.fuses -= costs;
		for (const i of all) { off(i, RULES.dark, by); s.hot[i] = RULES.dark + RULES.cool; say({ type: 'cut', on: i }); }
		for (const g of s.growth) if (g.node === null && swept.includes(g.on)) g.taken = by;
	}
	/** One more comes up near a marked train, where no other's been for a while. With a few marked, it's mostly between them. */
	function sprout(): void {
		const ages = line.reduce((sum, _, i) => sum + 0.7 + (since[i] ?? 0), 0) / line.length / RULES.usual, known = board.order.filter((_, i) => s.jobs >= (RULES.meets[i] ?? Infinity)), fresh = known.find((k) => !s.met.includes(k));
		s.next = (between(s, 0.6, 1.4) * Math.max(RULES.soonest, RULES.sprout * RULES.sooner ** heat) * RULES.both.sooner ** more) / Math.sqrt(Math.min(2, Math.max(0.6, ages)));
		// There's one of each odd kind at a time. The first anyone sees of a new one takes longer to wake.
		const id = fresh ?? pick(s, known.map((k) => [k, board.kinds[k]!.does && s.growth.some((g) => g.kind === k) ? 0 : board.kinds[k]!.share] as const)), kind = id === undefined ? undefined : board.kinds[id];
		if (!kind || s.growth.length >= RULES.crowd) return;
		const near = kind.does?.do === 'straddle' ? 1.2 : RULES.near, reach = Math.min(RULES.far, Math.max(near + 0.8, fast * job!.left)), odd = (i: number) => s.growth.some((g) => g.on === i && board.kinds[g.kind]!.does);
		const amid = (i: number) => marked.some((a, n) => marked.slice(n + 1).some((b) => away(i, 0.5, [a]) + away(i, 0.5, [b]) < gap(line, a.far, b.on, b.at) + 0.01));
		const spots = line.map((_, i) => { const d = away(i, 0.5); return [i, s.dark[i] || d < near || d > reach || odd(i) ? 0 : ((0.7 + (since[i] ?? 0)) / (1 + d)) * (amid(i) ? RULES.both.amid : 1)] as const; }).filter(([, w]) => w), on = pick(s, spots);
		// With nowhere for it to come up, it tries again in a moment.
		if (on === undefined) { s.next = RULES.soon; return; }
		const from = nearest(on, 0.5), first = !s.met.includes(id!), many = kind.does ? 1 : !s.met.length ? RULES.handful : random(s) < RULES.pair ? 2 : 1, node = kind.does?.do === 'straddle' ? line[on]![from.far.get(line[on]![0])! > from.far.get(line[on]![1])! ? 0 : 1] : null;
		if (first) s.met.push(id!);
		for (let i = 0; i < many; i++) s.growth.push({ id: s.ids++, kind: id!, on, at: node !== null ? (line[on]![0] === node ? 0 : 1) : 0.5 + (i - (many - 1) / 2) * RULES.apart + between(s, -0.03, 0.03), asleep: RULES.nap + (first && kind.does ? RULES.look : 0) + i * 0.1, starved: 0, age: 0, dart: 0, back: 0, node, to: from.id });
	}
	function nearest(on: number, at: number) { return marked.toSorted((a, b) => away(on, at, [a]) - away(on, at, [b]))[0]!; }
	/** The marked train a growth's after. Once that one's in, it's the nearest. */
	function after(g: Crawler) { const m = marked.find((m) => m.id === g.to) ?? nearest(g.on, g.at); if (g.to !== m.id) { g.to = m.id; g.over = false; } return m; }
	/** Which way along its stretch a growth goes to get nearer a marked train: 1 is up, toward the station it's listed to. */
	function toward(g: Crawler, m = after(g)): number { const [a, b] = line[g.on]!; return g.on === m.on ? Math.sign(m.at - g.at) || 1 : g.at + m.far.get(a)! < 1 - g.at + m.far.get(b)! ? -1 : 1; }
	/** One growth, a moment later, and whether it's still there. */
	function live(g: Crawler): boolean {
		const kind = board.kinds[g.kind]!, { does } = kind, touches = g.node === null ? [g.on] : at(g.node), out = touches.filter((i) => s.dark[i]).length;
		if (g.taken !== undefined || (does?.do !== 'dart' && out >= Math.min(2, touches.length))) {
			g.starved += dt;
			// They go one after another, not all at once, so there's a run of them to hear.
			if (g.taken !== undefined || g.starved >= RULES.starve) return s.linked <= RULES.linked - RULES.link ? gone(g, g.taken ?? s.by[touches.find((i) => s.dark[i])!]!) : true;
			return g.asleep > 0 || g.node !== null ? true : flees(g, fast * RULES.dim * kind.speed * dt);
		}
		g.starved = 0;
		if (g.asleep > 0) { g.asleep = Math.max(0, g.asleep - dt); return true; }
		g.age += dt;
		if (does?.do === 'dart') {
			if (g.dart > 0) { const by = Math.min(g.dart, RULES.darts * dt); g.dart -= by; return walk(g, by); }
			if (g.age >= does.lasts) { say({ type: 'dried', on: g.on, at: g.at }); return false; }
			return !meets(g);
		}
		if (does?.do === 'straddle' && g.node !== null) {
			const on = onward(g.node, after(g));
			if (g.age < does.stands || s.dark[on]) return true;
			Object.assign(g, { on, at: line[on]![0] === g.node ? 0.001 : 0.999, node: null, age: 0 });
			return true;
		}
		if (g.back > 0) {
			g.back = Math.max(0, g.back - dt);
			if (follow) for (const o of s.growth) if (o !== g && !o.back && !o.asleep && o.node === null && !board.kinds[o.kind]!.does && o.on === g.on && !s.dark[o.on] && Math.abs(o.at - g.at) <= follow.near) turns(o, g.back);
		}
		return walk(g, fast * kind.speed * dt);
	}
	/** It turns back. If there's another marked train that way, that's the one it's after now. */
	function turns(g: Crawler, back: number): void {
		const was = after(g), way = toward(g, was), other = marked.filter((m) => m !== was && toward(g, m) !== way).sort((a, b) => away(g.on, g.at, [a]) - away(g.on, g.at, [b]))[0];
		g.back = back;
		g.over = !!other;
		if (other) g.to = other.id;
		s.turned++;
		say({ type: 'turned', on: g.on, at: g.at });
	}
	/** Whether it's got to a marked train. If it has, it's aboard. */
	function meets(g: Crawler): boolean {
		const m = s.dark[g.on] ? undefined : marked.find((m) => g.on === m.on && Math.abs(g.at - m.at) <= RULES.reach);
		if (!m) return false;
		const t = s.trains[m.id]!;
		t.now = Math.min(RULES.lost, t.now + board.kinds[g.kind]!.counts);
		say({ type: 'boarded', on: g.on, at: g.at, train: m.id });
		return true;
	}
	/** The stretch to take from a station to get nearer a marked train. */
	function onward(node: number, m: (typeof marked)[number]): number {
		const by = (i: number) => { const up = line[i]![0] === node; return i === m.on ? (up ? m.at : 1 - m.at) : 1 + m.far.get(line[i]![up ? 1 : 0]!)!; };
		return at(node).sort((i, j) => by(i) - by(j))[0]!;
	}
	/** Along the track toward the train it's after, or away from it, and on into the next stretch if there's light in it. If there isn't, it turns back. A dart doesn't need any. */
	function walk(g: Crawler, by: number): boolean {
		const [a, b] = line[g.on]!, m = after(g), back = g.back > 0 && !g.over, was = g.at;
		g.at += (back ? -1 : 1) * toward(g, m) * by;
		if (meets(g)) return false;
		if (g.on === m.on && !s.dark[g.on] && (was - m.at) * (g.at - m.at) < 0) { g.at = m.at; if (meets(g)) return false; }
		if (g.at > 0 && g.at < 1) return true;
		const node = g.at <= 0 ? a : b, straddles = board.kinds[g.kind]!.does?.do === 'straddle', on = back ? at(node).filter((i) => i !== g.on).sort((i, j) => away(j, 0.5, [m]) - away(i, 0.5, [m]))[0] : onward(node, m);
		// The big one stops at every station.
		if (straddles) { Object.assign(g, { node, at: g.at <= 0 ? 0 : 1, age: 0 }); return true; }
		if (on !== undefined && on !== g.on && (!s.dark[on] || g.dart)) { g.on = on; g.at = line[on]![0] === node ? 0.001 : 0.999; return true; }
		g.at = Math.min(0.999, Math.max(0.001, g.at));
		// At the end of the line, or with the dark on both sides, there's nowhere else to go.
		if (back) g.back = 0; else if (!g.dart) turns(g, RULES.turn);
		return true;
	}
	/** Out of the dark by the nearer end, if there's light there. */
	function flees(g: Crawler, by: number): boolean {
		const up = g.at >= 0.5;
		g.at += up ? by : -by;
		if (g.at > 0 && g.at < 1) return true;
		const node = line[g.on]![up ? 1 : 0], on = at(node).filter((i) => i !== g.on && !s.dark[i]).sort((i, j) => away(i, 0.5) - away(j, 0.5))[0];
		if (on === undefined) g.at = up ? 0.999 : 0.001;
		else { g.on = on; g.at = line[on]![0] === node ? 0.001 : 0.999; g.starved = 0; }
		return true;
	}
	/** It's gone, in one of her cuts. Everything that goes in the same one counts together, however long its picks take over it, and so does what goes right after something in another. */
	function gone(g: Crawler, by: number): false {
		if (s.linked > 0 && by !== s.run) {
			const [from, to] = s.runs[by]! > s.runs[s.run]! ? [s.run, by] : [by, s.run];
			s.by = s.by.map((b) => (b === from ? to : b));
			for (const o of s.growth) if (o.taken === from) o.taken = to;
			by = to;
		}
		const n = ++s.runs[by]!;
		s.run = by;
		s.linked = RULES.linked;
		if (n % RULES.free === 0) s.fuses = Math.min(RULES.most, s.fuses + 1);
		say({ type: 'gone', kind: g.kind, on: g.on, at: g.at, n });
		if (n === knack('burst')?.of) { const near = beside(g.on); for (const o of s.growth) if (o !== g && !o.asleep && near.includes(o.on)) o.taken = by; }
		if (n === knack('cool')?.of) s.hot = s.hot.map((h, i) => Math.min(h, s.dark[i]!));
		return false;
	}
}

/** The round's over: every train's in, or one of them's lost. A clean one gets something off hers too, if it wasn't hers. */
function over(s: Switchboard, board: Board, hers?: string): void {
	const { trains, whole, worth, last } = s.job!, clean = trains.every((t) => t.in || !s.trains[t.train]!.now), counts = clean || whole >= RULES.fair, own = hers === undefined || last ? undefined : s.trains[hers];
	if (clean) { s.row += worth; s.heat += RULES.harder; } else if (counts) lost(s);
	s.happened.push({ type: clean ? 'kept' : 'missed', trains: trains.map((t) => t.train) });
	if (clean && own?.now) { own.now--; s.happened.push({ type: 'eased', train: hers! }); }
	// One that's lost is as it was when she first saw it, if she's ever asked to look after it again.
	if (!last) for (const { train } of trains) { const t = s.trains[train]!; if (t.now >= RULES.lost) t.now = Math.min(t.was, RULES.lost - 1); }
	done(s, board, true);
	s.next = clean ? 0 : RULES.ease;
}
function lost(s: Switchboard): void { s.row = 0; s.heat = Math.max(0, s.heat - RULES.easier); }
function done(s: Switchboard, board: Board, counts: boolean): void {
	const last = s.job?.last;
	Object.assign(s, { job: null, roads: [], growth: [], waits: [], rest: RULES.rest });
	if (!counts || last) return;
	// Something to pick after one, and nothing after the next.
	if (++s.jobs % 2 === 0) return;
	const left = Object.keys(board.picks).filter((id) => !s.picks.includes(id)), one = pick(s, left.map((id) => [id, 1] as const)), two = pick(s, left.filter((id) => id !== one).map((id) => [id, 1] as const));
	s.offers = [one, two].filter((id) => id !== undefined);
}
/**
 * The board's put away. Her own train's `in`, and if it was the one marked, that's how it went. She's `closed` it, which costs as much
 * as missing whatever was marked. Or she's `called` away before it was over, which only ever counts if it was going well. Or she's
 * `left` it, for a message or with the phone in her pocket, and then there never was a round: nothing's lost, and nothing's won.
 */
export function putAway(s: Switchboard, board: Board, why: 'in' | 'closed' | 'called' | 'left'): void {
	const { job } = s;
	s.happened = [];
	s.taking = null;
	if (!job) { if (s.roads.length) done(s, board, false); return; }
	if (job.last && (why === 'in' || (why === 'called' && !s.trains[job.trains[0]!.train]!.now))) return over(s, board);
	const costs = why === 'closed' && s.time - job.since >= RULES.mind;
	if (costs) lost(s);
	if (why === 'left') for (const t of job.trains) s.trains[t.train]!.now = t.had;
	s.happened.push({ type: costs ? 'missed' : 'off', trains: job.trains.map((t) => t.train) });
	done(s, board, false);
}

/** How much less there is on a train than when it was first seen, from 0 to 1. It's never worse than leaving it alone. */
export const cleared = (t: Aboard | undefined): number => (t?.was ? Math.max(0, 1 - t.now / t.was) : 0);
