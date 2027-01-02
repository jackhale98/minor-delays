import { COMES, comesIn, type Doing, heading, SURE, where } from '../../rules/parts/coasts.ts';
import type { Draw } from '../parts.ts';

export const draw: Draw<Doing> = ({ g, art: { palette } }) => ({
	floor(s, { part, now: { car: now } }) {
		const left = now?.left ?? 0;
		if (!now || left < 0 || left > part.warns - COMES) return;
		// Where its headlights shine is where it's going.
		const edge = (k: number) => { for (let d = part.long; d < s.fight.width + 40; d += 8) { const at = where(s, part, now.way, d), a = heading(s, part, now.way, d); g.lineTo(at.x - Math.sin(a) * k, at.y + Math.cos(a) * k); } };
		const sure = left < SURE, side = (k: number) => { g.beginPath(); edge(k); g.strokeStyle = sure ? '#ffffff' : palette.y!; g.setLineDash(sure ? [] : [4, 4]); g.stroke(); g.setLineDash([]); };
		for (let d = part.long; d < s.fight.width; d += 3) { const at = where(s, part, now.way, d); g.globalAlpha = Math.max(0.1, 0.4 - d / 1400); g.fillStyle = palette.w!; g.fillRect(Math.round(at.x), Math.round(at.y - part.wide / 2), 3, part.wide); }
		g.globalAlpha = 1;
		side(-part.wide / 2);
		side(part.wide / 2);
	},
	stands(s, { part, now: { car: now } }) {
		if (!now) return [];
		const { left } = now;
		const gone = left > 0 ? comesIn(part, left) : now.gone, at = where(s, part, now.way, gone), a = heading(s, part, now.way, gone);
		return [[at.y + part.wide / 2, () => {
			g.save(); g.translate(Math.round(at.x), Math.round(at.y)); g.rotate(a);
			g.fillStyle = '#10181c'; g.fillRect(-11, -part.wide / 2 - 1, part.long + 12, part.wide + 2);
			g.fillStyle = palette.N!; g.fillRect(-10, -part.wide / 2, part.long + 10, part.wide);
			g.fillStyle = palette.K ?? '#10181c'; g.fillRect(2, -part.wide / 2 + 4, 26, part.wide - 8);
			g.fillStyle = '#fff6d6'; g.fillRect(part.long - 4, -part.wide / 2 + 2, 4, 6); g.fillRect(part.long - 4, part.wide / 2 - 8, 4, 6);
			g.restore();
		}]];
	},
	lights(s, { part, now: { car: now } }) { if (!now || now.left > part.warns - COMES) return []; const { left } = now, gone = left > 0 ? 0 : now.gone; return Array.from({ length: 6 }, (_, i): [number, number, number] => { const at = where(s, part, now.way, gone + part.long + 20 + i * 70); return [at.x, at.y, 34]; }); }
});
