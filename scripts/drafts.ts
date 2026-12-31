// Pictures of rooms that aren't in the game yet, as the game would draw them.
//   node scripts/drafts.ts drafts/home-rooms                every picture its pictures.json lists
//   node scripts/drafts.ts drafts/home-rooms break-half     only those whose names start with that
// A folder in drafts/ holds files laid out like the project's own. They're laid over a copy of it, so nothing here is touched, and the
// tests never see them. When the owner says yes, they're moved to where they go.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createServer } from 'vite';

interface Picture { room: string; /** The screen, as "852x393". A width of "room" is wide enough for all of it. */ size: string; /** With the sign and the buttons. */ screen?: boolean; x?: number; y?: number; /** There's one cat, so it's only in one of them. */ cat?: boolean; /** Where the arrow out of the right-hand end is, if it isn't halfway down. */ out?: number; /** How much to show past the right-hand end of a whole room. */ beyond?: number; /** Whatever else the test page's address says: which station, what hour, what's growing. */ look?: Record<string, string>; /** Whether there are buses up on the street. */ buses?: boolean; state?: string }
interface Drafts { /** Another folder of drafts these go on top of. */ over?: string; states: Record<string, { has: string[]; built: string[]; lit: number; read: number; opened: string[]; ready?: string[] }>; pictures: Record<string, Picture> }

const [folder, only = ''] = process.argv.slice(2);
if (!folder) { console.error('Which folder in drafts/?'); process.exit(1); }
const { chromium } = await import('playwright').catch(async () => { const { createRequire } = await import('node:module'); return createRequire(import.meta.url)('playwright'); });
const drafts = resolve(folder), { over, states, pictures } = JSON.parse(readFileSync(join(drafts, 'pictures.json'), 'utf8')) as Drafts, out = resolve('pictures'), copy = mkdtempSync(join(tmpdir(), 'drafts-'));
mkdirSync(out, { recursive: true });
for (const file of execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter((f) => /^(art|content|src|play|music|public|scripts|index\.html|package\.json|tsconfig\.json|vite\.config\.ts|tests\/recorded)/.test(f) && existsSync(f))) { mkdirSync(dirname(join(copy, file)), { recursive: true }); cpSync(file, join(copy, file)); }
for (const from of [...(over ? [resolve(over)] : []), drafts]) for (const part of ['art', 'content']) if (existsSync(join(from, part))) cpSync(join(from, part), join(copy, part), { recursive: true });
symlinkSync(resolve('node_modules'), join(copy, 'node_modules'));

/** What building it for real has to change in the code, done here just well enough for a picture. */
function patch(file: string, was: string, now: string): void {
	const text = readFileSync(join(copy, file), 'utf8');
	if (!text.includes(was)) throw new Error(`${file} has changed, and "${was}" isn't in it`);
	writeFileSync(join(copy, file), text.replace(was, now));
}
// How far along she is comes from the picture and not from a save.
patch('src/play/look.ts', '{ ...start, lights:', '{ ...start, ...(globalThis as any).drafted, lights:');
patch('src/play/look.ts', 'lit: first ? [] : [home.station] })', 'lit: first ? [] : ((all) => all.slice().sort((a, b) => Math.abs(all.indexOf(a) - all.indexOf(home.station)) - Math.abs(all.indexOf(b) - all.indexOf(home.station))).slice(0, 1 + (globalThis as any).drafted.shine))(start.lines[home.line]!.stations) })');
patch('src/play/look.ts', "if (kind === 'passage') { enter", "if (kind === 'passage') { Object.assign(run, { has: (globalThis as any).drafted.has, built: (globalThis as any).drafted.built }); enter");
// Something can give way to what she's found, and not only to what she's built.
patch('src/rules/builds.ts', '[...built, ...opened]', '[...built, ...opened, ...(globalThis as any).drafted.has]');
// The stairs to the street are only there when there are buses.
patch('src/play/look.ts', 'if (look.growth) Object.assign', `const way = fight.kind === 'stop' && content.rooms[fight.room]!.uses?.find((u) => u.does === 'bus')?.way;
		if (way && (globalThis as any).drafted.bused) fight.things.push({ id: 1e6, kind: way.thing, x: way.x, y: way.y, size: content.things[way.thing]!.size, health: null, left: null, live: null, spent: 0, box: way.box } as any);
		if (look.growth) Object.assign`);
// Where she stands.
patch('src/play/look.ts', 'if (look.growth) Object.assign', 'Object.assign(fight.player, (globalThis as any).drafted.at);\n\t\tif (look.growth) Object.assign');
// A room in a theme's folder can say what each piece waits for, the way home's own kit does.
patch('src/drawing/dress.ts', 'const room = name === undefined ? undefined : rooms?.[name];', `const all = name === undefined ? undefined : rooms?.[name], so = (globalThis as any).drafted;
		const there = (p: any) => (p.up === undefined || so.built.includes(p.up)) && ![p.until ?? []].flat().some((id: string) => so.built.includes(id) || so.has.includes(id)) && (p.has === undefined || so.has.includes(p.has)) && (p.lit ?? 0) <= so.shine;
		const room = !all || 'kinds' in all || !so ? all : { ...all, also: all.also?.filter(there), stands: all.stands?.filter(there), pools: all.pools?.filter(there), light: (all as any).lights?.filter(there).at(-1) ?? all.light };`);
patch('src/drawing/dress.ts', 'read: where.read,', 'read: (globalThis as any).drafted.read,');
// The way out of an end that's partly taken up isn't halfway down it.
patch('src/drawing/scene.ts', '(fight.top + fight.bottom) / 2 - h / 2, 2, h);\n\t}\n\n\t/** An arrow to the stairs', '((way > 0 && (globalThis as any).drafted?.out) || (fight.top + fight.bottom) / 2) - h / 2, 2, h);\n\t}\n\n\t/** An arrow to the stairs');
// Most of a stairwell is in the floor, so it's drawn from its far side and never covers anybody who's next to it.
patch('src/drawing/scene.ts', "all.push([t.y, () => (this.content.things", "all.push([t.y - note(this.art.things[t.kind]!.notes, 'lies', 0), () => (this.content.things");
// The stairs down are walled off all round but at their open end, so the arrow to them is by that and not in front of the wall.
patch('src/drawing/scene.ts', "const at = this.#onward(fight), up =", "const at = this.#onward(fight), shut = at && fight.things.find((t) => t.box && t.x === at.x), up =");
patch('src/drawing/scene.ts', "if (at && !fight.growth.length) for", "if (at && shut && !fight.growth.length) for (const [i, w] of [10, 6, 2].entries()) block(this.#g, this.art.palette[this.#blink(1.5) ? 'y' : 'Y']!, shut.box![0] - 14 + up + i * 2, at.y - 9 - w / 2, 2, w);\n\t\telse if (at && !fight.growth.length) for");
// The bottom edge of a platform is the top one over again, so the wall at the end of the one would be at the end of the other.
patch('src/drawing/rooms.ts', '\tblock(g, pick(\'#1d3f49\', \'#0c2830\'), 0, side, width, bed - side);', '\tif ((globalThis as any).drafted?.out) block(g, pick(\'#0c2830\', \'#071a20\'), width - 150, bottom, 150, LIP);\n\tblock(g, pick(\'#1d3f49\', \'#0c2830\'), 0, side, width, bed - side);');
// The cat has a spot of its own in a room without a platform, too.
patch('src/drawing/follower.ts', "if (fight.kind === 'passage')", "if (fight.kind === 'passage' && content.rooms[fight.room]!.roams) return null;\n\t\tif (fight.kind === 'passage')");

const vite = await createServer({ root: copy, configFile: join(copy, 'vite.config.ts'), server: { host: '127.0.0.1', port: 0, fs: { strict: false }, watch: null }, cacheDir: join(tmpdir(), 'drafts-vite'), logLevel: 'error' });
await vite.listen();
const at = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}`, browser = await chromium.launch();
try {
	for (const [name, { room, size, screen, state, x, y, cat, out: arrow, beyond = 0, look, buses }] of Object.entries(pictures).filter(([n]) => n.startsWith(only))) {
		const [wide, high] = size.split('x'), its = JSON.parse(readFileSync(join(copy, `content/rooms/${room}.json`), 'utf8')) as { width: number };
		const context = await browser.newContext({ viewport: { width: wide === 'room' ? (its.width + beyond * 2) * 2 + 32 : Number(wide), height: Number(high) }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
		await context.route((url: URL) => url.origin !== at, (route: { abort(): void }) => route.abort());
		const page = await context.newPage(), so = (state && states[state]) || { has: [], built: [], lit: 0, read: 0, opened: [] };
		let broken = '';
		page.on('pageerror', (e: Error) => (broken ||= e.message));
		await page.addInitScript((so: unknown) => { (globalThis as { drafted?: unknown }).drafted = so; }, { has: so.has.filter((id) => id !== 'cat' || cat), built: so.built, shine: so.lit, read: so.read, opened: so.opened, out: arrow, bused: buses, ready: so.ready ?? [], at: { ...(x !== undefined && { x }), ...(y !== undefined && { y }) } });
		await page.goto(`${at}/play/?${new URLSearchParams({ test: '', room, hour: 'day', ...look })}`);
		for (let i = 0; i < 200 && !broken && !(await page.evaluate(() => (document.querySelector('canvas')?.width ?? 0) > 300)); i++) await page.waitForTimeout(100);
		await page.waitForTimeout(broken ? 0 : 1500);
		if (broken) { console.error(`${name}: ${broken}`); process.exitCode = 1; await context.close(); continue; }
		if (!screen) await page.addStyleTag({ content: 'body *:not(:has(canvas)):not(canvas) { visibility: hidden !important }' });
		await page.waitForTimeout(100);
		// The camera shows as much past the one end as past the other, and the left-hand one has nothing to see.
		await page.screenshot({ path: join(out, `${name}.png`), ...(wide === 'room' && { clip: { x: beyond * 2, y: 0, width: (its.width + beyond) * 2 + 32, height: Number(high) } }) });
		console.log(join(out, `${name}.png`));
		await context.close();
	}
} finally { await browser.close(); await vite.close(); rmSync(copy, { recursive: true, force: true }); }
