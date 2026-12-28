/** The same on every device: whole-number arithmetic only. */
export function hash(text: string): number {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
	h = Math.imul(h ^ (h >>> 15), 2246822519);
	return (h ^ (h >>> 13)) >>> 0;
}

/** Draws the next number from 0 up to 1, moving the seed along. All chance in the rules comes from here. */
export function random(from: { seed: number }): number {
	from.seed = (from.seed + 0x6d2b79f5) | 0;
	let t = Math.imul(from.seed ^ (from.seed >>> 15), 1 | from.seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (from: { seed: number }, a: number, b: number) => a + random(from) * (b - a);

/** Picks one, by weight. */
export function pick<T>(from: { seed: number }, options: readonly (readonly [T, number])[]): T | undefined {
	let at = random(from) * options.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
	for (const [option, weight] of options) if ((at -= Math.max(0, weight)) < 0) return option;
	return options.at(-1)?.[0];
}

/**
 * Always gives the same name the same choice. A choice added later takes over some names and leaves all the others as they were, so
 * new car layouts don't rearrange the cars people already know.
 */
export function settled(name: string, choices: readonly string[]): string | undefined {
	return choices.reduce<[string | undefined, number]>((best, c) => { const h = hash(`${name}/${c}`); return h > best[1] ? [c, h] : best; }, [undefined, -1])[0];
}
