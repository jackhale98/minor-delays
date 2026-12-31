/** A finger on the screen: the button it came down on, whether another was there at any point, and whether that one was on a button too. */
interface Finger { button: Element | null; /** Whether that's something to choose. Its button can be gone by the time that matters. */ chooses: boolean; crowded: boolean; pinched: boolean }
/** The last finger to leave the screen: the button it came down on, and whether we pressed it ourselves. */
interface Press { id: number; button: Element | null; ours: boolean }

/**
 * Lets any finger press a button, and only the button it came down on. Browsers don't click when two fingers are down, and in this
 * game one is usually on the stick, or on its way there. They also click whatever is there when the finger lifts, so a tap on Dash
 * can land on a menu that opened under it. Two fingers that are both on something to choose are a pinch, and choose nothing.
 */
export function anyFinger(node: HTMLElement): () => void {
	const down = new Map<number, Finger>();
	let last: Press | null = null;
	const button = (e: Event) => (e.target as Element | null)?.closest?.('button') ?? null;
	// The big round buttons in a fight act as soon as they're touched, and two of those at once is only good playing.
	const chooses = (b: Element | null) => !!b && getComputedStyle(b).touchAction !== 'none';
	const start = (e: PointerEvent) => {
		const on = button(e);
		down.set(e.pointerId, { button: on, chooses: chooses(on), crowded: false, pinched: false });
		if (down.size < 2) return;
		for (const finger of down.values()) finger.crowded = true;
		const choosing = [...down.values()].filter((finger) => finger.chooses);
		if (choosing.length > 1) for (const finger of choosing) finger.pinched = true;
	};
	const end = (e: PointerEvent) => {
		const { button: b, crowded, pinched } = down.get(e.pointerId) ?? { button: null, crowded: false, pinched: false };
		down.delete(e.pointerId);
		// A touch keeps the target it started on, so this looks at where the finger is now. Sliding off isn't a press.
		const ours = !!b && !pinched && (crowded || !e.isPrimary) && e.pointerType === 'touch' && e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('button') === b;
		last = { id: e.pointerId, button: b, ours };
		if (ours) (b as HTMLButtonElement).click();
	};
	const click = (e: MouseEvent) => {
		// Keys click too, with no finger. So does the line above.
		if (!e.isTrusted || !e.detail || !last) return;
		const id = (e as PointerEvent).pointerId ?? last.id;
		// Ours has been pressed already, in case a browser clicks for it after all.
		if (id === last.id && (last.ours || button(e) !== last.button)) { e.preventDefault(); e.stopPropagation(); }
	};
	node.addEventListener('pointerdown', start, true);
	node.addEventListener('pointerup', end, true);
	node.addEventListener('pointercancel', end, true);
	node.addEventListener('click', click, true);
	return () => { node.removeEventListener('pointerdown', start, true); node.removeEventListener('pointerup', end, true); node.removeEventListener('pointercancel', end, true); node.removeEventListener('click', click, true); };
}
