import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { version } from '../scripts/version.ts';

let root: string;
const write = (file: string, text: string) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text); };
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'version-'));
	for (const file of ['src/play/main.ts', 'src/bots/bot.ts', 'content/shifts.json', 'content/lines/blue/line.json', 'content/lines/blue/timetable.json', 'art/people/worker.txt', 'play/index.html', 'public/licenses/font.txt', 'docs/PLAN.md', 'package-lock.json', 'vite.config.ts']) write(file, 'as it was');
});
afterEach(() => rmSync(root, { recursive: true }));

test('the same game has the same version, wherever it\'s built', () => {
	const now = version(root), other = `${root}-copy`;
	expect(now).toMatch(/^\w{10}$/);
	cpSync(root, other, { recursive: true });
	expect(version(other)).toBe(now);
	rmSync(other, { recursive: true });
});
test('new timetables, docs, bots and a new front page aren\'t a new version', () => {
	const now = version(root);
	for (const file of ['content/lines/blue/timetable.json', 'content/lines/orange/timetable.json', 'docs/PLAN.md', 'src/bots/bot.ts', 'src/front/main.ts', 'art/front/storage.txt', 'index.html', 'dist/play/index.html']) write(file, 'changed');
	expect(version(root)).toBe(now);
});
test('anything the game is made of is', () => {
	const seen = [version(root)];
	for (const file of ['src/play/main.ts', 'content/shifts.json', 'content/lines/blue/line.json', 'content/weapons/new.json', 'art/people/worker.txt', 'play/index.html', 'public/licenses/font.txt', 'package-lock.json', 'vite.config.ts']) { write(file, 'changed'); seen.push(version(root)); }
	rmSync(join(root, 'content/weapons/new.json'));
	seen.push(version(root));
	// A file's name is its id.
	renameSync(join(root, 'art/people/worker.txt'), join(root, 'art/people/driver.txt'));
	seen.push(version(root));
	expect(new Set(seen).size).toBe(seen.length);
});

describe('a page whose files have gone', () => {
	/** Runs what's written into the game's page, with only as much of a browser as it needs. */
	const page = (kept: Record<string, unknown>) => {
		let missed = (_: unknown) => {}, loads = 0;
		new Function('addEventListener', 'sessionStorage', 'setTimeout', 'location', /<script>([^]+?)<\/script>/.exec(readFileSync('play/index.html', 'utf8'))![1]!)((_: string, f: typeof missed) => { missed = f; }, kept, (f: () => void) => f(), { reload: () => { loads++; } });
		return (tagName: string, rel = '') => { missed({ target: { tagName, rel } }); return loads; };
	};
	test('it tries once more, and only once', () => {
		const kept = {};
		expect(page(kept)('SCRIPT')).toBe(1);
		expect(page(kept)('SCRIPT')).toBe(0);
		expect(page({})('LINK', 'stylesheet')).toBe(1);
	});
	test('it doesn\'t mind about an icon', () => expect(page({})('LINK', 'icon')).toBe(0));
	test('it stays as it is when nothing can be kept', () => expect(page(new Proxy({}, { get() { throw new Error('blocked'); } }))('SCRIPT')).toBe(0));
});
