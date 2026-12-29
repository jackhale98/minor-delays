import { between, pick, random } from './random.ts';

// A small game to play while waiting. One train out on the line is marked, and growth crawls along the rail to climb aboard it. A cut
// does two jobs: what's in the dark starves, and what comes up to it turns back. There are never enough cuts to take growth one by
// one, so the thing to get good at is holding it off until there's a handful in one place. The rules don't know which line this is or
// where its trains come from: they're told where each one is at every step, and they never move one.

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
	/** The switch beside it goes too, the one with more on it. */
	| { do: 'tie' }
	/** When the power's back, the next stretch goes dark for this long, away from the train. */
	| { do: 'roll'; lasts: number }
	/** This many in one cut take whatever's on the stretches beside it. */
	| { do: 'burst'; of: number }
	/** This many in one cut, and every switch is cool. */
	| { do: 'cool'; of: number }
	/** One that turns back turns back whatever it meets, this near. */
	| { do: 'follow'; near: number }
	/** Every other train knocks one off the rail, and again after this long. */
	| { do: 'plow'; every: number };
/** Something to pick between two jobs, in content/switchboard/picks. It lasts as long as the board does. */
export interface Pick { name: string; text: string; does: Knack }
/** What there is on one line's board: its kinds of growth, in the order she meets them. */
export interface Board { kinds: Record<string, Kind>; order: readonly string[]; picks: Record<string, Pick> }

/** One growth on the track. It's asleep for a moment as it comes up, which is long enough to see it coming. */
export interface Crawler {
	id: number; kind: string; on: number; at: number; asleep: number; starved: number;
	/** How long it's been up, how far it still has to dart, and how much longer it's going the other way. */
	age: number; dart: number; back: number;
	/** The station it's standing at, if it straddles. */
	node: number | null;
	/** It's going, dark or not, because of what went beside it. */
	taken?: boolean;
}
/** The growth on a train: now, and when it was first seen. And how long until it can knock another off the rail. */
export interface Aboard { now: number; was: number; plow: number }
/** A train to see in with nothing on it, where to, and how long that takes. `worth` is how many it counts as. The last is the one she's waiting for, and then the board's put away. */
export interface Job { train: string; to: number; left: number; whole: number; last: boolean; worth: number; /** When it was marked, by the board's own time, and how much was on the train. */ since: number; had: number }
export type Clack =
	| { type: 'cut' | 'back' | 'spent'; on: number }
	/** `n` is how many have gone in a row. */
	| { type: 'gone'; kind: string; on: number; at: number; n: number }
	| { type: 'boarded' | 'shaken'; on: number; at: number; train: string }
	| { type: 'turned' | 'dart' | 'dried'; on: number; at: number }
	| { type: 'marked' | 'kept' | 'missed' | 'off'; train: string }
	| { type: 'picked' };
export interface Switchboard {
	seed: number; ids: number; time: number;
	/** Seconds until each stretch's power is back, or 0 when it's on, how long it's been out, and until its switch has cooled down enough to throw again. `rolled` ones went dark by themselves. */
	dark: number[]; out: number[]; hot: number[]; rolled: boolean[];
	/** How much longer each switch she's thrown a moment too soon still waits to go, in seconds. */
	early: number[];
	/** How many cuts are ready. Part of one is on its way. */
	fuses: number;
	growth: Crawler[]; next: number;
	trains: Record<string, Aboard>;
	job: Job | null;
	/** The train that was marked before this one. */
	before: string | null;
	/** Seconds until the next train's marked, how many jobs there have been, how many trains she's seen in clean in a row, and how hard it's got. */
	rest: number; jobs: number; row: number; heat: number;
	/** What she can pick from now, or which two trains, and what she's picked. */
	offers: string[]; roads: Job[]; picks: string[];
	/** The kinds that have come up so far, and how many have turned back. */
	met: string[]; turned: number;
	/** How many have gone in a row, and how long until that's over. */
	chain: number; linked: number;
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
	/** The stretch whose switch she's just thrown, and which of the two she's picked. */
	cut?: number; choose?: number;
}

export const RULES = {
	/** How long a cut lasts, and how long growth can go without, in seconds. A real train coasts for longer than that, so none of them ever has to stop. */
	dark: 3, starve: 1.95,
	/** How many cuts she can have ready, how long each takes to come back, and how long a switch takes to cool. */
	most: 3, refill: 8, cool: 5,
	/** A switch that's thrown this soon before it's ready goes as soon as it is. */
	early: 0.5,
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
	reach: 0.08, full: 6,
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
	/** The longer of two trains is this much longer, counts as this many, and is this much harder. */
	farther: 30, worth: 2, hotter: 1.5,
	/** How much harder it gets with every train that's kept clean and everything she's picked, and how much easier after one that isn't. */
	harder: 1, picked: 0.8, easier: 2.5,
	/** How much easier the first job is, and how many jobs it takes to wear off. */
	gentle: 5, gently: 5,
	/** How long between two jobs, and before anything comes up after one that was missed. */
	rest: 0.6, ease: 2,
	/** Putting the board away is as good as missing the train that's marked, once it's been marked for this long. */
	mind: 3
};
/** The most growth a train can carry. */
export const FULL = RULES.full;

/** A board to start on, or `was`, to go on with. */
export const begin = (seed: number, stretches: number, row = 0, was?: Kept): Switchboard => {
	const each = <T>(of: T) => Array<T>(stretches).fill(of);
	return { seed: seed | 0, ids: 1, time: 0, dark: each(0), out: each(0), hot: each(0), rolled: each(false), early: each(0), fuses: RULES.most, growth: [], next: 0, trains: {}, job: null, before: null, rest: 0.4, jobs: 0, row, heat: 0, offers: [], roads: [], picks: [], met: [], turned: 0, chain: 0, linked: 0, happened: [], ...(was && { ...was, trains: Object.fromEntries(Object.entries(was.trains).map(([id, t]) => [id, { ...t, plow: 0 }])) }) };
};
/** Between two rounds, with only the trains she's made any difference to. */
export const keeps = ({ picks, offers, jobs, heat, met, turned, trains }: Switchboard): Kept => ({ picks: [...picks], offers: [...offers], jobs, heat, met: [...met], turned, trains: Object.fromEntries(Object.entries(trains).flatMap(([id, { now, was }]) => (now === was ? [] : [[id, { now, was }]]))) });

/** How far every station is from somewhere on the line, in stretches, by the shortest way. */
export function ways(line: readonly Stretch[], on: number, at: number): Map<number, number> {
	const far = new Map<number, number>([[line[on]![0], at], [line[on]![1], 1 - at]]), near = (n: number, d: number) => { if (d < (far.get(n) ?? Infinity) - 1e-9) { far.set(n, d); return true; } return false; };
	for (let more = true; more;) { more = false; for (const [a, b] of line) if (near(a, (far.get(b) ?? Infinity) + 1) || near(b, (far.get(a) ?? Infinity) + 1)) more = true; }
	return far;
}

/** Every train that could be marked now, and to where, with how good a choice each is. */
function jobs(s: Switchboard, { mine, lights }: Hand): (readonly [Job, number])[] {
	const left = mine?.left ?? Infinity, room = left - RULES.hers, long = s.jobs ? RULES.long : RULES.first;
	return lights.filter((l) => !l.parked && l.id !== mine?.id).flatMap((l) => l.next.filter((n) => n.left >= RULES.least && n.left <= Math.min(room, RULES.longest)).map((n) => {
		const job: Job = { train: l.id, to: n.to, left: n.left, whole: n.left, last: false, worth: 1, since: s.time, had: s.trains[l.id]!.now };
		// About the right time, one that's wanted if it isn't a long one, and not so much left for hers that it drags.
		return [job, (n.left >= RULES.short && n.left <= long ? 1 : n.left > long && n.left <= long + RULES.farther ? 1e-2 : n.left < RULES.short ? 1e-4 : 1e-5) * (l.wanted && n.left <= long ? RULES.wanted : 1) * (l.id === s.before ? RULES.again : 1) * (left - n.left < RULES.drag || left - n.left > RULES.drag + RULES.short ? 1 : 0.3)] as const;
	}));
}
/** What's marked next: a train, or two to pick from. */
function mark(s: Switchboard, hand: Hand): void {
	const { mine, lights } = hand, hers = mine && lights.find((l) => l.id === mine.id), all = jobs(s, hand), start = (job: Job) => { s.job = job; s.before = job.train; s.roads = []; s.next = Math.max(s.next, 0.3); s.happened.push({ type: 'marked', train: job.train }); };
	if (hers && (!all.length || mine.left < RULES.hers + RULES.short)) return start({ train: hers.id, to: -1, left: mine.left, whole: mine.left, last: true, worth: 1, since: s.time, had: s.trains[hers.id]!.now });
	const one = pick(s, all);
	if (!one) return;
	// Every other time there's a longer one to take on in its place, if there is one that isn't endless.
	const two = s.jobs && s.jobs % 2 === 0 ? pick(s, all.filter(([j]) => j.train !== one.train && Math.abs(j.left - one.left) >= RULES.farther && Math.max(j.left, one.left) <= RULES.long + 2 * RULES.farther && Math.min(j.left, one.left) >= RULES.short - 10).map(([j, w]) => [j, w >= 1 ? 1 : 0.2] as const)) : undefined;
	if (!two) return start(one);
	s.roads = [one, two].sort((a, b) => a.left - b.left);
	s.roads[1]!.worth = RULES.worth;
}

/** How hard it is now. */
export const hard = (s: Switchboard): number => s.heat + s.picks.length * RULES.picked - RULES.gentle * Math.max(0, 1 - s.jobs / RULES.gently) + ((s.job?.worth ?? 1) > 1 ? RULES.hotter : 0);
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
	for (const l of lights) s.trains[l.id] ??= { now: l.load, was: l.load, plow: 0 };
	for (const t of Object.values(s.trains)) t.plow = Math.max(0, t.plow - dt);
	s.fuses = Math.min(RULES.most, s.fuses + dt / RULES.refill);
	s.hot = s.hot.map((left) => Math.max(0, left - dt));
	if ((s.linked -= dt) <= 0) s.chain = 0;

	// Where the marked train is now, and whether it's in.
	const due = (job: Job) => (job.last ? (mine?.id === job.train ? mine.left : undefined) : lights.find((l) => l.id === job.train)?.next.find((n) => n.to === job.to)?.left);
	if (s.job) {
		const { job } = s, l = lights.find((l) => l.id === job.train);
		// When she changes her mind about which is hers, it's as far to where she is as it ever was.
		if (!job.last) { if (mine?.id === job.train && Math.abs(mine.left - job.left) < RULES.least) Object.assign(job, { last: true, to: -1 }); }
		else if (l && mine?.id !== job.train) { const n = l.next.toSorted((a, b) => Math.abs(a.left - job.left) - Math.abs(b.left - job.left))[0]; if (n && Math.abs(n.left - job.left) < RULES.least) Object.assign(job, { last: false, to: n.to }); }
		const left = due(job);
		// One that's off the board just before it was due has got to the end of the line. Any sooner, and it isn't running, which is nobody's fault.
		if (l && left !== undefined) job.left = left;
		else if (job.last || (!l && job.left > 25)) { say({ type: 'off', train: job.train }); done(s, board, false); }
		else over(s, board);
	} else if (s.offers.length) { if (choose !== undefined && s.offers[choose]) { s.picks.push(s.offers[choose]!); s.offers = []; say({ type: 'picked' }); } }
	else if (s.roads.length) {
		// They don't stand still while she makes up her mind. Whichever's left when one's nearly in is it, and hers won't wait for either.
		const chosen = choose === undefined ? undefined : s.roads[choose];
		for (const j of s.roads) j.left = due(j) ?? 0;
		const left = s.roads.filter((j) => j.left > RULES.fair && (!mine || mine.left - j.left > RULES.hers / 2));
		if (chosen || left.length < 2) { const job = chosen ?? left[0]; s.roads = []; if (job) { s.job = { ...job, whole: job.left, since: s.time }; s.before = job.train; s.next = Math.max(s.next, 0.3); say({ type: 'marked', train: job.train }); } }
	} else if ((s.rest -= dt) <= 0) mark(s, hand);

	if (cut !== undefined && line[cut]) throws(cut);
	s.early.forEach((left, on) => { if (!left || on === cut) return; if (wait(on) <= 0) throws(on); else if (!(s.early[on] = Math.max(0, left - dt))) say({ type: 'spent', on }); });
	const job = s.job, train = job && lights.find((l) => l.id === job.train), far = train ? ways(line, train.on, train.at) : new Map<number, number>();
	s.dark.forEach((left, on) => {
		if (!left) return;
		const after = Math.max(0, left - dt), was = s.out[on]!;
		s.dark[on] = after;
		s.out[on] = after ? was + dt : 0;
		// The marked train coasts through with its lights out, and something lets go.
		if (train?.on === on && was < RULES.starve && was + dt >= RULES.starve) { const t = s.trains[train.id]!; if (t.now) { t.now = Math.max(0, t.now - RULES.shake); say({ type: 'shaken', on, at: train.at, train: train.id }); } }
		if (after) return;
		say({ type: 'back', on });
		const roll = knack('roll'), next = roll && !s.rolled[on] ? beside(on).filter((i) => !s.dark[i]).sort((a, b) => away(b, 0.5) - away(a, 0.5))[0] : undefined;
		s.rolled[on] = false;
		if (roll && next !== undefined && train) { off(next, roll.lasts); s.rolled[next] = true; }
	});
	if (!train) { s.growth = []; return; }

	const heat = hard(s), fast = pace(s, lights), aboard = s.trains[train.id]!, follow = knack('follow'), plow = knack('plow');
	if (s.growth.filter((g) => board.kinds[g.kind]!.does?.do !== 'dart').length < Math.max(1, RULES.few + heat / RULES.more)) s.next = Math.min(s.next, RULES.soon);
	if ((s.next -= dt) <= 0 && job!.left > RULES.end) sprout();
	s.growth = s.growth.flatMap((g) => (live(g) ? g : []));

	/** How far somewhere is from the marked train, by the shortest way. */
	function away(on: number, at: number): number { return !train ? 0 : on === train.on ? Math.abs(at - train.at) : Math.min(at + far.get(line[on]![0])!, 1 - at + far.get(line[on]![1])!); }
	function at(node: number): number[] { return line.map((_, i) => i).filter((i) => line[i]!.includes(node)); }
	function beside(on: number): number[] { return line.map((_, i) => i).filter((i) => i !== on && line[i]!.some((n) => line[on]!.includes(n))); }
	function holds(g: Crawler, on: number): boolean { return g.node === null ? g.on === on : line[on]!.includes(g.node); }
	/** A stretch goes dark, and an eel on it's off. */
	function off(on: number, lasts: number): void {
		s.dark[on] = lasts;
		s.out[on] = 0;
		for (const g of s.growth) { const does = board.kinds[g.kind]!.does; if (does?.do === 'dart' && g.on === on && g.asleep <= 0) { g.dart = does.far; g.age = 0; say({ type: 'dart', on, at: g.at }); } }
	}
	/** The switches that go together with this one, and whether that takes a cut. It only does if there's growth drawing on them: shutting an empty stretch is free. */
	function goes(on: number): { all: number[]; costs: boolean } {
		const many = (i: number) => s.growth.filter((g) => holds(g, i)).length, tied = knack('tie') && beside(on).filter((i) => !s.dark[i] && !s.hot[i]).sort((a, b) => many(b) - many(a))[0], all = tied === undefined ? [on] : [on, tied];
		return { all, costs: s.growth.some((g) => all.some((i) => holds(g, i))) };
	}
	/** How long until a switch can be thrown, in seconds. */
	function wait(on: number): number { return Math.max(s.hot[on]!, s.dark[on]!, goes(on).costs ? (1 - s.fuses) * RULES.refill : 0); }
	/** Throws a switch, and the one beside it if they go together. A moment too soon, and it waits until it can. */
	function throws(on: number): void {
		const { all, costs } = goes(on), left = wait(on);
		s.early[on] = 0;
		if (left > 0) { if (left <= RULES.early) s.early[on] = RULES.early + 2 * dt; else say({ type: 'spent', on }); return; }
		if (costs) s.fuses--;
		for (const i of all) { off(i, RULES.dark); s.hot[i] = RULES.dark + RULES.cool; say({ type: 'cut', on: i }); }
	}
	/** One more comes up near the marked train, where no other's been for a while. */
	function sprout(): void {
		const ages = line.reduce((sum, _, i) => sum + 0.7 + (since[i] ?? 0), 0) / line.length / RULES.usual, known = board.order.filter((_, i) => s.jobs >= (RULES.meets[i] ?? Infinity)), fresh = known.find((k) => !s.met.includes(k));
		s.next = (between(s, 0.6, 1.4) * Math.max(RULES.soonest, RULES.sprout * RULES.sooner ** heat)) / Math.sqrt(Math.min(2, Math.max(0.6, ages)));
		// There's one of each odd kind at a time. The first anyone sees of a new one takes longer to wake.
		const id = fresh ?? pick(s, known.map((k) => [k, board.kinds[k]!.does && s.growth.some((g) => g.kind === k) ? 0 : board.kinds[k]!.share] as const)), kind = id === undefined ? undefined : board.kinds[id];
		if (!kind || s.growth.length >= RULES.crowd) return;
		const near = kind.does?.do === 'straddle' ? 1.2 : RULES.near, reach = Math.min(RULES.far, Math.max(near + 0.8, fast * job!.left)), odd = (i: number) => s.growth.some((g) => g.on === i && board.kinds[g.kind]!.does), spots = line.map((_, i) => { const d = away(i, 0.5); return [i, s.dark[i] || d < near || d > reach || odd(i) ? 0 : (0.7 + (since[i] ?? 0)) / (1 + d)] as const; }).filter(([, w]) => w), on = pick(s, spots);
		// With nowhere for it to come up, it tries again in a moment.
		if (on === undefined) { s.next = RULES.soon; return; }
		const first = !s.met.includes(id!), many = kind.does ? 1 : !s.met.length ? RULES.handful : random(s) < RULES.pair ? 2 : 1, node = kind.does?.do === 'straddle' ? line[on]![far.get(line[on]![0])! > far.get(line[on]![1])! ? 0 : 1] : null;
		if (first) s.met.push(id!);
		for (let i = 0; i < many; i++) s.growth.push({ id: s.ids++, kind: id!, on, at: node !== null ? (line[on]![0] === node ? 0 : 1) : 0.5 + (i - (many - 1) / 2) * RULES.apart + between(s, -0.03, 0.03), asleep: RULES.nap + (first && kind.does ? RULES.look : 0) + i * 0.1, starved: 0, age: 0, dart: 0, back: 0, node });
	}
	/** One growth, a moment later, and whether it's still there. */
	function live(g: Crawler): boolean {
		const kind = board.kinds[g.kind]!, { does } = kind, touches = g.node === null ? [g.on] : at(g.node), out = touches.filter((i) => s.dark[i]).length;
		if (g.taken || (does?.do !== 'dart' && out >= Math.min(2, touches.length))) {
			g.starved += dt;
			// They go one after another, not all at once, so there's a run of them to hear.
			if (g.taken || g.starved >= RULES.starve) return s.linked <= RULES.linked - RULES.link ? gone(g) : true;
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
			const on = onward(g.node);
			if (g.age < does.stands || s.dark[on]) return true;
			Object.assign(g, { on, at: line[on]![0] === g.node ? 0.001 : 0.999, node: null, age: 0 });
			return true;
		}
		// Any other train knocks it off as it goes by, if she's seen to that.
		const other = plow && lights.find((l) => l !== train && l.on === g.on && !l.parked && !s.trains[l.id]!.plow && Math.abs(l.at - g.at) <= RULES.reach);
		if (other) { s.trains[other.id]!.plow = plow.every; return gone(g); }
		if (g.back > 0) {
			g.back = Math.max(0, g.back - dt);
			if (follow) for (const o of s.growth) if (o !== g && !o.back && !o.asleep && o.node === null && !board.kinds[o.kind]!.does && o.on === g.on && !s.dark[o.on] && Math.abs(o.at - g.at) <= follow.near) turns(o, g.back);
		}
		return walk(g, fast * kind.speed * dt);
	}
	function turns(g: Crawler, back: number): void { g.back = back; s.turned++; say({ type: 'turned', on: g.on, at: g.at }); }
	/** Whether it's got to the train. If it has, it's aboard. */
	function meets(g: Crawler): boolean {
		if (g.on !== train!.on || Math.abs(g.at - train!.at) > RULES.reach || s.dark[g.on]) return false;
		aboard.now = Math.min(RULES.full, aboard.now + board.kinds[g.kind]!.counts);
		say({ type: 'boarded', on: g.on, at: g.at, train: train!.id });
		return true;
	}
	/** The stretch to take from a station to get nearer the train. */
	function onward(node: number): number {
		const by = (i: number) => { const up = line[i]![0] === node; return i === train!.on ? (up ? train!.at : 1 - train!.at) : 1 + far.get(line[i]![up ? 1 : 0]!)!; };
		return at(node).sort((i, j) => by(i) - by(j))[0]!;
	}
	/** Along the track toward the train, or away from it, and on into the next stretch if there's light in it. If there isn't, it turns back. A dart doesn't need any. */
	function walk(g: Crawler, by: number): boolean {
		const [a, b] = line[g.on]!, nearer = g.on === train!.on ? Math.sign(train!.at - g.at) || 1 : g.at + far.get(a)! < 1 - g.at + far.get(b)! ? -1 : 1, was = g.at;
		g.at += (g.back ? -nearer : nearer) * by;
		if (meets(g)) return false;
		if (g.on === train!.on && !s.dark[g.on] && (was - train!.at) * (g.at - train!.at) < 0) { g.at = train!.at; if (meets(g)) return false; }
		if (g.at > 0 && g.at < 1) return true;
		const node = g.at <= 0 ? a : b, straddles = board.kinds[g.kind]!.does?.do === 'straddle', on = g.back ? at(node).filter((i) => i !== g.on).sort((i, j) => away(j, 0.5) - away(i, 0.5))[0] : onward(node);
		// The big one stops at every station.
		if (straddles) { Object.assign(g, { node, at: g.at <= 0 ? 0 : 1, age: 0 }); return true; }
		if (on !== undefined && on !== g.on && (!s.dark[on] || g.dart)) { g.on = on; g.at = line[on]![0] === node ? 0.001 : 0.999; return true; }
		g.at = Math.min(0.999, Math.max(0.001, g.at));
		// At the end of the line, or with the dark on both sides, there's nowhere else to go.
		if (g.back) g.back = 0; else if (!g.dart) turns(g, RULES.turn);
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
	/** It's gone, and that may be one in a row. */
	function gone(g: Crawler): false {
		s.chain++;
		s.linked = RULES.linked;
		if (s.chain % RULES.free === 0) s.fuses = Math.min(RULES.most, s.fuses + 1);
		say({ type: 'gone', kind: g.kind, on: g.on, at: g.at, n: s.chain });
		if (s.chain === knack('burst')?.of) { const near = beside(g.on); for (const o of s.growth) if (o !== g && !o.asleep && near.includes(o.on)) o.taken = true; }
		if (s.chain === knack('cool')?.of) s.hot = s.hot.map((h, i) => Math.min(h, s.dark[i]!));
		return false;
	}
}

/** The marked train's in. */
function over(s: Switchboard, board: Board): void {
	const { train, whole, worth } = s.job!, clean = !s.trains[train]!.now, counts = clean || whole >= RULES.fair;
	if (clean) { s.row += worth; s.heat += RULES.harder; } else if (counts) lost(s);
	s.happened.push({ type: clean ? 'kept' : 'missed', train });
	done(s, board, true);
	s.next = clean ? 0 : RULES.ease;
}
function lost(s: Switchboard): void { s.row = 0; s.heat = Math.max(0, s.heat - RULES.easier); }
function done(s: Switchboard, board: Board, counts: boolean): void {
	const last = s.job?.last;
	Object.assign(s, { job: null, roads: [], growth: [], early: s.early.map(() => 0), rest: RULES.rest });
	if (!counts || last) return;
	// Something to pick after one, and a train to pick after the next.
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
	if (!job) { if (s.roads.length) done(s, board, false); return; }
	if (job.last && (why === 'in' || (why === 'called' && !s.trains[job.train]!.now))) return over(s, board);
	const costs = why === 'closed' && s.time - job.since >= RULES.mind;
	if (costs) lost(s);
	if (why === 'left') s.trains[job.train]!.now = job.had;
	s.happened.push({ type: costs ? 'missed' : 'off', train: job.train });
	done(s, board, false);
}

/** How much less there is on a train than when it was first seen, from 0 to 1. It's never worse than leaving it alone. */
export const cleared = (t: Aboard | undefined): number => (t?.was ? Math.max(0, 1 - t.now / t.was) : 0);
