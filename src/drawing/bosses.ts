import type { Boss, Fight, Run } from '../rules/state.ts';
import { Aboard } from './aboard.ts';
import type { Window } from './arms.ts';
import { Looming } from './boss.ts';
import { Blaze } from './fire.ts';
import { Mirrors } from './mirrors.ts';
import type { Picture } from './picture.ts';
import { Roosting } from './roosting.ts';
import type { Dress } from './rooms.ts';
import { Runaway } from './runaway.ts';
import type { TrainId, Trains } from './trains.ts';

// Which drawing a boss has. Each is in a file of its own, and the scene only knows what's in `Big`, so a new one needs its file and a line
// in `bossFor`. One that a part of its room draws needs neither.

/** A boss on screen, in the order the picture's put together. The ones with a question mark are only for a boss that needs them. */
export interface Big {
	/** Where she is, and what's on screen, in the room. They're set before anything's drawn. */
	at: { x: number; y: number }; screen: Window;
	/** Whether it's on its way out. The lights wait for that. */
	readonly dying: boolean;
	/** How dark it makes the room as it gets up, from 0 to 1. */
	readonly gloom: number;
	step(fight: Fight, dt: number): void;
	/** The room has another way out now, so it's been painted again. */
	opens?(dress: Dress): void;
	/** What comes down doesn't shake the room. */
	readonly steady?: boolean;
	/** Where the left of the screen is, if it's not where it'd be for any other room. */
	leans?(camera: number, x: number, columns: number, left: number): number;
	/** The lowest the top of the screen goes. */
	readonly lowest?: number;
	/** How far what's outside has gone by. */
	gone?(fight: Fight): number;
	/** Behind the room. */
	under?(fight: Fight): void;
	/** Behind everything else in the room. `lit` is how far the lights have come up. `struck` is whether something has just hit it. */
	draw(fight: Fight, lit: number, struck: boolean): void;
	/** Flat on the floor: where it's about to come down. */
	marks(fight: Fight): void;
	/** What of it stands with everybody else, and how far down the room that is. */
	arms(fight: Fight): [number, () => void][];
	/** Holes in the dark: a spot, and how far. */
	lights(fight: Fight): [number, number, number][];
	/** How much it lights the whole room, from 0 to 1. */
	readonly glow?: number;
	/** The train it was in, with its lights back on. */
	readonly trains?: Trains; readonly train?: { who: TrainId; x: number; doors: number } | null;
	/** Its eyes, over the dark. */
	eyes?(boss: Boss, gone?: number, time?: number): void;
	/** Over the dark, and everybody. */
	glowing?(fight: Fight): void;
}

/** The one for the boss in here, if there's a boss. The first that fits is it, so one that's only for some bosses goes before `Looming`, which is for any that's rooted. */
export function bossFor({ g, art, content, calm, dressed, where }: Picture, run: Run, color: string): Big | null {
	const fight = run.fight!, { boss } = fight, { uses, theme } = content.rooms[fight.room]!;
	// Wherever she can get off, she's on the back of a train.
	if (uses?.some((u) => u.does === 'alight')) return new Runaway(g, art, content, theme!, fight, calm);
	if (boss?.within) return new Aboard(g, art, content, boss, { theme: theme!, line: run.at.line, color, width: fight.width }, calm);
	if (!dressed?.boss) return null;
	// This one's there before she wakes it and after it's beaten.
	const its = content.enemies[where!.boss?.kind ?? '']?.behavior, powered = its?.do === 'boss' && !where!.boss!.still ? its.powered : undefined;
	if (powered) return new Mirrors(g, art.palette, dressed, powered, calm, fight);
	if (boss?.roost) return new Roosting(g, art.palette, dressed, fight, calm);
	return boss ? new Looming(g, art.palette, dressed, calm, new Blaze(g, art, content, dressed, calm)) : null;
}
