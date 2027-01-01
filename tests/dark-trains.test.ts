import { afterEach, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent, home, lines } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { getOffAt } from '../src/play/trial.ts';
import { canvas } from './game/pretend.ts';
import { clear, near } from './parts/there.ts';
import { f, RIVET, start, STILL } from './rules.ts';

// Trains are made for where a platform's doorways are, and one with its lights out hasn't got any yet.

afterEach(() => void vi.unstubAllGlobals());

/** Lines she has to change for, so there's no platform of theirs at home. */
const far = [...lines.keys()].filter((id) => !near(home.station).from.lines[id]!.stations.includes(home.station));

test.each(far)('from home straight into the dark on the %s Line, its trains know where to stop once the lights are on', (line) => {
	vi.stubGlobal('document', { createElement: canvas });
	const doors = (s: ReturnType<typeof start>) => fightContent.rooms[f(s).room]!.doors, { stations } = near(home.station).from.lines[line]!, to = stations.find((id) => !fightContent.beyond[id] && id !== home.station && near(id).from.line === line)!;
	const scene = new Scene(canvas() as unknown as HTMLCanvasElement, art, fightContent), draw = (s: ReturnType<typeof start>) => scene.draw(s.run, { name: '', color: '#000', read: 0 }, { train: null, stick: null, exits: { down: false, up: false }, name: (id: string) => id });
	scene.resize(1136, 520);
	draw(start(RIVET, { home: home.station, lit: [home.station] }, fightContent));
	const s = start(RIVET, { ...near(to).from, seed: 3 }, fightContent);
	getOffAt(s, to);
	expect(doors(s)).toBeUndefined();
	draw(s);
	for (let i = 0; i < 600 && !doors(s); i++) { clear(s); s.step(STILL); }
	draw(s);
	const { ahead, behind } = scene.reach({ trip: 'a', direction: 1, cars: [], riders: [], loads: Array<string>(6).fill('busy'), station: 3 });
	expect(ahead).toBeGreaterThanOrEqual(0);
	expect(behind).toBeGreaterThanOrEqual(0);
});
