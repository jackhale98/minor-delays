// Each line's drawings come as one file of text: every file in it one after the other, each under its own name. `npm run build` writes them
// (scripts/by-line.ts), and the game reads them as she heads for the line.

const NAME = '\n==> ', END = `${NAME}end\n`;

/** Puts files together into one. */
export const pack = (files: Record<string, string>): string => `${Object.entries(files).map(([path, text]) => `${NAME}${path}\n${text}`).join('')}${END}`;
/** And takes them apart again. It throws if that isn't what it was given, or some of it's missing. */
export function unpack(text: string): Record<string, string> {
	if (!text.startsWith(NAME) || !text.endsWith(END)) throw new Error('Those aren\'t drawings, or not all of them');
	return Object.fromEntries(text.slice(NAME.length, -END.length).split(NAME).map((file) => { const at = file.indexOf('\n'); return [file.slice(0, at), file.slice(at + 1)]; }));
}
