import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { readPalette, readSheet } from '../src/art/grids.ts';
import { picture, png } from './front.ts';

// art/logo.txt is the only drawing of the logo. The name and every icon come from it.

/** How wide each icon is, the drawing it's made from, how many pixels each of the drawing's takes up, and how many come off each edge so that's a whole number. */
const ICONS = [[16, 'tab', 1, 0], [32, 'icon', 1, 0], [180, 'icon', 6, 1], [192, 'icon', 6, 0], [512, 'icon', 16, 0]] as const;
const FILE = 'art/logo.txt', MANIFEST = 'play/manifest.webmanifest';

export function logo(root: string) {
	const text = (file: string) => readFileSync(join(root, file), 'utf8'), { frames } = readSheet(text(FILE)), palette = readPalette(text('art/palette.txt'));
	const icons = Object.fromEntries(ICONS.map(([wide, from, times, off]) => {
		const rows = frames[from]!.rows.slice(off, off ? -off : undefined).flatMap((row) => Array<string>(times).fill([...row.slice(off, off ? -off : undefined)].map((c) => c.repeat(times)).join('')));
		return [`icon-${wide}.png`, picture({ rows }, palette)];
	}));
	const colors = [...new Set([frames.icon!, frames.tab!].flatMap((f) => [...f.rows.join('')]))].sort().map((c) => palette[c]);
	/** Phones and browsers keep an icon for as long as its address stays the same, so the address has the drawing in it. */
	const mark = createHash('sha256').update(JSON.stringify([ICONS, frames.icon!.rows, frames.tab!.rows, colors])).digest('hex').slice(0, 8);
	return { name: png(frames.name!, palette), icons, marked: (page: string) => page.replace(/(icon-\d+\.png)"/g, `$1?${mark}"`), manifest: text(MANIFEST) };
}

const ROOT = join(import.meta.dirname, '..');
/** Puts the logo into the pages, and its icons next to the game. In index.html, `art/logo.txt` is the name. The app's manifest keeps its address, because that's where a phone looks for a new icon. */
export const logos: Plugin = {
	name: 'logo',
	configureServer: ({ middlewares }) => void middlewares.use((ask, reply, next) => {
		const name = /^\/play\/(icon-\d+\.png)(\?|$)/.exec(ask.url ?? '')?.[1], icon = name && logo(ROOT).icons[name];
		if (!icon) return next();
		reply.setHeader('content-type', 'image/png');
		reply.end(icon);
	}),
	generateBundle() {
		const { icons, marked, manifest } = logo(ROOT);
		for (const [name, source] of Object.entries(icons)) this.emitFile({ type: 'asset', fileName: `play/${name}`, source });
		this.emitFile({ type: 'asset', fileName: MANIFEST, source: marked(manifest) });
	},
	transformIndexHtml: { order: 'pre', handler: (page) => { const { name, marked } = logo(ROOT); return marked(page).replace(`"${FILE}"`, `"${name}"`); } }
};
