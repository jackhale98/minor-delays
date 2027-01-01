import { rails } from '../content/index.ts';
import type { StationFacts } from '../content/types.ts';
import { ready } from '../rules/builds.ts';
import { openPassage, unlockable } from '../rules/home.ts';
import { byZone } from '../rules/finds.ts';
import { type StationLamp, stationLamps } from '../rules/lamps.ts';
import { affords, armed, buy, type Sale, shelf, takes } from '../rules/shop.ts';
import { placeAt } from '../rules/track.ts';
import { count, list, money } from './words.ts';
import { Part, SETTLE } from './part.ts';

/** A line's board of lamps, one for each of its stations. */
export interface LampBoard { id: string; name: string; colors: readonly string[]; lamps: (StationLamp & { name: string })[] }
/** A line's books on the shelf at home, in the order its stations come. `colors` are its sign's, lit and then not. */
export interface Shelf { id: string; name: string; colors: readonly string[]; books: { id: string; name: string }[] }
/** A station's page, as it's read. `on` is the thing it's written on, and `shelved` is when it came off the shelf, so that's where it goes back. */
export interface Page extends StationFacts { name: string; on: string; shelved: boolean }
/** Something for sale, as its screen shows it. */
export interface Ware extends Sale { hers: boolean; enough: boolean; /** The zones of the tickets it would take, and a null for each one she's short. */ stubs: (string | null)[]; /** All of it in words, for a screen reader. */ says: string }
/** What's hers at home: the workbench, the fare machine, the books on the shelf, the board of lamps and the gate. */
export class House extends Part {
	/** The tools she has, to pick one from. */
	tools = $derived(Object.entries(this.game.content.tools).filter(([id]) => this.game.save.tools.includes(id)));
	/** The lamp boards, a line each, and which one's up. */
	boards = $state.raw<LampBoard[]>([]); boardOn = $state('');
	/** The station page she's holding, the ones on the shelf, a line at a time, and which line's are up. */
	page = $state<Page | null>(null); shelf = $state.raw<Shelf[]>([]); shelfOn = $state('');
	/** What there is to spend, and to spend it on, the cheapest first. */
	cash = $derived(money(this.game.save.purse.cents)); tickets = $derived(byZone(this.game.content, this.game.save.purse.tickets)); wares = $derived(shelf(this.game.content, this.owns).map((s) => this.#ware(s)));
	/** The weapons on the bench, hers or not. One she has to find isn't there until she has. */
	weapons = $derived(Object.entries(this.game.content.weapons).filter(([id, w]) => (!w.hidden && !w.from) || this.owns.includes(id)).sort(([, a], [, b]) => Number(!!a.from) - Number(!!b.from)));
	#paying: ReturnType<typeof setTimeout> | undefined;
	/** The gate at home she has the key to, if she's never opened one: where it is. */
	get gate(): { x: number; y: number } | undefined { const { run } = this.game.shift!, { rooms } = this.game.content; return this.game.save.seen.includes('gate') || !run.fight ? undefined : unlockable({ content: this.game.content, run, fight: run.fight }).flatMap((id) => Object.values(rooms[id]!.leads!)).find((l) => l.room === run.fight!.room); }
	/** Opens a passage from home for good. */
	unlock(passage: string): void {
		const { run } = this.game.shift!;
		if (!openPassage({ content: this.game.content, run, fight: run.fight! }, passage)) return;
		this.game.save.opened = [...run.opened];
		this.game.sounds.play('open');
		if (!this.game.save.seen.includes('gate')) this.game.learned('gate');
		this.game.keep();
	}

	/** What there is to build with. */
	get means() { return { purse: $state.snapshot(this.game.save.purse), read: this.game.save.read.length, tools: this.game.save.tools.length }; }
	get ready(): string[] { return ready(this.game.content, this.built, this.means); }
	get built(): string[] { return this.game.save.built ?? []; }
	get owns(): string[] { return this.game.save.owns ?? []; }
	/** Whether she can take a weapon. */
	hers(weapon: string): boolean { return armed(this.game.content, this.owns, weapon); }
	/** Takes a weapon from the workbench. */
	pick(weapon: string): void { if (!this.hers(weapon)) return; this.game.save.weapon = weapon; this.game.keep(); this.game.shift?.getReady({ weapon }); this.game.held = weapon; }
	/** The weapon she's pressed on the workbench, to see it. One that's hers she takes in hand as well. Looking at one that isn't changes nothing. */
	eyed = $state('');
	eye(weapon: string): void { this.eyed = weapon; this.pick(weapon); }
	/** Takes a tool to bring along. */
	bring(tool: string): void { this.game.save.tool = tool; this.game.keep(); this.game.shift?.getReady({ tool }); }
	#ware(sale: Sale): Ware {
		const { id, name, text, price } = sale, { purse } = this.game.save, hers = this.owns.includes(id), enough = affords(this.game.content, purse, price), got = takes(this.game.content, purse, price), stubs = Array.from({ length: price.tickets ?? 0 }, (_, i) => got[i] ?? null);
		const cost = price.cents === undefined ? `${count(price.tickets, 'ticket')}, zone ${price.zone} or higher.${enough ? ` Takes ${list(got.map((zone) => `zone ${zone}`))}.` : ''}` : `${money(price.cents)}.`;
		return { ...sale, hers, enough, stubs, says: `${name}. ${text} ${hers ? 'Yours.' : cost}` };
	}
	/** Buys something, and takes it in hand if it's a weapon. The money and what it bought are written down together, before anything else can happen. */
	buy(id: string): void {
		if (!this.game.settled || this.#paying !== undefined || (this.game.screen !== 'weapons' && this.game.screen !== 'machine')) return;
		const deal = buy(this.game.content, { purse: $state.snapshot(this.game.save.purse), owns: this.owns }, id), weapon = this.game.content.weapons[id] && id;
		if (!deal) return;
		Object.assign(this.game.save, deal, weapon && { weapon });
		this.game.keep();
		this.game.shift?.getReady({ owns: deal.owns, weapon, ready: this.ready });
		// A second tap was meant for the first thing, not whatever she can afford next.
		this.#paying = setTimeout(() => (this.#paying = undefined), SETTLE);
		this.game.sounds.play('choose');
		if (this.game.screen === 'machine') this.game.scene?.sell();
	}
	/** Reads a station's page. The first time, it goes on the shelf at home. */
	open(id: string): void {
		// One off the shelf can be from any line.
		const folder = [this.game.line.id, ...this.game.world.lines.keys()].map((line) => this.game.world.lines.get(line)!).find((l) => l.stations[id]), facts = folder?.stations[id];
		if (!facts) return;
		const { stations, places } = rails(folder);
		this.page = { ...facts, name: this.game.name(id), on: placeAt(places, stations, stations.indexOf(id)).madeOf.page!, shelved: this.game.screen === 'books' };
		if (!this.game.save.read.includes(id)) { this.game.save.read.push(id); this.game.keep(); }
		this.game.sounds.play('choose');
		this.game.stop('read');
	}
	putBack(): void { if (this.page?.shelved) this.browse(); else this.game.resume(); }
	/** What the board in the booth at home shows: every line that's open to her, hers first, as it was when she walked up. Nothing changes while she's looking. */
	readLamps(): void {
		const { run } = this.game.shift!;
		this.boards = this.game.hers.map((id) => {
			const { line } = this.game.world.lines.get(id)!, lamps = stationLamps(this.game.content, run, this.game.rails[id]!.stations, run.fight!.kind === 'home');
			return { id, name: line.name, colors: this.game.colorsOf(line), lamps: lamps.map((lamp) => ({ ...lamp, name: this.game.name(lamp.id) })) };
		});
		this.boardOn = this.game.line.id;
	}
	/**
	 * What's on the shelf at home. It opens on the line asked for, which is the one it was on unless she's just walked up. A station's book
	 * is on every line that stops there, but it doesn't bring up a line she hasn't got if it's already on one she has.
	 */
	browse(on = this.shelfOn): void {
		const hers = this.game.hers, out = new Set(hers.flatMap((id) => this.game.rails[id]!.stations)), order = [...new Set([this.game.world.home.line, ...this.game.world.lines.keys()])];
		this.shelf = order.flatMap((id) => {
			const { line } = this.game.world.lines.get(id)!, books = line.stations.filter((s) => this.game.save.read.includes(s.id) || s.id === this.game.home).map(({ id, name }) => ({ id, name }));
			return books.length && (hers.includes(id) || books.some((b) => !out.has(b.id))) ? [{ id, name: line.name, colors: this.game.colorsOf(line), books }] : [];
		});
		this.shelfOn = this.shelf.some((l) => l.id === on) ? on : this.shelf[0]!.id;
		this.game.stop('books');
	}
}
