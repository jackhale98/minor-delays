import { type Doing, feeding, front, railAt, ready, TRAIN } from '../../rules/parts/sends.ts';
import { rests } from '../../rules/parts.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A track she can walk over, a button that sends a train down it, and the lights along the edge that say how long it is till the next.

/** How far apart the lights along the edge are, how fast they run toward the button, and how many are dark for each that's lit. */
const LIGHTS = { each: 14, down: 5, runs: 9, of: 4 };
/** How far up the track from its edge the wheels are. How much of the front of the train shows while it waits, and how far short of her that stops. */
const WHEELS = 5, NOSE = 34, SHORT = 16;
/** How long the button stays down after it's been stood on. */
const STAYS = 0.25;

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	const image = (thing: string, frame: string) => sprites.still('things', thing, frame).image;
	const says = ({ now }: Doing, off: boolean): 'go' | 'stop' | 'wait' | 'off' => (off ? 'off' : now.left !== null ? 'stop' : now.cools > 0 ? 'wait' : 'go');
	return {
		wall({ fight }, here) {
			const { signal } = here.part;
			if (!signal) return;
			const pic = image(signal.thing, says(here, rests(fight)));
			g.drawImage(pic, Math.round(signal.x - pic.width / 2), signal.row - pic.height);
		},
		floor({ fight }, here) {
			const { part, now } = here, { button: b } = part, off = rests(fight), what = says(here, off), y = fight.top + part.deep + LIGHTS.down, { time } = fight;
			// Lit from the ends in as it gets ready, running to the button once it is, and all of them flashing when there's one coming.
			const full = 1 - Math.max(0, now.cools) / part.cools, half = Math.max(b.x, fight.width - b.x);
			for (let i = 0, x = LIGHTS.each / 2; x < fight.width; x += LIGHTS.each, i++) {
				const far = Math.abs(x - b.x), nth = Math.floor(far / LIGHTS.each);
				const lit = what === 'stop' ? now.held || calm || Math.floor(time * 8) % 2 === 0 : what === 'wait' ? far > half * (1 - full) : what === 'go' && (calm || (nth + Math.floor(time * LIGHTS.runs)) % LIGHTS.of === 0);
				block(g, palette.k!, x - 3, y - 1, 6, 4);
				block(g, lit ? what === 'stop' ? palette.o! : what === 'go' ? palette.w! : palette.a! : palette.A!, x - 2, y, 4, 2);
			}
			const down = now.left !== null || now.cools > part.cools - STAYS || !now.armed, pic = image(part.pad, off ? 'off' : down ? 'down' : what === 'go' ? (!calm && Math.floor(time * 3) % 2 ? 'ready' : 'ready-dim') : 'up');
			g.drawImage(pic, Math.round(b.x - pic.width / 2), Math.round(b.y - pic.height / 2));
		},
		stands(s, here) {
			const { part, now } = here, { fight } = s, foot = fight.top + part.deep - WHEELS;
			// It's still there between her getting off the track and it setting off, and it sets off from where it was.
			const nose = Math.max(front(s, here), now.held ? Math.min(NOSE, fight.player.x - SHORT) : now.waited ? NOSE : 0);
			if (nose <= 0) return [];
			const pic = image(part.train, 'whole');
			return [[foot, () => g.drawImage(pic, Math.round(nose - TRAIN.long), foot - pic.height)]];
		},
		glow({ fight }, here) {
			const { part, now } = here, y = railAt(fight, part);
			// Sparks off the rail wherever one of them has hold of it, and more of them the more it's had.
			if (!calm) for (const { x, had } of feeding({ fight }, here)) for (let i = 0; i < 2 + Math.floor(had / part.feeds.takes * 5); i++) { const at = (fight.time * 2.3 + i * 0.37 + x) % 1; block(g, palette[i % 2 ? 'w' : 'y']!, x + Math.sin(i * 2.4 + x) * 9, y - 12 - at * 10, 1, 1); }
			// Its headlight, from the end it comes from, when it's nearly there.
			if (now.left !== null && now.left > 0 && now.left < 0.7 && !now.held) { g.save(); g.globalAlpha = 0.16; for (let i = 0; i < 4; i++) block(g, palette.w!, 0, fight.top - 12 + i * 5, (1 - now.left / 0.7) * fight.width * (0.5 + i * 0.12), 8); g.restore(); }
		},
		lights(s, here) {
			const { part, now } = here, { button: b, signal } = part, out: [number, number, number][] = [[b.x, b.y, ready(here) ? 46 : 26]];
			if (signal) out.push([signal.x, signal.row - 20, 26]);
			for (const { x } of feeding(s, here)) out.push([x, railAt(s.fight, part) - 8, 24]);
			if (now.waited && now.left! > 0) out.push([NOSE + 10, s.fight.top + part.deep - 24, 60]);
			else if (now.left !== null && now.left <= 0) { const x = front(s, here); for (let i = 0; i < 5; i++) out.push([x + 20 - i * 120, s.fight.top + 6, 80]); }
			return out;
		}
	};
};
