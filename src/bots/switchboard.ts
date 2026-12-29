import { lines } from '../content/index.ts';
import { boardFor, switchboards } from '../content/switchboard.ts';
import { type Lamp, Switches } from '../play/switches.ts';
import { STEP } from '../rules/fight.ts';
import { random } from '../rules/random.ts';
import { type Board, type Crawler, edge as ends, pace, RULES, type Switchboard } from '../rules/switchboard.ts';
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
}

/** The stretch to cut now, if any's worth it. */
function choose(s: Switchboard, { kinds }: Board, lights: readonly Lamp[], { way }: Player, chance: { seed: number }): number | undefined {
	const train = lights.find((l) => l.id === s.job?.train), last = s.dark.length - 1;
	if (!train || !s.job) return undefined;
	const spot = train.on + train.at, place = (g: Crawler) => g.on + g.at, off = (g: Crawler) => Math.abs(place(g) - spot), does = (g: Crawler) => kinds[g.kind]!.does?.do, holds = (g: Crawler, i: number) => (g.node === null ? g.on === i : g.node === i || g.node === i + 1);
	const cool = (i: number) => i >= 0 && i <= last && !s.dark[i] && !s.hot[i], empty = (i: number) => !s.growth.some((g) => holds(g, i)), can = (i: number) => cool(i) && (s.fuses >= 1 || empty(i)), aboard = s.trains[train.id]!.now;
	const eel = (i: number) => s.growth.some((g) => does(g) === 'dart' && !g.asleep && g.on === i), plain = s.growth.filter((g) => does(g) !== 'dart' && g.node === null), awake = plain.filter((g) => !g.asleep && !s.dark[g.on]);
	if (way === 'any') { const all = s.growth.filter((g) => can(g.on)); return aboard && can(train.on) && random(chance) < 0.3 ? train.on : all.length ? all[Math.floor(random(chance) * all.length)]!.on : undefined; }
	const fast = pace(s, lights), late = s.job.left < aboard * (RULES.dark + RULES.cool) + 10;
	if (way === 'nearest') { const g = awake.filter((g) => can(g.on)).sort((a, b) => off(a) - off(b))[0]; return g && off(g) < 1.5 ? g.on : aboard && can(train.on) ? train.on : undefined; }
	if (way === 'most') {
		if (aboard && can(train.on) && (late || empty(train.on) || s.fuses >= 2)) return train.on;
		const best = s.dark.map((_, i) => ({ i, n: plain.filter((g) => g.on === i && off(g) < 2.2).length })).filter(({ i, n }) => n && can(i) && !(eel(i) && random(chance) < 0.7)).sort((a, b) => b.n - a.n)[0];
		return best && (best.n > 1 || s.fuses >= 2 || awake.some((g) => g.on === best.i && off(g) < 1)) ? best.i : undefined;
	}
	// Somebody good knows it's only what's near the middle that's caught.
	const edge = ends(s, lights), caught = (i: number) => plain.filter((g) => g.on === i && !s.dark[i] && (g.asleep > 0.2 || (g.at > edge && g.at < 1 - edge))), big = s.growth.find((g) => g.node !== null && !g.asleep && off(g) < 2.2), picks: { i: number; good: number }[] = [];
	if (aboard && can(train.on) && (empty(train.on) || late)) picks.push({ i: train.on, good: late ? 9 : 2 });
	// The big one needs both sides, one right after the other.
	if (big) for (const [i, other] of [[big.node! - 1, big.node!], [big.node!, big.node! - 1]] as const) if (can(i) && !eel(i) && (s.dark[other]! > RULES.starve + 0.2 || (s.fuses >= 2 && cool(other) && !eel(other) && big.age > 1))) picks.push({ i, good: s.dark[other] ? 9 : 4 });
	for (const side of [-1, 1]) {
		const all = awake.filter((g) => Math.sign(place(g) - spot) === side).sort((a, b) => off(a) - off(b)), to = (g: Crawler) => (side > 0 ? g.at : 1 - g.at);
		for (const i of new Set(all.map((g) => g.on))) if (can(i) && !eel(i)) {
			const n = caught(i).length, here = all.filter((g) => g.on === i), urgent = i === train.on ? here.some((g) => !g.back && off(g) < RULES.reach + fast * 1.2) : i === train.on + side && !cool(train.on) && !s.dark[train.on] && here.some((g) => !g.back && to(g) < edge + fast * 0.6);
			// Whether there'd be more in the middle in a moment.
			const soon = plain.filter((g) => !g.asleep && (g.on === i || g.on === i + side)).filter((g) => { const at = (g.on === i ? to(g) : 1 + to(g)) + (g.back ? 1 : -1) * fast * 0.7; return at > edge && at < 1 - edge; }).length;
			if (n >= 3 && soon <= n) picks.push({ i, good: 5 + n }); else if (n >= 2 && soon < n && s.fuses >= 2) picks.push({ i, good: 3 + n }); else if (n >= 1 && urgent) picks.push({ i, good: 6 + n });
		}
		// Shut the way in front of the first, just before it gets there, if that's free. The rest catch up.
		const first = all.find((g) => !g.back);
		if (first && first.on !== train.on && to(first) / fast < 1.1) { const next = first.on - side; if (cool(next) && empty(next)) picks.push({ i: next, good: next === train.on ? 5.5 : 4.5 }); }
	}
	return picks.sort((a, b) => b.good - a.good)[0]?.i;
}

/** Where every train is at each look, which is the same whoever's playing. */
const seen = new Map<string, { lamps: Lamp[]; since: number[] }>();
/** Somebody waiting `minutes` for her train from some moment on, with the board out all along. `live` is what the feed said then. */
export function sit(from: number, player: Player, seed: number, { minutes = 10, here = 2, live = null as LiveTrip[] | null, line: id = 'Blue', board = boardFor(switchboards, lines.get(id)!.switchboard), looks = 2 } = {}): Sitting | null {
	const { line, timetable } = lines.get(id)!, rows = rowsAt(line, timetable, here, from, live, 8), hers = rows.find((r) => r.at >= from + minutes * 6e4), chance = { seed: seed * 7919 };
	if (!hers) return null;
	const game = new Switches(line, here, seed, board), { state: s } = game, whole = (hers.at - from) / 1e3 - 9, out: Sitting = { kept: 0, missed: 0, row: 0, hers: false, pays: 0, idle: 0, empty: 0, acts: [], chain: 0, each: 0, turned: 0, met: 0, picks: s.picks, jobs: [], wanted: 0, went: [], heat: 0 };
	let next = 0, idle = 0, empty = 0, cuts = 0, gone = 0;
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
			if (s.offers.length || s.roads.length) { game.choose(s.roads.length && player.way === 'herds' ? +(s.row > 1) : Math.floor(random(chance) * 2)); next += 1.2; }
			else { const on = choose(s, board, game.lamps, player, chance); if (on !== undefined) game.cut(random(chance) < player.slips ? Math.min(s.dark.length - 1, Math.max(0, on + (random(chance) < 0.5 ? -1 : 1))) : on); }
		}
		const was = s.job, by = game.lamps.find((l) => l.id === was?.train);
		let cut = false;
		for (const h of game.step(STEP)) {
			if (h.type === 'cut' && !cut) { cut = true; cuts++; }
			if ((h.type === 'cut' && cut) || h.type === 'picked') out.acts[minute] = (out.acts[minute] ?? 0) + 1;
			if (h.type === 'gone') { gone++; out.chain = Math.max(out.chain, h.n); }
			if (h.type === 'kept') { out.kept++; if (Math.floor(s.row / 3) > Math.floor((s.row - was!.worth) / 3)) out.pays = Math.min(2, out.pays + 1); }
			if (h.type === 'missed') out.missed++;
			if (h.type === 'kept' || h.type === 'missed') { out.jobs.push(Math.round(was!.whole)); out.went.push(h.type === 'kept'); if (by?.wanted || was!.last) out.wanted++; }
		}
		out.row = Math.max(out.row, s.row);
		// Worth doing: something to pick, to shake off, or on its way and close enough to matter.
		const train = game.lamps.find((l) => l.id === s.job?.train), all = !s.job ? s.offers.length + s.roads.length > 0 : !!s.trains[s.job.train]?.now || s.growth.some((g) => train && Math.abs(g.on + g.at - train.on - train.at) < 3.7);
		idle = all ? 0 : idle + STEP;
		empty = !all || !s.job || s.fuses >= 1 ? 0 : empty + STEP;
		if (t > 60) { out.idle = Math.max(out.idle, idle); out.empty = Math.max(out.empty, empty); }
	}
	for (const h of game.putAway(true)) { if (h.type === 'kept') { out.kept++; out.hers = true; out.went.push(true); } if (h.type === 'missed') { out.missed++; out.went.push(false); } }
	out.row = Math.max(out.row, s.row);
	Object.assign(out, { met: s.met.length, turned: s.turned, each: gone / Math.max(1, cuts), heat: s.heat });
	return out;
}
