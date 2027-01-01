import { rests } from '../../rules/parts.ts';
import { BOARDS, type Doing, floorOf, fronts, HALF, lands, WENT } from '../../rules/parts/lifts.ts';
import type { Sim } from '../../rules/state.ts';
import { block, letter, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { glow } from '../sprites.ts';

// An elevator from the inside. Its doorways are holes in the wall, with the shaft or a floor of the building behind them, and the doors slide across those.

/** Where a doorway starts, how tall it is, and how far up what's out there starts. The lamp over it, and everything else she has to see, is lower than the bar that says how the nests are doing. The window in each of its doors: how far from where they meet, how far down, and its size. Over the middle there's a board that says which floor it's at. */
const DOOR = { top: 36, tall: 48, up: 4 }, PANE = { x: 8, y: 8, wide: 10, tall: 20 }, BOARD = { x: 160, y: 34 }, LAMP = 29;
/** A light under the number for each floor whose nest is left, from the bottom floor up: how far down they are, how wide and tall, and how far apart. */
const LEFT = { y: 41, wide: 4, tall: 3, apart: 6 };
/** How long the doors take to slide, in seconds, and how far apart the floors go by. */
const SLIDES = 0.28, STOREY = 120;
/** How long before the doors open a nest looks in at the windows, and how long it takes to. */
const PEEKS = { from: 1.5, rises: 0.4 };
/** The light an open door throws on the floor, which is as wide as the door is: how far it goes, and how strong it is, with her in it too. */
const SPILL = { down: 74, dim: 0.1, bright: 0.2 };
/** How long everybody in the doorway's lit up for when something goes through them. */
const LIT = 0.12;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm, hour }) => {
	const sheet = (here: Doing, frame: string) => sprites.still('things', here.part.draws, frame).image;
	/** What's out there. Outdoors it goes by the hour. */
	const scene = (here: Doing) => { const { has } = here.part.stops[here.now.to]!, late = `${has}-${hour()}`; return sheet(here, late in sprites.art.things[here.part.draws]!.frames ? late : has); };
	const opens = ({ part, now }: Doing, i: number) => { const stop = part.stops[now.to]!; return stop.door === i || !!stop.also; };
	/** How far open that door is, from 0 to 1. */
	const wide = (here: Doing, i: number, over: boolean): number => {
		const { now } = here;
		return !now.open || !opens(here, i) ? 0 : Math.max(0, Math.min(1, (now.of - now.left) / SLIDES, over && now.to === here.part.stops.length - 1 ? 1 : now.left / SLIDES));
	};
	/** Whether there's a nest waiting behind that door, where it's going. */
	const behind = ({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing, i: number): boolean => { const id = now.nests?.[now.to]; return !now.open && part.stops[now.to]!.door === i && !now.on.includes(id ?? 0) && fight.growth.some((e) => e.id === id && e.health > 0); };
	const leaves = (here: Doing, x: number, far: number) => inside(x, () => { g.drawImage(sheet(here, 'leaf'), x - HALF - far, DOOR.top); g.drawImage(sheet(here, 'leaf-right'), x + far, DOOR.top); });
	const inside = (x: number, paint: () => void) => { g.save(); g.beginPath(); g.rect(x - HALF, DOOR.top, HALF * 2, DOOR.tall); g.clip(); paint(); g.restore(); };
	return {
		looks: (_, { now }, e) => (e.nest && e.under && now.nests?.includes(e.id) ? { look: 'plain', as: 'gone' } : !calm && now.went && now.went.ago < LIT && now.packed.some(([id, , door]) => id === e.id && door === now.went!.door) ? 'white' : null),
		bare: (_, { now }, e) => !!e.under && !!now.nests?.includes(e.id),
		past(s, here) {
			const { part, now } = here, shaft = sheet(here, 'shaft'), over = rests(s.fight), from = (floorOf(here) * STOREY) % shaft.height - shaft.height;
			part.doors.forEach((x, i) => inside(x, () => {
				if (wide(here, i, over) > 0) return g.drawImage(scene(here), part.doors[0]! - HALF, DOOR.top - DOOR.up);
				for (let y = from; y < DOOR.tall; y += shaft.height) g.drawImage(shaft, x - HALF, Math.round(DOOR.top + y));
				if (!behind(s, here, i) || now.left > PEEKS.from) return;
				const down = Math.round(PANE.tall * (1 - Math.min(1, (PEEKS.from - now.left) / PEEKS.rises)));
				for (const side of [x - PANE.x - PANE.wide, x + PANE.x]) g.drawImage(sheet(here, 'peek'), side, DOOR.top + PANE.y + down);
			}));
			// The shaft goes by past both ends, with a ladder up the side she can get out at.
			for (let y = from - shaft.height; y < 300; y += shaft.height) for (const [what, x] of [['ladder', -shaft.width], ['shaft', -shaft.width * 2], ['shaft', s.fight.width], ['shaft', s.fight.width + shaft.width]] as const) g.drawImage(sheet(here, what), x, Math.round(y));
		},
		wall(s, here) {
			const { part, now } = here, over = rests(s.fight);
			part.doors.forEach((x, i) => {
				const far = Math.round(wide(here, i, over) * HALF), lit = !over && opens(here, i) && (now.open || calm || now.left > 1.2 || Math.floor(now.left * 6) % 2 === 0);
				leaves(here, x, far);
				block(g, palette.k!, x - 7, LAMP - 5, 14, 10);
				arrow(x, LAMP - 2, 5, now.up, palette[lit ? 'a' : 'A']!);
			});
			g.save();
			g.translate(BOARD.x + 5, BOARD.y - 5);
			g.scale(2, 2);
			letter(g, String(Math.round(floorOf(here))), 0, 0, palette.a!);
			g.restore();
			if (!now.open) arrow(BOARD.x - 11, BOARD.y - 2, 4, now.up, palette.a!);
			const left = BOARD.x - ((part.stops.length * LEFT.apart - LEFT.apart + LEFT.wide) >> 1);
			part.stops.forEach((_, i) => { const id = now.nests?.[i], there = now.nests ? s.fight.growth.some((e) => e.id === id && e.health > 0) : true; block(g, palette[there ? 'P' : 'q']!, left + i * LEFT.apart, LEFT.y, LEFT.wide, LEFT.tall); });
		},
		/** The doors slide across in front of a nest that's in the doorway, and behind everybody that's got on. */
		stands(s, here) { return here.part.doors.flatMap((x, i): [number, () => void][] => { const far = wide(here, i, rests(s.fight)); return far > 0 && far < 1 ? [[s.fight.top + 4, () => leaves(here, x, Math.round(far * HALF))]] : []; }); },
		/** One that's about to get on shakes, more and more. */
		shakes: (_, { now }, e) => (now.boards?.id === e.id && now.boards.ago < BOARDS.shakes ? Math.sin(now.boards.ago * 60) * (0.8 + now.boards.ago * 1.4) : 0),
		laid(s, here) {
			if (rests(s.fight)) return;
			// Where a nest's about to be is marked until it's there.
			const to = lands(s, here);
			if (to) { const on = Math.min(1, to.ago / BOARDS.shakes), blinks = calm || Math.floor(to.ago * 8) % 2 === 0; g.globalAlpha = 0.25 + 0.3 * on; oval(g, palette.k!, to.x, to.y, 17 * (0.5 + on / 2), 6 * (0.5 + on / 2)); g.globalAlpha = 1; if (blinks) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { block(g, palette.P!, to.x + dx * 20 - (dx > 0 ? 5 : 0), to.y + dy * 9, 5, 2); block(g, palette.P!, to.x + dx * 20 - (dx > 0 ? 2 : 0), to.y + dy * 9 - (dy > 0 ? 3 : 0), 2, 5); } }
			here.part.doors.forEach((x, i) => {
				const open = wide(here, i, false);
				if (!open) return;
				g.fillStyle = palette.a!;
				for (let k = 0; k < 3; k++) { g.globalAlpha = open * (fronts(s, here.part, i) ? SPILL.bright : SPILL.dim) * (1 - k / 3); g.fillRect(x - HALF, s.fight.top + k * SPILL.down / 3, HALF * 2, Math.ceil(SPILL.down / 3)); }
				g.globalAlpha = 1;
			});
		},
		lights(s, here) {
			const all: [number, number, number][] = [[BOARD.x, BOARD.y, 34], [-14, 112, 40]];
			here.part.doors.forEach((x, i) => { if (opens(here, i)) all.push(wide(here, i, rests(s.fight)) > 0 ? [x, 74, 78] : [x, LAMP, 30]); if (behind(s, here, i)) all.push([x, DOOR.top + PANE.y + 10, 30]); });
			return all;
		},
		glow(s, here) {
			if (rests(s.fight)) return;
			const { part, now } = here;
			g.globalCompositeOperation = 'lighter';
			part.doors.forEach((x, i) => {
				if (opens(here, i)) { g.globalAlpha = 0.3; g.drawImage(glow(palette.a!, 18), x - 18, LAMP - 18); }
				// The one with a nest at it is lit up from behind, a little at first and more the nearer it gets.
				if (behind(s, here, i)) { g.globalAlpha = 0.25 + 0.45 * (1 - Math.min(1, now.left / now.of)); for (const side of [-1, 1]) g.drawImage(glow(palette.P!, 16), x + side * (PANE.x + PANE.wide / 2) - 16, DOOR.top + PANE.y + PANE.tall / 2 - 16); }
				// What goes through them goes all the way out the back.
				if (now.went?.door !== i) return;
				const far = now.went.ago / WENT, from = s.fight.top + 30;
				g.globalAlpha = 1 - far;
				for (const [at, w] of [[-13, 1], [0, 3], [13, 1]] as const) block(g, palette.y!, x + at - (w >> 1), DOOR.top + 14 + (calm ? 0 : far * 6), w, from - DOOR.top - 14);
			});
			g.globalAlpha = 1;
			g.globalCompositeOperation = 'source-over';
		}
	};
	function arrow(x: number, y: number, tall: number, up: boolean, color: string): void { for (let k = 0; k < tall; k++) { const w = 1 + (up ? k : tall - 1 - k) * 2; block(g, color, x - (w - 1) / 2, y + k, w, 1); } }
};
