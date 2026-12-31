import { ARM, type Doing, FALLS, chosen, lightOf, under } from '../../rules/parts/glazes.ts';
import { rests } from '../../rules/parts.ts';
import { block, line, oval, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// ROUGH. Plain shapes, to play it with.

export const draw: Draw<Doing> = ({ g, art: { palette } }) => {
	const box = (color: string, x: number, y: number, w: number, h: number, alpha = 1) => { g.globalAlpha = alpha; block(g, color, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1; };
	const frame = (color: string, x: number, y: number, w: number, h: number) => { for (const [a, b, c, d] of [[x - w / 2, y - h / 2, w, 1], [x - w / 2, y + h / 2 - 1, w, 1], [x - w / 2, y - h / 2, 1, h], [x + w / 2 - 1, y - h / 2, 1, h]] as const) block(g, color, a, b, c, d); };
	/** The boards that are left at a window. */
	return {
		wall({ fight }, { part, now }) {
			const { top, width } = fight;
			block(g, '#a87a2b', 0, -60, width, 60 + top);
			block(g, '#7a3d1c', 0, -60, width, 84);
			for (const [i, x] of part.bays.entries()) {
				const b = now.bays[i]!, e = fight.growth.find((e) => e.id === b.id), y = top - part.up - 16;
				frame(palette.k!, x, y, 66, 58);
				if (b.id !== null) {
					box(chosen({ fight }, { part, now }) === i ? '#ffffff' : palette.T!, x, y, 62, 54, chosen({ fight }, { part, now }) === i ? 0.5 : 0.25);
					const hurt = e ? 1 - e.health / e.full : 0;
					for (let k = 0; k < Math.ceil(hurt * 7); k++) { const a = k * 2.4; line(x, y, x + Math.cos(a) * 28, y + Math.sin(a) * 24, (px, py) => block(g, '#ffffff', px, py, 1, 1)); }
					for (let k = 0; k < b.left; k++) block(g, '#ffffff', x - 28 + k * 5, y - 24, 3, 3);
				}
			}
			for (const x of part.boards) { block(g, palette.k!, x - 21, top - 41, 42, 36); for (let k = 0; k < 3; k++) block(g, palette.B!, x - 20, top - 40 + k * 12, 40, 10); }
		},
		floor({ fight }, { part, now }) {
			if (rests(fight)) return;
			for (const [i] of part.bays.entries()) {
				if (now.bays[i]!.id === null) continue;
				const l = lightOf(fight, part, i), on = chosen({ fight }, { part, now }) === i, over = now.at === i && now.moves <= 0 && now.does !== 'down';
				if (part.which === 'over' && !over) continue;
				box(palette.y!, l.x, l.y, l.wide, l.deep, on ? 0.55 : over ? 0.42 : 0.2);
				frame(on ? '#ffffff' : palette.y!, l.x, l.y, l.wide, l.deep);
			}
			now.bays.forEach((b, i) => { if (b.falls !== null) { const r = under(fight, part, i); box(palette.k!, r.x, r.y, r.wide, r.deep, 0.35 + 0.4 * (1 - b.falls / FALLS)); frame('#ffffff', r.x, r.y, r.wide, r.deep); } });
			for (const d of now.drops) if (d.left > 0) {
				if (d.what === 'glass') { box(palette.k!, d.x, d.y, d.wide!, d.deep!, 0.25 + 0.5 * (1 - d.left / d.of)); frame(d.left < 0.25 ? '#ffffff' : palette.T!, d.x, d.y, d.wide!, d.deep!); }
				else { g.globalAlpha = 0.4; oval(g, palette.o!, d.x, d.y, ARM.reach * (1 - d.left / d.of), ARM.reach * 0.6 * (1 - d.left / d.of)); g.globalAlpha = 1; ring(g, d.left < 0.2 ? '#ffffff' : palette.a!, d.x, d.y, ARM.reach, ARM.reach * 0.6); }
			}
		},
		stands(s, { part, now }) {
			const { fight } = s, it = fight.growth.find((e) => e.id === now.id), p = fight.player, all: [number, () => void][] = [];
			if (it) all.push([now.does === 'down' ? it.y : fight.top, () => {
				const y = it.y - (now.does === 'down' ? 8 : 0), shake = now.drops.some((d) => d.left > 0 && d.what === 'glass') ? Math.round(Math.sin(fight.time * 50) * 2) : 0;
				oval(g, palette.k!, it.x + shake, y, 33, 25); oval(g, now.does === 'down' ? palette.p! : palette.E!, it.x + shake, y, 32, 24); oval(g, palette.p!, it.x + shake, y + 4, 16, 14);
				for (const dx of [-8, 8]) { oval(g, palette.w!, it.x + dx + shake, y + 2, 5, now.does === 'down' ? 1 : 4); block(g, palette.k!, it.x + dx + shake - 1 + Math.sign(p.x - it.x) * 2, y + 1, 3, now.does === 'down' ? 1 : 4); }
			}]);
			for (const d of now.drops) if (d.left < 0.14 && d.left > -0.25) all.push([d.y, () => { if (d.what === 'arm') line(it?.x ?? d.x, fight.top - part.up, d.x, d.y, (x, y) => block(g, palette.p!, x - 3, y, 7, 2)); else if (d.left > 0) box(palette.T!, d.x, d.y - d.left * 900, d.wide! - 6, 40, 0.9); else for (let k = 0; k < 14; k++) box('#ffffff', d.x + Math.cos(k * 2) * 30, d.y + Math.sin(k * 3) * 32, 3, 2); }]);
			if (now.board) all.push([p.y + 0.1, () => {
				const w = 34, [x, y] = now.up ? [p.x, p.y - 32 + (now.knocked < 0.12 ? 3 : 0)] : [p.x - p.face * 12, p.y - 10];
				if (now.up) { block(g, palette.k!, x - w / 2 - 1, y - 4, w + 2, 8); block(g, palette.B!, x - w / 2, y - 3, w, 6); for (let k = now.board; k < part.wears; k++) block(g, palette.k!, x - 10 + k * 9, y - 3, 2, 6); }
				else { block(g, palette.k!, x - 4, y - 13, 8, 26); block(g, palette.B!, x - 3, y - 12, 6, 24); for (let k = now.board; k < part.wears; k++) block(g, palette.k!, x - 3, y - 8 + k * 7, 6, 2); }
			}]);
			return all;
		},
		lights: (s, { part, now }) => part.bays.flatMap((_, i) => { const l = lightOf(s.fight, part, i); return now.bays[i]!.id !== null ? [[l.x, l.y, 50] as [number, number, number]] : []; })
	};
};
