import { type Doing, soft, stuck } from '../../rules/parts/sinks.ts';
import { rests } from '../../rules/parts.ts';
import type { Fight } from '../../rules/state.ts';
import { block, oval, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A floor she can soften: how it goes from the heater outward and sets again, how far down in it everybody is, and how the heater's doing.

/** How fast it goes soft, out from the heater, and how long before it's hard it starts to set. */
const SPREADS = 420, SETS = 2.5;
/** How much of them is down in it: growth that's stuck, a nest, and how long either takes to get there. */
const DOWN = { stuck: 0.52, nest: 0.5, takes: 0.4 };
/** It bubbles: how far apart those are, how big they get, and how long each takes to swell and go. */
const BUBBLES = { across: 53, down: 21, big: 4, takes: 2.6, pops: 0.86 };
/** How far the heater's own light goes over it, in rings one inside the other. */
const WARM = [120, 84, 50];
/** What comes up off it: how far apart, how high it goes and how long it takes. */
const HAZE = { apart: 34, up: 16, takes: 1.8 };

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art;
	/** How long it's been soft, and how much of that shows: all of it, until it starts to set. */
	const since = ({ part, now }: Doing) => part.heats - now.soft, shows = ({ now }: Doing) => (now.soft <= 0 ? 0 : Math.min(1, now.soft / SETS));
	/** Only what's asphalt, and only as far as it's got. */
	const inside = ({ top, bottom, width }: Fight, here: Doing, paint: () => void) => {
		const { heater, firm } = here.part, out = calm ? 9999 : since(here) * SPREADS;
		g.save();
		g.beginPath();
		g.rect(0, top, width, bottom - top + 3);
		for (const [l, t, r, b] of firm) g.rect(l, t, r - l, b - t);
		g.clip('evenodd');
		g.beginPath();
		g.ellipse(heater.x, heater.y, out, out * 0.6, 0, 0, Math.PI * 2);
		g.clip();
		paint();
		g.restore();
	};
	return {
		sunk(s, here, who) {
			const { now, part } = here;
			if (!('kind' in who)) return now.held ? 1 : now.boots * 0.8;
			const up = now.in.find((o) => o.id === who.id);
			if (up) return DOWN.stuck * Math.min(1, now.soft > 0 ? 1 : up.left / DOWN.takes);
			const on = now.on.find((o) => o.id === who.id);
			if (on) return DOWN.stuck * 0.7 * on.for / part.sinks;
			return stuck(s, here, who) ? DOWN.nest * Math.min(1, since(here) / DOWN.takes, now.soft / DOWN.takes) : 0;
		},
		laid({ fight }, here) {
			const { part } = here, on = rests(fight) ? 0 : shows(here);
			// What's firm stands out from the rest before she needs it, however dark it is.
			for (const [l, t, r, b] of part.firm) {
				g.globalAlpha = rests(fight) ? 0 : 0.3;
				block(g, palette.w!, l + 3, t + 3, r - l - 6, b - t - 6);
				g.globalAlpha = rests(fight) ? 0 : 0.6 + 0.4 * on;
				g.strokeStyle = palette.y!;
				g.lineWidth = 2;
				g.strokeRect(l + 2, t + 2, r - l - 4, b - t - 4);
			}
			g.globalAlpha = 1;
			if (!on) return;
			inside(fight, here, () => {
				g.globalAlpha = 0.86 * on;
				block(g, palette.k!, 0, fight.top, fight.width, fight.bottom - fight.top + 3);
				g.globalAlpha = 0.16 * on;
				for (const wide of WARM) oval(g, palette.O!, part.heater.x, part.heater.y, wide, wide * 0.5);
				g.globalAlpha = on;
				for (let y = fight.top + 10, row = 0; y < fight.bottom; y += BUBBLES.down, row++) for (let x = 9 + (row * 17) % BUBBLES.across, n = 0; x < fight.width; x += BUBBLES.across, n++) {
					const far = (row * 7 + n * 11) % 13 / 13, up = calm ? 0.3 + far * 0.4 : (fight.time / BUBBLES.takes + far) % 1, at = { x: x + (n * 5) % 9, y: y + (n * 7) % 6 }, big = Math.round(1 + up * (BUBBLES.big - 1));
					// Then it goes, and leaves a ring.
					if (up > BUBBLES.pops) { ring(g, palette.q!, at.x, at.y, big + 2, (big + 2) * 0.6); continue; }
					oval(g, palette.K!, at.x, at.y, big + 1, big * 0.8);
					ring(g, palette.q!, at.x, at.y, big + 1, big * 0.8);
					block(g, palette.M!, at.x - big / 2, at.y - big * 0.5, Math.max(1, big / 2), 1);
				}
			});
			if (!calm && since(here) * SPREADS < fight.width) { const out = since(here) * SPREADS; g.save(); g.beginPath(); g.rect(0, fight.top, fight.width, fight.bottom - fight.top + 3); g.clip(); for (const wide of [0, 1, 2]) ring(g, palette[wide ? 'o' : 'y']!, part.heater.x, part.heater.y, out - wide, (out - wide) * 0.6); g.restore(); }
		},
		stands({ fight }, here) {
			const { now } = here;
			return fight.things.filter((t) => t.kind === 'road-heater').map((t): [number, () => void] => [t.y + 0.1, () => {
				if (rests(fight) || (now.soft <= 0 && now.cools <= 0)) return;
				const { image, x, y } = sprites.still('things', t.kind, now.soft > 0 ? (calm || Math.floor(fight.time * 8) % 2 ? 'hot' : 'hot2') : 'cooling', false, now.soft > 0 ? 'plain' : 'dim');
				g.drawImage(image, Math.round(t.x) + x, Math.round(t.y) + y);
			}]);
		},
		glow({ fight }, here) {
			const on = shows(here);
			if (!on || calm || rests(fight)) return;
			for (let x = 12, i = 0; x < fight.width; x += HAZE.apart, i++) {
				const up = (fight.time / HAZE.takes + i * 0.37) % 1, at = { x: x + Math.sin(up * 6 + i) * 3, y: fight.top + 14 + (i * 47) % (fight.bottom - fight.top - 18) };
				if (!soft(here, at) || Math.hypot(at.x - here.part.heater.x, (at.y - here.part.heater.y) / 0.6) > since(here) * SPREADS) continue;
				g.globalAlpha = on * 0.5 * (1 - up);
				block(g, palette.M!, at.x, at.y - up * HAZE.up, 1, 3);
				g.globalAlpha = 1;
			}
		},
		lights: ({ fight }, here) => [[here.part.heater.x, here.part.heater.y - 10, here.now.soft > 0 && !rests(fight) ? 90 : 46]]
	};
};
