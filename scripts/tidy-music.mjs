// Lines up the columns in the files in music/, so a tune can be typed in any old how and still be read afterwards.
//   node scripts/tidy-music.mjs music/motor.txt
import { readFileSync, writeFileSync } from 'node:fs';

for (const file of process.argv.slice(2)) {
	const lines = readFileSync(file, 'utf8').split('\n'), row = /^(\S+)\s*\|(.*)$/;
	const names = Math.max(...lines.map((l) => row.exec(l)?.[1].length ?? 0));
	const cellsOf = (bar) => bar.trim().split(/\s+|(?<=\d!|~[A-Ga-g][#b]\d)(?=\S)/);
	const steps = Math.max(...lines.filter((l) => row.test(l) && !l.startsWith('chords')).flatMap((l) => row.exec(l)[2].replace(/\|\s*$/, '').split('|').map((b) => cellsOf(b).length)));
	writeFileSync(file, lines.map((line) => {
		const [, name, cells] = row.exec(line) ?? [];
		if (!name) return line.trimEnd();
		const bars = cells.replace(/\|\s*$/, '').split('|').map((bar) => { const c = cellsOf(bar), wide = steps * 4 / c.length; return c.map((x) => x.padEnd(wide)).join(''); });
		return `${name.padEnd(names)} | ${bars.join('| ')}|`;
	}).join('\n'));
}
