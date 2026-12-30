// Puts the whole site together in _site: the front page, the game, the feel test and each line's timetable.
//   npm run site
// Add --fresh to ask the MBTA for the next two weeks' timetables first. Cloudflare does that by itself when it builds main.
// If the MBTA doesn't answer, the site goes out with the timetable in the repository.
// Add --after=<address> to keep the files of the versions that are up there, as Cloudflare does with the real site when it builds main.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const SITE = '_site', LINES = 'content/lines', fresh = process.argv.includes('--fresh') || process.env.WORKERS_CI_BRANCH === 'main';
const node = (...args) => spawnSync(process.execPath, args, { stdio: 'inherit' }).status === 0;

rmSync(SITE, { recursive: true, force: true });
mkdirSync(`${SITE}/timetables`, { recursive: true });
cpSync('feel-test', `${SITE}/feel-test`, { recursive: true });
// Before the build, because the front page has a timetable built in.
for (const folder of readdirSync(LINES)) {
	const line = `${LINES}/${folder}`;
	if (!existsSync(`${line}/line.json`)) continue;
	const { id } = JSON.parse(readFileSync(`${line}/line.json`, 'utf8'));
	if (fresh && !node('scripts/make-line.mjs', id, line, '--timetable')) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}Couldn't refresh ${id}, so publishing the timetable in the repository`);
	cpSync(`${line}/timetable.json`, `${SITE}/timetables/${id}.json`);
}
if (!node('node_modules/vite/bin/vite.js', 'build')) process.exit(1);
cpSync('dist', SITE, { recursive: true });
// Which numbers this game is played with, and the commit they came from. The server gives each new set a version (server/index.ts).
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { numbersOf, published } = await vite.ssrLoadModule('/src/content/index.ts'), { carry } = await vite.ssrLoadModule('/scripts/carry.ts');
await vite.close();
// A branch's own link starts from nothing.
const before = await carry(SITE, process.argv.find((a) => a.startsWith('--after='))?.slice(8) ?? (process.env.WORKERS_CI_BRANCH === 'main' ? 'https://delays.standclear.org/' : null));
if (before.length) console.log(`Kept the files of ${before.join(', ')}`);
const made = process.env.WORKERS_CI_COMMIT_SHA || spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout?.trim() || '';
writeFileSync(`${SITE}/numbers.json`, JSON.stringify({ balance: numbersOf(published), made: made.slice(0, 10) }));
