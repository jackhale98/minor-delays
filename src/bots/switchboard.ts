import { lines } from '../content/index.ts';
import { boardFor, switchboards } from '../content/switchboard.ts';
import { type Lamp, Switches } from '../play/switches.ts';
import { STEP } from '../rules/fight.ts';
import { random } from '../rules/random.ts';
import { type Board, type Crawler, edge as ends, type Job, pace, RULES, type Stretch, type Switchboard, ways } from '../rules/switchboard.ts';
import { board as rowsAt } from '../trains/board.ts';
import type { LiveTrip } from '../trains/types.ts';

/** How somebody plays: how long she takes to see something and tap, how often she taps the wrong one, and what she goes by. */
export interface Player { looks: number; slips: number; way: 'herds' | 'most' | 'nearest' | 'any' }
export const PLAYERS: Record<string, Player> = {
	/** Holds growth off until there's a handful in one place, and then takes the lot. */
	good: { looks: 0.4, slips: 0.02, way: 'herds' },
	/** Every bit as quick, but only ever cuts whatever's nearest its train. */
	nearest: { looks: 0.4, slips: 0.02, way: 'nearest' },
	/** Cuts wherever there's the most, once it's fairly near. */
	middling: { looks: 0.8, slips: 0.1, way: 'most' },
	/** Cuts wherever there's any. */
	careless: { looks: 1.6, slips: 0.3, way: 'any' }
};

export interface Sitting {
	/** Trains seen in clean and not, the most clean in a row, and whether hers was. */
	kept: number; missed: number; row: number; hers: boolean; /** How many times it would pay, with every third in a row paying and never more than twice. */ pays: number;
	/** The longest she had nothing worth doing after the first minute, because nothing was coming or because she had no cut left, in seconds. */
	idle: number; empty: number;
	/** What she did in each minute, how many went in the longest run and on average for a cut, how many turned back, how many kinds she met, and what she picked. */
	acts: number[]; chain: number; each: number; turned: number; met: number; picks: string[];
	/** How long each job took, how many of them were trains coming to where she is, and how each one went, in order. */
	jobs: number[]; wanted: number; went: boolean[];
	/** How hard it had got by the end. */
	heat: number;
	rounds: Round[];
}
/** One round: how many trains it was, how it went, how long it lasted, the switches she used, how many of her cuts had growth under them and how much that took, and how long she'd had four aboard a train when it ended. */
export interface Round { trains: number; kept: boolean; last: boolean; lasted: number; used: number; cuts: number; gone: number; four: number; run: number }
/** What to do differently, to find something out: always or never both trains, and with what picked from the start. */
export interface Trial { both?: boolean; holding?: string[] }

/** The stretch to cut now, if any's worth it. With a few trains marked she looks after each of them, and does whatever's most pressing. */
function choose(s: Switchboard, board: Board, line: readonly Stretch[], lights: readonly Lamp[], { way }: Player, chance: { seed: number }): number | undefined {
	const { kinds } = board, { job } = s, marked = job ? job.trains.flatMap((t) => (t.in ? [] : lights.filter((l) => l.id === t.train))) : [], last = s.dark.length - 1, picks: { i: number; good: number }[] = [];
	if (!job || !marked.length) return undefined;
	/** Which stretches meet at a station, and how far everywhere is from each of her trains. */
	const meet = (node: number) => line.flatMap((ends, i) => (ends.includes(node) ? [i] : [])), fars = new Map(marked.map((l) => [l.id, ways(line, l.on, l.at)])), apart = (i: number, at: number, far: Map<number, number>) => Math.min(at + far.get(line[i]![0])!, 1 - at + far.get(line[i]![1])!);
	const does = (g: Crawler) => kinds[g.kind]!.does?.do, holds = (g: Crawler, i: number) => (g.node === null ? g.on === i : line[i]!.includes(g.node));
	const cool = (i: number) => i >= 0 && i <= last && !s.dark[i] && !s.hot[i] && !s.waits.includes(i), empty = (i: number) => !s.growth.some((g) => holds(g, i)), can = (i: number) => cool(i) && (s.fuses >= 1 || empty(i));
	const eel = (i: number) => s.growth.some((g) => does(g) === 'dart' && !g.asleep && g.on === i), plain = s.growth.filter((g) => does(g) !== 'dart' && g.node === null), awake = plain.filter((g) => !g.asleep && !s.dark[g.on]);
	const aboard = (l: Lamp) => s.trains[l.id]!.now, rides = marked.filter(aboard).sort((a, b) => aboard(b) - aboard(a));
	if (way === 'any') { const all = s.growth.filter((g) => can(g.on)), train = rides.find((l) => can(l.on)); return train && random(chance) < 0.3 ? train.on : all.length ? all[Math.floor(random(chance) * all.length)]!.on : undefined; }
	/** The one it's going onto after this. */
	const next = (l: Lamp) => { const end = line[l.on]![l.direction]!, all = meet(end).filter((i) => i !== l.on && line[i]![l.direction ? 0 : 1] === end); return all.find((i) => l.next.some((n) => n.to === line[i]![l.direction])) ?? all[0]; };
	/** The stretch another train would clear, by the switch it's on, and how many are there. */
	const swept = s.picks.some((id) => board.picks[id]!.does.do === 'plow') ? lights.filter((l) => !l.parked && !marked.includes(l) && can(l.on)).map((l) => ({ i: l.on, n: plain.filter((g) => g.on === next(l)).length })).filter(({ n }) => n > 1) : [];
	const its = (g: Crawler) => marked.find((l) => l.id === g.to) ?? marked[0]!, off = (g: Crawler) => { const l = its(g); return g.on === l.on ? Math.abs(g.at - l.at) : apart(g.on, g.at, fars.get(l.id)!); }, going = (g: Crawler) => !(g.back && !g.over), fast = pace(s, lights), late = (l: Lamp) => job.trains.find((t) => t.train === l.id)!.left < aboard(l) * (RULES.dark + RULES.cool) + 10;
	if (way === 'nearest') { const g = awake.filter((g) => can(g.on)).sort((a, b) => off(a) - off(b))[0]; return g && off(g) < 1.5 ? g.on : rides.find((l) => can(l.on))?.on; }
	if (way === 'most') {
		const train = rides.find((l) => can(l.on) && (late(l) || empty(l.on) || s.fuses >= 2));
		if (train) return train.on;
		const best = s.dark.map((_, i) => ({ i, n: plain.filter((g) => g.on === i && off(g) < 2.2).length })).concat(swept).filter(({ i, n }) => n && can(i) && !(eel(i) && random(chance) < 0.7)).sort((a, b) => b.n - a.n)[0];
		return best && (best.n > 1 || s.fuses >= 2 || awake.some((g) => g.on === best.i && off(g) < 1)) ? best.i : undefined;
	}
	// Somebody good knows it's only what's near the middle that's caught.
	const edge = ends(s, lights), caught = (i: number) => plain.filter((g) => g.on === i && !s.dark[i] && (g.asleep > 0.2 || (g.at > edge && g.at < 1 - edge)));
	/** What goes too, when there's a pick for that. */
	const tie = s.picks.some((id) => board.picks[id]!.does.do === 'tie'), tied = (i: number) => (tie ? line.flatMap((ends, j) => (j !== i && ends.some((n) => line[i]!.includes(n)) ? [j] : [])).filter((j) => cool(j) && !eel(j)).map((j) => caught(j).length).reduce((a, b) => Math.max(a, b), 0) : 0);
	/** Whether the way to its train is toward the end of its stretch that's listed second, and the stretch past either end, on the way there or away from it. */
	const up = (g: Crawler) => { const l = its(g), far = fars.get(l.id)!; return g.on === l.on ? l.at >= g.at : far.get(line[g.on]![1])! < far.get(line[g.on]![0])!; };
	const past = (g: Crawler, end: 0 | 1, near: boolean) => { const far = fars.get(its(g).id)!; return meet(line[g.on]![end]).filter((i) => i !== g.on).sort((a, b) => (near ? 1 : -1) * (apart(a, 0.5, far) - apart(b, 0.5, far)))[0]; };
	/** Where one will be in a moment. */
	const then = (g: Crawler): { on: number | undefined; at: number } => {
		const way = up(g) === going(g) ? 1 : -1, at = g.at + way * fast * 0.7;
		if (at > 0 && at < 1) return { on: g.on, at };
		const end = at >= 1 ? 1 : 0, on = past(g, end, going(g)), over = end ? at - 1 : -at;
		return { on, at: on !== undefined && line[on]![0] === line[g.on]![end] ? over : 1 - over };
	};
	for (const { i, n } of swept) if (!eel(i)) picks.push({ i, good: 4.5 + n });
	for (const train of marked) {
		const now = aboard(train), hurry = late(train), big = s.growth.find((g) => g.node !== null && !g.asleep && its(g) === train && off(g) < 2.2);
		if (now && can(train.on) && (empty(train.on) || hurry)) picks.push({ i: train.on, good: hurry ? 9 : 2 });
		// The big one needs both sides, one right after the other.
		if (big) for (const i of meet(big.node!)) for (const other of meet(big.node!)) if (i !== other) if (can(i) && !eel(i) && (s.dark[other]! > RULES.starve + 0.2 || (s.fuses >= 2 && cool(other) && !eel(other) && big.age > 1))) picks.push({ i, good: s.dark[other] ? 9 : 4 });
		for (const side of [0, 1] as const) {
			const end = line[train.on]![side], [low, high] = [0, 1].map((at) => ways(line, train.on, at)) as [Map<number, number>, Map<number, number>], from = (g: Crawler) => (g.on === train.on ? +(g.at > train.at) : +(apart(g.on, g.at, high) < apart(g.on, g.at, low)));
			const all = awake.filter((g) => its(g) === train && from(g) === side).sort((a, b) => off(a) - off(b)), to = (g: Crawler) => (up(g) ? 1 - g.at : g.at);
			for (const i of new Set(all.map((g) => g.on))) if (can(i) && !eel(i)) {
				const n = caught(i).length + tied(i), here = all.filter((g) => g.on === i), urgent = i === train.on ? here.some((g) => going(g) && off(g) < RULES.reach + fast * 1.2) : line[i]!.includes(end) && !cool(train.on) && !s.dark[train.on] && here.some((g) => going(g) && to(g) < edge + fast * 0.6);
				// Whether there'd be more in the middle in a moment.
				const soon = plain.filter((g) => { const { on, at } = then(g); return !g.asleep && on === i && at > edge && at < 1 - edge; }).length;
				if (n >= 3 && soon <= n) picks.push({ i, good: 5 + n }); else if (n >= 2 && soon < n && s.fuses >= 2) picks.push({ i, good: 3 + n }); else if (n >= 1 && urgent) picks.push({ i, good: 6 + n });
			}
			// Shut the way in front of the first, just before it gets there, if that's free. The rest catch up.
			const first = all.find(going);
			if (first && first.on !== train.on && to(first) / fast < 1.1) { const next = past(first, up(first) ? 1 : 0, true)!; if (cool(next) && empty(next) && (!tie || s.fuses >= 2)) picks.push({ i: next, good: next === train.on ? 5.5 : 4.5 }); }
		}
	}
	return picks.sort((a, b) => b.good - a.good)[0]?.i;
}

/** Where every train is at each look, which is the same whoever's playing. */
const seen = new Map<string, { lamps: Lamp[]; since: number[] }>();
/** Somebody waiting `minutes` for her train from some moment on, with the board out all along. `live` is what the feed said then. */
export function sit(from: number, player: Player, seed: number, { minutes = 10, here = 2, live = null as LiveTrip[] | null, line: id = 'Blue', board = boardFor(switchboards, lines.get(id)!.switchboard), looks = 2, both, holding }: { minutes?: number; here?: number; live?: LiveTrip[] | null; line?: string; board?: Board; looks?: number } & Trial = {}): Sitting | null {
	const { line, timetable } = lines.get(id)!, rows = rowsAt(line, timetable, here, from, live, 8), hers = rows.find((r) => r.at >= from + minutes * 6e4), chance = { seed: seed * 7919 };
	if (!hers) return null;
	const game = new Switches(line, here, seed, board), { state: s } = game, whole = (hers.at - from) / 1e3, out: Sitting = { kept: 0, missed: 0, row: 0, hers: false, pays: 0, idle: 0, empty: 0, acts: [], chain: 0, each: 0, turned: 0, met: 0, picks: s.picks, jobs: [], wanted: 0, went: [], heat: 0, rounds: [] };
	if (holding) s.picks.push(...holding);
	let next = 0, idle = 0, empty = 0, cuts = 0, gone = 0, on = new Set<number>(), four = 0, run = 0, wrong: number | null = null, mark = { cuts: 0, gone: 0, time: 0 };
	const ended = (job: Job, kept: boolean, t: number) => { out.rounds.push({ trains: job.trains.length, kept, last: job.last, lasted: t - mark.time, used: on.size, cuts: cuts - mark.cuts, gone: gone - mark.gone, four, run });
		run = 0; on = new Set(); four = 0; mark = { cuts, gone, time: t }; };
	game.mine = hers.service;
	for (let i = 0; i * STEP < whole; i++) {
		const t = i * STEP, now = from + t * 1e3, minute = Math.floor(t / 60);
		if (i % Math.round(looks / STEP) === 0) {
			const key = `${id} ${here} ${!!live} ${from} ${now}`, was = seen.get(key);
			if (was) { game.lamps = was.lamps; game.since = was.since; } else { game.see(timetable, now, live, rows.filter((r) => r.at >= now)); seen.set(key, { lamps: game.lamps, since: game.since }); }
			game.left = whole - t;
		}
		if (t >= next) {
			next = t + player.looks * (0.7 + random(chance) * 0.6);
			// Somebody good takes on the harder train, once she's kept a couple.
			if (s.offers.length || s.roads.length) { const some = s.taking === null ? 2 : s.picks.length + 1; if (!holding || s.roads.length) game.choose(s.roads.length && both !== undefined ? +both : s.roads.length && player.way === 'herds' ? +(s.row > 1) : Math.floor(random(chance) * some)); else s.offers = []; next += 1.2; }
			// Anyone who's looking sees it when a switch she never meant to press is waiting, and takes it back.
			else if (wrong !== null && s.waits.includes(wrong) && player.way !== 'any') { game.cut(wrong); wrong = null; }
			else { const best = choose(s, board, game.line, game.lamps, player, chance); if (best !== undefined) { const at = random(chance) < player.slips ? Math.min(s.dark.length - 1, Math.max(0, best + (random(chance) < 0.5 ? -1 : 1))) : best; wrong = at === best ? null : at; game.cut(at); } }
		}
		const was = s.job, by = game.lamps.filter((l) => was?.trains.some((t) => t.train === l.id)), fuses = s.fuses;
		let cut = false;
		for (const h of game.step(STEP)) {
			if (h.type === 'cut') { on.add(h.on); if (!cut) { cut = true; if (s.fuses < fuses) cuts++; } }
			if (h.type === 'marked') { on = new Set(); four = 0; mark = { cuts, gone, time: t }; }
			if ((h.type === 'cut' && cut) || h.type === 'picked') out.acts[minute] = (out.acts[minute] ?? 0) + 1;
			if (h.type === 'gone') { gone++; run = Math.max(run, h.n); out.chain = Math.max(out.chain, h.n); }
			if (h.type === 'kept') { out.kept++; if (Math.floor(s.row / 3) > Math.floor((s.row - was!.worth) / 3)) out.pays = Math.min(2, out.pays + 1); }
			if (h.type === 'missed') out.missed++;
			if (h.type === 'kept' || h.type === 'missed') { out.jobs.push(Math.round(was!.whole)); out.went.push(h.type === 'kept'); if (by.some((l) => l.wanted) || was!.last) out.wanted++; ended(was!, h.type === 'kept', t); }
		}
		out.row = Math.max(out.row, s.row);
		if (s.job?.trains.some(({ train }) => (s.trains[train]?.now ?? 0) >= 4)) four += STEP;
		// Worth doing: something to pick, to shake off, or on its way and close enough to matter.
		const all = !s.job ? s.offers.length + s.roads.length > 0 : s.job.trains.some(({ train }) => { const l = game.lamps.find((l) => l.id === train); return !!s.trains[train]?.now || s.growth.some((g) => l && Math.abs(g.on + g.at - l.on - l.at) < 3.7); });
		idle = all ? 0 : idle + STEP;
		empty = !all || !s.job || s.fuses >= 1 ? 0 : empty + STEP;
		if (t > 60) { out.idle = Math.max(out.idle, idle); out.empty = Math.max(out.empty, empty); }
	}
	const was = s.job;
	for (const h of game.putAway('in')) { if (was && (h.type === 'kept' || h.type === 'missed')) ended(was, h.type === 'kept', whole); if (h.type === 'kept') { out.kept++; out.hers = true; out.went.push(true); } if (h.type === 'missed') { out.missed++; out.went.push(false); } }
	out.row = Math.max(out.row, s.row);
	Object.assign(out, { met: s.met.length, turned: s.turned, each: gone / Math.max(1, cuts), heat: s.heat });
	return out;
}
