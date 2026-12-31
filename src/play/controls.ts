import { STEP } from '../rules/fight.ts';
import type { Input } from '../rules/state.ts';

type Button = 'dash' | 'special' | 'bait' | 'use';
export type Choice = 'back' | 'choose' | 'use' | 'left' | 'right' | 'up' | 'down';
type Pad = Pick<Gamepad, 'buttons'> & { axes?: readonly number[] };
const MOVES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const KEYS: Record<string, Button> = { Space: 'dash', KeyJ: 'dash', KeyK: 'special', KeyE: 'special', KeyL: 'bait', KeyQ: 'bait', KeyF: 'use', Enter: 'use' };
/** On a controller: A dashes, X or the right trigger is the power, B or the left trigger is bait, and Y uses what's in reach. */
const PAD: Record<number, Button> = { 0: 'dash', 2: 'special', 7: 'special', 1: 'bait', 6: 'bait', 3: 'use' };

/** How long she goes on holding something up once a menu's gone, in seconds. She's had to let go of it to press anything there. */
const KEEPS = 1;

/** Thumbs, keys and controllers, as one input for the rules. */
export class Controls {
	/** The thumb on the left: where it went down, and how far it's pushed, from -1 to 1 each way. In CSS pixels. */
	stick: { id: number; x: number; y: number; pushX: number; pushY: number } | null = null;
	#pressed = new Set<Button>();
	#keys = new Set<string>();
	/** A thumb, a key or a controller that's still on the button for what's in reach. */
	#holds = { thumb: false, key: false, pad: false };
	/** How much longer it stays up after a menu, unless she presses something else first. */
	#keeps = 0;
	#padWas = new Set<number>();
	/** Set after something that must not carry on by itself, such as walking into doors. Pushing again starts over. */
	#mustLetGo = false;

	/** A thumb on the picture. Buttons on top of it call `press` themselves. */
	down(id: number, x: number, y: number, width: number): void { if (!this.stick && x < width * 0.6) this.stick = { id, x, y, pushX: 0, pushY: 0 }; }
	/** `reach` is how far the thumb moves for a full push. If it goes well past that, the stick follows. */
	move(id: number, x: number, y: number, reach: number): void {
		const s = this.stick;
		if (!s || s.id !== id) return;
		const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy), over = d - reach * 1.6;
		if (over > 0) { s.x += dx * over / d; s.y += dy * over / d; }
		s.pushX = dx / Math.max(reach, d);
		s.pushY = dy / Math.max(reach, d);
	}
	up(id: number): void { if (this.stick?.id === id) this.stick = null; }
	press(button: Button): void { this.#keeps = 0; this.#pressed.add(button); }
	/** A thumb goes down on the button for what's in reach, or comes off it. */
	hold(on: boolean): void { this.#holds.thumb = on; }
	/** Returns whether the key means something here. */
	key(code: string, down: boolean, repeat = false): boolean {
		if (MOVES[code]) { if (down) this.#keys.add(code); else this.#keys.delete(code); return true; }
		if (!KEYS[code]) return false;
		if (KEYS[code] === 'use') this.#holds.key = down;
		if (down && !repeat) this.press(KEYS[code]);
		return true;
	}
	get #holding(): boolean { return this.#keeps > 0 || Object.values(this.#holds).some(Boolean); }
	/** Forgets everything held down, for when a menu opens or the page is left. What she had over her head stays there for a moment afterwards. */
	letGo(): void { this.#keeps = this.#holding ? KEEPS : 0; this.stick = null; this.#pressed.clear(); this.#keys.clear(); this.#holds = { thumb: false, key: false, pad: false }; }
	mustLetGo(): void { this.#mustLetGo = true; }

	/** The controller's buttons that have just gone down. Pushing the stick well over counts as its arrows, 12 to 15. */
	#fresh(pad: Pad | null | undefined): number[] {
		const [x = 0, y = 0] = pad?.axes ?? [], arrows = [y < -0.6, y > 0.6, x < -0.6, x > 0.6].flatMap((on, i) => (on ? [12 + i] : []));
		const on = new Set([...(pad?.buttons.flatMap((b, i) => (b.pressed ? [i] : [])) ?? []), ...arrows]), fresh = [...on].filter((i) => !this.#padWas.has(i));
		this.#padWas = on;
		return fresh;
	}
	/** Reads any controller during a fight. Returns whether its menu button was just pressed. */
	pad(pad: Pad | null | undefined): boolean {
		const fresh = this.#fresh(pad);
		for (const i of fresh) if (PAD[i]) this.press(PAD[i]);
		this.#holds.pad = !!pad?.buttons[3]?.pressed;
		return fresh.includes(9);
	}
	/** Reads any controller while a menu is up. A chooses, B or the menu button goes back, and Y puts away what it picked up. */
	menu(pad: Pad | null | undefined): Choice | null {
		const fresh = this.#fresh(pad), any = (...of: number[]) => of.some((i) => fresh.includes(i));
		return any(1, 9) ? 'back' : any(0) ? 'choose' : any(3) ? 'use' : any(12) ? 'up' : any(13) ? 'down' : any(14) ? 'left' : any(15) ? 'right' : null;
	}
	/** What's being asked for now. Buttons are handed over once. */
	read(axes: readonly number[] = []): Input & { use?: boolean } {
		let x = this.stick?.pushX ?? 0, y = this.stick?.pushY ?? 0;
		if (!this.stick) {
			for (const k of this.#keys) { x += MOVES[k]![0]; y += MOVES[k]![1]; }
			const d = Math.hypot(x, y);
			if (d > 1) { x /= d; y /= d; }
			if (!d && Math.hypot(axes[0] ?? 0, axes[1] ?? 0) > 0.22) { x = axes[0]!; y = axes[1]!; }
		}
		if (this.#mustLetGo) { if (Math.hypot(x, y) < 0.22) this.#mustLetGo = false; else x = y = 0; }
		const input: Input & { use?: boolean } = { x, y };
		for (const b of this.#pressed) input[b] = true;
		if (this.#holding) input.holds = true;
		if (this.#keeps > 0) this.#keeps -= STEP;
		this.#pressed.clear();
		return input;
	}
}
