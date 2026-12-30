import { afterEach, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { Bot } from '../src/bots/bot.ts';
import { fightContent } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { ways } from './bosses.ts';
import { f } from './rules.ts';

// The rides at the last boss, as they look. What hits her is in the rules, and only there while it's in the yard. On screen it has to come from somewhere and go somewhere.

afterEach(() => { vi.unstubAllGlobals(); });

/** A canvas that keeps where each picture went on the screen. */
function screen() {
	let at = [0, 0];
	const put: { image: { width: number; height: number }; x: number; y: number }[] = [];
	const blank = (name: string) => (/^create.*Gradient$/.test(name) ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : /^(create|get)ImageData$/.test(name) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {});
	const pen: unknown = new Proxy({}, { set: () => true, get: (_, name) => (name === 'setTransform' ? (...n: number[]) => { at = [n[4]!, n[5]!]; } : name === 'drawImage' ? (image: { width: number; height: number }, x: number, y: number) => put.push({ image, x: x + at[0]!, y: y + at[1]! }) : blank(String(name))) });
	const plain: unknown = new Proxy({}, { set: () => true, get: (_, name) => blank(String(name)) });
	vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => plain }) });
	return { put, canvas: { width: 0, height: 0, getContext: () => pen } as unknown as HTMLCanvasElement };
}
const frames = Object.values(art.places).find((p) => p['boat-left'])!, sizes = ['boat', 'boat-left', 'boat-right'].map((name) => `${frames[name]!.rows[0]!.length}x${frames[name]!.rows.length}`), WIDE = frames.boat!.rows[0]!.length, HIGH = frames['boat-left']!.rows.length;

// A phone, a wider one that shows more than the yard, and a window on a desk.
for (const [width, height] of [[852, 393], [932, 430], [1440, 700], [2560, 1080]] as const) for (const calm of [false, true]) test(`the swing boat never comes from nowhere or goes there, ${width}x${height}${calm ? ' with less movement' : ''}`, () => {
	const { put, canvas } = screen(), s = ways.find(([name]) => name === 'Last Stop')![1](), scene = new Scene(canvas, art, fightContent, calm), here = { name: '', color: '#000' }, bot = new Bot(7, 1), jumps: string[] = [];
	const { columns, rows } = scene.resize(width, height);
	/** How much of it's on the screen, whichever way is less. */
	const shows = ({ x, y }: { x: number; y: number }) => Math.min(x + WIDE, columns - x, y + HIGH, rows - y);
	let was: { x: number; y: number }[] | null = null, crossed = 0;
	for (let i = 0; i < 60 * 45 && !f(s).over; i++) {
		s.step(bot.input({ content: s.content, run: s.run, near: null } as never));
		s.run.health = s.run.full;
		scene.step(s.run, here as never);
		put.length = 0;
		scene.draw(s.run, here as never, { train: null, stick: null, exits: { down: false, up: false }, name: () => '' } as never);
		const boats = put.filter(({ image }) => sizes.includes(`${image.width}x${image.height}`)).map(({ image, x, y }) => ({ x: x + (image.width - WIDE) / 2, y: y + (image.height - HIGH) / 2 }));
		if (boats.some((b) => shows(b) > 0 && b.y > rows / 2)) crossed++;
		// The view shakes and follows her, so it's allowed a little more than the boat's own speed.
		const near = (a: { x: number; y: number }, all: { x: number; y: number }[]) => all.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 26);
		if (was) for (const [from, to, what] of [[was, boats, 'went'], [boats, was, 'came']] as const) for (const b of from) if (shows(b) > 14 && !near(b, to)) jumps.push(`${what} at ${f(s).time.toFixed(2)}: ${Math.round(b.x)},${Math.round(b.y)}`);
		was = boats;
	}
	expect(crossed).toBeGreaterThan(60);
	expect(jumps).toEqual([]);
});
