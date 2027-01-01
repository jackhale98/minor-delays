import type { FightContent, Place } from '../rules/content.ts';
import { hash } from '../rules/random.ts';
import { barrierShape, beyondShape, toolShape } from './beyond.ts';
import { checkEnemies, enemyShape } from './checks/enemies.ts';
import { keepShape } from './checks/keeps.ts';
import { checkRooms, roomShape } from './checks/rooms.ts';
import { checkShifts, type Real, shiftsShape } from './checks/shifts.ts';
import { checkThings, findShape, soundShape, thingShape, twistShape, voiceShape } from './checks/things.ts';
import { checkWeapons, powerShape, upgradeShape, weaponShape } from './checks/weapons.ts';

// Every file in these folders is a weapon, a power and so on, and its name is its id. Adding a file adds it to the game.
export const folder = <T>(files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf('/') + 1, -5), file as T]).sort(([a], [b]) => (a! < b! ? -1 : 1))) as Record<string, T>;
/** One file from every line's folder, by the line's id. */
const perLine = <T>(files: Record<string, unknown>) => { const lines = import.meta.glob<{ id: string }>('/content/lines/*/line.json', { eager: true, import: 'default' }); return Object.fromEntries(Object.entries(files).map(([path, file]) => [lines[path.replace(/[^/]+$/, 'line.json')]!.id, file as T])); };
const only = <T>(files: Record<string, unknown>) => Object.values(files)[0] as T;

export const fightContent: FightContent = {
	fleets: perLine(import.meta.glob('/content/lines/*/cars.json', { eager: true, import: 'default' })),
	weapons: folder(import.meta.glob('/content/weapons/*.json', { eager: true, import: 'default' })),
	powers: folder(import.meta.glob('/content/powers/*.json', { eager: true, import: 'default' })),
	upgrades: folder(import.meta.glob('/content/upgrades/*.json', { eager: true, import: 'default' })),
	enemies: folder(import.meta.glob('/content/enemies/*.json', { eager: true, import: 'default' })),
	twists: folder(import.meta.glob('/content/twists/*.json', { eager: true, import: 'default' })),
	things: folder(import.meta.glob('/content/things/*.json', { eager: true, import: 'default' })),
	finds: folder(import.meta.glob('/content/finds/*.json', { eager: true, import: 'default' })),
	keeps: folder(import.meta.glob('/content/keeps/*.json', { eager: true, import: 'default' })),
	tools: folder(import.meta.glob('/content/tools/*.json', { eager: true, import: 'default' })),
	barriers: folder(import.meta.glob('/content/barriers/*.json', { eager: true, import: 'default' })),
	beyond: folder(import.meta.glob('/content/beyond/*.json', { eager: true, import: 'default' })),
	rooms: folder(import.meta.glob('/content/rooms/*.json', { eager: true, import: 'default' })),
	voices: only(import.meta.glob('/content/voices.json', { eager: true, import: 'default' })),
	sounds: folder(import.meta.glob('/content/sounds/*.json', { eager: true, import: 'default' })),
	shifts: only(import.meta.glob('/content/shifts.json', { eager: true, import: 'default' }))
};

/** Set by vite.config.ts from the rules' own code. */
declare const __RULES__: string;
/** Names the numbers the game is played with. It changes when a number or a rule does, and stays the same when only the wording or the look does. */
export const balanceOf = (content: FightContent, places: Place[], rules = __RULES__) => hash(JSON.stringify([rules, content, places], (key, value) => (['name', 'text', 'board', 'one', 'many', 'color', 'wears', 'wants', 'button', 'hint', 'chalk', 'says', 'held', 'sounds'].includes(key) ? undefined : value))).toString(36);

/** What each kind of file looks like. */
const SHAPES = { weapons: weaponShape, upgrades: upgradeShape, powers: powerShape, tools: toolShape, barriers: barrierShape, beyond: beyondShape, enemies: enemyShape, twists: twistShape, things: thingShape, rooms: roomShape, finds: findShape, keeps: keepShape, voices: voiceShape, sounds: soundShape };
/** What is wrong with the fight's content, in sentences someone adding a file can act on. `real` is what the trains can bring. */
export function checkFight(c: FightContent, real: Real): string[] {
	const problems: string[] = [], say = (text: string) => problems.push(text);
	for (const [name, shape] of Object.entries(SHAPES)) for (const [id, file] of Object.entries(c[name as keyof typeof SHAPES])) {
		if (!/^[a-z][a-z0-9-]*$/.test(id)) say(`${name}/${id}: file names are ids, so use small letters, numbers and dashes.`);
		shape(file, `${name}/${id}`, say);
	}
	shiftsShape(c.shifts, 'shifts', say);
	// The rest reads the files as they should be, so it waits until they are.
	if (problems.length) return problems;

	checkShifts(c, real, say);
	checkWeapons(c, say);
	checkEnemies(c, say);
	checkThings(c, say);
	checkRooms(c, say);
	return problems;
}
