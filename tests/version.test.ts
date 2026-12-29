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
	/** Runs what's written into the game's page, with only as much of a browser as it needs, and says what it does when a file's missing. */
	const page = (kept: Record<string, unknown>, playing = 0) => {
		let missed = (_: unknown) => {};
		const did = { waits: [] as number[], says: [] as string[], loads: 0, press: () => {} };
		const element = () => ({ style: {}, set textContent(t: string) { did.says.push(t); }, set onclick(f: () => void) { did.press = f; }, append() {}, appendChild: (e: unknown) => e });
		new Function('addEventListener', 'sessionStorage', 'setTimeout', 'location', 'window', 'document', /<script>([^]+?)<\/script>/.exec(readFileSync('play/index.html', 'utf8'))![1]!)(
			(_: string, f: typeof missed) => { missed = f; }, kept, (f: () => void, wait: number) => { did.waits.push(wait); f(); }, { href: 'https://here/play/?test', reload: () => { did.loads++; } }, {}, { body: element(), createElement: element, getElementById: () => ({ childElementCount: playing }) });
		return (...files: [string, string?, string?][]) => { for (const [tagName, rel = '', from = 'https://here/assets/a'] of files) missed({ target: tagName === 'SCRIPT' ? { tagName, src: from } : { tagName, rel, href: from } }); return did; };
	};
	const blocked = () => new Proxy({}, { get() { throw new Error('blocked'); } });
	test('it tries again for most of a minute, waiting longer each time, and then leaves it to her', () => {
		const kept = {}, all = Array.from({ length: 7 }, () => page(kept)(['SCRIPT']));
		expect(all.map((d) => d.loads)).toEqual([1, 1, 1, 1, 1, 0, 0]);
		const waits = all.flatMap((d) => d.waits), total = waits.reduce((a, b) => a + b);
		expect(waits).toEqual([...waits].sort((a, b) => a - b));
		expect(total).toBeGreaterThan(40e3);
		// The first time it's quick, and there's nothing to read.
		expect(all.map((d) => d.says.length)).toEqual([0, 2, 2, 2, 2, 2, 2]);
		all.at(-1)!.press();
		expect(all.at(-1)!.loads).toBe(1);
	});
	test('two files missing at once is still one try', () => expect(page({})(['LINK', 'stylesheet'], ['SCRIPT']).loads).toBe(1));
	test('a game that\'s running is left alone, whatever the browser says', () => {
		for (const file of [['LINK', 'modulepreload'], ['SCRIPT']] as [string, string?][]) expect(page({ again: 3 }, 1)(file), file[0]).toMatchObject({ loads: 0, waits: [], says: [] });
		expect(page({})(['LINK', 'modulepreload'])).toMatchObject({ loads: 0, says: [] });
	});
	test('a script that isn\'t ours can be blocked, before the game\'s up or after', () => {
		// Cloudflare adds one that counts visits, and a phone that blocks trackers stops it. That covered the whole game once.
		for (const kept of [{}, { again: 3 }]) for (const playing of [0, 1]) for (const from of ['https://static.cloudflareinsights.com/beacon.min.js/x', 'https://here/cdn-cgi/x.js']) expect(page(kept, playing)(['SCRIPT', '', from])).toMatchObject({ loads: 0, waits: [], says: [] });
	});
	test('it doesn\'t mind about an icon', () => expect(page({})(['LINK', 'icon'])).toMatchObject({ loads: 0, says: [] }));
	test('it leaves it to her when nothing can be kept', () => expect(page(blocked())(['SCRIPT'])).toMatchObject({ loads: 0, says: { length: 2 } }));
});
