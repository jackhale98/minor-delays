import { readdirSync, readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { byLine } from './scripts/by-line.ts';
import { front } from './scripts/front.ts';
import { logos } from './scripts/logo.ts';
import { version } from './scripts/version.ts';
import { hash } from './src/rules/random.ts';

/** A name for the rules as they are now, for shift reports. Comments and spacing don't change it. */
const folder = new URL('./src/rules/', import.meta.url);
const rules = (readdirSync(folder, { recursive: true }) as string[]).filter((file) => file.endsWith('.ts')).sort().map((file) => readFileSync(new URL(file, folder), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').replace(/\s+/g, '')).join('\n');

/** Says in the game's page which version it is, so one that's open can tell when there's a newer one. The front page doesn't need to know. */
const stamp: Plugin = {
	name: 'version', apply: 'build',
	transformIndexHtml(page, { path }) {
		if (path !== '/play/index.html') return;
		const dev = '<meta name="version" content="dev">';
		if (!page.includes(dev)) throw new Error('The page has nowhere to put its version');
		return page.replace(dev, dev.replace('dev', version(import.meta.dirname)));
	}
};

export default defineConfig({
	plugins: [svelte(), stamp, byLine(), front, logos],
	// The site isn't at the top of its address, so everything is found from where the page is.
	base: './',
	define: { __RULES__: JSON.stringify(hash(rules).toString(36)) },
	build: { rollupOptions: { input: { front: 'index.html', play: 'play/index.html' } } }
});
