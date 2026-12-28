import { readdirSync, readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { hash } from './src/rules/random.ts';

/** A name for the rules as they are now, for shift reports. Comments and spacing don't change it. */
const folder = new URL('./src/rules/', import.meta.url);
const rules = readdirSync(folder).sort().map((file) => readFileSync(new URL(file, folder), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').replace(/\s+/g, '')).join('\n');

export default defineConfig({
	plugins: [svelte()],
	// The site isn't at the top of its address, so everything is found from where the page is.
	base: './',
	define: { __RULES__: JSON.stringify(hash(rules).toString(36)) },
	build: { rollupOptions: { input: { play: 'play/index.html' } } }
});
