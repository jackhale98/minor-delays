import home from '../../content/home.json' with { type: 'json' };
import file from '../../content/lines/blue/line.json' with { type: 'json' };
import times from '../../content/lines/blue/timetable.json' with { type: 'json' };
import type { Line, Timetable } from '../content/types.ts';
import { deviceStore } from '../play/save.ts';
import { TimetableStore } from '../trains/timetable-store.ts';
import { Asked } from './asked.ts';
import { type Sign, sign } from './sign.ts';

// The page is all there before this runs. It puts a real train on the sign, and then the car sets off.

const root = document.documentElement, line = file as Line, station = line.stations.findIndex((s) => s.id === home.station);
const timetable = new TimetableStore(line, times as Timetable, deviceStore()).current(), asked = new Asked(line);

const board = document.querySelector('.board')!;
let now: Sign | null = null, told = '';
function tell(): void {
	now = sign(line, timetable, station, Date.now(), asked.heard);
	const say = now.says.join('\n');
	if (told === say) return;
	told = say;
	board.replaceChildren(...now.says.flatMap((text) => { const span = document.createElement('span'); span.textContent = text; return [span, ' ']; }));
}
void asked.ready.then(() => { tell(); setInterval(tell, 1000); });

/**
 * Anyone who's asked for less motion keeps the still picture. For everyone else the page is as long as the ride from the start, so
 * scrolling before it's ready counts. If it takes too long the page gives up on it, and then it waits for whoever's reading what's under the picture to come back.
 */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, top = () => root.classList.contains('riding') || scrollY < 24;
if (!still) {
	history.scrollRestoration = 'manual';
	/** Leaves the picture on its own, with the ads under it. */
	const alone = () => root.classList.remove('riding');
	// The train has the ads drawn into it, so they have to be ready.
	void Promise.all([import('./ride.ts'), ...[...document.querySelectorAll<HTMLImageElement>('.ads img')].map((ad) => ad.decode().catch(() => {}))]).then(([{ ride }]) => {
		const go = () => {
			if (!top()) return;
			removeEventListener('scroll', go);
			clearTimeout((window as { late?: number }).late);
			root.classList.add('riding');
			ride(() => now).catch(alone);
		};
		addEventListener('scroll', go, { passive: true });
		go();
	}).catch(alone);
}
