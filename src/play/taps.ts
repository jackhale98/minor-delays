/**
 * Lets any finger press a button. Browsers only send a click for the first finger on the screen, and in this game that one is
 * usually still on the stick when a menu opens.
 */
export function anyFinger(node: HTMLElement): () => void {
	const down = new Map<number, Element>();
	let pressed: Element | null = null, when = 0;
	const button = (e: Event) => (e.target as Element | null)?.closest?.('button') ?? null;
	const start = (e: PointerEvent) => { const b = button(e); if (b && !e.isPrimary && e.pointerType === 'touch') down.set(e.pointerId, b); };
	const end = (e: PointerEvent) => {
		const b = down.get(e.pointerId);
		down.delete(e.pointerId);
		// A touch keeps the target it started on, so this looks at where the finger is now. Sliding off isn't a press.
		if (!b || e.type !== 'pointerup' || document.elementFromPoint(e.clientX, e.clientY)?.closest('button') !== b) return;
		pressed = b;
		when = e.timeStamp;
		(b as HTMLButtonElement).click();
	};
	// In case a browser sends its own click after all.
	const click = (e: MouseEvent) => { if (e.isTrusted && button(e) === pressed && e.timeStamp - when < 500) { e.preventDefault(); e.stopPropagation(); } };
	node.addEventListener('pointerdown', start);
	node.addEventListener('pointerup', end);
	node.addEventListener('pointercancel', end);
	node.addEventListener('click', click, true);
	return () => { node.removeEventListener('pointerdown', start); node.removeEventListener('pointerup', end); node.removeEventListener('pointercancel', end); node.removeEventListener('click', click, true); };
}
