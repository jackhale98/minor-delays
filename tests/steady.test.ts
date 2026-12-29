import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { steady } from '../src/play/steady.ts';

/** A piece of a page, inside another. */
interface Piece { is: string; parentElement: Piece | null; scrollHeight: number; clientHeight: number; style: { overflowY: string; touchAction: string }; closest: (tags: string) => Piece | null }
const piece = (is: string, parentElement: Piece | null = null, touchAction = 'auto', taller = 0): Piece => ({
	is, parentElement, clientHeight: 100, scrollHeight: 100 + taller, style: { overflowY: taller || is === 'section' ? 'auto' : 'visible', touchAction },
	closest(tags) { return tags.split(',').includes(is) ? this : parentElement?.closest(tags) ?? null; }
});
/** Whether each thing a browser might do by itself was stopped. */
function page(): (name: string, about?: object) => boolean {
	const heard = new Map<string, (e: object) => void>();
	vi.stubGlobal('addEventListener', (name: string, does: (e: object) => void, how: { passive: boolean }) => { expect(how.passive).toBe(false); heard.set(name, does); });
	vi.stubGlobal('removeEventListener', (name: string) => heard.delete(name));
	vi.stubGlobal('getComputedStyle', (at: Piece) => at.style);
	const done = steady();
	return (name, about = {}) => { if (name === 'done') { done(); return heard.size === 0; } let stopped = false; heard.get(name)!({ cancelable: true, preventDefault: () => { stopped = true; }, ...about }); return stopped; };
}

describe('nothing zooms or gets highlighted by mistake', () => {
	afterEach(() => { vi.unstubAllGlobals(); });
	const main = piece('main'), finger = (target: Piece, touches = 1) => ({ target, touches: Array(touches).fill(null) });
	test('a thumb on the picture, the map or a power goes to the game alone', () => {
		const does = page();
		for (const at of [piece('canvas', main), piece('div', main), piece('span', piece('button', main, 'none')), piece('p', piece('section', main))]) expect(does('touchstart', finger(at)), at.is).toBe(true);
	});
	test('buttons and links still press, and a long page still scrolls', () => {
		const does = page(), long = piece('section', main, 'pan-y', 60);
		for (const at of [piece('button', main, 'manipulation'), piece('h3', piece('button', main)), piece('a', main), piece('p', long)]) expect(does('touchstart', finger(at)), at.is).toBe(false);
	});
	test('a list opens when it\'s tapped, and so does its name', () => {
		const does = page(), label = piece('label', piece('section', main, 'pan-y'));
		for (const at of [piece('select', label), piece('span', label)]) expect(does('touchstart', finger(at)), at.is).toBe(false);
	});
	test('everything on the pages that a finger can work is let through', () => {
		const used = new Set(readdirSync('src/play').filter((f) => f.endsWith('.svelte')).flatMap((f) => [...readFileSync(`src/play/${f}`, 'utf8').matchAll(/<(button|a|select|input|textarea|summary|video|audio)\b/g)].map(([, tag]) => tag!))), does = page();
		expect(used.size).toBeGreaterThan(1);
		for (const tag of used) expect(does('touchstart', finger(piece(tag, main))), tag).toBe(false);
	});
	test('two fingers never pinch', () => {
		const does = page();
		expect([does('touchstart', finger(piece('p', piece('section', main, 'pan-y', 60)), 2)), does('gesturestart'), does('gesturechange'), does('wheel', { ctrlKey: true }), does('wheel', { ctrlKey: false })]).toEqual([true, true, true, true, false]);
	});
	test('nothing\'s highlighted or dragged off, and it all goes back when the game does', () => {
		const does = page();
		expect([does('selectstart'), does('dragstart'), does('contextmenu'), does('done')]).toEqual([true, true, true, true]);
	});
	test('whatever scrolls only goes up and down, because Safari forgets the rest of the page\'s rule inside it', () => {
		const loose = readdirSync('src/play').filter((f) => /\.(svelte|css)$/.test(f)).flatMap((f) => [...readFileSync(`src/play/${f}`, 'utf8').matchAll(/([^{}]+)\{([^{}]*overflow(?:-[xy])?:(?:auto|scroll)[^{}]*)\}/g)].filter(([, , rule]) => !/touch-action:pan-[xy](;|$)/.test(rule!)).map(([, what]) => `${f}: ${what!.trim()}`));
		expect(loose).toEqual([]);
	});
});
