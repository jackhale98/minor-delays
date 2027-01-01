import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { carry } from '../scripts/carry.ts';
import { version } from '../scripts/version.ts';

let root: string;
const write = (file: string, text: string) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text); };
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'version-'));
	for (const file of ['src/play/main.ts', 'src/bots/bot.ts', 'content/shifts.json', 'content/lines/blue/line.json', 'content/lines/blue/timetable.json', 'art/people/worker.txt', 'play/index.html', 'public/licenses/font.txt', 'docs/PLAN.md', 'package-lock.json', 'scripts/by-line.ts', 'vite.config.ts']) write(file, 'as it was');
});
afterEach(() => { rmSync(root, { recursive: true }); vi.restoreAllMocks(); });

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
	for (const file of ['src/play/main.ts', 'content/shifts.json', 'content/lines/blue/line.json', 'content/weapons/new.json', 'art/people/worker.txt', 'play/index.html', 'public/licenses/font.txt', 'package-lock.json', 'scripts/by-line.ts', 'vite.config.ts']) { write(file, 'changed'); seen.push(version(root)); }
	rmSync(join(root, 'content/weapons/new.json'));
	seen.push(version(root));
	// A file's name is its id.
	renameSync(join(root, 'art/people/worker.txt'), join(root, 'art/people/driver.txt'));
	seen.push(version(root));
	expect(new Set(seen).size).toBe(seen.length);
});

describe('a page whose files have gone', () => {
	/** Runs what's written into the game's page, with only as much of a browser as it needs, and says what it does when a file's missing. */
	const page = (kept: Record<string, unknown>, playing = 0, last = '') => {
		let missed = (_: unknown) => {};
		const did = { waits: [] as number[], says: [] as string[], loads: 0, press: () => {}, added: [] as string[], old: [] as unknown[], version: 'new' }, metas: Record<string, { content: string }> = { 'meta[name=last]': { content: last }, 'meta[name=version]': { get content() { return did.version; }, set content(v) { did.version = v; } } };
		const element = () => ({ style: {}, set textContent(t: string) { did.says.push(t); }, set onclick(f: () => void) { did.press = f; }, append() {}, appendChild: (e: unknown) => e });
		new Function('addEventListener', 'sessionStorage', 'setTimeout', 'location', 'window', 'document', /<script>([^]+?)<\/script>/.exec(readFileSync('play/index.html', 'utf8'))![1]!)(
			(_: string, f: typeof missed) => { missed = f; }, kept, (f: () => void, wait: number) => { did.waits.push(wait); f(); }, { href: 'https://here/play/?test', reload: () => { did.loads++; } }, {}, { body: element(), head: { append: (e: { src?: string; href?: string }) => { did.added.push((e.src ?? e.href)!); did.old.push(e); } }, querySelector: (what: string) => metas[what], createElement: element, getElementById: () => ({ childElementCount: playing }) });
		return (...files: [string, string?, string?][]) => { for (const [tagName, rel = '', from = 'https://here/assets/a'] of files) missed({ target: rel === 'old' ? Object.assign(did.old.at(-1)!, { tagName, src: from }) : tagName === 'SCRIPT' ? { tagName, src: from } : { tagName, rel, href: from } }); return did; };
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
	test('a server that hasn\'t got the new version yet still has the last one, so she plays that', () => {
		const last = 'old123 play-old.js play-old.css', both = ['../assets/play-old.css', '../assets/play-old.js'];
		// Whichever is missing first, each is added once, and nothing reloads.
		expect(page({}, 0, last)(['SCRIPT'], ['LINK', 'stylesheet'])).toMatchObject({ added: both, loads: 0, says: [], version: 'old123' });
		expect(page({}, 0, last)(['LINK', 'stylesheet'], ['SCRIPT'])).toMatchObject({ added: both, loads: 0, says: [], version: 'old123' });
		// With only the styles missing, it's still the new game that's running.
		expect(page({}, 0, last)(['LINK', 'stylesheet'])).toMatchObject({ added: both.slice(0, 1), loads: 0, version: 'new' });
		// If the last one's gone too, it tries again as it always has.
		expect(page({}, 0, last)(['SCRIPT'], ['LINK', 'stylesheet'], ['SCRIPT', 'old'])).toMatchObject({ added: both, loads: 1, waits: [1500] });
	});
	test('it doesn\'t mind about an icon', () => expect(page({})(['LINK', 'icon'])).toMatchObject({ loads: 0, says: [] }));
	test('it leaves it to her when nothing can be kept', () => expect(page(blocked())(['SCRIPT'])).toMatchObject({ loads: 0, says: { length: 2 } }));
});

describe('the versions before this one', () => {
	const PAGE = (name: string) => `<meta name="version" content="${name}"><meta name="last" content=""><script type="module" crossorigin src="../assets/play-${name}.js"></script><link rel="stylesheet" crossorigin href="../assets/play-${name}.css">`;
	/** A site as it's just been built, in a folder of its own. */
	const built = (name: string) => { for (const file of [`play-${name}.js`, `play-${name}.css`, 'font.woff2']) write(`${name}/assets/${file}`, `${file} from ${name}`); write(`${name}/play/index.html`, PAGE(name)); return join(root, name); };
	/** Answers from another of them, as the site that's up now would. */
	const from = (name: string, lost = /^$/) => (async (url: URL) => { const file = join(root, name, url.pathname); return existsSync(file) && !lost.test(url.pathname) ? new Response(readFileSync(file)) : new Response('', { status: 404 }); }) as unknown as typeof fetch;
	const LIVE = 'https://here/', releases = (name: string) => (JSON.parse(readFileSync(join(root, name, 'releases.json'), 'utf8')) as { version: string; files: string[] }[]), files = (name: string) => readdirSync(join(root, name, 'assets'));
	const last = (name: string) => /name="last" content="([^"]*)"/.exec(readFileSync(join(root, name, 'play/index.html'), 'utf8'))![1];
	test('three of them stay up beside it, and the page knows the last', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		// The very first has nothing to go by.
		expect(await carry(built('v1'), LIVE, from('nothing'))).toEqual([]);
		expect(last('v1')).toBe('');
		for (let i = 2; i <= 6; i++) await carry(built(`v${i}`), LIVE, from(`v${i - 1}`));
		expect(releases('v6').map((r) => r.version)).toEqual(['v6', 'v5', 'v4', 'v3']);
		expect(files('v6').filter((f) => f.endsWith('.js'))).toEqual(['play-v3.js', 'play-v4.js', 'play-v5.js', 'play-v6.js']);
		expect(readFileSync(join(root, 'v6/assets/play-v4.js'), 'utf8')).toBe('play-v4.js from v4');
		expect(last('v6')).toBe('v5 play-v5.js play-v5.css');
		// Each says only what's its own, or they'd pile up.
		for (const { version, files } of releases('v6')) expect(files).toEqual(['font.woff2', `play-${version}.css`, `play-${version}.js`]);
	});
	test('the same version built again isn\'t the one before it', async () => {
		await carry(built('v1'), null); await carry(built('v2'), LIVE, from('v1'));
		renameSync(join(root, 'v2'), join(root, 'live'));
		expect(await carry(built('v2'), LIVE, from('live'))).toEqual(['v1']);
	});
	test('it goes out by itself when the site can\'t be reached, a file\'s gone or an answer\'s odd', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		await carry(built('v1'), null);
		expect(await carry(built('v2'), LIVE, from('v1', /v1\.css$/))).toEqual([]);
		expect(files('v2')).toHaveLength(3);
		expect(await carry(built('v3'), LIVE, async () => { throw new Error('offline'); })).toEqual([]);
		write('v1/releases.json', JSON.stringify([{ version: 'v1', script: '../../server.js', styles: 'a.css', files: [] }]));
		expect(await carry(built('v4'), LIVE, from('v1'))).toEqual([]);
		for (const name of ['v2', 'v3', 'v4']) expect([last(name), releases(name).length]).toEqual(['', 1]);
	});
});
