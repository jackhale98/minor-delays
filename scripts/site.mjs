// Puts the whole site together in _site: the front page, the game, the feel test and each line's timetable.
//   npm run site
// Add --fresh to ask the MBTA for the next two weeks' timetables first. Cloudflare does that by itself when it builds main.
// If the MBTA doesn't answer, the site goes out with the timetable in the repository.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';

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
