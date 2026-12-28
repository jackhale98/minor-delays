/** A finger on the screen: the button it came down on, and whether another was there at any point. */
interface Finger { button: Element | null; crowded: boolean }
/** The last finger to leave the screen: the button it came down on, and whether we pressed it ourselves. */
interface Press { id: number; button: Element | null; ours: boolean }

/**
 * Lets any finger press a button, and only the button it came down on. Browsers don't click when two fingers are down, and in this
 * game one is usually on the stick, or on its way there. They also click whatever is there when the finger lifts, so a tap on Dash
 * can land on a menu that opened under it.
 */
export function anyFinger(node: HTMLElement): () => void {
	const down = new Map<number, Finger>();
	let last: Press | null = null;
	const button = (e: Event) => (e.target as Element | null)?.closest?.('button') ?? null;
	const start = (e: PointerEvent) => {
		down.set(e.pointerId, { button: button(e), crowded: false });
		if (down.size > 1) for (const finger of down.values()) finger.crowded = true;
	};
	const end = (e: PointerEvent) => {
		const { button: b, crowded } = down.get(e.pointerId) ?? { button: null, crowded: false };
		down.delete(e.pointerId);
		// A touch keeps the target it started on, so this looks at where the finger is now. Sliding off isn't a press.
		const ours = !!b && (crowded || !e.isPrimary) && e.pointerType === 'touch' && e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('button') === b;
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
