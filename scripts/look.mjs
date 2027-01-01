// Saves pictures of rooms as the game draws them, without anyone playing.
//   npm run look -- car-beach                         one room
//   npm run look -- station lit-platform at=place-wimnl hour=dusk size=667x290
//   npm run look -- all hour=night growth=none        every room there is
// They go in pictures/. The same choices are on the test page's sheet, and in the address of any link to it: /play/?test&room=car-beach
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium } = await import('playwright').catch(async () => { const { createRequire } = await import('node:module'); try { return createRequire(import.meta.url)('playwright'); } catch { console.error('This needs Playwright, which isn\'t part of the project: npm install --no-save playwright'); process.exit(1); } });
const words = process.argv.slice(2), { size = '852x393', wait = '1.5', ...look } = Object.fromEntries(words.filter((w) => w.includes('=')).map((w) => w.split('='))), [width, height] = size.split('x').map(Number);
const vite = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await vite.listen();
const { fightContent } = await vite.ssrLoadModule('/src/content/index.ts'), named = words.filter((w) => !w.includes('=')), rooms = named.includes('all') ? Object.keys(fightContent.rooms) : named, at = `http://127.0.0.1:${vite.httpServer.address().port}`;
const unknown = rooms.filter((id) => !fightContent.rooms[id]);
if (!rooms.length || unknown.length) { console.error(unknown.length ? `There's no room called ${unknown.join(' or ')}` : 'Which room?', `\nThere are: ${Object.keys(fightContent.rooms).join(', ')}`); await vite.close(); process.exit(1); }
mkdirSync('pictures', { recursive: true });
const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Nothing leaves this machine: the trains go by the timetable.
await context.route((url) => url.origin !== at, (route) => route.abort());
/** Works through the list with a few pages at once. */
async function draw() {
	const page = await context.newPage();
	let broken = '';
	page.on('pageerror', (e) => (broken ||= e.message.trim()));
	for (let room; (room = rooms.shift()); broken = '') {
		await page.goto(`${at}/play/?${new URLSearchParams({ test: '', room, ...look })}`);
		for (let i = 0; i < 80 && !broken && !(await page.evaluate(() => (document.querySelector('main[aria-busy=false] canvas')?.width ?? 0) > 300)); i++) await page.waitForTimeout(100);
		await page.waitForTimeout(broken ? 0 : Number(wait) * 1000);
		if (broken) { console.error(`${room}: ${broken}`); process.exitCode = 1; continue; }
		const file = `pictures/${[room, ...Object.values(look), size].join('-')}.png`;
		await page.screenshot({ path: file });
		console.log(file);
	}
}
await Promise.all([draw(), draw(), draw()]);
await browser.close();
await vite.close();
